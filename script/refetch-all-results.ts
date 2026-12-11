import 'dotenv/config';
import { db } from "../server/db";
import { lotteries, lotteryRounds } from "../shared/schema";
import { eq, and, isNotNull } from "drizzle-orm";
import { fetchResultsFromExpserve } from "../server/services/scraper-expserve";

/**
 * Script to re-fetch all lottery results from exphuay.com
 * This will correct any incorrect results that were previously scraped.
 */

function formatThailandDate(date: Date): string {
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

async function refetchAllResults() {
    console.log("Starting result re-fetch process...");
    console.log("This will re-fetch ALL announced lottery results from exphuay.com\n");

    // Get all lotteries with their external slugs
    const allLotteries = await db.select().from(lotteries);
    const lotteryMap = new Map(allLotteries.map(l => [l.id, l]));

    console.log(`Found ${allLotteries.length} lottery types.\n`);

    // Get all rounds with announced results
    const announcedRounds = await db.select()
        .from(lotteryRounds)
        .where(eq(lotteryRounds.resultAnnounced, true));

    console.log(`Found ${announcedRounds.length} rounds with announced results.\n`);

    let updated = 0;
    let skipped = 0;
    let failed = 0;
    let noSlug = 0;

    for (const round of announcedRounds) {
        const lottery = lotteryMap.get(round.lotteryId);

        if (!lottery) {
            console.log(`  ⚠ Round ${round.id}: Lottery not found, skipping`);
            skipped++;
            continue;
        }

        const slug = (lottery as any).externalSlug;
        if (!slug) {
            console.log(`  ⚠ ${lottery.name} (${round.roundKey}): No external slug, skipping`);
            noSlug++;
            continue;
        }

        // Get the date string for this round
        const roundDate = round.roundDate ? new Date(round.roundDate) : null;
        if (!roundDate) {
            console.log(`  ⚠ ${lottery.name} (${round.roundKey}): No round date, skipping`);
            skipped++;
            continue;
        }

        const dateStr = formatThailandDate(roundDate);

        try {
            // Fetch new result from exphuay
            const scraped = await fetchResultsFromExpserve(slug, dateStr);

            if (!scraped) {
                console.log(`  ✗ ${lottery.name} (${dateStr}): No result found on source`);
                failed++;
                continue;
            }

            // Check if result is different
            const isDifferent =
                round.top3Result !== scraped.top3 ||
                round.top2Result !== scraped.top2 ||
                round.bottom2Result !== scraped.bottom2;

            if (!isDifferent) {
                skipped++;
                continue;
            }

            // Update the round with new result
            await db.update(lotteryRounds)
                .set({
                    top3Result: scraped.top3,
                    top2Result: scraped.top2,
                    bottom2Result: scraped.bottom2,
                })
                .where(eq(lotteryRounds.id, round.id));

            console.log(`  ✓ ${lottery.name} (${dateStr}): ${round.top3Result}/${round.bottom2Result} → ${scraped.top3}/${scraped.bottom2}`);
            updated++;

        } catch (error) {
            console.log(`  ✗ ${lottery.name} (${dateStr}): Error - ${error}`);
            failed++;
        }
    }

    console.log("\n=== Re-fetch Summary ===");
    console.log(`Updated: ${updated}`);
    console.log(`Skipped (already correct): ${skipped}`);
    console.log(`No slug configured: ${noSlug}`);
    console.log(`Failed/Not found: ${failed}`);
    console.log("Done!");

    process.exit(0);
}

refetchAllResults().catch((err) => {
    console.error("Re-fetch failed:", err);
    process.exit(1);
});
