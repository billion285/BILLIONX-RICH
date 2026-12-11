import 'dotenv/config';
import { fetchResultsFromExpserve, scrapeLatestResults } from "../server/services/scraper-expserve";

async function testScraper() {
    const slugsToTest = [
        { slug: "xosoextra", name: "ฮานอย Extra" },
        { slug: "moexbc", name: "รัสเซีย" },
    ];

    // Test with yesterday's date since today's results might not be available yet
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const todayStr = today.toISOString().split('T')[0];
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    console.log(`Testing dates: ${todayStr} and ${yesterdayStr}\n`);

    for (const { slug, name } of slugsToTest) {
        console.log(`\n=== ${name} (${slug}) ===`);

        // Test backward list
        console.log(`\n1. Testing /backward/${slug}:`);
        try {
            const backwardResults = await scrapeLatestResults(slug);
            if (backwardResults.length > 0) {
                console.log(`   Found ${backwardResults.length} results from backward list:`);
                const latestFive = backwardResults.slice(0, 5);
                for (const r of latestFive) {
                    console.log(`   ${r.dateStr}: ${r.top3} / ${r.bottom2}`);
                }
            } else {
                console.log(`   No results from backward list!`);
            }
        } catch (e) {
            console.log(`   Error: ${e}`);
        }

        // Test specific date fetch
        for (const dateStr of [yesterdayStr, todayStr]) {
            console.log(`\n2. Testing /result/${slug}?date=${dateStr}:`);
            try {
                const result = await fetchResultsFromExpserve(slug, dateStr);
                if (result) {
                    console.log(`   Result: top3=${result.top3}, top2=${result.top2}, bottom2=${result.bottom2}`);
                } else {
                    console.log(`   No result for ${dateStr}`);
                }
            } catch (e) {
                console.log(`   Error: ${e}`);
            }
        }
    }
}

testScraper().catch(console.error);
