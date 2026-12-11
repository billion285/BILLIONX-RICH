import "dotenv/config";
import fs from "fs";
import path from "path";
import { Pool } from "pg";

type LotteryGroupRow = {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string | Date | null;
};

type LotteryRow = {
  id: string;
  group_id: string | null;
  name: string;
  external_slug: string | null;
  close_time: string;
  result_time: string;
  schedule_type: string;
  open_days: any;
  open_dates: any;
  advance_days: number;
  postponed_date: string | Date | null;
  is_open: boolean;
  is_active: boolean;
  created_at: string | Date | null;
};

function toNumberArray(v: unknown): number[] {
  if (Array.isArray(v)) return v.map((x) => Number(x)).filter((n) => Number.isFinite(n));
  if (v == null) return [];
  // If DB returns a JSON string, parse it
  if (typeof v === "string") {
    try {
      const parsed = JSON.parse(v);
      if (Array.isArray(parsed)) return parsed.map((x) => Number(x)).filter((n) => Number.isFinite(n));
    } catch {}
    // Handle Postgres array literal: {1,2,3} or {"1","2"}
    const trimmed = v.trim();
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      const inner = trimmed.slice(1, -1).trim();
      if (!inner) return [];
      return inner
        .split(",")
        .map((s) => s.trim().replace(/^"+|"+$/g, ""))
        .map((s) => Number(s))
        .filter((n) => Number.isFinite(n));
    }
    return [];
  }
  // If DB returns an object (json/jsonb)
  if (typeof v === "object") {
    try {
      const asAny = v as any;
      if (Array.isArray(asAny)) return asAny.map((x: any) => Number(x)).filter((n: number) => Number.isFinite(n));
    } catch {}
  }
  return [];
}

function argValue(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  if (idx === -1) return undefined;
  return process.argv[idx + 1];
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

function toIsoOrNull(v: unknown): string | null {
  if (v == null) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

async function selectAll<T>(pool: Pool, sql: string, params: any[] = []): Promise<T[]> {
  const res = await pool.query(sql, params);
  return res.rows as T[];
}

async function upsertRows(pool: Pool, table: string, rows: Record<string, any>[], conflictKeys: string[]) {
  if (rows.length === 0) return;
  const cols = Object.keys(rows[0]);
  const conflict = conflictKeys.map((k) => `"${k}"`).join(", ");
  const setClause = cols
    .filter((c) => !conflictKeys.includes(c))
    .map((c) => `"${c}" = EXCLUDED."${c}"`)
    .join(", ");

  const values: any[] = [];
  const placeholders: string[] = [];
  let p = 1;
  for (const r of rows) {
    const rowPlaceholders: string[] = [];
    for (const c of cols) {
      values.push(r[c]);
      rowPlaceholders.push(`$${p++}`);
    }
    placeholders.push(`(${rowPlaceholders.join(", ")})`);
  }

  const q = `
    INSERT INTO "${table}" (${cols.map((c) => `"${c}"`).join(", ")})
    VALUES ${placeholders.join(", ")}
    ON CONFLICT (${conflict})
    DO UPDATE SET ${setClause};
  `;
  await pool.query(q, values);
}

async function main() {
  const sourceUrl = process.env.SOURCE_DATABASE_URL ?? argValue("--source");
  const targetUrl = process.env.TARGET_DATABASE_URL ?? argValue("--target");
  const snapshotPath =
    process.env.LOTTERY_SNAPSHOT_PATH ??
    argValue("--snapshot") ??
    path.join(process.cwd(), "server", "seed", "lotterySnapshot.json");

  // User requested: only lottery groups + lottery types (no rounds)

  if (!sourceUrl) throw new Error("Missing SOURCE_DATABASE_URL (or --source)");
  if (!targetUrl) throw new Error("Missing TARGET_DATABASE_URL (or --target)");

  const sourcePool = new Pool({ connectionString: sourceUrl, max: 3 });
  const targetPool = new Pool({ connectionString: targetUrl, max: 3 });

  try {
    console.log("Loading lottery data from SOURCE...");
    const groups = await selectAll<LotteryGroupRow>(
      sourcePool,
      `SELECT id, name, description, is_active, created_at
       FROM lottery_groups
       ORDER BY created_at NULLS LAST, name ASC`
    );
    const lotteries = await selectAll<LotteryRow>(
      sourcePool,
      `SELECT id, group_id, name, external_slug, close_time, result_time, schedule_type,
              COALESCE(to_jsonb(open_days), '[]'::jsonb) as open_days,
              COALESCE(to_jsonb(open_dates), '[]'::jsonb) as open_dates,
              advance_days, postponed_date, is_open, is_active, created_at
       FROM lotteries
       ORDER BY created_at NULLS LAST, name ASC`
    );

    const snapshot = {
      version: 1,
      generatedAt: new Date().toISOString(),
      counts: { groups: groups.length, lotteries: lotteries.length },
      groups: groups.map((g) => ({
        id: g.id,
        name: g.name,
        description: g.description,
        isActive: g.is_active,
        createdAt: toIsoOrNull(g.created_at),
      })),
      lotteries: lotteries.map((l) => ({
        id: l.id,
        groupId: l.group_id,
        name: l.name,
        externalSlug: l.external_slug,
        closeTime: l.close_time,
        resultTime: l.result_time,
        scheduleType: l.schedule_type,
        openDays: toNumberArray(l.open_days),
        openDates: toNumberArray(l.open_dates),
        advanceDays: l.advance_days ?? 0,
        postponedDate: toIsoOrNull(l.postponed_date),
        isOpen: l.is_open,
        isActive: l.is_active,
        createdAt: toIsoOrNull(l.created_at),
      })),
    };

    console.log(`Writing snapshot -> ${snapshotPath}`);
    fs.mkdirSync(path.dirname(snapshotPath), { recursive: true });
    fs.writeFileSync(snapshotPath, JSON.stringify(snapshot, null, 2), "utf8");

    console.log("Upserting into TARGET...");
    await targetPool.query("BEGIN");
    await upsertRows(
      targetPool,
      "lottery_groups",
      groups.map((g) => ({
        id: g.id,
        name: g.name,
        description: g.description,
        is_active: g.is_active,
        created_at: g.created_at ? new Date(g.created_at) : null,
      })),
      ["id"]
    );
    await upsertRows(
      targetPool,
      "lotteries",
      lotteries.map((l) => ({
        id: l.id,
        group_id: l.group_id,
        name: l.name,
        external_slug: l.external_slug,
        close_time: l.close_time,
        result_time: l.result_time,
        schedule_type: l.schedule_type,
        // IMPORTANT: target column is json/jsonb; send JSON text, not a Postgres array literal.
        open_days: JSON.stringify(toNumberArray(l.open_days)),
        open_dates: JSON.stringify(toNumberArray(l.open_dates)),
        advance_days: l.advance_days ?? 0,
        postponed_date: l.postponed_date ? new Date(l.postponed_date) : null,
        is_open: l.is_open,
        is_active: l.is_active,
        created_at: l.created_at ? new Date(l.created_at) : null,
      })),
      ["id"]
    );
    await targetPool.query("COMMIT");

    console.log(
      `Done. groups=${groups.length} lotteries=${lotteries.length}`
    );
  } catch (e) {
    try {
      await targetPool.query("ROLLBACK");
    } catch {}
    throw e;
  } finally {
    await sourcePool.end();
    await targetPool.end();
  }
}

main().catch((err) => {
  console.error("sync-lotteries failed:", err);
  process.exit(1);
});

