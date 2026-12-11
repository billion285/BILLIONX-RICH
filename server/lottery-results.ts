import { storage } from "./storage";
import { socketEmit } from "./socket";
import {
  redis,
  delCacheByPattern,
  adjustRedisCreditIfExists,
  clearRedisLimitsForRound,
  acquireDistributedLock,
  releaseDistributedLock,
} from "./redis";
import { cache } from "./cache";
import { db, pool } from "./db";
import { sql, eq, and, ne, inArray } from "drizzle-orm";
import { bets, betItems, betItemAllocations, users, creditTransactions } from "@shared/schema";
import type { Bet, BetItem, BetItemAllocation } from "@shared/schema";

const inFlightRounds = new Set<string>();

export class ResultProcessingError extends Error {
  status: number;

  constructor(message: string, status: number = 400) {
    super(message);
    this.status = status;
  }
}

type ProcessRoundResultsInput = {
  roundId: string;
  roundKey: string;
  top3Result: string;
  top2Result: string;
  bottom2Result: string;
  source?: string;
};

/**
 * OPTIMIZED: Process lottery round results using batch operations.
 * 
 * Previous implementation used N+1 queries:
 *   - getBetItemsByBetId per bet (N queries)
 *   - updateBetItem per item (N*M queries)
 *   - getBetItemAllocationsByBetItemId per item (N*M queries)
 *   - updateBetItemAllocation per allocation (N*M*K queries)
 *   - updateBet per bet (N queries)
 *   Total: ~1,100+ queries for 50 bets with 5 items each
 * 
 * New implementation uses batch operations:
 *   1. Fetch all bets for round (1 query)
 *   2. Fetch all bet items for all bets via inArray (1 query)
 *   3. Fetch all allocations for all items via inArray (1 query)
 *   4. Compute results in memory (0 queries)
 *   5. Bulk update bet items (1 query using SQL CASE)
 *   6. Bulk update allocations (1 query using SQL CASE)
 *   7. Bulk update bets (1 query using SQL CASE)
 *   Total: ~7 queries regardless of data size
 */
export async function processRoundResults({
  roundId,
  roundKey,
  top3Result,
  top2Result,
  bottom2Result,
  source = "manual",
}: ProcessRoundResultsInput) {
  const startTime = Date.now();
  const lockKey = `lock:process-result:${roundId}`;

  if (inFlightRounds.has(roundId)) {
    throw new ResultProcessingError("กำลังประมวลผลรางวัลของงวดนี้อยู่ กรุณารอสักครู่", 409);
  }
  const lockToken = await acquireDistributedLock(lockKey, 180);
  if (!lockToken) {
    throw new ResultProcessingError("กำลังประมวลผลรางวัลของงวดนี้อยู่ กรุณารอสักครู่", 409);
  }
  inFlightRounds.add(roundId);

  try {
    const existingRound = await storage.getLotteryRound(roundId);
    if (!existingRound) {
      throw new ResultProcessingError("ไม่พบงวดหวยนี้", 404);
    }

    if (!existingRound.roundKey) {
      throw new ResultProcessingError("งวดหวยนี้ไม่มีคีย์ ไม่สามารถกรอกผลได้", 400);
    }

    if (existingRound.roundKey !== roundKey) {
      throw new ResultProcessingError("คีย์งวดหวยไม่ตรงกัน กรุณาตรวจสอบคีย์และลองใหม่อีกครั้ง", 400);
    }

    // Check if this is a result correction (results already announced before)
    const isResultCorrection = existingRound.resultAnnounced === true;
    const previousResults = isResultCorrection ? {
      top3Result: existingRound.top3Result,
      top2Result: existingRound.top2Result,
      bottom2Result: existingRound.bottom2Result,
    } : null;

    // 1. Fetch all active bets for this round (1 query)
    const allBets = await db.select().from(bets)
      .where(and(eq(bets.roundId, roundId), ne(bets.status, "cancelled")));

    // Guard against modifying archived rounds (older than 30 days where bills were already deleted)
    if (isResultCorrection && allBets.length === 0) {
      const roundTime = new Date(existingRound.roundDate).getTime();
      const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const isOlderThan30Days = !isNaN(roundTime) && roundTime < thirtyDaysAgo;

      if (isOlderThan30Days) {
        const archivedSummaryCheck = await db.execute(sql`
          SELECT 1 FROM user_round_summaries 
          WHERE round_id = ${roundId} AND (total_bet > 0 OR held_amount > 0)
          LIMIT 1
        `);
        const hasArchivedBills = ((archivedSummaryCheck as any).rows?.length || 0) > 0;
        if (hasArchivedBills) {
          throw new ResultProcessingError("ไม่สามารถแก้ไขผลรางวัลของงวดที่เก็บถาวร (ลบบิลเกิน 30 วัน) ไปแล้วได้", 400);
        }
      }
    }

    // Log result correction for audit trail
    if (isResultCorrection) {
      console.log(`[RESULT CORRECTION][${source}] Round ${roundId}: Previous results: ${JSON.stringify(previousResults)} -> New results: ${top3Result}, ${top2Result}, ${bottom2Result}`);
    }

    // ขั้นที่ 1 (ตอนเริ่มตรวจผล): บันทึกเลขรางวัลลงงวด แต่บังคับให้ resultAnnounced: false ไว้ก่อน
    // และลบรายงานเก่าของงวดนั้น (DELETE FROM agent_round_reports, DELETE FROM user_round_summaries)
    const initialUpdated = await storage.updateLotteryRound(roundId, {
      top3Result,
      top2Result,
      bottom2Result,
      resultAnnounced: false,
      isOpen: false,
    });

    if (!initialUpdated) {
      throw new ResultProcessingError("ไม่พบงวดหวยนี้", 404);
    }

    await delCacheByPattern("report:round:" + roundId + ":*");
    try {
      await db.execute(sql`DELETE FROM agent_round_reports WHERE round_id = ${roundId}`);
      await db.execute(sql`DELETE FROM user_round_summaries WHERE round_id = ${roundId}`);
    } catch (cleanupErr) {
      console.error(`[RESULT][${source}] Failed to clear old round reports before processing ${roundId}:`, cleanupErr);
    }
    storage.clearPendingReportCache();

    // ====== BATCH FETCH: 3 queries instead of N+N*M+N*M*K ======

    let totalProcessed = 0;
    let totalWinners = 0;
    let previousWinners = 0;
    let statusChanges = 0;
    const affectedCreditUserIds: string[] = [];

    if (allBets.length === 0) {
      console.log(`[RESULT][${source}] Round ${roundId}: No active bets to process (${Date.now() - startTime}ms)`);
    } else {
      // 2. Fetch ALL bet items for all bets in this round using INNER JOIN with bets
      // This uses ONLY 1 query parameter (roundId), avoiding PostgreSQL's 65,535 parameter limit
      // when there are a large number of bills.
      const allItems: BetItem[] = await db.select({
        id: betItems.id,
        betId: betItems.betId,
        betType: betItems.betType,
        number: betItems.number,
        amount: betItems.amount,
        payRate: betItems.payRate,
        commissionRate: betItems.commissionRate,
        commission: betItems.commission,
        winAmount: betItems.winAmount,
        status: betItems.status,
        originalAmount: betItems.originalAmount,
        overflowAmount: betItems.overflowAmount,
        acceptedByUserId: betItems.acceptedByUserId,
        createdAt: betItems.createdAt,
      })
        .from(betItems)
        .innerJoin(bets, eq(betItems.betId, bets.id))
        .where(and(eq(bets.roundId, roundId), ne(bets.status, "cancelled")));

      // 3. Fetch ALL allocations for all items in this round using INNER JOIN
      // This uses ONLY 1 query parameter (roundId) instead of passing 50,000+ item IDs to inArray()
      const allAllocations: BetItemAllocation[] = await db.select({
        id: betItemAllocations.id,
        betItemId: betItemAllocations.betItemId,
        acceptedByUserId: betItemAllocations.acceptedByUserId,
        acceptedByLevel: betItemAllocations.acceptedByLevel,
        amount: betItemAllocations.amount,
        passthroughAmount: betItemAllocations.passthroughAmount,
        payRate: betItemAllocations.payRate,
        commissionRate: betItemAllocations.commissionRate,
        commission: betItemAllocations.commission,
        winAmount: betItemAllocations.winAmount,
        status: betItemAllocations.status,
        forwardedFromUserId: betItemAllocations.forwardedFromUserId,
        createdAt: betItemAllocations.createdAt,
      })
        .from(betItemAllocations)
        .innerJoin(betItems, eq(betItemAllocations.betItemId, betItems.id))
        .innerJoin(bets, eq(betItems.betId, bets.id))
        .where(and(eq(bets.roundId, roundId), ne(bets.status, "cancelled")));

      // Build lookup maps
      const itemsByBetId = new Map<string, BetItem[]>();
      for (const item of allItems) {
        if (!itemsByBetId.has(item.betId)) {
          itemsByBetId.set(item.betId, []);
        }
        itemsByBetId.get(item.betId)!.push(item);
      }

      const allocationsByItemId = new Map<string, BetItemAllocation[]>();
      for (const alloc of allAllocations) {
        if (!allocationsByItemId.has(alloc.betItemId)) {
          allocationsByItemId.set(alloc.betItemId, []);
        }
        allocationsByItemId.get(alloc.betItemId)!.push(alloc);
      }

      // ====== ขั้นที่ 2 (ระหว่างตรวจผล): COMPUTE RESULTS IN MEMORY ======

      // Prepare bulk update arrays
      const itemUpdates: { id: string; status: "won" | "lost"; winAmount: string }[] = [];
      const allocUpdates: { id: string; status: "won" | "lost"; winAmount: string }[] = [];
      const betUpdates: { id: string; totalWin: string; status: "won" | "lost" }[] = [];
      const userWinChanges = new Map<string, number>();

      for (const bet of allBets) {
        const items = itemsByBetId.get(bet.id) || [];
        let betTotalWin = 0;
        let hasWinner = false;
        const previousBetStatus = bet.status;

        for (const item of items) {
          const previousItemStatus = item.status;
          let isWin = false;
          let winAmount = 0;

          switch (item.betType) {
            case "top3":
              isWin = item.number === top3Result;
              break;
            case "top2":
              isWin = item.number === top2Result;
              break;
            case "bottom2":
              isWin = item.number === bottom2Result;
              break;
            case "toad3":
              const sortedNumber = item.number.split('').sort().join('');
              const sortedResult = top3Result.split('').sort().join('');
              isWin = sortedNumber === sortedResult;
              break;
            case "runTop":
              isWin = top3Result.includes(item.number);
              break;
            case "runBottom":
              isWin = bottom2Result.includes(item.number);
              break;
          }

          if (isWin) {
            // Pay rate is already halved at bet placement time for half-payment numbers
            // So we calculate win amount directly without additional halving
            winAmount = parseFloat(item.amount) * parseFloat(item.payRate);
            hasWinner = true;
          }

          const newStatus = isWin ? "won" : "lost";

          // Track status changes for result corrections
          if (isResultCorrection && previousItemStatus !== newStatus) {
            statusChanges++;
          }

          // Queue item update
          itemUpdates.push({
            id: item.id,
            status: newStatus,
            winAmount: winAmount.toString(),
          });

          // Process allocations for this item (from pre-fetched data)
          const allocations = allocationsByItemId.get(item.id) || [];
          for (const alloc of allocations) {
            // Calculate win for this allocation based on passthroughAmount (total received) and payRate
            // This ensures water money (partial share) win amounts are accurately captured in the clearing totals.
            // Use alloc.payRate (the rate for this specific allocation) instead of item.payRate
            const passthroughAmt = alloc.passthroughAmount ?? alloc.amount;
            const allocWin = isWin ? parseFloat(passthroughAmt) * parseFloat(alloc.payRate || item.payRate) : 0;
            allocUpdates.push({
              id: alloc.id,
              status: newStatus,
              winAmount: allocWin.toString(),
            });
          }

          betTotalWin += winAmount;
        }

        const newBetStatus = hasWinner ? "won" : "lost";

        // Track previous winners for correction stats
        if (isResultCorrection && previousBetStatus === "won") {
          previousWinners++;
        }

        betUpdates.push({
          id: bet.id,
          totalWin: betTotalWin.toString(),
          status: newBetStatus,
        });

        const oldTotalWin = parseFloat(bet.totalWin || "0");
        const change = betTotalWin - oldTotalWin;
        if (change !== 0) {
          userWinChanges.set(bet.userId, (userWinChanges.get(bet.userId) || 0) + change);
        }

        totalProcessed++;
        if (hasWinner) totalWinners++;
      }

      // ====== BULK WRITE & CREDIT UPDATE IN SINGLE TRANSACTION ======

      const writeStart = Date.now();
      const CHUNK_SIZE = 500;
      const userNewCredits = new Map<string, number>();

      try {
        await db.transaction(async (tx) => {
          // 1. Bulk update bets in chunks of 500
          if (betUpdates.length > 0) {
            for (let i = 0; i < betUpdates.length; i += CHUNK_SIZE) {
              const chunk = betUpdates.slice(i, i + CHUNK_SIZE);
              await bulkUpdateBets(chunk, tx);
            }
          }

          // 2. Bulk update bet items in chunks of 500
          if (itemUpdates.length > 0) {
            for (let i = 0; i < itemUpdates.length; i += CHUNK_SIZE) {
              const chunk = itemUpdates.slice(i, i + CHUNK_SIZE);
              await bulkUpdateBetItems(chunk, tx);
            }
          }

          // 3. Bulk update allocations in chunks of 500
          if (allocUpdates.length > 0) {
            for (let i = 0; i < allocUpdates.length; i += CHUNK_SIZE) {
              const chunk = allocUpdates.slice(i, i + CHUNK_SIZE);
              await bulkUpdateAllocations(chunk, tx);
            }
          }

          // 4. Update member credits based on net winning changes
          if (userWinChanges.size > 0) {
            const sortedUserIds = Array.from(userWinChanges.keys()).sort();
            const txLogs: any[] = [];

            for (const userId of sortedUserIds) {
              const change = userWinChanges.get(userId)!;
              const [row] = await tx.update(users)
                .set({
                  credit: sql`COALESCE(${users.credit}::numeric, 0) + ${change}::numeric`,
                  updatedAt: new Date(),
                })
                .where(eq(users.id, userId))
                .returning({ id: users.id, credit: users.credit });
              if (!row) continue;

              const newCredit = parseFloat(row.credit || "0");
              const currentCredit = newCredit - change;
              userNewCredits.set(userId, newCredit);

              txLogs.push({
                userId,
                amount: change.toString(),
                type: change > 0 ? "add" : "withdraw",
                balanceBefore: currentCredit.toString(),
                balanceAfter: newCredit.toString(),
                note: isResultCorrection 
                  ? `แก้ไขผลรางวัล (ยอดชนะสุทธิ) งวด ${existingRound.roundKey}` 
                  : `ถูกรางวัลหวย งวด ${existingRound.roundKey}`,
                createdBy: null,
              });
            }

            // Batch insert credit transaction records in chunks of 500
            if (txLogs.length > 0) {
              for (let i = 0; i < txLogs.length; i += 500) {
                const chunk = txLogs.slice(i, i + 500);
                await tx.insert(creditTransactions).values(chunk);
              }
            }
          }
        });
      } catch (txErr) {
        // Restore round's previous state if transaction failed mid-way
        await storage.updateLotteryRound(roundId, {
          top3Result: previousResults ? previousResults.top3Result : existingRound.top3Result,
          top2Result: previousResults ? previousResults.top2Result : existingRound.top2Result,
          bottom2Result: previousResults ? previousResults.bottom2Result : existingRound.bottom2Result,
          resultAnnounced: isResultCorrection,
          isOpen: existingRound.isOpen,
        }).catch(() => {});
        throw txErr;
      }

      // Synchronize Redis Wallet via atomic DELTA (never overwrites concurrent Frontend bet deductions!)
      if (userWinChanges.size > 0) {
        const creditUpdateStart = Date.now();
        await Promise.all(
          Array.from(userWinChanges.entries()).map(async ([userId, delta]) => {
            affectedCreditUserIds.push(userId);
            storage.clearUserCache(userId);
            await adjustRedisCreditIfExists(userId, delta).catch(err => {
              console.error(`[RESULT][${source}] Redis credit delta sync error for user ${userId}:`, err);
            });
          })
        );
        console.log(`[RESULT][${source}] Updated credits for ${userWinChanges.size} users in ${Date.now() - creditUpdateStart}ms`);
      }

      const totalTime = Date.now() - startTime;
      const writeTime = Date.now() - writeStart;
      console.log(`[RESULT][${source}] Round ${roundId}: Processed ${totalProcessed} bets, ${allItems.length} items, ${allAllocations.length} allocations in ${totalTime}ms (write: ${writeTime}ms)`);
    }

    // ====== ขั้นที่ 3 (หลังตรวจครบ 100% เท่านั้น): เปลี่ยนสถานะเป็น resultAnnounced: true ======
    const updated = await storage.updateLotteryRound(roundId, {
      top3Result,
      top2Result,
      bottom2Result,
      resultAnnounced: true,
      isOpen: false,
    });

    if (!updated) {
      throw new ResultProcessingError("ไม่พบงวดหวยนี้", 404);
    }

    // Build response with correction info if applicable
    const response: any = {
      ...updated,
      processed: {
        totalBets: totalProcessed,
        totalWinners,
      },
    };

    if (isResultCorrection) {
      response.correction = {
        isCorrection: true,
        previousResults,
        previousWinners,
        newWinners: totalWinners,
        statusChanges,
        message: `แก้ไขผลรางวัลสำเร็จ คำนวณบิลใหม่ทั้งหมด ${totalProcessed} บิล`,
      };
      console.log(`[RESULT CORRECTION][${source}] Complete: ${statusChanges} items changed status, ${previousWinners} -> ${totalWinners} winners`);
    }

    // Postponement Revert Logic: 
    // If the lottery has a postponedDate set, clear it now that the result is announced.
    // This ensures the lottery reverts to its original schedule for the next round.
    // We do this check AFTER successful result processing.
    if (existingRound.lotteryId) {
      const lottery = await storage.getLottery(existingRound.lotteryId);
      if (lottery && lottery.postponedDate) {
        console.log(`[POSTPONEMENT REVERT] Clearing postponedDate for lottery ${lottery.name} (${lottery.id}) after result announcement.`);
        await storage.clearLotteryPostponedDate(lottery.id);
      }

      // Cleanup: Clear Blocked and Half Payment numbers for this lottery
      // as they are round-specific (User Request: "เพราะคนละงวดกัน")
      // Applies to "advance betting" constraint too (cleared only after result is out)
      console.log(`[ROUND CLEANUP] Clearing Blocked/Half-Payment numbers for lottery ${roundId} (${updated.lotteryId})`);
      await Promise.all([
        storage.clearBlockedNumbers(updated.lotteryId),
        storage.clearHalfPaymentNumbers(updated.lotteryId)
      ]);
    }

    // ล้างข้อมูลสรุปซ้ำอีกรอบ และรัน await storage.summarizeRound(roundId) ให้เสร็จสมบูรณ์
    try {
      await db.execute(sql`DELETE FROM agent_round_reports WHERE round_id = ${roundId}`);
      await db.execute(sql`DELETE FROM user_round_summaries WHERE round_id = ${roundId}`);
      await storage.summarizeRound(roundId);
    } catch (dbErr) {
      console.error(`[ROUND UPDATE] Failed to refresh round summaries for round ${roundId}:`, dbErr);
    }

    // ล้างแคชรายงานทั้งหมด + ล้าง limit keys ของงวดที่ออกผลแล้วออกจาก Redis เพื่อคืนพื้นที่ 256MB
    await Promise.all([
      delCacheByPattern("lotteries:today:*"),
      delCacheByPattern("report:round:" + roundId + ":*"),
      clearRedisLimitsForRound(roundId),
    ]);
    storage.clearPendingReportCache();
    cache.invalidatePattern("summary");
    cache.invalidatePattern("member_report");
    cache.invalidatePattern("bills");

    // ส่งสัญญาณ Socket แบบเจาะจงห้อง (stats:update -> role:agent, credit:update -> เฉพาะผู้ที่ยอดเงินเปลี่ยน)
    socketEmit("stats:update", { roundId, source: "result-announced" });
    socketEmit("lottery:update", { lotteryId: updated.lotteryId });
    for (const uid of affectedCreditUserIds) {
      socketEmit("credit:update", { userId: uid });
    }

    // คำนวณรายงานเก็บเข้าแคชและฐานข้อมูล agent_round_reports สำหรับเอเย่นต์ทุกชั้นที่เกี่ยวข้อง
    // ใช้ usePrimary: true เพื่อกัน replication lag ทันทีหลังประกาศผล
    (async () => {
      try {
        const activeAgents = await db.execute(sql`
          WITH RECURSIVE involved_users AS (
            SELECT DISTINCT b.user_id as id
            FROM bets b
            WHERE b.round_id = ${roundId} AND b.status != 'cancelled'
            UNION
            SELECT DISTINCT bia.accepted_by_user_id as id
            FROM bet_item_allocations bia
            INNER JOIN bet_items bi ON bi.id = bia.bet_item_id
            INNER JOIN bets b ON b.id = bi.bet_id
            WHERE b.round_id = ${roundId} AND b.status != 'cancelled' AND bia.status != 'cancelled'
            UNION
            SELECT u.parent_id as id
            FROM users u
            INNER JOIN involved_users iu ON u.id = iu.id
            WHERE u.parent_id IS NOT NULL AND u.parent_id != ''
          )
          SELECT DISTINCT u.id as "userId"
          FROM users u
          WHERE u.level != 'member'
            AND EXISTS (SELECT 1 FROM involved_users)
            AND (u.id IN (SELECT id FROM involved_users WHERE id IS NOT NULL) OR u.level = 'admin')
        `);
        
        const rows = (activeAgents as any).rows || (Array.isArray(activeAgents) ? activeAgents : []);
        if (rows.length > 0) {
          console.log(`[RESULT] Pre-populating Redis & DB report cache for ${rows.length} active agents of round ${roundId}...`);
          const roundTime = new Date(existingRound.roundDate).getTime();
          const startDate = new Date(roundTime - 24 * 60 * 60 * 1000);
          const endDate = new Date(roundTime + 24 * 60 * 60 * 1000);
          for (const row of rows) {
            try {
              await storage.getDownlineSummaryReportBatch(
                row.userId,
                { start: startDate, end: endDate },
                'settled',
                [existingRound.lotteryId],
                { usePrimary: true }
              );
            } catch (err) {
              console.error(`[RESULT] Failed to pre-populate report cache for agent ${row.userId}:`, err);
            }
          }
          console.log(`[RESULT] Finished pre-populating report cache for round ${roundId}.`);
        }
      } catch (err) {
        console.error(`[RESULT] Failed to fetch active agents for cache pre-population:`, err);
      }
    })();

    return response;
  } finally {
    inFlightRounds.delete(roundId);
    await releaseDistributedLock(lockKey, lockToken).catch(() => {});
  }
}

// ====== BULK UPDATE HELPERS using raw SQL for PostgreSQL ======

/**
 * Bulk update bet items using PostgreSQL UPDATE ... FROM (VALUES ...) pattern.
 * Updates status and winAmount for all items in a single query.
 */
async function bulkUpdateBetItems(updates: { id: string; status: "won" | "lost"; winAmount: string }[], tx?: any) {
  if (updates.length === 0) return;

  // Build VALUES clause
  const values = updates.map(u =>
    `('${u.id}', '${u.status}', ${parseFloat(u.winAmount)})`
  ).join(', ');

  const queryStr = `
    UPDATE bet_items AS bi
    SET status = v.new_status::bet_status,
        win_amount = v.new_win_amount
    FROM (VALUES ${values}) AS v(id, new_status, new_win_amount)
    WHERE bi.id = v.id::varchar
  `;

  if (tx) {
    await tx.execute(sql.raw(queryStr));
  } else {
    await pool.query(queryStr);
  }
}

/**
 * Bulk update bet item allocations using PostgreSQL UPDATE ... FROM (VALUES ...) pattern.
 */
async function bulkUpdateAllocations(updates: { id: string; status: "won" | "lost"; winAmount: string }[], tx?: any) {
  if (updates.length === 0) return;

  const values = updates.map(u =>
    `('${u.id}', '${u.status}', ${parseFloat(u.winAmount)})`
  ).join(', ');

  const queryStr = `
    UPDATE bet_item_allocations AS bia
    SET status = v.new_status::bet_status,
        win_amount = v.new_win_amount
    FROM (VALUES ${values}) AS v(id, new_status, new_win_amount)
    WHERE bia.id = v.id::varchar
  `;

  if (tx) {
    await tx.execute(sql.raw(queryStr));
  } else {
    await pool.query(queryStr);
  }
}

/**
 * Bulk update bets using PostgreSQL UPDATE ... FROM (VALUES ...) pattern.
 */
async function bulkUpdateBets(updates: { id: string; totalWin: string; status: "won" | "lost" }[], tx?: any) {
  if (updates.length === 0) return;

  const values = updates.map(u =>
    `('${u.id}', ${parseFloat(u.totalWin)}, '${u.status}')`
  ).join(', ');

  const queryStr = `
    UPDATE bets AS b
    SET total_win = v.new_total_win,
        status = v.new_status::bet_status
    FROM (VALUES ${values}) AS v(id, new_total_win, new_status)
    WHERE b.id = v.id::varchar
  `;

  if (tx) {
    await tx.execute(sql.raw(queryStr));
  } else {
    await pool.query(queryStr);
  }
}
