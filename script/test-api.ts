import 'dotenv/config';
import * as cheerio from 'cheerio';
import * as fs from 'fs';

async function testBackwardApi() {
    const slugs = ['moexbc', 'xosoextra'];
    let output = '';

    for (const slug of slugs) {
        output += `\n=== Testing ${slug} ===\n`;

        const url = `https://exphuay.com/backward/${slug}`;
        output += `Fetching: ${url}\n`;

        try {
            const response = await fetch(url);
            const html = await response.text();
            const $ = cheerio.load(html);

            // Find the script with data-sveltekit-fetched
            const scriptData = $('script[data-sveltekit-fetched][data-url*="/api/backward/"]').html();

            if (scriptData) {
                const json = JSON.parse(scriptData);

                if (json.body) {
                    const body = JSON.parse(json.body);

                    if (Array.isArray(body.response) && body.response.length > 0) {
                        output += `Found ${body.response.length} items\n`;
                        output += '\nFirst 5 items (showing key fields):\n';
                        for (let i = 0; i < Math.min(5, body.response.length); i++) {
                            const item = body.response[i];
                            output += `  [${i}]: date=${item.lottosDate?.split('T')[0]}, lottosNumber=${item.lottosNumber}, lottosUnder=${item.lottosUnder}\n`;
                        }
                    }
                }
            } else {
                output += 'No JSON API data found, checking HTML directly...\n';

                // Fallback: parse from visible list
                const listItems: string[] = [];
                $('ul li a').each((_, el) => {
                    const text = $(el).text();
                    if (text.includes('|') && /\d{3}/.test(text)) {
                        listItems.push(text.trim());
                    }
                });

                if (listItems.length > 0) {
                    output += '\nFound list items:\n';
                    listItems.slice(0, 5).forEach((item, i) => {
                        output += `  [${i}]: ${item}\n`;
                    });
                }
            }
        } catch (e) {
            output += `Error: ${e}\n`;
        }
    }

    fs.writeFileSync('test-output.txt', output);
    console.log('Output saved to test-output.txt');
}

testBackwardApi().catch(console.error);
