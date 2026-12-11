
import { Pool } from 'pg';

const DB_CONFIG = {
    host: process.env.PGHOST || 'localhost',
    port: parseInt(process.env.PGPORT || '5432'),
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD,
    database: 'postgres',
};

const DATABASES_TO_DROP = [
    'FASTCOM 084-015-4490',
    'xx5588',
    'enter_local'
];

async function cleanupDatabases() {
    const pool = new Pool(DB_CONFIG);

    try {
        console.log('Connecting to PostgreSQL...');

        for (const dbName of DATABASES_TO_DROP) {
            // Double quote database names to handle spaces/special chars
            const quotedDbName = `"${dbName}"`;

            console.log(`Processing database: ${dbName}`);

            // Terminate connections
            try {
                await pool.query(`
                SELECT pg_terminate_backend(pg_stat_activity.pid)
                FROM pg_stat_activity
                WHERE pg_stat_activity.datname = $1
                AND pid <> pg_backend_pid()
            `, [dbName]);
                console.log(`  - Terminated connections for ${dbName}`);
            } catch (e: any) {
                console.warn(`  - Failed to terminate connections (might not exist): ${e.message}`);
            }

            // Drop database
            try {
                await pool.query(`DROP DATABASE IF EXISTS ${quotedDbName}`);
                console.log(`  - Dropped database ${dbName}`);
            } catch (e: any) {
                console.error(`  - Error dropping ${dbName}: ${e.message}`);
            }
        }

        console.log('\nCleanup completed.');

        // List remaining
        const res = await pool.query('SELECT datname FROM pg_database WHERE datistemplate = false;');
        console.log('\nRemaining Databases:');
        res.rows.forEach(row => console.log(`- ${row.datname}`));

    } catch (error) {
        console.error('Cleanup script failed:', error);
    } finally {
        await pool.end();
    }
}

cleanupDatabases();
