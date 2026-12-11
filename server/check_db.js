import pkg from 'pg';
const { Pool } = pkg;
import 'dotenv/config';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

async function checkRound() {
  const client = await pool.connect();
  try {
    console.log("=== Checking Lottery 'อังกฤษ VIP' ===");
    const lotteryRes = await client.query("SELECT * FROM lotteries WHERE name ILIKE '%อังกฤษ VIP%'");
    const lottery = lotteryRes.rows[0];
    
    if (!lottery) {
      console.log("Lottery not found!");
      return;
    }
    
    console.log(`ID: ${lottery.id}, Slug: ${lottery.external_slug}, Active: ${lottery.is_active}`);
    
    console.log("\n=== Checking Today's Round ===");
    const roundRes = await client.query(
      "SELECT * FROM lottery_rounds WHERE lottery_id = $1 ORDER BY round_date DESC LIMIT 1",
      [lottery.id]
    );
    const round = roundRes.rows[0];
    
    if (round) {
      console.log(`Round ID: ${round.id}`);
      console.log(`Round Date: ${round.round_date}`);
      console.log(`Last Attempt: ${round.auto_sync_last_attempt_at}`);
      console.log(`Last Error: ${round.auto_sync_last_error}`);
      console.log(`Result Announced: ${round.result_announced}`);
      console.log(`Results: ${round.top3_result}/${round.top2_result}/${round.bottom2_result}`);
    } else {
      console.log("No rounds found.");
    }

    const settingsRes = await client.query("SELECT * FROM site_settings LIMIT 1");
    const settings = settingsRes.rows[0];
    console.log("\n=== Global Settings ===");
    console.log(`Sync Enabled: ${settings.lotto_sync_enabled}`);
    console.log(`API Key Prefix: ${settings.lotto_api_key?.substring(0, 5)}...`);

  } finally {
    client.release();
    await pool.end();
  }
}

checkRound().catch(console.error);
