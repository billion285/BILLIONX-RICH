import { db } from "./db.js";
import { lotteries, siteSettings, lotteryRounds } from "../shared/schema.js";
import { eq, and, gte, lt } from "drizzle-orm";
import { getThailandNow } from "./time.js";

async function diag() {
    const settings = await db.select().from(siteSettings).limit(1);
    const config = settings[0];
    console.log("=== Sync Config ===");
    console.log("Enabled:", config?.lottoSyncEnabled);
    console.log("API Key present:", !!config?.lottoApiKey);
    
    const now = getThailandNow();
    console.log("\n=== Time ===");
    console.log("Thailand Now:", now.toLocaleString('th-TH'));

    const allLotteries = await db.select().from(lotteries).where(eq(lotteries.isActive, true));
    const target = allLotteries.find(l => l.name.includes("อังกฤษ VIP"));
    
    if (target) {
        console.log(`\n=== Target: ${target.name} ===`);
        console.log(`ID: ${target.id}`);
        console.log(`Slug: ${target.externalSlug}`);
        console.log(`ResultTime: ${target.resultTime}`);
        
        const today = getThailandNow();
        const start = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
        const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
        
        const round = await db.select().from(lotteryRounds).where(and(
            eq(lotteryRounds.lotteryId, target.id),
            gte(lotteryRounds.roundDate, start),
            lt(lotteryRounds.roundDate, end)
        )).limit(1);
        
        if (round[0]) {
            console.log("\n=== Round Status ===");
            console.log(`Key: ${round[0].roundKey}`);
            console.log(`Last Attempt: ${round[0].autoSyncLastAttemptAt}`);
            console.log(`Last Error: ${round[0].autoSyncLastError}`);
            console.log(`Result: ${round[0].top3Result}/${round[0].top2Result}/${round[0].bottom2Result}`);
        } else {
            console.log("\n[!] No round found for today.");
        }
    } else {
        console.log("\n[!] 'อังกฤษ VIP' not found.");
    }
}

diag().catch(console.error).finally(() => process.exit(0));
