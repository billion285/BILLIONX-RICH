import { Pool } from 'pg';

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
});

async function updateSchema() {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // Add tel column if not exists
        await client.query(`
      ALTER TABLE users 
      ADD COLUMN IF NOT EXISTS tel varchar(20)
    `);
        console.log("Added/Checked 'tel' column.");

        // Add line_id column if not exists
        await client.query(`
      ALTER TABLE users 
      ADD COLUMN IF NOT EXISTS line_id varchar(50)
    `);
        console.log("Added/Checked 'line_id' column.");

        // Add allowed_template_ids column if not exists
        await client.query(`
      ALTER TABLE users 
      ADD COLUMN IF NOT EXISTS allowed_template_ids jsonb DEFAULT '[]'
    `);
        console.log("Added/Checked 'allowed_template_ids' column.");

        // Add template_id column to bets table if not exists
        await client.query(`
      ALTER TABLE bets 
      ADD COLUMN IF NOT EXISTS template_id varchar
    `);
        console.log("Added/Checked 'template_id' column in bets table.");

        await client.query('COMMIT');
        console.log("Schema update completed successfully.");
    } catch (e) {
        await client.query('ROLLBACK');
        console.error("Error updating schema:", e);
    } finally {
        client.release();
        await pool.end();
    }
}

updateSchema();
