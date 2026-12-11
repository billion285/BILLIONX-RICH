import fs from 'fs';

const filePath = 'server/routes.ts';
let code = fs.readFileSync(filePath, 'utf8');

if (!code.includes('import { betQueue, betQueueEvents }')) {
    code = code.replace(
        'import { betSemaphore } from "./semaphore";',
        'import { betSemaphore } from "./semaphore";\nimport { betQueue, betQueueEvents } from "./queue/betQueue";'
    );
}

// 2. Remove acquire
code = code.replace(/\/\/ \[PERF\] Semaphore:[^\r\n]+\r?\n\s+await betSemaphore\.acquire\(\);\r?\n\s+try \{/, 'try {');

// 3. Remove finally
code = code.replace(/\} finally \{\r?\n\s+betSemaphore\.release\(\); \/\/ ปล่อย slot ให้บิลถัดไป\r?\n\s+\}/, '}');

// 4. Replace block
const startStr = 'const lockKey = LockKeys.betSubmission(agentId, roundId);';
const endStrRegex = /\}, 30000\);\r?\n\s+\}/;

const startIdx = code.indexOf(startStr);
const endMatch = code.match(endStrRegex);

if (startIdx !== -1 && endMatch) {
    const endIdx = endMatch.index! + endMatch[0].length;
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
        }`;
    
    if (startIdx < endIdx) {
        code = code.substring(0, startIdx) + replacement + code.substring(endIdx);
        fs.writeFileSync(filePath, code, 'utf8');
        console.log("Success");
    } else {
        console.log("Error: startIdx > endIdx");
    }
} else {
    console.log("Could not find blocks.");
    console.log("startIdx:", startIdx);
    console.log("endMatch:", !!endMatch);
}
