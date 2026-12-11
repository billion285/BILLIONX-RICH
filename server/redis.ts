import Redis from 'ioredis';
import * as crypto from 'crypto';

const log = (message: string, source = "redis") => {
    const formattedTime = new Date().toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
    });
    console.log(`${formattedTime} [${source}] ${message}`);
};

// Track extra pub/sub connections so graceful shutdown can close them cleanly
const managedSubClients: Redis[] = [];

// Initialize Redis client using environment variable or fallback to null
const redisUrl = process.env.REDIS_URL;

export const redis = redisUrl ? new Redis(redisUrl, {
    maxRetriesPerRequest: 3,
    retryStrategy(times) {
        const delay = Math.min(times * 50, 2000);
        return delay;
    },
}) : null;

if (redis) {
    redis.on('connect', () => {
        log('Successfully connected to Redis', 'redis');
    });

    redis.on('error', (err) => {
        log(`Redis Client Error: ${err.message}`, 'redis');
    });
} else {
    log('REDIS_URL not provided, Redis caching is disabled', 'redis');
}

/**
 * Non-blocking SCAN + UNLINK helper (replaces blocking O(N) KEYS command).
 */
async function scanAndUnlink(pattern: string): Promise<number> {
    if (!redis) return 0;

    let cursor = '0';
    let totalDeleted = 0;

    do {
        const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 200);
        cursor = nextCursor;
        if (keys.length > 0) {
            // UNLINK frees memory asynchronously in Redis without blocking the main thread
            await redis.unlink(...keys);
            totalDeleted += keys.length;
        }
    } while (cursor !== '0');

    return totalDeleted;
}

/**
 * Get data from cache
 * @param key Cache key
 * @returns Parsed JSON data or null
 */
export async function getCache<T>(key: string): Promise<T | null> {
    if (!redis) return null;

    try {
        const data = await redis.get(key);
        if (data !== null) {
            return JSON.parse(data) as T;
        }
    } catch (err) {
        log(`Cache Get Error (${key}): ${err}`, 'redis');
    }
    return null;
}

/**
 * Get data from cache along with its remaining TTL in milliseconds (single pipeline roundtrip).
 * Prevents L1 cache from outliving L2 Redis expiration.
 */
export async function getCacheWithTtl<T>(key: string): Promise<{ data: T; ttlMs: number } | null> {
    if (!redis) return null;

    try {
        const results = await redis.pipeline().get(key).pttl(key).exec();
        if (!results || results.length < 2) return null;

        const [getErr, rawVal] = results[0];
        const [ttlErr, rawPttl] = results[1];
        if (getErr || rawVal === null || rawVal === undefined) return null;

        const data = JSON.parse(rawVal as string) as T;
        const pttl = !ttlErr && typeof rawPttl === 'number' && rawPttl > 0 ? rawPttl : 0;
        return { data, ttlMs: pttl };
    } catch (err) {
        log(`Cache GetWithTtl Error (${key}): ${err}`, 'redis');
        return null;
    }
}

/**
 * Get multiple keys from cache in a single MGET request
 * @param keys Array of cache keys
 * @returns Array of parsed JSON data or null for each key
 */
export async function mgetCache<T>(keys: string[]): Promise<(T | null)[]> {
    if (!redis || keys.length === 0) return keys.map(() => null);

    try {
        const rawResults = await redis.mget(...keys);
        return rawResults.map(val => (val !== null ? JSON.parse(val) as T : null));
    } catch (err) {
        log(`Cache MGet Error (${keys.length} keys): ${err}`, 'redis');
        return keys.map(() => null);
    }
}

/**
 * Set data in cache
 * @param key Cache key
 * @param value Data to cache
 * @param ttlSeconds Time to live in seconds (default: 300s = 5m)
 */
export async function setCache(key: string, value: any, ttlSeconds: number = 300): Promise<void> {
    if (!redis) return;

    try {
        await redis.setex(key, Math.max(1, Math.ceil(ttlSeconds)), JSON.stringify(value));
    } catch (err) {
        log(`Cache Set Error (${key}): ${err}`, 'redis');
    }
}

/**
 * Delete data from cache
 * @param key Exact cache key
 */
export async function delCache(key: string): Promise<void> {
    if (!redis) return;

    try {
        await redis.unlink(key);
    } catch (err) {
        log(`Cache Delete Error (${key}): ${err}`, 'redis');
    }
}

/**
 * Delete multiple keys matching a pattern using non-blocking SCAN + UNLINK.
 * Guarded against accidental "*" deletion that would wipe sessions/credits/limits.
 */
export async function delCacheByPattern(pattern: string): Promise<void> {
    if (!redis) return;
    if (pattern === "*" || pattern === "**") {
        log(`Blocked dangerous delCacheByPattern("*") — use clearApplicationCachesOnly() instead`, 'redis');
        await clearApplicationCachesOnly();
        return;
    }

    try {
        const deleted = await scanAndUnlink(pattern);
        if (deleted > 0) {
            log(`Cleared ${deleted} cached keys matching ${pattern}`, 'redis');
        }
    } catch (err) {
        log(`Cache Pattern Delete Error (${pattern}): ${err}`, 'redis');
    }
}

/**
 * Safely clears ONLY application caches from Redis without touching sessions (sess:*),
 * credit wallets (user:credit:*), active risk limits (limit:*), distributed locks (lock:*),
 * or metadata version counters.
 */
export async function clearApplicationCachesOnly(): Promise<number> {
    if (!redis) return 0;

    const safePatterns = [
        "cache:access:*",
        "cache:settings:*",
        "cache:halfpayment:*",
        "lotteries:*",
        "report:*",
        "summary:*",
        "member_report:*",
        "bills:*",
        "admin-bills:*",
        "all_lotteries",
        "global:site-settings*",
        "blocked-betting:*",
        "betting-capacity:*",
        "breakdown:*",
        "win_loss_note:*",
    ];

    let total = 0;
    try {
        for (const pattern of safePatterns) {
            total += await scanAndUnlink(pattern);
        }
        log(`Safely cleared ${total} application cache keys (sessions/credits/limits preserved)`, 'redis');
    } catch (err) {
        log(`clearApplicationCachesOnly Error: ${err}`, 'redis');
    }
    return total;
}

// Local in-memory limit cache fallback for development environment when Redis is not available
const localLimitMap = new Map<string, number>();

/**
 * Atomically checks and increments a limit key in Redis.
 * Uses Lua script to guarantee thread-safety and prevent race conditions.
 */
export async function checkAndIncrementRedisLimit(
    key: string,
    amount: number,
    ceiling: number
): Promise<{ success: boolean; current: number }> {
    if (!redis) {
        const current = localLimitMap.get(key) || 0;
        if (ceiling >= 0 && current + amount > ceiling) {
            return { success: false, current };
        }
        const newVal = current + amount;
        localLimitMap.set(key, newVal);
        return { success: true, current: newVal };
    }

    try {
        const luaScript = `
            local key = KEYS[1]
            local amount = tonumber(ARGV[1])
            local ceiling = tonumber(ARGV[2])

            local current = tonumber(redis.call('GET', key) or "0")
            if ceiling >= 0 and current + amount > ceiling then
                return -1
            else
                local new_val = redis.call('INCRBYFLOAT', key, amount)
                redis.call('EXPIRE', key, 86400)
                return tonumber(new_val)
            end
        `;
        const res = await redis.eval(luaScript, 1, key, amount, ceiling);
        const currentVal = Number(res);
        if (currentVal === -1) {
            return { success: false, current: 0 };
        }
        return { success: true, current: currentVal };
    } catch (err) {
        log(`Redis checkAndIncrementLimit Error (${key}): ${err}`, 'redis');
        const current = localLimitMap.get(key) || 0;
        if (ceiling >= 0 && current + amount > ceiling) {
            return { success: false, current };
        }
        const newVal = current + amount;
        localLimitMap.set(key, newVal);
        return { success: true, current: newVal };
    }
}

/**
 * Atomically decrements a limit key in Redis (e.g. for cancels/rollbacks), clamped >= 0.
 * Only modifies the key if it exists so expired keys are never recreated with negative values.
 */
export async function decrementRedisLimit(key: string, amount: number): Promise<number> {
    if (!redis) {
        const current = localLimitMap.get(key) || 0;
        const newVal = Math.max(0, current - amount);
        localLimitMap.set(key, newVal);
        return newVal;
    }

    try {
        const luaScript = `
            local key = KEYS[1]
            local amount = tonumber(ARGV[1])
            local raw = redis.call('GET', key)
            if raw == false or raw == nil then
                return 0
            end
            local current = tonumber(raw) or 0
            local newVal = current - amount
            if newVal < 0 then newVal = 0 end
            redis.call('SET', key, tostring(newVal), 'EX', 86400)
            return newVal
        `;
        const res = await redis.eval(luaScript, 1, key, amount);
        return Number(res) || 0;
    } catch (err) {
        log(`Redis decrementLimit Error (${key}): ${err}`, 'redis');
        const current = localLimitMap.get(key) || 0;
        const newVal = Math.max(0, current - amount);
        localLimitMap.set(key, newVal);
        return newVal;
    }
}

/**
 * Explicitly sets a limit key value with 24h TTL (e.g. during syncs or rebuilds).
 */
export async function setRedisLimit(key: string, amount: number): Promise<void> {
    if (!redis) {
        localLimitMap.set(key, amount);
        return;
    }

    try {
        await redis.setex(key, 86400, amount.toString());
    } catch (err) {
        log(`Redis setLimit Error (${key}): ${err}`, 'redis');
        localLimitMap.set(key, amount);
    }
}

/**
 * Clears all limit keys belonging to a specific round using non-blocking SCAN + UNLINK.
 */
export async function clearRedisLimitsForRound(roundId: string): Promise<void> {
    if (!redis) {
        const keys = Array.from(localLimitMap.keys());
        for (const k of keys) {
            if (k.includes(roundId)) {
                localLimitMap.delete(k);
            }
        }
        return;
    }

    try {
        const deleted = await scanAndUnlink(`limit:${roundId}:*`);
        if (deleted > 0) {
            log(`Cleared ${deleted} limit keys for round ${roundId}`, 'redis');
        }
    } catch (err) {
        log(`Redis clearLimitsForRound Error (${roundId}): ${err}`, 'redis');
    }
}

/**
 * Atomically checks multiple limit keys and reserves (increments) them all if ALL pass.
 * If any single key would exceed its ceiling, NONE are incremented (all-or-nothing).
 */
export async function atomicCheckAndReserveMultiple(
    entries: { key: string; amount: number; ceiling: number }[]
): Promise<{ success: boolean; failedIndex: number; failedKey: string }> {
    if (entries.length === 0) {
        return { success: true, failedIndex: -1, failedKey: '' };
    }

    if (!redis) {
        for (let i = 0; i < entries.length; i++) {
            const { key, amount, ceiling } = entries[i];
            const current = localLimitMap.get(key) || 0;
            if (ceiling >= 0 && current + amount > ceiling) {
                for (let j = 0; j < i; j++) {
                    const prev = entries[j];
                    const prevCurrent = localLimitMap.get(prev.key) || 0;
                    localLimitMap.set(prev.key, Math.max(0, prevCurrent - prev.amount));
                }
                return { success: false, failedIndex: i, failedKey: key };
            }
            localLimitMap.set(key, current + amount);
        }
        return { success: true, failedIndex: -1, failedKey: '' };
    }

    try {
        const keys = entries.map(e => e.key);
        const argv: (string | number)[] = [];
        for (const e of entries) {
            argv.push(e.amount, e.ceiling);
        }

        const luaScript = `
            local n = #KEYS
            -- Phase 1: Check all ceilings
            for i = 1, n do
                local raw = redis.call('GET', KEYS[i])
                local current = 0
                if raw ~= false and raw ~= nil then
                    current = tonumber(raw) or 0
                end
                local amount = tonumber(ARGV[i * 2 - 1])
                local ceiling = tonumber(ARGV[i * 2])
                if ceiling >= 0 and current + amount > ceiling then
                    return {0, i}
                end
            end
            -- Phase 2: All checks passed, reserve all
            for i = 1, n do
                local amount = tonumber(ARGV[i * 2 - 1])
                redis.call('INCRBYFLOAT', KEYS[i], amount)
                redis.call('EXPIRE', KEYS[i], 86400)
            end
            return {1, 0}
        `;

        const result = await redis.eval(luaScript, keys.length, ...keys, ...argv) as [number, number];

        if (result[0] === 0) {
            const failedIdx = result[1] - 1;
            return { success: false, failedIndex: failedIdx, failedKey: keys[failedIdx] || '' };
        }

        return { success: true, failedIndex: -1, failedKey: '' };
    } catch (err) {
        log(`Redis atomicCheckAndReserveMultiple Error: ${err}`, 'redis');
        for (let i = 0; i < entries.length; i++) {
            const { key, amount, ceiling } = entries[i];
            const current = localLimitMap.get(key) || 0;
            if (ceiling >= 0 && current + amount > ceiling) {
                for (let j = 0; j < i; j++) {
                    const prev = entries[j];
                    const prevCurrent = localLimitMap.get(prev.key) || 0;
                    localLimitMap.set(prev.key, Math.max(0, prevCurrent - prev.amount));
                }
                return { success: false, failedIndex: i, failedKey: key };
            }
            localLimitMap.set(key, current + amount);
        }
        return { success: true, failedIndex: -1, failedKey: '' };
    }
}

/**
 * Rollback (decrement) multiple limit keys that were previously reserved (clamped >= 0, only if key exists).
 */
export async function rollbackMultipleReservations(
    entries: { key: string; amount: number }[]
): Promise<void> {
    if (entries.length === 0) return;

    if (!redis) {
        for (const { key, amount } of entries) {
            const current = localLimitMap.get(key) || 0;
            localLimitMap.set(key, Math.max(0, current - amount));
        }
        return;
    }

    try {
        const keys = entries.map(e => e.key);
        const argv = entries.map(e => e.amount);
        const luaScript = `
            local n = #KEYS
            for i = 1, n do
                local raw = redis.call('GET', KEYS[i])
                if raw ~= false and raw ~= nil then
                    local current = tonumber(raw) or 0
                    local amount = tonumber(ARGV[i]) or 0
                    local newVal = current - amount
                    if newVal < 0 then newVal = 0 end
                    redis.call('SET', KEYS[i], tostring(newVal), 'EX', 86400)
                end
            end
            return 1
        `;
        await redis.eval(luaScript, keys.length, ...keys, ...argv);
    } catch (err) {
        log(`Redis rollbackMultipleReservations Error: ${err}`, 'redis');
        for (const { key, amount } of entries) {
            const current = localLimitMap.get(key) || 0;
            localLimitMap.set(key, Math.max(0, current - amount));
        }
    }
}

// =============================================================================
// GLOBAL METADATA CACHE VERSION (Shared across restarts & multiple servers)
// Stored WITHOUT TTL so volatile-lru never evicts it.
// =============================================================================
const METADATA_VERSION_KEY = "cache:metadata:version";

export async function getGlobalMetadataVersion(): Promise<number> {
    if (!redis) return 1;
    try {
        const raw = await redis.get(METADATA_VERSION_KEY);
        if (raw) {
            const parsed = parseInt(raw, 10);
            if (!isNaN(parsed) && parsed > 0) return parsed;
        }
        await redis.set(METADATA_VERSION_KEY, "1", "NX");
        return 1;
    } catch (err) {
        log(`getGlobalMetadataVersion Error: ${err}`, 'redis');
        return 1;
    }
}

export async function bumpGlobalMetadataVersion(): Promise<number> {
    if (!redis) return Date.now();
    try {
        const next = await redis.incr(METADATA_VERSION_KEY);
        return Number(next) || 1;
    } catch (err) {
        log(`bumpGlobalMetadataVersion Error: ${err}`, 'redis');
        return Date.now();
    }
}

// =============================================================================
// MULTI-INSTANCE CACHE SYNC & BLOCKED-NUMBERS WS (Pub/Sub)
// =============================================================================
const CACHE_INVALIDATION_CHANNEL = "cache:invalidate";
const BLOCKED_NUMBERS_CHANNEL = "ws:blocked-numbers";
const instanceId = crypto.randomUUID();

/**
 * Publish cache invalidation message to all instances via Redis Pub/Sub.
 */
export async function publishCacheInvalidation(type: string): Promise<void> {
    if (!redis) return;
    try {
        await redis.publish(CACHE_INVALIDATION_CHANNEL, JSON.stringify({ type, src: instanceId }));
    } catch (err) {
        log(`publishCacheInvalidation Error: ${err}`, 'redis');
    }
}

/**
 * Subscribe to cache invalidation messages from other instances.
 */
export function subscribeToCacheInvalidation(
    onInvalidate: (type: string) => void
): void {
    if (!redis) return;
    try {
        const subClient = redis.duplicate();
        managedSubClients.push(subClient);
        subClient.on('error', (err) => {
            log(`Cache sync subClient error: ${err.message}`, 'redis');
        });
        subClient.subscribe(CACHE_INVALIDATION_CHANNEL).then(() => {
            log(`Multi-instance cache sync active (channel: ${CACHE_INVALIDATION_CHANNEL})`, 'redis');
        }).catch(err => {
            log(`Cache sync subscribe error: ${err.message}`, 'redis');
        });

        subClient.on("message", (channel, message) => {
            if (channel !== CACHE_INVALIDATION_CHANNEL) return;
            try {
                const payload = JSON.parse(message);
                if (payload.src === instanceId) return;
                onInvalidate(payload.type);
            } catch {
                // Ignore parse errors
            }
        });
    } catch (err: any) {
        log(`subscribeToCacheInvalidation setup failed: ${err.message}`, 'redis');
    }
}

/**
 * Publish real-time blocked-numbers update across all server instances.
 */
export async function publishBlockedNumbersUpdate(lotteryId: string): Promise<void> {
    if (!redis) return;
    try {
        await redis.publish(BLOCKED_NUMBERS_CHANNEL, JSON.stringify({ lotteryId, src: instanceId }));
    } catch (err) {
        log(`publishBlockedNumbersUpdate Error: ${err}`, 'redis');
    }
}

/**
 * Subscribe to cross-instance blocked-numbers WebSocket notifications.
 */
export function subscribeBlockedNumbersUpdate(
    onUpdate: (lotteryId: string) => void
): void {
    if (!redis) return;
    try {
        const subClient = redis.duplicate();
        managedSubClients.push(subClient);
        subClient.on('error', (err) => {
            log(`Blocked-numbers subClient error: ${err.message}`, 'redis');
        });
        subClient.subscribe(BLOCKED_NUMBERS_CHANNEL).then(() => {
            log(`Multi-instance blocked-numbers WS sync active (channel: ${BLOCKED_NUMBERS_CHANNEL})`, 'redis');
        }).catch(err => {
            log(`Blocked-numbers subscribe error: ${err.message}`, 'redis');
        });

        subClient.on("message", (channel, message) => {
            if (channel !== BLOCKED_NUMBERS_CHANNEL) return;
            try {
                const payload = JSON.parse(message);
                if (payload.src === instanceId) return;
                if (payload.lotteryId) {
                    onUpdate(payload.lotteryId);
                }
            } catch {
                // Ignore parse errors
            }
        });
    } catch (err: any) {
        log(`subscribeBlockedNumbersUpdate setup failed: ${err.message}`, 'redis');
    }
}

// =============================================================================
// DISTRIBUTED LOCKS (Safe ownership token + Lua compare-and-delete)
// =============================================================================

export async function acquireDistributedLock(key: string, ttlSeconds: number): Promise<string | null> {
    const token = crypto.randomUUID();
    if (!redis) return token;
    try {
        const ok = await redis.set(key, token, "EX", ttlSeconds, "NX");
        return ok ? token : null;
    } catch (err) {
        log(`acquireDistributedLock Error (${key}): ${err}`, 'redis');
        return null;
    }
}

export async function releaseDistributedLock(key: string, token: string): Promise<void> {
    if (!redis || !token) return;
    try {
        const luaScript = `
            if redis.call('GET', KEYS[1]) == ARGV[1] then
                return redis.call('DEL', KEYS[1])
            else
                return 0
            end
        `;
        await redis.eval(luaScript, 1, key, token);
    } catch (err) {
        log(`releaseDistributedLock Error (${key}): ${err}`, 'redis');
    }
}

// =============================================================================
// REDIS CREDIT WALLET (Atomic Lua Scripts)
// =============================================================================

/**
 * Atomically checks and deducts credit from Redis.
 * Fast path (key exists): 1 Lua call, 0 DB hits.
 * Cold path (key missing): fetches FRESH credit directly from Primary DB via `fetchFreshCredit`,
 * seeds atomically with SET NX EX 86400 (prevents stale userCache seeding!), then deducts.
 */
export async function checkAndDeductRedisCreditFresh(
    userId: string,
    amount: number,
    fetchFreshCredit: () => Promise<number>
): Promise<{ success: boolean; balance: number }> {
    const key = `user:credit:${userId}`;
    if (!redis) {
        const fresh = await fetchFreshCredit();
        return { success: fresh >= amount, balance: fresh - amount };
    }

    try {
        const deductIfExistsLua = `
            local key = KEYS[1]
            local amount = tonumber(ARGV[1])
            local current = redis.call('GET', key)
            if current == false or current == nil then
                return -2
            end
            local bal = tonumber(current) or 0
            if bal < amount then
                return -1
            end
            local new_balance = redis.call('INCRBYFLOAT', key, -amount)
            redis.call('EXPIRE', key, 86400)
            return tonumber(new_balance)
        `;

        const firstRes = Number(await redis.eval(deductIfExistsLua, 1, key, amount));
        if (firstRes === -1) {
            return { success: false, balance: 0 };
        }
        if (firstRes !== -2) {
            return { success: true, balance: firstRes };
        }

        // Cold path: key missing in Redis -> fetch FRESH credit from Primary DB (never stale userCache)
        const freshCredit = await fetchFreshCredit();
        const seedAndDeductLua = `
            local key = KEYS[1]
            local amount = tonumber(ARGV[1])
            local fresh = tonumber(ARGV[2])
            local current = redis.call('GET', key)
            local bal
            if current == false or current == nil then
                redis.call('SET', key, tostring(fresh), 'EX', 86400)
                bal = fresh
            else
                bal = tonumber(current) or 0
            end
            if bal < amount then
                return -1
            end
            local new_balance = redis.call('INCRBYFLOAT', key, -amount)
            redis.call('EXPIRE', key, 86400)
            return tonumber(new_balance)
        `;
        const secondRes = Number(await redis.eval(seedAndDeductLua, 1, key, amount, freshCredit));
        if (secondRes === -1) {
            return { success: false, balance: 0 };
        }
        return { success: true, balance: secondRes };
    } catch (err) {
        log(`Redis checkAndDeductCreditFresh Error (${key}): ${err}`, 'redis');
        const fresh = await fetchFreshCredit();
        return { success: fresh >= amount, balance: fresh - amount };
    }
}

/**
 * Legacy-compatible wrapper for checkAndDeductRedisCredit.
 */
export async function checkAndDeductRedisCredit(
    userId: string,
    amount: number,
    dbFallbackCredit: number
): Promise<{ success: boolean; balance: number }> {
    return checkAndDeductRedisCreditFresh(userId, amount, async () => dbFallbackCredit);
}

/**
 * Atomically adjusts a user's Redis credit by `delta` ONLY IF the key currently exists.
 * Never overwrites concurrent bet deductions and never creates a phantom key if expired.
 */
export async function adjustRedisCreditIfExists(userId: string, delta: number): Promise<number | null> {
    if (!redis || delta === 0) return null;
    const key = `user:credit:${userId}`;
    try {
        const luaScript = `
            local key = KEYS[1]
            local delta = tonumber(ARGV[1])
            local raw = redis.call('GET', key)
            if raw == false or raw == nil then
                return nil
            end
            local current = tonumber(raw) or 0
            local newVal = current + delta
            if newVal < 0 then newVal = 0 end
            redis.call('SET', key, tostring(newVal), 'EX', 86400)
            return newVal
        `;
        const res = await redis.eval(luaScript, 1, key, delta);
        return res === null ? null : Number(res);
    } catch (err) {
        log(`Redis adjustRedisCreditIfExists Error (${key}): ${err}`, 'redis');
        return null;
    }
}

/**
 * Atomically rolls back (refunds) credit on Redis in case of transaction failure.
 * Uses adjustRedisCreditIfExists so an expired key is never recreated with only the refunded amount.
 */
export async function rollbackRedisCredit(userId: string, amount: number): Promise<void> {
    if (amount <= 0) return;
    await adjustRedisCreditIfExists(userId, amount);
}

/**
 * Deletes a user's Redis credit key so the next bet re-seeds cleanly from Primary DB.
 */
export async function deleteRedisCredit(userId: string): Promise<void> {
    if (!redis) return;
    try {
        await redis.unlink(`user:credit:${userId}`);
    } catch (err) {
        log(`Redis deleteRedisCredit Error (${userId}): ${err}`, 'redis');
    }
}

/**
 * Explicitly sets a user's credit balance on Redis (prefer adjustRedisCreditIfExists for deltas).
 */
export async function setRedisCredit(userId: string, amount: number): Promise<void> {
    const key = `user:credit:${userId}`;
    if (!redis) return;
    try {
        await redis.setex(key, 86400, Math.max(0, amount).toString());
    } catch (err) {
        log(`Redis setRedisCredit Error (${key}): ${err}`, 'redis');
    }
}

/**
 * Gracefully close Redis connections during server shutdown.
 */
export async function closeRedisConnections(): Promise<void> {
    for (const sub of managedSubClients) {
        try {
            await sub.quit();
        } catch {
            sub.disconnect();
        }
    }
    managedSubClients.length = 0;

    if (redis) {
        try {
            await redis.quit();
        } catch {
            redis.disconnect();
        }
    }
}
