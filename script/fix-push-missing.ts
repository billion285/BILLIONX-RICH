import { db } from "../server/db";
import { sql } from "drizzle-orm";

async function run() {
  console.log("Finding missing allocations caused by pushToUpline bug...");
  
  // Find bet items where SUM(bia.amount) < bi.amount
  const mismatchQuery = await db.execute(sql`
    WITH allocation_sums AS (
      SELECT 
        bet_item_id, 
        SUM(amount) as sum_amount
      FROM bet_item_allocations
      GROUP BY bet_item_id
    )
    SELECT 
      bi.id as bet_item_id,
      bi.amount as item_amount,
      als.sum_amount,
      bi.status as item_status
    FROM bet_items bi
    INNER JOIN allocation_sums als ON als.bet_item_id = bi.id
    WHERE bi.amount - als.sum_amount > 0.01
  `);

  const mismatchRows = (mismatchQuery as any).rows || [];
  console.log(`Found ${mismatchRows.length} bet items with missing allocation volume.`);

  let updatedCount = 0;

  for (const row of mismatchRows) {
    const missingAmount = parseFloat(row.item_amount) - parseFloat(row.sum_amount);
    
    // Find the Admin allocation for this bet_item
    const adminAlloc = await db.execute(sql`
      SELECT id, amount, pay_rate, commission_rate 
      FROM bet_item_allocations 
      WHERE bet_item_id = ${row.bet_item_id}
      AND accepted_by_level = 'admin'
      LIMIT 1
    `);
    
    const adminRows = (adminAlloc as any).rows || [];
    if (adminRows.length > 0) {
      const adminRow = adminRows[0];
      const oldAmount = parseFloat(adminRow.amount);
      const newAmount = oldAmount + missingAmount;
      const payRate = parseFloat(adminRow.pay_rate);
      const commRate = parseFloat(adminRow.commission_rate);
      
      const newComm = newAmount * (commRate / 100);
      const newWin = row.item_status === 'won' ? (newAmount * payRate) : 0;
      
      await db.execute(sql`
        UPDATE bet_item_allocations 
        SET 
          amount = ${newAmount},
          commission = ${newComm},
          win_amount = ${newWin}
        WHERE id = ${adminRow.id}
      `);
      updatedCount++;
    } else {
      console.log(`Warning: No admin allocation found for bet_item_id ${row.bet_item_id}`);
    }
  }

  console.log(`Successfully patched ${updatedCount} allocations.`);
  
  if (updatedCount > 0) {
    console.log("Clearing historical report caches to ensure UI reflects the new values...");
    await db.execute(sql`DELETE FROM agent_round_reports`);
    console.log("Cache cleared.");
  }

  process.exit(0);
}

run().catch(console.error);