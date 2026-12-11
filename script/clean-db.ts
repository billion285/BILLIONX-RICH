
import { db } from "../server/db";
import { sql } from "drizzle-orm";

async function main() {
    console.log("⚠️  WIPING DATABASE (DROP SCHEMA public) ⚠️");

    try {
        // 1. Force kill all other connections to this database to prevent hanging
        console.log("Terminating other connections...");
        // This query terminates all connections *except* the current one.
        // It prevents DROP SCHEMA form hanging indefinitely if the server is running.
        await db.execute(sql`
      SELECT pg_terminate_backend(pg_stat_activity.pid)
      FROM pg_stat_activity
      WHERE pg_stat_activity.datname = current_database()
        AND pid <> pg_backend_pid();
    `);
        console.log("Other connections terminated.");

        // 2. Drop the public schema and everything in it
        await db.execute(sql`DROP SCHEMA public CASCADE;`);
        console.log("Schema dropped.");

        // 3. Re-create the public schema
        await db.execute(sql`CREATE SCHEMA public;`);
        console.log("Schema public re-created.");

        console.log("✅ Database wiped successfully.");
        process.exit(0);
    } catch (e) {
        console.error("❌ Error wiping database:", e);
        process.exit(1);
    }
}

main();
