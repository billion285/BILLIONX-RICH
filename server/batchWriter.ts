import { db } from "./db";
import { bets, betItems, betItemAllocations, users, lotteryAccumulatedUsage } from "@shared/schema";
import { inArray, sql } from "drizzle-orm";
import { rollbackMultipleReservations, rollbackRedisCredit, deleteRedisCredit } from "./redis";
import { storage } from "./storage";

interface QueueItem {
  user: any;
  roundId: string;
  note: string | null | undefined;
  templateId: string | undefined;
  acceptedTotal: number;
  memberTotalCommission: number;
  acceptedBetItems: any[];
  allocations: any[];
  reservationEntries: any[];
  resolve: (res: { bet: any; blocked: any[]; summary: any }) => void;
  reject: (err: any) => void;
}

class BatchBetWriter {
  private queue: QueueItem[] = [];
  private timer: NodeJS.Timeout | null = null;
  private safetyInterval: NodeJS.Timeout | null = null;
  private processing = false;
  private shuttingDown = false;
  private readonly batchSize = 30;
  private readonly maxBatchItems = 800;
  private readonly maxBatchAllocations = 2500;
  private readonly delayMs = 5;
  private readonly maxQueueSize = 600;

  constructor() {
    // Background safety loop: process any leftovers if processing is idle
    this.safetyInterval = setInterval(() => {
      if (!this.processing && this.queue.length > 0) {
        this.processBatch();
      }
    }, 100);
  }

  get pendingCount(): number {
    return this.queue.length;
  }

  private rollbackQueuedItem(item: Omit<QueueItem, "resolve" | "reject">) {
    if (item.reservationEntries && item.reservationEntries.length > 0) {
      const valid = item.reservationEntries.filter((e: any) => e.amount > 0.001);
      if (valid.length > 0) {
        rollbackMultipleReservations(valid).catch((rErr) => {
          console.error("[BatchBetWriter] Early-reject Redis limit rollback error:", rErr);
        });
      }
    }
    const netDeduction = item.acceptedTotal - item.memberTotalCommission;
    if (netDeduction > 0) {
      rollbackRedisCredit(item.user.id, netDeduction).catch((rErr) => {
        console.error("[BatchBetWriter] Early-reject Redis credit rollback error:", rErr);
      });
    }
  }

  addBet(item: Omit<QueueItem, "resolve" | "reject">): Promise<{ bet: any; blocked: any[]; summary: any }> {
    if (this.shuttingDown) {
      this.rollbackQueuedItem(item);
      return Promise.reject(new Error("503 Server is restarting (Please retry)"));
    }
    if (this.queue.length >= this.maxQueueSize) {
      this.rollbackQueuedItem(item);
      return Promise.reject(new Error("503 System busy (Please retry)"));
    }
    return new Promise((resolve, reject) => {
      this.queue.push({ ...item, resolve, reject });
      this.trigger();
    });
  }

  /**
   * Graceful shutdown: stop accepting new bets and flush all queued bets to PostgreSQL.
   */
  async drain(timeoutMs: number = 15000): Promise<void> {
    this.shuttingDown = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    const deadline = Date.now() + timeoutMs;
    while ((this.queue.length > 0 || this.processing) && Date.now() < deadline) {
      if (!this.processing && this.queue.length > 0) {
        await this.processBatch();
      } else {
        await new Promise((r) => setTimeout(r, 25));
      }
    }

    if (this.safetyInterval) {
      clearInterval(this.safetyInterval);
      this.safetyInterval = null;
    }
  }

  private takeNextBatch(): QueueItem[] {
    const batch: QueueItem[] = [];
    let itemCount = 0;
    let allocCount = 0;

    while (this.queue.length > 0 && batch.length < this.batchSize) {
      const next = this.queue[0];
      const nextItems = next.acceptedBetItems?.length || 0;
      const nextAllocs = next.allocations?.length || 0;

      // Always take at least 1 bet (even if a single huge bill exceeds thresholds)
      if (
        batch.length > 0 &&
        (itemCount + nextItems > this.maxBatchItems || allocCount + nextAllocs > this.maxBatchAllocations)
      ) {
        break;
      }

      batch.push(this.queue.shift()!);
      itemCount += nextItems;
      allocCount += nextAllocs;
    }

    return batch;
  }

  private trigger() {
    if (this.processing) return;
    let shouldFlushNow = this.queue.length >= this.batchSize;
    if (!shouldFlushNow && this.queue.length > 0) {
      let queuedItems = 0;
      for (let i = 0; i < this.queue.length; i++) {
        queuedItems += this.queue[i].acceptedBetItems?.length || 0;
        if (queuedItems >= this.maxBatchItems) {
          shouldFlushNow = true;
          break;
        }
      }
    }

    if (shouldFlushNow) {
      if (this.timer) {
        clearTimeout(this.timer);
        this.timer = null;
      }
      this.processBatch();
    } else if (!this.timer) {
      this.timer = setTimeout(() => {
        this.timer = null;
        this.processBatch();
      }, this.delayMs);
    }
  }

  private async processBatch() {
    if (this.processing || this.queue.length === 0) return;
    this.processing = true;

    const batch = this.takeNextBatch();
    const aggregatedAllocationsMap = new Map<string, { userId: string; roundId: string; betType: string; number: string; amount: number }>();

    try {
      // Sort userIds deterministically to prevent deadlocks with concurrent cancel/credit operations
      const userIds = Array.from(new Set(batch.map(b => b.user.id))).sort();

      const txOutcome = await db.transaction(async (tx) => {
        // 1. Lock & fetch latest credits for all unique users in this batch
        const latestUsers = await tx.select({ id: users.id, credit: users.credit })
          .from(users)
          .where(inArray(users.id, userIds))
          .for('update');

        const remainingCreditMap = new Map<string, number>();
        for (const u of latestUsers) {
          remainingCreditMap.set(u.id, parseFloat(u.credit || "0"));
        }

        // 2. Strictly validate fresh DB credit per bet (prevents free bets if Redis drifted or agent withdrew)
        //    Isolate failed users so innocent users in the same batch still succeed!
        const validBatch: QueueItem[] = [];
        const failedCreditItems: { item: QueueItem; freshCredit: number }[] = [];
        const userFinalCredits = new Map<string, number>();

        for (const b of batch) {
          const netDeduction = b.acceptedTotal - b.memberTotalCommission;
          const avail = remainingCreditMap.get(b.user.id) ?? 0;

          if (netDeduction > avail + 0.001) {
            failedCreditItems.push({ item: b, freshCredit: avail });
            continue;
          }

          const nextCredit = Math.max(0, avail - netDeduction);
          remainingCreditMap.set(b.user.id, nextCredit);
          userFinalCredits.set(b.user.id, nextCredit);
          validBatch.push(b);
        }

        if (validBatch.length === 0) {
          return { validBatch, failedCreditItems, formattedResults: [] as any[] };
        }

        // 3. Bulk Insert all valid Bets
        const createdBets = await tx.insert(bets).values(validBatch.map(b => ({
          userId: b.user.id,
          roundId: b.roundId,
          note: b.note || null,
          totalAmount: b.acceptedTotal.toString(),
          totalWin: "0",
          totalCommission: b.memberTotalCommission.toString(),
          status: "pending" as const,
          isOverflow: false,
          templateId: b.templateId || null,
        }))).returning();

        // 4. Bulk Insert all Bet Items
        const itemsToInsert: any[] = [];
        let globalItemCounter = 0;
        const itemMapping: { batchIdx: number; itemIndex: number; globalIdx: number }[] = [];

        for (let i = 0; i < validBatch.length; i++) {
          const b = validBatch[i];
          const cb = createdBets[i];

          for (const item of b.acceptedBetItems) {
            itemsToInsert.push({
              betId: cb.id,
              betType: item.betType,
              number: item.number,
              amount: item.amount.toString(),
              originalAmount: item.originalAmount.toString(),
              overflowAmount: "0",
              payRate: item.payRate.toString(),
              commissionRate: item.commissionRate.toString(),
              commission: (item.commission ?? 0).toString(),
              winAmount: "0",
              status: "pending" as const,
              acceptedByUserId: item.acceptedByUserId,
            });
            itemMapping.push({
              batchIdx: i,
              itemIndex: item.itemIndex,
              globalIdx: globalItemCounter++,
            });
          }
        }

        // Chunked insert (1,000 rows/chunk = max 12,000 bind params << PG's 65,535 limit)
        const createdItems: any[] = [];
        for (let i = 0; i < itemsToInsert.length; i += 1000) {
          const chunk = itemsToInsert.slice(i, i + 1000);
          const inserted = await tx.insert(betItems).values(chunk).returning();
          for (const row of inserted) {
            createdItems.push(row);
          }
        }

        const createdItemMap = new Map<string, string>();
        for (const mapping of itemMapping) {
          const createdItem = createdItems[mapping.globalIdx];
          if (createdItem) {
            createdItemMap.set(`${mapping.batchIdx}:${mapping.itemIndex}`, createdItem.id);
          }
        }

        // 5. Bulk Insert all Bet Item Allocations
        const allocationsToInsert: any[] = [];
        for (let i = 0; i < validBatch.length; i++) {
          const b = validBatch[i];
          if (b.allocations && b.allocations.length > 0) {
            for (const a of b.allocations) {
              const betItemId = createdItemMap.get(`${i}:${a.itemIndex}`);
              if (!betItemId) continue;

              const passthroughAmt = a.passthroughAmount ?? a.amount;
              const commissionBase = a.amount > 0 ? a.amount : passthroughAmt;

              allocationsToInsert.push({
                betItemId,
                acceptedByUserId: a.userId,
                acceptedByLevel: a.userLevel,
                amount: a.amount.toString(),
                passthroughAmount: passthroughAmt.toString(),
                payRate: a.payRate.toString(),
                commissionRate: a.commissionRate.toString(),
                commission: (commissionBase * (a.commissionRate / 100)).toString(),
              });
            }
          }
        }

        // Chunked insert (1,500 rows/chunk = max 12,000 bind params << PG's 65,535 limit)
        for (let i = 0; i < allocationsToInsert.length; i += 1500) {
          const chunk = allocationsToInsert.slice(i, i + 1500);
          await tx.insert(betItemAllocations).values(chunk);
        }

        // 6. Single Bulk UPDATE for all affected users' credit balances (1 query instead of N queries!)
        if (userFinalCredits.size > 0) {
          const creditValues = Array.from(userFinalCredits.entries()).map(
            ([userId, finalCredit]) => sql`(${userId}, ${finalCredit.toFixed(2)})`
          );
          await tx.execute(sql`
            UPDATE users AS u
            SET credit = v.new_credit::numeric,
                updated_at = NOW()
            FROM (VALUES ${sql.join(creditValues, sql`, `)}) AS v(id, new_credit)
            WHERE u.id = v.id::varchar
          `);
        }

        // Group created items by betId in O(M) instead of O(N*M)
        const itemsByBetId = new Map<string, any[]>();
        for (const item of createdItems) {
          let list = itemsByBetId.get(item.betId);
          if (!list) {
            list = [];
            itemsByBetId.set(item.betId, list);
          }
          list.push(item);
        }

        const formattedResults: any[] = [];
        for (let i = 0; i < validBatch.length; i++) {
          const cb = createdBets[i];
          formattedResults.push({
            bet: { ...cb, items: itemsByBetId.get(cb.id) || [] },
            blocked: [],
            summary: {
              acceptedAmount: validBatch[i].acceptedTotal,
              blockedAmount: 0,
              totalCharged: validBatch[i].acceptedTotal - validBatch[i].memberTotalCommission,
            }
          });
        }

        return { validBatch, failedCreditItems, formattedResults };
      });

      // 7. Handle individually rejected credit items (rollback their Redis reservations + evict Redis credit key)
      for (const { item } of txOutcome.failedCreditItems) {
        if (item.reservationEntries && item.reservationEntries.length > 0) {
          rollbackMultipleReservations(item.reservationEntries.filter((e: any) => e.amount > 0.001)).catch(rErr => {
            console.error("[BatchBetWriter] Redis limit rollback error:", rErr);
          });
        }
        // Delete Redis credit key instead of setRedisCredit so valid same-batch/concurrent deductions for this user are NEVER overwritten
        deleteRedisCredit(item.user.id).catch(() => {});
        storage.clearUserCache(item.user.id);
        item.reject(new Error("Insufficient credit"));
      }

      // 8. Resolve all valid promises with success & clear unique user caches
      const clearedUsers = new Set<string>();
      for (let i = 0; i < txOutcome.validBatch.length; i++) {
        const uid = txOutcome.validBatch[i].user.id;
        if (!clearedUsers.has(uid)) {
          clearedUsers.add(uid);
          storage.clearUserCache(uid);
        }
        txOutcome.validBatch[i].resolve(txOutcome.formattedResults[i]);
      }

      // 9. Aggregate upline allocations for persistent usage table (sorted deterministically to avoid deadlocks)
      for (const b of txOutcome.validBatch) {
        if (b.allocations && b.allocations.length > 0) {
          for (const a of b.allocations) {
            if (a.amount <= 0.001) continue;
            const aggKey = `${a.userId}:${b.roundId}:${a.betType}:${a.number}`;
            const existing = aggregatedAllocationsMap.get(aggKey);
            if (existing) {
              existing.amount += a.amount;
            } else {
              aggregatedAllocationsMap.set(aggKey, {
                userId: a.userId,
                roundId: b.roundId,
                betType: a.betType,
                number: a.number,
                amount: a.amount,
              });
            }
          }
        }
      }

      if (aggregatedAllocationsMap.size > 0) {
        const aggregatedValues = Array.from(aggregatedAllocationsMap.entries())
          .sort(([kA], [kB]) => kA.localeCompare(kB))
          .map(([, val]) => val);

        (async () => {
          for (let i = 0; i < aggregatedValues.length; i += 1500) {
            const chunk = aggregatedValues.slice(i, i + 1500);
            await db.insert(lotteryAccumulatedUsage)
              .values(chunk.map(a => ({
                userId: a.userId,
                roundId: a.roundId,
                betType: a.betType as any,
                number: a.number,
                accumulatedAmount: String(a.amount),
              })))
              .onConflictDoUpdate({
                target: [
                  lotteryAccumulatedUsage.userId,
                  lotteryAccumulatedUsage.roundId,
                  lotteryAccumulatedUsage.betType,
                  lotteryAccumulatedUsage.number,
                ],
                set: {
                  accumulatedAmount: sql`lottery_accumulated_usage.accumulated_amount + EXCLUDED.accumulated_amount`,
                  updatedAt: new Date(),
                },
              });
          }
        })().catch(err => console.error(`[BatchBetWriter] Dynamic usage upsert failed (non-critical):`, err.message));
      }

    } catch (err: any) {
      console.error("[BatchBetWriter] Batch transaction failed:", err.message);

      // Rollback Redis reservations and credits for the entire failed batch
      for (const b of batch) {
        if (b.reservationEntries && b.reservationEntries.length > 0) {
          rollbackMultipleReservations(b.reservationEntries.filter((e: any) => e.amount > 0.001)).catch(rErr => {
            console.error("[BatchBetWriter] Redis rollback error:", rErr);
          });
        }
        const netDeduction = b.acceptedTotal - b.memberTotalCommission;
        if (netDeduction > 0) {
          rollbackRedisCredit(b.user.id, netDeduction).catch(rErr => {
            console.error("[BatchBetWriter] Redis credit rollback error:", rErr);
          });
        }
      }

      for (const b of batch) {
        b.reject(err);
      }
    } finally {
      this.processing = false;
      if (this.queue.length > 0) {
        this.trigger();
      }
    }
  }
}

export const batchBetWriter = new BatchBetWriter();
