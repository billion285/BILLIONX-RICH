import pg from "pg";

const remoteUrl = process.env.REMOTE_DATABASE_URL || process.env.REMOTE_DB_URL;
const localUrl = process.env.LOCAL_DATABASE_URL || process.env.LOCAL_DB_URL || process.env.DATABASE_URL;

if (!remoteUrl || !localUrl) {
  console.error("Missing REMOTE_DATABASE_URL or LOCAL_DATABASE_URL (or DATABASE_URL for local).");
  process.exit(1);
}

const remote = new pg.Client({ connectionString: remoteUrl, ssl: { rejectUnauthorized: false } });
const local = new pg.Client({ connectionString: localUrl });

async function getTables(client) {
  const result = await client.query(
    `
    select table_name
    from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE'
    order by table_name;
    `
  );
  return result.rows.map((row) => row.table_name);
}

async function getColumns(client, table) {
  const result = await client.query(
    `
    select column_name
    from information_schema.columns
    where table_schema = 'public' and table_name = $1
    order by ordinal_position;
    `,
    [table]
  );
  return result.rows.map((row) => row.column_name);
}

async function getColumnMeta(client, table) {
  const result = await client.query(
    `
    select column_name, data_type, udt_name
    from information_schema.columns
    where table_schema = 'public' and table_name = $1
    order by ordinal_position;
    `,
    [table]
  );

  const map = new Map();
  for (const row of result.rows) {
    const isJson = row.data_type === "json" || row.data_type === "jsonb";
    map.set(row.column_name, { isJson, dataType: row.data_type, udtName: row.udt_name });
  }
  return map;
}

async function getSerialColumns(client, table) {
  const result = await client.query(
    `
    select column_name
    from information_schema.columns
    where table_schema = 'public'
      and table_name = $1
      and column_default like 'nextval%'
    order by ordinal_position;
    `,
    [table]
  );
  return result.rows.map((row) => row.column_name);
}

async function setSequenceToMax(table, column) {
  const seqResult = await local.query(
    `select pg_get_serial_sequence($1, $2) as seq;`,
    [`"${table}"`, column]
  );
  const seqName = seqResult.rows[0]?.seq;
  if (!seqName) return;

  const maxResult = await local.query(
    `select max("${column}") as max_id from "${table}";`
  );
  const maxId = maxResult.rows[0]?.max_id || 0;
  await local.query(`select setval($1, $2, true);`, [seqName, maxId]);
}

function parsePgArrayLiteral(value) {
  if (typeof value !== "string") return value;
  if (!value.startsWith("{") || !value.endsWith("}")) return value;
  const inner = value.slice(1, -1);
  if (!inner) return [];
  const parts = inner.split(",").map((part) => part.replace(/^\"|\"$/g, ""));
  const numeric = parts.every((part) => /^-?\d+(?:\.\d+)?$/.test(part));
  return numeric ? parts.map((part) => Number(part)) : parts;
}

function normalizeJsonValue(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") {
    try {
      JSON.parse(value);
      return value;
    } catch {
      return JSON.stringify(parsePgArrayLiteral(value));
    }
  }
  return JSON.stringify(value);
}

async function insertBatch(table, columns, rows, columnMeta) {
  if (rows.length === 0) return;

  const values = [];
  const params = [];
  let paramIndex = 1;

  for (const row of rows) {
    const placeholders = [];
    for (const column of columns) {
      const meta = columnMeta.get(column);
      const value = meta?.isJson ? normalizeJsonValue(row[column]) : row[column];
      params.push(value);
      placeholders.push(`$${paramIndex}`);
      paramIndex += 1;
    }
    values.push(`(${placeholders.join(", ")})`);
  }

  const columnList = columns.map((col) => `"${col}"`).join(", ");
  const sql = `insert into "${table}" (${columnList}) values ${values.join(", ")}`;
  await local.query(sql, params);
}

async function syncTable(table) {
  const columns = await getColumns(remote, table);
  if (columns.length === 0) return;
  const columnMeta = await getColumnMeta(local, table);

  const batchLimit = Math.max(1, Math.floor(65535 / columns.length));
  const batchSize = Math.min(1000, batchLimit);

  console.log(`[sync] ${table}: columns=${columns.length} batch=${batchSize}`);

  await remote.query("BEGIN");
  await remote.query(`DECLARE cur_${table} CURSOR FOR select * from "${table}"`);

  while (true) {
    const batch = await remote.query(`FETCH FORWARD ${batchSize} FROM cur_${table}`);
    if (batch.rows.length === 0) break;
    await insertBatch(table, columns, batch.rows, columnMeta);
  }

  await remote.query(`CLOSE cur_${table}`);
  await remote.query("COMMIT");
}

async function main() {
  await remote.connect();
  await local.connect();

  const tables = await getTables(remote);
  console.log(`[sync] tables=${tables.length}`);

  await local.query("BEGIN");
  try {
    await local.query("SET session_replication_role = 'replica'");
  } catch (error) {
    console.log("[sync] Could not set session_replication_role, proceeding with constraints.");
  }

  for (const table of tables) {
    await local.query(`TRUNCATE TABLE "${table}" CASCADE`);
  }

  for (const table of tables) {
    await syncTable(table);
  }

  for (const table of tables) {
    const serialColumns = await getSerialColumns(local, table);
    for (const column of serialColumns) {
      await setSequenceToMax(table, column);
    }
  }

  try {
    await local.query("SET session_replication_role = 'origin'");
  } catch (error) {
    // ignore
  }

  await local.query("COMMIT");
  await remote.end();
  await local.end();

  console.log("[sync] done");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
