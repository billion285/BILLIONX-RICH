
import "dotenv/config";
import { db } from "../server/db";
import { DatabaseStorage } from "../server/storage";
import { users, lotteries, round, bets, betItems } from "@shared/schema";
import { eq } from "drizzle-orm";

async function main() {
    const storage = new DatabaseStorage();

    console.log("--- Starting Report Calculation Check ---");

    // 1. Get or Create a Member
    let member = await storage.getUserByUsername("test_member_report");
    if (!member) {
        console.log("Creating test member...");
        member = await storage.createUser({
            username: "test_member_report",
            password: "password",
            name: "Test Member",
            level: "member",
            parentId: (await storage.getAdminUser())!.id,
            sharePercent: "0",
            credit: "1000",
            isActive: true
        });
    }
    console.log(`Using Member: ${member.username} (ID: ${member.id})`);

    // 2. Get a valid Lottery and Round (Pending)
    const allLotteries = await storage.getLotteries();
    const activeLottery = allLotteries.find(l => l.isOpen && l.isActive);
    if (!activeLottery) {
        console.error("No active lottery found. Please enable one.");
        process.exit(1);
    }

    const currentRound = await storage.getOrCreateTodayRound(activeLottery.id);
    console.log(`Using Lottery: ${activeLottery.name}, Round: ${currentRound.id} (Date: ${currentRound.roundDate})`);

    // 3. Place a Bet (if not exists)
    // Check if we already have a bet for this round
    const existingBets = await db.select().from(bets).where(eq(bets.userId, member.id));
    let betId = "";

    const initialCredit = parseFloat(member.credit || "0");
    console.log(`Initial Credit: ${initialCredit}`);

    if (existingBets.length === 0) {
        console.log("Placing a test bet via proper logic simulation...");
        // Simulate what routes.ts does: Deduct Credit
        const totalAmount = 100;
        const totalCommission = 10;

        // Simulate Route Logic (Existing Buggy Logic): Only deducts totalAmount
        const newCredit = initialCredit - totalAmount;
        await storage.updateUser(member.id, { credit: newCredit.toString() });
        console.log(`Simulated Route Logic: Deducted ${totalAmount}. New Credit: ${newCredit}`);

        // Create bet manually
        const [newBet] = await db.insert(bets).values({
            userId: member.id,
            roundId: currentRound.id,
            totalAmount: totalAmount.toString(),
            totalCommission: totalCommission.toString(), // 10%
            totalWin: "0", // Pending
            note: "Test Bet",
            status: "pending",
            createdBy: member.id,
        }).returning();
        betId = newBet.id;

        await db.insert(betItems).values({
            betId: newBet.id,
            betType: "top2",
            number: "99",
            amount: totalAmount.toString(),
            payRate: "90",
            commissionRate: "10",
            commission: totalCommission.toString(),
            status: "pending"
        });
    } else {
        betId = existingBets[0].id;
        console.log(`Found existing bet: ${betId} Amount: ${existingBets[0].totalAmount}`);
    }

    // Reload member to get current credit
    const updatedMember = await storage.getUser(member.id);
    const currentCredit = parseFloat(updatedMember?.credit || "0");
    console.log(`Current Credit: ${currentCredit}`);
    console.log(`Credit Change: ${currentCredit - initialCredit} (Expect -90 if comm received, -100 if not)`);

    // 4. Run getMemberOwnReport
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0);
    const end = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59);

    console.log("\n--- Checking Pending Report ---");
    const pendingReport = await storage.getMemberOwnReport(member.id, { start, end }, 'pending');
    console.log("Pending Report Result:", JSON.stringify(pendingReport, null, 2));

    console.log("\n--- Analysis ---");
    console.log(`Total Bet: ${pendingReport.totalBet} (Expect 100)`);
    console.log(`Commission: ${pendingReport.commission} (Expect 10)`);
    console.log(`Win Amount: ${pendingReport.winAmount} (Expect 0)`);
    console.log(`Clear Upline (Net): ${pendingReport.clearUpline}`);
    console.log(`Expected Clear Upline (Win + Comm - Bet) = 0 + 10 - 100 = -90`);

    if (Number(pendingReport.clearUpline) === -90) {
        console.log("✅ Calculation matches formula: Net = Win + Comm - Bet");
    } else {
        console.log("❌ Calculation MISMATCH!");
    }
}

main().catch(console.error).then(() => process.exit(0));
