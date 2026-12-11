import { Pool } from 'pg';
import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';

const DB_NAME = 'boss';
const SQL_FILE = 'keyhuay888.sql';

// Config from .env or defaults
const DB_PORT = 5432;
const DB_USER = process.env.PGUSER || 'postgres';
const DB_PASSWORD = process.env.PGPASSWORD || undefined;
const DB_HOST = process.env.PGHOST || 'localhost';

async function importDatabase() {
    console.log('Starting custom database import...');

    // 1. Connect to postgres database to drop/create target DB
    const adminPool = new Pool({
        host: DB_HOST,
        port: DB_PORT,
        user: DB_USER,
        password: DB_PASSWORD,
        database: 'postgres',
    });

    try {
        console.log('Connecting to PostgreSQL...');
        await adminPool.query('SELECT 1');

        console.log(`Terminating connections to ${DB_NAME}...`);
        await adminPool.query(`
      SELECT pg_terminate_backend(pg_stat_activity.pid)
      FROM pg_stat_activity
      WHERE pg_stat_activity.datname = $1
      AND pid <> pg_backend_pid()
    `, [DB_NAME]);

        console.log(`Dropping database ${DB_NAME}...`);
        await adminPool.query(`DROP DATABASE IF EXISTS "${DB_NAME}"`);

        console.log(`Creating database ${DB_NAME}...`);
        await adminPool.query(`CREATE DATABASE "${DB_NAME}"`);
    } catch (e) {
        console.error('Error during database setup:', e);
        process.exit(1);
    } finally {
        await adminPool.end();
    }

    // 2. Connect to the new database
    const pool = new Pool({
        host: DB_HOST,
        port: DB_PORT,
        user: DB_USER,
        password: DB_PASSWORD,
        database: DB_NAME,
    });

    try {
        const sqlPath = path.resolve(process.cwd(), SQL_FILE);
        if (!fs.existsSync(sqlPath)) {
            throw new Error(`SQL file not found at ${sqlPath}`);
        }

        console.log(`Reading SQL file from ${sqlPath}...`);

        // We need to read file line by line to handle COPY command specially
        const fileStream = fs.createReadStream(sqlPath);
        const rl = readline.createInterface({
            input: fileStream,
            crlfDelay: Infinity
        });

        let currentStatement = '';
        let isCopyMode = false;
        let copyTableName = '';
        let copyColumns: string[] = [];
        let copyValues: string[] = [];
        let count = 0;

        for await (const line of rl) {
            // Handle COPY mode (data ingestion)
            if (isCopyMode) {
                if (line === '\\.') {
                    // End of COPY
                    if (copyValues.length > 0) {
                        await insertCopyData(pool, copyTableName, copyColumns, copyValues);
                        copyValues = [];
                    }
                    isCopyMode = false;
                    copyTableName = '';
                    copyColumns = [];
                    console.log(`Finished COPY for table.`);
                } else {
                    copyValues.push(line);
                    // Batch insert every 1000 rows
                    if (copyValues.length >= 1000) {
                        await insertCopyData(pool, copyTableName, copyColumns, copyValues);
                        copyValues = [];
                    }
                }
                continue;
            }

            // Skip comments and empty lines
            if (line.startsWith('--') || line.trim() === '') {
                continue;
            }

            // Detect COPY command
            // Format: COPY public.tablename (col1, col2) FROM stdin;
            if (line.startsWith('COPY ')) {
                // If we have any pending regular statement, execute it first
                if (currentStatement.trim()) {
                    await pool.query(currentStatement);
                    currentStatement = '';
                }

                const match = line.match(/COPY\s+(.+?)\s+\((.+?)\)\s+FROM\s+stdin;/);
                if (match) {
                    isCopyMode = true;
                    copyTableName = match[1];
                    copyColumns = match[2].split(',').map(c => c.trim());
                    console.log(`Starting COPY for table: ${copyTableName}`);
                } else {
                    // Maybe it didn't match strict regex, handle simple case or error?
                    // Assuming dump format is consistent.
                    console.warn('Unhandled COPY format:', line);
                    currentStatement += line + '\n';
                }
                continue;
            }

            // Accumulate regular SQL statements
            currentStatement += line + '\n';

            if (line.trim().endsWith(';')) {
                // Execute statement
                try {
                    // Remove SET statements that might cause issues or are unnecessary
                    if (!currentStatement.trim().startsWith('SET ')) {
                        await pool.query(currentStatement);
                    }
                } catch (err) {
                    console.warn(`Error executing statement (ignoring): ${currentStatement.substring(0, 100)}...`, (err as any).message);
                }
                currentStatement = '';
                count++;
                if (count % 100 === 0) process.stdout.write('.');
            }
        }

        console.log('\nImport completed successfully!');

    } catch (e) {
        console.error('Error during import:', e);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

async function insertCopyData(pool: Pool, tableName: string, columns: string[], rows: string[]) {
    if (rows.length === 0) return;

    // Construct INSERT query
    // values in COPY are tab separated, \N is NULL

    // We can use pg-format or manual parameter construction
    // Let's use parameterized queries for safety and correctness handling types

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        for (const row of rows) {
            const values = row.split('\t').map(v => {
                if (v === '\\N') return null;
                return v;
            });

            // Check column count match
            if (values.length !== columns.length) {
                console.warn(`Row column count mismatch for ${tableName}. Expected ${columns.length}, got ${values.length}. Skipping row.`);
                continue;
            }

            const placeholders = values.map((_, i) => `$${i + 1}`).join(', ');
            const query = `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES (${placeholders})`;

            await client.query(query, values);
        }
        await client.query('COMMIT');
    } catch (e) {
        await client.query('ROLLBACK');
        console.error(`Error inserting batch into ${tableName}:`, e);
        throw e;
    } finally {
        client.release();
    }
}

importDatabase();
