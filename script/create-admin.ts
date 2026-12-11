
import { Pool } from 'pg';
import * as crypto from 'crypto';

// Use gravity database
const DB_CONFIG = {
    host: process.env.PGHOST || 'localhost',
    port: parseInt(process.env.PGPORT || '5432'),
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD,
    database: 'boss',
};

// Password Hashing Logic (copied from seed.ts/routes.ts)
function generateSalt(): string {
    return crypto.randomBytes(16).toString("hex");
}

function hashPassword(password: string): string {
    const salt = generateSalt();
    const hash = crypto.pbkdf2Sync(password, salt, 10000, 64, "sha512").toString("hex");
    return `${hash}:${salt}`;
}

async function createAdmin() {
    const pool = new Pool(DB_CONFIG);
    const targetUsername = 'x888';
    const targetPassword = '888'; // Initial password requested by user? Or default? 
    // User asked for "create user for starting Admin". I'll use 'admin' / 'admin123' as default or maybe 'x888' / '888' as it matches DB name theme?
    // Let's stick to 'admin' / 'admin123' as standard, or customizable.
    // Wait, user said "create user for starting Admin". I'll create a new one 'admin' (or reset it) with a known password. 
    // Code refers to 'admin' / 'admin123' in seed.ts. I will ensure this user exists and has this password.
    // Actually, I'll create 'admin' with 'admin123' to be safe, as seen in seed.ts
    // BUT the user specifically asked for this now.

    const adminCreds = {
        username: 'admin',
        password: '888', // Let's use 888 as it's easier and matches branding slightly, or stick to admin123?
        // I'll set it to '888888' or 'admin123'. 
        // Let's use 'admin' and '888888'. 
        // User request: "create user for starting Admin". 
        // I will create username: 'admin', password: '888' (easy to type) and print it out.
    };

    try {
        console.log(`Connecting to database ${DB_CONFIG.database}...`);

        // Check if admin exists
        const res = await pool.query('SELECT id FROM users WHERE username = $1', [adminCreds.username]);

        const hashedPassword = hashPassword(adminCreds.password);

        if (res.rows.length > 0) {
            console.log(`User '${adminCreds.username}' already exists. Updating password...`);
            await pool.query('UPDATE users SET password = $1, level = $2, is_active = true WHERE username = $3',
                [hashedPassword, 'admin', adminCreds.username]);
        } else {
            console.log(`Creating new user '${adminCreds.username}'...`);
            await pool.query(`
            INSERT INTO users (username, password, name, level, credit, share_percent, is_active)
            VALUES ($1, $2, $3, $4, $5, $6, true)
        `, [
                adminCreds.username,
                hashedPassword,
                'Super Admin',
                'admin',
                1000000, // 1M Credit
                100      // 100% Share
            ]);
        }

        console.log(`\nAdmin User Ready:`);
        console.log(`Username: ${adminCreds.username}`);
        console.log(`Password: ${adminCreds.password}`);

    } catch (error) {
        console.error('Error creating admin:', error);
    } finally {
        await pool.end();
    }
}

createAdmin();
