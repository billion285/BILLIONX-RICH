
import { Pool } from 'pg';

const DB_CONFIG = {
    host: process.env.PGHOST || 'localhost',
    port: parseInt(process.env.PGPORT || '5432'),
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD,
    database: 'postgres', // Connect to default 'postgres' db to query catalog
};

async function listDatabases() {
    const pool = new Pool(DB_CONFIG);
    try {
        const res = await pool.query('SELECT datname FROM pg_database WHERE datistemplate = false;');
        console.log('Existing Databases:');
        res.rows.forEach(row => {
            console.log(`- ${row.datname}`);
        });
        console.log(`\nTotal count: ${res.rows.length}`);
    } catch (error) {
        console.error('Error listing databases:', error);
    } finally {
        await pool.end();
    }
}

listDatabases();
