import { and, eq, like } from "drizzle-orm";

const TARGET_DATE = process.argv[2] || "2026-01-21";
const TARGET_TOP3 = process.argv[3] || "";
const TARGET_BOTTOM2 = process.argv[4] || "";
const TARGET_NAMES = process.argv.slice(5).filter(Boolean);
const TARGET_SLUGS = (process.env.TARGET_SLUGS || "")
  .split(",")
  .map((slug) => slug.trim())
  .filter(Boolean);

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("Missing DATABASE_URL. Example: DATABASE_URL=postgresql://... tsx scripts/re-scrape-jan21-2026.ts");
  process.exit(1);
}

const THAI_OFFSET_MS = 7 * 60 * 60 * 1000;

function formatThailandDate(date: Date): string {
  const utcTime = date.getTime() + (date.getTimezoneOffset() * 60000);
  const thaiDate = new Date(utcTime + THAI_OFFSET_MS);
  const year = thaiDate.getFullYear();
  const month = String(thaiDate.getMonth() + 1).padStart(2, "0");
  const day = String(thaiDate.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function shiftUtcDays(date: Date, days: number): Date {
  const shifted = new Date(date.getTime());
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted;
}

function getResultCalendarDate(lotteryDay: Date, resultTime: string): Date {
  const [hours] = resultTime.split(":").map(Number);
  if (!Number.isFinite(hours)) return lotteryDay;
  if (hours < 4) {
    return shiftUtcDays(lotteryDay, 1);
  }
  return lotteryDay;
}

function getResultDateCandidates(lotteryDay: Date, resultTime: string): string[] {
  const shiftedDateStr = formatThailandDate(getResultCalendarDate(lotteryDay, resultTime));
  const baseDateStr = formatThailandDate(lotteryDay);
  const [hours] = resultTime.split(":").map(Number);

  if (Number.isFinite(hours) && hours < 4 && baseDateStr !== shiftedDateStr) {
    return [baseDateStr, shiftedDateStr];
  }

  return [shiftedDateStr];
}

async function run() {
  const { db, pool } = await import("../server/db");
  const { lotteryRounds, lotteries } = await import("../shared/schema");
  const { fetchResultsFromExpserve } = await import("../server/services/scraper-expserve");
  const { processRoundResults } = await import("../server/lottery-results");

  let normalizedDate = TARGET_DATE;
  const parts = TARGET_DATE.split("-").map(Number);
  if (parts.length === 3 && parts[0] <= 31 && parts[2] >= 2000) {
    normalizedDate = `${parts[2]}-${String(parts[1]).padStart(2, "0")}-${String(parts[0]).padStart(2, "0")}`;
  }
  const dateKey = normalizedDate.slice(2).replace(/-/g, "");

  const filters = [like(lotteryRounds.roundKey, `R${dateKey}%`)];
  if (TARGET_TOP3) filters.push(eq(lotteryRounds.top3Result, TARGET_TOP3));
  if (TARGET_BOTTOM2) filters.push(eq(lotteryRounds.bottom2Result, TARGET_BOTTOM2));

  let rounds = await db
    .select({
      roundId: lotteryRounds.id,
      roundKey: lotteryRounds.roundKey,
      roundDate: lotteryRounds.roundDate,
      top3Result: lotteryRounds.top3Result,
      bottom2Result: lotteryRounds.bottom2Result,
      lotteryName: lotteries.name,
      resultTime: lotteries.resultTime,
      externalSlug: lotteries.externalSlug,
    })
    .from(lotteryRounds)
    .innerJoin(lotteries, eq(lotteryRounds.lotteryId, lotteries.id))
    .where(and(...filters))
    .orderBy(lotteries.name);

  if (TARGET_NAMES.length > 0) {
    const nameSet = new Set(TARGET_NAMES.map((name) => name.trim()));
    rounds = rounds.filter((round) => nameSet.has(round.lotteryName));
  }

  if (TARGET_SLUGS.length > 0) {
    const slugSet = new Set(TARGET_SLUGS);
    rounds = rounds.filter((round) => round.externalSlug && slugSet.has(round.externalSlug));
  }

  if (rounds.length === 0) {
    console.log(`No rounds matched on ${TARGET_DATE}.`);
    await pool.end();
    return;
  }

  console.log(`Matched rounds: ${rounds.length}`);

  let successCount = 0;
  let failCount = 0;

  for (const round of rounds) {
    const slug = round.externalSlug;
    if (!slug) {
      console.log(`[SKIP] ${round.lotteryName} (${round.roundKey}) missing external slug.`);
      failCount++;
      continue;
    }

    const candidates = getResultDateCandidates(new Date(round.roundDate), round.resultTime);
    let scraped = null as Awaited<ReturnType<typeof fetchResultsFromExpserve>>;
    let usedDate = candidates[0];

    for (const dateStr of candidates) {
      scraped = await fetchResultsFromExpserve(slug, dateStr);
      if (scraped) {
        usedDate = dateStr;
        break;
      }
    }

    if (!scraped) {
      console.log(`[FAIL] ${round.lotteryName} (${round.roundKey}) no results for ${candidates.join(", ")}.`);
      failCount++;
      continue;
    }

    try {
      await processRoundResults({
        roundId: round.roundId,
        roundKey: round.roundKey,
        top3Result: scraped.top3,
        top2Result: scraped.top2,
        bottom2Result: scraped.bottom2,
        source: "script",
      });

      console.log(
        `[OK] ${round.lotteryName} (${round.roundKey}) ${round.top3Result}/${round.bottom2Result} -> ${scraped.top3}/${scraped.bottom2} (date ${usedDate})`
      );
      successCount++;
    } catch (error) {
      console.log(`[FAIL] ${round.lotteryName} (${round.roundKey}) ${error}`);
      failCount++;
    }
  }

  console.log(`Done. success=${successCount}, fail=${failCount}`);
  await pool.end();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
