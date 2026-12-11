
require('dotenv').config();
const { Pool } = require('pg');

async function updateAdmin() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });

  const newUsername = 'admin_BILLIONXRICH';
  const newHash = '84c7be63eb8d76f0833e3bf4c627e367fe0b01bd6d15f1dae5535adab1fbe14bddf29dff25ae7f5db8ff0e05bef3c04f39fb368f341542b06e8727caf376b66a';
  const newSalt = 'b5b74701234439ce68c42084971463cd';

  try {
    const res = await pool.query(
      "UPDATE users SET username = $1, password = $2 WHERE level = 'admin' RETURNING id, username",
      [newUsername, `${newHash}:${newSalt}`]
    );

    if (res.rowCount > 0) {
      console.log('Successfully updated admin credentials:');
      console.log(JSON.stringify(res.rows[0]));
    } else {
      console.log('No admin user found to update.');
    }
  } catch (err) {
    console.error('Error updating admin credentials:', err);
  } finally {
    await pool.end();
  }
}

updateAdmin();
