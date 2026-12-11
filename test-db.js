const { Client } = require('pg');
const client = new Client({ connectionString: 'postgres://postgres:1234@127.0.0.1:5432/quick_168_db' });
client.connect().then(async () => {
  const adminId = (await client.query("SELECT id FROM users WHERE level = 'admin' LIMIT 1")).rows[0].id;
  console.log('adminId:', adminId);
  
  const hOrig = await client.query(
    WITH RECURSIVE h_orig AS (
      SELECT id, id as root_child_id FROM users WHERE id = 
      UNION ALL
      SELECT id, id as root_child_id FROM users 
      WHERE parent_id =  
         OR (1=1 AND (parent_id IS NULL OR parent_id = '') AND id != )
      UNION ALL
      SELECT u.id, h.root_child_id
      FROM users u INNER JOIN h_orig h ON u.parent_id = h.id
      WHERE h.id != 
    )
    SELECT * FROM h_orig
  , [adminId]);
  console.log('h_orig size:', hOrig.rows.length);

  const bets = await client.query(
    SELECT b.id, b.user_id, b.total_amount FROM bets b
  );
  console.log('total bets:', bets.rows.length);

  const res = await client.query(
    WITH RECURSIVE h_orig AS (
      SELECT id, id as root_child_id FROM users WHERE id = 
      UNION ALL
      SELECT id, id as root_child_id FROM users 
      WHERE parent_id =  
         OR (1=1 AND (parent_id IS NULL OR parent_id = '') AND id != )
      UNION ALL
      SELECT u.id, h.root_child_id
      FROM users u INNER JOIN h_orig h ON u.parent_id = h.id
      WHERE h.id != 
    )
    SELECT h.root_child_id, b.round_id, SUM(b.total_amount) as amount 
    FROM bets b INNER JOIN h_orig h ON b.user_id = h.id
    GROUP BY h.root_child_id, b.round_id
  , [adminId]);
  console.log('originalBetsResult:', res.rows);

  client.end();
}).catch(console.error);
