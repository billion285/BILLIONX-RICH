/**
 * Mutex/Lock System for Race Condition Prevention
 * Prevents concurrent modifications to the same resource
 */

interface LockEntry {
    promise: Promise<void>;
    resolve: () => void;
    expiresAt: number;
}

class MutexManager {
    private locks: Map<string, LockEntry> = new Map();
    private cleanupInterval: NodeJS.Timeout | null = null;

    constructor() {
        // Clean up expired locks every 30 seconds
        this.cleanupInterval = setInterval(() => this.cleanup(), 30000);
    }

    /**
     * Acquire a lock for a resource
     * @param key Unique identifier for the resource
     * @param timeoutMs Maximum time to wait for lock (default: 10 seconds)
     * @param lockDurationMs Maximum lock duration (default: 30 seconds)
     * @returns Release function to unlock the resource
     */
    async acquire(
        key: string,
        timeoutMs: number = 10000,
        lockDurationMs: number = 30000
    ): Promise<() => void> {
        const startTime = Date.now();

        while (true) {
            const existing = this.locks.get(key);

            // Check if existing lock is expired
            if (existing && existing.expiresAt <= Date.now()) {
                existing.resolve(); // Release expired lock
                this.locks.delete(key);
            }

            // Try to acquire lock
            if (!this.locks.has(key)) {
                let resolve: () => void;
                const promise = new Promise<void>((r) => {
                    resolve = r;
                });

                this.locks.set(key, {
                    promise,
                    resolve: resolve!,
                    expiresAt: Date.now() + lockDurationMs,
                });

                // Return release function
                return () => {
                    const entry = this.locks.get(key);
                    if (entry) {
                        entry.resolve();
                        this.locks.delete(key);
                    }
                };
            }

            // Check timeout
            if (Date.now() - startTime > timeoutMs) {
                throw new Error(`Lock acquisition timeout for: ${key}`);
            }

            // Wait for existing lock to be released
            const entry = this.locks.get(key);
            if (entry) {
                await Promise.race([
                    entry.promise,
                    new Promise((r) => setTimeout(r, 100)), // Check every 100ms
                ]);
            }
        }
    }

    /**
     * Execute a function with lock protection
     */
    async withLock<T>(
        key: string,
        fn: () => Promise<T>,
        timeoutMs: number = 10000
    ): Promise<T> {
        const release = await this.acquire(key, timeoutMs);
        try {
            return await fn();
        } finally {
            release();
        }
    }

    /**
     * Check if a resource is currently locked
     */
    isLocked(key: string): boolean {
        const entry = this.locks.get(key);
        return entry !== undefined && entry.expiresAt > Date.now();
    }

    /**
     * Get lock stats
     */
    getStats(): { activeLocks: number; keys: string[] } {
        const now = Date.now();
        const activeKeys = Array.from(this.locks.entries())
            .filter(([_, entry]) => entry.expiresAt > now)
            .map(([key, _]) => key);

        return {
            activeLocks: activeKeys.length,
            keys: activeKeys,
        };
    }

    private cleanup(): void {
        const now = Date.now();
        const entries = Array.from(this.locks.entries());
        for (const [key, entry] of entries) {
            if (entry.expiresAt <= now) {
                entry.resolve();
                this.locks.delete(key);
            }
        }
    }

    destroy(): void {
        if (this.cleanupInterval) {
            clearInterval(this.cleanupInterval);
            this.cleanupInterval = null;
        }
        // Release all locks
        const values = Array.from(this.locks.values());
        for (const entry of values) {
            entry.resolve();
        }
        this.locks.clear();
    }
}

// Singleton instance
export const mutex = new MutexManager();

// Lock key generators
export const LockKeys = {
    betSubmission: (userId: string, roundId: string) => `bet:${userId}:${roundId}`,
    numberLimit: (roundId: string, betType: string, number: string) => `limit:${roundId}:${betType}:${number}`,
    userCredit: (userId: string) => `credit:${userId}`,
};
