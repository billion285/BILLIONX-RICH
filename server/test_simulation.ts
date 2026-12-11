// @ts-nocheck
const maxField = "maxTop2";
const numLimitsMap = new Map();
const blockersSet = new Set(["agent-123"]); // Agent blocks

const chainUsers = [
  { id: "member-1", level: "member" },
  { id: "agent-123", level: "agent", sharePercent: "80", collectOverflow: true },
  { id: "master-456", level: "master", sharePercent: "10", collectOverflow: true },
  { id: "partner-789", level: "partner", sharePercent: "5", collectOverflow: true },
  { id: "admin-000", level: "admin", sharePercent: "5", collectOverflow: true }
];

const riskSettingsMap = new Map([
  ["agent-123", { maxTop2: "0", sharePercent: "80" }], // Equivalent to blockerSet
  ["master-456", { maxTop2: "1000", sharePercent: "90" }], // Cumulative 90% (Master=10%)
  ["partner-789", { maxTop2: "1000", sharePercent: "95" }], // Cumulative 95% (Partner=5%)
  ["admin-000", { maxTop2: "10000", sharePercent: "100" }]  // Cumulative 100% (Admin=5%)
]);

const receivedShareMap = new Map([
  ["agent-123", 80],
  ["master-456", 90],
  ["partner-789", 95],
  ["admin-000", 100]
]);

const receiveOverflowMap = new Map([
  ["agent-123:member-1", true],
  ["master-456:agent-123", true],
  ["partner-789:master-456", true],
  ["admin-000:partner-789", true]
]);

const simulateBetOverflow = (betAmount, blockersSet) => {
  let incomingOverflow = 0;
  let cumulativeShare = 0;
  let lastUserId = "member-1";
  let lastSharePct = 0;

  for (const user of chainUsers) {
    if (user.level === "member") continue;
    
    const settings = riskSettingsMap.get(user.id);
    const receivedShare = receivedShareMap.get(user.id);

    let myCumulativePercent = receivedShare;
    let mySharePercent = Math.max(0, myCumulativePercent - cumulativeShare);

    let responsibilityAmount = betAmount * (mySharePercent / 100);

    const overrideKey = `${user.id}:${lastUserId}`;
    const shouldReceiveOverflow = receiveOverflowMap.get(overrideKey) ?? true;

    if (shouldReceiveOverflow) {
      if (incomingOverflow > 0) {
        // console.log(`[${user.level}] Receives incoming overflow: ${incomingOverflow}`);
      }
      responsibilityAmount += incomingOverflow;
      incomingOverflow = 0;
    }

    let ceiling;
    if (blockersSet?.has(user.id)) {
      ceiling = 0;
    } else {
      ceiling = user.level === "admin" ? 10000 : parseFloat(settings.maxTop2);
    }

    let currentUsed = 0;
    const remainingCapacity = ceiling === Infinity ? Infinity : Math.max(0, ceiling - currentUsed);

    let takenAmount = 0;
    let passUpOverflow = 0;

    if (responsibilityAmount <= remainingCapacity) {
      takenAmount = responsibilityAmount;
      passUpOverflow = 0;
    } else {
      takenAmount = remainingCapacity;
      passUpOverflow = responsibilityAmount - remainingCapacity;
    }

    incomingOverflow += passUpOverflow;

    cumulativeShare = myCumulativePercent;
    lastSharePct = myCumulativePercent;
    lastUserId = user.id;
  }

  const finalOverflow = incomingOverflow;
  const unassignedPercent = Math.max(0, 100 - lastSharePct);
  const unassignedAmount = betAmount * (unassignedPercent / 100);

  return finalOverflow + unassignedAmount;
};

const findMaxBet = (blockersSet) => {
  if (simulateBetOverflow(10_000_000, blockersSet) <= 0.01) {
    return -1;
  }
  let lo = 0;
  let hi = 10_000_000;
  for (let i = 0; i < 50; i++) {
    const mid = Math.floor((lo + hi) / 2);
    if (mid === lo) break;
    const overflow = simulateBetOverflow(mid, blockersSet);
    if (overflow <= 0.01) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return lo;
};

console.log("=== No Blocks ===");
console.log("Resulting Max Bet:", findMaxBet(new Set([])));

console.log("\n=== Partner Blocks (Ceiling=0) ===");
console.log("Resulting Max Bet:", findMaxBet(new Set(["partner-789"])));

console.log("\n=== Admin Blocks (Ceiling=0) ===");
console.log("Resulting Max Bet:", findMaxBet(new Set(["admin-000"])));
