import { db } from "./db";
import { blockedNumbers, numberLimits, riskSettings } from "@shared/schema";
import { eq, and } from "drizzle-orm";

async function runDiagnostics() {
  const number = "11";
  console.log("--- query limits for 11 ---");
  const limits = await db.select().from(numberLimits).where(eq(numberLimits.number, number));
  console.log("Limits:", limits);

  console.log("--- query blocks for 11 ---");
  const blocks = await db.select().from(blockedNumbers).where(eq(blockedNumbers.number, number));
  console.log("Blocks:", blocks);

  process.exit(0);
}

runDiagnostics();
