import 'dotenv/config';
import { db } from './server/db.ts';
import { sql } from 'drizzle-orm';
import { DatabaseStorage } from './server/storage.ts';

async function run() {
  const storage = new DatabaseStorage();
  console.log("Starting benchmark for atm8mjy last week...");
  const start = Date.now();
  try {
    const users = await db.execute(sql`SELECT id FROM users WHERE username = 'atm8mjy' LIMIT 1`);
    if (users.rows.length === 0) throw new Error("No user");
    const adminId = users.rows[0].id;
    
    const res = await storage.getDownlineSummaryReportBatch(adminId, { start: '2026-07-27', end: '2026-08-02' }, 'settled');
    
    const duration = Date.now() - start;
    console.log(`Benchmark finished in ${duration}ms`);
    console.log(`Result rows: ${res.length}`);
  } catch (err) {
    console.error("Error:", err);
  }
  process.exit(0);
}
run();
