import 'dotenv/config';
import { fetchResultsFromExpserve } from "../server/services/scraper-expserve";

async function debug() {
    const slugs = [
        "laostarsvip",
        "laounionvip",
        "laosvip",
        "laosamaki", // to test if it exists
        "xsktvn",
        "laosasean",
        "laoshd"
    ];

    const today = new Date().toISOString().split('T')[0];
    console.log(`Checking results for today: ${today}\n`);

    for (const slug of slugs) {
        try {
            console.log(`Checking [${slug}]...`);
            const result = await fetchResultsFromExpserve(slug, today);
            if (result) {
                console.log(`  Result: ${result.top3} / ${result.bottom2}`);
            } else {
                console.log(`  No result found.`);
            }
        } catch (e) {
            console.log(`  Error: ${e}`);
        }
    }
}

debug();
