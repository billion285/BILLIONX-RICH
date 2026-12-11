import 'dotenv/config';
import * as cheerio from 'cheerio';
import * as fs from 'fs';

// Test fetching from the main result page - which shows ALL current results
async function testMainResultPage() {
    const url = 'https://exphuay.com/result';
    console.log(`Fetching: ${url}`);

    const response = await fetch(url);
    const html = await response.text();

    // Save raw HTML for analysis
    fs.writeFileSync('result-page-raw.html', html);
    console.log('Saved raw HTML to result-page-raw.html');

    const $ = cheerio.load(html);

    // Look for JSON data in script tags (SvelteKit style)
    const scripts = $('script[data-sveltekit-fetched]');
    console.log(`\nFound ${scripts.length} SvelteKit data scripts`);

    scripts.each((i, el) => {
        const dataUrl = $(el).attr('data-url');
        console.log(`  Script ${i}: ${dataUrl}`);
    });

    // Try to find the API data
    const apiScript = $('script[data-sveltekit-fetched][data-url*="/api/"]').html();
    if (apiScript) {
        console.log('\nFound API script data, parsing...');
        try {
            const json = JSON.parse(apiScript);
            if (json.body) {
                const body = JSON.parse(json.body);
                console.log('\nParsed body type:', typeof body);
                console.log('Body keys:', Object.keys(body).slice(0, 10));

                // Try to find lottery results
                if (body.response && Array.isArray(body.response)) {
                    console.log(`\nFound ${body.response.length} items in response`);
                    // Print first few
                    for (let i = 0; i < Math.min(5, body.response.length); i++) {
                        const item = body.response[i];
                        console.log(`  [${i}]: ${JSON.stringify(item).slice(0, 200)}`);
                    }
                }
            }
        } catch (e) {
            console.log('Error parsing:', e);
        }
    }

    // Also look for result cards in HTML
    console.log('\n=== Looking for result cards in HTML ===');

    // The page likely has links like /result/laoredcross with results
    const resultLinks = $('a[href^="/result/"]');
    console.log(`Found ${resultLinks.length} result links`);

    // Print some samples
    resultLinks.slice(0, 10).each((i, el) => {
        const href = $(el).attr('href');
        const text = $(el).text().trim().replace(/\s+/g, ' ').slice(0, 80);
        console.log(`  ${href}: ${text}`);
    });
}

testMainResultPage().catch(console.error);
