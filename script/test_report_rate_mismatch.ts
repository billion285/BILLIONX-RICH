
import "dotenv/config";
import { db } from "../server/db";
import { DatabaseStorage } from "../server/storage";
import { users, userLotterySettings, bets, betItems } from "@shared/schema";
import { eq, and } from "drizzle-orm";

async function main() {
    const storage = new DatabaseStorage();

    console.log("--- Starting Report Rate Mismatch Check ---");

    // 1. Get or Create a Member
    let member = await storage.getUserByUsername("test_rate_mismatch");
    let admin = await storage.getAdminUser();

    if (!member) {
        console.log("Creating test member...");
        member = await storage.createUser({
            username: "test_rate_mismatch",
            password: "password",
            name: "Test Member Rate",
            level: "member",
            parentId: admin!.id,
            sharePercent: "0",
            credit: "1000",
            isActive: true
        });
    }

    // 2. Clear existing settings for clear state
    // We can't easily clear, but we can Upsert.

    // 3. Set Initial Commission Rate to 30%
    const lottery = (await storage.getLotteries()).find(l => l.isOpen)!;
    console.log(`Using Lottery: ${lottery.name} (${lottery.id})`);

    // Ensure settings exist with 30% Comm for Top2
    await storage.upsertUserLotterySettings({
        userId: member!.id,
        lotteryId: lottery.id,
        commTop2: "30"
    });
    console.log("Set Member Commission to 30%");

    // 4. Place a Bet (simulated)
    const round = await storage.getOrCreateTodayRound(lottery.id);
    const totalAmount = 100;
    // Stored Commission in Bet should depend on the rate AT THAT TIME (30)
    const commAmount = 30; // 30% of 100

    const [newBet] = await db.insert(bets).values({
        userId: member!.id,
        roundId: round.id,
        totalAmount: totalAmount.toString(),
        totalCommission: commAmount.toString(),
        totalWin: "0",
        note: "Test Rate Check",
        status: "pending",
        createdBy: member!.id,
    }).returning();

    // Insert Item with 30% Rate
    await db.insert(betItems).values({
        betId: newBet.id,
        betType: "top2",
        number: "88",
        amount: totalAmount.toString(),
        payRate: "90",
        commissionRate: "30", // <--- STORED RATE
        commission: commAmount.toString(),
        status: "pending"
    });
    console.log(`Placed Bet ${newBet.id} with Stored Commission Rate: 30%`);

    // 5. CHANGE Member Commission Rate to 10%
    await storage.upsertUserLotterySettings({
        userId: member!.id,
        lotteryId: lottery.id,
        commTop2: "10"
    });
    console.log("Changed Member Commission Settings to 10% (Live Settings)");

    // 6. Check Report
    // If report uses Stored Rate (Item), it should show Comm 30.
    // If report uses Live Settings (Bug), it will show Comm 10.
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0);
    const end = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59);

    // We need to check 'getDownlineSummaryReport' because "Clear Downline" was mentioned.
    // This report is viewed by the UPLINE (Admin in this case).
    console.log("Generating Downline Summary Report for Admin (viewing Member)...");
    const report = await storage.getDownlineSummaryReport(admin!.id, { start, end }, 'pending');

    const memberResult = report.children.find(c => c.username === "test_rate_mismatch");

    if (memberResult) {
        console.log("\n--- Report Result ---");
        console.log(`Total Bet: ${memberResult.totalBet}`);
        console.log(`Commission Value: ${memberResult.commission}`);

        // Calculate implied rate
        const impliedRate = (memberResult.commission / memberResult.totalBet) * 100;
        console.log(`Implied Commission Rate in Report: ${impliedRate.toFixed(2)}%`);

        if (Math.abs(impliedRate - 30) < 0.1) {
            console.log("✅ Report uses STORED Rate (30%). Correct.");
        } else if (Math.abs(impliedRate - 10) < 0.1) {
            console.log("❌ Report uses CURRENT Settings (10%). BUG FOUND!");
        } else {
            console.log(`❓ Report uses unknown rate: ${impliedRate}%`);
        }
    } else {
        console.log("Member not found in report.");
    }
}

main().catch(console.error).then(() => process.exit(0));
