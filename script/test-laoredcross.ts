import 'dotenv/config';
import * as fs from 'fs';
import { fetchResultsFromExpserve, scrapeLatestResults } from "../server/services/scraper-expserve";

async function testLaoredcross() {
    let output = '';
    const slug = 'laoredcross';
    const dateStr = '2026-02-03';

    output += `Testing ${slug} for date ${dateStr}\n`;
    output += '='.repeat(50) + '\n\n';

    // Test backward list
    output += '1. Backward list scrape:\n';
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

    // Test result page
    output += `\n2. Result page for ${dateStr}:\n`;
    try {
        const result = await fetchResultsFromExpserve(slug, dateStr);
        if (result) {
            output += `   Result: top3=${result.top3}, top2=${result.top2}, bottom2=${result.bottom2}\n`;
        } else {
            output += `   No result found\n`;
        }
    } catch (e) {
        output += `   Error: ${e}\n`;
    }

    fs.writeFileSync('laoredcross-test.txt', output);
    console.log('Output saved to laoredcross-test.txt');
    console.log(output);
}

testLaoredcross().catch(console.error);
