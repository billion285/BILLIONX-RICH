import { Pool } from 'pg';

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
});

async function updateSchema() {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        console.log("Checking and creating missing tables...");

        // Create rate_templates table
        await client.query(`
      CREATE TABLE IF NOT EXISTS rate_templates (
        id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(100) NOT NULL,
        user_id varchar NOT NULL,
        pay_top2 decimal(10, 2) NOT NULL DEFAULT 90,
        pay_bottom2 decimal(10, 2) NOT NULL DEFAULT 90,
        pay_top3 decimal(10, 2) NOT NULL DEFAULT 800,
        pay_toad3 decimal(10, 2) NOT NULL DEFAULT 120,
        pay_run_top decimal(10, 2) NOT NULL DEFAULT 3.2,
        pay_run_bottom decimal(10, 2) NOT NULL DEFAULT 4.2,
        comm_top2 decimal(5, 2) NOT NULL DEFAULT 0,
        comm_bottom2 decimal(5, 2) NOT NULL DEFAULT 0,
        comm_top3 decimal(5, 2) NOT NULL DEFAULT 0,
        comm_toad3 decimal(5, 2) NOT NULL DEFAULT 0,
        comm_run_top decimal(5, 2) NOT NULL DEFAULT 0,
        comm_run_bottom decimal(5, 2) NOT NULL DEFAULT 0,
        created_at timestamp DEFAULT now()
      )
    `);
        console.log("- Table 'rate_templates' checked/created.");

        // Create user_accessible_templates table
        await client.query(`
      CREATE TABLE IF NOT EXISTS user_accessible_templates (
        id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id varchar NOT NULL,
        template_id varchar NOT NULL,
        is_active boolean DEFAULT true,
        pay_top3 decimal(10, 2),
        pay_toad3 decimal(10, 2),
        pay_top2 decimal(10, 2),
        pay_bottom2 decimal(10, 2),
        pay_run_top decimal(10, 2),
        pay_run_bottom decimal(10, 2),
        comm_top3 decimal(5, 2),
        comm_toad3 decimal(5, 2),
        comm_top2 decimal(5, 2),
        comm_bottom2 decimal(5, 2),
        comm_run_top decimal(5, 2),
        comm_run_bottom decimal(5, 2),
        created_at timestamp DEFAULT now()
      )
    `);
        console.log("- Table 'user_accessible_templates' checked/created.");

        // Add missing columns to users
        await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS tel varchar(20)`);
        await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS line_id varchar(50)`);
        await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS allowed_template_ids jsonb DEFAULT '[]'`);
        console.log("- User columns checked.");

        // Add missing columns to bets
        await client.query(`ALTER TABLE bets ADD COLUMN IF NOT EXISTS template_id varchar`);
        console.log("- Bet columns checked.");

        // NEW: Add share_percent to risk_settings
        await client.query(`ALTER TABLE risk_settings ADD COLUMN IF NOT EXISTS share_percent decimal(5, 2)`);
        console.log("- Column 'share_percent' added to 'risk_settings'.");

        await client.query('COMMIT');
        console.log("Database schema synchronization completed successfully.");
    } catch (e) {
        await client.query('ROLLBACK');
        console.error("Error updating schema:", e);
    } finally {
        client.release();
        await pool.end();
    }
}

updateSchema();
