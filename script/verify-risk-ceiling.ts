
import "dotenv/config";
import { db } from "../server/db";
import { users, riskSettings, lotteries, lotteryRounds } from "@shared/schema";
import { storage } from "../server/storage";
import { eq } from "drizzle-orm";

async function main() {
    console.log("Starting Risk Ceiling Verification...");

    try {
        // 1. Setup Data
        const timestamp = Date.now();
        const adminUsername = `admin_test_${timestamp}`;
        const agentUsername = `agent_verify_${timestamp}`;
        const memberUsername = `member_verify_${timestamp}`;

        console.log("Creating test hierarchy...");

        // Create Admin (if not exists)
        let admin = await storage.getAdminUser();
        if (!admin) {
            console.log("No admin found, creating one...");
            admin = await storage.createUser({
                username: adminUsername,
                password: "password",
                name: "Test Admin",
                level: "admin",
                credit: "1000000",
                sharePercent: "0",
                isActive: true
            });
        }

        // Create Agent (100% share to force holding risk)
        const agent = await storage.createUser({
            username: agentUsername,
            password: "password",
            name: "Test Agent",
            level: "agent",
            parentId: admin.id,
            credit: "100000",
            sharePercent: "100", // Agent takes 100% of the bet from Member
            isActive: true
        });

        // Create Member
        const member = await storage.createUser({
            username: memberUsername,
            password: "password",
            name: "Test Member",
            level: "member",
            parentId: agent.id,
            credit: "100000",
            sharePercent: "0",
            isActive: true
        });

        console.log(`Hierarchy created: ImAdmin -> ${agent.username} (100%) -> ${member.username}`);

        // Create a Test Lottery and Round
        const lottery = await storage.createLottery({
            name: `Test Lotto ${timestamp}`,
            type: "THAI",
            slug: `test-lotto-${timestamp}`,
            openingTime: "00:00",
            closingTime: "23:59",
            days: [],
            isActive: true,
            closeTime: "23:59",
            resultTime: "16:00",
            scheduleType: "monthly",
            openDates: [1, 16]
        });

        const round = await storage.createLotteryRound({
            lotteryId: lottery.id,
            date: new Date(),
            status: "OPEN",
            roundKey: `test-${timestamp}`,
            roundDate: new Date()
        });

        console.log(`Lottery created: ${lottery.name} (ID: ${lottery.id})`);

        // 2. Configure Limits (Risk Ceiling)
        // Agent limits: Top2 = 1000
        const LIMIT_AMOUNT = 1000;
        await storage.upsertRiskSettings({
            userId: agent.id,
            lotteryId: lottery.id,
            maxTop2: LIMIT_AMOUNT.toString(),
            maxBottom2: "10000",
            maxTop3: "10000",
            maxToad3: "10000",
            maxRunTop: "10000",
            maxRunBottom: "10000",
        });
        console.log(`Set Risk Ceiling for Agent ${agent.username}: Top2 = ${LIMIT_AMOUNT}`);

        // 3. Execute Tests

        // Test 1: Bet 500 (Under Limit)
        console.log("\n--- Test 1: Bet 500 on 00 (Top2) ---");
        const items1 = [{ betType: "top2", number: "00", amount: 500, payRate: 90, commissionRate: 0, originalAmount: 500 }];

        // Process Limits
        const res1 = await storage.processBetWithLimits(
            member.id,
            agent.id,
            lottery.id,
            round.id,
            // @ts-ignore
            items1
        );

        // Log results
        logResult(res1, 500);

        // SAVE THE BET to persist usage
        if (res1.accepted.length > 0) {
            console.log("Saving Test 1 bet to persist usage...");
            const acceptedBetItems = res1.accepted.map((item) => {
                return {
                    betType: item.betType as any,
                    number: item.number,
                    amount: item.amount.toString(),
                    originalAmount: item.originalAmount.toString(),
                    overflowAmount: "0",
                    payRate: item.payRate.toString(),
                    commissionRate: item.commissionRate.toString(),
                    commission: "0",
                    winAmount: "0",
                    status: "pending" as const,
                    acceptedByUserId: item.acceptedBy,
                };
            });

            const bet = await storage.createBet({
                userId: member.id,
                roundId: round.id,
                note: "Test 1",
                totalAmount: "500",
                totalWin: "0",
                totalCommission: "0",
                status: "pending",
                isOverflow: false,
            }, acceptedBetItems);

            // Save Allocations
            if (res1.allocations.length > 0) {
                const allAllocations = [];
                for (const betItem of bet.items) {
                    const itemAllocations = res1.allocations.filter(
                        a => a.betType === betItem.betType && a.number === betItem.number
                    );
                    for (const a of itemAllocations) {
                        allAllocations.push({
                            betItemId: betItem.id,
                            userId: a.userId,
                            userLevel: a.userLevel,
                            amount: a.amount,
                            passthroughAmount: a.passthroughAmount,
                            payRate: a.payRate,
                            commissionRate: a.commissionRate,
                        });
                    }
                }
                if (allAllocations.length > 0) {
                    await storage.createBetItemAllocationsBatch(allAllocations);
                }
            }
        }


        // Test 2: Bet 600 on 00 (Total 1100 -> Should cut 100)
        console.log("\n--- Test 2: Bet 600 on 00 (Top2) -> Cumulative 1100 (Over 1000) ---");
        const res2 = await storage.processBetWithLimits(
            member.id,
            agent.id,
            lottery.id,
            round.id,
            // @ts-ignore
            [{ betType: "top2", number: "00", amount: 600, payRate: 90, commissionRate: 0, originalAmount: 600 }]
        );
        logResult(res2, 600);

        // Test 3: Bet 100 on 99 (Different Number -> Should accept)
        console.log("\n--- Test 3: Bet 100 on 99 (Top2) -> New Number ---");
        const res3 = await storage.processBetWithLimits(
            member.id,
            agent.id,
            lottery.id,
            round.id,
            // @ts-ignore
            [{ betType: "top2", number: "99", amount: 100, payRate: 90, commissionRate: 0, originalAmount: 100 }]
        );
        logResult(res3, 100);

    } catch (error) {
        console.error("Error running verification:", error);
    } finally {
        process.exit(0);
    }
}

function logResult(res: any, requestedAmount: number) {
    const accepted = res.accepted.reduce((sum: number, item: any) => sum + item.amount, 0);
    const blocked = res.blocked.reduce((sum: number, item: any) => sum + item.amount, 0);

    console.log(`Requested: ${requestedAmount}`);
    console.log(`Accepted: ${accepted}`);
    console.log(`Blocked: ${blocked}`);

    if (res.blocked.length > 0) {
        console.log(`Block Reason: ${res.blocked[0].reason}`);
    }

    if (accepted + blocked !== requestedAmount) {
        console.error("MISMATCH: Accepted + Blocked != Requested");
    }
}

main();
