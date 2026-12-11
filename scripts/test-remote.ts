import { Client } from 'pg';

const REMOTE_URL = 'postgresql://postgres:kcarxhTCjglauYSADDoZsbFFcXgYGYyI@shortline.proxy.rlwy.net:35564/railway';

async function testConnection() {
    console.log('Testing remote connection...');

    const client = new Client({
        connectionString: REMOTE_URL,
        ssl: { rejectUnauthorized: false }
    });

    try {
        await client.connect();
        console.log('✅ Connected to remote database!');

        // List tables
        const result = await client.query(`
      SELECT tablename 
      FROM pg_tables 
      WHERE schemaname = 'public'
      ORDER BY tablename
    `);

        console.log(`\n📦 Found ${result.rows.length} tables:`);
        result.rows.forEach(r => console.log(`  - ${r.tablename}`));

        // List enums
        const enumsResult = await client.query(`
      SELECT t.typname as enum_name,
             array_agg(e.enumlabel ORDER BY e.enumsortorder) as enum_values
      FROM pg_type t
      JOIN pg_enum e ON t.oid = e.enumtypid
      JOIN pg_catalog.pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'public'
      GROUP BY t.typname
    `);

        console.log(`\n📦 Found ${enumsResult.rows.length} ENUM types:`);
        enumsResult.rows.forEach(r => {
            console.log(`  - ${r.enum_name}: [${r.enum_values.join(', ')}]`);
        });

    } catch (err: any) {
        console.error('❌ Connection failed:', err.message);
    } finally {
        await client.end();
    }
}

testConnection();
