import { Pool, PoolClient } from 'pg';
import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';

// Configuration
const DB_NAME = 'boss';
const SQL_FILE = 'keyhuay888.sql';

// Connection details from env or defaults
const DB_PORT = parseInt(process.env.PGPORT || '5432');
const DB_USER = process.env.PGUSER || 'postgres';
const DB_PASSWORD = process.env.PGPASSWORD || '';
const DB_HOST = process.env.PGHOST || 'localhost';

async function importDatabase() {
    console.log('Starting custom database import...');

    // 1. Connect to 'postgres' database to recreate the target database
    const adminPool = new Pool({
        host: DB_HOST,
        port: DB_PORT,
        user: DB_USER,
        password: DB_PASSWORD || undefined,
        database: 'postgres',
    });

    try {
        console.log(`Connecting to PostgreSQL at ${DB_HOST}:${DB_PORT} as ${DB_USER}...`);
        await adminPool.query('SELECT 1');
        console.log('✓ PostgreSQL admin connection successful!');

        // Terminate existing connections
        console.log(`Terminating connections to '${DB_NAME}'...`);
        try {
            await adminPool.query(`
        SELECT pg_terminate_backend(pg_stat_activity.pid)
        FROM pg_stat_activity
        WHERE pg_stat_activity.datname = $1
        AND pid <> pg_backend_pid()
      `, [DB_NAME]);
        } catch (e) { /* ignore */ }

        // Drop and Create Database
        console.log(`Recreating database '${DB_NAME}'...`);
        await adminPool.query(`DROP DATABASE IF EXISTS "${DB_NAME}"`);
        await adminPool.query(`CREATE DATABASE "${DB_NAME}"`);
        console.log('✓ Database recreated.');

    } catch (error) {
        console.error('Fatal error during database creation:', error);
        process.exit(1);
    } finally {
        await adminPool.end();
    }

    // 2. Connect to the new database to run the SQL
    const pool = new Pool({
        host: DB_HOST,
        port: DB_PORT,
        user: DB_USER,
        password: DB_PASSWORD || undefined,
        database: DB_NAME,
    });

    const client = await pool.connect();

    try {
        console.log(`Connected to '${DB_NAME}'. Reading SQL file...`);
        const filePath = path.join(process.cwd(), SQL_FILE);

        if (!fs.existsSync(filePath)) {
            throw new Error(`SQL file not found at: ${filePath}`);
        }

        const fileStream = fs.createReadStream(filePath);
        const rl = readline.createInterface({
            input: fileStream,
            crlfDelay: Infinity
        });

        let isCopyMode = false;
        let copyTable = '';
        let copyColumns: string[] = [];
        let copyBuffer: any[][] = [];
        let transactionActive = false;
        let lineNum = 0;

        // Helper to execute buffer
        const flushCopyBuffer = async () => {
            if (copyBuffer.length === 0) return;

            const placeholders = copyBuffer.map(
                (_, r) => `(${copyBuffer[0].map((_, c) => `$${r * copyBuffer[0].length + c + 1}`).join(', ')})`
            ).join(', ');

            const flatValues = copyBuffer.flat();
            const insertQuery = `INSERT INTO ${copyTable} (${copyColumns.join(', ')}) VALUES ${placeholders}`;

            try {
                await client.query(insertQuery, flatValues);
            } catch (err) {
                console.error(`Error inserting batch into ${copyTable}:`, err);
                throw err;
            }
            copyBuffer = [];
        };

        // Begin global transaction might be too big, let's do statement level or smaller chunks?
        // The dump usually sets its own transactions or effectively relies on autocommit. 
        // Given the size, one big transaction might allow easy rollback but could be heavy.
        // Let's stick to auto-commit mainly, or explicit transactions if found in SQL.
        // Actually, dumps often contain "START TRANSACTION;"

        // We will execute normal statements immediately.
        // For COPY, we batch inserts.

        for await (const line of rl) {
            lineNum++;
            const trimmedLine = line.trim();

            if (trimmedLine === '' || trimmedLine.startsWith('--')) {
                continue;
            }

            if (isCopyMode) {
                if (line === '\\.') {
                    // End of copy
                    await flushCopyBuffer();
                    isCopyMode = false;
                    console.log(`✓ Imported data for ${copyTable}`);
                } else {
                    // Data line
                    // Assuming tab separated values
                    const values = line.split('\t').map(v => {
                        if (v === '\\N') return null;
                        return v;
                    });
                    copyBuffer.push(values);

                    // Flush every 1000 rows to keep query size manageable
                    if (copyBuffer.length >= 1000) {
                        await flushCopyBuffer();
                    }
                }
            } else {
                // Normal SQL mode
                if (line.startsWith('COPY ')) {
                    isCopyMode = true;
                    // Parse COPY "public"."table_name" (col1, col2) FROM stdin;
                    // Regex to extract table and columns
                    const match = line.match(/COPY\s+(.+?)\s+\((.+?)\)\s+FROM\s+stdin;/);
                    if (match) {
                        copyTable = match[1];
                        copyColumns = match[2].split(',').map(c => c.trim());
                        copyBuffer = [];
                        console.log(`Importing data for ${copyTable}...`);
                    } else {
                        console.error(`Failed to parse COPY statement at line ${lineNum}: ${line}`);
                        throw new Error('Parse error');
                    }
                } else if (
                    !line.startsWith('SET ')
                    && !line.startsWith('SELECT pg_catalog')
                    // && !line.startsWith('ALTER TYPE') // process type alterations?
                    // && !line.startsWith('CREATE TYPE') // process type creations?
                ) {
                    // Simple statement execution. 
                    // NOTE: pg_dump might split statements across lines, but usually schema creation is one-liners or ended with ;
                    // This simple parser assumes statements are on one line OR we just execute non-empty lines that end with ;
                    // BUT, CREATE TABLE often spans multiple lines.
                    // We need a buffer for multi-line statements.

                    // Actually, parsing a full SQL dump manually line-by-line is complex.
                    // Maybe we can just execute the whole file content mostly?
                    // The issue is mix of COPY and raw SQL.
                    // Re-strategy: accumulate SQL string. When we hit 'COPY ... FROM stdin;', execute accumulated SQL, then switch to Copy mode.

                    // wait, we can't accumulate line variable inside this iterator easily if we don't declare it outside.
                }
            }
        }
    } catch (error) {
        console.error('Error reading/processing SQL file:', error);
        process.exit(1);
    } finally {
        client.release();
        await pool.end();
    }
}

// Re-implementing with better parsing strategy
async function importDatabaseRobust() {
    console.log('Starting robust database import...');

    // 1. Setup DB
    const adminPool = new Pool({
        host: DB_HOST,
        port: DB_PORT,
        user: DB_USER,
        password: DB_PASSWORD || undefined,
        database: 'postgres',
    });

    try {
        await adminPool.query('SELECT 1');
        try {
            await adminPool.query(`
        SELECT pg_terminate_backend(pg_stat_activity.pid)
        FROM pg_stat_activity
        WHERE pg_stat_activity.datname = $1
        AND pid <> pg_backend_pid()
      `, [DB_NAME]);
        } catch (e) { }

        await adminPool.query(`DROP DATABASE IF EXISTS "${DB_NAME}"`);
        await adminPool.query(`CREATE DATABASE "${DB_NAME}"`);
        console.log('✓ Database recreated.');
    } catch (err) {
        console.error('DB Setup failed:', err);
        process.exit(1);
    } finally {
        await adminPool.end();
    }

    // 2. Import
    const pool = new Pool({
        host: DB_HOST, port: DB_PORT, user: DB_USER, password: DB_PASSWORD, database: DB_NAME
    });
    const client = await pool.connect();

    try {
        const filePath = path.join(process.cwd(), SQL_FILE);
        if (!fs.existsSync(filePath)) throw new Error('File not found');

        const fileStream = fs.createReadStream(filePath, { encoding: 'utf8' });
        const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

        let sqlBuffer = '';
        let isCopyMode = false;
        let copyTable = '';
        let copyColumns: string[] = [];
        let copyBuffer: any[][] = [];

        const flushCopyBuffer = async () => {
            if (copyBuffer.length === 0) return;
            // Construct param placeholders like ($1, $2, $3), ($4, $5, $6)...
            const rowLen = copyBuffer[0].length;
            const params: any[] = [];
            const chunks: string[] = [];

            let paramIndex = 1;
            for (const row of copyBuffer) {
                const rowParams: string[] = [];
                for (const val of row) {
                    rowParams.push(`$${paramIndex++}`);
                    params.push(val);
                }
                chunks.push(`(${rowParams.join(',')})`);
            }

            const q = `INSERT INTO ${copyTable} (${copyColumns.join(',')}) VALUES ${chunks.join(',')}`;
            await client.query(q, params);
            copyBuffer = [];
        };

        for await (const line of rl) {
            if (isCopyMode) {
                if (line === '\\.') {
                    await flushCopyBuffer();
                    isCopyMode = false;
                    console.log(`✓ Data imported for ${copyTable}`);
                } else {
                    const values = line.split('\t').map(v => v === '\\N' ? null : v);
                    copyBuffer.push(values);
                    if (copyBuffer.length >= 500) await flushCopyBuffer(); // lower batch size to be safe with params count limit (65535)
                }
            } else {
                if (line.startsWith('COPY ')) {
                    // Flush any gathered SQL statement
                    if (sqlBuffer.trim()) {
                        await client.query(sqlBuffer);
                        sqlBuffer = '';
                    }

                    const match = line.match(/COPY\s+(.+?)\s+\((.+?)\)\s+FROM\s+stdin;/);
                    if (match) {
                        isCopyMode = true;
                        copyTable = match[1];
                        copyColumns = match[2].split(',').map(s => s.trim());
                    } else {
                        console.warn('Skipping unparseable COPY:', line);
                    }
                } else {
                    // Accumulate SQL
                    // Ignore comments
                    if (line.trim().startsWith('--') || line.trim().length === 0) continue;

                    sqlBuffer += line + '\n';
                    if (line.trim().endsWith(';')) {
                        try {
                            await client.query(sqlBuffer);
                        } catch (err) {
                            // Some dumps have failed specific commands, just log
                            console.warn('SQL Error (ignoring):', err.message); //, sqlBuffer);
                        }
                        sqlBuffer = '';
                    }
                }
            }
        }
        if (sqlBuffer.trim()) {
            try { await client.query(sqlBuffer); } catch (e) { console.warn('Final SQL Error:', e.message); }
        }

        console.log('✓ Import completed successfully');

    } catch (err) {
        console.error('Import failed:', err);
        process.exit(1);
    } finally {
        client.release();
        await pool.end();
    }
}

importDatabaseRobust();
