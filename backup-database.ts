import { Pool, Client } from 'pg';
import * as fs from 'fs';
import * as path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

const DB_HOST = 'metro.proxy.rlwy.net';
const DB_PORT = 42650;
const DB_USER = 'postgres';
const DB_PASSWORD = 'uMvrPxUmNOQxrPQXHDLCtavwHyjYWvLP';
const DB_NAME = 'railway';

async function backupDatabase() {
  console.log('Starting database backup...');
  console.log(`Host: ${DB_HOST}:${DB_PORT}`);
  console.log(`Database: ${DB_NAME}`);

  // Try to use pg_dump first (if available)
  const backupDir = path.join(process.cwd(), 'backups');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const backupFile = path.join(backupDir, `railway_backup_${timestamp}.sql`);

  // Set PGPASSWORD environment variable
  process.env.PGPASSWORD = DB_PASSWORD;

  try {
    // Try pg_dump first
    const pgDumpCommand = `pg_dump -h ${DB_HOST} -p ${DB_PORT} -U ${DB_USER} -d ${DB_NAME} -F p -f "${backupFile}"`;
    
    try {
      console.log('Attempting to use pg_dump...');
      await execAsync(pgDumpCommand, { maxBuffer: 1024 * 1024 * 100 }); // 100MB buffer
      
      const stats = fs.statSync(backupFile);
      const fileSizeMB = (stats.size / (1024 * 1024)).toFixed(2);
      
      console.log('\n✓ Backup completed successfully using pg_dump!');
      console.log(`Backup file: ${backupFile}`);
      console.log(`File size: ${fileSizeMB} MB`);
      return;
    } catch (pgDumpError: any) {
      if (pgDumpError.message.includes('not recognized') || pgDumpError.message.includes('command not found')) {
        console.log('pg_dump not found. Using alternative method with Node.js...');
        
        // Alternative: Use pg library to dump schema and data
        const client = new Client({
          host: DB_HOST,
          port: DB_PORT,
          user: DB_USER,
          password: DB_PASSWORD,
          database: DB_NAME,
          ssl: {
            rejectUnauthorized: false
          }
        });

        await client.connect();
        console.log('Connected to database');

        // Get all tables
        const tablesResult = await client.query(`
          SELECT tablename 
          FROM pg_tables 
          WHERE schemaname = 'public' 
          ORDER BY tablename
        `);

        const tables = tablesResult.rows.map(r => r.tablename);
        console.log(`Found ${tables.length} tables to backup`);

        let sqlContent = `-- PostgreSQL Database Backup\n`;
        sqlContent += `-- Generated: ${new Date().toISOString()}\n`;
        sqlContent += `-- Database: ${DB_NAME}\n\n`;

        // Disable triggers and constraints temporarily
        sqlContent += `SET session_replication_role = replica;\n\n`;

        for (const table of tables) {
          console.log(`Backing up table: ${table}`);
          
          // Get table structure - use pg_get_tabledef or manual query
          const columnsResult = await client.query(`
            SELECT 
              column_name,
              data_type,
              udt_name,
              character_maximum_length,
              is_nullable,
              column_default
            FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = $1
            ORDER BY ordinal_position
          `, [table]);

          if (columnsResult.rows.length > 0) {
            sqlContent += `\n-- Table: ${table}\n`;
            sqlContent += `DROP TABLE IF EXISTS "${table}" CASCADE;\n`;
            
            // Build CREATE TABLE statement
            const columns = columnsResult.rows.map(col => {
              let colDef = `"${col.column_name}" `;
              
              // Data type
              if (col.data_type === 'USER-DEFINED') {
                colDef += col.udt_name;
              } else if (col.data_type === 'character varying') {
                colDef += `varchar${col.character_maximum_length ? `(${col.character_maximum_length})` : ''}`;
              } else if (col.data_type === 'numeric' || col.data_type === 'decimal') {
                colDef += col.data_type;
              } else {
                colDef += col.data_type;
              }
              
              // Constraints
              if (col.is_nullable === 'NO') {
                colDef += ' NOT NULL';
              }
              
              if (col.column_default) {
                colDef += ` DEFAULT ${col.column_default}`;
              }
              
              return colDef;
            });
            
            sqlContent += `CREATE TABLE "${table}" (\n  ${columns.join(',\n  ')}\n);\n\n`;

            // Get table data
            const dataResult = await client.query(`SELECT * FROM "${table}"`);
            if (dataResult.rows.length > 0) {
              const columns = Object.keys(dataResult.rows[0]);
              sqlContent += `-- Data for table: ${table}\n`;
              sqlContent += `INSERT INTO "${table}" (${columns.map(c => `"${c}"`).join(', ')}) VALUES\n`;
              
              const values = dataResult.rows.map((row, idx) => {
                const rowValues = columns.map(col => {
                  const val = row[col];
                  if (val === null) return 'NULL';
                  if (typeof val === 'string') return `'${val.replace(/'/g, "''")}'`;
                  if (val instanceof Date) return `'${val.toISOString()}'`;
                  if (typeof val === 'object') return `'${JSON.stringify(val).replace(/'/g, "''")}'`;
                  return val;
                });
                return `(${rowValues.join(', ')})${idx < dataResult.rows.length - 1 ? ',' : ';'}`;
              });
              
              sqlContent += values.join('\n') + '\n\n';
            }
          }
        }

        // Re-enable triggers and constraints
        sqlContent += `SET session_replication_role = DEFAULT;\n`;

        // Write to file
        fs.writeFileSync(backupFile, sqlContent, 'utf8');

        const stats = fs.statSync(backupFile);
        const fileSizeMB = (stats.size / (1024 * 1024)).toFixed(2);

        console.log('\n✓ Backup completed successfully using Node.js method!');
        console.log(`Backup file: ${backupFile}`);
        console.log(`File size: ${fileSizeMB} MB`);
        console.log(`Tables backed up: ${tables.length}`);

        await client.end();
        return;
      } else {
        throw pgDumpError;
      }
    }
  } catch (error: any) {
    console.error('\n✗ Backup failed:', error.message);
    process.exit(1);
  } finally {
    delete process.env.PGPASSWORD;
  }
}

backupDatabase();
