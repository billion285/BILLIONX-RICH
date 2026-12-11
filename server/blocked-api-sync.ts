import { db } from "./db";
import { eq, and, gte, lt, inArray } from "drizzle-orm";
import { lotteries, blockedNumbers, lotteryRounds, siteSettings, users } from "@shared/schema";
import { getThailandNow } from "./time";
import { clearMetadataCaches } from "./storage";
import { notifyBlockedNumbersUpdate } from "./websocket";

/**
 * Blocked Numbers API Sync Module
 * 
 * Fetches blocked numbers from an external API and syncs them into the database.
 * 
 * Polling Strategy:
 * - First fetch at ~05:40 Thailand time (when API first updates)
 * - Lotteries within 20 min of close time → fetch every 1 min
 * - Other lotteries → fetch every 15 min
 * - After lottery closes → stop fetching
 * - Resets on new day (after 04:00)
 */

// BetType mapping: External API → Internal system
const BET_TYPE_MAP: Record<string, string> = {
  "up_2": "top2",
  "down_2": "bottom2",
  "up_3": "top3",
  "toot_3": "toad3",
  "up_run": "runTop",
  "down_run": "runBottom",
  // "down_3" is intentionally omitted — our system doesn't support it
};

// Polling intervals
const TICK_INTERVAL_MS = 30 * 1000; // Check every 30 seconds
const NORMAL_FETCH_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes for normal lotteries
const URGENT_FETCH_INTERVAL_MS = 1 * 60 * 1000; // 1 minute for lotteries close to closing
const URGENT_THRESHOLD_MIN = 20; // 20 minutes before close = urgent mode
const POST_CLOSE_COOLDOWN_MS = 60 * 60 * 1000; // 1 hour after close
const FIRST_FETCH_HOUR = 5; // First fetch at 05:40
const FIRST_FETCH_MINUTE = 40;

// Track last fetch time per lottery
const lastFetchTime = new Map<string, number>();
// Track lotteries that have closed today (don't re-fetch)
const closedTodayCache = new Set<string>();
let closedCacheDay = "";
// Mutex to prevent overlapping ticks
let isRunning = false;
// Verbose logging counter
let tickCount = 0;
// Cached admin user ID for writing blocked numbers
let cachedAdminUserId: string | null = null;

/**
 * Get the admin user ID to use as the "owner" of API-synced blocked numbers
 */
async function getAdminUserId(): Promise<string | null> {
  if (cachedAdminUserId) return cachedAdminUserId;
  
  const adminUsers = await db.select().from(users)
    .where(eq(users.level, "admin"))
    .limit(1);
  
  if (adminUsers.length > 0) {
    cachedAdminUserId = adminUsers[0].id;
    return cachedAdminUserId;
  }
  return null;
}

/**
 * Get current Thailand day string for cache invalidation
 */
function getTodayStr(): string {
  const now = getThailandNow();
  // Use 4 AM reset (same as lotto-api-sync)
  const adjusted = new Date(now.getTime() - (4 * 60 * 60 * 1000));
  const year = adjusted.getFullYear();
  const month = String(adjusted.getMonth() + 1).padStart(2, "0");
  const day = String(adjusted.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Fetch lottery types from external blocked numbers API
 */
export async function fetchBlockedApiTypes(
  apiBaseUrl: string, 
  apiKey: string
): Promise<{ lottery_type: string; lottery_name: string; close_time: string }[]> {
  const url = `${apiBaseUrl}/blocked-numbers/types`;
  console.log(`[Blocked API] Fetching types from: ${url}`);
  const response = await fetch(url, {
    headers: { "x-api-key": apiKey },
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`API HTTP ${response.status} [URL: ${url}]: ${errText}`);
  }

  const data = await response.json();
  if (data.status !== "success") {
    throw new Error(data.error || data.message || "API returned error");
  }

  return data.data || [];
}

/**
 * Fetch blocked numbers for a specific lottery from external API
 */
export async function fetchBlockedNumbersFromApi(
  apiBaseUrl: string,
  apiKey: string,
  slug: string,
  targetDateStr?: string
): Promise<{
  lottery_type: string;
  lottery_name: string;
  draw_date: string;
  blocked_numbers: Record<string, string[]>;
} | null> {
  let url = `${apiBaseUrl.replace(/\/$/, '')}/blocked-numbers/latest/${slug}`;
  
  // If a target date (YYYY-MM-DD) is provided, explicitly request that date
  // SMLOT API expects DD-MM-YYYY
  if (targetDateStr) {
    const parts = targetDateStr.split("-");
    if (parts.length === 3) {
      const smlotDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
      url = `${apiBaseUrl.replace(/\/$/, '')}/blocked-numbers/${slug}/${smlotDate}`;
    }
  }

  const response = await fetch(url, {
    headers: { "x-api-key": apiKey },
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`API HTTP ${response.status}: ${errText}`);
  }

  const data = await response.json();
  if (data.status !== "success") {
    throw new Error(data.error || data.message || "API returned error");
  }

  return data.data || null;
}

/**
 * Parse API blocked numbers into our internal format
 * Returns array of { betType, number } pairs
 */
function parseBlockedNumbers(
  apiBlocked: Record<string, string[]>
): { betType: string; number: string }[] {
  const result: { betType: string; number: string }[] = [];

  for (const [apiKey, numbers] of Object.entries(apiBlocked)) {
    const internalBetType = BET_TYPE_MAP[apiKey];
    if (!internalBetType) continue; // Skip unsupported types like "down_3"
    if (!Array.isArray(numbers)) continue;

    for (const num of numbers) {
      if (typeof num === "string" && num.length > 0) {
        result.push({ betType: internalBetType, number: num });
      }
    }
  }

  return result;
}

/**
 * Sync blocked numbers for a specific lottery/round
 * Strategy: Replace ALL admin-sourced blocked numbers for this lottery/round
 * with the numbers from the API (full replacement, not additive)
 * 
 * Returns { added, deleted, unchanged }
 */
export async function syncBlockedNumbersForLottery(
  lotteryId: string,
  roundId: string | null,
  adminUserId: string,
  apiNumbers: { betType: string; number: string }[]
): Promise<{ added: number; deleted: number; unchanged: number }> {
  // 1. Get existing blocked numbers for this lottery/round owned by admin
  const existingAll = await db.select().from(blockedNumbers)
    .where(
      and(
        eq(blockedNumbers.lotteryId, lotteryId),
        eq(blockedNumbers.userId, adminUserId),
        ...(roundId ? [eq(blockedNumbers.roundId, roundId)] : [])
      )
    );

  // Build lookup set for existing: "betType:number"
  const existingSet = new Set(existingAll.map(b => `${b.betType}:${b.number}`));
  const existingMap = new Map(existingAll.map(b => [`${b.betType}:${b.number}`, b]));

  // Build lookup set for API numbers
  const apiSet = new Set(apiNumbers.map(n => `${n.betType}:${n.number}`));

  // 2. Determine diff
  const toAdd = apiNumbers.filter(n => !existingSet.has(`${n.betType}:${n.number}`));
  const toDelete = existingAll.filter(b => !apiSet.has(`${b.betType}:${b.number}`));
  const unchanged = existingAll.length - toDelete.length;

  // 3 & 4. Execute batch delete & batch insert atomically inside a transaction
  if (toDelete.length > 0 || toAdd.length > 0) {
    await db.transaction(async (tx) => {
      if (toDelete.length > 0) {
        const deleteIds = toDelete.map(d => d.id);
        await tx.delete(blockedNumbers).where(inArray(blockedNumbers.id, deleteIds));
      }
      if (toAdd.length > 0) {
        await tx.insert(blockedNumbers).values(toAdd.map(item => ({
          userId: adminUserId,
          lotteryId,
          roundId: roundId || null,
          betType: item.betType as any,
          number: item.number,
        })));
      }
    });

    // Broadcast cache invalidation & real-time WS update across both Backend and Frontend!
    clearMetadataCaches();
    notifyBlockedNumbersUpdate(lotteryId);
  }

  return { added: toAdd.length, deleted: toDelete.length, unchanged };
}

/**
 * Manual fetch for a single lottery — called from API route
 */
export async function manualFetchBlockedNumbers(lotteryId: string): Promise<{
  added: number;
  deleted: number;
  unchanged: number;
  lotteryName: string;
  apiLotteryName: string;
  drawDate: string;
  totalNumbers: number;
}> {
  // 1. Get settings
  const settings = await db.select().from(siteSettings).limit(1);
  const config = settings[0];
  if (!config?.blockedApiBaseUrl || !config?.blockedApiKey) {
    throw new Error("ยังไม่ได้ตั้งค่า API เลขปิดรับ (URL หรือ Key)");
  }

  // 2. Get lottery
  const lottery = await db.select().from(lotteries)
    .where(eq(lotteries.id, lotteryId))
    .limit(1);
  if (lottery.length === 0) throw new Error("ไม่พบหวยนี้");
  
  const lotteryData = lottery[0];
  if (!lotteryData.blockedApiSlug) {
    throw new Error(`หวย "${lotteryData.name}" ยังไม่ได้ mapping กับ API เลขปิดรับ`);
  }

  // 3. Get admin user
  const adminUserId = await getAdminUserId();
  if (!adminUserId) throw new Error("ไม่พบ Admin user ในระบบ");

  // 4. Find today's round
  const now = getThailandNow();
  const todayStr = getTodayStr();
  const [year, month, day] = todayStr.split("-").map(Number);
  const dayStart = new Date(Date.UTC(year, month - 1, day));
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

  const rounds = await db.select().from(lotteryRounds)
    .where(
      and(
        eq(lotteryRounds.lotteryId, lotteryId),
        gte(lotteryRounds.roundDate, dayStart),
        lt(lotteryRounds.roundDate, dayEnd),
      )
    );

  const roundId = rounds.length > 0 ? rounds[0].id : null;

  // 5. Fetch from API (Explicitly requesting today's date)
  const apiData = await fetchBlockedNumbersFromApi(
    config.blockedApiBaseUrl,
    config.blockedApiKey,
    lotteryData.blockedApiSlug,
    todayStr
  );

  if (!apiData || !apiData.blocked_numbers) {
    throw new Error("API ไม่มีข้อมูลเลขปิดรับสำหรับหวยนี้");
  }

  // 5.5 Validate Date!
  // SMLOT returns date as DD-MM-YYYY. todayStr is YYYY-MM-DD
  let apiDateStr = apiData.draw_date;
  if (apiDateStr.includes("-")) {
    const parts = apiDateStr.split("-");
    if (parts.length === 3 && parts[0].length === 2 && parts[2].length === 4) {
      apiDateStr = `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
  }

  if (apiDateStr !== todayStr) {
    throw new Error(`ข้อมูลจาก API เป็นของวันที่ ${apiData.draw_date} ซึ่งยังไม่ใช่ของวันนี้ (${todayStr}) (กรุณารอสักครู่ให้ API อัพเดทเสร็จก่อน)`);
  }

  // 6. Parse + Sync
  const parsed = parseBlockedNumbers(apiData.blocked_numbers);
  const result = await syncBlockedNumbersForLottery(lotteryId, roundId, adminUserId, parsed);

  console.log(`[Blocked API] ✅ ${lotteryData.name}: +${result.added} -${result.deleted} =${result.unchanged} (API: ${apiData.lottery_name}, draw: ${apiData.draw_date})`);

  return {
    ...result,
    lotteryName: lotteryData.name,
    apiLotteryName: apiData.lottery_name,
    drawDate: apiData.draw_date,
    totalNumbers: parsed.length,
  };
}

/**
 * Manual fetch for ALL mapped lotteries
 */
export async function manualFetchAllBlockedNumbers(): Promise<{
  results: Array<{ lotteryName: string; added: number; deleted: number; error?: string }>;
  total: number;
}> {
  const settings = await db.select().from(siteSettings).limit(1);
  const config = settings[0];
  if (!config?.blockedApiBaseUrl || !config?.blockedApiKey) {
    throw new Error("ยังไม่ได้ตั้งค่า API เลขปิดรับ");
  }

  const allLotteries = await db.select().from(lotteries)
    .where(eq(lotteries.isActive, true));
  const mapped = allLotteries.filter(l => !!l.blockedApiSlug);

  const results: Array<{ lotteryName: string; added: number; deleted: number; error?: string }> = [];

  for (const lottery of mapped) {
    try {
      const result = await manualFetchBlockedNumbers(lottery.id);
      results.push({ lotteryName: lottery.name, added: result.added, deleted: result.deleted });
    } catch (e: any) {
      results.push({ lotteryName: lottery.name, added: 0, deleted: 0, error: e.message });
    }
  }

  return { results, total: mapped.length };
}

/**
 * Setup the automatic polling loop for blocked numbers
 */
export function setupBlockedApiSync() {
  console.log(`[Blocked API Sync] Initializing auto-sync (tick every ${TICK_INTERVAL_MS / 1000}s)...`);

  setInterval(async () => {
    if (isRunning) return;
    isRunning = true;
    try {
      await runAutoFetchTick();
    } catch (error: any) {
      console.error(`[Blocked API Sync] Critical error:`, error.message);
    } finally {
      isRunning = false;
    }
  }, TICK_INTERVAL_MS);

  console.log(`[Blocked API Sync] Scheduled: smart polling every ${TICK_INTERVAL_MS / 1000}s`);
}

async function runAutoFetchTick() {
  tickCount++;
  const isVerbose = tickCount % 60 === 1; // Verbose log every ~30 min (60 ticks × 30s)

  // 1. Check settings
  const settings = await db.select().from(siteSettings).limit(1);
  const config = settings[0];
  
  if (!config?.blockedApiEnabled) {
    if (isVerbose) console.log("[Blocked API Sync] Skipped: disabled");
    return;
  }
  if (!config?.blockedApiBaseUrl || !config?.blockedApiKey) {
    if (isVerbose) console.log("[Blocked API Sync] Skipped: no URL or Key configured");
    return;
  }

  // ⛔ Guard: ป้องกันใช้ Key ผลหวย (lk_) เรียก endpoint เลขปิดรับ
  if (config.blockedApiKey.startsWith("lk_")) {
    if (isVerbose) console.log("[Blocked API Sync] ⛔ Skipped: Key lk_ เป็นของผลหวย ไม่ใช่เลขปิดรับ — กรุณาใส่ Key sk_ ในหน้า API เลขปิดรับ");
    return;
  }

  // 2. Get Thailand time
  const now = getThailandNow();
  const nowHours = now.getHours();
  const nowMinutes = now.getMinutes();
  const nowTotalMinutes = nowHours * 60 + nowMinutes;
  const todayStr = getTodayStr();

  // Reset closed cache on new day
  if (closedCacheDay !== todayStr) {
    closedTodayCache.clear();
    lastFetchTime.clear();
    closedCacheDay = todayStr;
    if (isVerbose) console.log(`[Blocked API Sync] New day: ${todayStr}, caches cleared`);
  }

  // Don't start before 05:40
  if (nowTotalMinutes < FIRST_FETCH_HOUR * 60 + FIRST_FETCH_MINUTE) {
    if (isVerbose) console.log(`[Blocked API Sync] Too early (${nowHours}:${String(nowMinutes).padStart(2, "0")}), waiting until 05:40`);
    return;
  }

  // 3. Get all mapped lotteries
  const allLotteries = await db.select().from(lotteries)
    .where(eq(lotteries.isActive, true));
  const mappedLotteries = allLotteries.filter(l => !!l.blockedApiSlug);

  if (mappedLotteries.length === 0) {
    if (isVerbose) console.log("[Blocked API Sync] No mapped lotteries");
    return;
  }

  // 4. Get admin user
  const adminUserId = await getAdminUserId();
  if (!adminUserId) {
    if (isVerbose) console.log("[Blocked API Sync] No admin user found");
    return;
  }

  // 5. Get today's date for round lookup
  const [year, month, day] = todayStr.split("-").map(Number);
  const dayStart = new Date(Date.UTC(year, month - 1, day));
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

  // 6. For each mapped lottery, decide if we should fetch
  let fetchedCount = 0;
  for (const lottery of mappedLotteries) {
    // Skip if already in closed cache
    if (closedTodayCache.has(lottery.id)) continue;

    // Parse close time
    const [closeH, closeM] = lottery.closeTime.split(":").map(Number);
    if (isNaN(closeH) || isNaN(closeM)) continue;
    let closeTotalMinutes = closeH * 60 + closeM;

    // Handle overnight lotteries (close time < 04:00 means next calendar day)
    // For comparison purposes within the lottery day:
    let effectiveCloseMinutes = closeTotalMinutes;
    if (closeTotalMinutes < 4 * 60) {
      effectiveCloseMinutes = closeTotalMinutes + 24 * 60; // e.g., 02:00 → 26:00
    }
    
    let effectiveNowMinutes = nowTotalMinutes;
    if (nowTotalMinutes < 4 * 60) {
      effectiveNowMinutes = nowTotalMinutes + 24 * 60;
    }

    // Check if lottery has closed
    if (effectiveNowMinutes > effectiveCloseMinutes) {
      closedTodayCache.add(lottery.id);
      if (isVerbose) console.log(`[Blocked API Sync] ${lottery.name} closed (${lottery.closeTime}) → skip`);
      continue;
    }

    // Determine fetch interval based on proximity to close
    const minutesUntilClose = effectiveCloseMinutes - effectiveNowMinutes;
    const fetchInterval = minutesUntilClose <= URGENT_THRESHOLD_MIN
      ? URGENT_FETCH_INTERVAL_MS
      : NORMAL_FETCH_INTERVAL_MS;

    // Check cooldown
    const lastFetch = lastFetchTime.get(lottery.id) || 0;
    if (Date.now() - lastFetch < fetchInterval) continue;

    // Time to fetch! (Explicitly request today's date)
    try {
      const apiData = await fetchBlockedNumbersFromApi(
        config.blockedApiBaseUrl,
        config.blockedApiKey,
        lottery.blockedApiSlug!,
        todayStr
      );

      if (apiData && apiData.blocked_numbers) {
        // Validate Date!
        let apiDateStr = apiData.draw_date;
        if (apiDateStr.includes("-")) {
          const parts = apiDateStr.split("-");
          if (parts.length === 3 && parts[0].length === 2 && parts[2].length === 4) {
            apiDateStr = `${parts[2]}-${parts[1]}-${parts[0]}`;
          }
        }
        
        if (apiDateStr !== todayStr) {
          throw new Error(`Stale data: API returned ${apiData.draw_date} instead of today (${todayStr})`);
        }

        // Find today's round
        const rounds = await db.select().from(lotteryRounds)
          .where(
            and(
              eq(lotteryRounds.lotteryId, lottery.id),
              gte(lotteryRounds.roundDate, dayStart),
              lt(lotteryRounds.roundDate, dayEnd),
            )
          );

        const roundId = rounds.length > 0 ? rounds[0].id : null;
        const parsed = parseBlockedNumbers(apiData.blocked_numbers);
        const result = await syncBlockedNumbersForLottery(lottery.id, roundId, adminUserId, parsed);

        if (result.added > 0 || result.deleted > 0) {
          console.log(`[Blocked API Sync] ✅ ${lottery.name}: +${result.added} -${result.deleted} =${result.unchanged} (${minutesUntilClose}min to close, interval=${fetchInterval/1000}s)`);
        }
      }

      lastFetchTime.set(lottery.id, Date.now());
      fetchedCount++;
    } catch (e: any) {
      console.error(`[Blocked API Sync] ❌ ${lottery.name}: ${e.message}`);
      // Set a short cooldown on error to avoid hammering
      lastFetchTime.set(lottery.id, Date.now() - fetchInterval + 60000); // Retry in 1 min
    }
  }

  if (isVerbose || fetchedCount > 0) {
    console.log(`[Blocked API Sync] Tick #${tickCount}: fetched=${fetchedCount}, mapped=${mappedLotteries.length}, closed=${closedTodayCache.size}`);
  }
}
