import 'dotenv/config';
import { db } from './server/db.ts';
import { sql } from 'drizzle-orm';
import { redis } from './server/redis.ts';

async function run() {
  console.log("Removing premature summaries...");
  const res = await db.execute(sql`
    DELETE FROM user_round_summaries 
    WHERE round_id IN (SELECT DISTINCT round_id FROM bets)
  `);
  console.log("Deleted premature summaries:", res.rowCount);
  
  console.log("Clearing L2 cache...");
  await db.execute(sql`TRUNCATE TABLE agent_round_reports`);
  
  console.log("Clearing Redis (L1) cache...");
  if (redis) {
    await redis.flushdb();
    console.log("Redis flushed!");
  }
  
  console.log("ALL DONE!");
  process.exit(0);
}
run();
