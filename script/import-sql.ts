
import { Pool, PoolClient } from 'pg';
import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';

// Configuration
const DB_CONFIG = {
    host: process.env.PGHOST || 'localhost',
    port: parseInt(process.env.PGPORT || '5432'),
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD,
    database: 'boss', // Target database
};

const SQL_FILE = path.join(process.cwd(), 'keyhuay888.sql');
const BATCH_SIZE = 1000; // Rows per INSERT batch

async function importSql() {
    console.log(`Starting import of ${SQL_FILE} into database ${DB_CONFIG.database}...`);

    if (!fs.existsSync(SQL_FILE)) {
        console.error(`Error: SQL file not found at ${SQL_FILE}`);
        process.exit(1);
    }

    const pool = new Pool(DB_CONFIG);
    let client: PoolClient;

    try {
        client = await pool.connect();
        console.log('Connected to database.');

        const fileStream = fs.createReadStream(SQL_FILE);
        const rl = readline.createInterface({
            input: fileStream,
            crlfDelay: Infinity,
        });

        let isCopyBlock = false;
        let currentTable = '';
        let currentColumns: string[] = [];
        let currentRowBatch: any[][] = [];
        let sqlBuffer = '';
        let lineCount = 0;

        // Transaction is safer/faster
        await client.query('BEGIN');

        for await (const line of rl) {
            lineCount++;
            if (lineCount % 5000 === 0) console.log(`Processed ${lineCount} lines...`);

            if (isCopyBlock) {
                if (line.trim() === '\\.') {
                    // End of COPY block
                    if (currentRowBatch.length > 0) {
                        await insertBatch(client, currentTable, currentColumns, currentRowBatch);
                        currentRowBatch = [];
                    }
                    isCopyBlock = false;
                    currentTable = '';
                    currentColumns = [];
                    console.log('Finished COPY block.');
                } else {
                    // Data line
                    const values = line.split('\t').map(v => (v === '\\N' ? null : v));
                    currentRowBatch.push(values);

                    if (currentRowBatch.length >= BATCH_SIZE) {
                        await insertBatch(client, currentTable, currentColumns, currentRowBatch);
                        currentRowBatch = [];
                    }
                }
            } else {
                // Normal SQL mode
                const trimmedLine = line.trim();

                if (!trimmedLine || trimmedLine.startsWith('--')) continue;

                if (trimmedLine.startsWith('COPY ')) {
                    // "COPY public.table_name (col1, col2) FROM stdin;"
                    // Extract table name and columns
                    const match = trimmedLine.match(/COPY\s+(.+?)\s+\((.+?)\)\s+FROM\s+stdin;/i);
                    if (match) {
                        currentTable = match[1];
                        // Columns can be quoted, but usually in pg_dump they are simple or quoted.
                        // We'll trust the dump format is consistent: comma separated
                        currentColumns = match[2].split(',').map(c => c.trim());
                        isCopyBlock = true;
                        console.log(`Starting COPY import for table: ${currentTable}`);
                    } else {
                        console.warn(`Warning: Could not parse COPY line: ${line}`);
                    }
                } else {
                    // Accumulate standard SQL
                    sqlBuffer += line + '\n';
                    if (trimmedLine.endsWith(';')) {
                        // Execute accumulated SQL
                        try {
                            await client.query(sqlBuffer);
                            sqlBuffer = '';
                        } catch (e) {
                            console.error('Error executing SQL:', sqlBuffer);
                            throw e;
                        }
                    }
                }
            }
        }

        // Checking for remaining buffer
        if (sqlBuffer.trim()) {
            // It's possible the last line didn't end with ; or file ended abruptly
            // But pg_dump usually plays nice.
            if (sqlBuffer.trim().endsWith(';')) {
                await client.query(sqlBuffer);
            }
        }

        await client.query('COMMIT');
        console.log('Import completed successfully!');

    } catch (error) {
        console.error('Import failed:', error);
        if (client!) {
            try {
                await client.query('ROLLBACK');
                console.log('Rolled back transaction.');
            } catch (rollbackError) {
                console.error('Error rolling back:', rollbackError);
            }
        }
        process.exit(1);
    } finally {
        if (client!) client.release();
        await pool.end();
    }
}

async function insertBatch(client: PoolClient, table: string, columns: string[], rows: any[][]) {
    if (rows.length === 0) return;

    // Construct INSERT query
    // INSERT INTO table (col1, col2) VALUES ($1, $2), ($3, $4) ...

    // We need to flatten the rows for the parameterized query text
    const flatValues: any[] = [];
    const rowPlaceholders: string[] = [];

    let paramIndex = 1;
    for (const row of rows) {
        const rowParams: string[] = [];
        for (const val of row) {
            rowParams.push(`$${paramIndex++}`);
            flatValues.push(val);
        }
        rowPlaceholders.push(`(${rowParams.join(', ')})`);
    }

    const query = `INSERT INTO ${table} (${columns.join(', ')}) VALUES ${rowPlaceholders.join(', ')}`;

    try {
        await client.query(query, flatValues);
    } catch (e) {
        console.error(`Error inserting batch into ${table}:`, e);
        throw e;
    }
}

importSql();
