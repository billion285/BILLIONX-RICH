import fs from 'fs';

const filePath = 'server/routes.ts';
let code = fs.readFileSync(filePath, 'utf8');
const lines = code.split('\n');

// Add import if not present
if (!code.includes('import { betQueue, betQueueEvents }')) {
    const importIndex = lines.findIndex(l => l.includes('import { betSemaphore }'));
    if (importIndex !== -1) {
        lines[importIndex] = 'import { betSemaphore } from "./semaphore";\nimport { betQueue, betQueueEvents } from "./queue/betQueue";';
    }
}

// Remove acquire and finally
const acquireLine = lines.findIndex(l => l.includes('await betSemaphore.acquire();'));
if (acquireLine !== -1) {
    lines.splice(acquireLine, 1);
}

const releaseLine = lines.findIndex(l => l.includes('betSemaphore.release(); // ปล่อย slot ให้บิลถัดไป'));
if (releaseLine !== -1) {
    lines.splice(releaseLine - 1, 3); // Remove } finally { \n betSemaphore.release(); \n }
}

// Find the block from `const lockKey = LockKeys.betSubmission(agentId, roundId);`
const startIdx = lines.findIndex(l => l.includes('const lockKey = LockKeys.betSubmission(agentId, roundId);'));

let endIdx = -1;
for (let i = startIdx; i < lines.length; i++) {
    if (lines[i].includes('}, 30000);')) {
        endIdx = i + 1; // Include the closing brace line
        break;
    }
}

if (startIdx !== -1 && endIdx !== -1) {
    const replacement = `
        // ========== BULLMQ PERFORMANCE OPTIMIZED BET PROCESSING ==========
        let lockResult: any;

        if (betQueue && betQueueEvents) {
            // [BULLMQ] Push heavy validation and limits checking to background queue worker
            const job = await betQueue.add('processBet', {
                userId: user.id,
                agentId,
                lotteryId: lottery.id,
                roundId,
                itemsWithRates,
                templateId,
                userCredit: user.credit || "0"
            });
            
            // Wait for queue worker to finish checking (maintains backward compatible UX)
            lockResult = await job.waitUntilFinished(betQueueEvents);
        } else {
            // [FALLBACK] If Redis is not available, run locally
            const preloadedCtx = await storage.preloadBetContext(user.id, agentId, lottery.id, roundId, itemsWithRates, templateId);
            const lockKey = LockKeys.betSubmission(agentId, roundId);
            lockResult = await mutex.withLock(lockKey, async () => {
                const result = await storage.processItemsFromPreloaded(preloadedCtx, lottery.id, roundId, agentId, user.id, itemsWithRates);
                if (result.blocked.length > 0) return { status: "blocked", result };
                
                const acceptedTotal = result.accepted.reduce((sum: number, item: any) => sum + item.amount, 0);
                const memberTotalCommission = result.accepted.reduce((sum: number, item: any) => sum + (item.amount * (item.commissionRate || 0) / 100), 0);
                const acceptedNetTotal = acceptedTotal - memberTotalCommission;
                const blockedTotal = result.blocked.reduce((sum: number, b: any) => sum + b.amount, 0);
                const userCredit = parseFloat(user.credit || "0");
                
                const { checkAndDeductRedisCredit, rollbackRedisCredit, checkAndIncrementRedisLimit } = await import("./redis");
                const creditResult = await checkAndDeductRedisCredit(user.id, acceptedNetTotal, userCredit);
                if (!creditResult.success) return { status: "insufficient_credit" };
                if (result.accepted.length === 0) {
                    await rollbackRedisCredit(user.id, acceptedNetTotal);
                    return { status: "rejected_all" };
                }
                
                if (result.allocations && result.allocations.length > 0) {
                    for (const a of result.allocations) {
                        if (a.amount <= 0.001) continue;
                        const rKey = \`limit:\${roundId}:\${a.userId}:\${a.betType}:\${a.number}\`;
                        await checkAndIncrementRedisLimit(rKey, a.amount, Infinity);
                    }
                }
                
                return { status: "success", result, acceptedTotal, blockedTotal };
            }, 30000);
        }
`;
    lines.splice(startIdx, endIdx - startIdx, replacement);
    fs.writeFileSync(filePath, lines.join('\n'));
    console.log("Patch applied successfully by line numbers!");
} else {
    console.log("Could not find start or end block.");
}
