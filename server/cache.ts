import {
    getCacheWithTtl,
    setCache,
    delCache,
    delCacheByPattern,
    clearApplicationCachesOnly,
    publishCacheInvalidation,
} from './redis';

interface CacheEntry<T> {
    data: T;
    expiresAt: number;
}

class PerformanceCache {
    private cache: Map<string, CacheEntry<any>> = new Map();
    private promises: Map<string, Promise<any>> = new Map();
    private cleanupInterval: NodeJS.Timeout | null = null;
    private readonly MAX_CACHE_SIZE = 500; // Limit memory usage on Render

    constructor() {
        // Clean up expired entries every 60 seconds
        this.cleanupInterval = setInterval(() => this.cleanup(), 60000);
    }

    /**
     * Peek L1 or L2 Redis cache without invoking a fetcher.
     * Used to bypass report concurrency limits on cache hits!
     */
    async peek<T>(key: string, maxL1TtlMs: number = 30000): Promise<T | null> {
        const now = Date.now();
        const entry = this.cache.get(key);
        if (entry && entry.expiresAt > now) {
            return entry.data as T;
        }

        const l2 = await getCacheWithTtl<T>(key);
        if (l2 !== null) {
            const effectiveTtl = l2.ttlMs > 0 ? Math.min(maxL1TtlMs, l2.ttlMs) : Math.min(maxL1TtlMs, 5000);
            this.setL1(key, l2.data, effectiveTtl);
            return l2.data;
        }
        return null;
    }

    /**
     * Get cached data or fetch from source
     * Hybrid L1 (Memory) and L2 (Redis) caching with TTL capping & Promise Coalescing
     */
    async getOrFetch<T>(
        key: string,
        fetcher: () => Promise<T>,
        ttlMs: number = 30000 // Default 30 seconds TTL
    ): Promise<T> {
        const now = Date.now();

        // 1. L1 Memory Cache check
        const entry = this.cache.get(key);
        if (entry && entry.expiresAt > now) {
            return entry.data as T;
        }

        // 2. Promise Coalescing / Request Collapsing
        const inFlight = this.promises.get(key);
        if (inFlight) {
            return inFlight as Promise<T>;
        }

        // 3. Create a new fetch promise and store it
        const fetchPromise = (async () => {
            try {
                // 3a. L2 Redis Cache check (respect remaining Redis TTL so L1 never outlives L2)
                const l2 = await getCacheWithTtl<T>(key);
                if (l2 !== null) {
                    const effectiveL1Ttl = l2.ttlMs > 0 ? Math.min(ttlMs, l2.ttlMs) : Math.min(ttlMs, 5000);
                    this.setL1(key, l2.data, effectiveL1Ttl);
                    return l2.data;
                }

                // 3b. Fetch fresh data from source
                const data = await fetcher();

                // 3c. Update both L1 and L2 caches
                this.setL1(key, data, ttlMs);
                await setCache(key, data, Math.max(1, Math.ceil(ttlMs / 1000)));

                return data;
            } finally {
                this.promises.delete(key);
            }
        })();

        this.promises.set(key, fetchPromise);
        return fetchPromise;
    }

    /**
     * Helper to set L1 cache with size limiting (LRU-like)
     */
    private setL1(key: string, data: any, ttlMs: number): void {
        const now = Date.now();

        if (this.cache.has(key)) {
            this.cache.delete(key);
        } else if (this.cache.size >= this.MAX_CACHE_SIZE) {
            const firstKey = this.cache.keys().next().value;
            if (firstKey) {
                this.cache.delete(firstKey);
            }
        }

        this.cache.set(key, { data, expiresAt: now + ttlMs });
    }

    /**
     * Set cached data in both L1 (Memory) and L2 (Redis) caches
     */
    async set<T>(key: string, data: T, ttlMs: number = 30000): Promise<void> {
        this.setL1(key, data, ttlMs);
        await setCache(key, data, Math.max(1, Math.ceil(ttlMs / 1000)));
    }

    /**
     * Invalidate cache entry by key (L1 + L2 + cross-server L1 sync via Pub/Sub)
     */
    invalidate(key: string, broadcast: boolean = true): void {
        this.cache.delete(key);
        if (broadcast) {
            delCache(key).catch(() => {});
            publishCacheInvalidation(`cache:key:${key}`).catch(() => {});
        }
    }

    /**
     * Invalidate cache entries matching pattern.
     * - includeL2=true deletes matching keys from Redis via non-blocking SCAN+UNLINK
     * - broadcast=true notifies peer servers to clear their local L1 too
     */
    invalidatePattern(pattern: string, includeL2: boolean = true, broadcast: boolean = true): void {
        const keys = Array.from(this.cache.keys());
        for (const key of keys) {
            if (key.includes(pattern)) {
                this.cache.delete(key);
            }
        }

        if (includeL2) {
            delCacheByPattern(`*${pattern}*`).catch(() => {});
        }
        if (broadcast) {
            publishCacheInvalidation(`cache:pattern:${pattern}`).catch(() => {});
        }
    }

    /**
     * Safely clear application caches only (never wipes sessions, credits, or limits in Redis)
     */
    clear(broadcast: boolean = true): void {
        this.cache.clear();
        if (broadcast) {
            clearApplicationCachesOnly().catch(() => {});
            publishCacheInvalidation("all").catch(() => {});
        }
    }

    /**
     * Get cache stats
     */
    getStats(): { size: number; keys: string[] } {
        return {
            size: this.cache.size,
            keys: Array.from(this.cache.keys()),
        };
    }

    private cleanup(): void {
        const now = Date.now();
        const entries = Array.from(this.cache.entries());
        for (const [key, entry] of entries) {
            if (entry.expiresAt <= now) {
                this.cache.delete(key);
            }
        }
    }

    destroy(): void {
        if (this.cleanupInterval) {
            clearInterval(this.cleanupInterval);
            this.cleanupInterval = null;
        }
        this.cache.clear();
    }
}

// Singleton instance
export const cache = new PerformanceCache();

// Cache key generators
export const CacheKeys = {
    user: (userId: string) => `user:${userId}`,
    userChain: (userId: string) => `userchain:${userId}`,
    riskSettings: (userId: string, lotteryId: string) => `risksettings:${userId}:${lotteryId}`,
    lottery: (lotteryId: string) => `lottery:${lotteryId}`,
    lotteryRound: (roundId: string) => `round:${roundId}`,
    blockedNumbers: (lotteryId: string) => `blocked:${lotteryId}`,
    halfPayment: (lotteryId: string) => `halfpay:${lotteryId}`,
    memberSettings: (userId: string, lotteryId: string) => `membersettings:${userId}:${lotteryId}`,
};

// TTL constants (in milliseconds)
export const CacheTTL = {
    SHORT: 10000,     // 10 seconds - for frequently changing data
    MEDIUM: 60000,    // 1 minute - for semi-stable data
    LONG: 300000,     // 5 minutes - for rarely changing data
    REPORT: 1800000,  // 30 minutes - for settled historical reports
};
