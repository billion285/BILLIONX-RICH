import { Pool } from 'pg';

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
});

async function listUsers() {
    try {
        const res = await pool.query(`
      SELECT username, level, password 
      FROM users 
      WHERE level IN ('admin', 'agent', 'super') 
      ORDER BY level ASC 
      LIMIT 10
    `);

        console.table(res.rows);
    } catch (e) {
        console.error(e);
    } finally {
        await pool.end();
    }
}

listUsers();
