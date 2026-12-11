
import { db, pool } from "./db";
import { rateTemplates, users } from "@shared/schema";
import { eq } from "drizzle-orm";

async function main() {
    console.log("Starting manual seed of Rate Templates...");

    // Need to ensure DB connection is verified or wait a bit? 
    // db object init via pool usually connects immediately or lazy.

    try {
        // 1. Get Admin User
        const admin = await db.query.users.findFirst({
            where: eq(users.level, "admin"),
        });

        if (!admin) {
            console.error("Admin user not found! Are you connected to the right DB?");
            process.exit(1);
        }

        console.log(`Found Admin: ${admin.username} (${admin.id})`);

        // 2. Clear existing templates
        await db.delete(rateTemplates).where(eq(rateTemplates.userId, admin.id));
        console.log("Cleared existing templates.");

        // 3. Define Templates
        const rates = [70, 80, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100];
        const templates = [];

        for (const rate of rates) {
            // Simple Logic: 
            // 2-digit = rate
            // 3-digit: 
            // 90 -> 800 (ratio ~8.88)
            // 70 -> 700
            // 100 -> 900
            // Let's use: (rate * 10) - 100 ?
            // 90 * 10 - 100 = 800.
            // 100 * 10 - 100 = 900.
            // 70 * 10 - 100 = 600.
            // 80 * 10 - 100 = 700.
            // This linear formula fits beautifully!

            const payTop2 = rate.toString();
            const payBottom2 = rate.toString();
            const payTop3 = ((rate * 10) - 100).toString();

            templates.push({
                name: `บาทละ ${rate}`,
                userId: admin.id,
                payTop2,
                payBottom2,
                payTop3,
                payToad3: "120",
                payRunTop: "3.2",
                payRunBottom: "4.2",
                commTop2: "0",
                commBottom2: "0",
                commTop3: "0",
                commToad3: "0",
                commRunTop: "0",
                commRunBottom: "0",
            });
        }

        // 4. Insert
        for (const t of templates) {
            await db.insert(rateTemplates).values(t);
            console.log(`Created: ${t.name} (Pay3: ${t.payTop3})`);
        }

        console.log("Done!");
        process.exit(0);
    } catch (err) {
        console.error("Error during seed:", err);
        process.exit(1);
    }
}

main();
