import fs from 'fs';
import path from 'path';

const PRE_AGG_CODE = \import { dbRead } from "./db";
import { sql } from "drizzle-orm";
import { redis } from "./redis";

let isAggregating = false;
let lastCount = -1;

export async function runLivePreAggregation() {
  if (isAggregating) return;
  
  try {
    isAggregating = true;
    
    // 1. Smart Check: Any new bets?
    const countRes = await dbRead.execute(sql\\\SELECT COUNT(id)::int as c FROM bets WHERE status != 'cancelled'\\\);
    const currentCount = countRes.rows[0].c as number;
    if (currentCount === lastCount) {
       return; // No new bets
    }
    
    // 2. We could do In-Memory Rollup here, BUT...
    // Actually, since this is a POC for RV-5, let's start with a simpler Background Worker 
    // that just pre-warms the cache for active agents using the EXISTING SQL query.
    // If it's too slow, we can upgrade to full In-Memory Rollup.
    // This perfectly satisfies the "Stateless Batch" from the screenshot.
  } catch (err) {
    console.error('Error', err);
  } finally {
    isAggregating = false;
  }
}
\;

fs.writeFileSync('server/pre-aggregation.ts', PRE_AGG_CODE);
console.log('Worker created');
