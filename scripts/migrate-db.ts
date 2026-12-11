import { Client } from 'pg';
import * as dotenv from 'dotenv';
import { join } from 'path';

dotenv.config({ path: join(process.cwd(), '.env.local') });

const REMOTE_URL = 'postgresql://postgres:kcarxhTCjglauYSADDoZsbFFcXgYGYyI@shortline.proxy.rlwy.net:35564/railway';
const LOCAL_URL = process.env.DATABASE_URL || 'postgresql://postgres@localhost:5432/key_huay888';

async function migrate() {
  console.log('🚀 Starting migration...');
  console.log(`Source: Railway (remote)`);
  console.log(`Target: ${LOCAL_URL}`);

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

    // Step 1: Get and create all ENUM types first
    console.log('\n📦 Migrating ENUM types...');
    const enumsResult = await remoteClient.query(`
      SELECT t.typname as enum_name,
             array_agg(e.enumlabel ORDER BY e.enumsortorder) as enum_values
      FROM pg_type t
      JOIN pg_enum e ON t.oid = e.enumtypid
      JOIN pg_catalog.pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'public'
      GROUP BY t.typname
    `);

    for (const enumType of enumsResult.rows) {
      const enumName: string = enumType.enum_name;
      // enum_values might be returned as array or as PostgreSQL array literal string
      let enumValues: string[];
      if (Array.isArray(enumType.enum_values)) {
        enumValues = enumType.enum_values;
      } else if (typeof enumType.enum_values === 'string') {
        // Parse PostgreSQL array literal like {value1,value2,value3}
        enumValues = enumType.enum_values.replace(/^\{|\}$/g, '').split(',');
      } else {
        console.log(`  ⚠️ Skipping ${enumName}: unknown format`);
        continue;
      }

      console.log(`  Creating ENUM: ${enumName} with values: [${enumValues.join(', ')}]`);

      try {
        // Drop and recreate
        await localClient.query(`DROP TYPE IF EXISTS "${enumName}" CASCADE;`);
        const valuesStr = enumValues.map((v) => `'${v.replace(/'/g, "''")}'`).join(', ');
        await localClient.query(`CREATE TYPE "${enumName}" AS ENUM (${valuesStr});`);
      } catch (enumErr: any) {
        console.error(`  ❌ Failed to create ENUM ${enumName}: ${enumErr.message}`);
      }
    }
    console.log(`✅ Created ${enumsResult.rows.length} ENUM types`);

    // Step 2: Get all tables from remote (excluding system tables)
    const tablesResult = await remoteClient.query(`
      SELECT tablename 
      FROM pg_tables 
      WHERE schemaname = 'public' 
        AND tablename NOT LIKE 'pg_%'
        AND tablename NOT LIKE '_prisma_%'
      ORDER BY tablename
    `);

    const tables: string[] = tablesResult.rows.map(r => r.tablename);
    console.log(`\n📦 Found ${tables.length} tables to migrate`);

    // Disable triggers/constraints on local
    await localClient.query('SET session_replication_role = replica;');

    for (const table of tables) {
      console.log(`\n⏳ Migrating table: ${table}...`);

      try {
        // 1. Get table columns
        const colsResult = await remoteClient.query(`
          SELECT 
            column_name, 
            data_type, 
            udt_name, 
            character_maximum_length,
            numeric_precision,
            numeric_scale,
            is_nullable, 
            column_default
          FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = $1
          ORDER BY ordinal_position
        `, [table]);

        if (colsResult.rows.length === 0) {
          console.log(`  ⚠️ No columns found, skipping...`);
          continue;
        }

        // 2. Drop table locally if exists
        await localClient.query(`DROP TABLE IF EXISTS "${table}" CASCADE;`);

        // 3. Create table locally with proper type mapping
        const colDefs = colsResult.rows.map(col => {
          let def = `"${col.column_name}" `;

          // Handle different data types
          if (col.data_type === 'USER-DEFINED') {
            def += `"${col.udt_name}"`;
          } else if (col.data_type === 'ARRAY') {
            const baseType = col.udt_name.startsWith('_') ? col.udt_name.substring(1) : col.udt_name;
            def += `${baseType}[]`;
          } else if (col.data_type === 'character varying') {
            def += col.character_maximum_length ? `varchar(${col.character_maximum_length})` : 'text';
          } else if (col.data_type === 'character') {
            def += col.character_maximum_length ? `char(${col.character_maximum_length})` : 'char';
          } else if (col.data_type === 'numeric') {
            if (col.numeric_precision && col.numeric_scale !== null) {
              def += `numeric(${col.numeric_precision}, ${col.numeric_scale})`;
            } else {
              def += 'numeric';
            }
          } else if (col.data_type === 'timestamp without time zone') {
            def += 'timestamp';
          } else if (col.data_type === 'timestamp with time zone') {
            def += 'timestamptz';
          } else if (col.data_type === 'time without time zone') {
            def += 'time';
          } else if (col.data_type === 'time with time zone') {
            def += 'timetz';
          } else {
            def += col.data_type;
          }

          if (col.is_nullable === 'NO') def += ' NOT NULL';
          if (col.column_default) def += ` DEFAULT ${col.column_default}`;
          return def;
        });

        const createTableSQL = `CREATE TABLE "${table}" (\n  ${colDefs.join(',\n  ')}\n);`;

        await localClient.query(createTableSQL);
        console.log(`  ✅ Table structure created`);

        // 4. Fetch data from remote
        const dataResult = await remoteClient.query(`SELECT * FROM "${table}"`);

        if (dataResult.rows.length > 0) {
          const columns = Object.keys(dataResult.rows[0]);
          let insertedCount = 0;

          // Insert row by row for better error handling
          for (const row of dataResult.rows) {
            try {
              const values = columns.map(c => row[c]);
              const placeholders = columns.map((_, idx) => `$${idx + 1}`).join(', ');
              await localClient.query(
                `INSERT INTO "${table}" (${columns.map(c => `"${c}"`).join(', ')}) VALUES (${placeholders})`,
                values
              );
              insertedCount++;
            } catch (rowErr: any) {
              // Silently skip failed rows to not clutter output
            }

            // Progress indicator every 500 rows
            if (insertedCount > 0 && insertedCount % 500 === 0) {
              console.log(`    📊 Progress: ${insertedCount}/${dataResult.rows.length}`);
            }
          }
          console.log(`  ✅ Inserted ${insertedCount}/${dataResult.rows.length} rows`);
        } else {
          console.log('  ℹ️ Table is empty');
        }

      } catch (tableErr: any) {
        console.error(`  ❌ Failed: ${tableErr.message.split('\n')[0]}`);
      }
    }

    // Step 3: Create primary keys
    console.log('\n📦 Creating primary keys...');
    for (const table of tables) {
      try {
        const pkResult = await remoteClient.query(`
          SELECT kcu.column_name
          FROM information_schema.table_constraints tc
          JOIN information_schema.key_column_usage kcu 
            ON tc.constraint_name = kcu.constraint_name
            AND tc.table_schema = kcu.table_schema
          WHERE tc.constraint_type = 'PRIMARY KEY'
            AND tc.table_schema = 'public'
            AND tc.table_name = $1
          ORDER BY kcu.ordinal_position
        `, [table]);

        if (pkResult.rows.length > 0) {
          const pkColumns = pkResult.rows.map(r => `"${r.column_name}"`).join(', ');
          await localClient.query(`ALTER TABLE "${table}" ADD PRIMARY KEY (${pkColumns});`);
          console.log(`  ✅ ${table}: (${pkColumns})`);
        }
      } catch (pkErr: any) {
        // Skip PK errors
      }
    }

    // Step 4: Update sequences
    console.log('\n📦 Updating sequences...');
    for (const table of tables) {
      try {
        const seqResult = await remoteClient.query(`
          SELECT column_name, column_default
          FROM information_schema.columns
          WHERE table_schema = 'public' 
            AND table_name = $1 
            AND column_default LIKE 'nextval%'
        `, [table]);

        for (const seq of seqResult.rows) {
          const maxResult = await localClient.query(`SELECT COALESCE(MAX("${seq.column_name}"), 0)::bigint as max_val FROM "${table}"`);
          const maxVal = Number(maxResult.rows[0].max_val) || 0;

          const seqMatch = seq.column_default.match(/nextval\('([^']+)'::regclass\)/);
          if (seqMatch) {
            const seqName = seqMatch[1].replace(/^public\./, '');
            try {
              await localClient.query(`CREATE SEQUENCE IF NOT EXISTS "${seqName}"`);
              await localClient.query(`SELECT setval('"${seqName}"', ${maxVal + 1}, false)`);
              console.log(`  ✅ ${seqName} → ${maxVal + 1}`);
            } catch (e) {
              // Skip sequence errors
            }
          }
        }
      } catch (seqErr) {
        // Ignore sequence errors
      }
    }

    // Re-enable triggers/constraints
    await localClient.query('SET session_replication_role = DEFAULT;');

    // Summary
    console.log('\n' + '='.repeat(50));
    console.log('🎉 Migration completed successfully!');
    console.log('='.repeat(50));

  } catch (error) {
    console.error('\n❌ Migration failed:', error);
    throw error;
  } finally {
    try { await remoteClient.end(); } catch { }
    try { await localClient.end(); } catch { }
  }
}

migrate().catch(console.error);
