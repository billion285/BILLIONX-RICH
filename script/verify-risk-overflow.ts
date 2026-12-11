
import "dotenv/config";
import { db } from "../server/db";
import { storage } from "../server/storage";

async function main() {
    console.log("Starting Risk Overflow Verification...");
    try {
        const timestamp = Date.now();

        // 1. Create Hierarchy
        // Admin (Limit 0 - Safe Mode) -> Master (Limit 100) -> Agent (Limit 50) -> Member

        // Admin
        const admin = await storage.createUser({
            username: `admin_ovf_${timestamp}`,
            password: "password",
            name: "Test Admin",
            level: "admin",
            credit: "1000000",
            sharePercent: "0",
            isActive: true
        });

        // Master (Holds remaining 50% -> total 100%)
        const master = await storage.createUser({
            username: `master_ovf_${timestamp}`,
            password: "password",
            name: "Test Master",
            level: "master",
            parentId: admin.id,
            credit: "1000000",
            sharePercent: "100",
            isActive: true,
            collectOverflow: true
        });

        // Agent (Holds 50%)
        const agent = await storage.createUser({
            username: `agent_ovf_${timestamp}`,
            password: "password",
            name: "Test Agent",
            level: "agent",
            parentId: master.id,
            credit: "100000",
            sharePercent: "50",
            isActive: true,
            collectOverflow: true
        });

        // Member
        const member = await storage.createUser({
            username: `member_ovf_${timestamp}`,
            password: "password",
            name: "Test Member",
            level: "member",
            parentId: agent.id,
            credit: "100000",
            sharePercent: "0",
            isActive: true
        });

        console.log(`Hierarchy: Admin(Limit ?) -> Master(100%, Limit 100) -> Agent(50%, Limit 50) -> Member`);

        // 2. Create Lottery
        const lottery = await storage.createLottery({
            name: `Overflow Lotto ${timestamp}`,
            type: "THAI",
            slug: `ovf-lotto-${timestamp}`,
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
            roundKey: `ovf-${timestamp}`,
            roundDate: new Date()
        });

        // 3. Set Limits
        // Agent: Limit 50
        await storage.upsertRiskSettings({
            userId: agent.id,
            lotteryId: lottery.id,
            maxTop2: "50",
        });
        // Master: Limit 100
        await storage.upsertRiskSettings({
            userId: master.id,
            lotteryId: lottery.id,
            maxTop2: "100",
        });
        // Admin: Limit 0 (Safe Mode - Reject Overflow)
        await storage.upsertRiskSettings({
            userId: admin.id,
            lotteryId: lottery.id,
            maxTop2: "0",
        });

        console.log(`Limits: Agent=50, Master=100, Admin=0`);

        // --- TEST 1: Overflow to Master (Accepted) ---
        // Bet 140.
        // Agent (50%) -> Need 70. Limit 50. Take 50. Overflow 20.
        // Master (50%) -> Need 70 + 20(ovf) = 90. Limit 100. Take 90. Overflow 0.
        // Admin (0%) -> Need 0. Overflow 0. Take 0.
        // Result: Accept 140.
        console.log("\n--- Test 1: Bet 140 (Overflow Agent -> Master) ---");
        const res1 = await storage.processBetWithLimits(
            member.id, agent.id, lottery.id, round.id,
            [{ betType: "top2", number: "00", amount: 140, payRate: 90, commissionRate: 0, originalAmount: 140 } as any]
        );
        logResult(res1, 140);
        logAllocations(res1.allocations, agent.id, master.id, admin.id);

        // --- TEST 2: Overflow to Admin (Rejected) ---
        // Bet 240 (New Number '99').
        // Agent (50%) -> Need 120. Limit 50. Take 50. Overflow 70.
        // Master (50%) -> Need 120 + 70(ovf) = 190. Limit 100. Take 100. Overflow 90.
        // Admin (0%) -> Need 0 + 90(ovf) = 90. Limit 0. Take 0. Overflow 90.
        // Result: Reject 90. Accept 150.
        console.log("\n--- Test 2: Bet 240 (Overflow Master -> Admin -> Reject) ---");
        const res2 = await storage.processBetWithLimits(
            member.id, agent.id, lottery.id, round.id,
            [{ betType: "top2", number: "99", amount: 240, payRate: 90, commissionRate: 0, originalAmount: 240 } as any]
        );
        logResult(res2, 240);
        logAllocations(res2.allocations, agent.id, master.id, admin.id);

        // --- TEST 3: Toggle "Collect Overflow" OFF for Master ---
        console.log("\n[Update] Master set to NOT Collect Overflow");
        await storage.updateUser(master.id, { collectOverflow: false });

        console.log("\n--- Test 3: Bet 120 (Master Refuses Overflow) ---");
        const res3 = await storage.processBetWithLimits(
            member.id, agent.id, lottery.id, round.id,
            [{ betType: "top2", number: "66", amount: 120, payRate: 90, commissionRate: 0, originalAmount: 120 } as any]
        );
        logResult(res3, 120);
        logAllocations(res3.allocations, agent.id, master.id, admin.id);

        // --- TEST 4: Check Frontend Limits (computeChainCapacity) ---
        console.log("\n--- Test 4: Check Frontend Limits (computeChainCapacity) ---");
        try {
            const cap = await storage.computeChainCapacity(member.id, lottery.id, round.id);
            const top2Cap = cap.betTypeCapacity['top2']?.remaining;
            console.log(`Front-end Limit for Top2: ${top2Cap}`);

            if (Math.abs(top2Cap - 150) <= 1) { // Allow slight rounding diff
                console.log("SUCCESS: Limit correctly calculated as ~150");
            } else {
                console.log(`FAILURE: Limit calculation mismatch. Expected ~150 but got ${top2Cap}`);
            }
        } catch (e) {
            console.error("Error computing capacity:", e);
        }

    } catch (error) {
        console.error(error);
    } finally {
        process.exit(0);
    }
}

function logResult(res: any, requested: number) {
    const accepted = res.accepted.reduce((s: number, i: any) => s + i.amount, 0);
    const blocked = res.blocked.reduce((s: number, i: any) => s + i.amount, 0);
    console.log(`Result: Req=${requested}, Accept=${accepted}, Block=${blocked}`);
    if (blocked > 0) console.log(`Reason: ${res.blocked[0]?.reason}`);
}

function logAllocations(allocs: any[], agentId: string, masterId: string, adminId: string) {
    const agentAlloc = allocs.find(a => a.userId === agentId)?.amount || 0;
    const masterAlloc = allocs.find(a => a.userId === masterId)?.amount || 0;
    const adminAlloc = allocs.find(a => a.userId === adminId)?.amount || 0;
    console.log(`Allocations -> Agent: ${agentAlloc}, Master: ${masterAlloc}, Admin: ${adminAlloc}`);
}

main();
