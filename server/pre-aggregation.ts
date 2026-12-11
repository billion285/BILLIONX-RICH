import { dbRead } from "./db";
import { sql } from "drizzle-orm";
import { storage } from "./storage";
import { cache } from "./cache";
import { publishCacheInvalidation } from "./redis";
import { socketEmit } from "./socket";

let isAggregating = false;
let lastStateSignature = "";
let lastComputedAt = 0;

export async function runLivePreAggregation() {
    if (isAggregating) return;
    
    try {
        isAggregating = true;
        const startCacheVersion = storage.getPendingCacheVersion();
        
        // 1. Smart Check: Check pending rounds (result_announced = false) and active bets via Read Replica
        const stateResult = await dbRead.execute(sql`
            SELECT
                COUNT(DISTINCT lr.id)::int AS "pendingRoundCount",
                COUNT(b.id)::int AS "betCount",
                COALESCE(SUM(b.total_amount), 0)::text AS "totalAmount"
            FROM lottery_rounds lr
            INNER JOIN bets b ON b.round_id = lr.id AND b.status != 'cancelled'
            WHERE lr.result_announced = false
        `);
        const stateRow = (stateResult as any).rows?.[0] || {};
        const pendingRoundCount = Number(stateRow.pendingRoundCount || 0);
        const currentBetCount = Number(stateRow.betCount || 0);
        const currentSignature = `${pendingRoundCount}:${currentBetCount}:${stateRow.totalAmount || "0"}`;
        const hasDataChanged = currentSignature !== lastStateSignature;
        
        if (currentBetCount === 0 || pendingRoundCount === 0) {
            if (lastStateSignature !== "" && hasDataChanged) {
                storage.clearPendingReportCache();
                cache.invalidatePattern("summary");
                socketEmit("stats:update", { source: "pre-aggregation" });
            }
            lastStateSignature = currentSignature;
            return; // No pending bets to aggregate
        }

        const now = Date.now();
        // Skip only if no bets/rounds changed AND the existing 25s cache is still fresh (< 15s old)
        if (!hasDataChanged && (now - lastComputedAt) < 15000) {
            return;
        }

        // 2. Fetch active hierarchy users (all levels above 'member') who have bets in pending rounds (including recently cancelled bets so their cache resets to 0) plus active admins
        const agentsResult = await dbRead.execute(sql`
            WITH RECURSIVE active_tree AS (
                SELECT DISTINCT u.id, u.parent_id, u.level, u.is_active
                FROM bets b
                INNER JOIN lottery_rounds lr ON lr.id = b.round_id
                INNER JOIN users u ON u.id = b.user_id
                WHERE lr.result_announced = false
                UNION
                SELECT p.id, p.parent_id, p.level, p.is_active
                FROM users p
                INNER JOIN active_tree at ON at.parent_id = p.id
            )
            SELECT DISTINCT id FROM active_tree
            WHERE level != 'member' AND is_active = true
            UNION
            SELECT id FROM users
            WHERE level = 'admin' AND is_active = true
        `);
        const agentIds: string[] = ((agentsResult as any).rows || []).map((r: any) => String(r.id));
        if (agentIds.length === 0) {
            lastStateSignature = currentSignature;
            lastComputedAt = Date.now();
            return;
        }

        // 3. Mimic the exact start/end time generation from routes.ts for 'today' (Thailand Time)
        // Calculate true Bangkok Calendar Date constraints to avoid server UTC rendering bugs
        const bkkOffset = 7 * 60 * 60 * 1000;
        const msBkk = Date.now() + bkkOffset;
        const d = new Date(msBkk);
        const y = d.getUTCFullYear();
        const m = d.getUTCMonth();
        const day = d.getUTCDate();

        const startDate = new Date(Date.UTC(y, m, day, 0, 0, 0, 0) - bkkOffset);
        const endDate = new Date(Date.UTC(y, m, day, 23, 59, 59, 999) - bkkOffset);

        // 4. Batch Pre-compute reports safely using the existing battle-tested function
        // We run a max of 3 concurrent queries to protect the Read Replica pool (pool size is 25-30)
        const CONCURRENCY = 3;
        for (let i = 0; i < agentIds.length; i += CONCURRENCY) {
            if (storage.getPendingCacheVersion() !== startCacheVersion) {
                // Result announcement occurred while worker was running; abort so fresh settled state wins
                return;
            }
            const batch = agentIds.slice(i, i + CONCURRENCY);
            await Promise.all(batch.map(async (userId: string) => {
                try {
                    const versionBefore = storage.getPendingCacheVersion();
                    // EXACT cacheKey matching routes.ts
                    const cacheKey = `summary:${userId}:${startDate.getTime()}:${endDate.getTime()}:pending:all`;
                    
                    // Compute fresh report via Read Replica using the exact same function as routes.ts
                    const report = await storage.getDownlineSummaryReportBatch(
                        userId,
                        { start: startDate, end: endDate },
                        'pending',
                        undefined,
                        { forceRefresh: true }
                    );
                    
                    // Store in both L1 Memory Cache and L2 Redis Cache in the exact format expected by cache.getOrFetch
                    if (storage.getPendingCacheVersion() === versionBefore) {
                        await cache.set(cacheKey, report, 25000);
                    }
                } catch (err) {
                    console.error(`[Pre-Aggregation] Error computing for agent ${userId}:`, err);
                }
            }));
        }

        // Update state signature only after successful sync without mid-flight invalidation
        if (storage.getPendingCacheVersion() === startCacheVersion) {
            lastStateSignature = currentSignature;
            lastComputedAt = Date.now();
            if (hasDataChanged) {
                // Notify peer server instance to clear its local L1 memory cache so it reads the fresh L2 Redis cache,
                // and notify open browsers on PendingResults to refresh with the updated totals
                await publishCacheInvalidation("summary_l1");
                socketEmit("stats:update", { source: "pre-aggregation" });
            }
        }

    } catch (err) {
        console.error("[Live Pre-Aggregation] Critical Error:", err);
    } finally {
        isAggregating = false;
    }
}
