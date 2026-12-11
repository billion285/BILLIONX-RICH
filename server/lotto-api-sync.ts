import { db } from "./db";
import { and, eq, gte, lt, inArray } from "drizzle-orm";
import { lotteries, lotteryRounds, siteSettings } from "@shared/schema";
import { processRoundResults } from "./lottery-results";
import { getThailandNow, formatThailandDate } from "./time";
import { storage } from "./storage";

const DEFAULT_LOTTO_API_BASE_URL = "https://lotto-api-production-84e5.up.railway.app/api/v1";

// Polling interval: 15 seconds for near-realtime sync
const POLL_INTERVAL_MS = 15 * 1000;

// Track last successful sync per lottery to avoid hammering
const lastSyncSuccess = new Map<string, number>();
// Track when we first started polling each lottery (to detect "no result" timeout)
// เก็บวันหวย (lotteryDay) ที่เริ่มนับไว้ด้วย เพื่อไม่ให้เวลาของวันก่อนค้างข้ามวัน
// แล้วทำให้บอทเข้าใจผิดว่ารอมานาน 24 ชม. จนสั่งพักหวยตั้งแต่เวลาปิดรับ
const firstPollAttempt = new Map<string, { startedAt: number; lotteryDay: string }>();
// Cooldown after successful result (don't re-check for 2 minutes)
const SUCCESS_COOLDOWN_MS = 2 * 60 * 1000;
// Long cooldown for lotteries confirmed to have no results (1 hour)
const NO_RESULT_COOLDOWN_MS = 60 * 60 * 1000;
// Max time to keep polling before giving up (12 hours)
const MAX_POLL_DURATION_MS = 12 * 60 * 60 * 1000;
// Grace period: 0 min (start polling exactly at resultTime)
const GRACE_PERIOD_MIN = 0;
// Verbose log counter
let syncRunCount = 0;
// Mutex: prevent overlapping execution
let isRunning = false;
// Cache: lotteries confirmed resolved today (skip DB re-check entirely)
const resolvedTodayCache = new Set<string>();
let resolvedCacheDay = ""; // reset when lottery day changes

/**
 * Get the "logical lottery day" — uses 4 AM Thailand reset
 * Also returns `prevDateStr` (the previous lottery day) so late-night lotteries
 * whose results arrive after 04:00 AM (e.g. Dow Jones at 04:10-04:25 AM) can still be synced.
 */
function getLotteryDay(): { date: Date; dateStr: string; prevDateStr: string } {
    const now = getThailandNow();
    const adjusted = new Date(now.getTime() - (4 * 60 * 60 * 1000));
    const year = adjusted.getFullYear();
    const month = String(adjusted.getMonth() + 1).padStart(2, "0");
    const day = String(adjusted.getDate()).padStart(2, "0");
    const dateStr = `${year}-${month}-${day}`;
    const date = new Date(adjusted.getFullYear(), adjusted.getMonth(), adjusted.getDate());

    const prevAdjusted = new Date(adjusted.getTime() - (24 * 60 * 60 * 1000));
    const prevYear = prevAdjusted.getFullYear();
    const prevMonth = String(prevAdjusted.getMonth() + 1).padStart(2, "0");
    const prevDay = String(prevAdjusted.getDate()).padStart(2, "0");
    const prevDateStr = `${prevYear}-${prevMonth}-${prevDay}`;

    return { date, dateStr, prevDateStr };
}

/**
 * Smart Auto Sync — Only polls when lotteries are due for results
 * 
 * Polls every 20 seconds (near-realtime) but only calls the external API
 * when at least one lottery is past its resultTime and not in cooldown.
 * 
 * Uses the SAME round-finding approach as manual sync (proven to work):
 *   1. Fetch API results
 *   2. Use API's draw_date directly to find matching rounds in DB
 *   3. Process payouts for rounds that don't have results yet
 */
export function setupLottoApiSync() {
    console.log(`[Auto Sync] Initializing Smart Lottery API Sync (every ${POLL_INTERVAL_MS / 1000}s)...`);

    let heartbeatCount = 0;
    setInterval(async () => {
        // Mutex: skip if previous tick is still running
        if (isRunning) return;
        isRunning = true;
        heartbeatCount++;
        // Log heartbeat every ~2.5 minutes (10 ticks × 15s)
        if (heartbeatCount % 10 === 1) {
            console.log(`[Auto Sync] 💓 Heartbeat #${heartbeatCount}: Checking for due lotteries... (${new Date().toLocaleTimeString()})`);
        }
        try {
            await runAutoSync();
        } catch (error: any) {
            console.error("[Auto Sync] Critical error:", error.message);
        } finally {
            isRunning = false;
        }
    }, POLL_INTERVAL_MS);

    console.log(`[Auto Sync] Scheduled: Smart polling every ${POLL_INTERVAL_MS / 1000} seconds (4 AM reset)`);
}

/**
 * Trigger immediate sync — called by webhook when API server has new results
 * Bypasses cooldown and polling interval for instant result ingestion
 */
export async function triggerImmediateSync(): Promise<{ synced: number; message: string }> {
    console.log(`[Auto Sync] ⚡ Webhook trigger: Immediate sync requested!`);
    
    // Clear all cooldowns so we re-check everything
    lastSyncSuccess.clear();
    resolvedTodayCache.clear();
    firstPollAttempt.clear();
    
    // Wait for any running sync to finish
    let waitCount = 0;
    while (isRunning && waitCount < 20) {
        await new Promise(r => setTimeout(r, 500));
        waitCount++;
    }
    
    // Run sync immediately
    isRunning = true;
    try {
        await runAutoSync();
        return { synced: 1, message: "Immediate sync completed" };
    } catch (error: any) {
        console.error("[Auto Sync] Immediate sync error:", error.message);
        return { synced: 0, message: error.message };
    } finally {
        isRunning = false;
    }
}

export async function runAutoSync() {
    syncRunCount++;
    const isVerbose = syncRunCount % 5 === 1; // Log verbosely every ~1.25 minutes (5 ticks × 15s)

    // 1. Check if sync is enabled
    const config = await storage.getSiteSettings();

    if (!config?.lottoSyncEnabled) {
        if (isVerbose) console.log("[Auto Sync] Skipped: sync disabled");
        return;
    }
    if (!config?.lottoApiKey) {
        if (isVerbose) console.log("[Auto Sync] Skipped: no API key");
        return;
    }

    // ⛔ Guard: ป้องกันใช้ Key เลขปิดรับ (sk_) เรียก endpoint ผลหวย
    if (config.lottoApiKey.startsWith("sk_")) {
        if (isVerbose) console.log("[Auto Sync] ⛔ Skipped: Key sk_ เป็นของเลขปิดรับ ไม่ใช่ผลหวย — กรุณาใส่ Key lk_ ในหน้า API ผลหวย");
        return;
    }

    const apiBaseUrl = config.lottoApiBaseUrl || DEFAULT_LOTTO_API_BASE_URL;
    const apiKey = config.lottoApiKey;

    // 2. Get current Thailand time
    const now = getThailandNow();
    const nowTotalMinutes = now.getHours() * 60 + now.getMinutes();
    const { dateStr: lotteryDayStr, prevDateStr: prevLotteryDayStr } = getLotteryDay();

    if (isVerbose) {
        console.log(`[Auto Sync] Tick #${syncRunCount} — Thailand time: ${now.getHours()}:${String(now.getMinutes()).padStart(2, "0")}, lotteryDay: ${lotteryDayStr}`);
    }

    // 3. Fetch ALL active lotteries with externalSlug
    const allLotteries = await db.select().from(lotteries)
        .where(eq(lotteries.isActive, true));

    const mappedLotteries = allLotteries.filter(l => !!l.externalSlug);
    if (mappedLotteries.length === 0) {
        if (isVerbose) console.log("[Auto Sync] Skipped: no mapped lotteries");
        return;
    }

    // Helper to normalize time relative to the 4 AM daily reset
    // This allows seamless comparison for overnight lotteries (e.g. close at 23:50, result at 00:30)
    const getMinutesSince4AM = (totalMinutes: number) => {
        if (totalMinutes < 4 * 60) {
            return totalMinutes + 20 * 60; // Add 20 hours (24 - 4)
        }
        return totalMinutes - 4 * 60;
    };

    const nowSince4AM = getMinutesSince4AM(nowTotalMinutes);
    // ช่วงเวลาเช้ามืดหลังตัดรอบวันหวยใหม่ (04:00 - 05:59 น. = 0..119 นาทีหลังตี 4)
    // ใช้สำหรับตามเก็บผลหวยดึกของงวดเมื่อคืนที่ผลออกหลังตี 4 (เช่น ดาวโจนส์ ที่ผลออก 04:10 - 04:25 น.)
    const isCarryOverWindow = nowSince4AM < 2 * 60;

    // Reset old cache entries when lottery day changes (preserve prevLotteryDayStr & lotteryDayStr)
    if (resolvedCacheDay !== lotteryDayStr) {
        for (const key of Array.from(resolvedTodayCache)) {
            if (!key.endsWith(`_${lotteryDayStr}`) && !key.endsWith(`_${prevLotteryDayStr}`)) {
                resolvedTodayCache.delete(key);
            }
        }
        // ล้างตัวจับเวลารอผลของวันก่อนทั้งหมด (เหมือนโค้ดเดิมก่อนอัปเดต c77832c)
        // ไม่กระทบหวยข้ามคืน/หลังตี 4 เพราะแค่ทำให้เริ่มนับเวลาใหม่ ไม่ได้สั่งพัก
        firstPollAttempt.clear();
        resolvedCacheDay = lotteryDayStr;
    }

    // 4. Filter: determine which lotteries are due for today's round (lotteryDayStr)
    //    or carry-over from yesterday's round (prevLotteryDayStr, for late-night lotteries after 04:00 AM)
    const dueLotteryTargets = new Map<string, { lottery: typeof allLotteries[0]; targetDates: Set<string> }>();

    for (const lottery of mappedLotteries) {
        const [rtH, rtM] = lottery.resultTime.split(":").map(Number);
        const [ctH, ctM] = lottery.closeTime?.split(":").map(Number) || [rtH, rtM];
        if (isNaN(rtH) || isNaN(rtM) || isNaN(ctH) || isNaN(ctM)) continue;

        const resultTotalMinutes = rtH * 60 + rtM;
        const closeTotalMinutes = ctH * 60 + ctM;

        const closeSince4AM = getMinutesSince4AM(closeTotalMinutes);
        let resultSince4AM = getMinutesSince4AM(resultTotalMinutes);
        // หากเวลาผลออกข้ามเส้น 04:00 น. ไปแล้ว (เช่น ปิดรับ 02:10 แต่ตั้งผลออก 04:15)
        // เวลาผลออกจริงคือหลังเวลาปิดรับ ต้องบวก 24 ชม. เพื่อไม่ให้เข้าใจผิดว่าเป็นเวลา 04:15 น. ของงวดใหม่ที่เพิ่งเปิด
        if (resultSince4AM < closeSince4AM) {
            resultSince4AM += 24 * 60;
        }

        // Check cooldown
        const lastSuccess = lastSyncSuccess.get(lottery.id);
        if (lastSuccess && (Date.now() - lastSuccess) < SUCCESS_COOLDOWN_MS) {
            continue;
        }

        const targetDates = new Set<string>();

        // 4a. เช็คงวดของวันหวยปัจจุบัน (lotteryDayStr)
        const isDueToday = !lottery.isOpen || (nowSince4AM >= resultSince4AM) || (nowSince4AM >= closeSince4AM);
        if (isDueToday && !resolvedTodayCache.has(`${lottery.id}_${lotteryDayStr}`)) {
            targetDates.add(lotteryDayStr);
        }

        // 4b. เช็คงวดค้างของเมื่อคืน (prevLotteryDayStr) ในช่วงเช้ามืด 04:00 - 05:59 น.
        //     สำหรับหวยดึก/ข้ามคืน (ปิดรับตั้งแต่ 20:00 น. เป็นต้นไป หรือผลออกดึก) เช่น ดาวโจนส์ ที่ผลออก 04:10-04:25 น.
        const isLateNightLottery = closeSince4AM >= 16 * 60 || resultSince4AM >= 16 * 60;
        if (isCarryOverWindow && isLateNightLottery && !resolvedTodayCache.has(`${lottery.id}_${prevLotteryDayStr}`)) {
            targetDates.add(prevLotteryDayStr);
        }

        if (targetDates.size > 0) {
            dueLotteryTargets.set(lottery.id, { lottery, targetDates });
        }
    }

    if (dueLotteryTargets.size === 0) {
        if (isVerbose) console.log(`[Auto Sync] No due lotteries (mapped: ${mappedLotteries.length}, all resolved/in cooldown or not yet due)`);
        return;
    }

    // 5. Pre-check: find which due lotteries actually have UNRESULTED rounds for their targetDates
    //    OPTIMIZED: single batch query instead of N sequential queries
    const dueSlugMap = new Map<string, typeof allLotteries[0]>();
    const LONG_COOLDOWN_MS = 60 * 60 * 1000; // 1 hour for already-resolved lotteries

    // BATCH query: fetch ALL unresulted rounds for all candidate due lotteries
    const dueLotteryIds = Array.from(dueLotteryTargets.keys());
    const activeRounds = await db.select().from(lotteryRounds)
        .where(
            and(
                inArray(lotteryRounds.lotteryId, dueLotteryIds),
                eq(lotteryRounds.resultAnnounced, false)
            )
        );

    // Build lookup: `${lotteryId}_${roundDateStr}` → round
    // แยกตามวันที่งวด (roundDate) เพื่อไม่ให้งวดใหม่ที่สร้างตอน 04:00 น. ไปเขียนทับงวดเมื่อคืนที่กำลังรอผลออก
    const roundByLotteryAndDate = new Map<string, typeof activeRounds[0]>();
    for (const round of activeRounds) {
        const roundDateStr = formatThailandDate(new Date(round.roundDate));
        roundByLotteryAndDate.set(`${round.lotteryId}_${roundDateStr}`, round);
    }

    for (const [lotteryId, { lottery, targetDates }] of Array.from(dueLotteryTargets.entries())) {
        let needsPolling = false;

        for (const targetDateStr of Array.from(targetDates)) {
            const cacheKey = `${lotteryId}_${targetDateStr}`;
            const round = roundByLotteryAndDate.get(cacheKey);

            if (!round) {
                // หากเป็นงวดของเมื่อคืน (prevLotteryDayStr) แล้วไม่มีงวดที่ resultAnnounced=false ค้างอยู่ใน DB
                // แปลว่างวดเมื่อคืนประกาศผลเสร็จไปแล้ว (หรือเมื่อวานหวยหยุด) → บันทึกลง cache เพื่อไม่ต้องเช็คซ้ำ
                if (targetDateStr === prevLotteryDayStr) {
                    resolvedTodayCache.add(cacheKey);
                }
                continue;
            }

            // JS truthiness check correctly handles both NULL and "" 
            if (round.top3Result || round.top2Result || round.bottom2Result || round.resultAnnounced) {
                // Already has results — cache permanently for this round date
                resolvedTodayCache.add(cacheKey);
                if (targetDateStr === lotteryDayStr) {
                    lastSyncSuccess.set(lottery.id, Date.now() - SUCCESS_COOLDOWN_MS + LONG_COOLDOWN_MS);
                }
                continue;
            }

            // This lottery genuinely needs results for targetDateStr
            needsPolling = true;
        }

        if (needsPolling) {
            dueSlugMap.set(lottery.externalSlug!, lottery);
        } else {
            // ไม่ต้องรอผลแล้ว (ออกผลแล้ว หรือแอดมินกรอกผลเอง) → ล้างตัวจับเวลา
            firstPollAttempt.delete(lotteryId);
        }
    }

    if (dueSlugMap.size === 0) {
        if (isVerbose) console.log(`[Auto Sync] All ${dueLotteryTargets.size} due lotteries already have results — skipping API call`);
        return;
    }

    if (isVerbose) {
        const pending = Array.from(dueSlugMap.values());
        console.log(`[Auto Sync] ${pending.length} lotteries actively need results: [${pending.map(l => `${l.name}(rt:${l.resultTime})`).join(", ")}]`);
    }

    const dueSlugs = Array.from(dueSlugMap.keys());
    if (dueSlugs.length > 0) {
        console.log(`[Auto Sync] 🔍 Polling API for ${dueSlugs.length} lotteries: [${dueSlugs.join(", ")}]`);
    }

    let allResults: any[] = [];
    try {
        let page = 1;
        let totalPages = 1;

        while (page <= totalPages) {
            const response = await fetch(`${apiBaseUrl}/results/latest?page=${page}&per_page=50`, {
                headers: { "x-api-key": apiKey },
                signal: AbortSignal.timeout(10000),
            });

            if (!response.ok) {
                if (response.status === 403) {
                  const errText = await response.text().catch(() => "");
                  try {
                    const errJson = JSON.parse(errText);
                    const details = errJson.details || {};
                    if (details.your_key_system === "smlot" || details.expected_system === "lottery") {
                      console.error(`[Auto Sync] ⛔ API 403: Key เป็นของเลขปิดรับ (SMLOT) แต่เรียกไป lottery endpoint — กรุณาใส่ Key lk_ ในหน้า API ผลหวย (Key sk_ ให้ใส่ในหน้า API เลขปิดรับแทน)`);
                      return;
                    }
                  } catch { /* JSON parse failed */ }
                  console.error(`[Auto Sync] API HTTP 403: ${errText.substring(0, 300)}`);
                } else {
                  console.error(`[Auto Sync] API HTTP ${response.status}`);
                }
                return;
            }

            const data = await response.json();
            if (data.status !== "success") {
                console.error(`[Auto Sync] API error: ${data.message}`);
                return;
            }

            allResults = allResults.concat(data.data || []);
            totalPages = data.meta?.total_pages || 1;
            page++;
        }
    } catch (error: any) {
        console.error(`[Auto Sync] Fetch error: ${error.message}`);
        return;
    }

    console.log(`[Auto Sync] API returned ${allResults.length} results`);

    // 6. Match API results → find rounds → process payouts
    //    Uses SAME approach as manual sync: use API draw_date to find rounds directly
    let synced = 0;
    // หวยที่ได้ผล/ยืนยันผลแล้วในรอบนี้ (ใช้แทนการเช็ค < 5 วินาที ซึ่งพลาดได้เมื่อสรุปบิลหลายหวยพร้อมกัน)
    const resolvedThisTick = new Set<string>();

    for (const result of allResults) {
        const lottery = dueSlugMap.get(result.lottery_type);
        if (!lottery) continue;

        const digit3 = result.results?.digit3 || "";
        const digit2 = result.results?.digit2 || "";
        const digit2Bottom = result.results?.digit2_bottom || "";

        if (!digit3 && !digit2 && !digit2Bottom) {
            // API returned this lottery record but results are not ready yet (Pending)
            // ACTION: DO NOT set long cooldown. Skip this lottery and let it retry in next tick (30s).
            console.log(`[Auto Sync] ⏳ "${lottery.name}" — Results not ready in API (Pending)`);
            continue;
        }

        // Use draw_date from API directly to find matching round
        // (SAME approach as manual sync which is proven to work)
        const apiDrawDate = result.draw_date; // "YYYY-MM-DD"
        const drawDate = new Date(apiDrawDate); // UTC midnight

        // Find round by exact date match (same as manual sync)
        let rounds = await db.select().from(lotteryRounds)
            .where(
                and(
                    eq(lotteryRounds.lotteryId, lottery.id),
                    eq(lotteryRounds.roundDate, drawDate),
                )
            );

        // Fallback: try date range if exact match fails (timezone edge case)
        if (rounds.length === 0) {
            const dayStart = new Date(drawDate.getTime());
            const dayEnd = new Date(drawDate.getTime() + 24 * 60 * 60 * 1000);
            rounds = await db.select().from(lotteryRounds)
                .where(
                    and(
                        eq(lotteryRounds.lotteryId, lottery.id),
                        gte(lotteryRounds.roundDate, dayStart),
                        lt(lotteryRounds.roundDate, dayEnd),
                    )
                );
            if (rounds.length > 0) {
                console.log(`[Auto Sync] 🔧 Found round for "${lottery.name}" via date range fallback (API draw_date=${apiDrawDate}, roundDate=${rounds[0].roundDate})`);
            }
        }

        if (rounds.length === 0) {
            if (isVerbose) console.log(`[Auto Sync] ⚠️ No round found for "${lottery.name}" on draw_date=${apiDrawDate}`);
            continue;
        }

        const round = rounds[0];
        const roundCacheKey = `${lottery.id}_${apiDrawDate}`;
        const isTargetRound = dueLotteryTargets.get(lottery.id)?.targetDates.has(apiDrawDate) ?? (lotteryDayStr === apiDrawDate);

        // Skip if result already exists (same check as manual sync)
        if (round.top3Result || round.top2Result || round.bottom2Result) {
            resolvedTodayCache.add(roundCacheKey);
            if (isTargetRound) {
                // Target round already has results — cooldown
                lastSyncSuccess.set(lottery.id, Date.now());
                firstPollAttempt.delete(lottery.id);
                resolvedThisTick.add(lottery.id);
            } else {
                // API returned an older round's result while our target round is still pending
                console.log(`[Auto Sync] ⏳ "${lottery.name}" — API returned old result (${apiDrawDate}). Still waiting for pending round.`);
            }
            continue;
        }

        // Skip if already announced via other means
        if (round.resultAnnounced) {
            resolvedTodayCache.add(roundCacheKey);
            if (isTargetRound) {
                lastSyncSuccess.set(lottery.id, Date.now());
                firstPollAttempt.delete(lottery.id);
                resolvedThisTick.add(lottery.id);
            }
            continue;
        }

        // Process results through the standard payout pipeline
        try {
            await processRoundResults({
                roundId: round.id,
                roundKey: round.roundKey,
                top3Result: digit3,
                top2Result: digit2,
                bottom2Result: digit2Bottom,
                source: "auto-api-sync",
            });

            // Mark this specific round date as synced (cooldown + cache)
            resolvedTodayCache.add(roundCacheKey);
            lastSyncSuccess.set(lottery.id, Date.now());
            firstPollAttempt.delete(lottery.id);
            resolvedThisTick.add(lottery.id);
            synced++;

            console.log(`[Auto Sync] ✅ ${lottery.name} (${lottery.externalSlug}): ${digit3}/${digit2}/${digit2Bottom} [draw_date=${apiDrawDate}]`);
        } catch (e: any) {
            console.error(`[Auto Sync] ❌ Error processing ${lottery.name}: ${e.message}`);
            try {
                await db.update(lotteryRounds)
                    .set({
                        autoSyncLastAttemptAt: new Date(),
                        autoSyncLastError: e.message,
                    })
                    .where(eq(lotteryRounds.id, round.id));
            } catch { /* ignore */ }
        }
    }

    // 8. Handle lotteries that are due but got NO results from API
    //    If polling for 60 minutes without results → long cooldown (1 hour)
    for (const [slug, lottery] of Array.from(dueSlugMap.entries())) {
        // Skip lotteries that were successfully synced/resolved in this tick
        // (ไม่ขึ้นกับเวลาที่ใช้สรุปบิล — เดิมเช็ค < 5 วินาที ทำให้หวยที่สรุปพร้อมกันหลายตัวไม่ถูกล้างเวลา)
        if (resolvedThisTick.has(lottery.id)) {
            firstPollAttempt.delete(lottery.id);
            continue;
        }

        // Track when we first started polling this lottery
        // กันพลาด: ถ้าเป็นค่าที่ค้างมาจากวันหวยก่อนหน้า ให้เริ่มนับใหม่ ห้ามนำมาตัดสินพักหวย
        const pollInfo = firstPollAttempt.get(lottery.id);
        if (!pollInfo || pollInfo.lotteryDay !== lotteryDayStr) {
            firstPollAttempt.set(lottery.id, { startedAt: Date.now(), lotteryDay: lotteryDayStr });
            continue;
        }

        const pollDuration = Date.now() - pollInfo.startedAt;

        if (pollDuration >= MAX_POLL_DURATION_MS) {
            // Been polling for 60+ minutes with no result → give up, long cooldown
            console.log(`[Auto Sync] ⏰ "${lottery.name}" — no results after ${Math.round(pollDuration / 60000)} min polling → cooldown 1 hour`);
            lastSyncSuccess.set(lottery.id, Date.now() - SUCCESS_COOLDOWN_MS + NO_RESULT_COOLDOWN_MS);
            firstPollAttempt.delete(lottery.id);
        }
    }

    if (synced > 0) {
        console.log(`[Auto Sync] Done: ${synced} lottery results synced`);
    }
}
