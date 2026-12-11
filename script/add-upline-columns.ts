import pg from "pg";
import "dotenv/config";

const { Pool } = pg;

async function addColumnsSafely() {
  console.log("Connecting to database...");
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    console.log("Checking and adding upline_passthrough column...");
    await pool.query(`ALTER TABLE user_round_summaries ADD COLUMN IF NOT EXISTS upline_passthrough numeric(15,2) DEFAULT '0' NOT NULL`);
    
    console.log("Checking and adding upline_commission column...");
    await pool.query(`ALTER TABLE user_round_summaries ADD COLUMN IF NOT EXISTS upline_commission numeric(15,2) DEFAULT '0' NOT NULL`);
    
    console.log("Checking and adding upline_win_amount column...");
    await pool.query(`ALTER TABLE user_round_summaries ADD COLUMN IF NOT EXISTS upline_win_amount numeric(15,2) DEFAULT '0' NOT NULL`);

    console.log("✅ Successfully added all 3 columns to user_round_summaries table.");
  } catch (error) {
    console.error("❌ Error adding columns:", error);
  } finally {
    await pool.end();
  }
}

addColumnsSafely();
