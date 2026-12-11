import { storage } from "./server/storage";
import { db } from "./server/db";
import { users } from "./shared/schema";
import { eq } from "drizzle-orm";

async function verifyReports() {
    try {
        console.log("--- STARTING REPORT VERIFICATION ---");
        
        const adminUsers = await db.select().from(users).where(eq(users.level, "admin")).limit(1);
        if (adminUsers.length === 0) {
            console.log("No admin user found.");
            return;
        }
        const adminId = adminUsers[0].id;

        const start = new Date();
        start.setHours(0, 0, 0, 0);
        const end = new Date();
        end.setHours(23, 59, 59, 999);

        console.log("\n[TEST 1] getDownlineSummaryReportBatchForRounds - PENDING (Live Calculation)");
        const pendingReport = await storage.getDownlineSummaryReport(adminId, { start, end }, "pending");
        
        let sumLotteryNet = 0;
        for (const lot of pendingReport.byLottery) {
            sumLotteryNet += lot.netTotal;
        }
        console.log(`Totals NetTotal=${pendingReport.totals.netTotal.toFixed(2)}`);
        console.log(`Sum of byLottery NetTotal: ${sumLotteryNet.toFixed(2)}`);
        console.log(`Math OK? ${Math.abs(pendingReport.totals.netTotal - sumLotteryNet) < 0.01 ? 'YES' : 'NO'}`);

        console.log("\n[TEST 2] getDownlineSummaryReportBatchForRounds - SETTLED (Archive Table)");
        const settledReport = await storage.getDownlineSummaryReport(adminId, { start, end }, "settled");
        
        let sumSettledLotteryNet = 0;
        for (const lot of settledReport.byLottery) {
            sumSettledLotteryNet += lot.netTotal;
        }
        console.log(`Totals NetTotal=${settledReport.totals.netTotal.toFixed(2)}`);
        console.log(`Sum of byLottery NetTotal: ${sumSettledLotteryNet.toFixed(2)}`);
        console.log(`Math OK? ${Math.abs(settledReport.totals.netTotal - sumSettledLotteryNet) < 0.01 ? 'YES' : 'NO'}`);

        console.log("\n[TEST 3] getReportBreakdownByNumber - PENDING");
        const testLotteryId = pendingReport.byLottery.length > 0 ? pendingReport.byLottery[0].lotteryId : (settledReport.byLottery.length > 0 ? settledReport.byLottery[0].lotteryId : null);
        
        if (testLotteryId) {
            const breakdown = await storage.getReportBreakdownByNumber(adminId, testLotteryId, start, end, 5, "pending");
            console.log(`Found ${breakdown.length} numbers.`);
            if (breakdown.length > 0) {
                console.log("Sample Number:", breakdown[0].number);
                console.log("Total Amount:", breakdown[0].totalAmount);
                console.log("Details included:", breakdown[0].details ? "YES" : "NO");
            }
        }

        console.log("\n--- VERIFICATION COMPLETE ---");
        process.exit(0);
    } catch (e) {
        console.error("Error during verification:", e);
        process.exit(1);
    }
}

verifyReports();
