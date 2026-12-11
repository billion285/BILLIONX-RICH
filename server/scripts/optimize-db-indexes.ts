import "dotenv/config";
import { db, pool } from "../db";
import { sql } from "drizzle-orm";

async function run() {
  console.log("Starting DB Index Optimization...");
  try {
    // Note: Drizzle executes queries inside a transaction by default in some configurations,
    // but CREATE INDEX CONCURRENTLY cannot run inside a transaction.
    // However, db.execute directly in postgres.js often runs outside transactions unless explicitly wrapped.
    
    // We will use the raw pool query to guarantee it is outside a transaction block
    // just in case Drizzle does something funky.
    const client = await pool.connect();
    
    try {
      console.log("Creating idx_bets_round_status_user...");
      await client.query(`CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_bets_round_status_user ON bets(round_id, status, user_id);`);
      console.log("✅ idx_bets_round_status_user created.");

      console.log("Creating idx_bet_items_bet_id_status...");
      await client.query(`CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_bet_items_bet_id_status ON bet_items(bet_id, status);`);
      console.log("✅ idx_bet_items_bet_id_status created.");

      console.log("Creating idx_bia_item_status_accepted...");
      await client.query(`CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_bia_item_status_accepted ON bet_item_allocations(bet_item_id, status, accepted_by_user_id);`);
      console.log("✅ idx_bia_item_status_accepted created.");

      console.log("All indexes created successfully!");
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Failed to create indexes:", error);
  }
  process.exit(0);
}

run();
