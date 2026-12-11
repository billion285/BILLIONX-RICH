import { Client } from 'pg';

async function check() {
    const client = new Client({ connectionString: 'postgresql://postgres@localhost:5432/key_huay888' });
    await client.connect();

    const r = await client.query('SELECT COUNT(*) as count FROM lotteries');
    console.log('Lotteries count:', r.rows[0].count);

    const sample = await client.query('SELECT id, name FROM lotteries LIMIT 5');
    console.log('Sample:', sample.rows);

    await client.end();
}

check();
