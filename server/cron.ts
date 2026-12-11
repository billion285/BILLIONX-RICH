import cron from "node-cron";
import { db, pool } from "./db";
import { sql, lt, inArray, eq } from "drizzle-orm";
import { creditTransactions, notifications, bets, numberLimits, blockedNumbers, halfPaymentNumbers, lotteryRounds, archivalLogs, lotteryAccumulatedUsage } from "@shared/schema";
import { subDays } from "date-fns";
import { storage } from "./storage";
import { redis, acquireDistributedLock, releaseDistributedLock } from "./redis";

// Batch size for deletion to prevent table locking
const BATCH_SIZE = 1000;

async function cleanupTable(tableName: string, tableConfig: any, dateField: any, thresholdDate: Date) {
    let totalDeleted = 0;

    console.log(`[Cleanup] Starting cleanup for ${tableName}...`);

    try {
        while (true) {
            // Find IDs of records to delete (Batch Fetch)
            const records = await db.select({ id: tableConfig.id })
                .from(tableConfig)
                .where(lt(dateField, thresholdDate))
                .limit(BATCH_SIZE);

            if (records.length === 0) {
                break; // No more records to delete
            }

            const idsToDelete = records.map(r => r.id);

            // Delete by IDs
            await db.delete(tableConfig)
                .where(inArray(tableConfig.id, idsToDelete));

            totalDeleted += idsToDelete.length;
            console.log(`[Cleanup] ${tableName}: Deleted batch of ${idsToDelete.length} records.`);

            // Small pause to let DB breathe
            await new Promise(resolve => setTimeout(resolve, 500));
        }

        console.log(`[Cleanup] Finished ${tableName}. Total deleted: ${totalDeleted} records.`);
    } catch (error) {
        console.error(`[Cleanup] Error cleaning ${tableName}:`, error);
    }
}

async function cleanupRoundLinkedData(archivedRoundIds: string[], thresholdDate?: Date) {
    try {
        if (archivedRoundIds.length > 0) {
            console.log(`[Cleanup] Cleaning round-linked data for ${archivedRoundIds.length} archived rounds...`);

            // 1. number_limits — these are per-round and no longer needed
            await db.delete(numberLimits)
                .where(inArray(numberLimits.roundId, archivedRoundIds));

            // 2. blocked_numbers — those tied to specific rounds
            await db.delete(blockedNumbers)
                .where(inArray(blockedNumbers.roundId, archivedRoundIds));

            // 3. half_payment_numbers — those tied to specific rounds
            await db.delete(halfPaymentNumbers)
                .where(inArray(halfPaymentNumbers.roundId, archivedRoundIds));

            // 4. lottery_accumulated_usage — per-round accumulated usage
            await db.delete(lotteryAccumulatedUsage)
                .where(inArray(lotteryAccumulatedUsage.roundId, archivedRoundIds));

            console.log(`[Cleanup] Deleted round-linked data for ${archivedRoundIds.length} archived rounds.`);
        }

        // Also clean up round-linked data for settled rounds older than 30 days that had 0 bets
        if (thresholdDate) {
            await db.execute(sql`
                DELETE FROM number_limits
                WHERE round_id IN (
                    SELECT lr.id FROM lottery_rounds lr
                    WHERE lr.round_date < ${thresholdDate}
                      AND lr.result_announced = true
                      AND NOT EXISTS (SELECT 1 FROM bets b WHERE b.round_id = lr.id)
                )
            `);
            await db.execute(sql`
                DELETE FROM blocked_numbers
                WHERE round_id IN (
                    SELECT lr.id FROM lottery_rounds lr
                    WHERE lr.round_date < ${thresholdDate}
                      AND lr.result_announced = true
                      AND NOT EXISTS (SELECT 1 FROM bets b WHERE b.round_id = lr.id)
                )
            `);
            await db.execute(sql`
                DELETE FROM half_payment_numbers
                WHERE round_id IN (
                    SELECT lr.id FROM lottery_rounds lr
                    WHERE lr.round_date < ${thresholdDate}
                      AND lr.result_announced = true
                      AND NOT EXISTS (SELECT 1 FROM bets b WHERE b.round_id = lr.id)
                )
            `);
            await db.execute(sql`
                DELETE FROM lottery_accumulated_usage
                WHERE round_id IN (
                    SELECT lr.id FROM lottery_rounds lr
                    WHERE lr.round_date < ${thresholdDate}
                      AND lr.result_announced = true
                      AND NOT EXISTS (SELECT 1 FROM bets b WHERE b.round_id = lr.id)
                )
            `);
        }
    } catch (error) {
        console.error(`[Cleanup] Error cleaning round-linked data:`, error);
    }
}

async function cleanupOldNotifications(thresholdDate: Date) {
    console.log(`[Cleanup] Cleaning notifications older than ${thresholdDate.toISOString()}...`);
    try {
        const result = await db.execute(sql`
            DELETE FROM notifications
            WHERE created_at < ${thresholdDate}
        `);
        // We use rowCount if available, otherwise just log success
        console.log(`[Cleanup] Successfully deleted old notifications.`);
    } catch (error) {
        console.error(`[Cleanup] Error cleaning old notifications:`, error);
    }
}

async function saveArchivalLog(log: {
    status: string;
    roundsProcessed: number;
    billsDeleted: number;
    summariesCreated: number;
    message: string;
    durationMs: number;
}) {
    try {
        await db.insert(archivalLogs).values({
            status: log.status,
            roundsProcessed: log.roundsProcessed,
            billsDeleted: log.billsDeleted,
            summariesCreated: log.summariesCreated,
            message: log.message,
            durationMs: log.durationMs,
        });

        // Keep only last 30 logs to avoid storage growth
        await db.execute(sql`
            DELETE FROM archival_logs
            WHERE id NOT IN (
                SELECT id FROM archival_logs ORDER BY run_date DESC LIMIT 30
            )
        `);
    } catch (err) {
        console.error("[Cron] Failed to save archival log:", err);
    }
}

import { runLivePreAggregation } from "./pre-aggregation";

export function setupCronJobs() {
    console.log("[Cron] Initializing cron jobs...");

    // Start Live Pre-Aggregation Background Worker (Runs every 10 seconds)
    // This pre-calculates the "Pending Results" report to prevent DB hanging when agents view it
    setInterval(() => {
        runLivePreAggregation().catch(err => {
            console.error("[Cron] Error in Live Pre-Aggregation:", err);
        });
    }, 10000);
    console.log("[Cron] Live Pre-Aggregation worker started (10s interval)");

    // Schedule task to run strictly at 02:00 AM Thailand time every day (immune to container TZ setting)
    // Format: Minute Hour DayOfMonth Month DayOfWeek
    cron.schedule("0 2 * * *", async () => {
        const lockToken = await acquireDistributedLock("lock:cron:cleanup", 3600);
        if (!lockToken) {
            console.log("[Cron] Daily Cleanup lock already acquired by another instance. Skipping.");
            return;
        }
        try {
        console.log("[Cron] Running Daily Archival & Cleanup (02:00 AM Thailand)...");

        const startTime = Date.now();
        const thresholdDate = subDays(new Date(), 30);
        console.log(`[Cron] Archiving/Cleaning data older than: ${thresholdDate.toISOString()}`);

        let totalRoundsProcessed = 0;
        let totalBillsDeleted = 0;
        let totalSummariesCreated = 0;
        let logMessages: string[] = [];
        let jobStatus = "success";

        try {
            // 1. Archival Process for Lottery Rounds
            const roundsToArchive = await storage.getRoundsToArchive(thresholdDate);
            console.log(`[Cron] Found ${roundsToArchive.length} rounds to archive.`);
            logMessages.push(`พบ ${roundsToArchive.length} รอบที่ต้อง archive`);

            const archivedRoundIds: string[] = [];

            for (const round of roundsToArchive) {
                try {
                    console.log(`[Cron] Processing archival for round ${round.id} (${round.roundDate})...`);

                    // Check if round has any active (non-cancelled) bets
                    const activeBetsRes = await db.execute(sql`
                        SELECT COUNT(*)::int as count
                        FROM bets
                        WHERE round_id = ${round.id} AND status != 'cancelled'
                    `);
                    const activeBetsCount = Number(((activeBetsRes as any).rows?.[0]?.count) || 0);

                    if (activeBetsCount > 0) {
                        // ขั้นที่ 1: คำนวณและบันทึก agent_round_reports ของเอเย่นต์ทุกคนจากบิลดิบจริงให้เสร็จก่อน
                        const activeAgents = await db.execute(sql`
                            WITH RECURSIVE involved_users AS (
                                SELECT DISTINCT b.user_id as id
                                FROM bets b
                                WHERE b.round_id = ${round.id} AND b.status != 'cancelled'
                                UNION
                                SELECT DISTINCT bia.accepted_by_user_id as id
                                FROM bet_item_allocations bia
                                INNER JOIN bet_items bi ON bi.id = bia.bet_item_id
                                INNER JOIN bets b ON b.id = bi.bet_id
                                WHERE b.round_id = ${round.id} AND b.status != 'cancelled' AND bia.status != 'cancelled'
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
                        const agentRows = (activeAgents as any).rows || [];

                        const existingReportsRes = await db.execute(sql`
                            SELECT user_id as "userId"
                            FROM agent_round_reports
                            WHERE round_id = ${round.id}
                        `);
                        const existingAgentIds = new Set(((existingReportsRes as any).rows || []).map((r: any) => r.userId));

                        const roundTime = new Date(round.roundDate).getTime();
                        const startDate = new Date(roundTime - 24 * 60 * 60 * 1000);
                        const endDate = new Date(roundTime + 24 * 60 * 60 * 1000);

                        for (const agentRow of agentRows) {
                            if (!existingAgentIds.has(agentRow.userId) && redis) {
                                await redis.del(`report:round:${round.id}:${agentRow.userId}:settled`).catch(() => {});
                            }
                            await storage.getDownlineSummaryReportBatch(
                                agentRow.userId,
                                { start: startDate, end: endDate },
                                'settled',
                                [round.lotteryId],
                                { usePrimary: true }
                            );
                        }

                        // ขั้นที่ 2: คำนวณและบันทึก summarizeRound() (user_round_summaries)
                        await storage.summarizeRound(round.id);
                        totalSummariesCreated++;

                        // ขั้นที่ 3: ตรวจสอบว่าทั้ง 2 ตารางมีข้อมูลครบถ้วนแล้วเท่านั้น จึงจะลบโพย
                        const [verifyAgentRes, verifySummaryRes] = await Promise.all([
                            db.execute(sql`
                                SELECT COUNT(DISTINCT user_id)::int as count
                                FROM agent_round_reports
                                WHERE round_id = ${round.id}
                            `),
                            db.execute(sql`
                                SELECT COUNT(*)::int as count
                                FROM user_round_summaries
                                WHERE round_id = ${round.id}
                            `)
                        ]);

                        const savedAgentCount = Number(((verifyAgentRes as any).rows?.[0]?.count) || 0);
                        const savedSummaryCount = Number(((verifySummaryRes as any).rows?.[0]?.count) || 0);

                        if (agentRows.length > 0 && savedAgentCount < agentRows.length) {
                            throw new Error(`Verification failed: agent_round_reports incomplete (${savedAgentCount}/${agentRows.length}) for round ${round.id}`);
                        }
                        if (savedSummaryCount === 0) {
                            throw new Error(`Verification failed: user_round_summaries is empty (0 rows) for round ${round.id}`);
                        }
                    }

                    // B. Delete detailed bills (Cascades to bet_items and bet_item_allocations)
                    const deletedBills = await storage.deleteRoundData(round.id, 100, 1000);
                    totalBillsDeleted += deletedBills;
                    totalRoundsProcessed++;
                    
                    console.log(`[Cron] Finished archival for round ${round.id}. Total bills deleted: ${deletedBills}`);
                    archivedRoundIds.push(round.id);
                } catch (roundError: any) {
                    console.error(`[Cron] Error processing round ${round.id}, skipping deletion:`, roundError);
                    logMessages.push(`⚠️ Error round ${round.id}: ${roundError.message}`);
                    jobStatus = "partial";
                    // Continue with next round without deleting bills for this failed round
                }
            }

            // 2. Round-linked data cleanup
            await cleanupRoundLinkedData(archivedRoundIds, thresholdDate);

            // 3. Independent data cleanup (Notifications)
            await cleanupOldNotifications(thresholdDate);

            // 4. Run VACUUM ANALYZE to defragment tables and return freed memory buffers to OS
            console.log("[Cron] Running VACUUM ANALYZE to reclaim RAM and defragment database tables...");
            try {
              // Dedicated connection with statement_timeout disabled (pool default is 60s, which would cancel VACUUM)
              const vacuumClient = await pool.connect();
              try {
                await vacuumClient.query("SET statement_timeout = 0");
                await vacuumClient.query("VACUUM ANALYZE");
              } finally {
                await vacuumClient.query("RESET statement_timeout").catch(() => {});
                vacuumClient.release();
              }
              console.log("[Cron] VACUUM ANALYZE completed successfully.");
              logMessages.push("จัดเรียงและคืนพื้นที่ RAM/Disk สำเร็จ (VACUUM ANALYZE)");
            } catch (vErr: any) {
              console.error("[Cron] VACUUM ANALYZE warning:", vErr.message);
            }

            console.log("[Cron] Daily Archival & Cleanup Completed.");
        } catch (error: any) {
            console.error("[Cron] Critical error in daily cron job:", error);
            jobStatus = "error";
            logMessages.push(`❌ Critical error: ${error.message}`);
        }

        // Save log to database
        const durationMs = Date.now() - startTime;
        await saveArchivalLog({
            status: jobStatus,
            roundsProcessed: totalRoundsProcessed,
            billsDeleted: totalBillsDeleted,
            summariesCreated: totalSummariesCreated,
            message: logMessages.join(" | "),
            durationMs,
        });

        console.log(`[Cron] Archival log saved. Duration: ${(durationMs / 1000).toFixed(1)}s`);
        } finally {
            await releaseDistributedLock("lock:cron:cleanup", lockToken).catch(() => {});
        }
    }, { timezone: "Asia/Bangkok" });

    console.log("[Cron] Jobs scheduled: Daily Archival at 02:00 AM Asia/Bangkok (30-day retention)");

    // ─── AUTOMATED RENDER SCALING FOR PEAK HOURS ───
    // Disabled: We no longer need to scale up instances due to query optimizations.
    // cron.schedule("15 12 * * *", async () => {
    //     await scaleRenderService(3, `up-${new Date().toDateString()}`);
    // });

    // cron.schedule("0 14 * * *", async () => {
    //     await scaleRenderService(1, `down-${new Date().toDateString()}`);
    // });

    // console.log("[Cron] Jobs scheduled: Render Auto-Scaling (Up at 19:15 TH / Down at 21:00 TH)");
}

async function scaleRenderService(numInstances: number, lockKey: string) {
    const serviceId = process.env.RENDER_SERVICE_ID;
    const apiKey = process.env.RENDER_API_KEY;

    if (!serviceId || !apiKey) {
        console.log(`[Cron-Scale] Skipping Render scaling (Missing RENDER_SERVICE_ID or RENDER_API_KEY environment variables)`);
        return;
    }

    if (redis) {
        // Acquire distributed lock for 50 seconds to ensure only one instance executes this API call
        const acquired = await redis.set(`lock:scale:${lockKey}`, "true", "EX", 50, "NX");
        if (!acquired) {
            console.log(`[Cron-Scale] Scale lock already acquired by another instance. Skipping.`);
            return;
        }
    }

    console.log(`[Cron-Scale] Triggering Render scaling to ${numInstances} instances...`);

    try {
        const response = await fetch(`https://api.render.com/v1/services/${serviceId}/scale`, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${apiKey}`,
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            body: JSON.stringify({ numInstances }),
        });

        if (!response.ok) {
            const errText = await response.text();
            throw new Error(`Render API returned ${response.status}: ${errText}`);
        }

        console.log(`[Cron-Scale] Successfully scaled Render service to ${numInstances} instances.`);
    } catch (err: any) {
        console.error(`[Cron-Scale] Failed to scale Render service:`, err.message);
    }
}
