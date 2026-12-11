import "dotenv/config";
import { db } from "../server/db";
import { DatabaseStorage } from "../server/storage";
import { users } from "@shared/schema";
import { eq } from "drizzle-orm";

async function main() {
    const storage = new DatabaseStorage();
    
    // Find the Admin user
    const admin = await storage.getAdminUser();
    if (!admin) {
        console.log("Admin not found");
        return;
    }
    console.log(`Admin found: ${admin.username} (${admin.id})`);

    // Fetch the summary report for Admin for today or a recent date
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 30);
    const end = new Date();
    
    const report = await storage.getDownlineSummaryReportBatch(admin.id, { start, end }, 'settled');
    
    console.log("--- Admin Report Totals ---");
    console.log(JSON.stringify(report.totals, null, 2));

    // Also let's check a partner's report if any
    const partners = await db.select().from(users).where(eq(users.parentId, admin.id)).limit(1);
    if (partners.length > 0) {
        const partner = partners[0];
        console.log(`\nPartner found: ${partner.username} (${partner.id})`);
        const partnerReport = await storage.getDownlineSummaryReportBatch(partner.id, { start, end }, 'settled');
        console.log("--- Partner Report Totals ---");
        console.log(JSON.stringify(partnerReport.totals, null, 2));
    }
}

main().catch(console.error).then(() => process.exit(0));
