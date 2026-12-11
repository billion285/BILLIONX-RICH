
import "dotenv/config";
import { db } from "../server/db";
import { storage } from "../server/storage";
import { riskSettings } from "@shared/schema";

async function main() {
    console.log("Starting Share Split Verification...");

    try {
        const timestamp = Date.now();

        // 1. Create Hierarchy
        // Admin -> Master -> Agent -> Member

        // Admin (Unlimited, Top)
        const admin = await storage.createUser({
            username: `admin_split_${timestamp}`,
            password: "password",
            name: "Test Admin",
            level: "admin",
            credit: "1000000",
            sharePercent: "0", // Admin usually 0 in share usage context if not keeping? Wait, sharePercent is cumulative. 
            // If Master is 100%, Admin doesn't need to hold.
            isActive: true
        });

        // Master (Holds remaining 50% -> total 100%)
        const master = await storage.createUser({
            username: `master_split_${timestamp}`,
            password: "password",
            name: "Test Master",
            level: "master", // dependent on enum, let's use 'agent' level but acted as parent if 'master' enum not standard or just use hierarchy
            // Schema has 'master' in enum? Yes, userLevelEnum has "master".
            parentId: admin.id,
            credit: "1000000",
            sharePercent: "100", // Accumulates up to 100%
            isActive: true
        });

        // Agent (Holds 50%)
        const agent = await storage.createUser({
            username: `agent_split_${timestamp}`,
            password: "password",
            name: "Test Agent",
            level: "agent",
            parentId: master.id,
            credit: "100000",
            sharePercent: "50", // Holds 50%
            isActive: true
        });

        // Member (Holds 0%)
        const member = await storage.createUser({
            username: `member_split_${timestamp}`,
            password: "password",
            name: "Test Member",
            level: "member",
            parentId: agent.id,
            credit: "100000",
            sharePercent: "0",
            isActive: true
        });

        console.log(`Hierarchy: Admin -> Master(100%) -> Agent(50%) -> Member(0%)`);

        // 2. Create Lottery
        const lottery = await storage.createLottery({
            name: `Split Lotto ${timestamp}`,
            type: "THAI",
            slug: `split-lotto-${timestamp}`,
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
            roundKey: `split-${timestamp}`,
            roundDate: new Date()
        });

        // 3. Set Limits
        // Agent: Limit 50
        await storage.upsertRiskSettings({
            userId: agent.id,
            lotteryId: lottery.id,
            maxTop2: "50",
            // others unlimited
        });
        // Master: Limit 100
        await storage.upsertRiskSettings({
            userId: master.id,
            lotteryId: lottery.id,
            maxTop2: "100",
        });

        console.log(`Limits Set: Agent Top2=50, Master Top2=100`);

        // 4. Test Case 1: Bet 80
        console.log("\n--- Test 1: Bet 80 on 00 (Top2) ---");
        // Expectation: Total Cap = 150. Bet 80 <= 150. Accepted.
        // Allocation: Agent 40 (50%), Master 40 (50%).
        const res1 = await storage.processBetWithLimits(
            member.id,
            agent.id,
            lottery.id,
            round.id,
            [{ betType: "top2", number: "00", amount: 80, payRate: 90, commissionRate: 0, originalAmount: 80 } as any]
        );

        logResult(res1, 80);
        logAllocations(res1.allocations, agent.id, master.id);


        // 5. Test Case 2: Bet 120
        console.log("\n--- Test 2: Bet 120 on 99 (Top2) ---");
        // Expectation: Total Cap = 150. Bet 120 <= 150. Accepted?
        // Allocation: Agent 60 (50%), Master 60 (50%).
        // Issue: Agent Limit is 50. Does it break or overflow?
        const res2 = await storage.processBetWithLimits(
            member.id,
            agent.id,
            lottery.id,
            round.id,
            [{ betType: "top2", number: "99", amount: 120, payRate: 90, commissionRate: 0, originalAmount: 120 } as any]
        );

        logResult(res2, 120);
        logAllocations(res2.allocations, agent.id, master.id);

    } catch (e) {
        console.error(e);
    } finally {
        process.exit(0);
    }
}

function logResult(res: any, requested: number) {
    const accepted = res.accepted.reduce((s: number, i: any) => s + i.amount, 0);
    const blocked = res.blocked.reduce((s: number, i: any) => s + i.amount, 0);
    console.log(`Result: Req=${requested}, Accept=${accepted}, Block=${blocked}`);
    if (blocked > 0) console.log(`Reason: ${res.blocked[0].reason}`);
}

function logAllocations(allocs: any[], agentId: string, masterId: string) {
    const agentAlloc = allocs.find(a => a.userId === agentId)?.amount || 0;
    const masterAlloc = allocs.find(a => a.userId === masterId)?.amount || 0;
    console.log(`Allocations -> Agent: ${agentAlloc}, Master: ${masterAlloc}`);
}

main();
