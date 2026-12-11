const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

async function run() {
  const client = await pool.connect();
  try {
    console.log("--- SITE SETTINGS ---");
    const settings = await client.query("SELECT * FROM site_settings LIMIT 1");
    console.log(JSON.stringify(settings.rows[0], null, 2));

    console.log("\n--- TARGET LOTTERY (อังกฤษ VIP) ---");
    const lotto = await client.query("SELECT id, name, external_slug, config FROM lotteries WHERE name ILIKE '%อังกฤษ VIP%'");
    console.log(JSON.stringify(lotto.rows, null, 2));

    if (lotto.rows.length > 0) {
        const id = lotto.rows[0].id;
        console.log("\n--- LATEST ROUND ---");
        const round = await client.query("SELECT * FROM lottery_rounds WHERE lottery_id = $1 ORDER BY created_at DESC LIMIT 1", [id]);
        console.log(JSON.stringify(round.rows[0], null, 2));
    }
  } catch (err) {
    console.error(err);
  } finally {
    client.release();
    pool.end();
  }
}

run();
