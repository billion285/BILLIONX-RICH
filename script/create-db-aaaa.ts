
import pg from 'pg';
const { Client } = pg;

async function main() {
    const connectionString = "postgresql://postgres@localhost:5432/postgres"; // Connect to default DB first
    const client = new Client({ connectionString });

    try {
        await client.connect();
        console.log("Connected to postgres database.");

        // Check if AAAA exists
        const checkRes = await client.query("SELECT 1 FROM pg_database WHERE datname = 'AAAA'");
        if (checkRes.rowCount === 0) {
            console.log("Creating database AAAA...");
            await client.query('CREATE DATABASE "AAAA"');
            console.log("Database AAAA created.");
        } else {
            console.log("Database AAAA already exists.");
            // Optional: Drop and recreate if a clean slate is strictly required, 
            // but cleaner is just to use the existing empty one or drop public schema later.
            // For now, let's assume existence is fine, db:push will handle schema.
        }
    } catch (e) {
        console.error("Error creating database:", e);
        process.exit(1);
    } finally {
        await client.end();
    }
}

main();
