import { db } from "./server/db";
import { halfPaymentNumbers, lotteryRounds } from "./shared/schema";
import { desc } from "drizzle-orm";

async function main() {
    const nums = await db.select().from(halfPaymentNumbers).orderBy(desc(halfPaymentNumbers.createdAt)).limit(10);
    console.log("Half payment numbers (latest):");
    console.log(nums);
    
    // Check rounds
    const rounds = await db.select().from(lotteryRounds).orderBy(desc(lotteryRounds.roundDate)).limit(5);
    console.log("Latest Rounds:");
    console.log(rounds.map(r => ({id: r.id, lotteryId: r.lotteryId, roundDate: r.roundDate})));
    process.exit(0);
}
main();
