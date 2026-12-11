
import { Client } from 'pg';
import * as dotenv from 'dotenv';
dotenv.config();

async function createDatabase() {
  // Connect to the default 'postgres' database to create the new one
  const connectionString = process.env.DATABASE_URL?.replace(/\/([^/]+)$/, '/postgres') || 'postgres://postgres:1234@localhost:5432/postgres';

  const client = new Client({
    connectionString,
  });

  try {
    await client.connect();
    console.log('Connected to postgres database.');

    const dbName = 'X89';
    
    // Check if database exists
    const res = await client.query(`SELECT 1 FROM pg_database WHERE datname = '${dbName}'`);
    
    if (res.rowCount === 0) {
      console.log(`Database ${dbName} does not exist. Creating...`);
      await client.query(`CREATE DATABASE "${dbName}"`);
      console.log(`Database ${dbName} created successfully.`);
    } else {
      console.log(`Database ${dbName} already exists.`);
    }
  } catch (err) {
    console.error('Error creating database:', err);
  } finally {
    await client.end();
  }
}

createDatabase();
