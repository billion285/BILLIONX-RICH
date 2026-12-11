import { Client } from 'pg';
import * as dotenv from 'dotenv';
import { join } from 'path';

dotenv.config({ path: join(process.cwd(), '.env.local') });

const REMOTE_URL = 'postgresql://postgres:kcarxhTCjglauYSADDoZsbFFcXgYGYyI@shortline.proxy.rlwy.net:35564/railway';
const LOCAL_URL = process.env.DATABASE_URL || 'postgresql://postgres@localhost:5432/key_huay888';

async function migrateLotteries() {
    console.log('🚀 Migrating lotteries table...');

    const remoteClient = new Client({
        connectionString: REMOTE_URL,
        ssl: { rejectUnauthorized: false }
    });

    const localClient = new Client({
        connectionString: LOCAL_URL
    });

    try {
        await remoteClient.connect();
        console.log('✅ Connected to remote database');

        await localClient.connect();
        console.log('✅ Connected to local database');

        // Get local table structure to identify JSON columns
        const localColsResult = await localClient.query(`
      SELECT column_name, data_type, udt_name
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'lotteries'
      ORDER BY ordinal_position
    `);

        const jsonColumns = new Set<string>();
        for (const col of localColsResult.rows) {
            if (col.udt_name === 'json' || col.udt_name === 'jsonb') {
                jsonColumns.add(col.column_name);
                console.log(`📋 JSON column detected: ${col.column_name}`);
            }
        }

        // Get lotteries data from remote
        const dataResult = await remoteClient.query(`SELECT * FROM "lotteries"`);
        console.log(`📦 Found ${dataResult.rows.length} rows in remote lotteries table`);

        if (dataResult.rows.length === 0) {
            console.log('ℹ️ No data to migrate');
            return;
        }

        const columns = Object.keys(dataResult.rows[0]);

        // Clear local lotteries table
        await localClient.query('DELETE FROM "lotteries"');
        console.log('🗑️ Cleared local lotteries table');

        // Disable triggers
        await localClient.query('SET session_replication_role = replica;');

        let insertedCount = 0;
        let errorCount = 0;

        for (const row of dataResult.rows) {
            try {
                // Convert JSON columns to string
                const values = columns.map(c => {
                    const val = row[c];
                    if (jsonColumns.has(c) && val !== null && typeof val === 'object') {
                        return JSON.stringify(val);
                    }
                    return val;
                });

                const placeholders = columns.map((_, idx) => `$${idx + 1}`).join(', ');
                await localClient.query(
                    `INSERT INTO "lotteries" (${columns.map(c => `"${c}"`).join(', ')}) VALUES (${placeholders})`,
                    values
                );
                insertedCount++;
            } catch (rowErr: any) {
                errorCount++;
                if (errorCount <= 3) {
                    console.error(`\n❌ Row ${errorCount} error: ${rowErr.message}`);
                    console.error(`   Row ID: ${row.id}, Name: ${row.name}`);
                }
            }
        }

        // Re-enable triggers
        await localClient.query('SET session_replication_role = DEFAULT;');

        console.log(`\n✅ Inserted ${insertedCount}/${dataResult.rows.length} rows`);
        if (errorCount > 0) {
            console.log(`❌ Failed: ${errorCount} rows`);
        }

        // Update sequence
        try {
            const maxResult = await localClient.query(`SELECT MAX("id") as max_val FROM "lotteries"`);
            const maxVal = maxResult.rows[0].max_val;
            if (maxVal) {
                await localClient.query(`SELECT setval('lotteries_id_seq', $1, true)`, [maxVal]);
                console.log(`✅ Sequence updated to ${maxVal}`);
            }
        } catch (e: any) {
            console.log('⚠️ Could not update sequence:', e.message);
        }

        console.log('\n🎉 Migration completed!');

    } catch (error) {
        console.error('\n❌ Migration failed:', error);
    } finally {
        try { await remoteClient.end(); } catch { }
        try { await localClient.end(); } catch { }
    }
}

migrateLotteries();
