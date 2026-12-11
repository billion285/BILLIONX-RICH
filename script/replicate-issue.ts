
import "dotenv/config";
import { db } from "../server/db";
import { storage } from "../server/storage";

async function main() {
    console.log("Starting Clean Shared Setup Replication (Turn OFF Collect Overflow)...");
    try {
        const timestamp = Date.now();

        // 1. Create Hierarchy
        // Scenario: Partner Share 100, Senior Share 50.
        // Partner has collectOverflow: FALSE.

        // Admin
        const admin = await storage.createUser({
            username: `admin_issue_${timestamp}`,
            password: "password",
            name: "Test Admin",
            level: "admin",
            credit: "1000000",
            sharePercent: "100",
            isActive: true
        });

        // Partner (Share 100%)
        const partner = await storage.createUser({
            username: `partner_issue_${timestamp}`,
            password: "password",
            name: "Test Partner",
            level: "master",
            parentId: admin.id,
            credit: "1000000",
            sharePercent: "100",
            isActive: true,
            collectOverflow: false // <--- KEY TEST: Does this cause rejection?
        });

        // Senior (Share 50%)
        const senior = await storage.createUser({
            username: `senior_issue_${timestamp}`,
            password: "password",
            name: "Test Senior",
            level: "agent",
            parentId: partner.id,
            credit: "100000",
            sharePercent: "50",
            isActive: true,
            collectOverflow: true
        });

        // Member
        const member = await storage.createUser({
            username: `member_issue_${timestamp}`,
            password: "password",
            name: "Test Member",
            level: "member",
            parentId: senior.id,
            credit: "100000",
            sharePercent: "0",
            isActive: true
        });

        // Limtis same as before...
        const lottery = await storage.createLottery({
            name: `Issue Lotto ${timestamp}`,
            type: "THAI",
            slug: `issue-lotto-${timestamp}`,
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
            roundKey: `issue-${timestamp}`,
            roundDate: new Date()
        });

        await storage.upsertRiskSettings({
            userId: senior.id,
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

        console.log(`Hierarchy: Admin(Limit 0) -> Partner(Share 100, Limit 1000, CollectOverflow=FALSE) -> Senior(Share 50, Limit 500)`);

        console.log("\n--- Test: Bet 1500 ---");
        const res1 = await storage.processBetWithLimits(
            member.id, senior.id, lottery.id, round.id,
            [{ betType: "top2", number: "00", amount: 1500, payRate: 90, commissionRate: 0, originalAmount: 1500 } as any]
        );
        logResult(res1, 1500);
        logAllocations(res1.allocations, senior.id, partner.id, admin.id);

        if (res1.blocked.length > 0) {
            console.log("RESULT: Blocked! Hypothesis confirmed: 'Collect Overflow' MUST be ON.");
        } else {
            console.log("RESULT: Accepted! Even with Collect Overflow OFF? (Unexpected)");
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

function logAllocations(allocs: any[], seniorId: string, partnerId: string, adminId: string) {
    const seniorAlloc = allocs.find(a => a.userId === seniorId)?.amount || 0;
    const partnerAlloc = allocs.find(a => a.userId === partnerId)?.amount || 0;
    const adminAlloc = allocs.find(a => a.userId === adminId)?.amount || 0;
    console.log(`Allocations -> Senior: ${seniorAlloc}, Partner: ${partnerAlloc}, Admin: ${adminAlloc}`);
}

main();
