import { Client } from 'pg';
import * as dotenv from 'dotenv';
import { join } from 'path';

dotenv.config({ path: join(process.cwd(), '.env.local') });

async function createDatabase() {
    // Connect to default postgres database first
    const client = new Client({
        host: 'localhost',
        port: 5432,
        user: 'postgres',
        database: 'postgres'
    });

    try {
        await client.connect();
        console.log('✅ Connected to PostgreSQL');

        // Check if database exists
        const result = await client.query(
            "SELECT 1 FROM pg_database WHERE datname = 'key_huay888'"
        );

        if (result.rows.length === 0) {
            await client.query('CREATE DATABASE key_huay888');
            console.log('✅ Created database: key_huay888');
        } else {
            console.log('ℹ️ Database key_huay888 already exists');
        }
    } catch (err: any) {
        console.error('❌ Error:', err.message);
    } finally {
        await client.end();
    }
}

createDatabase();
