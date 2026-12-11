import 'dotenv/config';
import * as fs from 'fs';
import { fetchResultsFromExpserve, scrapeLatestResults } from "../server/services/scraper-expserve";

async function detailedTest() {
    let output = '';

    const slugs = [
        { slug: 'moexbc', name: 'รัสเซีย' },
        { slug: 'xosoextra', name: 'ฮานอย Extra' },
    ];

    for (const { slug, name } of slugs) {
        output += `\n${'='.repeat(50)}\n`;
        output += `Testing: ${name} (${slug})\n`;
        output += `${'='.repeat(50)}\n`;

        // Test backward list scrape
        output += '\n1. Backward list scrape:\n';
        try {
            const backwardResults = await scrapeLatestResults(slug);
            output += `   Found ${backwardResults.length} results\n`;
            for (let i = 0; i < Math.min(3, backwardResults.length); i++) {
                const r = backwardResults[i];
                output += `   [${i}] ${r.dateStr}: top3=${r.top3}, bottom2=${r.bottom2}\n`;
            }
        } catch (e) {
            output += `   Error: ${e}\n`;
        }

        // Test result page scrape for yesterday
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayStr = yesterday.toISOString().split('T')[0];

        output += `\n2. Result page for ${yesterdayStr}:\n`;
        try {
            const result = await fetchResultsFromExpserve(slug, yesterdayStr);
            if (result) {
                output += `   Result: top3=${result.top3}, top2=${result.top2}, bottom2=${result.bottom2}\n`;
            } else {
                output += `   No result found\n`;
            }
        } catch (e) {
            output += `   Error: ${e}\n`;
        }
    }

    fs.writeFileSync('detailed-test-output.txt', output);
    console.log('Output saved to detailed-test-output.txt');
}

detailedTest().catch(console.error);
