
import { db } from "../server/db";
import { users } from "@shared/schema";
import { eq, inArray } from "drizzle-orm";

async function main() {
    console.log("Checking user collectOverflow values...");

    // Find users z2222 and z1111
    const targetUsers = await db.select().from(users).where(inArray(users.username, ["z2222", "z1111", "z0000"]));

    if (targetUsers.length === 0) {
        console.log("No matching users found.");
        process.exit(0);
    }

    for (const user of targetUsers) {
        console.log(`User: ${user.username} (ID: ${user.id}, Level: ${user.level})`);
        console.log(`  collectOverflow: ${user.collectOverflow} (Type: ${typeof user.collectOverflow})`);
        console.log(`  Raw DB Value check: JSON ${JSON.stringify(user.collectOverflow)}`);
    }

    process.exit(0);
}

main().catch(console.error);
