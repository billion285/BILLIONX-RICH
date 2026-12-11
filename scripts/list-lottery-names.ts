
import { db } from "../server/db";
import { lotteries } from "../shared/schema";

async function main() {
    console.log("Fetching lottery names...");
    const allLotteries = await db.select().from(lotteries);
    console.log("--- Lottery Names in DB ---");
    allLotteries.forEach(l => console.log(`"${l.name}" (ID: ${l.id})`));
    console.log("---------------------------");
    process.exit(0);
}

main().catch(console.error);
