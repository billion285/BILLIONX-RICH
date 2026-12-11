
import "dotenv/config";
import { storage } from "../server/storage";

async function main() {
    console.log("Starting Reproduction of Chain Capacity vs Process Logic...");
    try {
        const timestamp = Date.now();

        // 1. Create Hierarchy
        // Admin (Limit 0) -> Master (Limit 100, Collect=FALSE) -> Agent (Limit 50) -> Member
        const admin = await storage.createUser({
            username: `admin_rep_${timestamp}`, password: "password", name: "Test Admin",
            level: "admin", credit: "1000000", sharePercent: "0", isActive: true
        });

        const master = await storage.createUser({
            username: `master_rep_${timestamp}`, password: "password", name: "Test Master",
            level: "master", parentId: admin.id, credit: "1000000", sharePercent: "100",
            isActive: true, collectOverflow: false // KEY: Does NOT collect overflow
        });

        const agent = await storage.createUser({
            username: `agent_rep_${timestamp}`, password: "password", name: "Test Agent",
            level: "agent", parentId: master.id, credit: "100000", sharePercent: "50",
            isActive: true, collectOverflow: true
        });

        const member = await storage.createUser({
            username: `member_rep_${timestamp}`, password: "password", name: "Test Member",
            level: "member", parentId: agent.id, credit: "100000", sharePercent: "0", isActive: true
        });

        // 2. Create Lottery & Round
        const lottery = await storage.createLottery({
            name: `Repro Lotto ${timestamp}`, type: "THAI", slug: `repro-lotto-${timestamp}`,
            openingTime: "00:00", closingTime: "23:59", days: [], isActive: true,
            closeTime: "23:59", resultTime: "16:00", scheduleType: "monthly", openDates: [1, 16]
        });

        const round = await storage.createLotteryRound({
            lotteryId: lottery.id, date: new Date(), status: "OPEN", roundKey: `repro-${timestamp}`, roundDate: new Date()
        });

        // 3. Set Limits
        await storage.upsertRiskSettings({ userId: agent.id, lotteryId: lottery.id, maxTop2: "50" });
        await storage.upsertRiskSettings({ userId: master.id, lotteryId: lottery.id, maxTop2: "100" });
        await storage.upsertRiskSettings({ userId: admin.id, lotteryId: lottery.id, maxTop2: "0" });

        // 4. Check Capacity (Front-end view)
        // Agent(50) + Master(100) + Admin(0) = 150 (if ignoring collectOverflow=false)
        console.log("Checking ComputeChainCapacity...");
        const cap = await storage.computeChainCapacity(member.id, lottery.id, round.id);
        const frontendLimit = cap.betTypeCapacity['top2']?.remaining;
        console.log(`Frontend Limit (top2): ${frontendLimit}`);

        // 5. Check Process (Backend view)
        // Bet 120. 
        // Agent: Share 60 (50%). Take 50 (Limit). Pass 10.
        // Master: Share 60 (50%). Take 60. (Limit 100). Pass 0. *Ignores Overflow 10*
        // Admin: Overflow 10. Limit 0. Reject 10.
        // Expected Accepted: 110.
        console.log("Checking ProcessBetWithLimits (Bet 120)...");
        const res = await storage.processBetWithLimits(
            member.id, agent.id, lottery.id, round.id,
            [{ betType: "top2", number: "99", amount: 120, payRate: 90, commissionRate: 0, originalAmount: 120 } as any]
        );
        const accepted = res.accepted.reduce((s, i) => s + i.amount, 0);
        console.log(`Backend Accepted: ${accepted}`);

        if (Math.abs(frontendLimit - accepted) > 1) {
            console.log("MISMATCH DETECTED! Frontend and Backend logic disagree.");
        } else {
            console.log("Match! Logic is consistent.");
        }

    } catch (e) {
        console.error(e);
    } finally {
        process.exit(0);
    }
}

main();
