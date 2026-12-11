import { db } from "../server/db";
import { eq, inArray } from "drizzle-orm";
import {
    lotteryGroups,
    lotteries,
    lotteryRounds,
    userLotterySettings,
    bets,
    betItems,
    betItemAllocations,
    riskSettings,
    blockedNumbers,
    notifications,
    numberLimits
} from "../shared/schema";

async function deleteLottery(id: string) {
    console.log(`Deleting lottery: ${id}`);

    // 1. Delete associated settings
    await db.delete(userLotterySettings).where(eq(userLotterySettings.lotteryId, id));
    await db.delete(riskSettings).where(eq(riskSettings.lotteryId, id));
    await db.delete(blockedNumbers).where(eq(blockedNumbers.lotteryId, id));
    await db.delete(notifications).where(eq(notifications.relatedLotteryId, id));
    await db.delete(numberLimits).where(eq(numberLimits.lotteryId, id));

    // 2. Get all rounds to delete round-specific data
    const rounds = await db.select().from(lotteryRounds).where(eq(lotteryRounds.lotteryId, id));
    for (const round of rounds) {
        await db.delete(numberLimits).where(eq(numberLimits.roundId, round.id));

        // Get bets for this round
        const roundBets = await db.select().from(bets).where(eq(bets.roundId, round.id));
        for (const bet of roundBets) {
            const items = await db.select().from(betItems).where(eq(betItems.betId, bet.id));
            for (const item of items) {
                await db.delete(betItemAllocations).where(eq(betItemAllocations.betItemId, item.id));
            }
            await db.delete(betItems).where(eq(betItems.betId, bet.id));
            await db.delete(bets).where(eq(bets.id, bet.id));
        }
        await db.delete(lotteryRounds).where(eq(lotteryRounds.id, round.id));
    }

    // 3. Delete the lottery itself
    await db.delete(lotteries).where(eq(lotteries.id, id));
}

async function main() {
    const targetGroupNames = ["หวยลาว", "หวยฮานอย (เวียดนาม)"];

    console.log("Searching for groups:", targetGroupNames);
    const groupsToDel = await db.select().from(lotteryGroups).where(inArray(lotteryGroups.name, targetGroupNames));

    if (groupsToDel.length === 0) {
        console.log("No matching groups found.");
        process.exit(0);
    }

    for (const group of groupsToDel) {
        console.log(`Processing group: ${group.name} (${group.id})`);

        // Find all lotteries in this group
        const groupLotteries = await db.select().from(lotteries).where(eq(lotteries.groupId, group.id));
        console.log(`Found ${groupLotteries.length} lotteries to delete in group ${group.name}`);

        for (const lotto of groupLotteries) {
            await deleteLottery(lotto.id);
        }

        // Delete the group itself
        await db.delete(lotteryGroups).where(eq(lotteryGroups.id, group.id));
        console.log(`Deleted group: ${group.name}`);
    }

    console.log("Cleanup complete.");
    process.exit(0);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
