import 'dotenv/config';
import { db } from './server/db.ts';
import { sql, eq, and, gt } from 'drizzle-orm';
import { DatabaseStorage } from './server/storage.ts';
import { lotteryRounds } from './shared/schema.ts';
import { subDays } from 'date-fns';

async function prewarmCache() {
  const storage = new DatabaseStorage();
  const threshold = subDays(new Date(), 15);
  console.log(`Prewarming cache for rounds since ${threshold.toISOString()}...`);
  
  const rounds = await db.select().from(lotteryRounds).where(and(eq(lotteryRounds.resultAnnounced, true), gt(lotteryRounds.roundDate, threshold)));
  
  console.log(`Found ${rounds.length} rounds to prewarm.`);
  
  for (const round of rounds) {
    console.log(`Prewarming round ${round.id} (${round.roundDate})...`);
    const activeAgents = await db.execute(sql`
        SELECT DISTINCT bia.accepted_by_user_id as "userId"
        FROM bet_item_allocations bia
        INNER JOIN bet_items bi ON bi.id = bia.bet_item_id
        INNER JOIN bets b ON b.id = bi.bet_id
        WHERE b.round_id = ${round.id}
          AND b.status != 'cancelled'
          AND bia.status != 'cancelled'
    `);
    const agentRows = (activeAgents as any).rows || [];
    
    for (const agentRow of agentRows) {
        try {
            await storage.getDownlineSummaryReportBatch(agentRow.userId, { start: round.roundDate, end: round.roundDate }, 'settled');
        } catch (err) {
            console.error(`  Failed for agent ${agentRow.userId}:`, err);
        }
    }
  }
  console.log("Prewarming complete!");
  process.exit(0);
}
prewarmCache();
