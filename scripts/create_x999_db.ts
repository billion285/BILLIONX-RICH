
import pg from "pg";
const { Client } = pg;

async function createDb() {
    const client = new Client({
        connectionString: "postgresql://postgres@localhost:5432/postgres",
    });

    try {
        await client.connect();
        // Check if database exists
        const res = await client.query("SELECT 1 FROM pg_database WHERE datname = 'X999'");
        if (res.rowCount === 0) {
            console.log("Creating database X999...");
            await client.query('CREATE DATABASE "X999"');
            console.log("Database X999 created successfully.");
        } else {
            console.log("Database X999 already exists.");
        }
    } catch (err) {
        console.error("Error creating database:", err);
    } finally {
        await client.end();
    }
}

createDb();
