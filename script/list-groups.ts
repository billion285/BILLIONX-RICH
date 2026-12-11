import { db } from "../server/db";
import { lotteryGroups } from "../shared/schema";

async function main() {
    const groups = await db.select().from(lotteryGroups);
    console.log(JSON.stringify(groups, null, 2));
    process.exit(0);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
