import { Pool, types } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from "@shared/schema";

const TIMESTAMP_OID = 1114; // timestamp without time zone
const TIMESTAMPTZ_OID = 1184; // timestamp with time zone
const DATE_OID = 1082; // date

// Parse timestamps as UTC to avoid TZ-dependent shifts with "timestamp without time zone".
types.setTypeParser(TIMESTAMP_OID, (value) => new Date(`${value}Z`));
types.setTypeParser(TIMESTAMPTZ_OID, (value) => new Date(value));
types.setTypeParser(DATE_OID, (value) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
});

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// Connection pool optimized for peak performance on Render 1c-2g
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  min: process.env.NODE_ENV === 'test' ? 0 : 2, // Keep warm connections unless in test environment
  max: parseInt(process.env.DATABASE_POOL_MAX || "22", 10),
  idleTimeoutMillis: 10000,     // Close idle connections faster (10 seconds) to free DB RAM
  connectionTimeoutMillis: 30000, // Allow 30 seconds for Render cold starts
  statement_timeout: parseInt(process.env.DATABASE_STATEMENT_TIMEOUT_MS || "60000", 10),
  ssl: (process.env.DATABASE_URL?.includes('localhost') || process.env.DATABASE_URL?.includes('127.0.0.1')) ? false : { rejectUnauthorized: false },
});
pool.on('error', (err) => {
  console.error('[Database] Primary pool idle client error:', err.message);
});
export const db = drizzle(pool, { schema });

// [CQRS] Database Read Pool (For read-heavy queries across both Backend and Frontend)
// Automatically falls back to the main DB if DATABASE_READ_URL is not provided or empty
const rawReadUrl = process.env.DATABASE_READ_URL?.trim();
export const hasReadReplica = Boolean(rawReadUrl) && rawReadUrl !== process.env.DATABASE_URL?.trim();
const readUrl = hasReadReplica ? rawReadUrl! : process.env.DATABASE_URL;

export const poolRead = hasReadReplica ? new Pool({
  connectionString: readUrl,
  min: process.env.NODE_ENV === 'test' ? 0 : 2,
  max: parseInt(process.env.DATABASE_READ_POOL_MAX || process.env.DATABASE_POOL_MAX || "25", 10),
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 30000,
  statement_timeout: parseInt(process.env.DATABASE_READ_STATEMENT_TIMEOUT_MS || "90000", 10),
  ssl: (readUrl?.includes('localhost') || readUrl?.includes('127.0.0.1')) ? false : { rejectUnauthorized: false },
}) : pool;
if (hasReadReplica) {
  poolRead.on('error', (err) => {
    console.error('[Database] Read Replica pool idle client error:', err.message);
  });
}
export const dbRead = hasReadReplica ? drizzle(poolRead, { schema }) : db;

console.log(`[Database] Pools initialized: Primary(max=${pool.options.max}), Read(${hasReadReplica ? `Replica max=${poolRead.options.max}` : "Fallback to Primary"})`);

