import 'dotenv/config';
import * as cheerio from 'cheerio';
import * as fs from 'fs';

async function debugResultPage() {
    const slug = 'laoredcross';
    const dateStr = '2026-02-03';
    const url = `https://exphuay.com/result/${slug}?date=${dateStr}`;

    console.log(`Fetching: ${url}`);

    const response = await fetch(url);
    const html = await response.text();

    // Save raw HTML
    fs.writeFileSync('debug-result-page.html', html);
    console.log('Saved HTML to debug-result-page.html');

    const $ = cheerio.load(html);

    // Check what extractTopAndBottom would get
    let topRaw: string | null = null;
    let bottom2: string | null = null;

    console.log('\n=== Scanning .mantine-Grid-col elements ===');
    $('.mantine-Grid-col').each((i, el) => {
        const text = $(el).text().replace(/\s+/g, " ").trim();
        if (text.includes('ตัวบน') || text.includes('ตัวล่าง')) {
            console.log(`[${i}] ${text.substring(0, 100)}`);
        }

        // Check for top
        if (!topRaw && (text.includes('3 ตัวบน') || text.includes('3ตัวบน'))) {
            const match = text.match(/\b\d{3}\b/);
            if (match) {
                topRaw = match[0];
                console.log(`  -> Found topRaw: ${topRaw}`);
            }
        }

        // Check for bottom
        if (!bottom2 && (text.includes('2 ตัวล่าง') || text.includes('2ตัวล่าง'))) {
            const match = text.match(/\b\d{2}\b/);
            if (match) {
                bottom2 = match[0];
                console.log(`  -> Found bottom2: ${bottom2}`);
            }
        }
    });

    console.log('\n=== Fallback: scanning page text ===');
    if (!topRaw || !bottom2) {
        const pageText = $.text().replace(/\s+/g, " ").trim();

        if (!topRaw) {
            const match = pageText.match(/\b\d{3}\b/);
            topRaw = match ? match[0] : null;
            console.log(`Fallback topRaw: ${topRaw}`);
        }

        if (!bottom2) {
            const matches = pageText.match(/\b\d{2}\b/g);
            if (matches && matches.length > 0) {
                bottom2 = matches[matches.length - 1];
                console.log(`Fallback bottom2 (last match): ${bottom2}`);
                console.log(`All 2-digit matches: ${matches.slice(-10).join(', ')}`);
            }
        }
    }

    console.log('\n=== Final Result ===');
    console.log(`topRaw: ${topRaw}`);
    console.log(`bottom2: ${bottom2}`);

    // Also check what the page title says
    const title = $('title').text();
    console.log(`\nPage title: ${title}`);
}

debugResultPage().catch(console.error);
