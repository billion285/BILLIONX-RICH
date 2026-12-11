import { Client } from 'pg';
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

// Load .env.local for local DB connection
dotenv.config({ path: path.join(process.cwd(), '.env.local') });

const LOCAL_URL = process.env.DATABASE_URL || 'postgresql://postgres@localhost:5432/key_huay888';
const SQL_FILE = path.join(process.cwd(), 'keyhuay888.sql');

async function importSql() {
    console.log('🚀 Starting SQL import...');
    console.log(`File: ${SQL_FILE}`);
    console.log(`Target: ${LOCAL_URL}`);

    if (!fs.existsSync(SQL_FILE)) {
        console.error(`❌ Error: SQL file not found at ${SQL_FILE}`);
        process.exit(1);
    }

    const client = new Client({
        connectionString: LOCAL_URL,
    });

    try {
        await client.connect();
        console.log('✅ Connected to local database');

        const sql = fs.readFileSync(SQL_FILE, 'utf8');
        console.log('📄 SQL file read. Executing script (this may take a while)...');

        // For large files, we might need to split by statement, but for now we'll try executing the whole thing
        // wrapped in a transaction if possible, or just raw.
        await client.query(sql);

        console.log('\n🎉 SQL import completed successfully!');

    } catch (error) {
        console.error('\n❌ Import failed:', error);
    } finally {
        await client.end();
    }
}

importSql();
