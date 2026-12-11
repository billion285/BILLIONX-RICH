import { Pool } from 'pg';
import * as crypto from 'crypto';

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
});

function hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString("hex");
    const hash = crypto.pbkdf2Sync(password, salt, 10000, 64, "sha512").toString("hex");
    return `${hash}:${salt}`;
}

async function resetAdmin() {
    const newPassword = '123456';
    const hashedPassword = hashPassword(newPassword);

    try {
        const res = await pool.query(`
      UPDATE users 
      SET password = $1 
      WHERE username = 'admin'
      RETURNING username;
    `, [hashedPassword]);

        if (res.rowCount && res.rowCount > 0) {
            console.log(`Password for user 'admin' has been reset to: ${newPassword}`);
        } else {
            console.log("User 'admin' not found.");
        }
    } catch (e) {
        console.error(e);
    } finally {
        await pool.end();
    }
}

resetAdmin();
