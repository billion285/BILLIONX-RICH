import { db } from './server/db';
import { sql } from 'drizzle-orm';

async function run() {
  await db.execute(sql`ALTER TABLE bets ADD COLUMN IF NOT EXISTS cancelled_by VARCHAR(255) REFERENCES users(id);`);
  console.log('Done');
  process.exit(0);
}

run();
