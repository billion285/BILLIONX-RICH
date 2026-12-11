/**
 * รัน migration เพิ่มคอลัมน์ push_to_upline_percent ใน risk_settings_overrides
 * ใช้เมื่อเจอ error: column "push_to_upline_percent" of relation "risk_settings_overrides" does not exist
 *
 * รัน: npx dotenv -e .env.local -- tsx scripts/run-push-upline-migration.ts
 * หรือ: npm run db:migrate:push-upline
 */
import { Pool } from 'pg';
import { readFileSync } from 'fs';
import { join } from 'path';
import * as dotenv from 'dotenv';

// โหลด .env.local ก่อน (หรือ .env)
dotenv.config({ path: join(process.cwd(), '.env.local') });
dotenv.config({ path: join(process.cwd(), '.env') });

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('❌ DATABASE_URL ไม่พบใน .env หรือ .env.local');
  process.exit(1);
}

const sql = `-- Add push_to_upline_percent to risk_settings_overrides
ALTER TABLE risk_settings_overrides
ADD COLUMN IF NOT EXISTS push_to_upline_percent NUMERIC(5,2);

COMMENT ON COLUMN risk_settings_overrides.push_to_upline_percent IS '% ที่ผลักขึ้นให้หัวสาย (ไม่ถือเอง)';`;

async function main() {
  const pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false },
  });
  try {
    await pool.query(sql);
    console.log('✅ เพิ่มคอลัมน์ push_to_upline_percent ใน risk_settings_overrides เรียบร้อยแล้ว');
  } catch (e: any) {
    console.error('❌ Error:', e.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

main();
