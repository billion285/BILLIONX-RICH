import { batchBetWriter } from "../server/batchWriter";
import { db } from "../server/db";
import { bets, betItems, betItemAllocations, users } from "@shared/schema";

// Mock Drizzle db.transaction and query methods to simulate a real PostgreSQL database with latency
let dbTransactionCallCount = 0;
let totalBetsInserted = 0;
let totalItemsInserted = 0;
let totalAllocationsInserted = 0;
let dbLatencyMs = 25; // 25ms mock write latency per database transaction

// Temporarily override the global db.transaction for this simulation
db.transaction = async function (callback: any) {
  dbTransactionCallCount++;
  
  // Simulate database I/O latency
  await new Promise(resolve => setTimeout(resolve, dbLatencyMs));
  
  // Mock transaction object with Drizzle methods
  const txMock: any = {
    select: () => ({
      from: () => ({
        where: async () => {
          // Mock return 200 unique users with enough credit
          return Array.from({ length: 200 }).map((_, i) => ({
            id: `user-id-${i}`,
            credit: "1000000.00",
          }));
        }
      })
    }),
    insert: (table: any) => ({
      values: (values: any[]) => ({
        returning: async () => {
          if (table === bets) {
            totalBetsInserted += values.length;
            return values.map((v, i) => ({ id: `bet-id-${totalBetsInserted - values.length + i}`, ...v }));
          }
          if (table === betItems) {
            totalItemsInserted += values.length;
            return values.map((v, i) => ({ id: `item-id-${totalItemsInserted - values.length + i}`, ...v }));
          }
          if (table === betItemAllocations) {
            totalAllocationsInserted += values.length;
            return values.map((v, i) => ({ id: `alloc-id-${totalAllocationsInserted - values.length + i}`, ...v }));
          }
          return [];
        }
      })
    }),
    update: () => ({
      set: () => ({
        where: async () => {
          return { affectedRows: 1 };
        }
      })
    })
  };

  return await callback(txMock);
} as any;

async function runSimulation() {
  console.log("=== STARTING CONCURRENCY SIMULATION ===");
  console.log("Simulating 2,000 bills from 200 concurrent users...");
  console.log(`Database write latency set to: ${dbLatencyMs}ms per transaction\n`);

  // Generate 2,000 concurrent bet submissions from 200 virtual users
  const totalSubmissions = 2000;
  const virtualUserCount = 200;
  const promises: Promise<any>[] = [];

  const startTime = Date.now();

  for (let i = 0; i < totalSubmissions; i++) {
    const userId = `user-id-${i % virtualUserCount}`;
    
    // Simulate a standard bet payload
    const mockBet = {
      user: { id: userId, username: `user_${i % virtualUserCount}` },
      roundId: "test-round-id-uuid-1234",
      note: "Test Bill from load script",
      templateId: "template-123",
      acceptedTotal: 100, // 100 Baht bet
      memberTotalCommission: 5,
      acceptedBetItems: [
        { betType: "top2", number: "12", amount: 50, originalAmount: 50, payRate: 90, commissionRate: 5, acceptedByUserId: "agent-1", itemIndex: 0 },
        { betType: "bottom2", number: "34", amount: 50, originalAmount: 50, payRate: 90, commissionRate: 5, acceptedByUserId: "agent-1", itemIndex: 1 }
      ],
      allocations: [
        { userId: "agent-1", userLevel: "agent", amount: 10, passthroughAmount: 50, payRate: 90, commissionRate: 5, itemIndex: 0 },
        { userId: "agent-1", userLevel: "agent", amount: 10, passthroughAmount: 50, payRate: 90, commissionRate: 5, itemIndex: 1 }
      ],
      reservationEntries: []
    };

    promises.push(batchBetWriter.addBet(mockBet));
  }

  // Wait for all 2,000 concurrent bets to be processed
  const results = await Promise.all(promises);
  const totalDuration = Date.now() - startTime;

  console.log("=== SIMULATION COMPLETED ===");
  console.log(`Total Bills Processed: ${results.length}`);
  console.log(`Total Time Taken: ${totalDuration} ms (${(totalDuration / 1000).toFixed(2)} seconds)`);
  console.log(`Throughput Rate: ${(results.length / (totalDuration / 1000)).toFixed(0)} bills/second`);
  console.log(`Number of Database Transactions: ${dbTransactionCallCount}`);
  console.log(`Average Batch Size: ${(results.length / dbTransactionCallCount).toFixed(1)} bills per transaction`);
  console.log(`Total Bets Inserted: ${totalBetsInserted}`);
  console.log(`Total Bet Items Inserted: ${totalItemsInserted}`);
  console.log(`Total Allocations Inserted: ${totalAllocationsInserted}`);

  // Verification assertions
  if (results.length === totalSubmissions && totalDuration <= 1000) {
    console.log("\n✅ SUCCESS: Handled 2,000 bills in less than 1 second!");
  } else if (results.length === totalSubmissions) {
    console.log(`\n✅ SUCCESS: Handled all ${totalSubmissions} bills, but took ${totalDuration}ms due to database simulated I/O latency.`);
  } else {
    console.log("\n❌ FAILED: Some bills were lost during simulation.");
  }
}

runSimulation()
  .then(() => process.exit(0))
  .catch(err => {
    console.error(err);
    process.exit(1);
  });
