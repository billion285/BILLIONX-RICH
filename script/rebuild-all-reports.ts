import "dotenv/config";
import { db } from "../server/db";
import { DatabaseStorage } from "../server/storage";
import { sql } from "drizzle-orm";

async function main() {
    const storage = new DatabaseStorage();

    console.log("--- Starting Full Report Rebuild ---");

    // 1. Clear L2 cache (agent_round_reports)
    console.log("Clearing L2 cache (agent_round_reports)...");
    try {
        await db.execute(sql`TRUNCATE TABLE agent_round_reports`);
    } catch (e) {
        console.log("Could not truncate agent_round_reports, continuing...", e);
    }

    // 2. Clear L1 cache (Redis)
    try {
        const { getRedisClient } = await import("../server/redis");
        const redis = await getRedisClient();
        if (redis) {
            console.log("Clearing Redis cache for reports...");
            let cursor = '0';
            do {
                const res = await redis.scan(cursor, 'MATCH', 'report:round:*', 'COUNT', 1000);
                cursor = res[0];
                const keys = res[1];
                if (keys.length > 0) {
                    await redis.del(...keys);
                }
            } while (cursor !== '0');
        } else {
             console.log("Redis not enabled.");
        }
    } catch (e) {
        console.log("Redis not available or error clearing: " + e);
    }

    // 3. Set global date range strictly to Aug 3 - Aug 9
    let globalStart = new Date("2026-08-03T00:00:00.000Z");
    let globalEnd = new Date("2026-08-09T23:59:59.999Z");
    
    // Convert to local time appropriately if needed, but since it's UTC here, let's just use the exact boundaries for Aug 3 - 9 in UTC+7
    globalStart = new Date(2026, 7, 3, 0, 0, 0); // Month 7 is August in JS (0-indexed)
    globalEnd = new Date(2026, 7, 9, 23, 59, 59, 999);

    console.log(`Rebuilding from ${globalStart.toISOString()} to ${globalEnd.toISOString()}`);

    // 4. Get active agents (Optimized query)
    const activeAgents = await db.execute(sql`
        SELECT id as "userId", username
        FROM users 
        WHERE level != 'member'
    `);

    console.log(`Found ${activeAgents.rows.length} agents to rebuild.`);

    // 5. Fetch all rounds in the date range first
    const roundsList = await db.execute(sql`
        SELECT id, round_date
        FROM lottery_rounds
        WHERE result_announced = true 
        AND round_date >= ${globalStart} 
        AND round_date <= ${globalEnd}
        ORDER BY round_date ASC
    `);

    console.log(`Found ${roundsList.rows.length} rounds to process between Aug 3 and Aug 9.`);

    // 6. Process exactly ONE round at a time
    let roundCount = 0;
    for (const round of roundsList.rows) {
        roundCount++;
        const roundDate = new Date(round.round_date as string);
        
        console.log(`\n>>> Processing Round [${roundCount}/${roundsList.rows.length}]: ID=${round.id} Date=${roundDate.toISOString()}`);

        let agentCount = 0;
        for (const agent of activeAgents.rows) {
            agentCount++;
            process.stdout.write(`\r[Agent ${agentCount}/${activeAgents.rows.length}] Rebuilding for: ${agent.username}          `);
            try {
                // By passing the exact roundDate for both start and end, it fetches ONLY this 1 round!
                await storage.getDownlineSummaryReportBatch(agent.userId as string, { start: roundDate, end: roundDate }, 'settled');
            } catch (e) {
                console.error(`\nError rebuilding for ${agent.username} on round ${round.id}:`, e);
            }
        }
        console.log(); // Newline after round
    }

    console.log("--- Full Report Rebuild Completed ---");
}

main().catch(console.error).then(() => process.exit(0));
