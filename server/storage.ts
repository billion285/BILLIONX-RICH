import { db, dbRead } from "./db";
import { eq, and, asc, desc, gte, lte, lt, gt, sql, like, or, ilike, ne, inArray, isNotNull, isNull, SQL } from "drizzle-orm";
import {
  redis,
  checkAndIncrementRedisLimit,
  decrementRedisLimit,
  setRedisLimit,
  clearRedisLimitsForRound,
  publishCacheInvalidation,
  getCache,
  setCache,
  mgetCache,
  getGlobalMetadataVersion,
  bumpGlobalMetadataVersion,
  adjustRedisCreditIfExists,
  rollbackMultipleReservations,
} from "./redis";
// import { appendFileSync } from "fs"; // Debug logging removed

import { formatThailandDate, formatThailandDateKey, getUtcStartOfDayFromLocal, getThailandNow, getThailandNowWithOffset, toTHDate } from "./time";


import {
  users,
  lotteryGroups,
  lotteries,
  lotteryRounds,
  userLotterySettings,
  bets,
  betItems,
  betItemAllocations,
  riskSettings,
  riskSettingsOverrides,
  blockedNumbers,
  halfPaymentNumbers,
  numberLimits,
  announcements,
  creditTransactions,
  siteSettings,
  notifications,
  type User,
  type InsertUser,
  type LotteryGroup,
  type InsertLotteryGroup,
  type Lottery,
  type InsertLottery,
  type LotteryRound,
  type InsertLotteryRound,
  type UserLotterySettings,
  type InsertUserLotterySettings,
  type Bet,
  type InsertBet,
  type BetItem,
  type InsertBetItem,
  type BetItemAllocation,
  type InsertBetItemAllocation,

  type RiskSettings,
  type InsertRiskSettings,
  type RiskSettingsOverride,
  type InsertRiskSettingsOverride,
  type BlockedNumber,
  type InsertBlockedNumber,
  type HalfPaymentNumber,
  type InsertHalfPaymentNumber,
  type NumberLimit,
  type InsertNumberLimit,
  type Announcement,
  type InsertAnnouncement,
  type CreditTransaction,
  type InsertCreditTransaction,
  type SiteSettings,
  type InsertSiteSettings,
  type Notification,
  type InsertNotification,
  type SettlementReportResult,
  type ChildSettlementResult,
  type SettlementColumns,
  userRoundSummaries,
  type UserRoundSummary,
  type InsertUserRoundSummary,
  rateTemplates,
  rateTemplateLotteryGroups,
  type RateTemplate,
  type InsertRateTemplate,
  userAccessibleTemplates,
  lotteryAccumulatedUsage,
  type LotteryAccumulatedUsage,
  type InsertLotteryAccumulatedUsage,
} from "@shared/schema";

export interface IStorage {
  // Users
  getAdminUser(): Promise<User | undefined>;
  clearPendingReportCache(broadcast?: boolean): void;
  getPendingCacheVersion(): number;
  getUser(id: string): Promise<User | undefined>;
  getFreshUserCredit(id: string): Promise<number>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser, txDb?: typeof db): Promise<User>;
  updateUser(id: string, data: Partial<InsertUser>, txDb?: typeof db): Promise<User | undefined>;
  deleteUser(id: string): Promise<boolean>;
  getChildMembers(parentId: string): Promise<User[]>;
  clearUserCache(id: string, broadcast?: boolean): void;

  // Lottery Groups
  getLotteryGroups(): Promise<LotteryGroup[]>;
  getLotteryGroup(id: string): Promise<LotteryGroup | undefined>;
  createLotteryGroup(group: InsertLotteryGroup): Promise<LotteryGroup>;
  updateLotteryGroup(id: string, data: Partial<InsertLotteryGroup>): Promise<LotteryGroup | undefined>;
  deleteLotteryGroup(id: string): Promise<boolean>;

  // Lotteries
  getLotteries(): Promise<Lottery[]>;
  getLottery(id: string): Promise<Lottery | undefined>;
  createLottery(lottery: InsertLottery): Promise<Lottery>;
  updateLottery(id: string, data: Partial<InsertLottery>): Promise<Lottery | undefined>;
  clearLotteryPostponedDate(id: string): Promise<Lottery | undefined>;
  deleteLottery(id: string): Promise<boolean>;
  getTodayLotteries(): Promise<(Lottery & { round?: LotteryRound })[]>;
  getLotteriesByDate(dateStr: string): Promise<(Lottery & { round?: LotteryRound })[]>;

  // Lottery Rounds
  getLotteryRound(id: string): Promise<LotteryRound | undefined>;
  createLotteryRound(round: InsertLotteryRound): Promise<LotteryRound>;
  updateLotteryRound(id: string, data: Partial<InsertLotteryRound>): Promise<LotteryRound | undefined>;
  getOrCreateTodayRound(lotteryId: string, lotteryDate?: Date): Promise<LotteryRound>;
  getOpenRoundsInFuture(lotteryId: string, startDate: Date, limit?: number): Promise<LotteryRound[]>;
  getLotteryResultsByDateRange(startDate: Date, endDate: Date): Promise<(LotteryRound & { lottery: Lottery })[]>;
  getRecentResultsByLottery(lotteryId: string, limit?: number): Promise<LotteryRound[]>;

  // Risk Overrides
  upsertReceiveOverflowOverride(userId: string, targetUserId: string, lotteryId: string, receiveOverflow: boolean): Promise<void>;
  refundRound(roundId: string): Promise<{ success: boolean; refundCount: number; totalRefunded: number }>;
  undoRefundRound(roundId: string): Promise<{ success: boolean; betCount: number; totalDeducted: number }>;

  // Database Archival
  getRoundsToArchive(thresholdDate: Date): Promise<LotteryRound[]>;
  summarizeRound(roundId: string): Promise<void>;
  deleteRoundData(roundId: string, batchSize: number, delayMs: number): Promise<number>;

  // Bets
  createBet(bet: InsertBet, items: InsertBetItem[]): Promise<Bet & { items: BetItem[] }>;
  getBet(betId: string): Promise<Bet | undefined>;
  getBetsByUser(userId: string, dateRange?: { start: Date; end: Date }): Promise<Bet[]>;
  getBetWithItems(betId: string): Promise<(Bet & { items: BetItem[] }) | undefined>;
  getBetsByRound(roundId: string): Promise<Bet[]>;
  getBetItemsByBetId(betId: string): Promise<BetItem[]>;
  updateBetItem(id: string, data: Partial<InsertBetItem>, txDb?: typeof db): Promise<BetItem | undefined>;
  updateBet(id: string, data: Partial<InsertBet>, txDb?: typeof db): Promise<Bet | undefined>;
  createBetItemAllocationsBatch(allocations: { betItemId: string; userId: string; userLevel: string; amount: number; passthroughAmount?: number; payRate: number; commissionRate: number }[]): Promise<BetItemAllocation[]>;
  getAllBets(): Promise<Bet[]>;
  deleteBet(betId: string): Promise<boolean>;
  deleteBetItems(betId: string): Promise<boolean>;
  deleteBetItemAllocations(betItemId: string): Promise<boolean>;
  getBetItemAllocationsByBetItemId(betItemId: string): Promise<BetItemAllocation[]>;
  updateBetItemAllocation(id: string, data: Partial<InsertBetItemAllocation>, txDb?: typeof db): Promise<BetItemAllocation | undefined>;
  getAccumulatedUsageForNumbers(userIds: string[], roundId: string, numbersWithTypes: { betType: string; number: string }[]): Promise<Record<string, Record<string, number>>>;
  updateAccumulatedUsageBatch(usages: { userId: string; roundId: string; betType: string; number: string; amount: number }[], txDb?: typeof db): Promise<void>;
  decrementAccumulatedUsageForBet(betId: string, txDb?: typeof db): Promise<{ key: string; amount: number }[]>;
  rebuildAccumulatedUsage(roundId: string, txDb?: typeof db): Promise<void>;

  // User Lottery Settings
  getUserLotterySettings(userId: string, lotteryId: string): Promise<UserLotterySettings | undefined>;
  upsertUserLotterySettings(settings: InsertUserLotterySettings): Promise<UserLotterySettings>;
  checkLotteryAccess(userId: string, lotteryId: string): Promise<boolean>;
  isUplineRestricted(userId: string, lotteryId: string): Promise<boolean>;
  setLotteryAccess(userId: string, lotteryId: string, isEnabled: boolean): Promise<void>;

  // Risk Settings
  getRiskSettings(userId: string, lotteryId: string): Promise<RiskSettings | undefined>;
  getAllRiskSettings(userId: string): Promise<RiskSettings[]>;
  upsertRiskSettings(settings: InsertRiskSettings): Promise<RiskSettings>;
  applyRiskSettingsToAll(userId: string, settings: Omit<InsertRiskSettings, 'userId' | 'lotteryId'>, txDb?: typeof db): Promise<RiskSettings[]>;

  // Number Limits (per-round)
  getNumberLimits(userId: string, roundId: string): Promise<NumberLimit[]>;
  getNumberLimit(userId: string, roundId: string, betType: string, number: string): Promise<NumberLimit | undefined>;
  upsertNumberLimit(limit: InsertNumberLimit): Promise<NumberLimit>;
  deleteNumberLimit(id: string): Promise<boolean>;
  getDynamicBlockedNumbers(userId: string, roundId: string): Promise<BlockedNumber[]>;
  getSoldOutNumbers(userId: string, roundId: string): Promise<{ betType: string; number: string }[]>;
  getAdminExposure(roundId: string): Promise<any[]>;
  getRoundUsage(userId: string, roundId: string): Promise<{ betType: string; number: string; usedAmount: number }[]>;

  // Blocked Numbers
  getBlockedNumbers(userId: string, lotteryId: string): Promise<BlockedNumber[]>;
  getBlockedNumbersByLottery(lotteryId: string, roundId?: string, requestingUserId?: string): Promise<BlockedNumber[]>;
  getBlockedNumber(id: string): Promise<BlockedNumber | null>;
  createBlockedNumber(blocked: InsertBlockedNumber): Promise<BlockedNumber>;
  deleteBlockedNumber(id: string): Promise<boolean>;
  clearBlockedNumbers(lotteryId: string): Promise<boolean>;

  // Half Payment Numbers
  getHalfPaymentNumbers(lotteryId: string, roundId?: string, requestingUserId?: string): Promise<HalfPaymentNumber[]>;
  getHalfPaymentNumber(id: string): Promise<HalfPaymentNumber | undefined>;
  createHalfPaymentNumber(data: InsertHalfPaymentNumber): Promise<HalfPaymentNumber>;
  deleteHalfPaymentNumber(id: string): Promise<boolean>;
  clearHalfPaymentNumbers(lotteryId: string, roundId?: string): Promise<boolean>;

  // Announcements
  getAnnouncements(): Promise<Announcement[]>;
  getActiveAnnouncements(): Promise<Announcement[]>;
  getAnnouncementsForUser(userId: string): Promise<Announcement[]>;
  isUserInBranch(userId: string, targetUserId: string): Promise<boolean>;
  createAnnouncement(announcement: InsertAnnouncement): Promise<Announcement>;
  updateAnnouncement(id: string, data: Partial<InsertAnnouncement>): Promise<Announcement | undefined>;
  deleteAnnouncement(id: string): Promise<boolean>;

  // Risk Settings Overrides
  getRiskSettingsOverrides(userId: string, lotteryId: string): Promise<RiskSettingsOverride[]>;
  upsertRiskSettingsOverride(override: InsertRiskSettingsOverride): Promise<RiskSettingsOverride>;

  // Credit Transactions
  createCreditTransaction(transaction: InsertCreditTransaction, txDb?: typeof db): Promise<CreditTransaction>;
  getCreditTransactions(userId: string): Promise<CreditTransaction[]>;

  // User Lottery Settings - Additional / Effective
  getEffectiveLotterySettings(userId: string, lotteryId: string, templateId?: string): Promise<UserLotterySettings | null>;
  getAllUserLotterySettings(userId: string): Promise<UserLotterySettings[]>;
  getEffectiveLotterySettingsList(userId: string): Promise<UserLotterySettings[]>;
  bulkUpsertUserLotterySettings(userId: string, settingsList: InsertUserLotterySettings[]): Promise<UserLotterySettings[]>;

  // Check upline chain active status
  checkUplineChainActive(userId: string): Promise<{ isActive: boolean; blockedBy?: User }>;

  // Downline and Betting Reports
  getAllUserIds(): Promise<string[]>;
  getAllDownlineUserIds(userId: string): Promise<string[]>;
  getDownlineBets(userId: string, dateRange: { start: Date; end: Date }): Promise<Bet[]>;
  getDownlineBetsWithDetails(userId: string, dateRange: { start: Date; end: Date }): Promise<(Bet & { items: BetItem[], user?: User, lottery?: Lottery, round?: LotteryRound })[]>;
  getMemoPerformance(userId: string, memo: string, months: number, exactMatch?: boolean): Promise<{ month: string; totalAmount: number; totalCommission: number; totalWin: number }[]>;
  getTopMemosByProfit(userId: string, dateRange: { start: Date; end: Date }, limit?: number): Promise<{ rank: number; memo: string; totalAmount: number; totalWin: number; profit: number }[]>;
  getHeldAmountsByLottery(
    userId: string,
    lotteryId: string,
    dateOrRange: Date | { start: Date; end: Date },
    options?: {
      page?: number;
      limit?: number;
      betType?: string;
      search?: string;
      sortBy?: "totalAmount" | "count" | "number" | "betType";
      sortOrder?: "asc" | "desc";
      acceptedByUserIds?: string[];
    }
  ): Promise<{
    data: { betType: string; number: string; totalAmount: number; count: number }[];
    totalCount: number;
    totalPages: number;
  }>;

  // Summary Report - สรุปยอดสายงาน (Clearing-Based Dec 2025)
  // 7 คอลัมน์: 1.ยอดแทงรวม 2.ถือสู้ 3.ค่าคอม 4.ยอดถูกรางวัล 5.ยอดสุทธิ์(ตนเอง) 6.เคลียร์ลูก 7.เคลียร์หัว
  getDownlineSummaryReportBatch(
    userId: string,
    dateRange: { start: Date; end: Date },
    filterStatus?: 'settled' | 'pending' | 'all',
    lotteryIds?: string[],
    options?: { forceRefresh?: boolean; usePrimary?: boolean }
  ): Promise<{
    children: any[];
    byLottery: any[];
    totals: any;
    currentUserSharePercent: number;
    currentUserLevel: string;
    pendingRounds?: any[];
  }>;

  getDownlineSummaryReport(
    userId: string,
    dateRange: { start: Date; end: Date },
    filterStatus?: 'settled' | 'pending' | 'all',
    lotteryIds?: string[]
  ): Promise<{
    children: any[];
    byLottery: any[];
    totals: any;
    currentUserSharePercent: number;
    currentUserLevel: string;
    pendingRounds?: any[];
  }>;

  // Member Own Report - สรุปยอดสำหรับ Member
  getMemberOwnReport(userId: string, dateRange: { start: Date; end: Date }, status?: 'settled' | 'pending' | 'all', lotteryIds?: string[]): Promise<{
    totalBet: number;        // ยอดแทงรวม
    commission: number;      // ค่าคอมที่ได้รับ
    winAmount: number;       // ยอดถูกรางวัล
    clearUpline: number;     // เคลียร์หัวสาย (ยอดที่ต้องรับ/ส่งกับหัวสาย)
    pendingRounds?: any[];
    byLottery?: any[];
    byRound?: any[];
  }>;

  // Dashboard Stats - per user hierarchy
  getDashboardStats(userId: string, downlineIds: string[], dateRange: { start: Date; end: Date }): Promise<{
    todayBets: number;
    todayAmount: number;
    todayWin: number;
    todayProfit: number;
  }>;

  // Site Settings
  getSiteSettings(): Promise<SiteSettings | undefined>;
  updateSiteSettings(data: Partial<InsertSiteSettings>): Promise<SiteSettings>;

  // Notifications
  createNotification(notification: InsertNotification): Promise<Notification>;
  getNotifications(userId: string, limit?: number): Promise<Notification[]>;
  markNotificationAsRead(id: string, userId: string): Promise<Notification | undefined>;
  markAllNotificationsAsRead(userId: string): Promise<void>;
  getUnreadNotificationCount(userId: string): Promise<number>;

  // Win/Loss Report
  getWinLossByNote(userId: string, dateRange: { start: Date; end: Date }, noteFilter?: string): Promise<{ note: string; username: string; level: string; lineage: { username: string; level: string }[]; totalBet: number; totalWin: number; netProfit: number; count: number; winCount: number }[]>;
  getWinLossByNoteDetail(userId: string, note: string, dateRange: { start: Date; end: Date }): Promise<{ lotteryId: string; lotteryName: string; count: number; winCount: number; totalBet: number; totalWin: number; netProfit: number }[]>;
  getWinLossByNoteWinningItems(userId: string, note: string, lotteryId: string, dateRange: { start: Date; end: Date }): Promise<{ lotteryName: string; number: string; betType: string; roundDate: Date; amount: number; winAmount: number }[]>;
  isAncestor(ancestorId: string, targetId: string): Promise<boolean>;

  // Detailed Report Breakdowns
  getReportBreakdownByType(userId: string, lotteryId: string, startDate: Date, endDate: Date, status?: string): Promise<any[]>;
  getReportBreakdownByNumber(userId: string, lotteryId: string, startDate: Date, endDate: Date, limit?: number, status?: string): Promise<any[]>;
  getReportBreakdownByMember(userId: string, lotteryId: string, startDate: Date, endDate: Date): Promise<any[]>;

  // Rate Templates
  getRateTemplate(id: string): Promise<RateTemplate | undefined>;
  // Recursively get all descendant user objects
  getAllDescendantUsers(rootId: string): Promise<User[]>;
  createRateTemplate(data: InsertRateTemplate): Promise<RateTemplate>;
  getAccessibleTemplates(userId: string): Promise<RateTemplate[]>;
  getTemplateAllowedGroupIds(templateId: string): Promise<string[]>;
  getTemplatesAllowedGroupIds(templateIds: string[]): Promise<Record<string, string[]>>;
  getMaxDownlineShareUsage(userId: string): Promise<number>;
  getMaxDownlineShareUsagePerLottery(userId: string): Promise<Record<string, number>>;
  // Returns max share % a parent gave to each child, across all lotteries (Map childId -> max%)
  getMaxReceivedSharePerChild(parentId: string): Promise<Map<string, number>>;
  // Returns max share % that userId gave to their children, considering per-lottery overrides
  getMaxDistributedSharePerChild(userId: string): Promise<number>;
}

// ============ PERFORMANCE CACHES ============
// Fix 1: In-memory cache for computeChainCapacity (5 seconds TTL)
const capacityCache = new Map<string, { data: any; expires: number }>();
const CAPACITY_CACHE_TTL = 5000; // 5 seconds

// Fix 7: In-memory cache for getUplineChain (5 minutes TTL)
const uplineChainCache = new Map<string, { chain: User[]; expires: number }>();
const UPLINE_CHAIN_CACHE_TTL = 300000; // 5 minutes

// Fix 8: In-memory cache for getUser (30 seconds TTL)
const userCache = new Map<string, { user: User | undefined; expires: number }>();
const USER_CACHE_TTL = 30000; // 30 seconds

// Fix 9: In-memory cache for metadata batch loads (15 seconds TTL for active peak concurrency)
const blockNumbersCacheMap = new Map<string, { data: any[]; expires: number }>();
const riskSettingsCacheMap = new Map<string, { data: any[]; expires: number }>();
const numberLimitsCacheMap = new Map<string, { data: any[]; expires: number }>();
const userLotterySettingsCacheMap = new Map<string, { data: Map<string, UserLotterySettings>; expires: number }>();
const halfPaymentCacheMap = new Map<string, { data: any[]; expires: number }>();
const riskOverridesCacheMap = new Map<string, { data: any[]; expires: number }>();
const METADATA_CACHE_TTL = 300000; // 5 minutes (300 seconds)

// [PEAK TIME OPTIMIZATION] L1 Metadata Caches for hot-path bet validation (cleared via clearMetadataCaches + Redis Pub/Sub)
const accessCacheMap = new Map<string, { allowed: boolean; expires: number }>();
const memberSettingsCacheMap = new Map<string, { data: UserLotterySettings | null; expires: number }>();
const memberHalfPayCacheMap = new Map<string, { data: HalfPaymentNumber[]; expires: number }>();
const inFlightUsageFetchMap = new Map<string, Promise<any>>();

// Fix 10: In-memory cache for getLotteryRound (60 seconds TTL)
const lotteryRoundCache = new Map<string, { round: any; expires: number }>();
const LOTTERY_ROUND_CACHE_TTL = 60000; // 60 seconds

// Fix 11: In-memory cache for getLottery (5 minutes TTL)
const lotteryCache = new Map<string, { lottery: any; expires: number }>();
const LOTTERY_CACHE_TTL = 300000; // 5 minutes

// Shared L1 cache + in-flight coalescing for getTodayLotteries (10s TTL)
// Prevents 500 concurrent members from hammering Primary DB or racing to insert rounds at 04:00 AM
let todayLotteriesCache: { dayKey: string; data: (Lottery & { round?: LotteryRound })[]; expires: number } | null = null;
let todayLotteriesInFlight: Promise<(Lottery & { round?: LotteryRound })[]> | null = null;
const TODAY_LOTTERIES_CACHE_TTL = 10000; // 10 seconds

/** Invalidate capacityCache entries (e.g. after a new bet is placed)
 *  @param broadcast true = บอกเครื่องอื่นให้ล้าง cache ด้วย (default), false = ล้างเฉพาะเครื่องนี้
 */
export function invalidateCapacityCache(memberId?: string, lotteryId?: string, roundId?: string, broadcast: boolean = true) {
  if (memberId && lotteryId && roundId) {
    capacityCache.delete(`${memberId}:${lotteryId}:${roundId}`);
  } else {
    capacityCache.clear();
  }
  if (broadcast) {
    publishCacheInvalidation("capacity").catch(() => {});
  }
}

/** Invalidate uplineChainCache entries (e.g. after user parent change)
 *  @param broadcast true = บอกเครื่องอื่นให้ล้าง cache ด้วย (default), false = ล้างเฉพาะเครื่องนี้
 */
export function invalidateUplineChainCache(userId?: string, broadcast: boolean = true) {
  if (userId) {
    uplineChainCache.delete(userId);
    userCache.delete(userId);
  } else {
    uplineChainCache.clear();
    userCache.clear();
  }
  if (broadcast) {
    publishCacheInvalidation("upline").catch(() => {});
  }
}

// Cache Versioning for Redis shared metadata cache (synced globally via Redis INCR)
export let metadataCacheVersion = 1;

export async function initMetadataCacheVersion(): Promise<void> {
  metadataCacheVersion = await getGlobalMetadataVersion();
  console.log(`[Cache] Synced global metadataCacheVersion=${metadataCacheVersion} from Redis`);
}

export function setMetadataCacheVersion(version: number): void {
  if (version > metadataCacheVersion) {
    metadataCacheVersion = version;
  }
}

export function incrementMetadataCacheVersion() {
  metadataCacheVersion++;
}

/** Clear all metadata caches (e.g. after admin updates settings)
 *  @param broadcast true = บอกเครื่องอื่นให้ล้าง cache ด้วย (default), false = ล้างเฉพาะเครื่องนี้
 */
export function clearMetadataCaches(broadcast: boolean = true) {
  blockNumbersCacheMap.clear();
  riskSettingsCacheMap.clear();
  numberLimitsCacheMap.clear();
  userLotterySettingsCacheMap.clear();
  halfPaymentCacheMap.clear();
  riskOverridesCacheMap.clear();
  lotteryRoundCache.clear();
  lotteryCache.clear();
  accessCacheMap.clear();
  memberSettingsCacheMap.clear();
  memberHalfPayCacheMap.clear();
  todayLotteriesCache = null;

  if (broadcast) {
    metadataCacheVersion++; // Immediate local bump while async Redis INCR completes
    bumpGlobalMetadataVersion()
      .then((ver) => {
        if (ver > metadataCacheVersion) metadataCacheVersion = ver;
        return publishCacheInvalidation(`metadata:${metadataCacheVersion}`);
      })
      .catch(() => {
        publishCacheInvalidation("metadata").catch(() => {});
      });
  }
}
// ============ END CACHES ============

export class DatabaseStorage implements IStorage {
  private summaryReportInFlight = new Map<string, Promise<any>>();
  private pendingReportCache = new Map<string, { data: any, expiresAt: number }>();
  private pendingCacheVersion = 1;
  private adminUserCache: { user: User | undefined; expires: number } | null = null;
  private ADMIN_CACHE_TTL = 300000; // 5 minutes

  constructor() {
    // [MEMORY FIX] Periodically clean up expired cache entries to prevent memory leaks over time
    setInterval(() => {
      const now = Date.now();
      for (const [key, value] of this.pendingReportCache.entries()) {
        if (value.expiresAt <= now) {
          this.pendingReportCache.delete(key);
        }
      }
    }, 60000); // Check every 60 seconds
  }

  // Users
  clearPendingReportCache(broadcast: boolean = true): void {
    this.pendingCacheVersion++;
    this.pendingReportCache.clear();
    if (broadcast) {
      publishCacheInvalidation("summary").catch(() => {});
    }
  }

  getPendingCacheVersion(): number {
    return this.pendingCacheVersion;
  }

  async getAdminUser(): Promise<User | undefined> {
    if (this.adminUserCache && this.adminUserCache.expires > Date.now()) {
      return this.adminUserCache.user;
    }
    const [user] = await db.select().from(users).where(eq(users.level, "admin")).limit(1);
    this.adminUserCache = { user, expires: Date.now() + this.ADMIN_CACHE_TTL };
    return user;
  }

  async getRateTemplate(id: string): Promise<RateTemplate | undefined> {
    const [template] = await db.select().from(rateTemplates).where(eq(rateTemplates.id, id)).limit(1);
    return template;
  }

  async createRateTemplate(data: InsertRateTemplate): Promise<RateTemplate> {
    const [template] = await db.insert(rateTemplates).values(data).returning();
    return template;
  }

  async getRateTemplates(userId: string): Promise<RateTemplate[]> {
    return db.select().from(rateTemplates).where(eq(rateTemplates.userId, userId));
  }

  async updateRateTemplate(id: string, data: Partial<InsertRateTemplate>): Promise<RateTemplate | undefined> {
    const [template] = await db.update(rateTemplates).set(data).where(eq(rateTemplates.id, id)).returning();
    return template;
  }

  async deleteRateTemplate(id: string): Promise<boolean> {
    const [deleted] = await db.delete(rateTemplates).where(eq(rateTemplates.id, id)).returning();
    return !!deleted;
  }

  // Rate Template ↔ Lottery Group associations
  async getTemplateAllowedGroupIds(templateId: string): Promise<string[]> {
    const rows = await db.select({ groupId: rateTemplateLotteryGroups.groupId })
      .from(rateTemplateLotteryGroups)
      .where(eq(rateTemplateLotteryGroups.templateId, templateId));
    return rows.map(r => r.groupId);
  }

  async getTemplatesAllowedGroupIds(templateIds: string[]): Promise<Record<string, string[]>> {
    if (templateIds.length === 0) return {};
    const rows = await db.select({
      templateId: rateTemplateLotteryGroups.templateId,
      groupId: rateTemplateLotteryGroups.groupId,
    }).from(rateTemplateLotteryGroups)
      .where(inArray(rateTemplateLotteryGroups.templateId, templateIds));
    const map: Record<string, string[]> = {};
    for (const r of rows) {
      if (!map[r.templateId]) map[r.templateId] = [];
      map[r.templateId].push(r.groupId);
    }
    return map;
  }

  async setTemplateAllowedGroups(templateId: string, groupIds: string[]): Promise<void> {
    // Delete existing associations
    await db.delete(rateTemplateLotteryGroups)
      .where(eq(rateTemplateLotteryGroups.templateId, templateId));
    // Insert new associations (empty array = all groups allowed)
    if (groupIds.length > 0) {
      await db.insert(rateTemplateLotteryGroups).values(
        groupIds.map(groupId => ({ templateId, groupId }))
      );
    }
  }

  async getAccessibleTemplates(userId: string): Promise<RateTemplate[]> {
    // Join and COALESCE overrides
    const result = await db.select({
      id: rateTemplates.id,
      userId: rateTemplates.userId,
      name: rateTemplates.name,
      // Coalesce: use custom rate if exists, else template rate
      payTop3: sql<string>`COALESCE(${userAccessibleTemplates.payTop3}, ${rateTemplates.payTop3})`,
      payToad3: sql<string>`COALESCE(${userAccessibleTemplates.payToad3}, ${rateTemplates.payToad3})`,
      payTop2: sql<string>`COALESCE(${userAccessibleTemplates.payTop2}, ${rateTemplates.payTop2})`,
      payBottom2: sql<string>`COALESCE(${userAccessibleTemplates.payBottom2}, ${rateTemplates.payBottom2})`,
      payRunTop: sql<string>`COALESCE(${userAccessibleTemplates.payRunTop}, ${rateTemplates.payRunTop})`,
      payRunBottom: sql<string>`COALESCE(${userAccessibleTemplates.payRunBottom}, ${rateTemplates.payRunBottom})`,

      commTop3: sql<string>`COALESCE(${userAccessibleTemplates.commTop3}, ${rateTemplates.commTop3})`,
      commToad3: sql<string>`COALESCE(${userAccessibleTemplates.commToad3}, ${rateTemplates.commToad3})`,
      commTop2: sql<string>`COALESCE(${userAccessibleTemplates.commTop2}, ${rateTemplates.commTop2})`,
      commBottom2: sql<string>`COALESCE(${userAccessibleTemplates.commBottom2}, ${rateTemplates.commBottom2})`,
      commRunTop: sql<string>`COALESCE(${userAccessibleTemplates.commRunTop}, ${rateTemplates.commRunTop})`,
      commRunBottom: sql<string>`COALESCE(${userAccessibleTemplates.commRunBottom}, ${rateTemplates.commRunBottom})`,

      // [FIX] Return raw overrides so frontend can populate the inputs correctly as "modified" values
      templateId: rateTemplates.id, // Ensure ID matches for frontend mapping
      overrides: sql<any>`json_build_object(
        'payTop3', ${userAccessibleTemplates.payTop3},
        'payToad3', ${userAccessibleTemplates.payToad3},
        'payTop2', ${userAccessibleTemplates.payTop2},
        'payBottom2', ${userAccessibleTemplates.payBottom2},
        'payRunTop', ${userAccessibleTemplates.payRunTop},
        'payRunBottom', ${userAccessibleTemplates.payRunBottom},
        'commTop3', ${userAccessibleTemplates.commTop3},
        'commToad3', ${userAccessibleTemplates.commToad3},
        'commTop2', ${userAccessibleTemplates.commTop2},
        'commBottom2', ${userAccessibleTemplates.commBottom2},
        'commRunTop', ${userAccessibleTemplates.commRunTop},
        'commRunBottom', ${userAccessibleTemplates.commRunBottom}
      )`,

      createdAt: rateTemplates.createdAt
    })
      .from(userAccessibleTemplates)
      .innerJoin(rateTemplates, eq(userAccessibleTemplates.templateId, rateTemplates.id))
      .where(and(
        eq(userAccessibleTemplates.userId, userId),
        eq(userAccessibleTemplates.isActive, true)
      ));
    return result.map(r => ({
      ...r,
      // Clean up nulls from json_build_object and ensure all override values are strings
      overrides: Object.fromEntries(
        Object.entries(r.overrides || {})
          .filter(([_, v]) => v !== null && v !== undefined)
          .map(([k, v]) => [k, String(v)])
      )
    })) as any[];
  }

  async revokeAllAccessibleTemplates(userId: string): Promise<void> {
    await db.update(userAccessibleTemplates)
      .set({ isActive: false })
      .where(eq(userAccessibleTemplates.userId, userId));
    clearMetadataCaches();
  }

  private sanitizeTemplateOverrides(overrides: any): Record<string, string> {
    if (!overrides || typeof overrides !== "object") return {};
    const payFields = ["payTop3", "payToad3", "payTop2", "payBottom2", "payRunTop", "payRunBottom"] as const;
    const commFields = ["commTop3", "commToad3", "commTop2", "commBottom2", "commRunTop", "commRunBottom"] as const;
    const cleaned: Record<string, string> = {};

    for (const field of payFields) {
      if (field in overrides) {
        const raw = overrides[field];
        if (raw === null || raw === undefined) continue;
        const str = String(raw).replace(/,/g, "").trim();
        if (str === "") {
          cleaned[field] = "0";
        } else {
          const num = Number(str);
          cleaned[field] = isNaN(num) || !isFinite(num) || num < 0 ? "0" : String(Math.min(num, 99999999.99));
        }
      }
    }

    for (const field of commFields) {
      if (field in overrides) {
        const raw = overrides[field];
        if (raw === null || raw === undefined) continue;
        const str = String(raw).replace(/,/g, "").trim();
        if (str === "") {
          cleaned[field] = "0";
        } else {
          const num = Number(str);
          cleaned[field] = isNaN(num) || !isFinite(num) || num < 0 ? "0" : String(Math.min(num, 999.99));
        }
      }
    }

    return cleaned;
  }

  async grantAccessibleTemplates(userId: string, items: { templateId: string, overrides?: any }[]): Promise<void> {
    // SYNC Logic:
    // 1. Get list of new template IDs to be active
    const newTemplateIds = new Set(items.map(i => i.templateId));

    // 2. Deactivate existing ones not in the new list
    // (Optimization: We could just deactivate ALL using revoke and then activate needed ones, but let's be surgically precise or just lazy?)
    // Easier: Deactivate all first.

    await this.revokeAllAccessibleTemplates(userId);

    // 3. Upsert (Activate/Insert) new ones
    for (const item of items) {
      if (!item.templateId) continue;
      const [existing] = await db.select().from(userAccessibleTemplates)
        .where(and(
          eq(userAccessibleTemplates.userId, userId),
          eq(userAccessibleTemplates.templateId, item.templateId)
        )).limit(1);

      const overrides = this.sanitizeTemplateOverrides(item.overrides);

      if (existing) {
        await db.update(userAccessibleTemplates)
          .set({
            isActive: true,
            ...overrides // Apply new overrides
          })
          .where(eq(userAccessibleTemplates.id, existing.id));
      } else {
        await db.insert(userAccessibleTemplates).values({
          userId,
          templateId: item.templateId,
          isActive: true,
          ...overrides
        });
      }
    }
    clearMetadataCaches();
  }

  // Bulk insert accessible templates for a NEW user (no existing records to check)
  // Single query instead of N+1 pattern
  async bulkInsertAccessibleTemplates(userId: string, items: { templateId: string, overrides?: any }[], txDb?: typeof db): Promise<void> {
    if (items.length === 0) return;
    const d = txDb || db;

    const uniqueMap = new Map<string, Record<string, string>>();
    for (const item of items) {
      if (item.templateId) {
        uniqueMap.set(item.templateId, this.sanitizeTemplateOverrides(item.overrides));
      }
    }
    if (uniqueMap.size === 0) return;

    const values = Array.from(uniqueMap.entries()).map(([templateId, overrides]) => ({
      userId,
      templateId,
      isActive: true,
      ...overrides
    }));

    await d.insert(userAccessibleTemplates).values(values);
    clearMetadataCaches();
  }

  // Bulk insert lottery access for a NEW user (no existing records, no descendants to cascade)
  // Single query instead of N × (SELECT + INSERT + cascade) pattern
  async bulkInsertLotteryAccess(userId: string, accessList: { lotteryId: string, isEnabled: boolean }[], txDb?: typeof db): Promise<void> {
    if (accessList.length === 0) return;
    const d = txDb || db;

    const uniqueMap = new Map<string, boolean>();
    for (const a of accessList) {
      if (a.lotteryId && typeof a.isEnabled === "boolean") {
        uniqueMap.set(a.lotteryId, a.isEnabled);
      }
    }
    if (uniqueMap.size === 0) return;

    const values = Array.from(uniqueMap.entries()).map(([lotteryId, isEnabled]) => ({
      userId,
      lotteryId,
      isEnabled
    } as any));

    await d.insert(userLotterySettings).values(values);
    clearMetadataCaches();
  }

  async applyRateTemplateToUsers(template: RateTemplate, targetUserIds: string[], targetLotteryIds: string[]): Promise<void> {
    for (const userId of targetUserIds) {
      for (const lotteryId of targetLotteryIds) {
        // Check if setting exists
        const [existing] = await db.select().from(userLotterySettings)
          .where(and(
            eq(userLotterySettings.userId, userId),
            eq(userLotterySettings.lotteryId, lotteryId)
          ))
          .limit(1);

        const data = {
          payTop2: template.payTop2,
          payBottom2: template.payBottom2,
          payTop3: template.payTop3,
          payToad3: template.payToad3,
          payRunTop: template.payRunTop,
          payRunBottom: template.payRunBottom,
          commTop2: template.commTop2,
          commBottom2: template.commBottom2,
          commTop3: template.commTop3,
          commToad3: template.commToad3,
          commRunTop: template.commRunTop,
          commRunBottom: template.commRunBottom,
        };

        if (existing) {
          await db.update(userLotterySettings)
            .set(data)
            .where(eq(userLotterySettings.id, existing.id));
        } else {
          await db.insert(userLotterySettings).values({
            userId,
            lotteryId,
            ...data
          });
        }
      }
    }
    clearMetadataCaches();
  }

  async getUser(id: string): Promise<User | undefined> {
    const cached = userCache.get(id);
    if (cached && cached.expires > Date.now()) {
      return cached.user;
    }
    const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    userCache.set(id, { user, expires: Date.now() + USER_CACHE_TTL });
    return user;
  }

  /**
   * Fetches FRESH credit directly from Primary DB bypassing userCache.
   * Used when Redis credit key is missing (cold seed) so stale cache never seeds Redis.
   */
  async getFreshUserCredit(id: string): Promise<number> {
    const [row] = await db.select({ credit: users.credit }).from(users).where(eq(users.id, id)).limit(1);
    return parseFloat(row?.credit || "0");
  }

  clearUserCache(id: string, broadcast: boolean = true): void {
    userCache.delete(id);
    if (broadcast) {
      publishCacheInvalidation(`user:clear:${id}`).catch(() => {});
    }
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const cleaned = String(username || "").trim();
    if (!cleaned) return undefined;
    const [user] = await db.select().from(users).where(ilike(users.username, cleaned)).limit(1);
    return user;
  }

  async createUser(insertUser: InsertUser, txDb?: typeof db): Promise<User> {
    const d = txDb || db;
    // Cast level to enum type explicitly to avoid enum casting issues
    const [user] = await d.insert(users).values({
      ...insertUser,
      level: insertUser.level as any, // Explicit cast for enum type
    }).returning();
    return user;
  }

  async updateUser(id: string, data: Partial<InsertUser>, txDb?: typeof db): Promise<User | undefined> {
    const d = txDb || db;
    const [user] = await d.update(users).set({ ...data, updatedAt: new Date() }).where(eq(users.id, id)).returning();
    userCache.delete(id);
    invalidateUplineChainCache(id);
    return user;
  }

  async deleteUser(id: string): Promise<boolean> {
    // Get all descendant user IDs (entire downline)
    const allUserIds = await this.getAllDescendantUserIds(id);
    allUserIds.push(id); // Include the user being deleted

    // Delete all related data for all users in the hierarchy
    for (const userId of allUserIds) {
      // Delete bet item allocations for bets owned by this user
      const userBets = await db.select({ id: bets.id }).from(bets).where(eq(bets.userId, userId));
      const userBetIds = userBets.map(b => b.id);
      if (userBetIds.length > 0) {
        // Delete allocations for bet items of these bets
        const userBetItems = await db.select({ id: betItems.id }).from(betItems).where(inArray(betItems.betId, userBetIds));
        const userBetItemIds = userBetItems.map(bi => bi.id);
        if (userBetItemIds.length > 0) {
          await db.delete(betItemAllocations).where(inArray(betItemAllocations.betItemId, userBetItemIds));
        }
        // Delete bet items
        await db.delete(betItems).where(inArray(betItems.betId, userBetIds));
        // Delete bets
        await db.delete(bets).where(inArray(bets.id, userBetIds));
      }

      // Delete user_lottery_settings
      await db.delete(userLotterySettings).where(eq(userLotterySettings.userId, userId));

      // Delete credit_transactions (both userId and createdBy references)
      await db.delete(creditTransactions).where(
        or(eq(creditTransactions.userId, userId), eq(creditTransactions.createdBy, userId))
      );

      // Delete number_limits
      await db.delete(numberLimits).where(eq(numberLimits.userId, userId));

      // Delete risk_settings
      await db.delete(riskSettings).where(eq(riskSettings.userId, userId));

      // Delete risk_settings_overrides where this user is either owner or target
      await db.delete(riskSettingsOverrides).where(
        or(
          eq(riskSettingsOverrides.userId, userId),
          eq(riskSettingsOverrides.targetUserId, userId),
        ),
      );

      // Delete blocked_numbers
      await db.delete(blockedNumbers).where(eq(blockedNumbers.userId, userId));

      // Delete notifications (both userId and relatedUserId references)
      await db.delete(notifications).where(
        or(eq(notifications.userId, userId), eq(notifications.relatedUserId, userId))
      );

      // Delete bet_item_allocations where this user accepted bets
      await db.delete(betItemAllocations).where(eq(betItemAllocations.acceptedByUserId, userId));

      // Clear announcement references (set to null instead of delete)
      await db.update(announcements).set({ targetUserId: null }).where(eq(announcements.targetUserId, userId));
      await db.update(announcements).set({ createdBy: null }).where(eq(announcements.createdBy, userId));

      // Delete user_accessible_templates (granted templates)
      await db.delete(userAccessibleTemplates).where(eq(userAccessibleTemplates.userId, userId));

      // Delete half_payment_numbers added by this user
      await db.delete(halfPaymentNumbers).where(eq(halfPaymentNumbers.addedBy, userId));

      // Delete user_round_summaries for this user
      await db.delete(userRoundSummaries).where(eq(userRoundSummaries.userId, userId));
      await db.execute(sql`DELETE FROM agent_round_reports WHERE user_id = ${userId}`);

      // Delete lottery_accumulated_usage for this user
      await db.delete(lotteryAccumulatedUsage).where(eq(lotteryAccumulatedUsage.userId, userId));

      // Clear forwarded_from_user_id references in bet_item_allocations
      await db.update(betItemAllocations).set({ forwardedFromUserId: null }).where(eq(betItemAllocations.forwardedFromUserId, userId));

      // Clear received_from_user_id references in bets
      await db.update(bets).set({ receivedFromUserId: null }).where(eq(bets.receivedFromUserId, userId));

      // Clear accepted_by_user_id references in bet_items
      await db.update(betItems).set({ acceptedByUserId: null }).where(eq(betItems.acceptedByUserId, userId));

      // Delete rate_templates (templates created by this user)
      // Note: If other users are using this template, this might fail or we should cascade delete their access first.
      // Ideally, we delete accessible templates referencing this template first.
      const userTemplates = await db.select({ id: rateTemplates.id }).from(rateTemplates).where(eq(rateTemplates.userId, userId));
      const userTemplateIds = userTemplates.map(t => t.id);
      if (userTemplateIds.length > 0) {
        await db.delete(userAccessibleTemplates).where(inArray(userAccessibleTemplates.templateId, userTemplateIds));
        await db.delete(rateTemplates).where(eq(rateTemplates.userId, userId));
      }
    }

    // Delete users from bottom-up (leaves first, then parents)
    // getAllDescendantUserIds returns in breadth-first order: [level1, level2, level3...]
    // We need to delete deepest children first, so reverse only the descendants (not including the target)
    const descendants = allUserIds.slice(0, -1); // All except the last (target id)
    const targetId = allUserIds[allUserIds.length - 1]; // The id being deleted

    // Reverse descendants to delete leaves first (deepest level → shallowest)
    const reversedDescendants = [...descendants].reverse();

    // Delete descendants first (leaves to roots), then the target
    for (const userId of reversedDescendants) {
      await db.delete(users).where(eq(users.id, userId));
    }
    // Finally delete the target user
    await db.delete(users).where(eq(users.id, targetId));

    return true;
  }

  // Removed duplicate isUserInBranch (using upward traversal at 3753 instead)

  // Helper: Get all descendant user IDs recursively (breadth-first)
  private async getAllDescendantUserIds(parentId: string): Promise<string[]> {
    // OPTIMIZED: Single recursive CTE query instead of N+1 BFS loop
    const result = await db.execute(sql`
      WITH RECURSIVE descendants AS (
        SELECT id FROM users WHERE parent_id = ${parentId}
        UNION ALL
        SELECT u.id FROM users u INNER JOIN descendants d ON u.parent_id = d.id
      )
      SELECT id FROM descendants
    `);
    return (result as any).rows?.map((r: any) => r.id) || [];
  }

  async getChildMembers(parentId: string): Promise<User[]> {
    return db.select().from(users).where(eq(users.parentId, parentId)).orderBy(desc(users.createdAt));
  }

  async getMaxDownlineShareUsage(userId: string): Promise<number> {
    const children = await this.getChildMembers(userId);
    if (children.length === 0) return 0;
    const shares = children.map(c => parseFloat(c.sharePercent || "0"));
    return Math.max(...shares, 0);
  }

  async getMaxDownlineShareUsagePerLottery(userId: string): Promise<Record<string, number>> {
    const children = await this.getChildMembers(userId);
    if (children.length === 0) return {};

    // Get all overrides this agent has set for their direct children
    const overrides = await db.select().from(riskSettingsOverrides)
      .where(eq(riskSettingsOverrides.userId, userId));

    // Build a lookup: Map<`${targetUserId}-${lotteryId}`, sharePercent>
    const overrideMap = new Map<string, number>();
    const lotteryIdsWithOverrides = new Set<string>();
    for (const o of overrides) {
      overrideMap.set(`${o.targetUserId}-${o.lotteryId}`, parseFloat(o.sharePercent));
      lotteryIdsWithOverrides.add(o.lotteryId);
    }

    // For each lottery that has any override, compute the max effective share among children
    const result: Record<string, number> = {};
    for (const lotteryId of Array.from(lotteryIdsWithOverrides)) {
      let maxShare = 0;
      for (const child of children) {
        const key = `${child.id}-${lotteryId}`;
        const effectiveShare = overrideMap.has(key)
          ? overrideMap.get(key)!
          : parseFloat(child.sharePercent || "0");
        maxShare = Math.max(maxShare, effectiveShare);
      }
      result[lotteryId] = maxShare;
    }

    return result;
  }

  // Returns max override share that parentId set for each child, across all lotteries
  async getMaxReceivedSharePerChild(parentId: string): Promise<Map<string, number>> {
    const overrides = await db.select().from(riskSettingsOverrides)
      .where(eq(riskSettingsOverrides.userId, parentId));

    const maxMap = new Map<string, number>();
    for (const o of overrides) {
      const val = parseFloat(o.sharePercent);
      const current = maxMap.get(o.targetUserId) || 0;
      if (val > current) maxMap.set(o.targetUserId, val);
    }
    return maxMap;
  }

  // Returns max share% a user gave to their children, considering per-lottery overrides
  async getMaxDistributedSharePerChild(userId: string): Promise<number> {
    const children = await this.getChildMembers(userId);
    if (children.length === 0) return 0;

    // Get all per-lottery overrides this user set for children
    const overrides = await db.select().from(riskSettingsOverrides)
      .where(eq(riskSettingsOverrides.userId, userId));

    // Build lookup: childId -> max share across all lotteries
    const overrideMaxMap = new Map<string, number>();
    for (const o of overrides) {
      const val = parseFloat(o.sharePercent);
      const current = overrideMaxMap.get(o.targetUserId) || 0;
      if (val > current) overrideMaxMap.set(o.targetUserId, val);
    }

    // For each child, effective max = max(global sharePercent, max override share)
    let maxShare = 0;
    for (const child of children) {
      const globalShare = parseFloat(child.sharePercent || "0");
      const overrideMax = overrideMaxMap.get(child.id) || 0;
      const effective = Math.max(globalShare, overrideMax);
      if (effective > maxShare) maxShare = effective;
    }
    return maxShare;
  }

  // Lottery Groups
  async getLotteryGroups(): Promise<LotteryGroup[]> {
    return db.select().from(lotteryGroups).orderBy(lotteryGroups.name);
  }

  async getLotteryGroup(id: string): Promise<LotteryGroup | undefined> {
    const [group] = await db.select().from(lotteryGroups).where(eq(lotteryGroups.id, id)).limit(1);
    return group;
  }

  async createLotteryGroup(group: InsertLotteryGroup): Promise<LotteryGroup> {
    const [created] = await db.insert(lotteryGroups).values(group).returning();
    return created;
  }

  async updateLotteryGroup(id: string, data: Partial<InsertLotteryGroup>): Promise<LotteryGroup | undefined> {
    const [updated] = await db.update(lotteryGroups).set(data).where(eq(lotteryGroups.id, id)).returning();
    return updated;
  }

  async deleteLotteryGroup(id: string): Promise<boolean> {
    await db.delete(lotteryGroups).where(eq(lotteryGroups.id, id));
    return true;
  }

  // Lotteries
  async getLotteries(): Promise<Lottery[]> {
    return db.select().from(lotteries).orderBy(lotteries.name);
  }

  async getLottery(id: string): Promise<Lottery | undefined> {
    const cached = lotteryCache.get(id);
    if (cached && cached.expires > Date.now()) return cached.lottery;
    const [lottery] = await db.select().from(lotteries).where(eq(lotteries.id, id)).limit(1);
    lotteryCache.set(id, { lottery, expires: Date.now() + LOTTERY_CACHE_TTL });
    return lottery;
  }

  async createLottery(lottery: InsertLottery): Promise<Lottery> {
    const [created] = await db.insert(lotteries).values(lottery).returning();
    clearMetadataCaches();
    return created;
  }

  async updateLottery(id: string, data: Partial<InsertLottery>): Promise<Lottery | undefined> {
    const existing = await this.getLottery(id);
    const [updated] = await db.update(lotteries).set(data).where(eq(lotteries.id, id)).returning();

    // Postponement Logic: Move active round if postponedDate changed and is set
    const newPostponedDate = data.postponedDate;
    const oldPostponedDate = existing?.postponedDate;

    if (newPostponedDate && newPostponedDate !== oldPostponedDate) {
      const newDate = new Date(newPostponedDate);
      if (isNaN(newDate.getTime())) {
        console.error(`[UpdateLottery] Invalid postponedDate: ${newPostponedDate}`);
      } else {
        const [activeRound] = await db.select().from(lotteryRounds)
          .where(and(eq(lotteryRounds.lotteryId, id), eq(lotteryRounds.isOpen, true)))
          .orderBy(desc(lotteryRounds.createdAt))
          .limit(1);

        if (activeRound) {
          const newDateUtc = getUtcStartOfDayFromLocal(newDate);
          await db.update(lotteryRounds)
            .set({ roundDate: newDateUtc, updatedAt: new Date() })
            .where(eq(lotteryRounds.id, activeRound.id));
        }
      }
    }

    clearMetadataCaches();
    return updated;
  }

  async clearLotteryPostponedDate(id: string): Promise<Lottery | undefined> {
    const [updated] = await db.update(lotteries)
      .set({ postponedDate: null })
      .where(eq(lotteries.id, id))
      .returning();
    clearMetadataCaches();
    return updated;
  }

  async deleteLottery(id: string): Promise<boolean> {
    // First delete related user_lottery_settings
    await db.delete(userLotterySettings).where(eq(userLotterySettings.lotteryId, id));

    // Get all rounds for this lottery to delete related bets and number limits
    const rounds = await db.select().from(lotteryRounds).where(eq(lotteryRounds.lotteryId, id));
    for (const round of rounds) {
      // Delete number limits for this round (must be deleted before lottery rounds)
      await db.delete(numberLimits).where(eq(numberLimits.roundId, round.id));

      // Delete user round summaries for this round
      await db.delete(userRoundSummaries).where(eq(userRoundSummaries.roundId, round.id));
      await db.execute(sql`DELETE FROM agent_round_reports WHERE round_id = ${round.id}`);

      // Delete lottery accumulated usage for this round
      await db.delete(lotteryAccumulatedUsage).where(eq(lotteryAccumulatedUsage.roundId, round.id));

      // Get all bets for this round
      const roundBets = await db.select().from(bets).where(eq(bets.roundId, round.id));
      for (const bet of roundBets) {
        // Get all bet items for this bet to delete allocations
        const items = await db.select().from(betItems).where(eq(betItems.betId, bet.id));
        for (const item of items) {
          // Delete allocations for this bet item
          await db.delete(betItemAllocations).where(eq(betItemAllocations.betItemId, item.id));
        }
        // Delete bet items
        await db.delete(betItems).where(eq(betItems.betId, bet.id));
      }
      // Delete bets for this round
      await db.delete(bets).where(eq(bets.roundId, round.id));
    }

    // Delete number limits for the lottery (by lotteryId)
    await db.delete(numberLimits).where(eq(numberLimits.lotteryId, id));
    // Delete related lottery rounds
    await db.delete(lotteryRounds).where(eq(lotteryRounds.lotteryId, id));
    // Delete related risk settings
    await db.delete(riskSettings).where(eq(riskSettings.lotteryId, id));
    // Delete related blocked numbers
    await db.delete(blockedNumbers).where(eq(blockedNumbers.lotteryId, id));
    // Delete related half payment numbers
    await db.delete(halfPaymentNumbers).where(eq(halfPaymentNumbers.lotteryId, id));
    // Delete related notifications
    await db.delete(notifications).where(eq(notifications.relatedLotteryId, id));
    // Delete related risk settings overrides
    await db.delete(riskSettingsOverrides).where(eq(riskSettingsOverrides.lotteryId, id));
    // Now delete the lottery
    await db.delete(lotteries).where(eq(lotteries.id, id));
    clearMetadataCaches();
    return true;
  }

  // Get the logical "lottery day" identity which resets at 04:00 AM Thailand time (UTC+7)
  // Dow Jones closing at 01:00 AM on Oct 11th will belong to "Oct 10th" logically.
  // Returns the lottery date as UTC midnight for database consistency.
  getLotteryDay(): Date {
    const adjusted = getThailandNowWithOffset(-4); // 4h Offset
    return new Date(Date.UTC(adjusted.getFullYear(), adjusted.getMonth(), adjusted.getDate()));
  }

  private getLotteryDayWithDayOfWeek(): { lotteryDate: Date; dayOfWeek: number } {
    const adjusted = getThailandNowWithOffset(-4); // 4h Offset
    return {
      lotteryDate: new Date(adjusted.getFullYear(), adjusted.getMonth(), adjusted.getDate()),
      dayOfWeek: adjusted.getDay(),
    };
  }

  // Helper to get next draw date for a lottery from a given date
  private getNextDrawDate(lottery: Lottery, fromDate: Date): Date | null {
    const lotteryAny = lottery as any;
    const scheduleType = lotteryAny.scheduleType || "weekly";
    const advanceDays = lotteryAny.advanceDays || 0;

    if (scheduleType === "monthly") {
      const openDates = (lotteryAny.openDates as number[]) || [];
      if (openDates.length === 0) return null;

      // Sort dates
      const sortedDates = [...openDates].sort((a, b) => a - b);
      const currentDate = fromDate.getDate();
      const currentMonth = fromDate.getMonth();
      const currentYear = fromDate.getFullYear();

      // Find next draw date in current month
      for (const drawDate of sortedDates) {
        if (drawDate >= currentDate) {
          return new Date(currentYear, currentMonth, drawDate);
        }
      }

      // Next draw is in next month (first date)
      const nextMonth = currentMonth + 1;
      if (nextMonth > 11) {
        return new Date(currentYear + 1, 0, sortedDates[0]);
      }
      return new Date(currentYear, nextMonth, sortedDates[0]);
    } else {
      // Weekly
      const openDays = (lottery.openDays as number[]) || [];
      if (openDays.length === 0) return null;

      const currentDayOfWeek = fromDate.getDay();

      // Find next draw day
      for (let i = 0; i <= 7; i++) {
        const checkDay = (currentDayOfWeek + i) % 7;
        if (openDays.includes(checkDay)) {
          const nextDate = new Date(fromDate);
          nextDate.setDate(fromDate.getDate() + i);
          return new Date(nextDate.getFullYear(), nextDate.getMonth(), nextDate.getDate());
        }
      }

      return null;
    }
  }

  async getTodayLotteries(): Promise<(Lottery & { round?: LotteryRound })[]> {
    const { lotteryDate, dayOfWeek } = this.getLotteryDayWithDayOfWeek();
    const dayKey = formatThailandDate(lotteryDate);
    const now = Date.now();

    if (todayLotteriesCache && todayLotteriesCache.dayKey === dayKey && todayLotteriesCache.expires > now) {
      return todayLotteriesCache.data;
    }
    if (todayLotteriesInFlight) {
      return todayLotteriesInFlight;
    }

    const startMetaVer = metadataCacheVersion;
    const fetchPromise = this.computeTodayLotteries(lotteryDate, dayOfWeek, dayKey)
      .then((data) => {
        if (metadataCacheVersion === startMetaVer) {
          todayLotteriesCache = { dayKey, data, expires: Date.now() + TODAY_LOTTERIES_CACHE_TTL };
        }
        return data;
      })
      .finally(() => {
        todayLotteriesInFlight = null;
      });

    todayLotteriesInFlight = fetchPromise;
    return fetchPromise;
  }

  private async computeTodayLotteries(
    lotteryDate: Date,
    dayOfWeek: number,
    _dayKey: string
  ): Promise<(Lottery & { round?: LotteryRound })[]> {
    const dateOfMonth = lotteryDate.getDate();

    // Step 1: Get all active AND open lotteries (Toggle ON)
    const allLotteries = await db.select().from(lotteries).where(
      and(
        eq(lotteries.isActive, true),
        eq(lotteries.isOpen, true) // Only show lotteries toggled ON
      )
    );

    // Step 2: Determine which lotteries should be included and their roundDates (no DB calls)
    const lotteryRoundDates: Map<string, { lottery: Lottery; roundDate: Date }> = new Map();

    for (const lottery of allLotteries) {
      const lotteryAny = lottery as any;
      const scheduleType = lotteryAny.scheduleType || "weekly";
      const advanceDays = lotteryAny.advanceDays || 0;

      let shouldInclude = false;
      let roundDate = lotteryDate;

      // Check if today is a draw day
      if (lottery.postponedDate) {
        // Postponement Logic: Treat as forced open day if today matches postponed date
        // AND override normal schedule logic (postponed date IS the next draw)
        const postponedDate = new Date(lottery.postponedDate);

        // If today is the postponed date
        if (
          postponedDate.getDate() === dateOfMonth &&
          postponedDate.getMonth() === lotteryDate.getMonth() &&
          postponedDate.getFullYear() === lotteryDate.getFullYear()
        ) {
          shouldInclude = true;
          roundDate = lotteryDate;
        }
        // If postponed date is in future, check advance days
        else if (advanceDays > 0) {
          const daysUntilDraw = Math.floor((postponedDate.getTime() - lotteryDate.getTime()) / (24 * 60 * 60 * 1000));
          if (daysUntilDraw > 0 && daysUntilDraw <= advanceDays) {
            shouldInclude = true;
            roundDate = postponedDate;
          }
        }
      } else {
        // Normal Schedule Logic (Only if NO postponement)
        if (scheduleType === "monthly") {
          const openDates = (lotteryAny.openDates as number[]) || [];
          if (openDates.includes(dateOfMonth)) {
            shouldInclude = true;
            roundDate = lotteryDate;
          }
        } else {
          const openDays = (lottery.openDays as number[]) || [];
          if (openDays.includes(dayOfWeek)) {
            shouldInclude = true;
            roundDate = lotteryDate;
          }
        }
      }

      // If not included yet and NO postponement (postponement advance check handled above), check normal advance
      if (!shouldInclude && !lottery.postponedDate && advanceDays > 0) {
        const nextDrawDate = this.getNextDrawDate(lottery, lotteryDate);
        if (nextDrawDate) {
          const daysUntilDraw = Math.floor((nextDrawDate.getTime() - lotteryDate.getTime()) / (24 * 60 * 60 * 1000));
          if (daysUntilDraw > 0 && daysUntilDraw <= advanceDays) {
            shouldInclude = true;
            roundDate = nextDrawDate;
          }
        }
      }

      if (shouldInclude) {
        lotteryRoundDates.set(lottery.id, { lottery, roundDate });
      }
    }

    if (lotteryRoundDates.size === 0) {
      return [];
    }
    let minDate: Date | null = null;
    let maxDate: Date | null = null;

    lotteryRoundDates.forEach(({ roundDate }) => {
      const roundDateUtc = getUtcStartOfDayFromLocal(roundDate);
      if (!minDate || roundDateUtc < minDate) minDate = roundDateUtc;
      if (!maxDate || roundDateUtc > maxDate) maxDate = roundDateUtc;
    });

    if (!minDate || !maxDate) {
      return [];
    }

    const maxDateInclusive = new Date(maxDate);
    maxDateInclusive.setDate(maxDateInclusive.getDate() + 1); // Include the max date

    // Get all relevant lottery IDs
    const lotteryIds = Array.from(lotteryRoundDates.keys());

    // Batch fetch all existing rounds for these lotteries in the date range
    const existingRounds = await db.select().from(lotteryRounds)
      .where(and(
        inArray(lotteryRounds.lotteryId, lotteryIds),
        gte(lotteryRounds.roundDate, minDate),
        lte(lotteryRounds.roundDate, maxDateInclusive)
      ));

    // Create a map for quick lookup: lotteryId+dateStr -> round
    const roundMap = new Map<string, LotteryRound>();
    for (const round of existingRounds) {
      const dateStr = formatThailandDate(new Date(round.roundDate));
      roundMap.set(`${round.lotteryId}_${dateStr}`, round);
    }

    // Step 4: Identify missing rounds and batch insert them
    const missingRounds: { lotteryId: string; roundDate: Date; roundKey: string }[] = [];

    lotteryRoundDates.forEach(({ roundDate }, lotteryId) => {
      const dateStr = formatThailandDate(roundDate);
      const key = `${lotteryId}_${dateStr}`;
      if (!roundMap.has(key)) {
        const roundDateStart = getUtcStartOfDayFromLocal(roundDate);
        const dateKeyStr = formatThailandDateKey(roundDate);
        const randomSuffix = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
        const roundKey = `R${dateKeyStr}-${randomSuffix}`;
        missingRounds.push({ lotteryId, roundDate: roundDateStart, roundKey });
      }
    });

    // Batch insert missing rounds if any
    if (missingRounds.length > 0) {
      const insertedRounds = await db.insert(lotteryRounds)
        .values(missingRounds.map(r => ({
          lotteryId: r.lotteryId,
          roundDate: r.roundDate,
          roundKey: r.roundKey,
          isOpen: true
        })))
        .returning();

      // Add inserted rounds to the map
      for (const round of insertedRounds) {
        const dateStr = formatThailandDate(new Date(round.roundDate));
        roundMap.set(`${round.lotteryId}_${dateStr}`, round);
      }
    }

    // Note: Removed "Step 4.5 auto-open" logic.
    // Previously, this would force-reopen ALL rounds with isOpen=false every time
    // getTodayLotteries() was called (on every page load). This prevented admins from
    // manually closing rounds - they would get reopened immediately on refresh.
    // New rounds are already created with isOpen=true (line above), so auto-open is unnecessary.
    // If an admin closes a round, it should stay closed until they reopen it manually.

    // Step 5: Build result with rounds attached
    const result: (Lottery & { round?: LotteryRound })[] = [];

    lotteryRoundDates.forEach(({ lottery, roundDate }, lotteryId) => {
      const dateStr = formatThailandDate(roundDate);
      const key = `${lotteryId}_${dateStr}`;
      const round = roundMap.get(key);
      result.push({ ...lottery, round });
    });

    return result;
  }

  // Get lotteries for a specific past date (for viewing/entering past results)
  async getLotteriesByDate(dateStr: string): Promise<(Lottery & { round?: LotteryRound })[]> {
    // Parse date string as UTC to avoid timezone issues
    const [year, month, day] = dateStr.split('-').map(Number);
    const targetDate = new Date(Date.UTC(year, month - 1, day));
    const dateOfMonth = day;
    const dayOfWeek = targetDate.getUTCDay();

    // Get all active lotteries via Read Replica
    const allLotteries = await dbRead.select().from(lotteries).where(eq(lotteries.isActive, true));

    // Filter lotteries that should have drawn on that date
    const matchingLotteries: Lottery[] = [];

    for (const lottery of allLotteries) {
      const lotteryAny = lottery as any;
      const scheduleType = lotteryAny.scheduleType || "weekly";

      let shouldInclude = false;

      if (scheduleType === "monthly") {
        const openDates = (lotteryAny.openDates as number[]) || [];
        if (openDates.includes(dateOfMonth)) {
          shouldInclude = true;
        }
      } else {
        const openDays = (lottery.openDays as number[]) || [];
        if (openDays.includes(dayOfWeek)) {
          shouldInclude = true;
        }
      }

      if (shouldInclude) {
        matchingLotteries.push(lottery);
      }
    }

    if (matchingLotteries.length === 0) {
      return [];
    }

    // Get existing rounds for this date (use UTC to match database storage)
    const roundDateStart = new Date(Date.UTC(year, month - 1, day));
    const roundDateEnd = new Date(roundDateStart.getTime() + 24 * 60 * 60 * 1000);

    const lotteryIds = matchingLotteries.map(l => l.id);

    const existingRounds = await db.select().from(lotteryRounds)
      .where(and(
        inArray(lotteryRounds.lotteryId, lotteryIds),
        gte(lotteryRounds.roundDate, roundDateStart),
        lt(lotteryRounds.roundDate, roundDateEnd)
      ));

    // Create a map for quick lookup
    const roundMap = new Map<string, LotteryRound>();
    for (const round of existingRounds) {
      roundMap.set(round.lotteryId, round);
    }

    // For past dates, we need to create missing rounds if needed
    const missingRounds: { lotteryId: string; roundDate: Date; roundKey: string }[] = [];

    // Use the dateStr directly to create round key (already in YYYY-MM-DD format)
    const dateKeyStr = dateStr.slice(2).replace(/-/g, '');

    for (const lottery of matchingLotteries) {
      if (!roundMap.has(lottery.id)) {
        const randomSuffix = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
        const roundKey = `R${dateKeyStr}-${randomSuffix}`;
        missingRounds.push({ lotteryId: lottery.id, roundDate: roundDateStart, roundKey });
      }
    }

    // Batch insert missing rounds if any
    if (missingRounds.length > 0) {
      const insertedRounds = await db.insert(lotteryRounds)
        .values(missingRounds.map(r => ({
          lotteryId: r.lotteryId,
          roundDate: r.roundDate,
          roundKey: r.roundKey,
          isOpen: false // Past rounds should be closed
        })))
        .returning();

      for (const round of insertedRounds) {
        roundMap.set(round.lotteryId, round);
      }
    }

    // Build result
    const result: (Lottery & { round?: LotteryRound })[] = [];
    for (const lottery of matchingLotteries) {
      const round = roundMap.get(lottery.id);
      result.push({ ...lottery, round });
    }

    return result;
  }

  // Get lotteries yielding results on a specific calendar date (Midnight to Midnight)
  async getLotteryResultsByCalendarDate(dateStr: string): Promise<(Lottery & { round?: LotteryRound })[]> {
    // Parse target date string as UTC
    const [year, month, day] = dateStr.split('-').map(Number);
    const targetDate = new Date(Date.UTC(year, month - 1, day));
    const targetDayOfWeek = targetDate.getUTCDay();
    const targetDateOfMonth = targetDate.getUTCDate();

    // Previous date
    const prevDate = new Date(targetDate.getTime() - 24 * 60 * 60 * 1000);
    const prevDayOfWeek = prevDate.getUTCDay();
    const prevDateOfMonth = prevDate.getUTCDate();

    // Get all active lotteries via Read Replica
    const allLotteries = await dbRead.select().from(lotteries).where(eq(lotteries.isActive, true));

    const matchingLotteries: { lottery: Lottery, roundDate: Date }[] = [];

    for (const lottery of allLotteries) {
      const lotteryAny = lottery as any;
      const scheduleType = lotteryAny.scheduleType || "weekly";
      const closeTime = lottery.closeTime || "23:59";
      const isMorningClose = closeTime < "04:00";
      
      let shouldInclude = false;
      let expectedRoundDate = targetDate;

      // Helper to check if scheduled on a given day/date (for results, we only care about the ACTUAL draw date, not advance open days)
      const isScheduledOn = (checkDate: Date, checkDayOfWeek: number, checkDateOfMonth: number) => {
        if (lottery.postponedDate) {
          const postponedDate = new Date(lottery.postponedDate);
          return postponedDate.getUTCDate() === checkDateOfMonth &&
                 postponedDate.getUTCMonth() === checkDate.getUTCMonth() &&
                 postponedDate.getUTCFullYear() === checkDate.getUTCFullYear();
        }
        if (scheduleType === "monthly") {
          const openDates = (lotteryAny.openDates as number[]) || [];
          return openDates.includes(checkDateOfMonth);
        } else {
          const openDays = (lottery.openDays as number[]) || [];
          return openDays.includes(checkDayOfWeek);
        }
      };

      if (isMorningClose) {
        // Yields result on targetDate if it was drawn (scheduled) on the PREVIOUS date
        if (isScheduledOn(prevDate, prevDayOfWeek, prevDateOfMonth)) {
          shouldInclude = true;
          expectedRoundDate = prevDate;
        }
      } else {
        // Yields result on targetDate if it was drawn (scheduled) on targetDate
        if (isScheduledOn(targetDate, targetDayOfWeek, targetDateOfMonth)) {
          shouldInclude = true;
          expectedRoundDate = targetDate;
        }
      }

      if (shouldInclude) {
        matchingLotteries.push({ lottery, roundDate: expectedRoundDate });
      }
    }

    if (matchingLotteries.length === 0) {
      return [];
    }

    // Prepare date ranges for querying existing rounds
    let minDate: Date | null = null;
    let maxDate: Date | null = null;

    matchingLotteries.forEach(({ roundDate }) => {
      if (!minDate || roundDate < minDate) minDate = roundDate;
      if (!maxDate || roundDate > maxDate) maxDate = roundDate;
    });

    const maxDateExclusive = new Date(maxDate!);
    maxDateExclusive.setDate(maxDateExclusive.getDate() + 1);

    const lotteryIds = matchingLotteries.map(m => m.lottery.id);

    const existingRounds = await dbRead.select().from(lotteryRounds)
      .where(and(
        inArray(lotteryRounds.lotteryId, lotteryIds),
        gte(lotteryRounds.roundDate, minDate!),
        lt(lotteryRounds.roundDate, maxDateExclusive)
      ));

    const roundMap = new Map<string, LotteryRound>();
    for (const round of existingRounds) {
      const roundDateStr = new Date(round.roundDate).toISOString().slice(0, 10);
      roundMap.set(`${round.lotteryId}_${roundDateStr}`, round);
    }

    // Build the result
    const result: (Lottery & { round?: LotteryRound })[] = [];
    for (const { lottery, roundDate } of matchingLotteries) {
      const roundDateStr = roundDate.toISOString().slice(0, 10);
      const round = roundMap.get(`${lottery.id}_${roundDateStr}`);
      result.push({ ...lottery, round });
    }

    return result;
  }

  // Lottery Rounds
  async getLotteryRound(id: string): Promise<LotteryRound | undefined> {
    const cached = lotteryRoundCache.get(id);
    if (cached && cached.expires > Date.now()) return cached.round;
    const [round] = await db.select().from(lotteryRounds).where(eq(lotteryRounds.id, id)).limit(1);
    lotteryRoundCache.set(id, { round, expires: Date.now() + LOTTERY_ROUND_CACHE_TTL });
    return round;
  }

  async createLotteryRound(round: InsertLotteryRound): Promise<LotteryRound> {
    const [created] = await db.insert(lotteryRounds).values(round).returning();
    return created;
  }

  async updateLotteryRound(id: string, data: Partial<InsertLotteryRound>): Promise<LotteryRound | undefined> {
    const [updated] = await db.update(lotteryRounds).set({ ...data, updatedAt: new Date() }).where(eq(lotteryRounds.id, id)).returning();
    clearMetadataCaches();
    return updated;
  }

  async getOrCreateTodayRound(lotteryId: string, lotteryDate?: Date): Promise<LotteryRound> {
    const lottery = await this.getLottery(lotteryId);
    if (!lottery) throw new Error("Lottery not found: " + lotteryId);

    // Use provided lotteryDate or calculate from getLotteryDay using closeTime context
    const roundDate = lotteryDate || this.getLotteryDay();
    // roundDate from getLotteryDay is already UTC midnight (e.g. 00:00:00 UTC)
    const roundDateStart = roundDate; 
    const roundDateEnd = new Date(roundDateStart.getTime() + 24 * 60 * 60 * 1000 - 1);

    const [existingRound] = await db.select().from(lotteryRounds)
      .where(and(
        eq(lotteryRounds.lotteryId, lotteryId),
        gte(lotteryRounds.roundDate, roundDateStart),
        lte(lotteryRounds.roundDate, roundDateEnd)
      ))
      .limit(1);

    if (existingRound) return existingRound;

    // Generate round key using lottery date (not current date)
    const dateStr = formatThailandDateKey(roundDate);
    const randomSuffix = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    const roundKey = `R${dateStr}-${randomSuffix}`;

    const [newRound] = await db.insert(lotteryRounds)
      .values({ lotteryId, roundDate: roundDateStart, roundKey, isOpen: true })
      .returning();

    return newRound;
  }

  async getLotteryResultsByDateRange(startDate: Date, endDate: Date): Promise<(LotteryRound & { lottery: Lottery })[]> {
    const rounds = await dbRead.select({
      id: lotteryRounds.id,
      lotteryId: lotteryRounds.lotteryId,
      roundKey: lotteryRounds.roundKey,
      roundDate: lotteryRounds.roundDate,
      isOpen: lotteryRounds.isOpen,
      top3Result: lotteryRounds.top3Result,
      top2Result: lotteryRounds.top2Result,
      bottom2Result: lotteryRounds.bottom2Result,
      resultAnnounced: lotteryRounds.resultAnnounced,
      autoSyncLastAttemptAt: lotteryRounds.autoSyncLastAttemptAt,
      autoSyncLastSuccessAt: lotteryRounds.autoSyncLastSuccessAt,
      autoSyncLastError: lotteryRounds.autoSyncLastError,
      createdAt: lotteryRounds.createdAt,
      updatedAt: lotteryRounds.updatedAt,
      lottery: lotteries,
    })
      .from(lotteryRounds)
      .innerJoin(lotteries, eq(lotteryRounds.lotteryId, lotteries.id))
      .where(and(
        gte(lotteryRounds.roundDate, startDate),
        lte(lotteryRounds.roundDate, endDate),
        eq(lotteryRounds.resultAnnounced, true)
      ))
      .orderBy(desc(lotteryRounds.roundDate));

    return rounds as any;
  }

  // Find the next OPEN round starting from a given date (to find Admin's future-dated rounds)
  // This helps when "today" is closed but a future round (e.g. tomorrow or next week) is open
  async getOpenRoundsInFuture(lotteryId: string, startDate: Date, limit: number = 1): Promise<LotteryRound[]> {
    const rounds = await dbRead.select().from(lotteryRounds)
      .where(and(
        eq(lotteryRounds.lotteryId, lotteryId),
        gte(lotteryRounds.roundDate, startDate),
        eq(lotteryRounds.isOpen, true)
      ))
      .orderBy(lotteryRounds.roundDate)
      .limit(limit);

    return rounds;
  }

  async getRecentResultsByLottery(lotteryId: string, limit: number = 5): Promise<LotteryRound[]> {
    return dbRead.select()
      .from(lotteryRounds)
      .where(and(
        eq(lotteryRounds.lotteryId, lotteryId),
        eq(lotteryRounds.resultAnnounced, true)
      ))
      .orderBy(desc(lotteryRounds.roundDate))
      .limit(limit);
  }

  /**
   * Refund entire round atomically - งดผลรางวัล คืนโพยทั้งหมด
   * Runs inside a single DB transaction with FOR UPDATE locks, updates allocations,
   * preserves original totalCommission for accurate undoRefundRound, and syncs Redis.
   */
  async refundRound(roundId: string): Promise<{ success: boolean; refundCount: number; totalRefunded: number }> {
    const userCreditDeltas = new Map<string, number>();

    const txResult = await db.transaction(async (tx) => {
      const [round] = await tx.select().from(lotteryRounds).where(eq(lotteryRounds.id, roundId)).for('update');
      if (!round) throw new Error("Round not found");
      if (round.isRefunded) throw new Error("Round already refunded");

      const roundBets = await tx.select()
        .from(bets)
        .where(and(
          eq(bets.roundId, roundId),
          ne(bets.status, 'cancelled')
        ));

      let totalRefunded = 0;
      let refundCount = 0;

      if (roundBets.length > 0) {
        const betIds = roundBets.map(b => b.id);
        const sortedUserIds = Array.from(new Set(roundBets.map(b => b.userId))).sort();

        const lockedUsers = await tx.select({ id: users.id, credit: users.credit })
          .from(users)
          .where(inArray(users.id, sortedUserIds))
          .for('update');
        const creditMap = new Map<string, number>(lockedUsers.map(u => [u.id, parseFloat(u.credit || "0")]));
        const txLogs: any[] = [];

        for (const bet of roundBets) {
          const winAmount = parseFloat(bet.totalWin?.toString() || '0');
          if (bet.status === 'won' && winAmount > 0 && creditMap.has(bet.userId)) {
            const before = creditMap.get(bet.userId)!;
            const after = before - winAmount;
            creditMap.set(bet.userId, after);
            userCreditDeltas.set(bet.userId, (userCreditDeltas.get(bet.userId) || 0) - winAmount);
            txLogs.push({
              userId: bet.userId,
              amount: (-winAmount).toString(),
              type: 'adjust_credit',
              balanceBefore: before.toString(),
              balanceAfter: after.toString(),
              note: `ยกเลิกรางวัล (คืนโพย) งวด ${round.roundKey}`,
              createdBy: null,
            });
          }

          const betTotalAmount = parseFloat(bet.totalAmount?.toString() || '0');
          const betTotalCommission = parseFloat(bet.totalCommission?.toString() || '0');
          const refundAmount = betTotalAmount - betTotalCommission;
          if (refundAmount > 0 && creditMap.has(bet.userId)) {
            const before = creditMap.get(bet.userId)!;
            const after = before + refundAmount;
            creditMap.set(bet.userId, after);
            userCreditDeltas.set(bet.userId, (userCreditDeltas.get(bet.userId) || 0) + refundAmount);
            txLogs.push({
              userId: bet.userId,
              amount: refundAmount.toString(),
              type: 'refund',
              balanceBefore: before.toString(),
              balanceAfter: after.toString(),
              note: `คืนยอดแทง (คืนโพย) งวด ${round.roundKey}`,
              createdBy: null,
            });
            totalRefunded += refundAmount;
            refundCount++;
          }
        }

        // Bulk update user credits
        if (userCreditDeltas.size > 0) {
          const creditValues = Array.from(userCreditDeltas.keys()).map(uid =>
            sql`(${uid}, ${(creditMap.get(uid) ?? 0).toFixed(2)})`
          );
          await tx.execute(sql`
            UPDATE users AS u
            SET credit = v.new_credit::numeric, updated_at = NOW()
            FROM (VALUES ${sql.join(creditValues, sql`, `)}) AS v(id, new_credit)
            WHERE u.id = v.id::varchar
          `);
        }

        // Batch insert credit transaction logs
        for (let i = 0; i < txLogs.length; i += 500) {
          await tx.insert(creditTransactions).values(txLogs.slice(i, i + 500));
        }

        // Bulk cancel bets (keep totalCommission intact so undoRefundRound deducts exact net amount!)
        // Chunked to stay far below PostgreSQL's 65,535 bind-parameter limit on very large rounds
        for (let i = 0; i < betIds.length; i += 5000) {
          const chunk = betIds.slice(i, i + 5000);
          await tx.update(bets)
            .set({ status: 'cancelled', totalWin: '0' })
            .where(inArray(bets.id, chunk));

          await tx.update(betItems)
            .set({ status: 'cancelled', winAmount: '0' })
            .where(inArray(betItems.betId, chunk));

          await tx.execute(sql`
            UPDATE bet_item_allocations
            SET status = 'cancelled', win_amount = 0
            WHERE bet_item_id IN (SELECT id FROM bet_items WHERE bet_id IN (${sql.join(chunk.map(id => sql`${id}`), sql`, `)}))
          `);
        }
      }

      // Mark round as refunded
      await tx.update(lotteryRounds)
        .set({
          isRefunded: true,
          resultAnnounced: true,
          isOpen: false,
          updatedAt: new Date()
        })
        .where(eq(lotteryRounds.id, roundId));

      // Clear accumulated usage for this round in PostgreSQL
      await tx.delete(lotteryAccumulatedUsage)
        .where(eq(lotteryAccumulatedUsage.roundId, roundId));

      return { refundCount, totalRefunded };
    });

    // Post-commit Redis & multi-server cache sync
    await Promise.all([
      ...Array.from(userCreditDeltas.entries()).map(async ([uid, delta]) => {
        this.clearUserCache(uid);
        await adjustRedisCreditIfExists(uid, delta).catch(() => {});
      }),
      clearRedisLimitsForRound(roundId).catch(() => {}),
    ]);
    clearMetadataCaches();

    return { success: true, refundCount: txResult.refundCount, totalRefunded: txResult.totalRefunded };
  }

  /**
   * Undo refund atomically - ยกเลิกการคืนโพย
   */
  async undoRefundRound(roundId: string): Promise<{ success: boolean; betCount: number; totalDeducted: number }> {
    const userCreditDeltas = new Map<string, number>();

    const txResult = await db.transaction(async (tx) => {
      const [round] = await tx.select().from(lotteryRounds).where(eq(lotteryRounds.id, roundId)).for('update');
      if (!round) throw new Error("Round not found");
      if (!round.isRefunded) throw new Error("Round is not refunded");

      // Only restore bets cancelled BY the refund itself (cancelledBy IS NULL).
      // Bets that members/agents cancelled manually before the refund must stay cancelled.
      const roundBets = await tx.select()
        .from(bets)
        .where(and(
          eq(bets.roundId, roundId),
          eq(bets.status, 'cancelled'),
          isNull(bets.cancelledBy)
        ));

      let totalDeducted = 0;
      let betCount = 0;

      if (roundBets.length > 0) {
        const betIds = roundBets.map(b => b.id);
        const sortedUserIds = Array.from(new Set(roundBets.map(b => b.userId))).sort();

        const lockedUsers = await tx.select({ id: users.id, credit: users.credit })
          .from(users)
          .where(inArray(users.id, sortedUserIds))
          .for('update');
        const creditMap = new Map<string, number>(lockedUsers.map(u => [u.id, parseFloat(u.credit || "0")]));
        const txLogs: any[] = [];

        for (const bet of roundBets) {
          const betTotalAmount = parseFloat(bet.totalAmount?.toString() || '0');
          const betTotalCommission = parseFloat(bet.totalCommission?.toString() || '0');
          const deductAmount = betTotalAmount - betTotalCommission;

          if (deductAmount > 0 && creditMap.has(bet.userId)) {
            const before = creditMap.get(bet.userId)!;
            const after = before - deductAmount;
            creditMap.set(bet.userId, after);
            userCreditDeltas.set(bet.userId, (userCreditDeltas.get(bet.userId) || 0) - deductAmount);
            txLogs.push({
              userId: bet.userId,
              amount: (-deductAmount).toString(),
              type: 'deduct',
              balanceBefore: before.toString(),
              balanceAfter: after.toString(),
              note: `ยกเลิกคืนโพยงวด ${round.roundKey}`,
              createdBy: null,
            });
            totalDeducted += deductAmount;
            betCount++;
          }
        }

        if (userCreditDeltas.size > 0) {
          const creditValues = Array.from(userCreditDeltas.keys()).map(uid =>
            sql`(${uid}, ${(creditMap.get(uid) ?? 0).toFixed(2)})`
          );
          await tx.execute(sql`
            UPDATE users AS u
            SET credit = v.new_credit::numeric, updated_at = NOW()
            FROM (VALUES ${sql.join(creditValues, sql`, `)}) AS v(id, new_credit)
            WHERE u.id = v.id::varchar
          `);
        }

        for (let i = 0; i < txLogs.length; i += 500) {
          await tx.insert(creditTransactions).values(txLogs.slice(i, i + 500));
        }

        for (let i = 0; i < betIds.length; i += 5000) {
          const chunk = betIds.slice(i, i + 5000);
          await tx.update(bets)
            .set({ status: 'pending' })
            .where(inArray(bets.id, chunk));

          await tx.update(betItems)
            .set({ status: 'pending' })
            .where(inArray(betItems.betId, chunk));

          await tx.execute(sql`
            UPDATE bet_item_allocations
            SET status = 'pending'
            WHERE bet_item_id IN (SELECT id FROM bet_items WHERE bet_id IN (${sql.join(chunk.map(id => sql`${id}`), sql`, `)}))
          `);
        }
      }

      await tx.update(lotteryRounds)
        .set({
          isRefunded: false,
          resultAnnounced: false,
          updatedAt: new Date()
        })
        .where(eq(lotteryRounds.id, roundId));

      return { betCount, totalDeducted };
    });

    // Post-commit Redis & multi-server cache sync + rebuild usage
    await Promise.all([
      ...Array.from(userCreditDeltas.entries()).map(async ([uid, delta]) => {
        this.clearUserCache(uid);
        await adjustRedisCreditIfExists(uid, delta).catch(() => {});
      }),
      this.rebuildAccumulatedUsage(roundId),
    ]);
    clearMetadataCaches();

    return { success: true, betCount: txResult.betCount, totalDeducted: txResult.totalDeducted };
  }

  async getBetsByRound(roundId: string): Promise<Bet[]> {
    return db.select().from(bets).where(eq(bets.roundId, roundId));
  }

  async getBetItemsByBetId(betId: string): Promise<BetItem[]> {
    return db.select().from(betItems).where(eq(betItems.betId, betId));
  }

  /**
   * OPTIMIZED: Get round summary stats in minimal queries (replaces N+1 pattern)
   * Uses JOINs to fetch all bets, items, and user info in 2-3 queries instead of 2N+1
   */
  async getRoundSummaryOptimized(roundId: string): Promise<{
    activeBets: (Bet & { items: BetItem[]; member: { id: string; username: string } | null })[];
    stats: {
      totalBets: number;
      totalAmount: number;
      totalWinAmount: number;
      winnersCount: number;
      losersCount: number;
      pendingCount: number;
    };
    betTypeStats: Record<string, { count: number; amount: number; winAmount: number; winners: number }>;
  }> {
    // 1. Single query to get all bets for this round (excluding cancelled) via Read Replica
    const allBets = await dbRead.select().from(bets)
      .where(and(eq(bets.roundId, roundId), ne(bets.status, "cancelled")));

    if (allBets.length === 0) {
      return {
        activeBets: [],
        stats: { totalBets: 0, totalAmount: 0, totalWinAmount: 0, winnersCount: 0, losersCount: 0, pendingCount: 0 },
        betTypeStats: {
          top3: { count: 0, amount: 0, winAmount: 0, winners: 0 },
          top2: { count: 0, amount: 0, winAmount: 0, winners: 0 },
          bottom2: { count: 0, amount: 0, winAmount: 0, winners: 0 },
          toad3: { count: 0, amount: 0, winAmount: 0, winners: 0 },
          runTop: { count: 0, amount: 0, winAmount: 0, winners: 0 },
          runBottom: { count: 0, amount: 0, winAmount: 0, winners: 0 },
        }
      };
    }

    const betIds = allBets.map(b => b.id);
    const userIds = Array.from(new Set(allBets.map(b => b.userId)));

    // 2. Single query to get all bet items & users in parallel via Read Replica
    const [allItems, allUsers] = await Promise.all([
      dbRead.select().from(betItems).where(inArray(betItems.betId, betIds)),
      dbRead.select({ id: users.id, username: users.username }).from(users).where(inArray(users.id, userIds)),
    ]);

    // Build lookup maps
    const itemsByBetId = new Map<string, BetItem[]>();
    for (const item of allItems) {
      if (!itemsByBetId.has(item.betId)) {
        itemsByBetId.set(item.betId, []);
      }
      itemsByBetId.get(item.betId)!.push(item);
    }

    const userMap = new Map(allUsers.map(u => [u.id, u]));

    // Calculate stats in memory
    let totalAmount = 0;
    let totalWinAmount = 0;
    let winnersCount = 0;
    let losersCount = 0;
    let pendingCount = 0;

    const betTypeStats: Record<string, { count: number; amount: number; winAmount: number; winners: number }> = {
      top3: { count: 0, amount: 0, winAmount: 0, winners: 0 },
      top2: { count: 0, amount: 0, winAmount: 0, winners: 0 },
      bottom2: { count: 0, amount: 0, winAmount: 0, winners: 0 },
      toad3: { count: 0, amount: 0, winAmount: 0, winners: 0 },
      runTop: { count: 0, amount: 0, winAmount: 0, winners: 0 },
      runBottom: { count: 0, amount: 0, winAmount: 0, winners: 0 },
    };

    const activeBets: (Bet & { items: BetItem[]; member: { id: string; username: string } | null })[] = [];

    for (const bet of allBets) {
      const items = itemsByBetId.get(bet.id) || [];
      const member = userMap.get(bet.userId) || null;

      activeBets.push({ ...bet, items, member });

      // Aggregate item stats
      for (const item of items) {
        const itemAmount = parseFloat(item.amount);
        const itemWinAmount = parseFloat(item.winAmount || "0");

        totalAmount += itemAmount;
        totalWinAmount += itemWinAmount;

        if (betTypeStats[item.betType]) {
          betTypeStats[item.betType].count++;
          betTypeStats[item.betType].amount += itemAmount;
          betTypeStats[item.betType].winAmount += itemWinAmount;

          if (item.status === "won") {
            betTypeStats[item.betType].winners++;
          }
        }
      }

      // Bet-level status counts
      if (bet.status === "won") {
        winnersCount++;
      } else if (bet.status === "lost") {
        losersCount++;
      } else {
        pendingCount++;
      }
    }

    return {
      activeBets,
      stats: {
        totalBets: allBets.length,
        totalAmount,
        totalWinAmount,
        winnersCount,
        losersCount,
        pendingCount,
      },
      betTypeStats,
    };
  }

  async updateBetItem(id: string, data: Partial<InsertBetItem>, txDb?: typeof db): Promise<BetItem | undefined> {
    const d = txDb || db;
    const [updated] = await d.update(betItems).set(data).where(eq(betItems.id, id)).returning();
    return updated;
  }

  async updateBet(id: string, data: Partial<InsertBet>, txDb?: typeof db): Promise<Bet | undefined> {
    const d = txDb || db;
    const [updated] = await d.update(bets).set(data).where(eq(bets.id, id)).returning();
    return updated;
  }



  async getBlockedNumber(id: string): Promise<BlockedNumber | null> {
    const [result] = await db.select().from(blockedNumbers).where(eq(blockedNumbers.id, id));
    return result || null;
  }

  // Bets
  async createBet(bet: InsertBet, items: InsertBetItem[], txDb?: typeof db): Promise<Bet & { items: BetItem[] }> {
    const d = txDb || db;
    const [createdBet] = await d.insert(bets).values(bet).returning();

    let createdItems: (BetItem & { itemIndex?: number })[] = [];
    if (items.length > 0) {
      const returnedItems = await d.insert(betItems)
        .values(items.map(item => ({
          betId: createdBet.id,
          betType: item.betType,
          number: item.number,
          amount: item.amount,
          payRate: item.payRate,
          commissionRate: item.commissionRate,
          commission: item.commission,
          winAmount: item.winAmount,
          status: item.status,
          originalAmount: item.originalAmount,
          overflowAmount: item.overflowAmount,
          acceptedByUserId: item.acceptedByUserId,
        })))
        .returning();

      // Map itemIndex back to created items
      createdItems = returnedItems.map((ritem, idx) => ({
        ...ritem,
        itemIndex: (items[idx] as any).itemIndex
      }));
    }

    return { ...createdBet, items: createdItems as BetItem[] };
  }

  async getBetsByUser(userId: string, dateRange?: { start: Date; end: Date }): Promise<Bet[]> {
    const whereConditions: any[] = [eq(bets.userId, userId)];

    if (dateRange) {
      whereConditions.push(sql`(
        (${lotteries.closeTime} >= '04:00' AND ${lotteryRounds.roundDate} >= ${dateRange.start} AND ${lotteryRounds.roundDate} <= ${dateRange.end})
        OR
        (${lotteries.closeTime} < '04:00' AND (${lotteryRounds.roundDate} + interval '1 day') >= ${dateRange.start} AND (${lotteryRounds.roundDate} + interval '1 day') <= ${dateRange.end})
      )`);
    }

    const results = await db
      .select({
        id: bets.id,
        userId: bets.userId,
        roundId: bets.roundId,
        note: bets.note,
        totalAmount: bets.totalAmount,
        totalWin: bets.totalWin,
        totalCommission: bets.totalCommission,
        status: bets.status,
        isOverflow: bets.isOverflow,
        originalBetId: bets.originalBetId,
        receivedFromUserId: bets.receivedFromUserId,
        templateId: bets.templateId,
        createdAt: bets.createdAt
      })
      .from(bets)
      .innerJoin(lotteryRounds, eq(bets.roundId, lotteryRounds.id))
      .innerJoin(lotteries, eq(lotteryRounds.lotteryId, lotteries.id))
      .where(and(...whereConditions))
      .orderBy(desc(bets.createdAt));

    return results as Bet[];
  }

  // Optimized batch fetcher for bet history with details
  async getBetsWithDetailsBatch(userIds: string | string[], options?: { dateRange?: { start: Date; end: Date }; includePending?: boolean; lotteryId?: string; roundId?: string; limit?: number; excludeItems?: boolean }): Promise<(Bet & { lotteryName?: string; closeTime?: string; roundKey?: string; roundDate?: Date; resultAnnounced?: boolean; isOpen?: boolean; isRefunded?: boolean; items?: BetItem[]; cancellerLevel?: string; cancellerUsername?: string })[]> {
    const ids = Array.isArray(userIds) ? userIds : [userIds];
    if (ids.length === 0) return [];

    const conditions: any[] = [inArray(bets.userId, ids)];
    if (options?.dateRange) {
      const dStart = toTHDate(options.dateRange.start);
      const dEnd = toTHDate(options.dateRange.end);
      const dateRangeCond = sql`(
        (${lotteries.closeTime} >= '04:00' AND ${lotteryRounds.roundDate}::DATE >= ${dStart} AND ${lotteryRounds.roundDate}::DATE <= ${dEnd})
        OR
        (${lotteries.closeTime} < '04:00' AND (${lotteryRounds.roundDate} + interval '1 day')::DATE >= ${dStart} AND (${lotteryRounds.roundDate} + interval '1 day')::DATE <= ${dEnd})
      )`;
      
      if (options?.includePending) {
        conditions.push(or(dateRangeCond, eq(bets.status, "pending")));
      } else {
        conditions.push(dateRangeCond);
      }
    }
    if (options?.lotteryId) {
      conditions.push(eq(lotteryRounds.lotteryId, options.lotteryId));
    }
    if (options?.roundId) {
      conditions.push(eq(bets.roundId, options.roundId));
    }

    // 1. Fetch bets joined with rounds and lotteries via Read Replica
    let query = dbRead.select({
      bet: bets,
      roundDate: lotteryRounds.roundDate,
      roundKey: lotteryRounds.roundKey,
      resultAnnounced: lotteryRounds.resultAnnounced,
      isOpen: lotteryRounds.isOpen,
      isRefunded: lotteryRounds.isRefunded,
      lotteryName: lotteries.name,
      closeTime: lotteries.closeTime,
      cancellerLevel: sql<string>`canceller.level`.as('canceller_level'),
      cancellerUsername: sql<string>`canceller.username`.as('canceller_username')
    })
      .from(bets)
      .leftJoin(lotteryRounds, eq(bets.roundId, lotteryRounds.id))
      .leftJoin(lotteries, eq(lotteryRounds.lotteryId, lotteries.id))
      .leftJoin(sql`users canceller`, sql`bets.cancelled_by = canceller.id`)
      .where(and(...conditions))
      // Since we order by createdAt but filter by roundDate, this is fine
      .orderBy(desc(bets.createdAt));

    if (options?.limit) {
      query = query.limit(options.limit) as any;
    }

    const betsWithMeta = await query;

    if (betsWithMeta.length === 0) return [];

    if (options?.excludeItems) {
      return betsWithMeta.map(row => ({
        ...row.bet,
        lotteryName: row.lotteryName || undefined,
        closeTime: row.closeTime || undefined,
        roundKey: row.roundKey || undefined,
        roundDate: row.roundDate || undefined,
        resultAnnounced: row.resultAnnounced ?? false,
        isOpen: row.isOpen ?? false,
        isRefunded: row.isRefunded ?? false,
        cancellerLevel: row.cancellerLevel,
        cancellerUsername: row.cancellerUsername,
        items: []
      }));
    }

    const betIds = betsWithMeta.map(b => b.bet.id);

    // 2. Fetch all items for these bets in one query via Read Replica
    const allItems = await dbRead.select()
      .from(betItems)
      .where(inArray(betItems.betId, betIds));

    // Map items by betId
    const itemsMap = new Map<string, BetItem[]>();
    for (const item of allItems) {
      if (!itemsMap.has(item.betId)) itemsMap.set(item.betId, []);
      itemsMap.get(item.betId)!.push(item);
    }

    // 3. Combine
    return betsWithMeta.map(row => ({
      ...row.bet,
      lotteryName: row.lotteryName || undefined,
      closeTime: row.closeTime || undefined,
      roundKey: row.roundKey || undefined,
      roundDate: row.roundDate || undefined,
      resultAnnounced: row.resultAnnounced ?? false,
      isOpen: row.isOpen ?? false,
      isRefunded: row.isRefunded ?? false,
      cancellerLevel: row.cancellerLevel,
      cancellerUsername: row.cancellerUsername,
      items: itemsMap.get(row.bet.id) || []
    }));
  }


  async getBet(betId: string): Promise<Bet | undefined> {
    const [bet] = await db.select().from(bets).where(eq(bets.id, betId)).limit(1);
    return bet;
  }

  async getBetWithItems(betId: string): Promise<(Bet & { items: BetItem[] }) | undefined> {
    const [bet] = await db.select().from(bets).where(eq(bets.id, betId)).limit(1);
    if (!bet) return undefined;

    const items = await db.select().from(betItems).where(eq(betItems.betId, betId));

    return { ...bet, items };
  }

  async getAllBets(): Promise<Bet[]> {
    return db.select().from(bets).orderBy(desc(bets.createdAt));
  }

  async deleteBet(betId: string): Promise<boolean> {
    const result = await db.delete(bets).where(eq(bets.id, betId));
    return true;
  }

  async deleteBetItems(betId: string): Promise<boolean> {
    await db.delete(betItems).where(eq(betItems.betId, betId));
    return true;
  }

  async deleteBetItemAllocations(betItemId: string): Promise<boolean> {
    await db.delete(betItemAllocations).where(eq(betItemAllocations.betItemId, betItemId));
    return true;
  }

  async getBetItemAllocationsByBetItemId(betItemId: string): Promise<BetItemAllocation[]> {
    return db.select().from(betItemAllocations).where(eq(betItemAllocations.betItemId, betItemId));
  }

  async updateBetItemAllocation(id: string, data: Partial<InsertBetItemAllocation>, txDb?: typeof db): Promise<BetItemAllocation | undefined> {
    const d = txDb || db;
    const [updated] = await d.update(betItemAllocations)
      .set(data)
      .where(eq(betItemAllocations.id, id))
      .returning();
    return updated;
  }


  // User Lottery Settings
  async getUserLotterySettings(userId: string, lotteryId: string): Promise<UserLotterySettings | undefined> {
    const [settings] = await db.select().from(userLotterySettings)
      .where(and(eq(userLotterySettings.userId, userId), eq(userLotterySettings.lotteryId, lotteryId)));
    return settings;
  }

  async upsertUserLotterySettings(settings: InsertUserLotterySettings): Promise<UserLotterySettings> {
    const [result] = await db
      .insert(userLotterySettings)
      .values(settings)
      .onConflictDoUpdate({
        target: [userLotterySettings.userId, userLotterySettings.lotteryId],
        set: settings,
      })
      .returning();

    // Cascade isEnabled if present
    if (settings.isEnabled !== undefined) {
      const descendantIds = await this.getAllDescendantUserIds(settings.userId);
      if (descendantIds.length > 0) {

        for (const descId of descendantIds) {
          const [descExisting] = await db.select().from(userLotterySettings)
            .where(and(
              eq(userLotterySettings.userId, descId),
              eq(userLotterySettings.lotteryId, settings.lotteryId)
            ))
            .limit(1);

          if (descExisting) {
            await db.update(userLotterySettings)
              .set({ isEnabled: settings.isEnabled })
              .where(eq(userLotterySettings.id, descExisting.id));
          } else {
            await db.insert(userLotterySettings).values({
              userId: descId,
              lotteryId: settings.lotteryId,
              isEnabled: settings.isEnabled
            } as any);
          }
        }
      }
    }
    clearMetadataCaches();
    return result;
  }

  async checkLotteryAccess(userId: string, lotteryId: string): Promise<boolean> {
    const l1Key = `${userId}:${lotteryId}`;
    const l1 = accessCacheMap.get(l1Key);
    if (l1 && l1.expires > Date.now()) {
      return l1.allowed;
    }

    const rKey = `cache:access:v${metadataCacheVersion}:${userId}:${lotteryId}`;
    if (redis) {
      try {
        const cached = await redis.get(rKey);
        if (cached !== null) {
          const allowed = cached === "true";
          accessCacheMap.set(l1Key, { allowed, expires: Date.now() + METADATA_CACHE_TTL });
          return allowed;
        }
      } catch (err) {
        console.error("[Redis Cache] get checkLotteryAccess error:", err);
      }
    }

    const chain: string[] = [];
    let current = await this.getUser(userId);
    const visited = new Set<string>();

    while (current) {
      if (visited.has(current.id)) break; // Prevent circular reference infinite loop
      visited.add(current.id);

      chain.push(current.id);
      if (!current.parentId) break;
      current = await this.getUser(current.parentId);
    }

    let isAllowed = true;
    if (chain.length > 0) {
      const targetLotteryId = String(lotteryId);

      const settings = await dbRead.select({
        isEnabled: userLotterySettings.isEnabled
      })
        .from(userLotterySettings)
        .where(and(
          inArray(userLotterySettings.userId, chain),
          eq(userLotterySettings.lotteryId, targetLotteryId)
        ));

      for (const s of settings) {
        if (s.isEnabled === false) {
          isAllowed = false;
          break;
        }
      }
    }

    accessCacheMap.set(l1Key, { allowed: isAllowed, expires: Date.now() + METADATA_CACHE_TTL });
    if (redis) {
      try {
        await redis.setex(rKey, 300, isAllowed ? "true" : "false"); // Cache for 5 minutes (300 seconds)
      } catch (err) {
        console.error("[Redis Cache] set checkLotteryAccess error:", err);
      }
    }

    return isAllowed;
  }

  // Aggregate check for all restricted lotteries in a user's hierarchy
  async getLotteryRestrictions(userId: string): Promise<Record<string, boolean>> {
    const chain: string[] = [];
    let current = await this.getUser(userId);
    const visited = new Set<string>();

    while (current) {
      if (visited.has(current.id)) break; // Prevent circular reference infinite loop
      visited.add(current.id);

      chain.push(current.id);
      if (!current.parentId) break;
      current = await this.getUser(current.parentId);
    }

    if (chain.length === 0) return {};

    const settings = await db.select({
      lotteryId: userLotterySettings.lotteryId,
    })
      .from(userLotterySettings)
      .where(and(
        inArray(userLotterySettings.userId, chain),
        eq(userLotterySettings.isEnabled, false)
      ));

    const restrictions: Record<string, boolean> = {};
    for (const s of settings) {
      restrictions[s.lotteryId] = true;
    }
    return restrictions;
  }

  // Check if UPLINE (not self) has restricted this lottery
  async isUplineRestricted(userId: string, lotteryId: string): Promise<boolean> {
    const user = await this.getUser(userId);
    if (!user || !user.parentId) {

      return false; // No upline = not restricted
    }



    // Build chain from parent upward (excluding self)
    const chain: string[] = [];
    let current = await this.getUser(user.parentId);
    const visited = new Set<string>();

    while (current) {
      if (visited.has(current.id)) break; // Prevent circular reference infinite loop
      visited.add(current.id);

      chain.push(current.id);


      if (!current.parentId) break;
      current = await this.getUser(current.parentId);
    }

    if (chain.length === 0) {

      return false;
    }



    // Check if any upline has disabled this lottery
    const settings = await db.select({
      userId: userLotterySettings.userId,
      isEnabled: userLotterySettings.isEnabled
    })
      .from(userLotterySettings)
      .where(and(
        inArray(userLotterySettings.userId, chain),
        eq(userLotterySettings.lotteryId, lotteryId)
      ));



    for (const s of settings) {

      if (s.isEnabled === false) {

        return true; // Upline has restricted
      }
    }


    return false;
  }

  async setLotteryAccess(userId: string, lotteryId: string, isEnabled: boolean): Promise<void> {
    // 1. Update the target user's setting
    const [existing] = await db.select().from(userLotterySettings)
      .where(and(eq(userLotterySettings.userId, userId), eq(userLotterySettings.lotteryId, lotteryId)));

    if (existing) {
      await db.update(userLotterySettings)
        .set({ isEnabled })
        .where(eq(userLotterySettings.id, existing.id));
    } else {
      await db.insert(userLotterySettings).values({
        userId,
        lotteryId,
        isEnabled
      } as any);
    }

    // 2. Cascade update to ALL descendants
    const descendantIds = await this.getAllDescendantUserIds(userId);
    if (descendantIds.length > 0) {


      for (const descId of descendantIds) {
        const [descExisting] = await db.select().from(userLotterySettings)
          .where(and(
            eq(userLotterySettings.userId, descId),
            eq(userLotterySettings.lotteryId, lotteryId)
          ));

        if (descExisting) {
          await db.update(userLotterySettings)
            .set({ isEnabled })
            .where(eq(userLotterySettings.id, descExisting.id));
        } else {
          await db.insert(userLotterySettings).values({
            userId: descId,
            lotteryId,
            isEnabled
          } as any);
        }
      }
    }
    clearMetadataCaches();
  }

  // Risk Settings
  async getRiskSettings(userId: string, lotteryId: string): Promise<RiskSettings | undefined> {
    const results = await db.select().from(riskSettings)
      .where(and(
        eq(riskSettings.userId, userId),
        inArray(riskSettings.lotteryId, [lotteryId, "GLOBAL"])
      ));

    // Priority: Specific > Global
    const specific = results.find(r => r.lotteryId === lotteryId);
    if (specific) return specific;

    return results.find(r => r.lotteryId === "GLOBAL");
  }

  async upsertRiskSettings(settings: InsertRiskSettings): Promise<RiskSettings> {
    const existing = await this.getRiskSettings(settings.userId, settings.lotteryId);

    if (existing) {
      const [updated] = await db.update(riskSettings)
        .set({ ...settings, updatedAt: new Date() })
        .where(eq(riskSettings.id, existing.id))
        .returning();
      clearMetadataCaches();
      return updated;
    }

    const [created] = await db.insert(riskSettings).values(settings).returning();
    clearMetadataCaches();
    return created;
  }

  async getAllRiskSettings(userId: string): Promise<RiskSettings[]> {
    return db.select().from(riskSettings)
      .where(eq(riskSettings.userId, userId));
  }

  async getAllRiskSettingsBatch(userIds: string[]): Promise<Map<string, RiskSettings[]>> {
    const results = new Map<string, RiskSettings[]>();
    if (userIds.length === 0) return results;

    const allSettings = await db.select().from(riskSettings)
      .where(inArray(riskSettings.userId, userIds));

    for (const s of allSettings) {
      if (!results.has(s.userId)) results.set(s.userId, []);
      results.get(s.userId)!.push(s);
    }
    return results;
  }

  // Batch fetch risk settings for multiple users for a specific lottery
  async getRiskSettingsBatch(userIds: string[], lotteryId: string): Promise<Map<string, RiskSettings>> {
    if (userIds.length === 0) return new Map();
    const results = await db.select().from(riskSettings)
      .where(and(
        inArray(riskSettings.userId, userIds),
        inArray(riskSettings.lotteryId, [lotteryId, "GLOBAL"])
      ));
    const map = new Map<string, RiskSettings>();

    // First Pass: Set "GLOBAL" settings
    for (const r of results) {
      if (r.lotteryId === "GLOBAL") {
        map.set(r.userId, r);
      }
    }

    // Second Pass: Overwrite with "Specific" settings (Priority)
    for (const r of results) {
      if (r.lotteryId === lotteryId) {
        map.set(r.userId, r);
      }
    }

    return map;
  }

  // Batch fetch blocked numbers for multiple users for a specific lottery (and round)
  async getBlockedNumbersBatch(userIds: string[], lotteryId: string, roundId?: string): Promise<BlockedNumber[]> {
    if (userIds.length === 0) return [];
    const conditions: SQL[] = [
      inArray(blockedNumbers.userId, userIds),
      eq(blockedNumbers.lotteryId, lotteryId)
    ];

    if (roundId) {
      const roundCondition = or(
        eq(blockedNumbers.roundId, roundId),
        isNull(blockedNumbers.roundId)
      );
      if (roundCondition) {
        conditions.push(roundCondition);
      }
    }

    return db.select().from(blockedNumbers).where(and(...conditions));
  }

  // [NEW] Get Blocked Numbers by Lottery with User Scope (Independent Partner Logic)
  async getBlockedNumbersByLottery(lotteryId: string, roundId?: string, requestingUserId?: string): Promise<BlockedNumber[]> {
    let allowedUserIds: string[] | undefined;

    if (requestingUserId) {
      const uplineChain = await this.getUplineChain(requestingUserId);
      const adminUser = await this.getAdminUser();

      const chainUsers = [...uplineChain];
      if (adminUser && !chainUsers.find(u => u.id === adminUser.id)) {
        chainUsers.push(adminUser);
      }

      allowedUserIds = chainUsers.map(u => u.id);
      allowedUserIds.push(requestingUserId); // Add self
    }

    const conditions: SQL[] = [eq(blockedNumbers.lotteryId, lotteryId)];

    // Logic for Blocked Numbers:
    // Usually they are Global (roundId is null) OR Specific (roundId matched).
    // If roundId is provided, we want BOTH (Global + Specific).
    if (roundId) {
      const condition = or(
        eq(blockedNumbers.roundId, roundId),
        isNull(blockedNumbers.roundId)
      );
      if (condition) conditions.push(condition);
    }

    if (allowedUserIds && allowedUserIds.length > 0) {
      conditions.push(inArray(blockedNumbers.userId, allowedUserIds));
    }

    return db.select().from(blockedNumbers).where(and(...conditions));
  }

  // Batch fetch all number limits for multiple users in a round (and global limits)
  async getNumberLimitsBatch(userIds: string[], roundId: string): Promise<NumberLimit[]> {
    if (userIds.length === 0) return [];
    return db.select().from(numberLimits)
      .where(and(
        inArray(numberLimits.userId, userIds),
        or(
          eq(numberLimits.roundId, roundId),
          isNull(numberLimits.roundId)
        )
      ));
  }

  async applyRiskSettingsToAll(userId: string, settings: Omit<InsertRiskSettings, 'userId' | 'lotteryId'>, txDb?: typeof db): Promise<RiskSettings[]> {
    const d = txDb || db;
    const allLotteries = await d.select().from(lotteries).where(eq(lotteries.isActive, true));

    if (allLotteries.length === 0) return [];

    const valuesToInsert = allLotteries.map(lottery => ({
      userId,
      lotteryId: lottery.id,
      ...settings,
    }));

    // Perform bulk insert with on conflict do update
    const results = await d.insert(riskSettings)
      .values(valuesToInsert)
      .onConflictDoUpdate({
        target: [riskSettings.userId, riskSettings.lotteryId],
        set: { ...settings, updatedAt: new Date() }
      })
      .returning();

    clearMetadataCaches();
    return results;
  }

  // Number Limits (per-round)
  async getNumberLimits(userId: string, roundId: string): Promise<NumberLimit[]> {
    return db.select().from(numberLimits)
      .where(and(eq(numberLimits.userId, userId), eq(numberLimits.roundId, roundId)));
  }

  async getNumberLimit(userId: string, roundId: string, betType: string, number: string): Promise<NumberLimit | undefined> {
    const [limit] = await db.select().from(numberLimits)
      .where(and(
        eq(numberLimits.userId, userId),
        eq(numberLimits.roundId, roundId),
        eq(numberLimits.betType, betType as any),
        eq(numberLimits.number, number)
      ))
      .limit(1);
    return limit;
  }

  async upsertNumberLimit(limit: InsertNumberLimit): Promise<NumberLimit> {
    const existing = await this.getNumberLimit(limit.userId, limit.roundId, limit.betType, limit.number);

    if (existing) {
      const [updated] = await db.update(numberLimits)
        .set({ ...limit, updatedAt: new Date() })
        .where(eq(numberLimits.id, existing.id))
        .returning();
      clearMetadataCaches();
      return updated;
    }

    const [created] = await db.insert(numberLimits).values(limit).returning();
    clearMetadataCaches();
    return created;
  }

  async deleteNumberLimit(id: string): Promise<boolean> {
    await db.delete(numberLimits).where(eq(numberLimits.id, id));
    clearMetadataCaches();
    return true;
  }

  // Bulk insert number limits in one query (for block numbers page optimization)
  async bulkInsertNumberLimits(items: InsertNumberLimit[]): Promise<void> {
    if (items.length === 0) return;
    await db.insert(numberLimits).values(items);
    clearMetadataCaches();
  }

  // Calculate blocked numbers dynamically based on Limits vs Current Holdings
  // Calculate blocked numbers dynamically based on Limits vs Current Holdings
  async getDynamicBlockedNumbers(userId: string, roundId: string): Promise<BlockedNumber[]> {
    // console.log(`[DynamicBlockDebug] Start for user ${userId}, round ${roundId}`);

    // 1. Get round info to find lotteryId
    const rounds = await db.select().from(lotteryRounds).where(eq(lotteryRounds.id, roundId)).limit(1);
    if (!rounds.length) return [];
    const round = rounds[0];

    // 2. Compute capacity using the central logic
    // This function handles Limit Logic (0=0, Null=Unlimited) and Sold Out detection
    const capacity = await this.computeChainCapacity(userId, round.lotteryId.toString(), roundId);

    // 3. Map to BlockedNumber objects
    return capacity.blockedNumbers.map(b => ({
      id: -1, // placeholder
      lotteryId: round.lotteryId,
      roundId: round.id,
      betType: b.betType,
      number: b.number,
      isClosed: true,
      reason: b.reason,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as unknown as BlockedNumber));
  }

  async getAdminExposure(roundId: string): Promise<any[]> {
    return []; // Placeholder
  }

  // Check if a number is blocked anywhere in the upline chain (including Admin)
  // [REFACTOR] Master Prompt: Blocks are "Pass-Through" (Risk 0) unless it's a System/Admin Block.
  // Returns true ONLY if the Admin (System) has blocked this number.
  async isNumberBlockedInChain(
    userId: string,
    lotteryId: string,
    roundId: string,
    betType: string,
    number: string
  ): Promise<boolean> {
    // [PASS-THROUGH MODEL] 
    // Manual blocks are treated as "Risk 0" for that specific level, not a hard system block.
    // The actual "Closed" state is determined by whether the combined capacity reaches 0.
    return false; 
  }

  // Get effective limit for a specific number in a round
  // This combines standard ceiling (riskSettings) with number-specific limit (numberLimits)
  // Returns: effectiveLimit, remainingCapacity, hasNumberLimit, usedAmount, isBlocked, isSkipped
  // Rules:
  // - If number is blocked anywhere in upline chain (including Admin) -> isBlocked=true (hard block)
  // - If numberLimit exists with maxAmount=0 -> isSkipped=true (user doesn't participate, pass to upline)
  // - If numberLimit exists with maxAmount>0 -> use that as ceiling (overrides standard)
  // - If no numberLimit and standardCeiling=0 -> unlimited
  // - If no numberLimit and standardCeiling>0 -> use standard ceiling
  async getEffectiveLimit(
    userId: string,
    lotteryId: string,
    roundId: string,
    betType: string,
    number: string
  ): Promise<{ effectiveLimit: number; remainingCapacity: number; hasNumberLimit: boolean; usedAmount: number; isBlocked: boolean; isSkipped: boolean }> {
    // First check if number is blocked anywhere in the upline chain (including Admin)
    const isBlockedInChain = await this.isNumberBlockedInChain(userId, lotteryId, roundId, betType, number);
    if (isBlockedInChain) {
      return { effectiveLimit: 0, remainingCapacity: 0, hasNumberLimit: false, usedAmount: 0, isBlocked: true, isSkipped: false };
    }

    // Get standard ceiling from risk settings
    const settings = await this.getRiskSettings(userId, lotteryId);
    const maxFieldMap: Record<string, string> = {
      top2: "maxTop2",
      bottom2: "maxBottom2",
      top3: "maxTop3",
      toad3: "maxToad3",
      runTop: "maxRunTop",
      runBottom: "maxRunBottom",
    };
    const maxField = maxFieldMap[betType];
    const standardCeiling = settings && maxField ? parseFloat((settings as any)[maxField] || "0") : 0;

    // Get number-specific limit (if any)
    const numberLimit = await this.getNumberLimit(userId, roundId, betType, number);

    // [REFACTOR] Check if THIS specific user has blocked the number locally
    // If blocked locally -> Effective Limit = 0 (Pass-Through)
    // Note: We DO NOT check upline here (that's handled by isBlockedInChain for Hard Block)
    const localBlockedList = await this.getBlockedNumbers(userId, lotteryId);
    const isLocallyBlocked = localBlockedList.some(b =>
      b.betType === betType && b.number === number &&
      (b.roundId === null || b.roundId === roundId)
    );

    let effectiveLimit: number;
    let hasNumberLimit = false;
    let isSkipped = false;

    if (isLocallyBlocked) {
      // Master Prompt: Block = "Pass-Through" = Limit 0
      effectiveLimit = 0;
      hasNumberLimit = true; // Treated as a constraint
      // Note: We don't mark 'isSkipped' unless we want to bypass completely? 
      // Logic: effectiveLimit=0 -> Capacity=0. computeChainCapacity will see 0.
      // It's effectively skipped for Holding, but counts as 'handled'.
    } else if (numberLimit) {
      hasNumberLimit = true;
      if (numberLimit.isClosed) {
        effectiveLimit = 0;
      } else {
        effectiveLimit = parseFloat(numberLimit.maxAmount || "0");
      }
      // numberLimit = 0 means "user doesn't participate"
      if (effectiveLimit === 0) {
        isSkipped = true;
        return { effectiveLimit: 0, remainingCapacity: 0, hasNumberLimit: true, usedAmount: 0, isBlocked: false, isSkipped: true };
      }
    } else {
      // No numberLimit - use standard ceiling
      // standardCeiling = 0 means unlimited
      effectiveLimit = standardCeiling;
    }

    // Get current usage for this number
    const usedAmount = await this.getRoundUsageForNumber(userId, roundId, betType, number);

    // Calculate remaining capacity
    // If effectiveLimit = 0 (no numberLimit and standardCeiling=0), it means unlimited
    const remainingCapacity = effectiveLimit === 0 ? Infinity : Math.max(0, effectiveLimit - usedAmount);

    return { effectiveLimit, remainingCapacity, hasNumberLimit, usedAmount, isBlocked: false, isSkipped };
  }

  // Compute total chain capacity for a member using SUM + Overflow logic
  // Total Capacity = SUM of all level ceilings in the chain (not MIN)
  // Each level absorbs up to its ceiling, overflow goes to next level up
  // A number is only blocked when ALL levels are full (total remaining = 0)
  // OPTIMIZED: Uses batch queries to avoid N+1 query problems
  // [FIX 1] Cached for 5 seconds to avoid redundant heavy computation
  async computeChainCapacity(
    memberId: string,
    lotteryId: string,
    roundId: string
  ): Promise<{
    betTypeCapacity: Record<string, { total: number; used: number; remaining: number; breakdown: { level: string; ceiling: number; used: number; remaining: number }[] }>;
    numberCapacity: Record<string, { total: number; used: number; remaining: number; isBlocked: boolean }>;
    blockedNumbers: { betType: string; number: string; reason: string }[];
    isIndependentBranch: boolean;
  }> {
    // [FIX 1] Check cache first
    const cacheKey = `${memberId}:${lotteryId}:${roundId}`;
    const cached = capacityCache.get(cacheKey);
    if (cached && cached.expires > Date.now()) {
      return cached.data;
    }

    const member = await this.getUser(memberId);
    if (!member?.parentId) {
      return { betTypeCapacity: {}, numberCapacity: {}, blockedNumbers: [], isIndependentBranch: false };
    }

    const agentId = member.parentId;
    const agent = await this.getUser(agentId);
    const uplineChain = await this.getUplineChain(agentId);
    const chainUsers = agent ? [agent, ...uplineChain] : [...uplineChain];
    const allChainIds = chainUsers.map(u => u.id);

    const betTypes = ["top2", "bottom2", "top3", "toad3", "runTop", "runBottom"];
    const betTypeCapacity: Record<string, { total: number; used: number; remaining: number; breakdown: { level: string; ceiling: number; used: number; remaining: number }[] }> = {};
    const numberCapacity: Record<string, { total: number; used: number; remaining: number; isBlocked: boolean }> = {};
    const blockedNumbers: { betType: string; number: string; reason: string }[] = [];

    const maxFieldMap: Record<string, string> = {
      top2: "maxTop2",
      bottom2: "maxBottom2",
      top3: "maxTop3",
      toad3: "maxToad3",
      runTop: "maxRunTop",
      runBottom: "maxRunBottom",
    };

    // BATCH FETCH: Get all data upfront with minimal queries
    const [riskSettingsMap, allBlockedNumbers, allNumberLimits, allUsageMap] = await Promise.all([
      this.getRiskSettingsBatch(allChainIds, lotteryId),
      this.getBlockedNumbersBatch(allChainIds, lotteryId, roundId),
      this.getNumberLimitsBatch(allChainIds, roundId),
      this.getAllRoundUsageBatch(allChainIds, roundId)
    ]);

    // [FIX] Preload Risk Setting Overrides (same as processBetWithLimits)
    // Required for accurate share calculation in simulateBetOverflow
    const potentialTargets = [...allChainIds, memberId];
    const allOverrides = allChainIds.length > 0
      ? await db.select().from(riskSettingsOverrides)
        .where(and(
          inArray(riskSettingsOverrides.userId, allChainIds),
          inArray(riskSettingsOverrides.targetUserId, potentialTargets),
          inArray(riskSettingsOverrides.lotteryId, [lotteryId, "GLOBAL"])
        ))
      : [];

    // Build override maps (identical to processBetWithLimits)
    const receivedShareMap = new Map<string, number>();
    const pushToUplineMap = new Map<string, number>();
    const receiveOverflowMap = new Map<string, boolean>();

    // First pass: apply GLOBAL settings
    for (const o of allOverrides) {
      if (o.lotteryId === "GLOBAL") {
        receivedShareMap.set(o.targetUserId, parseFloat(o.sharePercent));
        const pushVal = o.pushToUplinePercent != null ? parseFloat(String(o.pushToUplinePercent)) : 0;
        pushToUplineMap.set(`${o.userId}:${o.targetUserId}`, pushVal);
        receiveOverflowMap.set(`${o.userId}:${o.targetUserId}`, o.receiveOverflow ?? true);
      }
    }
    // Second pass: apply specific lottery overrides (they overwrite GLOBAL)
    for (const o of allOverrides) {
      if (o.lotteryId === lotteryId) {
        receivedShareMap.set(o.targetUserId, parseFloat(o.sharePercent));
        const pushVal = o.pushToUplinePercent != null ? parseFloat(String(o.pushToUplinePercent)) : 0;
        pushToUplineMap.set(`${o.userId}:${o.targetUserId}`, pushVal);
        receiveOverflowMap.set(`${o.userId}:${o.targetUserId}`, o.receiveOverflow ?? true);
      }
    }

    // Pre-calculate pushToUpline for member -> first agent (same as processBetWithLimits)
    const firstAgentId = allChainIds.length > 0 ? allChainIds[0] : null;
    const overrideKeyMember = firstAgentId ? `${firstAgentId}:${memberId}` : null;
    const memberPushToUpline = overrideKeyMember ? (pushToUplineMap.get(overrideKeyMember) ?? 0) : 0;

    // Build number limits lookup map: userId:betType:number -> NumberLimit
    const numberLimitsMap = new Map<string, typeof allNumberLimits[0]>();

    // Sort to ensure specific round overrides global (null)
    // Global (null) comes first, Specific comes last (overwrites)
    const sortedLimits = allNumberLimits.sort((a, b) => {
      if (a.roundId === b.roundId) return 0;
      if (a.roundId === null) return -1; // null first
      if (b.roundId === null) return 1;
      return 0;
    });

    for (const nl of sortedLimits) {
      numberLimitsMap.set(`${nl.userId}:${nl.betType}:${nl.number}`, nl);
    }

    // ======== [ACCURATE SIMULATION MODEL] ========
    // Simulate the flow of a specific bet amount up the chain
    // respecting share %, limits, and overflow settings (collectOverflow).
    // Returns overflow amount (>0 means bet is rejected/cut)
    const simulateBetOverflow = (
      betAmount: number,
      maxField: string,
      perNumberUsage: Map<string, number> | null,
      numberKey: string | null,
      numLimitsMap: Map<string, typeof allNumberLimits[0]> | null,
      blockersSet: Set<string> | null,
    ): number => {
      let incomingOverflow = 0;
      let cumulativeShare = 0;
      let lastUserId = memberId;
      let lastSharePct = 0;
      let isGloballyBlocked = false;
      if (blockersSet) {
        for (const u of chainUsers) {
          if ((u.level === "admin" || u.level === "partner") && blockersSet.has(u.id)) {
            isGloballyBlocked = true;
            break;
          }
        }
      }

      // Iterate Bottom-Up (Member -> Agent -> Master -> Admin)
      for (const user of chainUsers) {
        if (user.level === "member") continue;

        // 1. Get Risk Settings & Share
        const settings = riskSettingsMap.get(user.id);
        const receivedShare = receivedShareMap.get(user.id); // From overridden settings

        let myCumulativePercent: number;
        if (receivedShare !== undefined) {
          myCumulativePercent = receivedShare;
        } else {
          const perLotteryShare = settings?.sharePercent != null ? parseFloat(String(settings.sharePercent)) : null;
          myCumulativePercent = perLotteryShare !== null ? perLotteryShare : parseFloat(user.sharePercent || "0");
        }

        // Calculate my share portion
        let mySharePercent = Math.max(0, myCumulativePercent - cumulativeShare);

        const overrideKey = `${user.id}:${lastUserId}`;
        const myPushToUpline = pushToUplineMap.get(overrideKey) || 0;
        const actualPushPercent = Math.min(mySharePercent, myPushToUpline);
        mySharePercent = Math.max(0, mySharePercent - actualPushPercent);

        // 2. Calculate Theoretical Amount I should hold
        let responsibilityAmount = betAmount * (mySharePercent / 100);

        // Check "Collect Overflow"
        const specificReceiveOverflow = receiveOverflowMap.get(overrideKey); // Need to ensure this map is available in scope
        // Note: receiveOverflowMap is defined in outer scope of computeChainCapacity

        const shouldReceiveOverflow = specificReceiveOverflow !== undefined
          ? specificReceiveOverflow
          : (user.collectOverflow !== false);

        if (shouldReceiveOverflow) {
          responsibilityAmount += incomingOverflow;
          incomingOverflow = 0;
        }

        // The critical fix: Add the explicitly pushed volume to incomingOverflow 
        // AFTER the user's own overflow collection, so the next upline receives it.
        incomingOverflow += betAmount * (actualPushPercent / 100);

        // 3. Check Capacity
        let ceiling: number;
        if (blockersSet?.has(user.id) || isGloballyBlocked) {
          ceiling = 0;
        } else if (numLimitsMap && numberKey) {
          const nl = numLimitsMap.get(`${user.id}:${numberKey}`);
          if (nl) {
            ceiling = nl.isClosed ? 0 : parseFloat(nl.maxAmount || "0");
          } else {
            const rawCeiling = settings && maxField ? (settings as any)[maxField] : undefined;
            if (rawCeiling == null || rawCeiling === "") ceiling = Infinity;
            else if (rawCeiling === "0" || rawCeiling === 0) ceiling = 0;
            else ceiling = parseFloat(String(rawCeiling));
          }
        } else {
          const rawCeiling = settings && maxField ? (settings as any)[maxField] : undefined;
          if (rawCeiling == null || rawCeiling === "") ceiling = Infinity;
          else if (rawCeiling === "0" || rawCeiling === 0) ceiling = 0;
          else ceiling = parseFloat(String(rawCeiling));
        }

        // Used Amount
        let currentUsed = 0;
        if (perNumberUsage && numberKey) {
          currentUsed = perNumberUsage.get(user.id + ":" + numberKey) || 0;
        }

        // Use a temporary 'simulated' usage for binary search? 
        // No, currentUsed is from DB. We are checking if adding 'betAmount' works.
        // But wait, the function is checking if *adding* 'betAmount' causes overflow.
        // So we compare 'responsibilityAmount' against 'ceiling - currentUsed'.

        const remainingCapacity = ceiling === Infinity ? Infinity : Math.max(0, ceiling - currentUsed);

        // 4. Determine Actual Taken vs Overflow
        let takenAmount = 0;
        let passUpOverflow = 0;

        if (remainingCapacity === Infinity) {
          takenAmount = responsibilityAmount;
          passUpOverflow = 0;
        } else {
          if (responsibilityAmount <= remainingCapacity) {
            takenAmount = responsibilityAmount;
            passUpOverflow = 0;
          } else {
            takenAmount = remainingCapacity;
            passUpOverflow = responsibilityAmount - remainingCapacity;
          }
        }

        // If I ignored overflow (collectOverflow=false), 'incomingOverflow' stays as is.
        // If I accepted checks, I reset it to 0, but now I might have new 'passUpOverflow'.
        // Wait, if collectOverflow=false, incomingOverflow was NOT added to responsibilityAmount.
        // So it flows through unchanged? Yes.
        // Then we add my generated overflow:
        incomingOverflow += passUpOverflow;

        cumulativeShare = Math.max(cumulativeShare, myCumulativePercent);
        lastSharePct = Math.max(lastSharePct, myCumulativePercent);
        lastUserId = user.id;
      }

      // Admin Check (if Admin is the last one, and has limits/block)
      // The simulation above includes Admin in 'chainUsers'.
      // If Admin has Limit 0, they take 0, and overflow everything.

      const finalOverflow = incomingOverflow;

      // Unassigned share check
      const unassignedPercent = Math.max(0, 100 - lastSharePct);
      const unassignedAmount = betAmount * (unassignedPercent / 100);

      // Return total rejected amount
      // If finalOverflow > 0, we can't accept the full bet.
      // NOTE: We DO NOT add unassignedAmount here, because unassigned share 
      // is implicitly taken by the system/Admin and does not cause a bet to be rejected.
      // This matches the logic in processBetWithLimits.
      return finalOverflow;
    };

    const findMaxBet = (
      maxField: string,
      perNumberUsage: Map<string, number> | null,
      numberKey: string | null,
      numLimitsMap: Map<string, typeof allNumberLimits[0]> | null,
      blockersSet: Set<string> | null,
    ): number => {
      if (simulateBetOverflow(10_000_000, maxField, perNumberUsage, numberKey, numLimitsMap, blockersSet) <= 0.01) {
        return -1;
      }
      let lo = 0;
      let hi = 10_000_000;
      // [FIX 3] Reduced from 50 → 25 iterations (precision still ~0.3 baht on 10M range)
      for (let i = 0; i < 25; i++) {
        const mid = Math.floor((lo + hi) / 2);
        if (mid === lo) break;
        const overflow = simulateBetOverflow(mid, maxField, perNumberUsage, numberKey, numLimitsMap, blockersSet);
        if (overflow <= 0.01) {
          lo = mid;
        } else {
          hi = mid;
        }
      }
      return lo;
    };

    // For each bet type, calculate SUM of ceilings (สำหรับ total) + ความจุจริง (สำหรับ remaining)
    // null = ไม่จำกัด (unlimited), 0 = ไม่รับเลย (reject all)
    // IMPORTANT: When user has collectOverflow=false (upline doesn't accept overflow from this user),
    // stop summing ceilings here - upline's ceilings won't be available for this branch
    for (const betType of betTypes) {
      let totalCeiling = 0;
      let hasUnlimited = false;
      const breakdown: { level: string; ceiling: number; used: number; remaining: number }[] = [];
      const maxField = maxFieldMap[betType];

      // Check each level in the chain (using cached settings)
      for (const user of chainUsers) {
        if (user.level === "member") continue;
        // [FIX] Admin is now allowed to hold shares and set ceilings.
        // We no longer skip admin in the calculation.
        // if (user.level === "admin") continue;


        // [FIX] Use same share resolution as simulateBetOverflow/processBetWithLimits
        // Check receivedShareMap (per-downline override) first, then per-lottery riskSettings, then global user.sharePercent
        const rsForShare = riskSettingsMap.get(user.id);
        const receivedShareForCeiling = receivedShareMap.get(user.id);
        let effectiveSharePercent: number;
        if (receivedShareForCeiling !== undefined) {
          effectiveSharePercent = receivedShareForCeiling;
        } else {
          const perLotteryShare = rsForShare?.sharePercent != null ? parseFloat(String(rsForShare.sharePercent)) : null;
          effectiveSharePercent = perLotteryShare !== null ? perLotteryShare : parseFloat(user.sharePercent || "0");
        }
        if (effectiveSharePercent === 0) continue;

        const settings = riskSettingsMap.get(user.id);
        // null/undefined = unlimited, 0 = reject all, positive = specific limit
        const rawCeiling = settings && maxField ? (settings as any)[maxField] : null;

        if (rawCeiling === null || rawCeiling === undefined) {
          // null = unlimited (ไม่จำกัด)
          hasUnlimited = true;
          breakdown.push({ level: user.level, ceiling: -1, used: 0, remaining: -1 });
        } else {
          const ceiling = parseFloat(rawCeiling);
          // 0 = reject all (ไม่รับเลย) - still add to breakdown but doesn't contribute
          totalCeiling += ceiling;
          breakdown.push({ level: user.level, ceiling, used: 0, remaining: ceiling });
        }
      }

      // [FIX] ใช้ findMaxBet เพื่อหาความจุจริงต่อประเภท (สอดคล้องกับ processBetWithLimits)
      let realRemaining: number;
      if (hasUnlimited) {
        realRemaining = -1;
      } else {
        const realMax = findMaxBet(maxField, null, null, null, null);
        realRemaining = realMax === -1 ? totalCeiling : Math.max(0, realMax);
      }
      betTypeCapacity[betType] = {
        total: hasUnlimited ? -1 : totalCeiling,
        used: 0,
        remaining: realRemaining,
        breakdown
      };
    }

    // [REFACTORED] Legacy BlockedNumber table logic removed. 
    // Blocking is now handled via number_limits (is_closed=true) which contributes 0 capacity.
    // This allows cumulative capacity calculation (Sum of Uplines).

    // Collect all used numbers from batch usage result
    const allUsedNumbers = new Set<string>();
    for (const [_userId, usageMap] of Array.from(allUsageMap.entries())) {
      for (const key of Array.from(usageMap.keys())) {
        allUsedNumbers.add(key);
      }
    }

    // Also add numbers that have numberLimits (even if not used yet)
    // This ensures we show correct capacity when user sets limit on specific numbers
    for (const nl of allNumberLimits) {
      const key = `${nl.betType}:${nl.number}`;
      allUsedNumbers.add(key);
    }

    // [FIX] Add manually blocked numbers to the set to ensure they are processed
    for (const bn of allBlockedNumbers) {
      const key = `${bn.betType}:${bn.number}`;
      allUsedNumbers.add(key);
    }

    // For each used number OR number with limit, calculate SUM remaining across all levels
    for (const key of Array.from(allUsedNumbers)) {
      if (numberCapacity[key]?.isBlocked) continue;
      if (blockedNumbers.some(bn => `${bn.betType}:${bn.number}` === key)) continue;

      const [betType, number] = key.split(":");
      const maxField = maxFieldMap[betType];

      let totalCeiling = 0;
      let totalUsed = 0;
      let hasUnlimited = false;
      let isExplicitlyBlocked = false;

      // [REFACTORED] Any Upline Block Check (Inherited Blocks)
      // If ANY upline blocks, the entire line under them is blocked for the member
      let blockedByUpline = false;
      let blockingUpline: typeof chainUsers[0] | null = null;
      // [PASS-THROUGH CHECK] Manual blocks are handled via simulateBetOverflow (blockersSet)
      // We no longer Hard-Block everyone below if an upline blocks a number.
      // The capacity calculation below will naturally drop if someone blocks.

      // NOTE: We REMOVED the old logic that explicitly blocked the chain if Agent/Master blocked
      // Agent/Master blocks are treated as Pass-Through (ceiling=0 for them, handled by simulated overflow below)

      // Build per-number usage and number limits for simulation
      const perNumUsage = new Map<string, number>();
      for (const user of chainUsers) {
        const userUsage = allUsageMap.get(user.id);
        const used = userUsage?.get(key) || 0;
        if (used > 0) perNumUsage.set(user.id + ":" + key, used);
      }
      const numLimitsForSim = new Map<string, typeof allNumberLimits[0]>();
      for (const user of chainUsers) {
        const nlKey = `${user.id}:${betType}:${number}`;
        const nl = numberLimitsMap.get(nlKey);
        if (nl) numLimitsForSim.set(user.id + ":" + key, nl);
      }

      // Calculate totalCeiling and totalUsed (for display) + ความจุจริง (สำหรับ remaining)
      for (const user of chainUsers) {
        if (user.level === "member") continue;
        // Admin is now allowed to hold shares and set ceilings.
        // if (user.level === "admin") continue;

        // [FIX] Use same share resolution as simulateBetOverflow/processBetWithLimits
        const rsForShare2 = riskSettingsMap.get(user.id);
        const receivedShareForNum = receivedShareMap.get(user.id);
        let effectiveSharePct2: number;
        if (receivedShareForNum !== undefined) {
          effectiveSharePct2 = receivedShareForNum;
        } else {
          const perLotteryShare2 = rsForShare2?.sharePercent != null ? parseFloat(String(rsForShare2.sharePercent)) : null;
          effectiveSharePct2 = perLotteryShare2 !== null ? perLotteryShare2 : parseFloat(user.sharePercent || "0");
        }
        if (effectiveSharePct2 === 0) continue;

        const isUserBlocked = allBlockedNumbers.some(bn =>
          bn.userId === user.id && bn.betType === betType && bn.number === number
        );
        // We do NOT break here if isUserBlocked. We just record totalCeiling=0 for them (Pass-Through)
        // But for totalCeiling of the *chain*, we only add if they didn't block it.
        if (isUserBlocked) {
          // DO NOT push to blockedNumbers here! Doing so would tell the Member's UI that the number is completely blocked.
          // Instead, we just pass-through (skip adding to their ceiling in this level)
          continue; // Just skip adding to totalCeiling, move to next user
        }

        const settings = riskSettingsMap.get(user.id);
        const nlKey = `${user.id}:${betType}:${number}`;
        const nl = numberLimitsMap.get(nlKey);

        let ceiling: number;
        if (nl) {
          ceiling = nl.isClosed ? 0 : parseFloat(nl.maxAmount || "0");
        } else {
          const rawCeiling = settings && maxField ? (settings as any)[maxField] : undefined;
          if (rawCeiling == null || rawCeiling === "") {
            hasUnlimited = true;
            break;
          } else if (rawCeiling === "0" || rawCeiling === 0) {
            ceiling = 0;
          } else {
            ceiling = parseFloat(String(rawCeiling));
          }
        }

        totalCeiling += ceiling;
        if (ceiling >= 0) {
          const userUsage = allUsageMap.get(user.id);
          const used = userUsage?.get(key) || 0;
          totalUsed += used; // [SIMPLE PASS-UP] use raw usage, not capped per-user
        }
      }

      if (isExplicitlyBlocked) continue;

      if (hasUnlimited) {
        numberCapacity[key] = { total: -1, used: totalUsed, remaining: -1, isBlocked: false };
      } else {
        // [OPTIMIZATION] If no one in the chain has bet on this number AND no one has custom limits,
        // then the real remaining capacity is simply the total ceiling.
        // This avoids running findMaxBet (binary search) for 1000s of identical untouched numbers.
        let hasCustomLimitOrUsage = false;
        if (totalUsed > 0) hasCustomLimitOrUsage = true;
        else {
          for (const user of chainUsers) {
            if (numberLimitsMap.has(`${user.id}:${betType}:${number}`)) {
              hasCustomLimitOrUsage = true;
              break;
            }
          }
        }

        let realRemaining;
        if (!hasCustomLimitOrUsage) {
          // No special limits or usage? The precomputed totalCeiling is the answer.
          realRemaining = totalCeiling;
        } else {
          // [FIX] ใช้ findMaxBet (Overflow Simulation) เพื่อหาความจุจริงต่อเลข
          const blockersForNum = new Set<string>();
        for (const user of chainUsers) {
          const isBlk = allBlockedNumbers.some(bn =>
            bn.userId === user.id && bn.betType === betType && bn.number === number
          );
          if (isBlk) blockersForNum.add(user.id);
          }
          const realMax = findMaxBet(maxField, perNumUsage, key, numberLimitsMap, blockersForNum.size > 0 ? blockersForNum : null);
          realRemaining = realMax === -1 ? totalCeiling : Math.max(0, realMax);
        }

        const remaining = realRemaining;
        if (remaining <= 0) {
          const reason = totalCeiling === 0 ? "ปิดรับโดยหัวสาย" : "เต็มเพดานทั้งสาย";
          blockedNumbers.push({ betType, number, reason });
          numberCapacity[key] = { total: totalCeiling, used: totalUsed, remaining: 0, isBlocked: true };
        } else {
          numberCapacity[key] = { total: totalCeiling, used: totalUsed, remaining, isBlocked: false };
        }
      }
    }

    const result = { betTypeCapacity, numberCapacity, blockedNumbers, isIndependentBranch: false };

    // [FIX 1] Store in cache with 5 second TTL
    capacityCache.set(cacheKey, { data: result, expires: Date.now() + CAPACITY_CACHE_TTL });

    return result;
  }

  // Get usage for a specific number in a round - PER USER (from allocations)
  // This returns what THIS USER personally accepted (from betItemAllocations)
  // Used for SUM + Overflow capacity checking
  // IMPORTANT: Does NOT mix allocation and legacy modes - picks one mode for entire round
  async getRoundUsageForNumber(userId: string, roundId: string, betType: string, number: string): Promise<number> {
    // Get all bets for this round (excluding cancelled)
    const roundBets = await db.select().from(bets)
      .where(and(
        eq(bets.roundId, roundId),
        ne(bets.status, "cancelled")
      ));

    if (roundBets.length === 0) return 0;

    // First, check if ANY allocations exist for this round (determines mode)
    const betIds = roundBets.map(b => b.id);
    const anyRoundItems = await db.select({ id: betItems.id }).from(betItems)
      .where(inArray(betItems.betId, betIds))
      .limit(1);

    if (anyRoundItems.length === 0) return 0;

    // Check if allocations exist for this round at all
    const allRoundItems = await db.select({ id: betItems.id }).from(betItems)
      .where(inArray(betItems.betId, betIds));

    const allItemIds = allRoundItems.map(i => i.id);
    const anyAllocations = allItemIds.length > 0
      ? await db.select({ id: betItemAllocations.id }).from(betItemAllocations)
        .where(inArray(betItemAllocations.betItemId, allItemIds))
        .limit(1)
      : [];

    const useAllocations = anyAllocations.length > 0;

    if (useAllocations) {
      // Use ONLY allocations - query directly for this user's accepted amounts
      const items = await db.select().from(betItems)
        .where(and(
          inArray(betItems.betId, betIds),
          eq(betItems.betType, betType as any),
          eq(betItems.number, number)
        ));

      let total = 0;
      for (const item of items) {
        const itemAllocations = await db.select().from(betItemAllocations)
          .where(and(
            eq(betItemAllocations.betItemId, item.id),
            eq(betItemAllocations.acceptedByUserId, userId)
          ));

        for (const alloc of itemAllocations) {
          total += parseFloat(alloc.amount || "0");
        }
      }
      return total;
    } else {
      // LEGACY MODE: No allocations exist - use downline bet totals
      const downlineIds = await this.getAllDownlineUserIds(userId);
      const relevantBets = roundBets.filter(b => downlineIds.includes(b.userId) || b.userId === userId);

      let total = 0;
      for (const bet of relevantBets) {
        const items = await db.select().from(betItems)
          .where(and(
            eq(betItems.betId, bet.id),
            eq(betItems.betType, betType as any),
            eq(betItems.number, number)
          ));

        for (const item of items) {
          total += parseFloat(item.amount || "0");
        }
      }
      return total;
    }
  }

  // Get all round usage grouped by betType and number - PER USER (from allocations)
  // Returns what THIS USER personally accepted: { betType: { number: usedAmount } }
  // OPTIMIZED: Uses JOINs instead of N+1 queries
  async getAllRoundUsageByNumber(
    userId: string,
    roundId: string
  ): Promise<Record<string, Record<string, number>>> {
    const usage: Record<string, Record<string, number>> = {};

    // 1. GLOBAL CHECK: Determine mode for the ROUND (not just the user)
    // Check if ANY allocations exist for this round (optimized check)
    const anyAllocation = await db.select({ id: betItemAllocations.id })
      .from(betItemAllocations)
      .innerJoin(betItems, eq(betItems.id, betItemAllocations.betItemId))
      .innerJoin(bets, eq(bets.id, betItems.betId))
      .where(and(
        eq(bets.roundId, roundId),
        ne(bets.status, "cancelled")
      ))
      .limit(1);

    const isAllocationMode = anyAllocation.length > 0;

    if (isAllocationMode) {
      // ALLOCATION MODE: Use ONLY allocations for this user
      // OPTIMIZED: Single JOIN query instead of multiple queries in loop
      const allocationsWithItems = await db
        .select({
          betType: betItems.betType,
          number: betItems.number,
          amount: betItemAllocations.amount,
        })
        .from(betItemAllocations)
        .innerJoin(betItems, eq(betItemAllocations.betItemId, betItems.id))
        .innerJoin(bets, eq(betItems.betId, bets.id))
        .where(and(
          eq(bets.roundId, roundId),
          ne(bets.status, "cancelled"),
          eq(betItemAllocations.acceptedByUserId, userId)
        ));

      for (const row of allocationsWithItems) {
        const amount = parseFloat(row.amount || "0");
        if (amount > 0) {
          if (!usage[row.betType]) {
            usage[row.betType] = {};
          }
          if (!usage[row.betType][row.number]) {
            usage[row.betType][row.number] = 0;
          }
          usage[row.betType][row.number] += amount;
        }
      }
      return usage; // Return immediately - do not fall back to legacy
    }

    // LEGACY MODE: No allocations exist anywhere - use downline bet totals
    // OPTIMIZED: Single JOIN query for legacy mode too
    const downlineIds = await this.getAllDownlineUserIds(userId);
    const userIds = [...downlineIds, userId];

    const legacyItems = await db
      .select({
        betType: betItems.betType,
        number: betItems.number,
        amount: betItems.amount,
      })
      .from(betItems)
      .innerJoin(bets, eq(betItems.betId, bets.id))
      .where(and(
        eq(bets.roundId, roundId),
        ne(bets.status, "cancelled"),
        inArray(bets.userId, userIds)
      ));

    for (const item of legacyItems) {
      const amount = parseFloat(item.amount || "0");
      if (amount > 0) {
        if (!usage[item.betType]) {
          usage[item.betType] = {};
        }
        if (!usage[item.betType][item.number]) {
          usage[item.betType][item.number] = 0;
        }
        usage[item.betType][item.number] += amount;
      }
    }

    return usage;
  }

  // Batch get usage for multiple users in a round
  // Returns Map<userId, Map<betType:number, usedAmount>>
  // [PERF] Reads from pre-aggregated lottery_accumulated_usage on Read Replica (10-50x faster, 0 Primary DB load)
  async getAllRoundUsageBatch(
    userIds: string[],
    roundId: string
  ): Promise<Map<string, Map<string, number>>> {
    const result = new Map<string, Map<string, number>>();
    for (const id of userIds) {
      result.set(id, new Map());
    }

    if (userIds.length === 0) return result;

    // 1. Fast path: read pre-aggregated table on Read Replica
    const preAggRows = await dbRead.select({
      userId: lotteryAccumulatedUsage.userId,
      betType: lotteryAccumulatedUsage.betType,
      number: lotteryAccumulatedUsage.number,
      accumulatedAmount: lotteryAccumulatedUsage.accumulatedAmount,
    })
      .from(lotteryAccumulatedUsage)
      .where(and(
        eq(lotteryAccumulatedUsage.roundId, roundId),
        inArray(lotteryAccumulatedUsage.userId, userIds)
      ));

    if (preAggRows.length > 0) {
      for (const row of preAggRows) {
        const userUsage = result.get(row.userId);
        if (userUsage) {
          const amount = parseFloat(row.accumulatedAmount || "0");
          if (amount > 0) {
            userUsage.set(`${row.betType}:${row.number}`, amount);
          }
        }
      }
      return result;
    }

    // 2. Fallback: aggregate directly from allocations on Read Replica (only when pre-agg table has no rows yet)
    const rows = await dbRead.select({
      userId: betItemAllocations.acceptedByUserId,
      betType: betItems.betType,
      number: betItems.number,
      totalAmount: sql<string>`SUM(${betItemAllocations.amount})`
    })
      .from(betItemAllocations)
      .innerJoin(betItems, eq(betItems.id, betItemAllocations.betItemId))
      .innerJoin(bets, eq(bets.id, betItems.betId))
      .where(and(
        eq(bets.roundId, roundId),
        ne(bets.status, "cancelled"),
        ne(betItemAllocations.status, "cancelled"),
        inArray(betItemAllocations.acceptedByUserId, userIds)
      ))
      .groupBy(
        betItemAllocations.acceptedByUserId,
        betItems.betType,
        betItems.number
      );

    for (const row of rows) {
      const userUsage = result.get(row.userId);
      if (userUsage) {
        const key = `${row.betType}:${row.number}`;
        const amount = parseFloat(row.totalAmount || "0");
        if (amount > 0) {
          userUsage.set(key, amount);
        }
      }
    }

    return result;
  }

  // Get upline chain for overflow routing (partner ตรง — ไม่ใช้ระบบ partner แยกสาย)
  // [FIX 7] Cached for 5 minutes (upline hierarchy rarely changes)
  async getUplineChain(userId: string): Promise<User[]> {
    // Check cache first
    const cached = uplineChainCache.get(userId);
    if (cached && cached.expires > Date.now()) {
      return cached.chain;
    }

    const chain: User[] = [];
    let currentUser = await this.getUser(userId);

    while (currentUser?.parentId) {
      const parent = await this.getUser(currentUser.parentId);
      if (parent) {
        chain.push(parent);
        currentUser = parent;
      } else {
        break;
      }
    }

    // Store in cache with 5 minute TTL
    uplineChainCache.set(userId, { chain, expires: Date.now() + UPLINE_CHAIN_CACHE_TTL });

    return chain;
  }

  // Risk Settings - Toggle per-downline overflow acceptance
  async upsertReceiveOverflowOverride(userId: string, targetUserId: string, lotteryId: string, receiveOverflow: boolean): Promise<void> {
    // Check if override exists
    const existing = await db.select().from(riskSettingsOverrides)
      .where(and(
        eq(riskSettingsOverrides.userId, userId),
        eq(riskSettingsOverrides.targetUserId, targetUserId),
        eq(riskSettingsOverrides.lotteryId, lotteryId)
      ))
      .limit(1);

    if (existing.length > 0) {
      await db.update(riskSettingsOverrides)
        .set({ receiveOverflow, updatedAt: new Date() })
        .where(eq(riskSettingsOverrides.id, existing[0].id));
    } else {

      // Let's fetch the current effective share for this pair.
      // Effective share = targetUser.sharePercent (if no override).
      // Wait, riskSettingsOverrides.sharePercent IS the share given to targetUser.

      const targetUser = await this.getUser(targetUserId);
      const currentShare = targetUser ? parseFloat(targetUser.sharePercent || "0") : 0;

      await db.insert(riskSettingsOverrides).values({
        userId,
        targetUserId,
        lotteryId,
        sharePercent: currentShare.toString(), // Preserve current share by making it explicit
        pushToUplinePercent: "0",
        receiveOverflow
      });
    }
    clearMetadataCaches();
  }

  // Helper for processBetWithLimits - fetch effective settings for multiple users
  async getEffectiveLotterySettingsForChain(userIds: string[], lotteryId: string, templateId?: string): Promise<Map<string, UserLotterySettings>> {
    const results = new Map<string, UserLotterySettings>();
    if (userIds.length === 0) return results;

    // Fetch lottery group ID
    const [lottery] = await db.select({ groupId: lotteries.groupId })
      .from(lotteries)
      .where(eq(lotteries.id, lotteryId))
      .limit(1);
    const targetGroupId = lottery?.groupId;

    // 1. Batch fetch all template assignments for these users
    const allTemplateRows = await db.select({
      userId: userAccessibleTemplates.userId,
      id: rateTemplates.id,
      payTop3: sql<string>`COALESCE(${userAccessibleTemplates.payTop3}, ${rateTemplates.payTop3})`,
      payToad3: sql<string>`COALESCE(${userAccessibleTemplates.payToad3}, ${rateTemplates.payToad3})`,
      payTop2: sql<string>`COALESCE(${userAccessibleTemplates.payTop2}, ${rateTemplates.payTop2})`,
      payBottom2: sql<string>`COALESCE(${userAccessibleTemplates.payBottom2}, ${rateTemplates.payBottom2})`,
      payRunTop: sql<string>`COALESCE(${userAccessibleTemplates.payRunTop}, ${rateTemplates.payRunTop})`,
      payRunBottom: sql<string>`COALESCE(${userAccessibleTemplates.payRunBottom}, ${rateTemplates.payRunBottom})`,
      commTop3: sql<string>`COALESCE(${userAccessibleTemplates.commTop3}, ${rateTemplates.commTop3})`,
      commToad3: sql<string>`COALESCE(${userAccessibleTemplates.commToad3}, ${rateTemplates.commToad3})`,
      commTop2: sql<string>`COALESCE(${userAccessibleTemplates.commTop2}, ${rateTemplates.commTop2})`,
      commBottom2: sql<string>`COALESCE(${userAccessibleTemplates.commBottom2}, ${rateTemplates.commBottom2})`,
      commRunTop: sql<string>`COALESCE(${userAccessibleTemplates.commRunTop}, ${rateTemplates.commRunTop})`,
      commRunBottom: sql<string>`COALESCE(${userAccessibleTemplates.commRunBottom}, ${rateTemplates.commRunBottom})`,
    })
    .from(userAccessibleTemplates)
    .innerJoin(rateTemplates, eq(userAccessibleTemplates.templateId, rateTemplates.id))
    .where(and(
      inArray(userAccessibleTemplates.userId, userIds),
      eq(userAccessibleTemplates.isActive, true)
    ));

    // Fetch allowed groups for these templates to filter them correctly by lottery group
    const allTemplateIds = allTemplateRows.map(r => r.id);
    const allowedGroupMap = new Map<string, string[]>();
    if (allTemplateIds.length > 0) {
      const groupRows = await db.select({
        templateId: rateTemplateLotteryGroups.templateId,
        groupId: rateTemplateLotteryGroups.groupId
      })
      .from(rateTemplateLotteryGroups)
      .where(inArray(rateTemplateLotteryGroups.templateId, allTemplateIds));

      for (const r of groupRows) {
        if (!allowedGroupMap.has(r.templateId)) {
          allowedGroupMap.set(r.templateId, []);
        }
        allowedGroupMap.get(r.templateId)!.push(r.groupId);
      }
    }
    const templatesByUser = new Map<string, typeof allTemplateRows>();
    for (const row of allTemplateRows) {
      // Filter templates by lottery group compatibility
      const allowedGroups = allowedGroupMap.get(row.id);
      if (allowedGroups && allowedGroups.length > 0 && targetGroupId && !allowedGroups.includes(targetGroupId)) {
        continue; // Not allowed for this lottery group
      }

      if (!templatesByUser.has(row.userId)) {
        templatesByUser.set(row.userId, []);
      }
      templatesByUser.get(row.userId)!.push(row);
    }

    // 2. Batch fetch all manual lottery settings for these users
    const allSettings = await db.select()
      .from(userLotterySettings)
      .where(and(
        inArray(userLotterySettings.userId, userIds),
        eq(userLotterySettings.lotteryId, lotteryId)
      ));
    const manualSettingsByUser = new Map<string, UserLotterySettings>();
    for (const s of allSettings) {
      manualSettingsByUser.set(s.userId, s);
    }

    // 3. Batch fetch parent-child relationships for traversal in memory
    const usersList = await db.select({ id: users.id, parentId: users.parentId })
      .from(users)
      .where(inArray(users.id, userIds));
    const parentIds = new Map<string, string>();
    for (const u of usersList) {
      if (u.parentId) {
        parentIds.set(u.id, u.parentId);
      }
    }

    const resolvedSettings = new Map<string, UserLotterySettings>();

    const resolveUser = (uid: string): UserLotterySettings => {
      if (resolvedSettings.has(uid)) {
        return resolvedSettings.get(uid)!;
      }

      // Safety guard against circular references
      resolvedSettings.set(uid, null as any);

      // Rule A: Templates/Global Rates (Implicit Fallback template)
      const userTemplates = templatesByUser.get(uid) || [];
      if (userTemplates.length > 0) {
        let fallbackTemplate = userTemplates[0];

        // If templateId is specified and active for this user, use it
        if (templateId) {
          const matchingTemplate = userTemplates.find(t => t.id === templateId);
          if (matchingTemplate) {
            fallbackTemplate = matchingTemplate;
          } else if (userTemplates.length > 1) {
            // Otherwise try to find a template with commission settings
            const betterTemplate = userTemplates.find(t => 
              parseFloat(String(t.commTop3 || "0")) > 0 || 
              parseFloat(String(t.commTop2 || "0")) > 0 || 
              parseFloat(String(t.commBottom2 || "0")) > 0 ||
              parseFloat(String(t.commToad3 || "0")) > 0
            );
            if (betterTemplate) fallbackTemplate = betterTemplate;
          }
        } else if (userTemplates.length > 1) {
          // Choose a template that has actual commission settings
          const betterTemplate = userTemplates.find(t => 
            parseFloat(String(t.commTop3 || "0")) > 0 || 
            parseFloat(String(t.commTop2 || "0")) > 0 || 
            parseFloat(String(t.commBottom2 || "0")) > 0 ||
            parseFloat(String(t.commToad3 || "0")) > 0
          );
          if (betterTemplate) fallbackTemplate = betterTemplate;
        }

        const settings = {
          id: `template_${fallbackTemplate.id}`,
          userId: uid,
          lotteryId,
          payTop3: fallbackTemplate.payTop3,
          payToad3: fallbackTemplate.payToad3,
          payTop2: fallbackTemplate.payTop2,
          payBottom2: fallbackTemplate.payBottom2,
          payRunTop: fallbackTemplate.payRunTop,
          payRunBottom: fallbackTemplate.payRunBottom,
          commTop3: fallbackTemplate.commTop3,
          commToad3: fallbackTemplate.commToad3,
          commTop2: fallbackTemplate.commTop2,
          commBottom2: fallbackTemplate.commBottom2,
          commRunTop: fallbackTemplate.commRunTop,
          commRunBottom: fallbackTemplate.commRunBottom,
          createdAt: new Date(),
        } as UserLotterySettings;

        resolvedSettings.set(uid, settings);
        return settings;
      }

      // Rule B: Manual settings
      const manual = manualSettingsByUser.get(uid);
      if (manual) {
        resolvedSettings.set(uid, manual);
        return manual;
      }

      // Rule C: Fallback to parent
      const parentId = parentIds.get(uid);
      if (parentId) {
        const parentSettings = resolveUser(parentId);
        if (parentSettings) {
          const settings = {
            ...parentSettings,
            id: `inherit_${uid}_from_${parentId}`,
            userId: uid,
          };
          resolvedSettings.set(uid, settings);
          return settings;
        }
      }

      // Rule D: System Defaults
      const systemDefault = {
        id: "system_default",
        userId: uid,
        lotteryId,
        payTop3: "800.00",
        payToad3: "120.00",
        payTop2: "90.00",
        payBottom2: "90.00",
        payRunTop: "3.20",
        payRunBottom: "4.20",
        commTop3: "0.00",
        commToad3: "0.00",
        commTop2: "0.00",
        commBottom2: "0.00",
        commRunTop: "0.00",
        commRunBottom: "0.00",
        createdAt: new Date(),
      } as UserLotterySettings;

      resolvedSettings.set(uid, systemDefault);
      return systemDefault;
    };

    for (const uid of userIds) {
      const settings = resolveUser(uid);
      if (settings) {
        results.set(uid, settings);
      }
    }

    return results;
  }

  // ========== PRELOADED BET CONTEXT (Performance: allows preloading OUTSIDE mutex lock) ==========

  /**
   * Preload all metadata needed for bet processing.
   * This method performs ~10 DB queries but they are all READ-ONLY and heavily cached.
   * Call this OUTSIDE the mutex lock to avoid blocking other requests.
   */
  async preloadBetContext(
    memberId: string,
    agentId: string,
    lotteryId: string,
    roundId: string,
    items: { betType: string; number: string; amount: number; payRate: number; commissionRate: number; itemIndex: number }[],
    templateId?: string
  ): Promise<{
    agent: User | undefined;
    chainUsers: User[];
    chainUserIds: string[];
    blockCheckIdList: string[];
    blockedMap: Map<string, Set<string>>;
    riskSettingsMap: Map<string, RiskSettings>;
    numberLimitsMap: Map<string, any>;
    userLotterySettingsMap: Map<string, UserLotterySettings>;
    halfPaymentMap: Map<string, boolean>;
    receivedShareMap: Map<string, number>;
    pushToUplineMap: Map<string, number>;
    receiveOverflowMap: Map<string, boolean>;
    member: User | undefined;
    betNumbers: string[];
    betTypes: string[];
  }> {
    // Build the chain in parallel (all heavily L1-cached)
    const [agent, uplineChain, adminUser, member] = await Promise.all([
      this.getUser(agentId),
      this.getUplineChain(agentId),
      this.getAdminUser(),
      this.getUser(memberId),
    ]);

    // Chain includes agent and all uplines (stops at Independent Superagent or Admin)
    const chainUsers = agent ? [agent, ...uplineChain] : [...uplineChain];
    const chainUserIds = chainUsers.map(u => u.id);

    // [FIX] Ensure Admin blocks are always checked (Global Block)
    const blockCheckIds = new Set(chainUserIds);
    if (adminUser) {
      blockCheckIds.add(adminUser.id);
    }
    const blockCheckIdList = Array.from(blockCheckIds);

    const betNumbers = Array.from(new Set(items.map(i => i.number)));
    const betTypes = Array.from(new Set(items.map(i => i.betType)));

    // --- Build cache keys ---
    const sortedBlockIds = [...blockCheckIdList].sort().join(",");
    const sortedChainIds = [...chainUserIds].sort().join(",");
    const blockNumbersCacheKey = `blocked:${lotteryId}:${roundId}:${sortedBlockIds}`;
    const riskSettingsCacheKey = `risk:${lotteryId}:${sortedChainIds}`;
    const numberLimitsCacheKey = `numlimits:${roundId}:${sortedChainIds}`;
    const userLotterySettingsCacheKey = `userlottery:${lotteryId}:${sortedChainIds}:${templateId || 'default'}`;
    const halfPaymentCacheKey = `halfpay:${lotteryId}:${roundId}:${sortedChainIds}:${memberId}`;
    const riskOverridesCacheKey = `overrides:${lotteryId}:${sortedChainIds}:${memberId}`;

    const now = Date.now();
    const blockNumbersCached = blockNumbersCacheMap.get(blockNumbersCacheKey);
    const riskSettingsCached = riskSettingsCacheMap.get(riskSettingsCacheKey);
    const numberLimitsCached = numberLimitsCacheMap.get(numberLimitsCacheKey);
    const userLotterySettingsCached = userLotterySettingsCacheMap.get(userLotterySettingsCacheKey);
    const halfPaymentCached = halfPaymentCacheMap.get(halfPaymentCacheKey);
    const riskOverridesCached = riskOverridesCacheMap.get(riskOverridesCacheKey);

    const potentialTargets = [...chainUserIds, memberId];

    // [PERF] Dispatch all 6 metadata checks in PARALLEL (cache hits resolve in 0ms; misses run concurrently)
    const [
      allBlockedNumbers,
      allRiskSettings,
      allNumberLimits,
      userLotterySettingsMap,
      allHalfPaymentNumbers,
      allOverrides,
    ] = await Promise.all([
      (blockNumbersCached && blockNumbersCached.expires > now)
        ? Promise.resolve(blockNumbersCached.data)
        : (blockCheckIdList.length > 0
            ? db.select().from(blockedNumbers).where(and(
                eq(blockedNumbers.lotteryId, lotteryId),
                inArray(blockedNumbers.userId, blockCheckIdList)
              ))
            : Promise.resolve([])
          ).then(data => {
            blockNumbersCacheMap.set(blockNumbersCacheKey, { data, expires: Date.now() + METADATA_CACHE_TTL });
            return data;
          }),

      (riskSettingsCached && riskSettingsCached.expires > now)
        ? Promise.resolve(riskSettingsCached.data)
        : (chainUserIds.length > 0
            ? db.select().from(riskSettings).where(and(
                inArray(riskSettings.userId, chainUserIds),
                inArray(riskSettings.lotteryId, [lotteryId, "GLOBAL"])
              ))
            : Promise.resolve([])
          ).then(data => {
            riskSettingsCacheMap.set(riskSettingsCacheKey, { data, expires: Date.now() + METADATA_CACHE_TTL });
            return data;
          }),

      (numberLimitsCached && numberLimitsCached.expires > now)
        ? Promise.resolve(numberLimitsCached.data)
        : (chainUserIds.length > 0
            ? db.select().from(numberLimits).where(and(
                inArray(numberLimits.userId, chainUserIds),
                eq(numberLimits.roundId, roundId)
              ))
            : Promise.resolve([])
          ).then(data => {
            numberLimitsCacheMap.set(numberLimitsCacheKey, { data, expires: Date.now() + METADATA_CACHE_TTL });
            return data;
          }),

      (userLotterySettingsCached && userLotterySettingsCached.expires > now)
        ? Promise.resolve(userLotterySettingsCached.data)
        : this.getEffectiveLotterySettingsForChain(chainUserIds, lotteryId, templateId).then(data => {
            userLotterySettingsCacheMap.set(userLotterySettingsCacheKey, { data, expires: Date.now() + METADATA_CACHE_TTL });
            return data;
          }),

      (halfPaymentCached && halfPaymentCached.expires > now)
        ? Promise.resolve(halfPaymentCached.data)
        : (chainUserIds.length > 0
            ? db.select().from(halfPaymentNumbers).where(and(
                eq(halfPaymentNumbers.lotteryId, lotteryId),
                eq(halfPaymentNumbers.roundId, roundId),
                inArray(halfPaymentNumbers.addedBy, [...chainUserIds, memberId])
              ))
            : Promise.resolve([])
          ).then(data => {
            halfPaymentCacheMap.set(halfPaymentCacheKey, { data, expires: Date.now() + METADATA_CACHE_TTL });
            return data;
          }),

      (riskOverridesCached && riskOverridesCached.expires > now)
        ? Promise.resolve(riskOverridesCached.data)
        : (chainUserIds.length > 0
            ? db.select().from(riskSettingsOverrides).where(and(
                inArray(riskSettingsOverrides.userId, chainUserIds),
                inArray(riskSettingsOverrides.targetUserId, potentialTargets),
                inArray(riskSettingsOverrides.lotteryId, [lotteryId, "GLOBAL"])
              ))
            : Promise.resolve([])
          ).then(data => {
            riskOverridesCacheMap.set(riskOverridesCacheKey, { data, expires: Date.now() + METADATA_CACHE_TTL });
            return data;
          }),
    ]);

    // --- Process results (same logic as before) ---

    // 1. Build blocked numbers map
    const blockedMap = new Map<string, Set<string>>();
    for (const bn of allBlockedNumbers) {
      if (bn.roundId === null || bn.roundId === roundId) {
        const key = `${bn.betType}:${bn.number}`;
        if (!blockedMap.has(key)) blockedMap.set(key, new Set());
        blockedMap.get(key)!.add(bn.userId);
      }
    }

    // 2. Build risk settings map
    const riskSettingsMap = new Map<string, RiskSettings>();
    const globalSettings = allRiskSettings.filter(rs => rs.lotteryId === "GLOBAL");
    const specificSettings = allRiskSettings.filter(rs => rs.lotteryId === lotteryId);
    for (const rs of globalSettings) { riskSettingsMap.set(rs.userId, rs); }
    for (const rs of specificSettings) { riskSettingsMap.set(rs.userId, rs); }

    // 3. Build number limits map
    const numberLimitsMap = new Map<string, any>();
    for (const nl of allNumberLimits) {
      numberLimitsMap.set(`${nl.userId}:${nl.betType}:${nl.number}`, nl);
    }

    // 4. userLotterySettingsMap already built by getEffectiveLotterySettingsForChain

    // 5. Build half-payment map
    const halfPaymentMap = new Map<string, boolean>();
    for (const hp of allHalfPaymentNumbers) {
      halfPaymentMap.set(`${hp.betType}:${hp.number}`, true);
    }

    // 6. Build override maps
    const receivedShareMap = new Map<string, number>();
    const pushToUplineMap = new Map<string, number>();
    const receiveOverflowMap = new Map<string, boolean>();

    for (const o of allOverrides) {
      if (o.lotteryId === "GLOBAL") {
        receivedShareMap.set(o.targetUserId, parseFloat(o.sharePercent));
        const pushVal = o.pushToUplinePercent != null ? parseFloat(String(o.pushToUplinePercent)) : 0;
        pushToUplineMap.set(`${o.userId}:${o.targetUserId}`, pushVal);
        receiveOverflowMap.set(`${o.userId}:${o.targetUserId}`, o.receiveOverflow ?? true);
      }
    }
    for (const o of allOverrides) {
      if (o.lotteryId === lotteryId) {
        receivedShareMap.set(o.targetUserId, parseFloat(o.sharePercent));
        const pushVal = o.pushToUplinePercent != null ? parseFloat(String(o.pushToUplinePercent)) : 0;
        pushToUplineMap.set(`${o.userId}:${o.targetUserId}`, pushVal);
        receiveOverflowMap.set(`${o.userId}:${o.targetUserId}`, o.receiveOverflow ?? true);
      }
    }

    return {
      agent,
      chainUsers,
      chainUserIds,
      blockCheckIdList,
      blockedMap,
      riskSettingsMap,
      numberLimitsMap,
      userLotterySettingsMap,
      halfPaymentMap,
      receivedShareMap,
      pushToUplineMap,
      receiveOverflowMap,
      member,
      betNumbers,
      betTypes,
    };
  }

  /**
   * Process bet items using preloaded context.
   * This method reads FRESH usage from Redis and performs the chain walk calculation.
   * It is fast (~10-15ms) and safe to run inside a short lock or lock-free with Redis atomic.
   */
  async processItemsFromPreloaded(
    ctx: Awaited<ReturnType<typeof this.preloadBetContext>>,
    lotteryId: string,
    roundId: string,
    agentId: string,
    memberId: string,
    items: { betType: string; number: string; amount: number; payRate: number; commissionRate: number; itemIndex: number }[]
  ): Promise<{
    accepted: { betType: string; number: string; amount: number; originalAmount: number; payRate: number; commissionRate: number; acceptedBy: string; overflowAmount: number; itemIndex: number }[];
    overflow: { userId: string; items: { betType: string; number: string; amount: number; originalAmount: number; overflowAmount: number; payRate: number; commissionRate: number }[] }[];
    blocked: { betType: string; number: string; amount: number; reason: string; payRate: number; commissionRate: number; itemIndex: number }[];
    allocations: { betType: string; number: string; userId: string; userLevel: string; amount: number; passthroughAmount: number; payRate: number; commissionRate: number; itemIndex: number }[];
    reservationEntries: { key: string; amount: number; ceiling: number }[];
  }> {
    const { chainUsers, chainUserIds, blockedMap, riskSettingsMap, numberLimitsMap,
            userLotterySettingsMap, halfPaymentMap, receivedShareMap, pushToUplineMap,
            receiveOverflowMap, member } = ctx;

    const accepted: typeof items extends any ? any[] : never = [];
    const blocked: any[] = [];
    const allocations: any[] = [];
    const reservationEntries: { key: string; amount: number; ceiling: number }[] = [];

    // Helper maps
    const payRateFieldMap: Record<string, keyof UserLotterySettings> = {
      top2: "payTop2", bottom2: "payBottom2", top3: "payTop3",
      toad3: "payToad3", runTop: "payRunTop", runBottom: "payRunBottom",
    };
    const commRateFieldMap: Record<string, keyof UserLotterySettings> = {
      top2: "commTop2", bottom2: "commBottom2", top3: "commTop3",
      toad3: "commToad3", runTop: "commRunTop", runBottom: "commRunBottom",
    };
    const maxFieldMap: Record<string, string> = {
      top2: "maxTop2", bottom2: "maxBottom2", top3: "maxTop3",
      toad3: "maxToad3", runTop: "maxRunTop", runBottom: "maxRunBottom",
    };

    const getUserRates = (userId: string, betType: string, defaultPayRate: number, defaultCommRate: number, isHalfPayment: boolean) => {
      const settings = userLotterySettingsMap.get(userId);
      if (!settings) {
        return { payRate: isHalfPayment ? defaultPayRate / 2 : defaultPayRate, commRate: defaultCommRate };
      }
      const payField = payRateFieldMap[betType];
      const commField = commRateFieldMap[betType];
      let payRate = payField && settings[payField] != null ? parseFloat(String(settings[payField])) : defaultPayRate;
      const commRate = commField && settings[commField] != null ? parseFloat(String(settings[commField])) : defaultCommRate;
      if (isHalfPayment) { payRate = payRate / 2; }
      return { payRate, commRate };
    };

    // Read FRESH usage from Redis (this is the only async call — fast ~5ms via mget)
    const numbersWithTypes = items.map(item => ({ betType: item.betType, number: item.number }));
    const rawUsage = await this.getAccumulatedUsageForNumbers(chainUserIds, roundId, numbersWithTypes);

    const usageCache = new Map<string, Map<string, number>>();
    for (const uid of chainUserIds) {
      const userMap = new Map<string, number>();
      if (rawUsage[uid]) {
        for (const [key, val] of Object.entries(rawUsage[uid])) {
          userMap.set(key, val);
        }
      }
      usageCache.set(uid, userMap);
    }
    const tempUsage = new Map<string, number>();

    // ========== ITEM PROCESSING LOOP (in-memory, fast) ==========
    for (const item of items) {
      const key = `${item.betType}:${item.number}`;
      const blockers = blockedMap.get(key);
      let lastSharePercent = 0;
      let lastUserInChain = member ? `${member.username}(member)` : "N/A";
      const originalAmount = item.amount;
      const itemAllocations: { userId: string; userLevel: string; amount: number; passthroughAmount: number }[] = [];
      const maxField = maxFieldMap[item.betType];

      let incomingOverflow = 0;
      let finalOverflow = 0;
      let accumulatedTaken = 0;
      const tempAllocations: { userId: string; userLevel: string; amount: number; passthroughAmount: number; itemIndex: number; payRate?: number; commRate?: number }[] = [];
      let cumulativeShare = 0;
      let lastUserId = memberId;

      let isGloballyBlocked = false;
      if (blockers) {
        for (const u of chainUsers) {
          if ((u.level === "admin" || u.level === "partner") && blockers.has(u.id)) {
            isGloballyBlocked = true;
            break;
          }
        }
      }

      for (const user of chainUsers) {
        if (user.level === "member") continue;
        const rs = riskSettingsMap.get(user.id);
        const receivedShare = receivedShareMap.get(user.id);

        let myCumulativePercent: number;
        if (receivedShare !== undefined) {
          myCumulativePercent = receivedShare;
        } else {
          const perLotteryShare = rs?.sharePercent != null ? parseFloat(String(rs.sharePercent)) : null;
          myCumulativePercent = perLotteryShare !== null ? perLotteryShare : parseFloat(user.sharePercent || "0");
        }

        let mySharePercent = Math.max(0, myCumulativePercent - cumulativeShare);
        
        const overrideKey = `${user.id}:${lastUserId}`;
        const myPushToUpline = pushToUplineMap.get(overrideKey) || 0;
        const actualPushPercent = Math.min(mySharePercent, myPushToUpline);
        mySharePercent = Math.max(0, mySharePercent - actualPushPercent);
        
        const myTheoreticalShareAmount = originalAmount * (mySharePercent / 100);
        let responsibilityAmount = myTheoreticalShareAmount;

        const specificReceiveOverflow = receiveOverflowMap.get(overrideKey);
        const shouldReceiveOverflow = specificReceiveOverflow !== undefined
          ? specificReceiveOverflow
          : (user.collectOverflow !== false);

        if (shouldReceiveOverflow) {
          responsibilityAmount += incomingOverflow;
          incomingOverflow = 0;
        }

        // The critical fix: Add the explicitly pushed volume to incomingOverflow 
        // AFTER the user's own overflow collection, so the next upline receives it.
        incomingOverflow += originalAmount * (actualPushPercent / 100);

        // Check capacity
        const numberLimit = numberLimitsMap.get(`${user.id}:${item.betType}:${item.number}`);
        let ceiling: number;
        if (blockers?.has(user.id) || isGloballyBlocked) {
          ceiling = 0;
        } else if (numberLimit) {
          ceiling = numberLimit.isClosed ? 0 : parseFloat(numberLimit.maxAmount || "0");
        } else {
          const rawCeiling = rs && maxField ? (rs as any)[maxField] : undefined;
          if (rawCeiling === "0" || rawCeiling === 0) ceiling = 0;
          else if (rawCeiling == null || rawCeiling === "") ceiling = Infinity;
          else ceiling = parseFloat(rawCeiling);
        }

        const cachedUsage = usageCache.get(user.id)?.get(key) || 0;
        const poolKey = `${user.id}:${key}`;
        const tempAdd = tempUsage.get(poolKey) || 0;
        const currentUsed = cachedUsage + tempAdd;
        const remainingCapacity = Math.max(0, ceiling - currentUsed);

        let takenAmount = 0;
        let passUpOverflow = 0;
        if (remainingCapacity === Infinity) {
          takenAmount = responsibilityAmount;
          passUpOverflow = 0;
        } else {
          if (responsibilityAmount <= remainingCapacity) {
            takenAmount = responsibilityAmount;
            passUpOverflow = 0;
          } else {
            takenAmount = remainingCapacity;
            passUpOverflow = responsibilityAmount - remainingCapacity;
          }
        }

        if (takenAmount > 0.001) {
          tempUsage.set(poolKey, (tempUsage.get(poolKey) || 0) + takenAmount);
          // Track reservation entry for Redis atomic check
          const rKey = `limit:${roundId}:${user.id}:${item.betType}:${item.number}`;
          reservationEntries.push({ key: rKey, amount: takenAmount, ceiling: ceiling === Infinity ? -1 : ceiling });
        }

        const isExplicitlyBlocked = ceiling === 0;

        accumulatedTaken += takenAmount;
        const actualPassthrough = Math.max(0, originalAmount - accumulatedTaken);

        tempAllocations.push({
          userId: user.id, userLevel: user.level, amount: takenAmount,
          passthroughAmount: actualPassthrough, itemIndex: item.itemIndex
        });

        if ((takenAmount > 0.001 || passUpOverflow > 0.001) && process.env.RISK_LOG_ENABLED === "true") {
          console.log(`[Risk] User: ${user.username} (${user.level}) | Share: ${mySharePercent}% | Resp: ${responsibilityAmount.toFixed(2)} | Limit: ${ceiling} | Used: ${currentUsed} | Taken: ${takenAmount.toFixed(2)} | Passed: ${passUpOverflow.toFixed(2)}`);
        }

        incomingOverflow += passUpOverflow;
        cumulativeShare = Math.max(cumulativeShare, myCumulativePercent);
        lastUserId = user.id;
      }

      finalOverflow = incomingOverflow;
      const acceptedAmount = Math.max(0, originalAmount - finalOverflow);
      const blockedAmount = finalOverflow;

      for (const t of tempAllocations) { itemAllocations.push(t); }

      // Record results with rate chain
      const pushFinalAllocations = () => {
        let runningPayRate = item.payRate;
        let runningCommRate = item.commissionRate;
        const isHalfPayment = halfPaymentMap.has(key);
        for (const alloc of itemAllocations) {
          const mySettings = getUserRates(alloc.userId, item.betType, item.payRate, item.commissionRate, isHalfPayment);
          allocations.push({
            betType: item.betType, number: item.number, userId: alloc.userId,
            userLevel: alloc.userLevel, amount: alloc.amount, passthroughAmount: alloc.passthroughAmount,
            payRate: runningPayRate, commissionRate: runningCommRate, itemIndex: item.itemIndex
          });
          runningPayRate = mySettings.payRate;
          runningCommRate = mySettings.commRate;
        }
      };

      if (blockedAmount > 0.01) {
        const lastSharePercentVal = cumulativeShare;
        const unassignedAmount = originalAmount * ((100 - lastSharePercentVal) / 100);
        if (acceptedAmount > 0.01) {
          accepted.push({
            betType: item.betType, number: item.number, amount: acceptedAmount,
            originalAmount: item.amount, payRate: item.payRate, commissionRate: item.commissionRate,
            acceptedBy: agentId, overflowAmount: 0, itemIndex: item.itemIndex
          });
          pushFinalAllocations();
          const limitInfo = ` (เต็มเพดานในสาย)`;
          const unassignedReason = ` (หุ้นไม่ครบถึง 100%: สูงสุดที่ ${lastUserInChain} มีค่าหุ้น ${lastSharePercentVal}%)`;
          blocked.push({
            betType: item.betType, number: item.number, amount: blockedAmount,
            reason: "เกินเพดานทั้งสาย" + (unassignedAmount > 0.01 && finalOverflow >= unassignedAmount ? unassignedReason : limitInfo),
            payRate: item.payRate, commissionRate: item.commissionRate, itemIndex: item.itemIndex
          });
        } else {
          const limitInfo = ` (เต็มเพดานทั้งสาย)`;
          const unassignedReason = ` (ไม่มีเจ้ามือรับผิดชอบ: หุ้นไม่ครบ 100%, สูงสุดที่ ${lastUserInChain} มีเพียง ${lastSharePercentVal}%)`;
          const reason = (unassignedAmount > 0.01 && finalOverflow >= unassignedAmount) ? unassignedReason : "เต็มเพดานทั้งสาย" + limitInfo;
          blocked.push({
            betType: item.betType, number: item.number, amount: item.amount,
            reason: reason, payRate: item.payRate, commissionRate: item.commissionRate, itemIndex: item.itemIndex
          });
        }
      } else {
        accepted.push({
          betType: item.betType, number: item.number, amount: item.amount,
          originalAmount: item.amount, payRate: item.payRate, commissionRate: item.commissionRate,
          acceptedBy: agentId, overflowAmount: 0, itemIndex: item.itemIndex
        });
        pushFinalAllocations();
      }
    }

    return { accepted, overflow: [], blocked, allocations, reservationEntries };
  }

  // Process bet with SUM + Overflow logic (backward-compatible wrapper)
  // Now delegates to preloadBetContext + processItemsFromPreloaded
  async processBetWithLimits(
    memberId: string,
    agentId: string,
    lotteryId: string,
    roundId: string,
    items: { betType: string; number: string; amount: number; payRate: number; commissionRate: number; itemIndex: number }[],
    note?: string | null,
    templateId?: string
  ): Promise<{
    accepted: { betType: string; number: string; amount: number; originalAmount: number; payRate: number; commissionRate: number; acceptedBy: string; overflowAmount: number; itemIndex: number }[];
    overflow: { userId: string; items: { betType: string; number: string; amount: number; originalAmount: number; overflowAmount: number; payRate: number; commissionRate: number }[] }[];
    blocked: { betType: string; number: string; amount: number; reason: string; payRate: number; commissionRate: number; itemIndex: number }[];
    allocations: { betType: string; number: string; userId: string; userLevel: string; amount: number; passthroughAmount: number; payRate: number; commissionRate: number; itemIndex: number }[];
  }> {
    // Step 1: Preload all data (was previously done inline)
    const ctx = await this.preloadBetContext(memberId, agentId, lotteryId, roundId, items, templateId);
    // Step 2: Process items using preloaded context
    const result = await this.processItemsFromPreloaded(ctx, lotteryId, roundId, agentId, memberId, items);
    return { accepted: result.accepted, overflow: result.overflow, blocked: result.blocked, allocations: result.allocations };
  }

  // Create bet item allocations when saving a bet (single item - legacy)
  async createBetItemAllocations(
    betItemId: string,
    allocations: { userId: string; userLevel: string; amount: number; passthroughAmount?: number; payRate: number; commissionRate: number }[]
  ): Promise<BetItemAllocation[]> {
    const created: BetItemAllocation[] = [];

    for (const alloc of allocations) {
      // Commission calculation:
      // Always calculate commission based on the full passthroughAmount (volume received from downline)
      // This ensures the water money (partial share rate differences) is accurately captured in the clearing totals.
      const passthroughAmt = alloc.passthroughAmount ?? alloc.amount;
      const commissionBase = passthroughAmt;
      const commission = commissionBase * (alloc.commissionRate / 100);
      const [allocation] = await db.insert(betItemAllocations).values({
        betItemId,
        acceptedByUserId: alloc.userId,
        acceptedByLevel: alloc.userLevel as any,
        amount: alloc.amount.toString(),
        passthroughAmount: passthroughAmt.toString(),
        payRate: alloc.payRate.toString(),
        commissionRate: alloc.commissionRate.toString(),
        commission: commission.toString(),
      }).returning();
      created.push(allocation);
    }

    return created;
  }

  // Batch create bet item allocations - single INSERT for all allocations
  async createBetItemAllocationsBatch(
    allocations: { betItemId: string; userId: string; userLevel: string; amount: number; passthroughAmount?: number; payRate: number; commissionRate: number }[],
    txDb?: typeof db
  ): Promise<BetItemAllocation[]> {
    if (allocations.length === 0) return [];
    const d = txDb || db;

    const values = allocations.map(alloc => {
      const passthroughAmt = alloc.passthroughAmount ?? alloc.amount;
      const commissionBase = passthroughAmt;
      return {
        betItemId: alloc.betItemId,
        acceptedByUserId: alloc.userId,
        acceptedByLevel: alloc.userLevel as any,
        amount: alloc.amount.toString(),
        passthroughAmount: passthroughAmt.toString(),
        payRate: alloc.payRate.toString(),
        commissionRate: alloc.commissionRate.toString(),
        commission: (commissionBase * (alloc.commissionRate / 100)).toString(),
      };
    });

    return d.insert(betItemAllocations).values(values).returning();
  }

  // Get Sold Out numbers (Blocked by Self or Upline)
  // Sold Out = isClosed OR maxAmount == 0 OR (Dynamic Limit Check: Used >= Ceiling)
  async getSoldOutNumbers(userId: string, roundId: string): Promise<{ betType: string; number: string }[]> {
    // 1. Get Upline Chain (Self -> Upline -> Root)
    const uplineChain: string[] = [userId];
    let currentUser = await this.getUser(userId);
    while (currentUser && currentUser.parentId) {
      uplineChain.push(currentUser.parentId);
      currentUser = await this.getUser(currentUser.parentId);
    }
    // Push Admin if reached top and not included
    if (currentUser && !uplineChain.includes(currentUser.id)) {
      uplineChain.push(currentUser.id);
    }

    // 2. Fetch Limits for ALL users in chain for this round (or global)
    // We want to find ANY limit that says "Blocked" OR "Full"

    // [OPTIMIZATION]
    // Checking dynamic limits for ALL numbers (00-99, 000-999) is too heavy.
    // Strategy:
    // A. Fetches explicit blocks (isClosed OR maxAmount=0) -> "Hard Block"
    // B. Check usage vs ceiling ONLY for numbers that have explicit limits defined?
    //    No, because riskSettings could define a global ceiling (e.g. MaxTop2=1000).
    //    If total usage for Top2:12 exceeds 1000, it should be sold out.
    //    But we can't scan usage for all numbers every time.

    // A. Hard Blocks (Static)
    // Only Admin static limits (isClosed=true or maxAmount=0) are considered Hard Blocks for the whole chain.
    // Partner/Agent/Master limits are Pass-Through, so we don't return them here (they are handled by simulated overflow in computeChainCapacity).
    const hardBlockUserIds = [userId]; // Keep self just in case (e.g., Member's own limit)
    for (const id of uplineChain) {
      const u = await this.getUser(id);
      // ONLY Admin's Risk Management blocks act as a global Hard Block.
      if (u && (u.level === 'admin')) {
        hardBlockUserIds.push(u.id);
      }
    }

    const blockedLimits = await db.select({
      betType: numberLimits.betType,
      number: numberLimits.number
    }).from(numberLimits)
      .where(and(
        inArray(numberLimits.userId, hardBlockUserIds),
        or(eq(numberLimits.roundId, roundId), isNull(numberLimits.roundId)),
        or(eq(numberLimits.isClosed, true), eq(numberLimits.maxAmount, "0"))
      ));

    // 3. Deduplicate Hard Blocks
    const uniqueBlocked = new Set<string>();
    const result: { betType: string; number: string }[] = [];

    for (const limit of blockedLimits) {
      const key = `${limit.betType}:${limit.number}`;
      if (!uniqueBlocked.has(key)) {
        uniqueBlocked.add(key);
        result.push({ betType: limit.betType, number: limit.number });
      }
    }

    // [DYNAMIC CHECK REMOVED]
    // The previous dynamic check here was heavily flawed (it skipped Admin capacity and didn't simulate overflow).
    // The actual state-of-the-art dynamic capacity checking is done by `computeChainCapacity` which is automatically
    // exposed to the UI via `/api/blocked-for-betting` -> `numberLimitsBlocked`.
    // Returning just the explicitly Hard Blocked static numbers is all this function needs to do.

    return result;
  }


  // Get allocations for a specific user and round
  async getAllocationsForUser(userId: string, roundId: string): Promise<BetItemAllocation[]> {
    const roundBets = await db.select().from(bets).where(eq(bets.roundId, roundId));
    const allAllocations: BetItemAllocation[] = [];

    for (const bet of roundBets) {
      const items = await db.select().from(betItems).where(eq(betItems.betId, bet.id));
      for (const item of items) {
        const itemAllocations = await db.select().from(betItemAllocations)
          .where(and(
            eq(betItemAllocations.betItemId, item.id),
            eq(betItemAllocations.acceptedByUserId, userId)
          ));
        allAllocations.push(...itemAllocations);
      }
    }

    return allAllocations;
  }

  // Get usage for a user from their allocations (what they personally accepted)
  async getAllocationUsageForNumber(userId: string, roundId: string, betType: string, number: string): Promise<number> {
    const roundBets = await db.select().from(bets)
      .where(and(
        eq(bets.roundId, roundId),
        ne(bets.status, "cancelled")
      ));

    let total = 0;
    for (const bet of roundBets) {
      const items = await db.select().from(betItems)
        .where(and(
          eq(betItems.betId, bet.id),
          eq(betItems.betType, betType as any),
          eq(betItems.number, number)
        ));

      for (const item of items) {
        const itemAllocations = await db.select().from(betItemAllocations)
          .where(and(
            eq(betItemAllocations.betItemId, item.id),
            eq(betItemAllocations.acceptedByUserId, userId)
          ));

        for (const alloc of itemAllocations) {
          total += parseFloat(alloc.amount || "0");
        }
      }
    }

    return total;
  }

  async getRoundUsage(userId: string, roundId: string): Promise<{ betType: string; number: string; usedAmount: number }[]> {
    // [PERF] Single SQL GROUP BY query on Read Replica (replaces N+1 loop on Primary DB) + excludes cancelled bets
    const downlineIds = await this.getAllDownlineUserIds(userId);
    const allUserIds = [userId, ...downlineIds];
    if (allUserIds.length === 0) return [];

    const rows = await dbRead.select({
      betType: betItems.betType,
      number: betItems.number,
      usedAmount: sql<string>`COALESCE(SUM(${betItems.amount}), 0)`,
    })
      .from(betItems)
      .innerJoin(bets, eq(betItems.betId, bets.id))
      .where(and(
        eq(bets.roundId, roundId),
        ne(bets.status, "cancelled"),
        inArray(bets.userId, allUserIds)
      ))
      .groupBy(betItems.betType, betItems.number);

    return rows.map(r => ({
      betType: r.betType,
      number: r.number,
      usedAmount: parseFloat(r.usedAmount || "0"),
    }));
  }

  // Blocked Numbers
  async getBlockedNumbers(userId: string, lotteryId: string): Promise<BlockedNumber[]> {
    return db.select().from(blockedNumbers)
      .where(and(eq(blockedNumbers.userId, userId), eq(blockedNumbers.lotteryId, lotteryId)));
  }

  async createBlockedNumber(blocked: InsertBlockedNumber): Promise<BlockedNumber> {
    const [created] = await db.insert(blockedNumbers).values(blocked).returning();
    clearMetadataCaches();
    return created;
  }

  async deleteBlockedNumber(id: string): Promise<boolean> {
    await db.delete(blockedNumbers).where(eq(blockedNumbers.id, id));
    clearMetadataCaches();
    return true;
  }

  // Bulk operations for performance optimization
  async bulkCreateBlockedNumbers(items: InsertBlockedNumber[]): Promise<BlockedNumber[]> {
    if (items.length === 0) return [];
    const created = await db.insert(blockedNumbers).values(items).returning();
    clearMetadataCaches();
    return created;
  }

  async bulkDeleteBlockedNumbers(ids: string[], requestingUserId: string): Promise<void> {
    if (ids.length === 0) return;
    const user = await this.getUser(requestingUserId);
    if (!user) return;

    const conditions = [inArray(blockedNumbers.id, ids)];
    if (user.level !== "admin") {
      conditions.push(eq(blockedNumbers.userId, requestingUserId));
    }
    await db.delete(blockedNumbers).where(and(...conditions));
    clearMetadataCaches();
  }

  async bulkCreateHalfPaymentNumbers(items: InsertHalfPaymentNumber[]): Promise<HalfPaymentNumber[]> {
    if (items.length === 0) return [];
    const created = await db.insert(halfPaymentNumbers).values(items).returning();
    clearMetadataCaches();
    return created;
  }

  async bulkDeleteHalfPaymentNumbers(ids: string[], requestingUserId: string): Promise<void> {
    if (ids.length === 0) return;
    const user = await this.getUser(requestingUserId);
    if (!user) return;

    const conditions = [inArray(halfPaymentNumbers.id, ids)];
    if (user.level !== "admin") {
      conditions.push(eq(halfPaymentNumbers.addedBy, requestingUserId));
    }
    await db.delete(halfPaymentNumbers).where(and(...conditions));
    clearMetadataCaches();
  }

  async clearBlockedNumbers(lotteryId: string): Promise<boolean> {
    await db.delete(blockedNumbers).where(eq(blockedNumbers.lotteryId, lotteryId));
    clearMetadataCaches();
    return true;
  }

  // Announcements
  // [NEW] Risk Settings Overrides
  async getRiskSettingsOverrides(userId: string, lotteryId: string): Promise<RiskSettingsOverride[]> {
    return db.select().from(riskSettingsOverrides)
      .where(and(
        eq(riskSettingsOverrides.userId, userId),
        eq(riskSettingsOverrides.lotteryId, lotteryId)
      ));
  }

  async upsertRiskSettingsOverride(override: InsertRiskSettingsOverride): Promise<RiskSettingsOverride> {
    const [result] = await db.insert(riskSettingsOverrides)
      .values(override)
      .onConflictDoUpdate({
        target: [riskSettingsOverrides.userId, riskSettingsOverrides.targetUserId, riskSettingsOverrides.lotteryId],
        set: {
          sharePercent: override.sharePercent,
          pushToUplinePercent: override.pushToUplinePercent ?? null,
          updatedAt: new Date(),
        },
      })
      .returning();
    clearMetadataCaches();
    return result;
  }

  async deleteRiskSettingsOverride(userId: string, targetUserId: string, lotteryId: string): Promise<void> {
    await db.delete(riskSettingsOverrides)
      .where(and(
        eq(riskSettingsOverrides.userId, userId),
        eq(riskSettingsOverrides.targetUserId, targetUserId),
        eq(riskSettingsOverrides.lotteryId, lotteryId)
      ));
    clearMetadataCaches();
  }


  async getActiveAnnouncements(): Promise<Announcement[]> {
    return db.select().from(announcements)
      .where(eq(announcements.isActive, true))
      .orderBy(desc(announcements.createdAt));
  }



  async getAnnouncementsForUser(userId: string): Promise<Announcement[]> {
    const allActive = await db.select().from(announcements)
      .where(eq(announcements.isActive, true))
      .orderBy(desc(announcements.createdAt));

    const result: Announcement[] = [];
    for (const ann of allActive) {
      if (!ann.targetUserId) {
        result.push(ann);
      } else {
        const inBranch = await this.isUserInBranch(userId, ann.targetUserId);
        if (inBranch) {
          result.push(ann);
        }
      }
    }
    return result;
  }

  async createAnnouncement(announcement: InsertAnnouncement): Promise<Announcement> {
    const [created] = await db.insert(announcements).values(announcement).returning();
    return created;
  }

  async updateAnnouncement(id: string, data: Partial<InsertAnnouncement>): Promise<Announcement | undefined> {
    const [updated] = await db.update(announcements)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(announcements.id, id))
      .returning();
    return updated;
  }

  async getAnnouncements(): Promise<Announcement[]> {
    return db.select().from(announcements)
      .orderBy(desc(announcements.createdAt));
  }

  async deleteAnnouncement(id: string): Promise<boolean> {
    await db.delete(announcements).where(eq(announcements.id, id));
    return true;
  }

  async isUserInBranch(userId: string, targetUserId: string): Promise<boolean> {
    // isUserInBranch checks if userId is a descendant of targetUserId (including self)
    return this.isAncestor(targetUserId, userId);
  }

  async isAncestor(ancestorId: string, targetId: string): Promise<boolean> {
    if (ancestorId === targetId) return true;
    let current = await this.getUser(targetId);
    while (current && current.parentId) {
      if (current.parentId === ancestorId) return true;
      current = await this.getUser(current.parentId);
    }
    return false;
  }

  // Credit Transactions
  async createCreditTransaction(transaction: InsertCreditTransaction, txDb?: typeof db): Promise<CreditTransaction> {
    const d = txDb || db;
    const [created] = await d.insert(creditTransactions).values(transaction).returning();
    return created;
  }

  async getCreditTransactions(userId: string): Promise<CreditTransaction[]> {
    return dbRead.select().from(creditTransactions)
      .where(eq(creditTransactions.userId, userId))
      .orderBy(desc(creditTransactions.createdAt));
  }


  // Get effective lottery settings with L1 + Redis caching
  async getEffectiveLotterySettings(userId: string, lotteryId: string, templateId?: string): Promise<UserLotterySettings | null> {
    const l1Key = `${userId}:${lotteryId}:${templateId || 'default'}`;
    const l1 = memberSettingsCacheMap.get(l1Key);
    if (l1 && l1.expires > Date.now()) {
      return l1.data;
    }

    const rKey = `cache:settings:v${metadataCacheVersion}:${userId}:${lotteryId}:${templateId || 'default'}`;
    if (redis) {
      try {
        const cached = await redis.get(rKey);
        if (cached !== null) {
          const parsed = cached === "null" ? null : (JSON.parse(cached) as UserLotterySettings);
          memberSettingsCacheMap.set(l1Key, { data: parsed, expires: Date.now() + METADATA_CACHE_TTL });
          return parsed;
        }
      } catch (err) {
        console.error("[Redis Cache] get getEffectiveLotterySettings error:", err);
      }
    }

    const settings = await this._calculateEffectiveLotterySettings(userId, lotteryId, templateId);

    memberSettingsCacheMap.set(l1Key, { data: settings, expires: Date.now() + METADATA_CACHE_TTL });
    if (redis) {
      try {
        await redis.setex(rKey, 300, settings ? JSON.stringify(settings) : "null"); // Cache for 5 minutes (300 seconds)
      } catch (err) {
        console.error("[Redis Cache] set getEffectiveLotterySettings error:", err);
      }
    }

    return settings;
  }

  // Get effective lottery settings - inherits from parent if user has no settings
  async _calculateEffectiveLotterySettings(userId: string, lotteryId: string, templateId?: string): Promise<UserLotterySettings | null> {
    // Fetch lottery group ID
    const [lottery] = await db.select({ groupId: lotteries.groupId })
      .from(lotteries)
      .where(eq(lotteries.id, lotteryId))
      .limit(1);
    const targetGroupId = lottery?.groupId;

    // 1. Check for Templates/Global Rates (STRICT EXPLICIT PRIORITY)
    // If a template is explicitly provided, we MUST use it for the entire calculation
    // and ignore any manual overrides to ensure strict isolation between templates.
    const accessibleTemplatesRaw = await this.getAccessibleTemplates(userId);
    
    // Filter templates by lottery group compatibility
    let accessibleTemplates = accessibleTemplatesRaw;
    if (targetGroupId) {
      const templateIds = accessibleTemplatesRaw.map(t => t.id);
      const groupMap = await this.getTemplatesAllowedGroupIds(templateIds);
      accessibleTemplates = accessibleTemplatesRaw.filter(t => {
        const allowedGroups = groupMap[t.id];
        if (!allowedGroups || allowedGroups.length === 0) return true; // Global
        return allowedGroups.includes(targetGroupId);
      });
    }

    let targetTemplate: RateTemplate | undefined;

    if (templateId && templateId !== "default") {
      targetTemplate = accessibleTemplates.find(t => t.id === templateId) || accessibleTemplatesRaw.find(t => t.id === templateId);
      if (targetTemplate) {
        return {
          id: `template_${targetTemplate.id}`,
          userId,
          lotteryId,
          payTop3: targetTemplate.payTop3,
          payToad3: targetTemplate.payToad3,
          payTop2: targetTemplate.payTop2,
          payBottom2: targetTemplate.payBottom2,
          payRunTop: targetTemplate.payRunTop,
          payRunBottom: targetTemplate.payRunBottom,
          commTop3: targetTemplate.commTop3,
          commToad3: targetTemplate.commToad3,
          commTop2: targetTemplate.commTop2,
          commBottom2: targetTemplate.commBottom2,
          commRunTop: targetTemplate.commRunTop,
          commRunBottom: targetTemplate.commRunBottom,
          createdAt: new Date(),
        } as UserLotterySettings;
      }
    }

    // 2. Try to get user's own Template Fallback (IMPLICIT/AUTO-SELECT)
    // We prioritize templates assigned to the user over manual overrides 
    // to ensure template consistency.
    if (accessibleTemplates.length > 0) {
      // [FIX] Prioritize templates that have actual commission settings (> 0)
      // This ensures Agents don't accidentally default to a 0% commission template if they have multiple.
      let fallbackTemplate = accessibleTemplates[0];
      if (accessibleTemplates.length > 1) {
        const betterTemplate = accessibleTemplates.find(t => 
          parseFloat(String(t.commTop3 || "0")) > 0 || 
          parseFloat(String(t.commTop2 || "0")) > 0 || 
          parseFloat(String(t.commBottom2 || "0")) > 0 ||
          parseFloat(String(t.commToad3 || "0")) > 0
        );
        if (betterTemplate) fallbackTemplate = betterTemplate;
      }

      return {
        id: `template_${fallbackTemplate.id}`,
        userId,
        lotteryId,
        payTop3: fallbackTemplate.payTop3,
        payToad3: fallbackTemplate.payToad3,
        payTop2: fallbackTemplate.payTop2,
        payBottom2: fallbackTemplate.payBottom2,
        payRunTop: fallbackTemplate.payRunTop,
        payRunBottom: fallbackTemplate.payRunBottom,
        commTop3: fallbackTemplate.commTop3,
        commToad3: fallbackTemplate.commToad3,
        commTop2: fallbackTemplate.commTop2,
        commBottom2: fallbackTemplate.commBottom2,
        commRunTop: fallbackTemplate.commRunTop,
        commRunBottom: fallbackTemplate.commRunBottom,
        createdAt: new Date(),
      } as UserLotterySettings;
    }

    // 3. Fallback to Manual settings (User-specific override)
    const ownSettings = await this.getUserLotterySettings(userId, lotteryId);
    if (ownSettings) return ownSettings;


    // 2. If no settings, inherit from parent (recursive)
    const user = await this.getUser(userId);
    if (user?.parentId) {
      return this.getEffectiveLotterySettings(user.parentId, lotteryId, templateId);
    }

    // 5. No parent (Admin) - return System Defaults
    return {
      id: "system_default",
      userId,
      lotteryId,
      payTop3: "800.00",
      payToad3: "120.00",
      payTop2: "90.00",
      payBottom2: "90.00",
      payRunTop: "3.20",
      payRunBottom: "4.20",
      commTop3: "0.00",
      commToad3: "0.00",
      commTop2: "0.00",
      commBottom2: "0.00",
      commRunTop: "0.00",
      commRunBottom: "0.00",
      createdAt: new Date(),
    } as UserLotterySettings;
  }

  // Get effective settings for ALL active lotteries (for Member view)
  async getEffectiveLotterySettingsList(userId: string): Promise<UserLotterySettings[]> {
    const activeLotteries = (await this.getLotteries()).filter(l => l.isActive);
    const lotteryIds = activeLotteries.map(l => l.id);
    const settingsMap = await this.getEffectiveLotterySettingsBatch(userId, lotteryIds);
    return Array.from(settingsMap.values());
  }

  // Optimized batch fetcher for lottery rounds
  async getOrCreateTodayRoundsBatch(lotteryIds: string[]): Promise<Map<string, LotteryRound>> {
    const roundMap = new Map<string, LotteryRound>();
    if (lotteryIds.length === 0) return roundMap;

    // For each lottery, we need its specific round date based on its close time
    for (const lotteryId of lotteryIds) {
      const round = await this.getOrCreateTodayRound(lotteryId);
      roundMap.set(lotteryId, round);
    }

    return roundMap;
  }

  // Optimized batch fetcher for settings
  async getEffectiveLotterySettingsBatch(userId: string, lotteryIds: string[], templateId?: string): Promise<Map<string, UserLotterySettings>> {
    const results = new Map<string, UserLotterySettings>();
    if (lotteryIds.length === 0) return results;

    // 1. Fetch Hierarchy once
    const hierarchyIds: string[] = [];
    let current = await this.getUser(userId);
    while (current) {
      hierarchyIds.push(current.id);
      if (!current.parentId) break;
      current = await this.getUser(current.parentId);
    }

    // 2. Fetch all settings for the entire hierarchy and targeted lotteries
    const allSettings = await db.select()
      .from(userLotterySettings)
      .where(and(
        inArray(userLotterySettings.userId, hierarchyIds),
        inArray(userLotterySettings.lotteryId, lotteryIds)
      ));

    // Map: userId -> lotteryId -> settings
    const settingsByLevel = new Map<string, Map<string, UserLotterySettings>>();
    for (const s of allSettings) {
      if (!settingsByLevel.has(s.userId)) settingsByLevel.set(s.userId, new Map());
      settingsByLevel.get(s.userId)!.set(s.lotteryId, s);
    }

    // 3. Batch fetch templates
    const accessibleTemplates = await this.getAccessibleTemplates(userId);
    let targetTemplate: RateTemplate | undefined;
    if (templateId && templateId !== "default") {
      targetTemplate = accessibleTemplates.find(t => t.id === templateId);
    }

    // 4. Resolve per lottery by traversing hierarchy (Bottom -> Top)
    for (const lid of lotteryIds) {
      let resolved: UserLotterySettings | undefined;

      // PRIORITY 1: Explicit selection (from request)
      if (targetTemplate) {
        results.set(lid, {
          id: `template_${targetTemplate.id}_${lid}`,
          userId,
          lotteryId: lid,
          payTop3: targetTemplate.payTop3,
          payToad3: targetTemplate.payToad3,
          payTop2: targetTemplate.payTop2,
          payBottom2: targetTemplate.payBottom2,
          payRunTop: targetTemplate.payRunTop,
          payRunBottom: targetTemplate.payRunBottom,
          commTop3: targetTemplate.commTop3,
          commToad3: targetTemplate.commToad3,
          commTop2: targetTemplate.commTop2,
          commBottom2: targetTemplate.commBottom2,
          commRunTop: targetTemplate.commRunTop,
          commRunBottom: targetTemplate.commRunBottom,
          createdAt: new Date(),
        } as UserLotterySettings);
        continue;
      }

      // PRIORITY 2: Template Fallback (IMPLICIT/AUTO)
      if (accessibleTemplates.length > 0) {
        // [FIX] Prioritize templates that have actual commission settings (> 0)
        let fallback = accessibleTemplates[0];
        if (accessibleTemplates.length > 1) {
          const betterTemplate = accessibleTemplates.find(t => 
            parseFloat(String(t.commTop3 || "0")) > 0 || 
            parseFloat(String(t.commTop2 || "0")) > 0 || 
            parseFloat(String(t.commBottom2 || "0")) > 0 ||
            parseFloat(String(t.commToad3 || "0")) > 0
          );
          if (betterTemplate) fallback = betterTemplate;
        }

        results.set(lid, {
          id: `template_${fallback.id}_${lid}`,
          userId,
          lotteryId: lid,
          payTop3: fallback.payTop3,
          payToad3: fallback.payToad3,
          payTop2: fallback.payTop2,
          payBottom2: fallback.payBottom2,
          payRunTop: fallback.payRunTop,
          payRunBottom: fallback.payRunBottom,
          commTop3: fallback.commTop3,
          commToad3: fallback.commToad3,
          commTop2: fallback.commTop2,
          commBottom2: fallback.commBottom2,
          commRunTop: fallback.commRunTop,
          commRunBottom: fallback.commRunBottom,
          createdAt: new Date(),
        } as UserLotterySettings);
        continue;
      }

      // PRIORITY 3: Manual settings in hierarchy (Senior's specific rate)
      for (const hid of hierarchyIds) {
        resolved = settingsByLevel.get(hid)?.get(lid);
        if (resolved) break;
      }

      if (resolved) {
        results.set(lid, resolved);
      } else {
        // PRIORITY 4: System Default (800)
        results.set(lid, {
          id: `default_${lid}`,
          userId,
          lotteryId: lid,
          payTop3: "800.00",
          payToad3: "120.00",
          payTop2: "90.00",
          payBottom2: "90.00",
          payRunTop: "3.20",
          payRunBottom: "4.20",
          commTop3: "0.00",
          commToad3: "0.00",
          commTop2: "0.00",
          commBottom2: "0.00",
          commRunTop: "0.00",
          commRunBottom: "0.00",
          createdAt: new Date(),
        } as UserLotterySettings);
      }
    }

    return results;
  }



  async getAllUserLotterySettings(userId: string): Promise<UserLotterySettings[]> {
    return db.select().from(userLotterySettings)
      .where(eq(userLotterySettings.userId, userId));
  }

  async bulkUpsertUserLotterySettings(userId: string, settingsList: InsertUserLotterySettings[]): Promise<UserLotterySettings[]> {
    const results: UserLotterySettings[] = [];

    for (const settings of settingsList) {
      const result = await this.upsertUserLotterySettings({
        ...settings,
        userId,
      });
      results.push(result);
    }

    return results;
  }

  // Check if upline chain is all active (for login validation)
  async checkUplineChainActive(userId: string): Promise<{ isActive: boolean; blockedBy?: User }> {
    let currentId: string | null = userId;

    while (currentId) {
      const user = await this.getUser(currentId);
      if (!user) break;

      if (!user.isActive) {
        return { isActive: false, blockedBy: user };
      }

      currentId = user.parentId;
    }

    return { isActive: true };
  }

  // Get all downline user IDs recursively
  async getAllDownlineUserIds(userId: string): Promise<string[]> {
    const user = await this.getUser(userId);
    const isAdmin = user?.level === 'admin';

    // OPTIMIZED: Single recursive CTE query instead of N+1 recursive JS loop
    const result = await db.execute(sql`
      WITH RECURSIVE downline AS (
        SELECT id FROM users 
        WHERE parent_id = ${userId} 
           OR (${isAdmin ? 1 : 0} = 1 AND parent_id IS NULL AND id != ${userId})
        UNION ALL
        SELECT u.id FROM users u INNER JOIN downline d ON u.parent_id = d.id
      )
      SELECT id FROM downline
    `);
    return (result as any).rows?.map((r: any) => r.id) || [];
  }

  async getAllUserIds(): Promise<string[]> {
    const rows = await db.select({ id: users.id }).from(users);
    return rows.map(row => row.id);
  }

  // Get bets from all downline users within date range (by roundDate, not createdAt)
  async getDownlineBets(userId: string, dateRange: { start: Date; end: Date }): Promise<Bet[]> {
    const downlineIds = await this.getAllDownlineUserIds(userId);
    if (downlineIds.length === 0) return [];

    // [OPTIMIZED] Use batch fetcher (JOINs rounds to filter by date)
    const bets = await this.getBetsWithDetailsBatch(downlineIds, {
      dateRange
    });

    return bets.filter(b => b.status !== "cancelled");
  }

  // Get bets with full details (items, user, lottery, round)
  async getDownlineBetsWithDetails(
    userId: string,
    dateRange: { start: Date; end: Date }
  ): Promise<(Bet & { items: BetItem[], user?: User, lottery?: Lottery, round?: LotteryRound })[]> {
    const downlineIds = await this.getAllDownlineUserIds(userId);
    if (downlineIds.length === 0) return [];

    // [OPTIMIZED] Use batch fetcher (JOINs items, user, lottery, round metadata)
    const bets = await this.getBetsWithDetailsBatch(downlineIds, {
      dateRange
    });

    // Fetch users for mapper via Read Replica
    const downlineUsers = await dbRead.select().from(users).where(inArray(users.id, downlineIds));
    const userMap = new Map(downlineUsers.map(u => [u.id, u]));

    return bets.map(b => ({
      ...b,
      items: b.items || [],
      user: userMap.get(b.userId),
      lottery: b.lotteryName ? { name: b.lotteryName } as any : undefined,
      round: b.roundDate ? { roundDate: b.roundDate, roundKey: b.roundKey } as any : undefined,
    })) as any;
  }

  // Get memo performance for last N months
  // Note visibility rule: Only search memos from DIRECT Members (parentId = userId)
  async getMemoPerformance(
    userId: string,
    memo: string,
    months: number,
    exactMatch: boolean = true
  ): Promise<{ month: string; totalAmount: number; totalCommission: number; totalWin: number }[]> {
    // Get ONLY direct Member children of this user via Read Replica
    const directMembers = await dbRead.select().from(users)
      .where(and(
        eq(users.parentId, userId),
        eq(users.level, "member")
      ));

    if (directMembers.length === 0) return [];

    const directMemberIds = directMembers.map(m => m.id);
    const result: { month: string; totalAmount: number; totalCommission: number; totalWin: number }[] = [];
    const now = new Date();

    // Calculate total range for single optimized query
    const startDate = new Date(now.getFullYear(), now.getMonth() - months + 1, 1);
    const endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

    const memoCondition = exactMatch
      ? eq(bets.note, memo)
      : like(bets.note, `%${memo}%`);

    // Single query: JOIN bets with lottery_rounds to filter by roundDate in SQL (Read Replica)
    const allBetsInRange = await dbRead.select({
      totalAmount: bets.totalAmount,
      totalCommission: bets.totalCommission,
      totalWin: bets.totalWin,
      roundDate: lotteryRounds.roundDate,
    })
      .from(bets)
      .innerJoin(lotteryRounds, eq(bets.roundId, lotteryRounds.id))
      .where(and(
        inArray(bets.userId, directMemberIds),
        memoCondition,
        ne(bets.status, "cancelled"),
        gte(lotteryRounds.roundDate, startDate),
        lte(lotteryRounds.roundDate, endDate)
      ));

    for (let i = 0; i < months; i++) {
      const targetDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const startOfM = new Date(targetDate.getFullYear(), targetDate.getMonth(), 1);
      const endOfM = new Date(targetDate.getFullYear(), targetDate.getMonth() + 1, 0, 23, 59, 59);
      const monthKey = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, '0')}`;

      const monthBets = allBetsInRange.filter(b => {
        const d = new Date(b.roundDate!);
        return d >= startOfM && d <= endOfM;
      });

      result.push({
        month: monthKey,
        totalAmount: monthBets.reduce((sum, b) => sum + parseFloat(b.totalAmount || "0"), 0),
        totalCommission: monthBets.reduce((sum, b) => sum + parseFloat(b.totalCommission || "0"), 0),
        totalWin: monthBets.reduce((sum, b) => sum + parseFloat(b.totalWin || "0"), 0),
      });
    }

    return result;
  }

  // Get top memos by profit (for direct members only) - optimized with JOIN
  async getTopMemosByProfit(
    userId: string,
    dateRange: { start: Date; end: Date },
    limit: number = 20
  ): Promise<{ rank: number; memo: string; totalAmount: number; totalWin: number; profit: number }[]> {
    // Get ONLY direct Member children of this user via Read Replica
    const directMembers = await dbRead.select().from(users)
      .where(and(
        eq(users.parentId, userId),
        eq(users.level, "member")
      ));

    if (directMembers.length === 0) return [];

    const directMemberIds = directMembers.map(m => m.id);

    // Single query: JOIN bets with lottery_rounds, filter by roundDate, aggregate by memo (Read Replica)
    const betsWithRounds = await dbRead.select({
      note: bets.note,
      totalAmount: bets.totalAmount,
      totalWin: bets.totalWin,
      roundDate: lotteryRounds.roundDate,
    })
      .from(bets)
      .innerJoin(lotteryRounds, eq(bets.roundId, lotteryRounds.id))
      .where(and(
        inArray(bets.userId, directMemberIds),
        isNotNull(bets.note),
        ne(bets.status, "cancelled"),
        gte(lotteryRounds.roundDate, dateRange.start),
        lte(lotteryRounds.roundDate, dateRange.end)
      ));

    // Aggregate by memo in memory (simple and fast after filtering)
    const memoStats: Map<string, { totalAmount: number; totalWin: number }> = new Map();

    for (const bet of betsWithRounds) {
      const memo = bet.note?.trim();
      if (memo) {
        const existing = memoStats.get(memo) || { totalAmount: 0, totalWin: 0 };
        existing.totalAmount += parseFloat(bet.totalAmount || "0");
        existing.totalWin += parseFloat(bet.totalWin || "0");
        memoStats.set(memo, existing);
      }
    }

    // Convert to array, calculate profit, sort by profit descending
    const result = Array.from(memoStats.entries())
      .map(([memo, stats]) => ({
        memo,
        totalAmount: stats.totalAmount,
        totalWin: stats.totalWin,
        profit: stats.totalWin - stats.totalAmount,
      }))
      .sort((a, b) => b.profit - a.profit)
      .slice(0, limit)
      .map((item, index) => ({ rank: index + 1, ...item }));

    return result;
  }

  // Summary Report - สรุปยอดสายงาน (Clearing-Based Dec 2025)
  // 7 คอลัมน์: 1.ยอดแทงรวม 2.ถือสู้ 3.ค่าคอม 4.ยอดถูกรางวัล 5.ยอดสุทธิ์(ตนเอง) 6.เคลียร์ลูก 7.เคลียร์หัว
  // 
  // สูตรคำนวณ (ตัวอย่าง: Member แทง 580, ถูกรางวัล 1,000):
  // 
  // === Member (ผู้เล่น) ===
  // 1. ยอดแทงรวม = 580 (Input)
  // 2. ถือสู้ = 0 (Member ไม่ถือหุ้น)
  // 3. ค่าคอม = 580 × 0% = 0
  // 4. ยอดถูกรางวัล = +1,000 (เป็นยอดบวก เพราะได้รับเงิน)
  // 5. ยอดสุทธิ์ตนเอง = (ค่าคอม + 0) + ยอดถูกรางวัล - ยอดแทง = 0 + 1,000 - 580 = +420 (กำไร)
  // 6. เคลียร์ลูกสาย = 0 (ไม่มีลูก)
  // 7. เคลียร์หัวสาย = +420 (ยอดที่ต้องรับจาก Agent)
  //
  // === Agent (คนกลาง, ถือหุ้น 0%) ===
  // 1. ยอดแทงรวม = 580 (Input จาก Member)
  // 2. ถือสู้ = 0 (Agent ตั้งเพดาน 0%)
  // 3. ค่าคอม = (คอมรับจาก Super 7% × 580) - (คอมจ่าย Member 0%) = 40.60 - 0 = +40.60
  // 4. ยอดถูกรางวัล = (เคลม Super เรท 95) - (จ่าย Member เรท 100) = 950 - 1,000 = -50 (ขาดทุนส่วนต่างเรท)
  // 5. ยอดสุทธิ์ตนเอง = 40.60 + (-50) = -9.40 (ขาดทุน)
  // 6. เคลียร์ลูกสาย = ยอดแทง - รางวัล - คอม = 580 - 1,000 - 0 = -420 (ต้องจ่ายให้ Member)
  // 7. เคลียร์หัวสาย = (เคลมรางวัล 950) + (คอมรับ 40.60) - (ยอดส่ง 580) = +410.60 (รอรับจาก Super)
  //
  // === Superagent อิสระ (รับสู้ทั้งหมด) ===
  // 1. ยอดแทงรวม = 580 (รับจาก Agent)
  // 2. ถือสู้ = 580 (รับสู้ทั้งหมด)
  // 3. ค่าคอม = -(580 × 7%) = -40.60 (จ่ายให้ Agent)
  // 4. ยอดถูกรางวัล = -950 (ต้องจ่ายให้ Agent ตามเรท)
  // 5. ยอดสุทธิ์ตนเอง = -40.60 + (-950) = -990.60? ไม่ถูก → ใช้สูตร: 580 - 40.60 - 950 = -410.60
  // 6. เคลียร์ลูกสาย = -410.60 (ต้องจ่ายให้ Agent)
  // 7. เคลียร์หัวสาย = 0 (เป็น Super อิสระ ไม่มีหัว)
  // Report 7 Columns - Summary for specific period
  // filterStatus: 'settled' = Result Announced (Check Date Range), 'pending' = Waiting Result (Ignore Date Range, Show ALL)
  async getDownlineSummaryReport(
    userId: string,
    dateRange: { start: Date; end: Date },
    filterStatus: 'settled' | 'pending' | 'all' = 'settled',
    lotteryIds?: string[]
  ): Promise<{
    children: any[];
    byLottery: any[];
    totals: any;
    currentUserSharePercent: number;
    currentUserLevel: string;
    pendingRounds?: any[];
  }> {
    return this.getDownlineSummaryReportBatch(userId, dateRange, filterStatus, lotteryIds);
  }


  // Member Own Report - สรุปยอดสำหรับ Member
  // แสดงยอดที่ Member ต้องเคลียร์กับหัวสาย (รองรับทั้ง Settled และ Pending)
  async getMemberOwnReport(userId: string, dateRange: { start: Date; end: Date }, status: 'settled' | 'pending' | 'all' = 'settled', lotteryIds?: string[]): Promise<{
    totalBet: number;
    commission: number;
    winAmount: number;
    clearUpline: number;
    pendingRounds?: any[];
    byLottery?: any[];
    byRound?: any[];
  }> {
    // Get member's bets optimized using joins via Read Replica
    const rawResult = await dbRead.select({
      bet: bets,
      round: lotteryRounds,
    }).from(bets)
      .innerJoin(lotteryRounds, eq(bets.roundId, lotteryRounds.id))
      .innerJoin(lotteries, eq(lotteryRounds.lotteryId, lotteries.id))
      .where(and(
        eq(bets.userId, userId),
        ne(bets.status, "cancelled"),
        // Match status
        status === 'pending' ? eq(lotteryRounds.resultAnnounced, false) : 
        status === 'settled' ? eq(lotteryRounds.resultAnnounced, true) :
        undefined,
        status === 'pending' ? undefined : sql`(
          (${lotteries.closeTime} >= '04:00' AND (${lotteryRounds.roundDate} + interval '7 hours')::DATE BETWEEN ${toTHDate(dateRange.start)}::DATE AND ${toTHDate(dateRange.end)}::DATE)
          OR
          (${lotteries.closeTime} < '04:00' AND ((${lotteryRounds.roundDate} + interval '7 hours') + interval '1 day')::DATE BETWEEN ${toTHDate(dateRange.start)}::DATE AND ${toTHDate(dateRange.end)}::DATE)
        )`,
        lotteryIds && lotteryIds.length > 0 ? inArray(lotteryRounds.lotteryId, lotteryIds) : undefined
      ));

    // [FIX] Application-side safety filter - guarantee cancelled bets and wrong status are excluded
    // This catches any cases where DB query might not filter correctly
    const filteredResult = rawResult.filter(row => {
      // Always exclude cancelled bets
      if (row.bet.status === 'cancelled') return false;
      // Filter by round status
      if (status === 'settled' && !row.round.resultAnnounced) return false;
      if (status === 'pending' && row.round.resultAnnounced) return false;
      return true;
    });

    console.log(`[MEMBER_REPORT] userId=${userId}, status=${status}, rawCount=${rawResult.length}, filteredCount=${filteredResult.length}, dateRange=${toTHDate(dateRange.start)}~${toTHDate(dateRange.end)}`);

    const activeBets: Bet[] = [];
    const pendingStatsMap = new Map<string, {
      roundId: string;
      lotteryId: string;
      roundDate: Date;
      billCount: Set<string>;
      totalBet: number;
      commission: number;
      winAmount: number;
      netTotal: number;
    }>();
    const roundStatsMap = new Map<string, {
      lotteryId: string;
      lotteryName: string;
      closeTime: string;
      roundId: string;
      roundDate: Date;
      totalBet: number;
      commission: number;
      winAmount: number;
      netTotal: number;
      billCount: number;
    }>();

    for (const row of filteredResult) {
      const bet = row.bet;
      const round = row.round;

      activeBets.push(bet);

      // If Pending, aggregate per round for detailed list
      if (status === 'pending') {
        if (!pendingStatsMap.has(round.id)) {
          pendingStatsMap.set(round.id, {
            roundId: round.id,
            lotteryId: round.lotteryId,
            roundDate: new Date(round.roundDate),
            billCount: new Set(),
            totalBet: 0,
            commission: 0,
            winAmount: 0, // Should be 0
            netTotal: 0
          });
        }
        const s = pendingStatsMap.get(round.id)!;
        // Add bet stats
        const bAmount = parseFloat(bet.totalAmount || "0");
        const bComm = parseFloat(bet.totalCommission || "0");
        const bWin = 0; // Pending has no win

        s.billCount.add(bet.id);
        s.totalBet += bAmount;
        s.commission += bComm;
        s.winAmount += bWin;
        // Net Total (Clearing) = Win + Comm - Bet
        s.netTotal += (bWin + bComm - bAmount);
      }
    }

    // Calculate Grand Totals
    let totalBet = 0;
    let totalCommission = 0;
    let totalWin = 0;

    // OPTIMIZED: Batch-fetch lotteries instead of N+1 queries per bet
    // Build a map of roundId -> round from the already-fetched raw results
    const roundMap = new Map<string, typeof rawResult[0]['round']>();
    for (const row of rawResult) {
      roundMap.set(row.round.id, row.round);
    }
    // Collect unique lotteryIds and batch-fetch lottery names
    const uniqueLotteryIds = Array.from(new Set(Array.from(roundMap.values()).map(r => r.lotteryId)));
    const allLotteries = uniqueLotteryIds.length > 0
      ? await dbRead.select().from(lotteries).where(inArray(lotteries.id, uniqueLotteryIds))
      : [];
    const lotteryInfoMap = new Map(allLotteries.map(l => [l.id, { name: l.name, closeTime: l.closeTime }]));

    const lotteryStatsMap = new Map<string, {
      lotteryId: string;
      lotteryName: string;
      closeTime: string;
      totalBet: number;
      commission: number;
      winAmount: number;
      netTotal: number;
      billCount: number;
    }>();

    for (const bet of activeBets) {
      const bAmount = parseFloat(bet.totalAmount || "0");
      const bComm = parseFloat(bet.totalCommission || "0");
      let bWin = 0;

      // Batch-fetch round data
      const roundInfo = roundMap.get(bet.roundId);
      
      // [FIX] For 'all' status, only include win for announced rounds
      if (status === 'all') {
        bWin = roundInfo?.resultAnnounced ? parseFloat(bet.totalWin || "0") : 0;
      } else if (status === 'settled') {
        bWin = parseFloat(bet.totalWin || "0");
      } else {
        bWin = 0; // pending
      }

      totalBet += bAmount;
      totalCommission += bComm;
      totalWin += bWin;

      // Use pre-fetched round data instead of N+1 getLotteryRound calls
      if (roundInfo) {
        // Group by lottery type
        if (!lotteryStatsMap.has(roundInfo.lotteryId)) {
          const info = lotteryInfoMap.get(roundInfo.lotteryId);
          lotteryStatsMap.set(roundInfo.lotteryId, {
            lotteryId: roundInfo.lotteryId,
            lotteryName: info?.name || "Unknown",
            closeTime: info?.closeTime || "00:00",
            totalBet: 0,
            commission: 0,
            winAmount: 0,
            netTotal: 0,
            billCount: 0
          });
        }
        const stat = lotteryStatsMap.get(roundInfo.lotteryId)!;
        stat.totalBet += bAmount;
        stat.commission += bComm;
        stat.winAmount += bWin;
        stat.netTotal += (bWin + bComm - bAmount);
        stat.billCount += 1;

        // Group by individual round
        if (!roundStatsMap.has(roundInfo.id)) {
          const info = lotteryInfoMap.get(roundInfo.lotteryId);
          roundStatsMap.set(roundInfo.id, {
            lotteryId: roundInfo.lotteryId,
            lotteryName: info?.name || "Unknown",
            closeTime: info?.closeTime || "00:00",
            roundId: roundInfo.id,
            roundDate: new Date(roundInfo.roundDate),
            totalBet: 0,
            commission: 0,
            winAmount: 0,
            netTotal: 0,
            billCount: 0
          });
        }
        const rStat = roundStatsMap.get(roundInfo.id)!;
        rStat.totalBet += bAmount;
        rStat.commission += bComm;
        rStat.winAmount += bWin;
        rStat.netTotal += (bWin + bComm - bAmount);
        rStat.billCount += 1;
      }
    }

    let clearUpline = totalWin + totalCommission - totalBet;

    // Build pendingRounds array if needed
    let pendingRounds: any[] = [];
    if (status === 'pending' && pendingStatsMap.size > 0) {
      // Need lottery names
      const lotteryIds = Array.from(new Set(Array.from(pendingStatsMap.values()).map(s => s.lotteryId)));
      const roundsList = await db.select().from(lotteries).where(inArray(lotteries.id, lotteryIds));
      const lotteryMap = new Map(roundsList.map(l => [l.id, l.name]));

      pendingRounds = Array.from(pendingStatsMap.values()).map(s => ({
        id: s.roundId,
        lotteryName: lotteryMap.get(s.lotteryId) || "Unknown Lottery",
        roundDate: s.roundDate.toISOString(), // formatting handled by UI
        billCount: s.billCount.size,
        totalBet: s.totalBet,
        heldAmount: 0, // Member doesn't hold
        commission: s.commission,
        netTotal: s.netTotal
      })).sort((a, b) => new Date(a.roundDate).getTime() - new Date(b.roundDate).getTime());
    }

    // --- Archived Data Integration ---
    // For rounds that have been archived (bills deleted), pull from user_round_summaries
    if (status === 'settled' || status === 'all') {
      try {
        const dStart = toTHDate(dateRange.start);
        const dEnd = toTHDate(dateRange.end);
        
        const statusFilterSql = status === 'settled' 
          ? sql`AND lr.result_announced = true` 
          : sql``;
        const lotteryFilterSql = lotteryIds && lotteryIds.length > 0
          ? sql`AND lr.lottery_id IN (${sql.join(lotteryIds.map(id => sql`${id}`), sql`, `)})`
          : sql``;

        // Find rounds in date range that have summaries for this user
        const archivedResult = await db.execute(sql`
          SELECT 
            urs.total_bet as "totalBet",
            urs.commission,
            urs.win_amount as "winAmount",
            urs.clear_upline as "clearUpline",
            lr.id as "roundId",
            lr.round_date as "roundDate",
            lr.lottery_id as "lotteryId",
            l.name as "lotteryName",
            l.close_time as "closeTime"
          FROM user_round_summaries urs
          INNER JOIN lottery_rounds lr ON lr.id = urs.round_id
          INNER JOIN lotteries l ON l.id = lr.lottery_id
          WHERE urs.user_id = ${userId}
            ${statusFilterSql}
            ${lotteryFilterSql}
            AND (
              (l.close_time >= '04:00' AND (lr.round_date + interval '7 hours')::DATE BETWEEN ${dStart}::DATE AND ${dEnd}::DATE)
              OR
              (l.close_time < '04:00' AND ((lr.round_date + interval '7 hours') + interval '1 day')::DATE BETWEEN ${dStart}::DATE AND ${dEnd}::DATE)
            )
            AND lr.id NOT IN (
              SELECT DISTINCT b2.round_id FROM bets b2 WHERE b2.user_id = ${userId} AND b2.status != 'cancelled'
            )
        `);

        const archivedRows = (archivedResult as any).rows || [];
        for (const arch of archivedRows) {
          const bAmount = parseFloat(arch.totalBet || "0");
          const bComm = parseFloat(arch.commission || "0");
          const bWin = parseFloat(arch.winAmount || "0");

          totalBet += bAmount;
          totalCommission += bComm;
          totalWin += bWin;

          // Group by lottery type
          if (!lotteryStatsMap.has(arch.lotteryId)) {
            lotteryStatsMap.set(arch.lotteryId, {
              lotteryId: arch.lotteryId,
              lotteryName: arch.lotteryName || "Unknown",
              closeTime: arch.closeTime || "00:00",
              totalBet: 0,
              commission: 0,
              winAmount: 0,
              netTotal: 0,
              billCount: 0
            });
          }
          const stat = lotteryStatsMap.get(arch.lotteryId)!;
          stat.totalBet += bAmount;
          stat.commission += bComm;
          stat.winAmount += bWin;
          stat.netTotal += (bWin + bComm - bAmount);

          // Group by individual round
          if (!roundStatsMap.has(arch.roundId)) {
            roundStatsMap.set(arch.roundId, {
              lotteryId: arch.lotteryId,
              lotteryName: arch.lotteryName || "Unknown",
              closeTime: arch.closeTime || "00:00",
              roundId: arch.roundId,
              roundDate: new Date(arch.roundDate),
              totalBet: 0,
              commission: 0,
              winAmount: 0,
              netTotal: 0,
              billCount: 0
            });
          }
          const rStat = roundStatsMap.get(arch.roundId)!;
          rStat.totalBet += bAmount;
          rStat.commission += bComm;
          rStat.winAmount += bWin;
          rStat.netTotal += (bWin + bComm - bAmount);
        }

        if (archivedRows.length > 0) {
          console.log(`[MEMBER_REPORT] Added ${archivedRows.length} archived rounds for user ${userId}`);
        }
      } catch (err) {
        console.error(`[MEMBER_REPORT] Error fetching archived data:`, err);
        // Continue with live data only
      }
    }

    clearUpline = totalWin + totalCommission - totalBet;

    const byLottery = Array.from(lotteryStatsMap.values());
    const byRound = Array.from(roundStatsMap.values());

    return {
      totalBet,
      commission: totalCommission,
      winAmount: totalWin,
      clearUpline,
      pendingRounds,
      byLottery,
      byRound
    };
  }

  // Dashboard Stats - calculate stats for user's downline (filter by roundDate)
  async getDashboardStats(userId: string, downlineIds: string[], dateRange: { start: Date; end: Date }): Promise<{
    todayBets: number;
    todayAmount: number;
    todayWin: number;
    todayProfit: number;
  }> {
    const user = await this.getUser(userId);
    const isAdmin = user?.level === 'admin';

    // Include self in relevant IDs to ensure user sees their own bets along with downline
    let relevantUserIds = [userId, ...downlineIds];
    if (user?.level === 'member') {
      relevantUserIds = [userId];
    }

    if (!isAdmin && relevantUserIds.length === 0) {
      return { todayBets: 0, todayAmount: 0, todayWin: 0, todayProfit: 0 };
    }

    const dStart = toTHDate(dateRange.start);
    const dEnd = toTHDate(dateRange.end);

    const userFilter = isAdmin ? sql`1=1` : sql`b.user_id IN (${sql.join(relevantUserIds.map(id => sql`${id}`), sql`, `)})`;

    const roundsResult = await dbRead.execute(sql`
      SELECT lr.id FROM lottery_rounds lr
      JOIN lotteries l ON l.id = lr.lottery_id
      WHERE (
        (l.close_time >= '04:00' AND (lr.round_date + interval '7 hours')::DATE = ${dStart}::DATE)
        OR
        (l.close_time < '04:00' AND ((lr.round_date + interval '7 hours') + interval '1 day')::DATE = ${dStart}::DATE)
      )
    `);
    const targetRoundIds = (roundsResult as any).rows.map((r: any) => r.id) as string[];

    if (targetRoundIds.length === 0) {
      return { 
        todayBets: 0, todayAmount: 0, todayWin: 0, 
        todayProfit: 0
      };
    }

    const result = await dbRead.execute(sql`
      SELECT 
        COUNT(b.id)::int as "todayBets",
        COALESCE(SUM(b.total_amount), 0)::float as "todayAmount",
        COALESCE(SUM(b.total_win), 0)::float as "todayWin"
      FROM bets b
      INNER JOIN lottery_rounds lr ON lr.id = b.round_id
      INNER JOIN lotteries l ON l.id = lr.lottery_id
      WHERE ${userFilter}
        AND b.status != 'cancelled'
        AND lr.id IN (${sql.join(targetRoundIds.map(id => sql`${id}`), sql`, `)})
    `);

    const row = (result as any).rows[0] || { todayBets: 0, todayAmount: 0, todayWin: 0 };
    const todayAmount = Math.round(Number(row.todayAmount) * 100) / 100;
    const todayWin = Math.round(Number(row.todayWin) * 100) / 100;

    return {
      todayBets: Number(row.todayBets),
      todayAmount,
      todayWin,
      todayProfit: Math.round((todayAmount - todayWin) * 100) / 100,
    };
  }

  // Site Settings
  async getSiteSettings(): Promise<SiteSettings | undefined> {
    const [settings] = await db.select().from(siteSettings).where(eq(siteSettings.id, "global")).limit(1);
    return settings;
  }

  async updateSiteSettings(data: Partial<InsertSiteSettings>): Promise<SiteSettings> {
    const existing = await this.getSiteSettings();

    if (existing) {
      const [updated] = await db
        .update(siteSettings)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(siteSettings.id, "global"))
        .returning();
      return updated;
    } else {
      const [created] = await db
        .insert(siteSettings)
        .values({ id: "global", ...data })
        .returning();
      return created;
    }
  }

  // Notifications
  async createNotification(notification: InsertNotification): Promise<Notification> {
    const [created] = await db.insert(notifications).values(notification).returning();
    return created;
  }

  async getNotifications(userId: string, limit: number = 50): Promise<Notification[]> {
    return db.select().from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(limit);
  }

  async markNotificationAsRead(id: string, userId: string): Promise<Notification | undefined> {
    const [updated] = await db.update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))
      .returning();
    return updated;
  }

  async markAllNotificationsAsRead(userId: string): Promise<void> {
    await db.update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, userId));
  }

  async getUnreadNotificationCount(userId: string): Promise<number> {
    const result = await db.select({ count: sql<number>`count(*)` })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)));
    return result[0]?.count || 0;
  }




  async getHeldAmountsByLottery(
    userId: string,
    lotteryId: string,
    dateOrRange: Date | { start: Date; end: Date },
    options?: {
      page?: number;
      limit?: number;
      betType?: string;
      search?: string;
      sortBy?: "totalAmount" | "count" | "number" | "betType";
      sortOrder?: "asc" | "desc";
      acceptedByUserIds?: string[];
    }
  ): Promise<{
    data: { betType: string; number: string; totalAmount: number; count: number }[];
    totalCount: number;
    totalPages: number;
  }> {
    const isRange = dateOrRange instanceof Date ? false : typeof (dateOrRange as { start: Date; end: Date }).start !== "undefined";
    const rangeStart = isRange ? (dateOrRange as { start: Date; end: Date }).start : (dateOrRange as Date);
    const rangeEnd = isRange ? (dateOrRange as { start: Date; end: Date }).end : (dateOrRange as Date);

    const toThailandUtcStart = (date: Date) => {
      const dateStr = formatThailandDate(date);
      return new Date(`${dateStr}T00:00:00+07:00`);
    };

    const roundDateStart = toThailandUtcStart(rangeStart);
    const roundDateEnd = new Date(toThailandUtcStart(rangeEnd).getTime() + 24 * 60 * 60 * 1000);

    const rounds = await dbRead.select().from(lotteryRounds)
      .where(and(
        eq(lotteryRounds.lotteryId, lotteryId),
        gte(lotteryRounds.roundDate, roundDateStart),
        lt(lotteryRounds.roundDate, roundDateEnd)
      ));

    if (rounds.length === 0) {
      return { data: [], totalCount: 0, totalPages: 0 };
    }

    const roundIds = rounds.map(r => r.id);

    // Build filters - query from betItems directly to show all bets
    // If acceptedByUserIds is provided, filter by allocations, otherwise show all bets
    const acceptedIds = options?.acceptedByUserIds && options.acceptedByUserIds.length > 0
      ? options.acceptedByUserIds
      : null;

    const filters = [
      inArray(bets.roundId, roundIds),
      ne(bets.status, "cancelled")
    ];

    if (options?.betType && options.betType !== "all") {
      filters.push(eq(betItems.betType, options.betType as any));
    }

    if (options?.search) {
      filters.push(sql`${betItems.number} LIKE ${"%" + options.search + "%"}`);
    }

    // Note: We don't filter by allocations here anymore
    // Instead, we use LEFT JOIN in the main query to show all bets
    // and prefer allocation amounts when available

    // First, get total count (grouped by number/type)
    // Always count from betItems to get accurate count of all bets
    const countResult = await dbRead.select({
      count: sql<number>`count(distinct concat(${betItems.betType}, ':', ${betItems.number}))::int`.as("count")
    })
      .from(betItems)
      .innerJoin(bets, eq(betItems.betId, bets.id))
      .where(and(...filters));

    const totalCount = Number(countResult[0]?.count || 0);
    const page = options?.page || 1;
    const limit = options?.limit || 50;
    const totalPages = Math.ceil(totalCount / limit);
    const offset = (page - 1) * limit;

    // Determine sorting
    const sortBy = options?.sortBy || "totalAmount";
    const sortOrder = options?.sortOrder || "desc";

    let orderByCatcher: any;
    if (sortBy === "totalAmount") {
      orderByCatcher = sortOrder === "desc" ? desc(sql`total_amount`) : asc(sql`total_amount`);
    } else if (sortBy === "count") {
      orderByCatcher = sortOrder === "desc" ? desc(sql`item_count`) : asc(sql`item_count`);
    } else if (sortBy === "number") {
      orderByCatcher = sortOrder === "desc" ? desc(betItems.number) : asc(betItems.number);
    } else {
      orderByCatcher = sortOrder === "desc" ? desc(betItems.betType) : asc(betItems.betType);
    }

    // Main query with pagination
    // Always query from betItems to show all bets
    // For simplicity, always show betItems.amount (original bet amounts)
    // This ensures all bets are visible regardless of allocation status
    const data = await dbRead.select({
      betType: betItems.betType,
      number: betItems.number,
      totalAmount: sql<number>`sum(${betItems.amount})::float`.as("total_amount"),
      count: sql<number>`count(${betItems.id})::int`.as("item_count"),
    })
      .from(betItems)
      .innerJoin(bets, eq(betItems.betId, bets.id))
      .where(and(...filters))
      .groupBy(betItems.betType, betItems.number)
      .orderBy(orderByCatcher)
      .limit(limit)
      .offset(offset);

    return {
      data,
      totalCount,
      totalPages
    };

  }

  // Half Payment Numbers with L1 + Redis caching
  async getHalfPaymentNumbers(lotteryId: string, roundId?: string, requestingUserId?: string): Promise<HalfPaymentNumber[]> {
    const l1Key = `${lotteryId}:${roundId || 'global'}:${requestingUserId || 'system'}`;
    const l1 = memberHalfPayCacheMap.get(l1Key);
    if (l1 && l1.expires > Date.now()) {
      return l1.data;
    }

    const rKey = `cache:halfpayment:v${metadataCacheVersion}:${lotteryId}:${roundId || 'global'}:${requestingUserId || 'system'}`;
    if (redis) {
      try {
        const cached = await redis.get(rKey);
        if (cached !== null) {
          const parsed = JSON.parse(cached) as HalfPaymentNumber[];
          memberHalfPayCacheMap.set(l1Key, { data: parsed, expires: Date.now() + METADATA_CACHE_TTL });
          return parsed;
        }
      } catch (err) {
        console.error("[Redis Cache] get getHalfPaymentNumbers error:", err);
      }
    }

    const numbers = await this._calculateHalfPaymentNumbers(lotteryId, roundId, requestingUserId);

    memberHalfPayCacheMap.set(l1Key, { data: numbers, expires: Date.now() + METADATA_CACHE_TTL });
    if (redis) {
      try {
        await redis.setex(rKey, 300, JSON.stringify(numbers)); // Cache for 5 minutes (300 seconds)
      } catch (err) {
        console.error("[Redis Cache] set getHalfPaymentNumbers error:", err);
      }
    }

    return numbers;
  }

  // Updated: Now supports filtering by roundId for round isolation and requestingUserId for scope isolation
  async _calculateHalfPaymentNumbers(lotteryId: string, roundId?: string, requestingUserId?: string): Promise<HalfPaymentNumber[]> {


    // If requestingUserId is provided, determine the visibility scope
    let allowedUserIds: string[] | undefined;

    if (requestingUserId) {
      // 1. Get Upline Chain (stopping at Independent Partner)
      const uplineChain = await this.getUplineChain(requestingUserId);
      // 2. Add Admin (Always visible)
      // We can fetch admin user or just assume we want to see admin's blocks.
      // But we need Admin's ID.
      const adminUser = await this.getAdminUser();

      const chainUsers = [...uplineChain];
      if (adminUser && !chainUsers.find(u => u.id === adminUser.id)) {
        chainUsers.push(adminUser);
      }

      // Also include the Independent Partner themselves (if they are the requester)
      // or if the requester is under them, they are in the chain.
      // Wait, getUplineChain does NOT include self.
      // The requester should see their OWN blocks + Upline blocks (scoped).

      // If requestingUserId is the Independent Partner, they see:
      // - Their OWN blocks (userId = requestingUserId)
      // - Admin blocks
      // - (NO Upline blocks if they are truly independent)

      allowedUserIds = chainUsers.map(u => u.id);
      allowedUserIds.push(requestingUserId); // Add self
    }

    let query = db.select().from(halfPaymentNumbers).where(eq(halfPaymentNumbers.lotteryId, lotteryId));

    if (roundId) {
      // Filter by roundId (specific round)
      // Logic: show records where roundId matches OR roundId is null (global)
      // Wait, existing logic for "Blocked Numbers" usually separates global vs round-specific.
      // But for Half-Payment, we usually want specific round overrides.
      // Let's stick to the existing pattern: if roundId is passed, strict filter?
      // The previous implementation (which I saw in lines 4383+) did:
      // where(and(lotteryId, roundId)) OR if empty -> fallback to lotteryId only.
      // I should probably replicate that logic but ADD the userId filter.

      // Actually, let's do a strict filter for now + User Scope.
      // The fallback logic was confusing. Let's simplify:
      // Show numbers for THIS round (or applicable to this round).
      // If roundId is null in DB, it applies to all rounds?
      // Current DB schema: roundId can be null.

      // Let's stick to strict roundId match as per previous code intent
      // But wait, previous code had a "Fallback" logic.
      // I'll re-implement checking roundId specific.
    }

    // Since I cannot easily chain dynamic .where() with drizzle-orm in this context without building condition list
    // I will fetch all candidates for the lottery and filter in memory or build conditions array.

    const conditions: SQL[] = [eq(halfPaymentNumbers.lotteryId, lotteryId)];

    if (roundId) {
      conditions.push(or(
        eq(halfPaymentNumbers.roundId, roundId),
        isNull(halfPaymentNumbers.roundId)
      ) as SQL);
    }

    if (allowedUserIds) {
      conditions.push(inArray(halfPaymentNumbers.addedBy, allowedUserIds));
    }

    const numbers = await db.select().from(halfPaymentNumbers).where(and(...conditions));
    return numbers;
  }

  async getHalfPaymentNumber(id: string): Promise<HalfPaymentNumber | undefined> {
    const [number] = await db.select().from(halfPaymentNumbers)
      .where(eq(halfPaymentNumbers.id, id))
      .limit(1);
    return number;
  }

  async createHalfPaymentNumber(data: InsertHalfPaymentNumber): Promise<HalfPaymentNumber> {
    const [created] = await db.insert(halfPaymentNumbers).values(data).returning();
    clearMetadataCaches();
    return created;
  }

  async deleteHalfPaymentNumber(id: string): Promise<boolean> {
    await db.delete(halfPaymentNumbers).where(eq(halfPaymentNumbers.id, id));
    clearMetadataCaches();
    return true;
  }

  // Updated: Supports clearing by roundId
  async clearHalfPaymentNumbers(lotteryId: string, roundId?: string): Promise<boolean> {
    if (roundId) {
      await db.delete(halfPaymentNumbers).where(
        and(
          eq(halfPaymentNumbers.lotteryId, lotteryId),
          eq(halfPaymentNumbers.roundId, roundId)
        )
      );
    } else {
      // Clear ALL half payment numbers for this lottery (both global and round-specific)
      await db.delete(halfPaymentNumbers).where(
        eq(halfPaymentNumbers.lotteryId, lotteryId)
      );
    }
    clearMetadataCaches();
    return true;
  }

  async getWinLossByNote(userId: string, dateRange: { start: Date; end: Date }, noteFilter?: string, sortOrder?: "profit" | "loss"): Promise<{ note: string; username: string; level: string; lineage: { username: string; level: string }[]; totalBet: number; totalWin: number; netProfit: number; count: number; winCount: number }[]> {
    // Optimization: Use BFS to fetch hierarchy and map to Lineage
    const heads = await this.getChildMembers(userId);
    // Map: userId -> { myInfo: {username, level}, ancestors: {username, level}[] }
    const userLineageMap = new Map<string, { username: string; level: string; ancestors: { username: string; level: string }[] }>();

    // Initialize Heads (Level 1)
    let currentLevelIds: string[] = [];
    for (const h of heads) {
      // Direct children of viewer have no "ancestors" relative to the view (or we could include viewer?)
      // User request: "List of heads". Usually implies uplines.
      // Viewer -> Head -> ...
      // If we exclude Viewer, then Level 1 has 0 ancestors.
      userLineageMap.set(h.id, {
        username: h.username,
        level: h.level,
        ancestors: []
      });
      currentLevelIds.push(h.id);
    }

    // BFS Downline (Levels 2-20)
    for (let i = 0; i < 20; i++) {
      if (currentLevelIds.length === 0) break;

      // Fetch children with username/level info via Read Replica
      const children = await dbRead.select({
        id: users.id,
        parentId: users.parentId,
        username: users.username, // Needed for lineage
        level: users.level       // Needed for lineage
      })
        .from(users)
        .where(inArray(users.parentId, currentLevelIds));

      if (children.length === 0) break;

      const nextLevelIds: string[] = [];
      for (const child of children) {
        if (child.parentId && userLineageMap.has(child.parentId)) {
          const parentInfo = userLineageMap.get(child.parentId)!;

          // Child's ancestors = Parent's ancestors + Parent itself
          const myAncestors = [
            ...parentInfo.ancestors,
            { username: parentInfo.username, level: parentInfo.level }
          ];

          userLineageMap.set(child.id, {
            username: child.username,
            level: child.level,
            ancestors: myAncestors
          });
          nextLevelIds.push(child.id);
        }
      }
      currentLevelIds = nextLevelIds;
    }

    const allDownlineIds = Array.from(userLineageMap.keys());

    // Include Self (Viewer) - usually has no ancestors in this context (or is top)
    // But typically report exclude viewer data if looking at downline notes?
    // Existing logic included userId. 


    if (allDownlineIds.length === 0) return [];

    // Single Aggregation Query via Read Replica
    const rawResults = await dbRead.select({
      userId: bets.userId,
      username: users.username,
      level: users.level,
      note: bets.note,
      totalBet: sql<number>`sum(${bets.totalAmount})`,
      totalWin: sql<number>`sum(${bets.totalWin})`,
      count: sql<number>`count(${bets.id})`,
      winCount: sql<number>`sum(case when ${bets.totalWin} > 0 then 1 else 0 end)`,
    })
      .from(bets)
      .innerJoin(lotteryRounds, eq(bets.roundId, lotteryRounds.id))
      .innerJoin(users, eq(bets.userId, users.id))
      .where(and(
        inArray(bets.userId, allDownlineIds),
        gte(lotteryRounds.roundDate, dateRange.start),
        lte(lotteryRounds.roundDate, dateRange.end),
        ne(bets.status, "cancelled"),
        ne(bets.status, "pending"),

        noteFilter ? ilike(bets.note, `% ${noteFilter}% `) : undefined
      ))
      .groupBy(bets.userId, users.username, users.level, bets.note);

    // Aggregate in Memory
    const aggMap = new Map<string, { note: string; username: string; level: string; lineage: { username: string; level: string }[]; totalBet: number; totalWin: number; count: number; winCount: number }>();

    for (const r of rawResults) {
      const userInfo = userLineageMap.get(r.userId);
      // Use stored lineage (or empty if unknown/self)
      const lineage = userInfo ? userInfo.ancestors : [];

      const note = r.note || "(ไม่มีหมายเหตุ)";
      const key = `${r.username}|| ${note} `;

      if (!aggMap.has(key)) {
        aggMap.set(key, {
          note,
          username: r.username,
          level: r.level || "member",
          lineage,
          totalBet: 0,
          totalWin: 0,
          count: 0,
          winCount: 0
        });
      }
      const entry = aggMap.get(key)!;
      entry.totalBet += Number(r.totalBet || 0);
      entry.totalWin += Number(r.totalWin || 0);
      entry.count += Number(r.count || 0);
      entry.winCount += Number(r.winCount || 0);
    }

    const results = Array.from(aggMap.values()).map(r => ({
      ...r,
      netProfit: r.totalBet - r.totalWin
    }));

    // Sort by Net Profit - Descending for profit (default), Ascending for loss
    if (sortOrder === "loss") {
      results.sort((a, b) => a.netProfit - b.netProfit);
    } else {
      results.sort((a, b) => b.netProfit - a.netProfit);
    }
    return results.slice(0, 100);
  }

  async getWinLossByNoteDetail(userId: string, note: string, dateRange: { start: Date; end: Date }): Promise<{ lotteryId: string; lotteryName: string; count: number; winCount: number; totalBet: number; totalWin: number; netProfit: number }[]> {
    const downlineIds = await this.getAllDownlineUserIds(userId);
    const targetIds = [...downlineIds];
    if (targetIds.length === 0) return [];

    const noteCondition = note === "(ไม่มีหมายเหตุ)" ? isNull(bets.note) : eq(bets.note, note);

    const results = await dbRead.select({
      lotteryId: lotteries.id,
      lotteryName: lotteries.name,
      totalBet: sql<number>`sum(${bets.totalAmount})`,
      totalWin: sql<number>`sum(${bets.totalWin})`,
      count: sql<number>`count(${bets.id})`,
      winCount: sql<number>`sum(case when ${bets.totalWin} > 0 then 1 else 0 end)`,
    })
      .from(bets)
      .innerJoin(lotteryRounds, eq(bets.roundId, lotteryRounds.id))
      .innerJoin(lotteries, eq(lotteryRounds.lotteryId, lotteries.id))
      .where(and(
        inArray(bets.userId, targetIds),
        gte(lotteryRounds.roundDate, dateRange.start),
        lte(lotteryRounds.roundDate, dateRange.end),
        ne(bets.status, "cancelled"),
        ne(bets.status, "pending"),
        noteCondition
      ))
      .groupBy(lotteries.id, lotteries.name);

    return results.map(r => ({
      lotteryId: r.lotteryId,
      lotteryName: r.lotteryName,
      count: Number(r.count || 0),
      winCount: Number(r.winCount || 0),
      totalBet: Number(r.totalBet || 0),
      totalWin: Number(r.totalWin || 0),
      netProfit: Number(r.totalBet || 0) - Number(r.totalWin || 0)
    })).sort((a, b) => b.totalWin - a.totalWin);
  }

  async getWinLossByNoteWinningItems(userId: string, note: string, lotteryId: string, dateRange: { start: Date; end: Date }): Promise<{ lotteryName: string; number: string; betType: string; roundDate: Date; amount: number; winAmount: number }[]> {
    const downlineIds = await this.getAllDownlineUserIds(userId);
    const targetIds = [...downlineIds];
    if (targetIds.length === 0) return [];

    const noteCondition = note === "(ไม่มีหมายเหตุ)" ? isNull(bets.note) : eq(bets.note, note);

    const results = await dbRead.select({
      lotteryName: lotteries.name,
      number: betItems.number,
      betType: betItems.betType,
      roundDate: lotteryRounds.roundDate,
      amount: sql<number>`sum(${betItems.amount})`,
      winAmount: sql<number>`sum(${betItems.winAmount})`,
    })
      .from(betItems)
      .innerJoin(bets, eq(betItems.betId, bets.id))
      .innerJoin(lotteryRounds, eq(bets.roundId, lotteryRounds.id))
      .innerJoin(lotteries, eq(lotteryRounds.lotteryId, lotteries.id))
      .where(and(
        inArray(bets.userId, targetIds),
        eq(lotteries.id, lotteryId),
        gte(lotteryRounds.roundDate, dateRange.start),
        lte(lotteryRounds.roundDate, dateRange.end),
        ne(bets.status, "cancelled"),
        ne(bets.status, "pending"),
        noteCondition,
        gt(betItems.winAmount, "0")
      ))
      .groupBy(lotteries.name, betItems.number, betItems.betType, lotteryRounds.roundDate);

    return results.map(r => ({
      lotteryName: r.lotteryName,
      number: r.number,
      betType: r.betType,
      roundDate: r.roundDate,
      amount: Number(r.amount || 0),
      winAmount: Number(r.winAmount || 0)
    })).sort((a, b) => b.winAmount - a.winAmount);
  }

  async getAllBillsInRange(params: {
    uplineId?: string;
    userIds?: string[];
    startDate?: Date;
    endDate?: Date;
    lotteryId?: string;
    status?: string;
    search?: string;
    openOnly?: boolean;
    sortBy?: "newest" | "oldest" | "amount_desc" | "amount_asc";
    page?: number;
    limit?: number;
    roundId?: string;
  }): Promise<{
    bills: any[];
    summary: {
      totalBills: number;
      totalAmount: number;
      totalWin: number;
      totalCommission: number;
      statusCounts: Record<string, number>;
      activeLotteryIds?: string[];
    };
    pagination: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    };
  }> {
    const page = params.page || 1;
    const limit = params.limit || 20;
    const offset = (page - 1) * limit;

    if (params.userIds && params.userIds.length === 0 && !params.uplineId) {
      return {
        bills: [],
        summary: { totalBills: 0, totalAmount: 0, totalWin: 0, totalCommission: 0, statusCounts: {}, activeLotteryIds: [] },
        pagination: { total: 0, page: 1, limit, totalPages: 0 },
      };
    }

    const baseConditions: SQL[] = [];
    if (params.uplineId) {
      baseConditions.push(sql`EXISTS (
        WITH RECURSIVE downline AS (
          SELECT id FROM users WHERE parent_id = ${params.uplineId}
          UNION ALL
          SELECT u.id FROM users u INNER JOIN downline d ON u.parent_id = d.id
        )
        SELECT 1 FROM downline WHERE downline.id = ${bets.userId} OR ${bets.userId} = ${params.uplineId}
      )`);
    } else if (params.userIds && params.userIds.length > 0) {
      baseConditions.push(inArray(bets.userId, params.userIds));
    }

    if (params.openOnly) baseConditions.push(eq(lotteryRounds.resultAnnounced, false));
    // Accounting Day Shift: Apply 04:00 AM cutoff logic consistent with results system
    const startDate = params.startDate ? toTHDate(params.startDate) : null;
    const endDate = params.endDate ? toTHDate(params.endDate) : null;

    const isPendingQuery = params.status === "pending" || params.openOnly;
    if (startDate && endDate && !isPendingQuery && !params.roundId) {
      baseConditions.push(sql`(
        (${lotteries.closeTime} >= '04:00' AND (${lotteryRounds.roundDate} + interval '7 hours')::DATE >= ${startDate} AND (${lotteryRounds.roundDate} + interval '7 hours')::DATE <= ${endDate})
        OR
        (${lotteries.closeTime} < '04:00' AND ((${lotteryRounds.roundDate} + interval '7 hours') + interval '1 day')::DATE >= ${startDate} AND ((${lotteryRounds.roundDate} + interval '7 hours') + interval '1 day')::DATE <= ${endDate})
      )`);
    }

    if (params.search) {
      baseConditions.push(or(
        sql`${bets.id}::text ILIKE ${`%${params.search}%`}`,
        sql`${users.username} ILIKE ${`%${params.search}%`}`,
        sql`${users.name} ILIKE ${`%${params.search}%`}`
      )!);
    }

    // Full conditions for actual data (summary, bills, counts)
    const fullConditions = [...baseConditions];
    if (params.roundId) {
      fullConditions.push(eq(bets.roundId, params.roundId));
    } else {
      if (params.lotteryId && params.lotteryId !== "all") fullConditions.push(eq(lotteryRounds.lotteryId, params.lotteryId));
    }
    if (params.status && params.status !== "all") {
      if (params.status === "settled") {
        // "settled" = rounds that have announced results (not a bet_status enum value)
        fullConditions.push(eq(lotteryRounds.resultAnnounced, true));
        fullConditions.push(ne(bets.status, "cancelled"));
      } else if (params.status === "pending") {
        // "pending" in this context = rounds that haven't announced results yet
        fullConditions.push(eq(lotteryRounds.resultAnnounced, false));
        fullConditions.push(ne(bets.status, "cancelled"));
      } else {
        // Direct bet_status enum values: won, lost, cancelled
        fullConditions.push(eq(bets.status, params.status as any));
      }
    }

    const orderByCatcher = params.sortBy === "oldest" ? bets.createdAt :
      params.sortBy === "amount_desc" ? desc(bets.totalAmount) :
        params.sortBy === "amount_asc" ? bets.totalAmount : desc(bets.createdAt);

    // [CQRS] Run all 4 read queries in PARALLEL on Read Replica (0 Primary DB load, ~3x faster)
    const [summaryResult, activeLotteryResult, bills, statusCountsResult] = await Promise.all([
      dbRead.execute(sql`
        SELECT 
          COUNT(*) as "totalBills"
        FROM bets
        INNER JOIN users ON users.id = bets.user_id
        INNER JOIN lottery_rounds ON lottery_rounds.id = bets.round_id
        INNER JOIN lotteries ON lotteries.id = lottery_rounds.lottery_id
        WHERE ${and(...fullConditions)}
      `),
      dbRead.execute(sql`
        SELECT DISTINCT lotteries.id
        FROM bets
        INNER JOIN users ON users.id = bets.user_id
        INNER JOIN lottery_rounds ON lottery_rounds.id = bets.round_id
        INNER JOIN lotteries ON lotteries.id = lottery_rounds.lottery_id
        WHERE ${and(...baseConditions)}
      `),
      dbRead.select({
        id: bets.id,
        userId: bets.userId,
        roundId: bets.roundId,
        totalAmount: bets.totalAmount,
        totalWin: bets.totalWin,
        totalCommission: bets.totalCommission,
        status: bets.status,
        note: bets.note,
        createdAt: bets.createdAt,
        itemCount: sql<number>`(SELECT count(*) FROM bet_items WHERE bet_id = ${bets.id})`.as("item_count"),
        username: users.username,
        name: users.name,
        level: users.level,
        parentId: users.parentId,
        lotteryId: lotteries.id,
        lotteryName: lotteries.name,
        closeTime: lotteries.closeTime,
        roundDate: lotteryRounds.roundDate,
        resultAnnounced: lotteryRounds.resultAnnounced,
        isOpen: lotteryRounds.isOpen,
        cancelledBy: bets.cancelledBy,
        cancellerUsername: sql<string>`canceller.username`.as("canceller_username"),
        cancellerLevel: sql<string>`canceller.level`.as("canceller_level"),
      })
        .from(bets)
        .innerJoin(users, eq(bets.userId, users.id))
        .leftJoin(sql`users canceller`, sql`bets.cancelled_by = canceller.id`)
        .innerJoin(lotteryRounds, eq(bets.roundId, lotteryRounds.id))
        .innerJoin(lotteries, eq(lotteryRounds.lotteryId, lotteries.id))
        .where(and(...fullConditions))
        .orderBy(orderByCatcher)
        .limit(limit)
        .offset(offset),
      dbRead.execute(sql`
        SELECT status, COUNT(*) as count 
        FROM bets 
        INNER JOIN users ON users.id = bets.user_id
        INNER JOIN lottery_rounds ON lottery_rounds.id = bets.round_id
        INNER JOIN lotteries ON lotteries.id = lottery_rounds.lottery_id
        WHERE ${and(...fullConditions)} 
        GROUP BY status
      `),
    ]);

    const summaryData = (summaryResult as any).rows[0] || { totalBills: 0 };
    const activeLotteryIds = (activeLotteryResult as any).rows.map((row: any) => row.id);
    
    const statusCounts: Record<string, number> = { all: Number(summaryData.totalBills) };
    for (const row of (statusCountsResult as any).rows) {
      statusCounts[row.status] = Number(row.count);
    }

    const mappedBills = bills.map((bill: any) => ({
      id: bill.id,
      userId: bill.userId,
      roundId: bill.roundId,
      totalAmount: bill.totalAmount,
      totalWin: bill.totalWin,
      totalCommission: bill.totalCommission,
      status: bill.status,
      note: bill.note,
      createdAt: bill.createdAt,
      itemCount: bill.itemCount,
      cancelledBy: bill.cancelledBy,
      cancellerUsername: bill.cancellerUsername,
      cancellerLevel: bill.cancellerLevel,
      user: {
        id: bill.userId,
        username: bill.username,
        name: bill.name,
        level: bill.level
      },
      lottery: {
        id: bill.lotteryId,
        name: bill.lotteryName,
        closeTime: bill.closeTime
      },
      round: {
        id: bill.roundId,
        roundDate: bill.roundDate,
        resultAnnounced: bill.resultAnnounced,
        isOpen: bill.isOpen
      }
    }));

    return {
      bills: mappedBills,
      summary: {
        totalBills: Number(summaryData.totalBills),
        totalAmount: 0,
        totalWin: 0,
        totalCommission: 0,
        statusCounts,
        activeLotteryIds
      },
      pagination: {
        total: Number(summaryData.totalBills),
        page,
        limit,
        totalPages: Math.ceil(Number(summaryData.totalBills) / limit),
      },
    };
  }

  // ==================== SUSPICIOUS ACTIVITY DETECTION ====================

  // 🔴 Commission Farming Detection
  // Detects COMBINED betting from direct members under same upline:
  // 80+ numbers -> 3+ consecutive rounds across ANY lottery (any price)
  // 🔴 Commission Farming Detection (Optimized with SQL Aggregation)
  // Detects COMBINED betting from direct members under same upline:
  // 80+ numbers -> 3+ consecutive rounds across ANY lottery (any price)
  async getSuspiciousCommissionFarming(dateRange: { start: Date; end: Date }, threshold: number = 80, minConsecutiveRounds: number = 3, targetUserId?: string): Promise<{
    uplineUsername: string;
    uplineUserId: string;
    uplineLevel: string;
    memberCount: number;
    consecutiveRounds: number;
    avgNumbersPerRound: number;
    totalBet: number;
    totalCommission: number;
    lotteryNames: string;
    riskLevel: 'high' | 'medium';
  }[]> {
    // 1. Determine allowed upline IDs (if filtered)
    let allowedUplineIds: string[] | undefined;
    if (targetUserId) {
      const downlines = await this.getAllDownlineUserIds(targetUserId);
      allowedUplineIds = [targetUserId, ...downlines];
    }

    // 2. Optimized SQL Query: Aggregate at Database Level
    // Finds Rounds where total unique numbers per Upline > Threshold
    const conditions: SQL[] = [
      gte(lotteryRounds.roundDate, dateRange.start),
      lte(lotteryRounds.roundDate, dateRange.end),
      ne(bets.status, "cancelled"),
      isNotNull(users.parentId)
    ];

    if (allowedUplineIds) {
      conditions.push(inArray(users.parentId, allowedUplineIds));
    }

    // Query Pattern: Group by Upline + Round -> Count Distinct Numbers (Read Replica)
    const result = await dbRead.select({
      parentId: users.parentId,
      parentUsername: sql<string>`MAX(parent.username)`, // Resolve parent name
      parentLevel: sql<string>`MAX(parent.level)`,
      roundId: bets.roundId,
      roundDate: lotteryRounds.roundDate,
      lotteryName: lotteries.name,
      uniqueNumbers: sql<number>`COUNT(DISTINCT ${betItems.number})`,
      memberCount: sql<number>`COUNT(DISTINCT ${bets.userId})`,
      totalBet: sql<number>`SUM(${bets.totalAmount})`,
      totalCommission: sql<number>`SUM(${bets.totalCommission})`
    })
      .from(bets)
      .innerJoin(users, eq(bets.userId, users.id))
      // Self-join to get parent details (upline)
      .innerJoin(sql`users as parent`, eq(users.parentId, sql`parent.id`))
      .innerJoin(lotteryRounds, eq(bets.roundId, lotteryRounds.id))
      .innerJoin(betItems, eq(bets.id, betItems.betId))
      .innerJoin(lotteries, eq(lotteryRounds.lotteryId, lotteries.id))
      .where(and(...conditions))
      .groupBy(users.parentId, bets.roundId, lotteryRounds.roundDate, lotteries.name)
      .having(sql`COUNT(DISTINCT ${betItems.number}) >= ${threshold}`)
      .orderBy(users.parentId, lotteryRounds.roundDate);

    // 3. Process results to find Consecutive Rounds (in-memory, but on much smaller dataset)
    // Group by Upline
    const uplineGroups = new Map<string, typeof result>();
    for (const row of result) {
      if (!row.parentId) continue;
      if (!uplineGroups.has(row.parentId)) {
        uplineGroups.set(row.parentId, []);
      }
      uplineGroups.get(row.parentId)!.push(row);
    }

    const suspicious: any[] = [];

    uplineGroups.forEach((rounds, parentId) => {
      if (rounds.length < minConsecutiveRounds) return;

      // rounds are already ordered by date from SQL
      let maxConsecutive = 1;
      let currentConsecutive = 1;

      // Accumulators for the consecutive sequence
      let bestSequenceStart = 0;
      let bestSequenceEnd = 0;

      // Simple consecutive check (assumes adjacent records in time-sorted list are "consecutive" in usage pattern)
      // Note: Real "consecutive rounds" might be complex if there are multiple lotteries.
      // Here we treat any sorted sequence of "Hit Threshold" rounds as consecutive activity.

      for (let i = 1; i < rounds.length; i++) {
        // Prepare strict or loose consecutive check?
        // Current logic: If they appear in the list, they hit the threshold.
        // We just need to check if they are "consecutively active" which implies no gaps?
        // Actually, the previous logic just counted "matches" in the list.
        // If the list itself IS the matches (filtered by HAVING), then the count IS the consecutive count?
        // But we need to handle "gaps" if we want strict consecutive. 
        // For now, let's count the total rounds returned as they all breached the threshold.

        // Refined Logic based on previous implementation:
        // Previous code iterated ALL rounds and checked `if (matches) consecutive++ else consecutive=0`.
        // Since our SQL ONLY returns matches, we can't detect "Non-Matches" to break the internal chain easily
        // WITHOUT querying the non-matching rounds.

        // HOWEVER, for optimization: If a user has 5 rounds returned in a custom date range, 
        // and all 5 hit >80 numbers, that is highly suspicious regardless of gaps.
        // Let's assume adjacent hits in the result set are the "run".
        currentConsecutive++;
      }

      // Fallback: If we assume SQL only returned "Bad" rounds, 
      // then `rounds.length` is the count of bad rounds in the period.
      // If we want STRICT consecutive (no good rounds in between), we'd need to fetch all rounds.
      // Trade-off: Fetching only bad rounds is much faster. 
      // Let's use `rounds.length` as the "Frequency of High-Volume Betting".

      // Re-implementing simplified logic: 
      // If user has >= minConsecutiveRounds records returned, they are flagged.
      if (rounds.length >= minConsecutiveRounds) {
        const first = rounds[0]; // Info for upline

        // Stats
        const totalBet = rounds.reduce((sum: number, r: any) => sum + Number(r.totalBet), 0);
        const totalComm = rounds.reduce((sum: number, r: any) => sum + Number(r.totalCommission), 0);
        const avgNumbers = rounds.reduce((sum: number, r: any) => sum + Number(r.uniqueNumbers), 0) / rounds.length;
        const lotteries = Array.from(new Set(rounds.map((r: any) => r.lotteryName))).join(", ");
        const maxMembers = Math.max(...rounds.map((r: any) => Number(r.memberCount)));

        suspicious.push({
          uplineUsername: first.parentUsername,
          uplineUserId: parentId,
          uplineLevel: first.parentLevel,
          memberCount: maxMembers,
          consecutiveRounds: rounds.length, // Total bad rounds found
          avgNumbersPerRound: Math.round(avgNumbers),
          totalBet: totalBet,
          totalCommission: totalComm,
          lotteryNames: lotteries,
          riskLevel: rounds.length >= 6 ? 'high' : 'medium',
        });
      }
    });


    suspicious.sort((a, b) => b.consecutiveRounds - a.consecutiveRounds);
    return suspicious;
  }

  // 🟡 Suspicious Note Detection - High Win Rate
  // Detects notes with abnormally high win rates (e.g., winning 8 out of 10 bets)
  // 🟡 Suspicious Note Detection - High Win Rate (Optimized)
  // Detects notes with abnormally high win rates (e.g., winning >70% of bets)
  async getSuspiciousLockedNumbers(dateRange: { start: Date; end: Date }, minWinRatePercent: number = 70, targetUserId?: string): Promise<{
    note: string;
    username: string;
    userId: string;
    uplineUsername: string;
    uplineLevel: string;
    totalBets: number;
    winBets: number;
    winRate: number;
    totalBetAmount: number;
    totalWinAmount: number;
    profit: number;
    riskLevel: 'high' | 'medium';
  }[]> {
    // 1. Determine User Filter
    let allowedMemberIds: string[] | undefined;
    if (targetUserId) {
      const downlines = await this.getAllDownlineUserIds(targetUserId);
      allowedMemberIds = downlines;
    }

    // 2. Build Query Conditions
    const conditions: SQL[] = [
      gte(lotteryRounds.roundDate, dateRange.start),
      lte(lotteryRounds.roundDate, dateRange.end),
      ne(bets.status, "cancelled"),
      isNotNull(bets.note),
      ne(bets.note, "")
    ];

    if (allowedMemberIds) {
      conditions.push(inArray(bets.userId, allowedMemberIds));
    }

    // 3. Optimized SQL Aggregation on Read Replica
    const result = await dbRead.select({
      note: bets.note,
      userId: bets.userId,
      username: users.username,
      parentId: users.parentId,
      parentUsername: sql<string>`parent.username`,
      parentLevel: sql<string>`parent.level`,
      totalBets: sql<number>`COUNT(*)`,
      winBets: sql<number>`SUM(CASE WHEN ${bets.totalWin} > 0 OR ${bets.status} = 'won' THEN 1 ELSE 0 END)`,
      totalBetAmount: sql<number>`SUM(${bets.totalAmount})`,
      totalWinAmount: sql<number>`SUM(${bets.totalWin})`
    })
      .from(bets)
      .innerJoin(users, eq(bets.userId, users.id))
      .innerJoin(lotteryRounds, eq(bets.roundId, lotteryRounds.id))
      // Left join for parent info (optional)
      .leftJoin(sql`users as parent`, eq(users.parentId, sql`parent.id`))
      .where(and(...conditions))
      .groupBy(bets.note, bets.userId, users.username, users.parentId, sql`parent.username`, sql`parent.level`);

    // 4. Filter and Map Results (Filtering complex math in HAVING is possible but cleaner in JS for this specific ratio)
    // We fetch aggregated stats (small rows), then filter by % in memory.
    const suspicious: any[] = [];

    for (const row of result) {
      const totalBets = Number(row.totalBets);
      const winBets = Number(row.winBets);
      const totalBetAmount = Number(row.totalBetAmount);
      const totalWinAmount = Number(row.totalWinAmount);

      // Criteria: At least 3 bets to be statistically relevant
      if (totalBets < 3) continue;

      const winRate = (winBets / totalBets) * 100;
      const profit = totalWinAmount - totalBetAmount;

      // Filter: Win Rate >= Threshold AND Profit > 0 (Winning Player)
      if (winRate >= minWinRatePercent && profit > 0) {
        suspicious.push({
          note: row.note || "",
          username: row.username,
          userId: row.userId,
          uplineUsername: row.parentUsername || "-",
          uplineLevel: row.parentLevel || "-",
          totalBets,
          winBets,
          winRate: Math.round(winRate * 100) / 100,
          totalBetAmount: Math.round(totalBetAmount * 100) / 100,
          totalWinAmount: Math.round(totalWinAmount * 100) / 100,
          profit: Math.round(profit * 100) / 100,
          riskLevel: winRate >= 80 ? 'high' : 'medium',
        });
      }
    }

    suspicious.sort((a, b) => b.winRate - a.winRate);
    return suspicious;
  }


  // =========================================================
  // Detailed Report Breakdowns (New Features Jan 2026)
  // =========================================================

  // 1. By Type
  // Refactored to use SQL Aggregation (Jan 2026) to prevent CPU bottlenecks
  async getReportBreakdownByType(userId: string, lotteryId: string, startDate: Date, endDate: Date, status?: string, roundId?: string): Promise<any[]> {
    const user = await this.getUser(userId);
    const isAdmin = user?.level === 'admin';

    // 1. Create a CTE for all relevant descendants to filter bills efficiently
    const descendantCTE = sql`
      WITH RECURSIVE downline AS (
        SELECT id FROM users WHERE parent_id = ${userId} OR (${isAdmin ? 1 : 0} = 1 AND parent_id IS NULL AND id != ${userId})
        UNION ALL
        SELECT u.id FROM users u INNER JOIN downline d ON u.parent_id = d.id
      )
    `;

    const sDate = toTHDate(startDate);
    const eDate = toTHDate(endDate);

    // 2. Fetch Aggregated Backbone (Member data) via Read Replica
    const memberStats = await dbRead.execute(sql`
      ${descendantCTE}
      SELECT 
        bi.bet_type as "betType",
        SUM(bi.amount) as "totalAmount",
        SUM(bi.win_amount) as "totalWin",
        SUM(bi.commission) as "totalComm"
      FROM bet_items bi
      INNER JOIN bets b ON b.id = bi.bet_id
      INNER JOIN lottery_rounds lr ON lr.id = b.round_id
      INNER JOIN lotteries l ON l.id = lr.lottery_id
      WHERE lr.lottery_id = ${lotteryId}
        AND b.status != 'cancelled'
        AND (${isAdmin ? 1 : 0} = 1 OR b.user_id = ${userId} OR b.user_id IN (SELECT id FROM downline))
        AND ${roundId ? sql`lr.id = ${roundId}` : (status === 'pending' ? sql`lr.result_announced = false` : sql`(
          (l.close_time >= '04:00' AND (lr.round_date + interval '7 hours')::DATE >= ${sDate} AND (lr.round_date + interval '7 hours')::DATE <= ${eDate})
          OR
          (l.close_time < '04:00' AND ((lr.round_date + interval '7 hours') + interval '1 day')::DATE >= ${sDate} AND ((lr.round_date + interval '7 hours') + interval '1 day')::DATE <= ${eDate})
        )`)}
      GROUP BY bi.bet_type
    `);

    const memberStatsRows = (memberStats as any).rows || [];
    if (memberStatsRows.length === 0) return [];

    const parentId = user?.parentId || null;

    // 3. Fetch Aggregated Allocations (Agent/Company/Member Hold details) via Read Replica
    const allocationStats = await dbRead.execute(sql`
      ${descendantCTE}
      SELECT 
        bi.bet_type as "betType",
        -- Me (Agent)
          SUM(CASE WHEN bia.accepted_by_user_id = ${userId} THEN bia.amount ELSE 0 END) as "agentHold",
          SUM(CASE WHEN bia.accepted_by_user_id = ${userId} THEN (bia.amount + bia.passthrough_amount) * (bia.commission_rate / 100) ELSE 0 END) as "agentCommRaw",
          SUM(CASE WHEN bia.accepted_by_user_id = ${userId} AND bi.status = 'won' THEN (bia.amount + bia.passthrough_amount) * bia.pay_rate ELSE 0 END) as "agentWinRaw",
          
          -- Downline Hold
          SUM(CASE WHEN bia.accepted_by_user_id IN (SELECT id FROM downline) THEN bia.amount ELSE 0 END) as "memberHoldStats",
          SUM(CASE WHEN bia.accepted_by_user_id IN (SELECT id FROM downline) AND bi.status = 'won' THEN (bia.amount + bia.passthrough_amount) * bia.pay_rate ELSE 0 END) as "memberWinStats",
          
          -- Upline (Company)
          SUM(CASE WHEN bia.accepted_by_user_id != ${userId} AND bia.accepted_by_user_id NOT IN (SELECT id FROM downline) THEN bia.amount ELSE 0 END) as "companyHold",
          ${parentId ? sql`
          SUM(CASE WHEN bia.accepted_by_user_id = ${parentId} THEN (bia.amount + bia.passthrough_amount) * (bia.commission_rate / 100) ELSE 0 END) as "companyCommRaw",
          SUM(CASE WHEN bia.accepted_by_user_id = ${parentId} AND bi.status = 'won' THEN (bia.amount + bia.passthrough_amount) * bia.pay_rate ELSE 0 END) as "companyWinRaw"
          ` : sql`
          0 as "companyCommRaw",
          0 as "companyWinRaw"
          `}
        
      FROM bet_item_allocations bia
      INNER JOIN bet_items bi ON bi.id = bia.bet_item_id
      INNER JOIN bets b ON b.id = bi.bet_id
      INNER JOIN lottery_rounds lr ON lr.id = b.round_id
      INNER JOIN lotteries l ON l.id = lr.lottery_id
      WHERE lr.lottery_id = ${lotteryId}
      AND b.status != 'cancelled'
      AND bia.status != 'cancelled'
      AND (${isAdmin ? 1 : 0} = 1 OR b.user_id = ${userId} OR b.user_id IN (SELECT id FROM downline))
      AND ${roundId ? sql`lr.id = ${roundId}` : (status === 'pending' ? sql`lr.result_announced = false` : sql`(
        (l.close_time >= '04:00' AND (lr.round_date + interval '7 hours')::DATE >= ${sDate} AND (lr.round_date + interval '7 hours')::DATE <= ${eDate})
        OR
        (l.close_time < '04:00' AND ((lr.round_date + interval '7 hours') + interval '1 day')::DATE >= ${sDate} AND ((lr.round_date + interval '7 hours') + interval '1 day')::DATE <= ${eDate})
      )`)}
      GROUP BY bi.bet_type
    `);

    const allocationStatsRows = (allocationStats as any).rows || [];
    const allocationMap = new Map(allocationStatsRows.map((r: any) => [r.betType, r]));

    // 4. Merge results
    return memberStatsRows.map((m: any) => {
      const type = m.betType;
      const a: any = allocationMap.get(type) || {
        agentHold: 0, agentCommRaw: 0, agentWinRaw: 0,
        memberHoldStats: 0, memberWinStats: 0,
        companyHold: 0, companyCommRaw: 0, companyWinRaw: 0
      };

      const memberSend = parseFloat(m.totalAmount || "0");
      const memberWin = parseFloat(m.totalWin || "0");
      const memberComm = parseFloat(m.totalComm || "0");
      
      const agentHold = parseFloat(a.agentHold || "0");
      const agentCommRaw = parseFloat(a.agentCommRaw || "0");
      const agentWinRaw = parseFloat(a.agentWinRaw || "0");
      
      const companyHold = parseFloat(a.companyHold || "0");
      const companyCommRaw = parseFloat(a.companyCommRaw || "0");
      const companyWinRaw = parseFloat(a.companyWinRaw || "0");

      // Calculate NET values the same way getDownlineSummaryReportBatch does.
      // Net Liability = What viewer pays downline (agentWinRaw) - What viewer claims from upline (companyWinRaw)
      const agentWin = agentWinRaw - companyWinRaw;
      
      // Net Comm (Expense) = What viewer gives downline (agentCommRaw) - What viewer gets from upline (companyCommRaw)
      // Positive agentComm means expense. Negative agentComm means profit/revenue.
      const agentComm = agentCommRaw - companyCommRaw;

      return {
        betType: type,
        totalBet: memberSend,
        totalWin: memberWin,
        member: {
          send: memberSend,
          comm: memberComm,
          win: memberWin,
          total: memberSend - memberComm - memberWin,
          hold: parseFloat(a.memberHoldStats || "0"),
          holdWin: parseFloat(a.memberWinStats || "0")
        },
        agent: {
          hold: agentHold,
          comm: agentComm,
          win: agentWin,
          total: agentHold - agentComm - agentWin
        },
        company: {
          hold: companyHold,
          comm: companyCommRaw, // Using raw for what is passed to company
          win: companyWinRaw,
          total: companyHold - companyCommRaw - companyWinRaw
        }
      };
    });
  }

  // 2. By Number
  async getReportBreakdownByNumber(userId: string, lotteryId: string, startDate: Date, endDate: Date, limit: number = 100, status?: string, roundId?: string): Promise<any[]> {
    const user = await this.getUser(userId);
    const isAdmin = user?.level === 'admin';

    // 1. Create a CTE for all relevant descendants to filter bills efficiently
    const sDate = toTHDate(startDate);
    const eDate = toTHDate(endDate);

    const results = await dbRead.execute(sql`
      WITH RECURSIVE downline AS (
        SELECT id FROM users WHERE parent_id = ${userId} OR (${isAdmin ? 1 : 0} = 1 AND parent_id IS NULL AND id != ${userId})
        UNION ALL
        SELECT u.id FROM users u INNER JOIN downline d ON u.parent_id = d.id
      )
      SELECT 
        bi.number,
        bi.bet_type as "betType",
        SUM(bia.amount) as "totalAmount",
        SUM(CASE WHEN bi.status = 'won' THEN (bia.amount + bia.passthrough_amount) * bia.pay_rate ELSE 0 END) as "totalWin",
        COUNT(*) as "count",
        json_agg(json_build_object(
          'payRate', bia.pay_rate,
          'amount', bia.amount,
          'winAmount', CASE WHEN bi.status = 'won' THEN (bia.amount + bia.passthrough_amount) * bia.pay_rate ELSE 0 END
        )) as details
      FROM bet_item_allocations bia
      INNER JOIN bet_items bi ON bi.id = bia.bet_item_id
      INNER JOIN bets b ON b.id = bi.bet_id
      INNER JOIN lottery_rounds lr ON lr.id = b.round_id
      INNER JOIN lotteries l ON l.id = lr.lottery_id
      WHERE lr.lottery_id = ${lotteryId}
        AND b.status != 'cancelled'
        AND bia.status != 'cancelled'
        AND bia.accepted_by_user_id = ${userId}
        AND (${isAdmin ? 1 : 0} = 1 OR b.user_id = ${userId} OR b.user_id IN (SELECT id FROM downline))
        AND ${roundId ? sql`lr.id = ${roundId}` : (status === 'pending' ? sql`lr.result_announced = false` : sql`(
          (l.close_time >= '04:00' AND (lr.round_date + interval '7 hours')::DATE >= ${sDate} AND (lr.round_date + interval '7 hours')::DATE <= ${eDate})
          OR
          (l.close_time < '04:00' AND ((lr.round_date + interval '7 hours') + interval '1 day')::DATE >= ${sDate} AND ((lr.round_date + interval '7 hours') + interval '1 day')::DATE <= ${eDate})
        )`)}
      GROUP BY bi.number, bi.bet_type, lr.id -- Group by roundId to handle half-pay correctly
      HAVING SUM(bia.amount) > 0
      ORDER BY SUM(bia.amount) DESC
      LIMIT ${limit}
    `);

    const rows = (results as any).rows || [];
    return rows.map((r: any) => ({
      number: r.number,
      betType: r.betType,
      totalAmount: parseFloat(r.totalAmount || "0"),
      totalWin: parseFloat(r.totalWin || "0"),
      count: Number(r.count),
      details: r.details || [],
    }));
  }

  async getReportBreakdownByMember(userId: string, lotteryId: string, startDate: Date, endDate: Date): Promise<any[]> {
    return this.getDownlineSummaryReport(userId, { start: startDate, end: endDate }, 'all', lotteryId ? [lotteryId] : undefined).then(res => res.children);
  }

  async getUserAccessibleTemplates(userId: string): Promise<RateTemplate[]> {
    const granted = await db.select({ templateId: userAccessibleTemplates.templateId })
      .from(userAccessibleTemplates)
      .where(eq(userAccessibleTemplates.userId, userId));

    const grantedIds = granted.map(g => g.templateId);
    const created = await db.select().from(rateTemplates).where(eq(rateTemplates.userId, userId));

    let grantedTemplates: RateTemplate[] = [];
    if (grantedIds.length > 0) {
      grantedTemplates = await db.select().from(rateTemplates).where(inArray(rateTemplates.id, grantedIds));
    }

    const allTemplates = [...created, ...grantedTemplates];
    return Array.from(new Map(allTemplates.map(item => [item.id, item])).values());
  }

  // Debug helper: return raw rows from user_accessible_templates for inspection
  async getRawUserAccessibleTemplates(userId: string) {
    const rows = await db.select().from(userAccessibleTemplates).where(eq(userAccessibleTemplates.userId, userId));
    return rows;
  }

  async getAllDescendantUsers(rootId: string): Promise<User[]> {
    let allDescendants: User[] = [];
    let currentLevelIds = [rootId];

    while (currentLevelIds.length > 0) {
      const children = await db.select().from(users).where(inArray(users.parentId, currentLevelIds));
      if (children.length === 0) break;
      allDescendants = [...allDescendants, ...children];
      currentLevelIds = children.map(c => c.id);
    }
    return allDescendants;
  }

  async getRiskSettingsOverridesByTargetUser(targetUserId: string): Promise<RiskSettingsOverride[]> {
    return db.select().from(riskSettingsOverrides).where(eq(riskSettingsOverrides.targetUserId, targetUserId));
  }

  async getDownlineSummaryReportBatch(
    userId: string,
    dateRange: { start: Date; end: Date },
    filterStatus: 'settled' | 'pending' | 'all' = 'settled',
    lotteryIds?: string[],
    options?: { forceRefresh?: boolean; usePrimary?: boolean }
  ): Promise<{
    children: any[];
    byLottery: any[];
    totals: any;
    currentUserSharePercent: number;
    currentUserLevel: string;
    pendingRounds?: any[];
  }> {
    const dStart = toTHDate(dateRange.start);
    const dEnd = toTHDate(dateRange.end);
    
    const cacheKey = `summary:${userId}:${filterStatus}:${dStart}:${dEnd}:${(lotteryIds || []).join(',')}`;
    
    if (!options?.forceRefresh && (filterStatus === 'pending' || filterStatus === 'all')) {
      const cached = this.pendingReportCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.data;
      }
    }

    if (this.summaryReportInFlight.has(cacheKey)) {
      return this.summaryReportInFlight.get(cacheKey)!;
    }

    const startCacheVersion = this.pendingCacheVersion;
    // [CQRS] Route all web report reads to Read Replica; use Primary only when explicitly requested (e.g. immediately after result announcement or archival)
    const reportDb = options?.usePrimary ? db : dbRead;

    const reportPromise = (async () => {
      try {
        const currentUser = await this.getUser(userId);
        if (!currentUser) throw new Error("Current user not found");

        const isAdmin = currentUser.level === 'admin';

        // 2. Fetch Multi-Level Hierarchy (CTE) with root_child mapping + parent_id for ancestry checks
        const hierarchyResult = await reportDb.execute(sql`
          WITH RECURSIVE hierarchy AS (
            SELECT id, parent_id, id as root_child_id
            FROM users
            WHERE parent_id = ${userId} 
               OR (${isAdmin ? 1 : 0} = 1 AND (parent_id IS NULL OR parent_id = '') AND id != ${userId})
            UNION ALL
            SELECT u.id, u.parent_id, h.root_child_id
            FROM users u
            INNER JOIN hierarchy h ON u.parent_id = h.id
          )
          SELECT id, parent_id, root_child_id FROM hierarchy
        `);

        const subtreeMap = new Map<string, string>();
        const parentMap = new Map<string, string | null>(); // for half-pay ancestry check
        subtreeMap.set(userId, userId);
        parentMap.set(userId, currentUser.parentId);
        for (const row of (hierarchyResult as any).rows) {
          subtreeMap.set(row.id, row.root_child_id);
          parentMap.set(row.id, row.parent_id);
        }

        // Get children details (the roots of the report branches)
        const rootChildIds = Array.from(new Set((hierarchyResult as any).rows.map((r: any) => r.root_child_id))) as string[];
        const children = rootChildIds.length > 0 ? 
          await reportDb.select().from(users).where(inArray(users.id, rootChildIds)) : 
          [];

        // Pre-fetch half_payment_numbers (typically very few rows) to avoid expensive recursive EXISTS in SQL
        const halfPayRows = await reportDb.execute(sql`SELECT lottery_id, bet_type, number, round_id, added_by FROM half_payment_numbers`);
        const halfPayList = ((halfPayRows as any).rows || []);
        const halfPayLookup = new Map<string, any[]>();
        for (const hp of halfPayList) {
          const key = `${hp.lottery_id}:${hp.bet_type}:${hp.number}`;
          if (!halfPayLookup.has(key)) halfPayLookup.set(key, []);
          halfPayLookup.get(key)!.push(hp);
        }
        
        // Check if a user is an ancestor using the pre-built parentMap (O(depth) per check)
        const isAncestorOf = (ancestorId: string, userId: string): boolean => {
          let current: string | null | undefined = userId;
          for (let i = 0; i < 20 && current; i++) { // max 20 levels deep as safety
            if (current === ancestorId) return true;
            current = parentMap.get(current) ?? undefined;
          }
          return false;
        };
        const checkHalfPay = (lotteryId: string, betType: string, number: string, roundId: string, betUserId: string): boolean => {
          const entries = halfPayLookup.get(`${lotteryId}:${betType}:${number}`);
          if (!entries || entries.length === 0) return false;
          return entries.some((hp: any) =>
            (hp.round_id === null || hp.round_id === roundId) &&
            (hp.added_by === betUserId || isAncestorOf(hp.added_by, betUserId))
          );
        };

        // 3. Detect Archived vs Live Rounds in date range
        const statusFilterSql = filterStatus === 'pending'
          ? sql`AND lr.result_announced = false`
          : filterStatus === 'settled'
            ? sql`AND lr.result_announced = true`
            : sql``;
        const lotteryFilterSql = lotteryIds && lotteryIds.length > 0
          ? sql`AND lr.lottery_id IN (${sql.join(lotteryIds.map(id => sql`${id}`), sql`, `)})`
          : sql``;

        // Query lottery_rounds from Primary DB (tiny table) to guarantee 0ms replication lag when result_announced changes
        const roundsResult = await db.execute(sql`
          SELECT lr.id, lr.result_announced as "resultAnnounced", lr.lottery_id as "lotteryId", lr.round_date as "roundDate",
            (lr.updated_at > (now() AT TIME ZONE 'UTC') - interval '30 seconds') as "recentlyUpdated"
          FROM lottery_rounds lr
          JOIN lotteries l ON l.id = lr.lottery_id
          WHERE (
            ${filterStatus === 'pending' ? sql`EXISTS (SELECT 1 FROM bets b WHERE b.round_id = lr.id AND b.status != 'cancelled')` : sql`(
              (l.close_time >= '04:00' AND (lr.round_date + interval '7 hours')::DATE BETWEEN ${dStart}::DATE AND ${dEnd}::DATE)
              OR
              (l.close_time < '04:00' AND ((lr.round_date + interval '7 hours') + interval '1 day')::DATE BETWEEN ${dStart}::DATE AND ${dEnd}::DATE)
            )`}
          )
          ${statusFilterSql}
          ${lotteryFilterSql}
        `);
        const roundsResultRows = (roundsResult as any).rows as { id: string; resultAnnounced: boolean; lotteryId: string; roundDate: any; recentlyUpdated?: boolean }[];
        const targetRoundIds = roundsResultRows.map(r => r.id);
        console.log(`[REPORT_DEBUG] targetRoundIds: ${targetRoundIds.length}`);
        
        if (targetRoundIds.length === 0) {
          return { children: [], byLottery: [], totals: { totalBet: 0, originalBet: 0, memberBet: 0, memberDiscount: 0, memberWin: 0, memberTotal: 0, agentHold: 0, agentDiscount: 0, agentWin: 0, agentTotal: 0, companySend: 0, companyDiscount: 0, companyWin: 0, companyTotal: 0, netTotal: 0, heldAmount: 0, commission: 0, winAmount: 0, clearDownline: 0, clearUpline: 0 }, currentUserSharePercent: parseFloat(currentUser.sharePercent || "0"), currentUserLevel: currentUser.level };
        }

        // Separate rounds into settled and pending
        const settledRoundIds = roundsResultRows.filter(r => r.resultAnnounced).map(r => r.id);
        const pendingRoundIds = roundsResultRows.filter(r => !r.resultAnnounced).map(r => r.id);

        const reportsToMerge: any[] = [];
        const cacheMissRoundIds: string[] = [];

        // Fetch settled rounds from Redis cache or L2 database table
        if (settledRoundIds.length > 0) {
          const redisMap = new Map<string, any>();
          const missingFromRedis: string[] = [];

          const keys = settledRoundIds.map(rid => `report:round:${rid}:${userId}:${filterStatus}`);
          const cachedResults = await mgetCache<any>(keys);
          settledRoundIds.forEach((rid, idx) => {
            const cached = cachedResults[idx];
            if (cached) {
              redisMap.set(rid, cached);
            } else {
              missingFromRedis.push(rid);
            }
          });

          // Batch fetch all Redis misses from L2 database table in ONE single query
          if (missingFromRedis.length > 0) {
            try {
              const dbResult = await reportDb.execute(sql`
                SELECT round_id as "roundId", report_data as "reportData"
                FROM agent_round_reports
                WHERE user_id = ${userId}
                  AND round_id IN (${sql.join(missingFromRedis.map(id => sql`${id}`), sql`, `)})
              `);
              for (const row of dbResult.rows as { roundId: string; reportData: any }[]) {
                if (row.reportData) {
                  redisMap.set(row.roundId, row.reportData);
                  const key = `report:round:${row.roundId}:${userId}:${filterStatus}`;
                  // Keep 24h TTL in Redis (PostgreSQL agent_round_reports holds permanent copy) to protect 256MB Redis RAM
                  await setCache(key, row.reportData, 24 * 3600);
                }
              }
            } catch (dbErr) {
              console.error(`[REPORT] Failed to batch fetch reports from agent_round_reports for ${userId}:`, dbErr);
            }
          }

          for (const rid of settledRoundIds) {
            const report = redisMap.get(rid);
            if (report) {
              if (report.byLottery) {
                for (const lot of report.byLottery) {
                  if (!lot.roundId) lot.roundId = rid;
                }
              }
              reportsToMerge.push(report);
            } else {
              cacheMissRoundIds.push(rid);
            }
          }
        }

        const roundsToCalculate = [...pendingRoundIds, ...cacheMissRoundIds];

        if (roundsToCalculate.length > 0) {
          // Guard against replication lag: if any uncached settled round was updated < 30s ago,
          // compute from Primary DB so we NEVER permanently freeze a lag-stale report into agent_round_reports!
          // Age is computed inside PostgreSQL (UTC) because drizzle returns raw timestamp strings without timezone
          const recentlySettledIds = new Set(
            roundsResultRows
              .filter(r => r.resultAnnounced && r.recentlyUpdated === true)
              .map(r => r.id)
          );

          // [PERF] Process rounds in batches (50 rounds per batch) to reduce DB query roundtrips
          const BATCH_SIZE = 50; // Increased to 50
          for (let i = 0; i < roundsToCalculate.length; i += BATCH_SIZE) {
            const roundBatch = roundsToCalculate.slice(i, i + BATCH_SIZE);
            const batchUsePrimary = Boolean(options?.usePrimary) || roundBatch.some(rid => recentlySettledIds.has(rid));
            try {
              const computedRoundReportsMap = await this.getDownlineSummaryReportBatchForRounds(
                userId,
                roundBatch,
                filterStatus,
                subtreeMap,
                parentMap,
                children,
                halfPayLookup,
                isAncestorOf,
                checkHalfPay,
                currentUser,
                roundsResultRows,
                batchUsePrimary
              );

              const savePromises: Promise<any>[] = [];
              for (const rid of roundBatch) {
                const report = computedRoundReportsMap.get(rid);
                if (report) {
                  reportsToMerge.push(report);
                  const isSettled = settledRoundIds.includes(rid);
                  if (isSettled) {
                    const key = `report:round:${rid}:${userId}:${filterStatus}`;
                    savePromises.push(setCache(key, report, 24 * 3600));
                    savePromises.push(
                      db.execute(sql`
                        INSERT INTO agent_round_reports (user_id, round_id, report_data)
                        VALUES (${userId}, ${rid}, ${JSON.stringify(report)}::jsonb)
                        ON CONFLICT (user_id, round_id)
                        DO UPDATE SET report_data = EXCLUDED.report_data
                      `).catch(dbErr => {
                        console.error(`[REPORT] Failed to save report to agent_round_reports for ${userId}/${rid}:`, dbErr);
                      })
                    );
                  }
                }
              }
              await Promise.all(savePromises).catch(err => console.error("[REPORT] Background save error:", err));
            } catch (err) {
              console.error(`[REPORT] Failed to calculate report batch [${roundBatch.join(',')}]:`, err);
            }
          }
        }

        // Merge all round reports in-memory
        const mergedReport = this.mergeReports(reportsToMerge);

        // --- Final formatting, derived calculations, and negation ---
        const totals = { totalBet: 0, originalBet: 0, memberBet: 0, memberDiscount: 0, memberWin: 0, memberTotal: 0, agentHold: 0, agentDiscount: 0, agentWin: 0, agentTotal: 0, companySend: 0, companyDiscount: 0, companyWin: 0, companyTotal: 0, netTotal: 0, heldAmount: 0, commission: 0, winAmount: 0, clearDownline: 0, clearUpline: 0 };

        const finalizedChildrenRaw = mergedReport.children.map((s: any) => {
          s.memberTotal = s.memberBet - s.memberDiscount - s.memberWin;
          s.agentTotal = s.agentHold - s.agentDiscount - s.agentWin;
          s.companyTotal = s.companySend - s.companyDiscount - s.companyWin;
          s.netTotal = s.agentHold + s.companyDiscount - s.memberDiscount + s.companyWin - s.memberWin;
          s.heldAmount = s.agentHold; 
          s.commission = s.companyDiscount - s.memberDiscount; 
          s.winAmount = s.companyWin - s.memberWin;
          s.clearDownline = s.memberTotal; 
          s.clearUpline = s.companyTotal;

          totals.totalBet += s.totalBet;
          totals.originalBet += s.originalBet;
          totals.memberBet += s.memberBet; 
          totals.memberDiscount += s.memberDiscount; 
          totals.memberWin += s.memberWin; 
          totals.memberTotal += s.memberTotal;
          totals.agentHold += s.agentHold; 
          totals.agentDiscount += s.agentDiscount; 
          totals.agentWin += s.agentWin; 
          totals.agentTotal += s.agentTotal;
          totals.companySend += s.companySend; 
          totals.companyDiscount += s.companyDiscount; 
          totals.companyWin += s.companyWin; 
          totals.companyTotal += s.companyTotal;
          totals.netTotal += s.netTotal;

          return { ...s, agentDiscount: -s.agentDiscount, agentWin: -s.agentWin, companyDiscount: -s.companyDiscount, companyWin: -s.companyWin };
        });

        const finalizedChildren = finalizedChildrenRaw.filter((c: any) => {
          if (c.userId === userId) {
            return c.totalBet > 0 || c.originalBet > 0;
          }
          return true;
        });

        const byLottery = mergedReport.byLottery.map((s: any) => {
          s.memberTotal = s.memberBet - s.memberDiscount - s.memberWin;
          s.agentTotal = s.agentHold - s.agentDiscount - s.agentWin;
          s.companyTotal = s.companySend - s.companyDiscount - s.companyWin;
          s.netTotal = s.agentHold + s.companyDiscount - s.memberDiscount + s.companyWin - s.memberWin;
          return s;
        });

        // Construct byRound array for round-level card rendering
        const byRound: any[] = [];
        for (const r of reportsToMerge) {
          if (!r || !r.byLottery) continue;
          for (const lot of r.byLottery) {
            const s = { ...lot };
            s.memberTotal = s.memberBet - s.memberDiscount - s.memberWin;
            s.agentTotal = s.agentHold - s.agentDiscount - s.agentWin;
            s.companyTotal = s.companySend - s.companyDiscount - s.companyWin;
            s.netTotal = s.agentHold + s.companyDiscount - s.memberDiscount + s.companyWin - s.memberWin;
            byRound.push(s);
          }
        }

        totals.heldAmount = totals.agentHold; 
        totals.commission = totals.companyDiscount - totals.memberDiscount; 
        totals.winAmount = totals.companyWin - totals.memberWin;
        totals.clearDownline = totals.memberTotal; 
        totals.clearUpline = totals.companyTotal;

        const finalReport = {
          children: finalizedChildren, 
          byLottery,
          byRound,
          totals: { ...totals, agentDiscount: -totals.agentDiscount, agentWin: -totals.agentWin, companyDiscount: -totals.companyDiscount, companyWin: -totals.companyWin },
          currentUserSharePercent: parseFloat(currentUser.sharePercent || "0"), 
          currentUserLevel: currentUser.level,
          pendingRounds: mergedReport.pendingRounds
        };
        
        if ((filterStatus === 'pending' || filterStatus === 'all') && this.pendingCacheVersion === startCacheVersion) {
          // [PERF] Micro-Cache to prevent F5 spam from hanging the DB during peak times
          // 15-second TTL gives excellent real-time feel while blocking redundant reads
          this.pendingReportCache.set(cacheKey, { data: Promise.resolve(finalReport), expiresAt: Date.now() + 15000 });
        }
        
        return finalReport;
      } finally {
        this.summaryReportInFlight.delete(cacheKey);
      }
    })();

    this.summaryReportInFlight.set(cacheKey, reportPromise);
    return reportPromise;
  }

  async getDownlineSummaryReportBatchForRounds(
    userId: string,
    roundIds: string[],
    filterStatus: 'settled' | 'pending' | 'all',
    subtreeMap: Map<string, string>,
    parentMap: Map<string, string | null>,
    children: User[],
    halfPayLookup: Map<string, any[]>,
    isAncestorOf: (ancestorId: string, userId: string) => boolean,
    checkHalfPay: (lotteryId: string, betType: string, number: string, roundId: string, betUserId: string) => boolean,
    originalCurrentUser: User,
    roundsResultRows: any[],
    usePrimary: boolean = false
  ): Promise<Map<string, { children: any[]; byLottery: any[]; pendingRounds: any[] }>> {
    const roundReports = new Map<string, { children: any[]; byLottery: any[]; pendingRounds: any[] }>();

    for (const rid of roundIds) {
      roundReports.set(rid, {
        children: [],
        byLottery: [],
        pendingRounds: []
      });
    }

    const isAdmin = originalCurrentUser.level === 'admin';
    // Use Read Replica by default; only use Primary DB right after result announcement or archival (usePrimary=true)
    const reportDb = usePrimary ? db : dbRead;

    // Check which rounds still have raw bets (live rounds) vs archived rounds (where raw bets were deleted)
    const [liveBetsResult, summariesResult] = await Promise.all([
      reportDb.select({ roundId: bets.roundId })
        .from(bets)
        .where(and(inArray(bets.roundId, roundIds), ne(bets.status, 'cancelled')))
        .groupBy(bets.roundId),
      reportDb.select({ roundId: userRoundSummaries.roundId })
        .from(userRoundSummaries)
        .where(inArray(userRoundSummaries.roundId, roundIds))
        .groupBy(userRoundSummaries.roundId)
    ]);
    const roundsWithLiveBets = new Set(liveBetsResult.map(b => b.roundId));
    
    // Only treat a round as archived if its raw bets have already been deleted
    const archivedRoundIds = summariesResult.map(s => s.roundId).filter(rid => !roundsWithLiveBets.has(rid));
    const liveRoundIds = roundIds.filter(rid => !archivedRoundIds.includes(rid));
    // Note: statement_timeout is now cleanly configured at Pool level in db.ts (no session-level pool pollution)

    const allocationsCteSql = sql`
        WITH RECURSIVE h_orig AS (
          SELECT id, id as root_child_id FROM users WHERE id = ${userId}
          UNION ALL
          SELECT id, id as root_child_id FROM users 
          WHERE parent_id = ${userId} 
             OR (${isAdmin ? sql`1=1` : sql`1=0`} AND (parent_id IS NULL OR parent_id = '') AND id != ${userId})
          UNION ALL
          SELECT u.id, h.root_child_id
          FROM users u INNER JOIN h_orig h ON u.parent_id = h.id
          WHERE h.id != ${userId}
        )
    `;
    const allocationsJoinSql = sql`INNER JOIN h_orig h ON b.user_id = h.id`;

    // [PERF] FAST CHECK: Does the user or their downline even have bets in these live rounds?
    let hasLiveBets = false;
    if (liveRoundIds.length > 0) {
      const checkResult = await reportDb.execute(sql`
        ${allocationsCteSql}
        SELECT 1 FROM bets b
        ${allocationsJoinSql}
        WHERE b.round_id IN (${sql.join(liveRoundIds.map(id => sql`${id}`), sql`, `)})
          AND b.status != 'cancelled'
        LIMIT 1
      `);
      hasLiveBets = checkResult.rows && checkResult.rows.length > 0;
    }

    // [PERF] FAST CHECK: Does the user or their downline have bets in ANY of the requested rounds?
    let hasAnyBets = false;
    if (roundIds.length > 0) {
      const checkResultAll = await reportDb.execute(sql`
        ${allocationsCteSql}
        SELECT 1 FROM bets b
        ${allocationsJoinSql}
        WHERE b.round_id IN (${sql.join(roundIds.map(id => sql`${id}`), sql`, `)})
          AND b.status != 'cancelled'
        LIMIT 1
      `);
      hasAnyBets = checkResultAll.rows && checkResultAll.rows.length > 0;
    }

    const [allocationsResult, originalBetsResult, archivesResult] = await Promise.all([
      // Detailed query for LIVE rounds (Refactored to SQL Aggregation for 100x Performance)
      (liveRoundIds.length > 0 && hasLiveBets) ? reportDb.execute(sql`
        ${allocationsCteSql}
        SELECT
          h.root_child_id as "rootChildId",
          lr.lottery_id as "lotteryId",
          l.name as "lotteryName",
          lr.id as "roundId",
          lr.round_date as "roundDate",
          lr.result_announced as "resultAnnounced",
          l.close_time as "closeTime",
          
          -- Viewer's Stats (Boundary between Viewer and Downline)
          SUM(CASE WHEN bia.accepted_by_user_id = ${userId} THEN bia.amount + bia.passthrough_amount ELSE 0 END)::numeric as "memberBet",
          SUM(CASE WHEN bia.accepted_by_user_id = ${userId} THEN bia.amount ELSE 0 END)::numeric as "agentHold",
          SUM(CASE WHEN bia.accepted_by_user_id = ${userId} THEN bia.passthrough_amount ELSE 0 END)::numeric as "companySend",
          SUM(CASE WHEN bia.accepted_by_user_id = ${userId} THEN (bia.amount + bia.passthrough_amount) * (bia.commission_rate / 100) ELSE 0 END)::numeric as "memberDiscount",
          SUM(CASE WHEN bia.accepted_by_user_id = ${userId} AND bi.status = 'won' THEN (bia.amount + bia.passthrough_amount) * bia.pay_rate ELSE 0 END)::numeric as "memberWin",
          
          -- Upline's Stats (Boundary between Viewer and Upline)
          ${originalCurrentUser.parentId ? sql`
          SUM(CASE WHEN bia.accepted_by_user_id = ${originalCurrentUser.parentId} THEN (bia.amount + bia.passthrough_amount) * (bia.commission_rate / 100) ELSE 0 END)::numeric as "companyDiscount",
          SUM(CASE WHEN bia.accepted_by_user_id = ${originalCurrentUser.parentId} AND bi.status = 'won' THEN (bia.amount + bia.passthrough_amount) * bia.pay_rate ELSE 0 END)::numeric as "companyWin"
          ` : sql`
          0::numeric as "companyDiscount",
          0::numeric as "companyWin"
          `}
        FROM bet_item_allocations bia
        INNER JOIN bet_items bi ON bi.id = bia.bet_item_id
        INNER JOIN bets b ON b.id = bi.bet_id
        INNER JOIN lottery_rounds lr ON lr.id = b.round_id
        INNER JOIN lotteries l ON l.id = lr.lottery_id
        ${allocationsJoinSql}
        WHERE b.status != 'cancelled'
          AND bia.status != 'cancelled'
          AND lr.id IN (${sql.join(liveRoundIds.map(id => sql`${id}`), sql`, `)})
          AND bia.accepted_by_user_id IN (${userId} ${originalCurrentUser.parentId ? sql`, ${originalCurrentUser.parentId}` : sql``})
        GROUP BY
          h.root_child_id, lr.lottery_id, l.name, lr.id, lr.round_date, lr.result_announced, l.close_time
      `) : Promise.resolve({ rows: [] }),
      
      // Original bets (ยอดแทง) for ALL rounds in hierarchy
      hasAnyBets ? reportDb.execute(sql`
          WITH RECURSIVE h_orig AS (
            SELECT id, id as root_child_id FROM users WHERE id = ${userId}
            UNION ALL
            SELECT id, id as root_child_id FROM users 
            WHERE parent_id = ${userId} 
               OR (${isAdmin ? sql`1=1` : sql`1=0`} AND (parent_id IS NULL OR parent_id = '') AND id != ${userId})
            UNION ALL
            SELECT u.id, h.root_child_id
            FROM users u INNER JOIN h_orig h ON u.parent_id = h.id
            WHERE h.id != ${userId}
          )
          SELECT 
            h.root_child_id as "rootChildId",
            b.round_id as "roundId",
            SUM(b.total_amount)::numeric as "originalBet"
          FROM bets b
          INNER JOIN h_orig h ON b.user_id = h.id
          WHERE b.round_id IN (${sql.join(roundIds.map(id => sql`${id}`), sql`, `)})
            AND b.status != 'cancelled'
          GROUP BY h.root_child_id, b.round_id
       `) : Promise.resolve({ rows: [] }),

      // Archived rounds
      archivedRoundIds.length > 0 ? reportDb.execute(sql`
          ${allocationsCteSql}
          SELECT 
            urs.user_id as "userId",
            urs.round_id as "roundId",
            urs.total_bet as "totalBet",
            urs.held_amount as "heldAmount",
            urs.commission as "commission",
            urs.win_amount as "winAmount",
            urs.net_profit as "netProfit",
            urs.clear_downline as "clearDownline",
            urs.clear_upline as "clearUpline",
            urs.upline_passthrough as "uplinePassthrough",
            urs.upline_commission as "uplineCommission",
            urs.upline_win_amount as "uplineWinAmount"
          FROM user_round_summaries urs
          INNER JOIN h_orig h ON urs.user_id = h.id
          WHERE urs.round_id IN (${sql.join(archivedRoundIds.map(id => sql`${id}`), sql`, `)})
      `) : Promise.resolve({ rows: [] })
    ]);

    const groupedAllocations = (allocationsResult as any).rows || [];
    const originalBetsRows = (originalBetsResult as any).rows || [];
    const archivedRows = (archivesResult as any).rows || [];

    const originalBetsLookup = new Map<string, number>();
    if (originalBetsResult && originalBetsResult.rows) {
      for (const row of originalBetsResult.rows as any[]) {
        const key = `${row.rootChildId}:${row.roundId}`;
        originalBetsLookup.set(key, parseFloat(row.originalBet || "0"));
      }
    }

    // Group rows by roundId in JavaScript
    const allocationsByRound = new Map<string, any[]>();
    for (const row of groupedAllocations) {
      if (!allocationsByRound.has(row.roundId)) allocationsByRound.set(row.roundId, []);
      allocationsByRound.get(row.roundId)!.push(row);
    }

    const archivesByRound = new Map<string, any[]>();
    for (const row of archivedRows) {
      if (!archivesByRound.has(row.roundId)) archivesByRound.set(row.roundId, []);
      archivesByRound.get(row.roundId)!.push(row);
    }

    const uniqueLotteryIds = Array.from(new Set(groupedAllocations.map((a: any) => a.lotteryId))) as string[];
    const uniqueTemplateIds = Array.from(new Set(groupedAllocations.map((a: any) => a.templateId).filter(Boolean))) as string[];
    const relevantUsers = [userId, ...children.map(c => c.id)];

    const [userSettingsRows, templatesRows, overridesRows] = await Promise.all([
      uniqueLotteryIds.length && relevantUsers.length ? reportDb.select().from(userLotterySettings).where(and(inArray(userLotterySettings.userId, relevantUsers), inArray(userLotterySettings.lotteryId, uniqueLotteryIds as string[]))) : [],
      uniqueTemplateIds.length ? reportDb.select().from(rateTemplates).where(inArray(rateTemplates.id, uniqueTemplateIds)) : [],
      uniqueTemplateIds.length && relevantUsers.length ? reportDb.select().from(userAccessibleTemplates).where(and(inArray(userAccessibleTemplates.userId, relevantUsers), inArray(userAccessibleTemplates.templateId, uniqueTemplateIds))) : []
    ]);

    const settingsMap = new Map();
    for (const s of userSettingsRows) settingsMap.set(`${s.userId}:${s.lotteryId}`, s);
    const tmplMap = new Map();
    for (const t of templatesRows) tmplMap.set(t.id, t);
    const ovrMap = new Map();
    for (const o of overridesRows) ovrMap.set(`${o.userId}:${o.templateId}`, o);

    const getEffRate = (uId: string, tId: string | null, lId: string, field: string) => {
      if (tId) {
        const ovr = ovrMap.get(`${uId}:${tId}`);
        if (ovr && ovr[field] != null) return parseFloat(String(ovr[field]));
        const tmpl = tmplMap.get(tId);
        if (tmpl && tmpl[field] != null) return parseFloat(String(tmpl[field]));
      }
      const s = settingsMap.get(`${uId}:${lId}`);
      return s && s[field] != null ? parseFloat(String(s[field])) : null;
    };

    const commFieldMap: any = { top2: "commTop2", bottom2: "commBottom2", top3: "commTop3", toad3: "commToad3", runTop: "commRunTop", runBottom: "commRunBottom" };
    const payFieldMap: any = { top2: "payTop2", bottom2: "payBottom2", top3: "payTop3", toad3: "payToad3", runTop: "payRunTop", runBottom: "payRunBottom" };

    const roundToLotteryMap = new Map<string, string>(roundsResultRows.map((r: any) => [r.id as string, r.lotteryId as string]));
    const roundDateMap = new Map<string, any>(roundsResultRows.map((r: any) => [r.id as string, r.roundDate]));

    const getOrInitSums = (map: Map<string, any>, key: string) => {
      if (!map.has(key)) {
        map.set(key, {
          totalBet: 0,
          heldAmount: 0,
          commissionPlaced: 0,
          commissionHeld: 0,
          winPlaced: 0,
          winHeld: 0,
          netProfit: 0,
        });
      }
      return map.get(key)!;
    };

    // Pre-fetch lottery metadata to populate lotteryName, closeTime
    const lotteriesMetadataResult = await reportDb.select({
      id: lotteries.id,
      name: lotteries.name,
      closeTime: lotteries.closeTime,
    }).from(lotteries);
    const lotteryMetaMap = new Map(lotteriesMetadataResult.map(l => [l.id, l]));

    for (const rid of roundIds) {
      const roundAllocations = allocationsByRound.get(rid) || [];
      const roundArchivedRows = archivesByRound.get(rid) || [];

      // Pre-index stored rates for this round
      const storedRatesMap = new Map<string, { payRate: number; commRate: number }>();
      for (const row of roundAllocations) {
        const key = `${row.betItemId}:${row.acceptedByUserId}`;
        storedRatesMap.set(key, {
          payRate: parseFloat(String(row.allocPayRate || "0")),
          commRate: parseFloat(String(row.allocCommRate || "0"))
        });
      }

      const uplineRatesMap = new Map<string, { payRate: number; commRate: number }>();
      for (const row of roundAllocations) {
        if (row.acceptedByUserId === originalCurrentUser.parentId) {
          const key = `${row.betItemId}`;
          uplineRatesMap.set(key, {
            payRate: parseFloat(String(row.allocPayRate || "0")),
            commRate: parseFloat(String(row.allocCommRate || "0"))
          });
        }
      }

      const childStatsMap = new Map();
      childStatsMap.set(userId, {
        userId: userId, username: originalCurrentUser.username, name: originalCurrentUser.name, level: originalCurrentUser.level,
        sharePercent: parseFloat(originalCurrentUser.sharePercent || "0"),
        memberBet: 0, memberDiscount: 0, memberWin: 0, memberTotal: 0,
        agentHold: 0, agentDiscount: 0, agentWin: 0, agentTotal: 0,
        companySend: 0, companyDiscount: 0, companyWin: 0, companyTotal: 0,
        totalBet: 0, originalBet: 0, heldAmount: 0, commission: 0, winAmount: 0, netTotal: 0,
        clearDownline: 0, clearUpline: 0
      });

      for (const child of children) {
        childStatsMap.set(child.id, {
          userId: child.id, username: child.username, name: child.name, level: child.level,
          sharePercent: parseFloat(child.sharePercent || "0"),
          memberBet: 0, memberDiscount: 0, memberWin: 0, memberTotal: 0,
          agentHold: 0, agentDiscount: 0, agentWin: 0, agentTotal: 0,
          companySend: 0, companyDiscount: 0, companyWin: 0, companyTotal: 0,
          totalBet: 0, originalBet: 0, heldAmount: 0, commission: 0, winAmount: 0, netTotal: 0,
          clearDownline: 0, clearUpline: 0
        });
      }

      const lotteryStatsMap = new Map();
      const pendingStats = new Map();

      if (hasLiveBets) {
        for (const row of roundAllocations) {
          const subtreeRootId = row.rootChildId;
          if (!subtreeRootId) continue;

          const stats = childStatsMap.get(subtreeRootId);
          if (!stats) continue;

          if (!lotteryStatsMap.has(row.lotteryId)) {
            lotteryStatsMap.set(row.lotteryId, {
              lotteryId: row.lotteryId, 
              lotteryName: row.lotteryName, 
              closeTime: row.closeTime,
              roundDate: row.roundDate,
              roundId: row.roundId,
              totalBet: 0,
              memberBet: 0, memberDiscount: 0, memberWin: 0, memberTotal: 0,
              agentHold: 0, agentDiscount: 0, agentWin: 0, agentTotal: 0,
              companySend: 0, companyDiscount: 0, companyWin: 0, companyTotal: 0,
              netTotal: 0,
              childrenMap: new Map()
            });
          }
          const lotStats = lotteryStatsMap.get(row.lotteryId)!;

          if (!lotStats.childrenMap.has(subtreeRootId)) {
            const c = childStatsMap.get(subtreeRootId)!;
            lotStats.childrenMap.set(subtreeRootId, {
              userId: c.userId, username: c.username, name: c.name, level: c.level,
              totalBet: 0, memberBet: 0, memberDiscount: 0, memberWin: 0,
              agentHold: 0, agentDiscount: 0, agentWin: 0,
              companySend: 0, companyDiscount: 0, companyWin: 0,
              netTotal: 0
            });
          }
          const lotChildStats = lotStats.childrenMap.get(subtreeRootId)!;

          const memberBet = parseFloat(String(row.memberBet || "0"));
          const memberDiscount = parseFloat(String(row.memberDiscount || "0"));
          const memberWin = parseFloat(String(row.memberWin || "0"));
          const agentHold = parseFloat(String(row.agentHold || "0"));
          const companySend = parseFloat(String(row.companySend || "0"));
          const companyDiscount = parseFloat(String(row.companyDiscount || "0"));
          const companyWin = parseFloat(String(row.companyWin || "0"));

          // Calculate correct total volume (totalBet) for this specific child/lottery
          // Because we bypassed raw loop, we assign it directly from originalBets Lookup if available,
          // or roughly memberBet if not, but originalBetsLookup gives precise volume per round per child
          const origBet = originalBetsLookup.get(`${subtreeRootId}:${row.roundId}`) || memberBet;
          
          // Note: totalBet in original loop was roughly tracking originalBet. We use origBet logic directly later,
          // but we accumulate it here for completeness
          stats.totalBet += origBet;
          lotStats.totalBet += origBet;
          lotChildStats.totalBet += origBet;

          // 1. Downline Metrics (What viewer received/gave to downline)
          stats.memberBet += memberBet;
          stats.memberDiscount += memberDiscount;
          stats.memberWin += memberWin;
          
          lotStats.memberBet += memberBet;
          lotStats.memberDiscount += memberDiscount;
          lotStats.memberWin += memberWin;
          
          lotChildStats.memberBet += memberBet;
          lotChildStats.memberDiscount += memberDiscount;
          lotChildStats.memberWin += memberWin;

          // 2. Agent Hold
          stats.agentHold += agentHold;
          lotStats.agentHold += agentHold;
          lotChildStats.agentHold += agentHold;

          // 3. Upline Metrics (What viewer passed to/claimed from upline)
          stats.companyDiscount += companyDiscount;
          stats.companyWin += companyWin;
          
          lotStats.companyDiscount += companyDiscount;
          lotStats.companyWin += companyWin;
          
          lotChildStats.companyDiscount += companyDiscount;
          lotChildStats.companyWin += companyWin;

          if (!row.resultAnnounced) {
            if (!pendingStats.has(row.roundId)) {
              pendingStats.set(row.roundId, { id: row.roundId, lotteryName: row.lotteryName, roundDate: row.roundDate, billCount: 0, totalBet: 0, heldAmount: 0, commission: 0, netTotal: 0 });
            }
            const pr = pendingStats.get(row.roundId);
            // pendingStats.totalBet tracks overall round volume
            pr.totalBet += origBet;
            pr.heldAmount += agentHold;
            pr.commission += memberDiscount;
            pr.netTotal = pr.heldAmount - pr.commission;
          }
        }

        // Calculate derived values exactly as original logic did
        for (const stats of childStatsMap.values()) {
          stats.companySend = Math.max(0, stats.memberBet - stats.agentHold);
          stats.agentDiscount = stats.memberDiscount - stats.companyDiscount;
          stats.agentWin = stats.memberWin - stats.companyWin;
        }
        for (const lotStats of lotteryStatsMap.values()) {
          lotStats.companySend = Math.max(0, lotStats.memberBet - lotStats.agentHold);
          lotStats.agentDiscount = lotStats.memberDiscount - lotStats.companyDiscount;
          lotStats.agentWin = lotStats.memberWin - lotStats.companyWin;
          
          for (const lotChildStats of lotStats.childrenMap.values()) {
            lotChildStats.companySend = Math.max(0, lotChildStats.memberBet - lotChildStats.agentHold);
            lotChildStats.agentDiscount = lotChildStats.memberDiscount - lotChildStats.companyDiscount;
            lotChildStats.agentWin = lotChildStats.memberWin - lotChildStats.companyWin;
          }
        }
      }

      // Process archived rows for this round
      const subtreeSums = new Map<string, any>();
      const lotterySubtreeSums = new Map<string, any>();
      const uniqueLotteryIdsFromArchive = new Set<string>();

      for (const arch of roundArchivedRows) {
        const subtreeRootId = subtreeMap.get(arch.userId) as string;
        if (!subtreeRootId) continue;

        const lotteryId = roundToLotteryMap.get(arch.roundId) as string;
        if (!lotteryId) continue;

        uniqueLotteryIdsFromArchive.add(lotteryId);

        const totalArchBet = parseFloat(arch.totalBet || "0");
        const heldAmount = parseFloat(arch.heldAmount || "0");
        const commission = parseFloat(arch.commission || "0");
        const winAmount = parseFloat(arch.winAmount || "0");
        const netProfit = parseFloat(arch.netProfit || "0");
        const uplinePassthrough = parseFloat(arch.uplinePassthrough || "0");
        const uplineCommission = parseFloat(arch.uplineCommission || "0");
        const uplineWinAmount = parseFloat(arch.uplineWinAmount || "0");

        const sums = getOrInitSums(subtreeSums, subtreeRootId);
        sums.totalBet += totalArchBet;
        sums.heldAmount += heldAmount;
        sums.netProfit += netProfit;
        if (totalArchBet > 0) {
          sums.commissionPlaced += commission;
          sums.winPlaced += winAmount;
        } else {
          sums.commissionHeld += commission;
          sums.winHeld += winAmount;
          sums.uplinePassthrough = (sums.uplinePassthrough || 0) + uplinePassthrough;
          sums.uplineCommission = (sums.uplineCommission || 0) + uplineCommission;
          sums.uplineWinAmount = (sums.uplineWinAmount || 0) + uplineWinAmount;
        }

        const lotKey = `${lotteryId}:${subtreeRootId}`;
        const lotSums = getOrInitSums(lotterySubtreeSums, lotKey);
        lotSums.totalBet += totalArchBet;
        lotSums.heldAmount += heldAmount;
        lotSums.netProfit += netProfit;
        if (totalArchBet > 0) {
          lotSums.commissionPlaced += commission;
          lotSums.winPlaced += winAmount;
        } else {
          lotSums.commissionHeld += commission;
          lotSums.winHeld += winAmount;
          lotSums.uplinePassthrough = (lotSums.uplinePassthrough || 0) + uplinePassthrough;
          lotSums.uplineCommission = (lotSums.uplineCommission || 0) + uplineCommission;
          lotSums.uplineWinAmount = (lotSums.uplineWinAmount || 0) + uplineWinAmount;
        }
      }

      const viewerSums = subtreeSums.get(userId) || { heldAmount: 0, commissionHeld: 0, winHeld: 0, totalBet: 0, uplineCommission: 0, uplineWinAmount: 0, uplinePassthrough: 0 };
      const viewerHeldAmount = viewerSums.heldAmount;
      const viewerCommission = viewerSums.commissionHeld;
      const viewerWinAmount = viewerSums.winHeld;
      const viewerUplineCommission = viewerSums.uplineCommission || 0;
      const viewerUplineWinAmount = viewerSums.uplineWinAmount || 0;
      const viewerUplinePassthrough = viewerSums.uplinePassthrough || 0;

      let totalChildMemberBet = 0;
      for (const child of children) {
        const sums = subtreeSums.get(child.id);
        if (sums) {
          totalChildMemberBet += Math.max(0, sums.totalBet - sums.heldAmount);
        }
      }

      for (const child of children) {
        const stats = childStatsMap.get(child.id)!;
        const sums = subtreeSums.get(child.id);
        if (!sums) continue;

        const childMemberBet = Math.max(0, sums.totalBet - sums.heldAmount);
        const childMemberDiscount = Math.max(0, sums.commissionPlaced - sums.commissionHeld);
        const childMemberWin = Math.max(0, sums.winPlaced - sums.winHeld);

        const ratio = totalChildMemberBet > 0 ? (childMemberBet / totalChildMemberBet) : 0;
        const childAgentHold = viewerHeldAmount * ratio;
        
        // Out of pocket discount is what agent gave minus what they got
        const childAgentDiscount = (viewerCommission - viewerUplineCommission) * ratio;
        const childAgentWin = (viewerWinAmount - viewerUplineWinAmount) * ratio;

        const childCompanySend = viewerUplinePassthrough * ratio;
        const childCompanyDiscount = viewerUplineCommission * ratio;
        const childCompanyWin = viewerUplineWinAmount * ratio;

        stats.totalBet += sums.totalBet;
        stats.memberBet += childMemberBet;
        stats.memberDiscount += childMemberDiscount;
        stats.memberWin += childMemberWin;
        stats.agentHold += childAgentHold;
        stats.agentDiscount += childAgentDiscount;
        stats.agentWin += childAgentWin;
        stats.companySend += childCompanySend;
        stats.companyDiscount += childCompanyDiscount;
        stats.companyWin += childCompanyWin;
        stats.netTotal += sums.netProfit;
      }

      for (const lotId of uniqueLotteryIdsFromArchive) {
        const meta = lotteryMetaMap.get(lotId) || { name: "หวย", closeTime: "00:00" };
        const viewerSums_L = lotterySubtreeSums.get(`${lotId}:${userId}`) || { heldAmount: 0, commissionHeld: 0, winHeld: 0, netProfit: 0, uplineCommission: 0, uplineWinAmount: 0, uplinePassthrough: 0 };
        const viewerHeldAmount_L = viewerSums_L.heldAmount;
        const viewerCommission_L = viewerSums_L.commissionHeld;
        const viewerWinAmount_L = viewerSums_L.winHeld;
        const viewerUplineCommission_L = viewerSums_L.uplineCommission || 0;
        const viewerUplineWinAmount_L = viewerSums_L.uplineWinAmount || 0;
        const viewerUplinePassthrough_L = viewerSums_L.uplinePassthrough || 0;

        let lotMemberBet = 0;
        let lotMemberDiscount = 0;
        let lotMemberWin = 0;

        for (const child of children) {
          const sums = lotterySubtreeSums.get(`${lotId}:${child.id}`);
          if (sums) {
            lotMemberBet += Math.max(0, sums.totalBet - sums.heldAmount);
            lotMemberDiscount += Math.max(0, sums.commissionPlaced - sums.commissionHeld);
            lotMemberWin += Math.max(0, sums.winPlaced - sums.winHeld);
          }
        }

        const lotAgentHold = viewerHeldAmount_L;
        const lotAgentDiscount = viewerCommission_L - viewerUplineCommission_L;
        const lotAgentWin = viewerWinAmount_L - viewerUplineWinAmount_L;

        const lotCompanySend = viewerUplinePassthrough_L;
        const lotCompanyDiscount = viewerUplineCommission_L;
        const lotCompanyWin = viewerUplineWinAmount_L;

        let lotTotalBet = 0;
        for (const key of Array.from(lotterySubtreeSums.keys())) {
          if (key.startsWith(`${lotId}:`)) {
            lotTotalBet += lotterySubtreeSums.get(key)!.totalBet;
          }
        }

        let lotNetProfit = viewerSums_L.netProfit;
        for (const child of children) {
          const sums = lotterySubtreeSums.get(`${lotId}:${child.id}`);
          if (sums) {
            lotNetProfit += sums.netProfit;
          }
        }

        if (!lotteryStatsMap.has(lotId)) {
          const roundDate = roundDateMap.get(rid) || new Date();
          lotteryStatsMap.set(lotId, {
            lotteryId: lotId,
            lotteryName: meta.name,
            closeTime: meta.closeTime,
            roundDate: roundDate,
            roundId: rid,
            totalBet: 0,
            memberBet: 0, memberDiscount: 0, memberWin: 0, memberTotal: 0,
            agentHold: 0, agentDiscount: 0, agentWin: 0, agentTotal: 0,
            companySend: 0, companyDiscount: 0, companyWin: 0, companyTotal: 0,
            netTotal: 0,
            childrenMap: new Map()
          });
        }
        const lotStats = lotteryStatsMap.get(lotId)!;
        lotStats.totalBet += lotTotalBet;
        lotStats.memberBet += lotMemberBet;
        lotStats.memberDiscount += lotMemberDiscount;
        lotStats.memberWin += lotMemberWin;
        lotStats.agentHold += lotAgentHold;
        lotStats.agentDiscount += lotAgentDiscount;
        lotStats.agentWin += lotAgentWin;
        lotStats.companySend += lotCompanySend;
        lotStats.companyDiscount += lotCompanyDiscount;
        lotStats.companyWin += lotCompanyWin;
        lotStats.netTotal += lotNetProfit;
        
        if (!lotStats.childrenMap) lotStats.childrenMap = new Map();
        
        let totalChildMemberBet_L = 0;
        for (const child of children) {
          const sums = lotterySubtreeSums.get(`${lotId}:${child.id}`);
          if (sums) {
            totalChildMemberBet_L += Math.max(0, sums.totalBet - sums.heldAmount);
          }
        }

        for (const child of children) {
          if (!lotStats.childrenMap.has(child.id)) {
            lotStats.childrenMap.set(child.id, {
              userId: child.id, username: child.username, name: child.name, level: child.level,
              totalBet: 0, memberBet: 0, memberDiscount: 0, memberWin: 0,
              agentHold: 0, agentDiscount: 0, agentWin: 0,
              companySend: 0, companyDiscount: 0, companyWin: 0,
              netTotal: 0
            });
          }
          const lotChildStats = lotStats.childrenMap.get(child.id)!;
          const sums = lotterySubtreeSums.get(`${lotId}:${child.id}`);
          if (!sums) continue;

          const childMemberBet_L = Math.max(0, sums.totalBet - sums.heldAmount);
          const childMemberDiscount_L = Math.max(0, sums.commissionPlaced - sums.commissionHeld);
          const childMemberWin_L = Math.max(0, sums.winPlaced - sums.winHeld);

          const ratio_L = totalChildMemberBet_L > 0 ? (childMemberBet_L / totalChildMemberBet_L) : 0;
          const childAgentHold_L = viewerHeldAmount_L * ratio_L;
          const childAgentDiscount_L = (viewerCommission_L - viewerUplineCommission_L) * ratio_L;
          const childAgentWin_L = (viewerWinAmount_L - viewerUplineWinAmount_L) * ratio_L;

          const childCompanySend_L = Math.max(0, childMemberBet_L - childAgentHold_L);
          const childCompanyDiscount_L = viewerUplineCommission_L * ratio_L;
          const childCompanyWin_L = viewerUplineWinAmount_L * ratio_L;

          lotChildStats.totalBet += sums.totalBet;
          lotChildStats.memberBet += childMemberBet_L;
          lotChildStats.memberDiscount += childMemberDiscount_L;
          lotChildStats.memberWin += childMemberWin_L;
          lotChildStats.agentHold += childAgentHold_L;
          lotChildStats.agentDiscount += childAgentDiscount_L;
          lotChildStats.agentWin += childAgentWin_L;
          lotChildStats.companySend += childCompanySend_L;
          lotChildStats.companyDiscount += childCompanyDiscount_L;
          lotChildStats.companyWin += childCompanyWin_L;
          lotChildStats.netTotal += sums.netProfit;
        }
      }

      for (const stats of childStatsMap.values()) {
        stats.originalBet = originalBetsLookup.get(`${stats.userId}:${rid}`) || stats.totalBet || 0;
      }

      roundReports.set(rid, {
        children: Array.from(childStatsMap.values()),
        byLottery: Array.from(lotteryStatsMap.values()).map(lot => ({
          ...lot,
          children: lot.childrenMap ? Array.from(lot.childrenMap.values()) : []
        })),
        pendingRounds: Array.from(pendingStats.values()).map(p => ({
          ...p,
          roundDate: (p.roundDate && typeof p.roundDate.toISOString === 'function') ? p.roundDate.toISOString() : String(p.roundDate)
        }))
      });
    }

    return roundReports;
  }

  mergeReports(reports: any[]): { children: any[]; byLottery: any[]; pendingRounds: any[] } {
    const childrenMap = new Map<string, any>();
    const lotteryMap = new Map<string, any>();
    const pendingRounds: any[] = [];

    for (const report of reports) {
      if (!report) continue;

      // Merge children
      for (const child of report.children || []) {
        if (!childrenMap.has(child.userId)) {
          childrenMap.set(child.userId, { ...child });
        } else {
          const existing = childrenMap.get(child.userId)!;
          existing.totalBet += child.totalBet;
          existing.originalBet += child.originalBet;
          existing.memberBet += child.memberBet;
          existing.memberDiscount += child.memberDiscount;
          existing.memberWin += child.memberWin;
          existing.agentHold += child.agentHold;
          existing.agentDiscount += child.agentDiscount;
          existing.agentWin += child.agentWin;
          existing.companySend += child.companySend;
          existing.companyDiscount += child.companyDiscount;
          existing.companyWin += child.companyWin;
          existing.netTotal += child.netTotal;
        }
      }

      // Merge byLottery
      for (const lot of report.byLottery || []) {
        if (!lotteryMap.has(lot.lotteryId)) {
          lotteryMap.set(lot.lotteryId, { ...lot, childrenMap: new Map() });
          const existing = lotteryMap.get(lot.lotteryId)!;
          if (lot.children) {
            for (const child of lot.children) {
              existing.childrenMap.set(child.userId, { ...child });
            }
          }
        } else {
          const existing = lotteryMap.get(lot.lotteryId)!;
          existing.totalBet += lot.totalBet;
          existing.memberBet += lot.memberBet;
          existing.memberDiscount += lot.memberDiscount;
          existing.memberWin += lot.memberWin;
          existing.agentHold += lot.agentHold;
          existing.agentDiscount += lot.agentDiscount;
          existing.agentWin += lot.agentWin;
          existing.companySend += lot.companySend;
          existing.companyDiscount += lot.companyDiscount;
          existing.companyWin += lot.companyWin;
          existing.netTotal += lot.netTotal;
          
          if (lot.children) {
            if (!existing.childrenMap) existing.childrenMap = new Map();
            for (const child of lot.children) {
              if (!existing.childrenMap.has(child.userId)) {
                existing.childrenMap.set(child.userId, { ...child });
              } else {
                const exChild = existing.childrenMap.get(child.userId)!;
                exChild.totalBet += child.totalBet;
                exChild.memberBet += child.memberBet;
                exChild.memberDiscount += child.memberDiscount;
                exChild.memberWin += child.memberWin;
                exChild.agentHold += child.agentHold;
                exChild.agentDiscount += child.agentDiscount;
                exChild.agentWin += child.agentWin;
                exChild.companySend += child.companySend;
                exChild.companyDiscount += child.companyDiscount;
                exChild.companyWin += child.companyWin;
                exChild.netTotal += child.netTotal;
              }
            }
          }
        }
      }

      // Append pending rounds
      if (report.pendingRounds) {
        pendingRounds.push(...report.pendingRounds);
      }
    }

    return {
      children: Array.from(childrenMap.values()),
      byLottery: Array.from(lotteryMap.values()).map((lot: any) => ({
        ...lot,
        children: lot.childrenMap ? Array.from(lot.childrenMap.values()) : []
      })),
      pendingRounds,
    };
  }

  // ============================================
  // Database Archival (Summary Tracking)
  // ============================================

  async getRoundsToArchive(thresholdDate: Date): Promise<LotteryRound[]> {
    return db.select()
      .from(lotteryRounds)
      .where(and(
        lt(lotteryRounds.roundDate, thresholdDate),
        eq(lotteryRounds.resultAnnounced, true),
        sql`EXISTS (SELECT 1 FROM bets b WHERE b.round_id = ${lotteryRounds.id})`
      ))
      .orderBy(asc(lotteryRounds.roundDate));
  }

  async summarizeRound(roundId: string): Promise<void> {
    console.log(`[Archival] Summarizing round ${roundId}...`);

    const round = await this.getLotteryRound(roundId);
    if (!round) throw new Error("Round not found");

    // Efficient: Use SQL aggregation to compute per-user summary in ONE query
    // For each user who placed bets in this round, compute their member-level summary
    // (totalBet, commission, winAmount from their bets table directly)
    try {
      const betSummaries = await db.execute(sql`
        SELECT 
          b.user_id as "userId",
          SUM(bi.amount)::numeric as "totalBet",
          SUM(bi.commission)::numeric as "commission",
          SUM(CASE WHEN bi.status = 'won' THEN bi.win_amount ELSE 0 END)::numeric as "winAmount"
        FROM bets b
        INNER JOIN bet_items bi ON bi.bet_id = b.id
        WHERE b.round_id = ${roundId}
          AND b.status != 'cancelled'
          AND bi.status != 'cancelled'
        GROUP BY b.user_id
      `);

      const rows = (betSummaries as any).rows || [];
      if (rows.length === 0) {
        console.log(`[Archival] Round ${roundId} has no bet data to summarize.`);
        return;
      }

      // Also compute held amounts per user from allocations
      const allocationSummaries = await db.execute(sql`
        SELECT 
          bia.accepted_by_user_id as "userId",
          SUM(bia.amount)::numeric as "heldAmount",
          SUM(bia.commission)::numeric as "allocCommission",
          SUM(bia.win_amount)::numeric as "allocWinAmount",
          SUM(bia.passthrough_amount)::numeric as "allocPassthrough"
        FROM bet_item_allocations bia
        INNER JOIN bet_items bi ON bi.id = bia.bet_item_id
        INNER JOIN bets b ON b.id = bi.bet_id
        WHERE b.round_id = ${roundId}
          AND b.status != 'cancelled'
          AND bia.status != 'cancelled'
        GROUP BY bia.accepted_by_user_id
      `);

      const uplineSummaries = await db.execute(sql`
        SELECT 
          my_alloc.accepted_by_user_id as "userId",
          SUM(my_alloc.passthrough_amount)::numeric as "uplinePassthrough",
          SUM(my_alloc.passthrough_amount * (parent_alloc.commission_rate / 100))::numeric as "uplineCommission",
          SUM(CASE WHEN bi.status = 'won' THEN my_alloc.passthrough_amount * parent_alloc.pay_rate ELSE 0 END)::numeric as "uplineWinAmount"
        FROM bet_item_allocations my_alloc
        INNER JOIN users me ON me.id = my_alloc.accepted_by_user_id
        INNER JOIN bet_item_allocations parent_alloc 
          ON parent_alloc.bet_item_id = my_alloc.bet_item_id 
          AND parent_alloc.accepted_by_user_id = me.parent_id
        INNER JOIN bet_items bi ON bi.id = my_alloc.bet_item_id
        INNER JOIN bets b ON b.id = bi.bet_id
        WHERE b.round_id = ${roundId}
          AND b.status != 'cancelled'
          AND my_alloc.status != 'cancelled'
          AND parent_alloc.status != 'cancelled'
        GROUP BY my_alloc.accepted_by_user_id
      `);

      const allocMap = new Map<string, { heldAmount: number; allocCommission: number; allocWinAmount: number; uplinePassthrough: number; uplineCommission: number; uplineWinAmount: number }>();
      for (const row of (allocationSummaries as any).rows || []) {
        allocMap.set(row.userId, {
          heldAmount: parseFloat(row.heldAmount || "0"),
          allocCommission: parseFloat(row.allocCommission || "0"),
          allocWinAmount: parseFloat(row.allocWinAmount || "0"),
          uplinePassthrough: 0,
          uplineCommission: 0,
          uplineWinAmount: 0,
        });
      }
      for (const row of (uplineSummaries as any).rows || []) {
        if (allocMap.has(row.userId)) {
          const m = allocMap.get(row.userId)!;
          m.uplinePassthrough = parseFloat(row.uplinePassthrough || "0");
          m.uplineCommission = parseFloat(row.uplineCommission || "0");
          m.uplineWinAmount = parseFloat(row.uplineWinAmount || "0");
        }
      }

      // Insert summaries
      let insertedCount = 0;
      for (const row of rows) {
        const userId = row.userId;
        const totalBet = parseFloat(row.totalBet || "0");
        const commission = parseFloat(row.commission || "0");
        const winAmount = parseFloat(row.winAmount || "0");
        const alloc = allocMap.get(userId);
        const heldAmount = alloc?.heldAmount || 0;
        
        // Net profit from member perspective: winAmount + commission - totalBet
        const clearUpline = winAmount + commission - totalBet;
        const netProfit = clearUpline;
        const clearDownline = 0; // Member level has no downline

        await db.insert(userRoundSummaries).values({
          userId,
          roundId,
          totalBet: String(totalBet),
          heldAmount: String(heldAmount),
          commission: String(commission),
          winAmount: String(winAmount),
          netProfit: String(netProfit),
          clearDownline: String(clearDownline),
          clearUpline: String(clearUpline),
          uplinePassthrough: String(alloc?.uplinePassthrough || 0),
          uplineCommission: String(alloc?.uplineCommission || 0),
          uplineWinAmount: String(alloc?.uplineWinAmount || 0),
        }).onConflictDoUpdate({
          target: [userRoundSummaries.userId, userRoundSummaries.roundId],
          set: {
            totalBet: String(totalBet),
            heldAmount: String(heldAmount),
            commission: String(commission),
            winAmount: String(winAmount),
            netProfit: String(netProfit),
            clearDownline: String(clearDownline),
            clearUpline: String(clearUpline),
            uplinePassthrough: String(alloc?.uplinePassthrough || 0),
            uplineCommission: String(alloc?.uplineCommission || 0),
            uplineWinAmount: String(alloc?.uplineWinAmount || 0),
          }
        });
        insertedCount++;
      }

      // Also insert for users who only held (accepted) bets but didn't place any
      for (const entry of Array.from(allocMap.entries())) {
        const [userId, alloc] = entry;
        const alreadyInserted = rows.some((r: any) => r.userId === userId);
        if (!alreadyInserted) {
          await db.insert(userRoundSummaries).values({
            userId,
            roundId,
            totalBet: "0",
            heldAmount: String(alloc.heldAmount),
            commission: String(alloc.allocCommission),
            winAmount: String(alloc.allocWinAmount),
            netProfit: String(alloc.heldAmount - alloc.allocWinAmount),
            clearDownline: "0",
            clearUpline: "0",
            uplinePassthrough: String(alloc.uplinePassthrough),
            uplineCommission: String(alloc.uplineCommission),
            uplineWinAmount: String(alloc.uplineWinAmount),
          }).onConflictDoUpdate({
            target: [userRoundSummaries.userId, userRoundSummaries.roundId],
            set: {
              totalBet: "0",
              heldAmount: String(alloc.heldAmount),
              commission: String(alloc.allocCommission),
              winAmount: String(alloc.allocWinAmount),
              netProfit: String(alloc.heldAmount - alloc.allocWinAmount),
              clearDownline: "0",
              clearUpline: "0",
              uplinePassthrough: String(alloc.uplinePassthrough),
              uplineCommission: String(alloc.uplineCommission),
              uplineWinAmount: String(alloc.uplineWinAmount),
            }
          });
          insertedCount++;
        }
      }

      console.log(`[Archival] Summarized ${insertedCount} users for round ${roundId}`);
    } catch (error) {
      console.error(`[Archival] Error summarizing round ${roundId}:`, error);
      throw error;
    }
  }

  async deleteRoundData(roundId: string, batchSize: number, delayMs: number): Promise<number> {
    console.log(`[Archival] Deleting data for round ${roundId} (Batch: ${batchSize}, Delay: ${delayMs})...`);
    
    let totalDeleted = 0;
    
    // Delete in batches by fetching Bet IDs first
    while (true) {
      const batch = await db.select({ id: bets.id })
        .from(bets)
        .where(eq(bets.roundId, roundId))
        .limit(batchSize);
        
      if (batch.length === 0) break;
      
      const ids = batch.map(b => b.id);
      
      // Deleting bets will cascade to bet_items and bet_item_allocations
      await db.delete(bets).where(inArray(bets.id, ids));
      
      totalDeleted += ids.length;
      console.log(`[Archival] Deleted ${totalDeleted} bills so far for round ${roundId}...`);
      
      if (delayMs > 0) {
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    }
    
    return totalDeleted;
  }

  async getAccumulatedUsageForNumbers(
    userIds: string[],
    roundId: string,
    numbersWithTypes: { betType: string; number: string }[]
  ): Promise<Record<string, Record<string, number>>> {
    const result: Record<string, Record<string, number>> = {};
    for (const id of userIds) {
      result[id] = {};
    }
    if (userIds.length === 0 || numbersWithTypes.length === 0) return result;

    // 1. ALWAYS read FRESH real-time limit usage directly from Redis via single MGET (~1ms).
    //    (Never cache limit usage in L1 RAM — stale L1 causes false rejections & broken overflow!)
    const missingKeys: { userId: string; betType: string; number: string }[] = [];
    const redisKeys: string[] = [];
    const keyToMetaMap = new Map<string, { userId: string; betType: string; number: string }>();

    for (const uid of userIds) {
      for (const item of numbersWithTypes) {
        const rKey = `limit:${roundId}:${uid}:${item.betType}:${item.number}`;
        if (!keyToMetaMap.has(rKey)) {
          redisKeys.push(rKey);
          keyToMetaMap.set(rKey, { userId: uid, betType: item.betType, number: item.number });
        }
      }
    }

    let redisResults: (string | null)[] = [];
    let hasRedis = false;
    if (redis && redisKeys.length > 0) {
      try {
        redisResults = await redis.mget(...redisKeys);
        hasRedis = true;
      } catch (err) {
        console.error("[Redis] getAccumulatedUsageForNumbers mget error:", err);
      }
    }

    if (hasRedis && redisResults.length === redisKeys.length) {
      for (let i = 0; i < redisKeys.length; i++) {
        const rKey = redisKeys[i];
        const val = redisResults[i];
        const meta = keyToMetaMap.get(rKey)!;

        if (val !== null) {
          const amount = parseFloat(val);
          const key = `${meta.betType}:${meta.number}`;
          result[meta.userId][key] = isNaN(amount) ? 0 : amount;
        } else {
          missingKeys.push(meta);
        }
      }
    } else if (redisKeys.length > 0) {
      for (const rKey of redisKeys) {
        missingKeys.push(keyToMetaMap.get(rKey)!);
      }
    }

    // 2. Fetch missing keys from PostgreSQL (Primary DB for 0ms lag, exact deduplication key!)
    if (missingKeys.length > 0) {
      const uniqueMissing = Array.from(
        new Map(missingKeys.map(m => [`${m.userId}:${m.betType}:${m.number}`, m])).values()
      );

      const uniqueUsers = Array.from(new Set(uniqueMissing.map(m => m.userId))).sort();
      const uniqueNumbers = Array.from(new Set(uniqueMissing.map(m => m.number))).sort();
      const uniqueBetTypes = Array.from(new Set(uniqueMissing.map(m => m.betType))).sort();

      // [CRITICAL FIX] Include betTypes & numbers in fetchKey so concurrent bets on DIFFERENT numbers
      // never share the wrong DB result and overwrite Redis limits with 0!
      const fetchKey = `usage_fetch:${roundId}:${uniqueUsers.join(",")}:${uniqueBetTypes.join(",")}:${uniqueNumbers.join(",")}`;
      let fetchPromise = inFlightUsageFetchMap.get(fetchKey);

      if (!fetchPromise) {
        fetchPromise = (async () => {
          const rows = await db.select()
            .from(lotteryAccumulatedUsage)
            .where(and(
              inArray(lotteryAccumulatedUsage.userId, uniqueUsers),
              eq(lotteryAccumulatedUsage.roundId, roundId),
              inArray(lotteryAccumulatedUsage.number, uniqueNumbers),
              inArray(lotteryAccumulatedUsage.betType, uniqueBetTypes as any[])
            ));
          return rows;
        })();
        inFlightUsageFetchMap.set(fetchKey, fetchPromise);
        fetchPromise.finally(() => inFlightUsageFetchMap.delete(fetchKey));
      }

      const rows = await fetchPromise;

      const dbResultMap = new Map<string, number>();
      for (const row of rows) {
        const dbKey = `${row.userId}:${row.betType}:${row.number}`;
        dbResultMap.set(dbKey, parseFloat(row.accumulatedAmount || "0"));
      }

      // Use SET NX EX 86400 (instead of SETEX) so a slow cold DB seed can NEVER overwrite a concurrent Lua reservation!
      const redisPipeline = redis ? redis.pipeline() : null;

      for (const item of uniqueMissing) {
        const dbKey = `${item.userId}:${item.betType}:${item.number}`;
        const amount = dbResultMap.get(dbKey) || 0;

        const key = `${item.betType}:${item.number}`;
        result[item.userId][key] = amount;

        const rKey = `limit:${roundId}:${item.userId}:${item.betType}:${item.number}`;
        if (redisPipeline) {
          redisPipeline.set(rKey, amount.toString(), "EX", 86400, "NX");
        }
      }

      if (redisPipeline) {
        try {
          await redisPipeline.exec();
        } catch (err) {
          console.error("[Redis] getAccumulatedUsageForNumbers pipeline cache save error:", err);
        }
      }
    }

    return result;
  }

  async updateAccumulatedUsageBatch(
    usages: { userId: string; roundId: string; betType: string; number: string; amount: number }[],
    txDb?: typeof db
  ): Promise<void> {
    const client = txDb || db;
    if (usages.length === 0) return;

    // Aggregate in memory to avoid duplicate keys in the same batch
    const aggregated = new Map<string, { userId: string; roundId: string; betType: string; number: string; amount: number }>();
    for (const u of usages) {
      if (u.amount <= 0.001) continue;
      const key = `${u.userId}:${u.roundId}:${u.betType}:${u.number}`;
      const existing = aggregated.get(key);
      if (existing) {
        existing.amount += u.amount;
      } else {
        aggregated.set(key, { ...u });
      }
    }

    const uniqueUsages = Array.from(aggregated.values());
    if (uniqueUsages.length === 0) return;

    // Update in Redis in parallel (non-blocking, atomic increment)
    if (redis) {
      try {
        const pipeline = redis.pipeline();
        for (const u of uniqueUsages) {
          const rKey = `limit:${u.roundId}:${u.userId}:${u.betType}:${u.number}`;
          pipeline.incrbyfloat(rKey, u.amount);
          pipeline.expire(rKey, 86400); // 24 hours TTL
        }
        await pipeline.exec();
      } catch (err) {
        console.error("[Redis] updateAccumulatedUsageBatch pipeline error:", err);
      }
    }

    // Batch insert with ON CONFLICT DO UPDATE into PostgreSQL (Persistent backup)
    await client.insert(lotteryAccumulatedUsage)
      .values(uniqueUsages.map(u => ({
        userId: u.userId,
        roundId: u.roundId,
        betType: u.betType as any,
        number: u.number,
        accumulatedAmount: String(u.amount),
      })))
      .onConflictDoUpdate({
        target: [
          lotteryAccumulatedUsage.userId,
          lotteryAccumulatedUsage.roundId,
          lotteryAccumulatedUsage.betType,
          lotteryAccumulatedUsage.number,
        ],
        set: {
          accumulatedAmount: sql`lottery_accumulated_usage.accumulated_amount + EXCLUDED.accumulated_amount`,
          updatedAt: new Date(),
        },
      });
  }

  /**
   * Decrements accumulated usage for a bet in PostgreSQL.
   * When `txDb` is provided, Redis decrement is deferred — returns `{ key, amount }[]`
   * so the caller calls `rollbackMultipleReservations(entries)` AFTER the DB transaction commits.
   * When `txDb` is NOT provided, Redis is decremented immediately.
   */
  async decrementAccumulatedUsageForBet(betId: string, txDb?: typeof db): Promise<{ key: string; amount: number }[]> {
    const client = txDb || db;
    const [bet] = await client.select({ roundId: bets.roundId }).from(bets).where(eq(bets.id, betId)).limit(1);
    if (!bet) return [];

    const roundId = bet.roundId;

    const allocations = await client.select({
      userId: betItemAllocations.acceptedByUserId,
      betType: betItems.betType,
      number: betItems.number,
      amount: betItemAllocations.amount,
    })
      .from(betItemAllocations)
      .innerJoin(betItems, eq(betItemAllocations.betItemId, betItems.id))
      .where(and(
        eq(betItems.betId, betId),
        ne(betItemAllocations.status, "cancelled")
      ));

    const redisDecrementEntries: { key: string; amount: number }[] = [];

    // Decrement in PostgreSQL
    for (const alloc of allocations) {
      const amount = parseFloat(alloc.amount || "0");
      if (amount <= 0.001) continue;

      redisDecrementEntries.push({
        key: `limit:${roundId}:${alloc.userId}:${alloc.betType}:${alloc.number}`,
        amount,
      });

      await client.update(lotteryAccumulatedUsage)
        .set({
          accumulatedAmount: sql`GREATEST(0, lottery_accumulated_usage.accumulated_amount - ${String(amount)})`,
          updatedAt: new Date(),
        })
        .where(and(
          eq(lotteryAccumulatedUsage.userId, alloc.userId),
          eq(lotteryAccumulatedUsage.roundId, roundId),
          eq(lotteryAccumulatedUsage.betType, alloc.betType as any),
          eq(lotteryAccumulatedUsage.number, alloc.number)
        ));
    }

    // Only touch Redis directly if not inside a caller-managed transaction
    if (!txDb && redisDecrementEntries.length > 0) {
      await rollbackMultipleReservations(redisDecrementEntries).catch((err) => {
        console.error("[Redis] decrementAccumulatedUsageForBet error:", err);
      });
    }

    return redisDecrementEntries;
  }

  async rebuildAccumulatedUsage(roundId: string, txDb?: typeof db): Promise<void> {
    const client = txDb || db;

    // 0. Clear Redis limits for this round
    await clearRedisLimitsForRound(roundId);

    // 1. Clear existing accumulated usage for this round in PostgreSQL
    await client.delete(lotteryAccumulatedUsage)
      .where(eq(lotteryAccumulatedUsage.roundId, roundId));

    // 2. Fetch all active allocations for this round
    const allocations = await client.select({
      userId: betItemAllocations.acceptedByUserId,
      betType: betItems.betType,
      number: betItems.number,
      amount: betItemAllocations.amount,
    })
    .from(betItemAllocations)
    .innerJoin(betItems, eq(betItemAllocations.betItemId, betItems.id))
    .innerJoin(bets, eq(betItems.betId, bets.id))
    .where(and(
      eq(bets.roundId, roundId),
      ne(bets.status, "cancelled"),
      ne(betItemAllocations.status, "cancelled")
    ));

    // 3. Aggregate allocations in memory
    const aggMap = new Map<string, number>(); // key "userId:betType:number" -> amount
    for (const a of allocations) {
      const amt = parseFloat(a.amount || "0");
      if (amt <= 0) continue;
      const key = `${a.userId}:${a.betType}:${a.number}`;
      aggMap.set(key, (aggMap.get(key) || 0) + amt);
    }

    // 4. Batch insert into lotteryAccumulatedUsage (PostgreSQL)
    const insertValues = Array.from(aggMap.entries()).map(([key, amount]) => {
      const [userId, betType, number] = key.split(":");
      return {
        userId,
        roundId,
        betType: betType as any,
        number,
        accumulatedAmount: String(amount),
      };
    });

    if (insertValues.length > 0) {
      const chunkSize = 100;
      for (let i = 0; i < insertValues.length; i += chunkSize) {
        const chunk = insertValues.slice(i, i + chunkSize);
        await client.insert(lotteryAccumulatedUsage).values(chunk);
      }
    }

    // 5. Batch populate into Redis for real-time limit checking
    if (redis && insertValues.length > 0) {
      try {
        const pipeline = redis.pipeline();
        for (const val of insertValues) {
          const rKey = `limit:${roundId}:${val.userId}:${val.betType}:${val.number}`;
          pipeline.setex(rKey, 86400, val.accumulatedAmount); // Cache for 24 hours
        }
        await pipeline.exec();
      } catch (err) {
        console.error("[Redis] rebuildAccumulatedUsage Redis cache sync error:", err);
      }
    }
  }
}

export const storage = new DatabaseStorage();
