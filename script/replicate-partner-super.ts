
import "dotenv/config";
import { db } from "../server/db";
import { storage } from "../server/storage";

async function main() {
    console.log("Starting Partner/Super Scenario Replication...");
    try {
        const timestamp = Date.now();

        // 1. Create Hierarchy
        // Admin (Limit 0, Share 100)
        // Partner (Limit 1000, Share 100, CollectOverflow=TRUE)
        // Super (Limit 500, Share 50, CollectOverflow=TRUE)
        // Member

        // Admin
        const admin = await storage.createUser({
            username: `admin_ps_${timestamp}`,
            password: "password",
            name: "Test Admin",
            level: "admin",
            credit: "1000000",
            sharePercent: "100",
            isActive: true
        });

        // Partner (Share 100%)
        const partner = await storage.createUser({
            username: `partner_ps_${timestamp}`,
            password: "password",
            name: "Test Partner",
            level: "partner", // Using 'partner' level as per user
            parentId: admin.id,
            credit: "1000000",
            sharePercent: "100",
            isActive: true,
            collectOverflow: true
        });

        // Super (Share 50%)
        const superUser = await storage.createUser({
            username: `super_ps_${timestamp}`,
            password: "password",
            name: "Test Super",
            level: "super", // Using 'super' level
            parentId: partner.id,
            credit: "100000",
            sharePercent: "50",
            isActive: true,
            collectOverflow: true
        });

        // Member
        const member = await storage.createUser({
            username: `member_ps_${timestamp}`,
            password: "password",
            name: "Test Member",
            level: "member",
            parentId: superUser.id,
            credit: "100000",
            sharePercent: "0",
            isActive: true
        });

        // 2. Create Lottery
        const lottery = await storage.createLottery({
            name: `PS Lotto ${timestamp}`,
            type: "THAI",
            slug: `ps-lotto-${timestamp}`,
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
            roundKey: `ps-${timestamp}`,
            roundDate: new Date()
        });

        // 3. Set Limits
        await storage.upsertRiskSettings({
            userId: superUser.id,
            lotteryId: lottery.id,
            maxTop2: "500",
        });
        await storage.upsertRiskSettings({
            userId: partner.id,
            lotteryId: lottery.id,
            maxTop2: "1000",
        });
        await storage.upsertRiskSettings({
            userId: admin.id,
            lotteryId: lottery.id,
            maxTop2: "0",
        });

        console.log(`Hierarchy: Admin(Limit 0) -> Partner(Share 100, Limit 1000) -> Super(Share 50, Limit 500)`);

        // Test 1: Bet 1500 (Expected: Accept)
        console.log("\n--- Test 1: Bet 1500 ---");
        const res1 = await storage.processBetWithLimits(
            member.id, superUser.id, lottery.id, round.id,
            [{ betType: "top2", number: "00", amount: 1500, payRate: 90, commissionRate: 0, originalAmount: 1500 } as any]
        );
        logResult(res1, 1500);
        logAllocations(res1.allocations, superUser.id, partner.id, admin.id);

        // Test 2: Bet 1501 (Expected: Block/Partial)
        // With current logic, logic is Block all if overflow? Or Partial?
        // Usually Block if Admin Limit 0 Rejects.
        console.log("\n--- Test 2: Bet 1501 (Expect Rejection) ---");
        const res2 = await storage.processBetWithLimits(
            member.id, superUser.id, lottery.id, round.id,
            [{ betType: "top2", number: "11", amount: 1501, payRate: 90, commissionRate: 0, originalAmount: 1501 } as any]
        );
        logResult(res2, 1501);
        logAllocations(res2.allocations, superUser.id, partner.id, admin.id);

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

function logAllocations(allocs: any[], superId: string, partnerId: string, adminId: string) {
    const superAlloc = allocs.find(a => a.userId === superId)?.amount || 0;
    const partnerAlloc = allocs.find(a => a.userId === partnerId)?.amount || 0;
    const adminAlloc = allocs.find(a => a.userId === adminId)?.amount || 0;
    console.log(`Allocations -> Super: ${superAlloc}, Partner: ${partnerAlloc}, Admin: ${adminAlloc}`);
}

main();
