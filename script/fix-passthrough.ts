import { db } from "../server/db";
import { sql } from "drizzle-orm";

async function run() {
  console.log("Fetching all bet items and their allocations...");
  
  // We fetch all allocations grouped by bet_item_id, ordered by ID ascending (which reflects the insertion order: bottom -> top)
  const allAllocs = await db.execute(sql`
    SELECT 
      bia.id,
      bia.bet_item_id,
      bia.amount,
      bia.passthrough_amount,
      bi.amount as "originalAmount"
    FROM bet_item_allocations bia
    INNER JOIN bet_items bi ON bi.id = bia.bet_item_id
    ORDER BY bia.bet_item_id ASC, bia.id ASC
  `);

  const rows = (allAllocs as any).rows || [];
  console.log(`Found ${rows.length} allocations to process.`);

  let currentBetItemId = null;
  let originalAmount = 0;
  let accumulatedTaken = 0;
  
  let updatedCount = 0;

  for (const row of rows) {
    if (row.bet_item_id !== currentBetItemId) {
      currentBetItemId = row.bet_item_id;
      originalAmount = parseFloat(row.originalAmount);
      accumulatedTaken = 0;
    }

    const takenAmount = parseFloat(row.amount);
    accumulatedTaken += takenAmount;
    
    const actualPassthrough = Math.max(0, originalAmount - accumulatedTaken);
    
    // Check if the current passthrough_amount is 0 (which means it was explicitly blocked). 
    // If it was explicitly blocked, we should probably keep it 0.
    const currentPassthrough = parseFloat(row.passthrough_amount);
    let newPassthrough = actualPassthrough;
    
    if (currentPassthrough === 0 && actualPassthrough !== 0) {
      // It was explicitly blocked, so it should stay 0
      newPassthrough = 0;
    }

    // Only update if it's different
    if (Math.abs(currentPassthrough - newPassthrough) > 0.001) {
      await db.execute(sql`
        UPDATE bet_item_allocations 
        SET passthrough_amount = ${newPassthrough.toString()} 
        WHERE id = ${row.id}
      `);
      updatedCount++;
    }
  }

  console.log(`✅ Successfully updated ${updatedCount} allocations.`);
  process.exit(0);
}

run().catch(console.error);
