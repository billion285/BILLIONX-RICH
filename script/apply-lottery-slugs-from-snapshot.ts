import "dotenv/config";
import fs from "fs";
import path from "path";
import { Pool } from "pg";

type Snapshot = {
  lotteries: { id: string; name: string; externalSlug: string | null }[];
};

async function main() {
  const targetUrl = process.env.TARGET_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!targetUrl) throw new Error("Missing TARGET_DATABASE_URL (or DATABASE_URL)");

  const snapshotPath =
    process.env.LOTTERY_SNAPSHOT_PATH ??
    path.join(process.cwd(), "server", "seed", "lotterySnapshot.json");
  if (!fs.existsSync(snapshotPath)) throw new Error(`Missing ${snapshotPath}`);

  const snapshot = JSON.parse(fs.readFileSync(snapshotPath, "utf8")) as Snapshot;
  const pool = new Pool({ connectionString: targetUrl, max: 3 });

  try {
    const updates = snapshot.lotteries.filter((l) => !!l.externalSlug);
    await pool.query("BEGIN");
    for (const l of updates) {
      await pool.query(
        `UPDATE lotteries
         SET external_slug = $1
         WHERE id = $2`,
        [l.externalSlug, l.id]
      );
    }
    await pool.query("COMMIT");

    const r = await pool.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(external_slug)::int AS with_slug
       FROM lotteries`
    );
    console.log(`Applied external_slug for ${updates.length} lotteries from snapshot.`);
    console.log(`Target now: total=${r.rows[0].total}, with_slug=${r.rows[0].with_slug}`);
  } catch (e) {
    try {
      await pool.query("ROLLBACK");
    } catch {}
    throw e;
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("apply-lottery-slugs-from-snapshot failed:", err);
  process.exit(1);
});

