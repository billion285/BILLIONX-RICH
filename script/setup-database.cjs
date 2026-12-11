const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const DB_NAME = 'quick_168_db';
const DB_PORT = 5432;
// Use defaults that matched our successful debug connection
const DB_USER = process.env.PGUSER || 'postgres';
const DB_PASSWORD = process.env.PGPASSWORD || '';
const DB_HOST = process.env.PGHOST || 'localhost';

async function setupDatabase() {
    console.log('Setting up PostgreSQL database for Quick-168...\n');

    // Connect to postgres database first
    const adminPool = new Pool({
        host: DB_HOST,
        port: DB_PORT,
        user: DB_USER,
        password: DB_PASSWORD || undefined,
        database: 'postgres',
    });

    try {
        // Test connection
        console.log(`Connecting to PostgreSQL at ${DB_HOST}:${DB_PORT}...`);
        await adminPool.query('SELECT 1');
        console.log('✓ PostgreSQL connection successful!\n');

        // Terminate existing connections to Quick-168 database
        console.log(`Terminating existing connections to database '${DB_NAME}'...`);
        try {
            await adminPool.query(`
        SELECT pg_terminate_backend(pg_stat_activity.pid)
        FROM pg_stat_activity
        WHERE pg_stat_activity.datname = $1
        AND pid <> pg_backend_pid()
      `, [DB_NAME]);
        } catch (error) {
            // Ignore errors if database doesn't exist
            if (!error.message?.includes('does not exist')) {
                console.warn('Warning: Could not terminate connections:', error.message);
            }
        }

        // Drop database if it exists
        console.log(`Dropping database '${DB_NAME}' if it exists...`);
        try {
            await adminPool.query(`DROP DATABASE IF EXISTS ${DB_NAME}`);
            console.log('✓ Database dropped (if it existed)\n');
        } catch (error) {
            console.warn('Warning:', error.message);
        }

        // Create new database
        console.log(`Creating new database '${DB_NAME}'...`);
        await adminPool.query(`CREATE DATABASE ${DB_NAME}`);
        console.log('✓ Database created successfully!\n');

        // Create .env file if it doesn't exist
        const envPath = path.join(process.cwd(), '.env');
        if (!fs.existsSync(envPath)) {
            console.log('Creating .env file...');
            const dbUrl = DB_PASSWORD
                ? `postgresql://${DB_USER}:${DB_PASSWORD}@${DB_HOST}:${DB_PORT}/${DB_NAME}`
                : `postgresql://${DB_USER}@${DB_HOST}:${DB_PORT}/${DB_NAME}`;

            const envContent = `DATABASE_URL=${dbUrl}
SESSION_SECRET=thai-lottery-secret-key-change-in-production
`;

            fs.writeFileSync(envPath, envContent);
            console.log('✓ .env file created!\n');
        } else {
            console.log('⚠ .env file already exists. Please make sure DATABASE_URL is set correctly.\n');
        }

        console.log('Database setup complete!\n');
    } catch (error) {
        console.error('\n✗ Error:', error.message);
        process.exit(1);
    } finally {
        await adminPool.end();
    }
}

setupDatabase();
