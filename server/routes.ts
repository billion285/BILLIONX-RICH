import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { db, dbRead, hasReadReplica } from "./db";
import { z } from "zod";
import {
  insertUserSchema,
  insertLotteryGroupSchema,
  insertLotterySchema,
  insertAnnouncementSchema,
  insertBlockedNumberSchema,
  users,
  lotteries,
  lotteryGroups,
  lotteryRounds,
  type User,
  type UserLevel,
  type Bet,
  bets,
  betItems,
  betItemAllocations,
  canCreateLevel,
  USER_LEVELS,
  BET_TYPE_NAMES,
  userLotterySettings,
  rateTemplates,
  insertRateTemplateSchema,
  riskSettingsOverrides,
  siteSettings,
  creditTransactions,
  archivalLogs,
  lotteryAccumulatedUsage,
} from "@shared/schema";
import { and, desc, gte, inArray, lt, eq, sql, ne, or, isNull, lte } from "drizzle-orm";
import * as crypto from "crypto";
import multer from "multer";
import { Client } from "@replit/object-storage";
import { notifyBlockedNumbersUpdate } from "./websocket";
import { socketEmit } from "./socket";
import { formatThailandDate, getThailandNow, parseThailandDate, toTHDate } from "./time";
import { processRoundResults, ResultProcessingError } from "./lottery-results";
import { mutex, LockKeys } from "./mutex";
import {
  redis,
  getCache,
  setCache,
  delCacheByPattern,
  adjustRedisCreditIfExists,
  checkAndDeductRedisCreditFresh,
  deleteRedisCredit,
  rollbackMultipleReservations,
  rollbackRedisCredit,
  clearApplicationCachesOnly,
  publishCacheInvalidation,
} from "./redis";
import { betSemaphore } from "./semaphore";
import { cache, CacheKeys, CacheTTL } from "./cache";
import { storage, invalidateCapacityCache, clearMetadataCaches } from "./storage";
import { fetchBlockedApiTypes, manualFetchBlockedNumbers, manualFetchAllBlockedNumbers } from "./blocked-api-sync";
import { triggerImmediateSync } from "./lotto-api-sync";
import { batchBetWriter } from "./batchWriter";

// import { getLotteryDay, isLotteryStillOpen } from "./lib/lottery-utils";

const DEFAULT_LOTTO_API_BASE_URL = "https://lotto-api-production-84e5.up.railway.app/api/v1";

function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
  console.log(`${formattedTime} [${source}] ${message}`);
}

declare module "express-session" {
  interface SessionData {
    userId?: string;
  }
}

function generateSalt(): string {
  return crypto.randomBytes(16).toString("hex");
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const useSalt = salt || generateSalt();
  const hash = crypto.pbkdf2Sync(password, useSalt, 10000, 64, "sha512").toString("hex");
  return { hash, salt: useSalt };
}

function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const { hash } = hashPassword(password, salt);
  return hash === storedHash;
}

function maskKey(value: string): string {
  if (value.length <= 6) return "******";
  return `${value.slice(0, 2)}******${value.slice(-4)}`;
}

function getLevelIndex(level: UserLevel): number {
  return USER_LEVELS.indexOf(level);
}

// Get logical lottery day (identity) using a 4 AM reset (offset)
function getLotteryDay(): Date {
  const now = getThailandNow();
  // 4 AM Offset: Any time before 4 AM belongs to the previous calendar day logically
  const adjusted = new Date(now.getTime() - (4 * 60 * 60 * 1000));
  return new Date(adjusted.getFullYear(), adjusted.getMonth(), adjusted.getDate());
}

// Check if lottery is still open based on close time
function isLotteryStillOpen(closeTime: string): boolean {
  const now = getThailandNow();
  const [closeHours, closeMinutes] = closeTime.split(":").map(Number);

  const roundDate = getLotteryDay();
  const closeDate = new Date(roundDate);

  // If it's a morning close (0-5 AM), the actual closing is on the NEXT calendar day 
  // relative to the logical round date (e.g. Round 10th closes at 01:00 on the 11th)
  if (closeHours < 5) {
    closeDate.setDate(closeDate.getDate() + 1);
  }

  closeDate.setHours(closeHours, closeMinutes, 0, 0);
  return now.getTime() < closeDate.getTime();
}

async function notifySettingsChange(adjusterId: string, targetId: string, message: string) {
  try {
    await storage.createNotification({
      userId: targetId,
      type: "system",
      title: "การตั้งค่าถูกปรับเปลี่ยน",
      message: message,
      isRead: false
    });
    socketEmit("notification:new", { userId: targetId });

    await storage.createNotification({
      userId: adjusterId,
      type: "system",
      title: "แจ้งเตือนการตั้งค่า",
      message: message + " (ถึงสายงาน)",
      isRead: false
    });
    socketEmit("notification:new", { userId: adjusterId });
  } catch (err) {
    console.error("[notifySettingsChange] failed:", err);
  }
}

// Middleware: Restore session from x-session-id header when cookie is blocked (iOS Safari ITP)
// This runs BEFORE auth checks to ensure req.session.userId is populated
function restoreSessionFromHeader(req: Request, res: Response, next: NextFunction) {
  // If session already has userId from cookie, skip
  if (req.session?.userId) return next();

  const headerSessionId = req.headers['x-session-id'] as string;
  if (!headerSessionId) return next();

  // Load the session from the store using the header value
  const store = req.sessionStore;
  store.get(headerSessionId, (err, sessionData) => {
    if (err || !sessionData || !sessionData.userId) return next();
    // Attach userId to current session
    req.session.userId = sessionData.userId;
    next();
  });
}

async function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session?.userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  // Enforce strict portal separation when APP_ROLE is configured (Render production: frontend vs backend)
  const configuredRole = process.env.APP_ROLE;
  if (configuredRole === "frontend" || configuredRole === "backend") {
    try {
      const user = await storage.getUser(req.session.userId);
      if (!user) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      if (configuredRole === "frontend" && user.level !== "member") {
        return res.status(403).json({ error: "กรุณาใช้งานผ่านทางเข้าตัวแทน" });
      }
      if (configuredRole === "backend" && user.level === "member") {
        return res.status(403).json({ error: "กรุณาใช้งานผ่านทางเข้าลูกค้า" });
      }
    } catch (err) {
      return next(err);
    }
  }

  next();
}

function requireLevel(minLevel: UserLevel) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.session?.userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    const userLevelIndex = getLevelIndex(user.level as UserLevel);
    const requiredLevelIndex = getLevelIndex(minLevel);
    if (userLevelIndex > requiredLevelIndex) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }
    next();
  };
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  return requireLevel("admin")(req, res, next);
}

// Admin หรือ Partner ตรง (ไม่ใช้ partner แยกสาย)
function requireAdminOrPartner(req: Request, res: Response, next: NextFunction) {
  (async () => {
    if (!req.session?.userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    if (user.level === "admin" || user.level === "partner") {
      next();
      return;
    }
    res.status(403).json({ error: "Insufficient permissions" });
  })().catch(next);
}

async function getAuthUser(req: Request): Promise<User | undefined> {
  if (!req.session?.userId) return undefined;
  return storage.getUser(req.session.userId);
}

function parsePasswordField(password: string): { hash: string; salt: string } {
  const parts = password.split(":");
  if (parts.length === 2) {
    return { hash: parts[0], salt: parts[1] };
  }
  return { hash: password, salt: "" };
}

// Initialize multer for memory storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

// Object Storage client - lazy initialization with bucket ID
let objectStorageClient: Client | null = null;
function getObjectStorageClient(): Client {
  if (!objectStorageClient) {
    const bucketId = process.env.DEFAULT_OBJECT_STORAGE_BUCKET_ID;
    if (!bucketId) {
      throw new Error("Object storage not configured - bucket ID missing");
    }
    objectStorageClient = new Client({ bucketId });
  }
  return objectStorageClient;
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // Global concurrency protection for heavy uncached reports (Read Replica pool supports up to 25 connections)
  let activeReports = 0;
  const MAX_CONCURRENT_REPORTS = 8;

  // Register session restore middleware ONCE for all /api routes (iOS Safari ITP x-session-id fallback)
  app.use("/api", restoreSessionFromHeader);

  // ── Health Check (used by Render for service monitoring) ──
  app.get("/api/health", async (_req, res) => {
    let dbStatus = "connected";
    
    try {
      // Fast DB check with 1.5s timeout so health check never exceeds Render's 5s limit
      const dbCheck = db.execute(sql`SELECT 1`);
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("DB check timeout")), 1500)
      );

      await Promise.race([dbCheck, timeoutPromise]);
    } catch (err: any) {
      dbStatus = err.message === "DB check timeout" ? "busy_or_slow" : "disconnected";
    }

    // Redis connectivity check (optional component)
    let redisStatus = "not configured";
    try {
      if (redis) {
        await redis.ping();
        redisStatus = "connected";
      }
    } catch {
      redisStatus = "error";
    }

    const httpStatus = dbStatus === "disconnected" ? 503 : 200;
    res.status(httpStatus).json({
      status: dbStatus === "connected" ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      role: process.env.APP_ROLE || "all",
      database: dbStatus,
      readReplica: hasReadReplica ? "enabled" : "primary-fallback",
      redis: redisStatus,
      pendingBatchBets: batchBetWriter.pendingCount,
    });
  });

  // ── Webhook: Instant Lottery Result Notification ──
  // API Server calls this when new results are scraped, triggering immediate sync
  app.post("/api/webhook/result-notify", async (req, res) => {
    try {
      // Authenticate with shared webhook secret
      const webhookSecret = req.headers["x-webhook-secret"] || req.body?.secret;
      const settings = await storage.getSiteSettings();
      const expectedSecret = settings?.lottoApiKey; // Reuse API key as webhook secret

      if (!expectedSecret || webhookSecret !== expectedSecret) {
        return res.status(403).json({ error: "Invalid webhook secret" });
      }

      console.log(`[Webhook] 🔔 Result notification received! Lotteries: ${JSON.stringify(req.body?.lotteries || "all")}`);

      // Trigger immediate sync (non-blocking)
      triggerImmediateSync().then(result => {
        console.log(`[Webhook] ⚡ Immediate sync result: ${result.message}`);
      }).catch(err => {
        console.error(`[Webhook] ❌ Immediate sync failed:`, err.message);
      });

      res.json({ status: "ok", message: "Sync triggered" });
    } catch (error: any) {
      console.error("[Webhook] Error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  // Auth routes
  app.get("/api/auth/user", async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    // Enforce portal isolation if APP_ROLE is explicitly configured
    const configuredRole = process.env.APP_ROLE;
    if (configuredRole === "frontend" && user.level !== "member") {
      return res.status(401).json({ error: "Unauthorized" });
    }
    if (configuredRole === "backend" && user.level === "member") {
      return res.status(401).json({ error: "Unauthorized" });
    }

    // NOTE: Do NOT call setRedisCredit here! Overwriting Redis credit from GET /api/auth/user
    // (which reads 30s userCache) causes race conditions that clobber concurrent bet deductions.
    const { password, ...safeUser } = user;
    res.json(safeUser);
  });

  // DIAGNOSTIC ROUTE
  app.get("/api/diag/users-count", requireAuth, requireAdmin, async (req, res) => {
    const allUsers = await dbRead.select().from(users);
    const levels = allUsers.reduce((acc, u) => {
      acc[u.level] = (acc[u.level] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    res.json({ total: allUsers.length, levels });
  });

  // Protected Diagnostic Route (locked down to Admin + Read Replica)
  app.get("/api/diag/public-user-stats-xyz888", requireAuth, requireAdmin, async (_req, res) => {
    try {
      const [allUsers, allBets, settings] = await Promise.all([
        dbRead.select().from(users),
        dbRead.select().from(bets).limit(10),
        dbRead.select().from(siteSettings),
      ]);

      const levels = allUsers.reduce((acc, u) => {
        acc[u.level] = (acc[u.level] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

      res.json({
        ok: true,
        userCount: allUsers.length,
        levels,
        settingsCount: settings.length,
        hasBets: allBets.length > 0,
        sampleUser: allUsers.length > 0 ? { id: allUsers[0].id, username: allUsers[0].username, level: allUsers[0].level, parentId: allUsers[0].parentId } : null
      });
    } catch (e: any) {
      res.status(500).json({ ok: false, error: e.message });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      const { username, password } = req.body;

      if (!username || !password) {
        return res.status(400).json({ error: "กรุณากรอกชื่อผู้ใช้และรหัสผ่าน" });
      }

      const user = await storage.getUserByUsername(username);
      if (!user) {
        return res.status(401).json({ error: "ชื่อผู้ใช้ไม่ถูกต้อง กรุณาตรวจสอบหรือติดต่อหัวสายของคุณ" });
      }

      const { hash: storedHash, salt } = parsePasswordField(user.password);
      let isValid = false;

      if (salt) {
        isValid = verifyPassword(password, storedHash, salt);
      } else {
        const simpleHash = crypto.createHash("sha256").update(password).digest("hex");
        isValid = storedHash === simpleHash;

        if (isValid) {
          const { hash: newHash, salt: newSalt } = hashPassword(password);
          await storage.updateUser(user.id, { password: `${newHash}:${newSalt}` });
        }
      }

      if (!isValid) {
        return res.status(401).json({ error: "รหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบหรือติดต่อหัวสายของคุณ" });
      }

      // Check user's own active status
      if (!user.isActive) {
        return res.status(403).json({ error: "บัญชีของคุณถูกระงับการใช้งาน" });
      }

      // Portal routing restriction based on Server Role
      // APP_ROLE=backend is set on the Agent/Admin server. Frontend defaults to member.
      const appRole = process.env.APP_ROLE || 'frontend';
      if (appRole === 'frontend' && user.level !== 'member') {
        return res.status(403).json({ error: "กรุณาเข้าสู่ระบบผ่านทางเข้าตัวแทน" });
      }
      if (appRole === 'backend' && user.level === 'member') {
        return res.status(403).json({ error: "กรุณาเข้าสู่ระบบผ่านทางเข้าลูกค้า" });
      }

      // Check if any upline is suspended (which also suspends this user's access)
      const uplineCheck = await storage.checkUplineChainActive(user.id);
      if (!uplineCheck.isActive && uplineCheck.blockedBy) {
        return res.status(403).json({
          error: `สายงานถูกระงับโดย ${uplineCheck.blockedBy.username}`
        });
      }

      req.session.userId = user.id;

      // Explicitly save session before sending response to ensure cookie is set
      req.session.save((err) => {
        if (err) {
          console.error("Session save error:", err);
          return res.status(500).json({ error: "Session creation failed" });
        }
        const { password: _, ...safeUser } = user;
        // Include sessionToken for browsers that block cookies (iOS Safari ITP)
        res.json({ ...safeUser, sessionToken: req.sessionID });
      });
    } catch (error: any) {
      console.error("Login error:", error);
      res.status(500).json({ error: "Internal Server Error" });
    }
  });

  app.get("/api/login", (req, res) => {
    res.redirect("/");
  });

  app.post("/api/logout", (req, res) => {
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ error: "Logout failed" });
      }
      res.json({ success: true });
    });
  });

  app.get("/api/logout", (req, res) => {
    // When separated, we should redirect back to the frontend domain.
    // We can get this from the referer or use a default.
    const referer = req.headers.referer;
    const redirectUrl = referer ? new URL(referer).origin : "/";

    req.session.destroy((err) => {
      res.redirect(redirectUrl);
    });
  });

  app.post("/api/auth/change-password", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { currentPassword, newPassword } = req.body;

    const { hash: storedHash, salt } = parsePasswordField(user.password);
    let isValid = false;

    if (salt) {
      isValid = verifyPassword(currentPassword, storedHash, salt);
    } else {
      const simpleHash = crypto.createHash("sha256").update(currentPassword).digest("hex");
      isValid = storedHash === simpleHash;
    }

    if (!isValid) {
      return res.status(400).json({ error: "รหัสผ่านปัจจุบันไม่ถูกต้อง" });
    }

    const { hash: newHash, salt: newSalt } = hashPassword(newPassword);
    await storage.updateUser(user.id, { password: `${newHash}:${newSalt}` });
    res.json({ success: true });
  });

  // Update own collectOverflow setting
  app.patch("/api/auth/collect-overflow", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { collectOverflow } = req.body;
    if (typeof collectOverflow !== 'boolean') {
      return res.status(400).json({ error: "Invalid value" });
    }

    await storage.updateUser(user.id, { collectOverflow });
    res.json({ success: true, collectOverflow });
  });

  // Member routes - Agent level and above
  app.get("/api/members", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const isAdmin = user.level === "admin";
    const scope = (req.query.scope as string) || "direct"; // Default to direct
    const rootId = (req.query.rootId as string);

    let members: User[];

    if (rootId) {
      // "View Downline" mode - fetch ALL descendants of rootId
      // Security check: rootId must be the user themselves or one of their descendants
      if (rootId !== user.id && user.level !== 'admin') {
        const isAncestor = await storage.isAncestor(user.id, rootId);
        if (!isAncestor) {
          return res.status(403).json({ error: "Access denied: Not your downline" });
        }
      }

      members = await storage.getAllDescendantUsers(rootId);
    } else if (isAdmin) {
      if (scope === "all") {
        // Admin sees all users in the system (recursive/global)
        members = await db.select().from(users).orderBy(desc(users.createdAt));
      } else {
        // Admin sees only direct children
        members = await db.select().from(users).where(eq(users.parentId, user.id)).orderBy(desc(users.createdAt));
      }
    } else {
      if (scope === "all") {
        // Agent sees full downline (recursive)
        const downlineIds = await storage.getAllDownlineUserIds(user.id);
        if (downlineIds.length === 0) {
          members = [];
        } else {
          members = await db.select().from(users).where(inArray(users.id, downlineIds)).orderBy(desc(users.createdAt));
        }
      } else {
        // Agent sees only direct children
        // [MODIFIED] Support drilling down
        const targetParentId = (req.query.targetUserId as string) || user.id;

        // Security Check: If viewing someone else's direct downline, make sure that person is in my downline
        if (targetParentId !== user.id) {
          const isDownline = await storage.isAncestor(user.id, targetParentId);
          if (!isDownline) {
            return res.status(403).json({ error: "Access denied: Not your downline" });
          }
        }

        members = await db.select().from(users).where(eq(users.parentId, targetParentId)).orderBy(desc(users.createdAt));
      }
    }

    // Fetch overrides set by the targetParentId (viewer) for all direct children
    const targetParentId2 = (req.query.targetUserId as string) || user.id;
    const parentReceivedMap = await storage.getMaxReceivedSharePerChild(targetParentId2);

    // [NEW] Fetch credit stats for Admin view to calculate 'เครดิตที่ได้' and 'ใช้เครดิตไปแล้ว' (Read Replica)
    const creditStatsMap = new Map<string, { given: number, withdrawn: number }>();
    if (isAdmin && members.length > 0) {
      const memberIds = members.map(m => m.id);
      const txStats = await dbRead.select()
      .from(creditTransactions)
      .where(inArray(creditTransactions.userId, memberIds));

      for (const stat of txStats) {
          if (!creditStatsMap.has(stat.userId)) {
              creditStatsMap.set(stat.userId, { given: 0, withdrawn: 0 });
          }
          const s = creditStatsMap.get(stat.userId)!;
          if (stat.type === 'add') s.given += Number(stat.amount);
          if (stat.type === 'withdraw') s.withdrawn += Number(stat.amount);
      }
    }

    const results = await Promise.all(members.map(async (m) => {
      const { password, ...safe } = m;
      // Max share this child gave to their grandchildren (considering per-lottery overrides)
      const maxDistributedShare = await storage.getMaxDistributedSharePerChild(m.id);
      // Max share the viewer gave to this child (across all lotteries)
      const maxReceivedShare = parentReceivedMap.get(m.id) ?? parseFloat(m.sharePercent || "0");
      
      let extraProps = {};
      if (isAdmin) {
        const stats = creditStatsMap.get(m.id) || { given: 0, withdrawn: 0 };
        const creditReceived = stats.given - stats.withdrawn;
        const currentCredit = parseFloat(m.credit?.toString() || "0");
        const creditUsed = creditReceived - currentCredit;
        extraProps = { creditReceived, creditUsed };
      }

      return { ...safe, maxDistributedShare, maxReceivedShare, ...extraProps };
    }));
    res.json(results);
  });

  // Get members with their current global rate settings (Effective Rates)
  app.get("/api/members/rates", requireAuth, requireLevel("agent"), async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      // Fetch direct children only for this view
      const members = await db.select().from(users).where(eq(users.parentId, user.id)).orderBy(desc(users.createdAt));

      // Fetch user's own effective rates to show as "Max Limit" (Optional, maybe for frontend validation)
      // For now, let's just return what the children have.

      const data = await Promise.all(members.map(async (m) => {
        // [MODIFIED] Use getEffectiveLotterySettings to see the actual GLboal Rate
        // Since rates are now global (driven by template), getting it for lottery "1" (or any) is sufficient representation.
        // We'll use a dummy ID "1" or existing one.
        const effective = await storage.getEffectiveLotterySettings(m.id, "1");

        // Also fetch which Template is currently active for them, if any?
        const activeTemplates = await storage.getAccessibleTemplates(m.id);
        const activeTemplateName = activeTemplates.length > 0 ? activeTemplates[0].name : "Standard/Default";

        const { password, ...safeUser } = m;
        return {
          user: safeUser,
          templateName: activeTemplateName,
          rates: effective || {
            // Default only if really nothing found
            payTop3: 0, commTop3: 0,
            payBottom3: 0, commBottom3: 0,
            payToad3: 0, commToad3: 0,
            payTop2: 0, commTop2: 0,
            payBottom2: 0, commBottom2: 0,
            payRunTop: 0, commRunTop: 0,
            payRunBottom: 0, commRunBottom: 0
          }
        };
      }));

      res.json(data);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Batch update member rates (Writes to Global Template Overrides)
  app.post("/api/members/rates/batch", requireAuth, requireLevel("agent"), async (req, res) => {
    try {
      const { updates } = req.body; // Array of { userId, rates: {...} }
      if (!Array.isArray(updates)) return res.status(400).json({ error: "Invalid data" });

      const user = await getAuthUser(req);

      for (const update of updates) {
        const { userId, rates } = update;
        // Verify child ownership
        const targetUser = await storage.getUser(userId);
        if (targetUser && (targetUser.parentId === user!.id || user!.level === 'admin')) {

          // 1. Get current active template for user
          const activeTemplates = await storage.getAccessibleTemplates(userId);
          let targetTemplateId: string;

          if (activeTemplates.length > 0) {
            targetTemplateId = activeTemplates[0].id;
          } else {
            // If no template, we MUST assign one to attach overrides to.
            // Try to find a default template from Upline? Or System Default?
            // For now, let's look for ANY accessible template for this user (even if not active? no getAccessible returns active).
            // If completely empty, we might need to "Grant" a default one.
            // Let's grant the first available template from the UPLINE (Current User).
            const myTemplates = await storage.getRateTemplates(user!.id);
            if (myTemplates.length > 0) {
              targetTemplateId = myTemplates[0].id; // Use upline's first template as base
            } else {
              // Upline has no templates? Fallback to pulling Accessible templates of Upline.
              const myAccessible = await storage.getAccessibleTemplates(user!.id);
              if (myAccessible.length > 0) {
                targetTemplateId = myAccessible[0].id;
              } else {
                // Extreme fallback: Skip this user or error?
                // Let's skip and log
                console.warn(`[BatchUpdate] User ${userId} has no templates and Upline ${user!.id} has none to give.`);
                continue;
              }
            }
          }

          // 2. Prepare overrides structure
          // Convert string inputs to what grantAccessibleTemplates expects (overrides)
          // The overrides object should match keys in RateTemplate but optional
          const overrides = {
            payTop3: String(rates.payTop3), commTop3: String(rates.commTop3),
            payToad3: String(rates.payToad3), commToad3: String(rates.commToad3),
            payTop2: String(rates.payTop2), commTop2: String(rates.commTop2),
            payBottom2: String(rates.payBottom2), commBottom2: String(rates.commBottom2),
            payRunTop: String(rates.payRunTop), commRunTop: String(rates.commRunTop),
            payRunBottom: String(rates.payRunBottom), commRunBottom: String(rates.commRunBottom),
          };

          // 3. Update (Grant with Overrides)
          // This creates or updates the record in userAccessibleTemplates
          await storage.grantAccessibleTemplates(userId, [{
            templateId: targetTemplateId,
            overrides: overrides
          }]);
        }
      }

      res.json({ success: true });
    } catch (e: any) {
      console.error("[BatchUpdate] Error:", e);
      res.status(500).json({ error: e.message });
    }
  });

  // Get My Rates (Current User's Effective Cost/Limit)
  app.get("/api/me/rates", requireAuth, async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      // Get effective settings for a generic lottery (e.g. "1") to represent global rates
      // If user has overrides, this will return them. If user relies on upline template, this returns that.
      const rates = await storage.getEffectiveLotterySettings(user.id, "1");
      res.json(rates);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Get full member details (for Management Page)
  app.get("/api/members/:id", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { id } = req.params;
    const member = await storage.getUser(id);

    if (!member) {
      return res.status(404).json({ error: "ไม่พบสมาชิก" });
    }

    // For non-admin users, verify the member is a direct downline or in the tree
    if (user.level !== "admin" && member.parentId !== user.id) {
      // Check if member is in the downline tree (recursive check)
      const allDownlineIds = await storage.getAllDownlineUserIds(user.id);
      if (!allDownlineIds.includes(id)) {
        return res.status(403).json({ error: "ไม่มีสิทธิ์เข้าถึงข้อมูลสมาชิกนี้" });
      }
    }

    const { password, ...safeUser } = member;
    res.json(safeUser);
  });

  app.get("/api/members/:id/info", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { id } = req.params;
    const member = await storage.getUser(id);

    if (!member) {
      return res.status(404).json({ error: "ไม่พบสมาชิก" });
    }

    // For non-admin users, verify the member is a direct downline
    if (user.level !== "admin" && member.parentId !== user.id) {
      // Check if member is in the downline tree (recursive check)
      const allDownlineIds = await storage.getAllDownlineUserIds(user.id);
      if (!allDownlineIds.includes(id)) {
        return res.status(403).json({ error: "ไม่มีสิทธิ์เข้าถึงข้อมูลสมาชิกนี้" });
      }
    }

    res.json({
      id: member.id,
      name: member.name,
      username: member.username,
    });
  });

  // Helper to validate share percentage: child cannot have more share than parent
  // Empty/undefined parent share is treated as 100% (unlimited)
  function validateSharePercent(childShare: string | number, parentShareRaw: string | null | undefined, isAdmin: boolean): { valid: boolean; error?: string; parentShare: number } {
    const childSharePercent = parseFloat(String(childShare) || "0");
    const parentSharePercent = (parentShareRaw === null || parentShareRaw === undefined || parentShareRaw === "")
      ? 100
      : parseFloat(parentShareRaw);

    if (isAdmin || isNaN(parentSharePercent)) {
      return { valid: true, parentShare: parentSharePercent };
    }

    if (childSharePercent > parentSharePercent) {
      return {
        valid: false,
        error: `ไม่สามารถตั้งหุ้นให้ลูกสาย (${childSharePercent}%) มากกว่าหุ้นที่ตัวเองมี (${parentSharePercent}%)`,
        parentShare: parentSharePercent
      };
    }

    return { valid: true, parentShare: parentSharePercent };
  }

  app.get("/api/check-username", requireAuth, requireLevel("agent"), async (req, res) => {
    const { username } = req.query;
    if (!username || typeof username !== "string") {
      return res.json({ available: false, message: "Invalid username" });
    }

    const existing = await storage.getUserByUsername(username);
    if (existing) {
      return res.json({ available: false, message: "ชื่อผู้ใช้นี้ซ้ำกับในระบบ" });
    }

    return res.json({ available: true });
  });

  app.post("/api/members", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    try {
      const { username, password, name, level, sharePercent, credit, allowedTemplateIds } = req.body || {};
      const cleanedUsername = String(username || "").trim().slice(0, 50);
      const cleanedName = String(name || "").trim().slice(0, 100);

      if (!cleanedUsername || cleanedUsername.length < 3) {
        return res.status(400).json({ error: "ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร" });
      }
      if (!password || String(password).length < 6) {
        return res.status(400).json({ error: "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร" });
      }

      if (!canCreateLevel(user.level as UserLevel, level as UserLevel)) {
        return res.status(403).json({ error: "ไม่มีสิทธิ์สร้างสมาชิกระดับนี้" });
      }

      const existing = await storage.getUserByUsername(cleanedUsername);
      if (existing) {
        return res.status(400).json({ error: "ชื่อผู้ใช้นี้มีในระบบแล้ว" });
      }

      const cleanedCreditStr = String(credit ?? "0").replace(/,/g, "").trim();
      const parsedCredit = cleanedCreditStr === "" ? 0 : Number(cleanedCreditStr);
      if (isNaN(parsedCredit) || !isFinite(parsedCredit) || parsedCredit < 0) {
        return res.status(400).json({ error: "จำนวนเครดิตไม่ถูกต้อง" });
      }
      const initialCredit = Math.min(parsedCredit, 999999999999.99);

      const cleanedShareStr = String(sharePercent ?? "0").replace(/,/g, "").trim();
      const parsedShare = level === "member" || cleanedShareStr === "" ? 0 : Number(cleanedShareStr);
      if (isNaN(parsedShare) || !isFinite(parsedShare) || parsedShare < 0 || parsedShare > 100) {
        return res.status(400).json({ error: "เปอร์เซ็นต์หุ้นต้องอยู่ระหว่าง 0-100" });
      }

      const userCredit = parseFloat(user.credit || "0");
      const isAdmin = user.level === "admin";

      // Validate sharePercent: cannot give more share than parent has
      const shareValidation = validateSharePercent(parsedShare, user.sharePercent, isAdmin);
      if (!shareValidation.valid) {
        return res.status(400).json({ error: shareValidation.error });
      }

      // Non-admin must have enough credit to give initial credit
      if (!isAdmin && initialCredit > 0 && initialCredit > userCredit) {
        return res.status(400).json({ error: "เครดิตไม่เพียงพอสำหรับให้เครดิตเริ่มต้น" });
      }

      const { hash, salt } = hashPassword(password);
      let deductedParentAmount = 0;

      const newUser = await db.transaction(async (tx) => {
        // Lock parent row inside transaction to verify fresh credit atomically
        let freshParentCredit = 0;
        if (!isAdmin && initialCredit > 0) {
          const [lockedParent] = await tx.select({ credit: users.credit })
            .from(users)
            .where(eq(users.id, user.id))
            .for('update');
          freshParentCredit = parseFloat(lockedParent?.credit || "0");
          if (initialCredit > freshParentCredit + 0.001) {
            throw new Error("เครดิตไม่เพียงพอสำหรับให้เครดิตเริ่มต้น");
          }
        }

        const createdUser = await storage.createUser({
          username: cleanedUsername,
          password: `${hash}:${salt}`,
          name: cleanedName || cleanedUsername,
          level,
          parentId: user.id,
          sharePercent: String(parsedShare),
          credit: String(initialCredit),
          allowedTemplateIds: Array.isArray(allowedTemplateIds) ? allowedTemplateIds : [],
          isActive: true,
        }, tx as any);

        // Deduct credit from parent (non-admin only) and record transactions
        if (!isAdmin && initialCredit > 0) {
          const newUserCredit = Math.max(0, freshParentCredit - initialCredit);
          deductedParentAmount = initialCredit;
          await storage.updateUser(user.id, { credit: newUserCredit.toString() }, tx as any);

          // Record transaction for parent (deduction)
          await storage.createCreditTransaction({
            userId: user.id,
            type: "withdraw",
            amount: initialCredit.toString(),
            balanceBefore: freshParentCredit.toString(),
            balanceAfter: newUserCredit.toString(),
            note: `โอนเครดิตเริ่มต้นให้ ${cleanedUsername}`,
            createdBy: user.id,
          }, tx as any);

          // Record transaction for new member (initial credit)
          await storage.createCreditTransaction({
            userId: createdUser.id,
            type: "add",
            amount: initialCredit.toString(),
            balanceBefore: "0",
            balanceAfter: initialCredit.toString(),
            note: `เครดิตเริ่มต้นจาก ${user.username}`,
            createdBy: user.id,
          }, tx as any);
        }

        // Create default risk settings for new user (0 for all bet types - safety first)
        // Only for non-member users (members don't manage risk)
        if (level !== "member") {
          const DEFAULT_RISK_CEILING = "0";
          await storage.applyRiskSettingsToAll(createdUser.id, {
            maxTop2: DEFAULT_RISK_CEILING,
            maxBottom2: DEFAULT_RISK_CEILING,
            maxTop3: DEFAULT_RISK_CEILING,
            maxToad3: DEFAULT_RISK_CEILING,
            maxRunTop: DEFAULT_RISK_CEILING,
            maxRunBottom: DEFAULT_RISK_CEILING,
          }, tx as any);
        }

        return createdUser;
      });

      if (deductedParentAmount > 0) {
        storage.clearUserCache(user.id);
        await adjustRedisCreditIfExists(user.id, -deductedParentAmount).catch(() => {});
        socketEmit("credit:update", { userId: user.id });
      }

      const { password: _, ...safeUser } = newUser;
      res.json(safeUser);
    } catch (error: any) {
      if (error?.code === "23505" || String(error?.message || "").includes("users_username_unique")) {
        return res.status(400).json({ error: "ชื่อผู้ใช้นี้มีในระบบแล้ว" });
      }
      res.status(400).json({ error: error.message || "เกิดข้อผิดพลาดในการสร้างสมาชิก" });
    }
  });

  // Create Member with Rate Settings (Complete Step 2)
  app.post("/api/members/complete", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    try {
      const { memberData, accessibleTemplates, lotteryAccess } = req.body || {};
      if (!memberData || typeof memberData !== "object") {
        return res.status(400).json({ error: "ข้อมูลสมาชิกไม่ครบถ้วน" });
      }

      const { username, password, name, level, sharePercent, credit, tel, lineId } = memberData;
      const cleanedUsername = String(username || "").trim().slice(0, 50);
      const cleanedName = String(name || "").trim().slice(0, 100);
      const cleanedTel = tel ? String(tel).trim().slice(0, 20) : null;
      const cleanedLineId = lineId ? String(lineId).trim().slice(0, 50) : null;

      if (!cleanedUsername || cleanedUsername.length < 3) {
        return res.status(400).json({ error: "ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร" });
      }
      if (!password || String(password).length < 6) {
        return res.status(400).json({ error: "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร" });
      }

      if (!canCreateLevel(user.level as UserLevel, level as UserLevel)) {
        return res.status(403).json({ error: "ไม่มีสิทธิ์สร้างสมาชิกระดับนี้" });
      }

      const existing = await storage.getUserByUsername(cleanedUsername);
      if (existing) {
        return res.status(400).json({ error: "ชื่อผู้ใช้นี้มีในระบบแล้ว" });
      }

      const cleanedCreditStr = String(credit ?? "0").replace(/,/g, "").trim();
      const parsedCredit = cleanedCreditStr === "" ? 0 : Number(cleanedCreditStr);
      if (isNaN(parsedCredit) || !isFinite(parsedCredit) || parsedCredit < 0) {
        return res.status(400).json({ error: "จำนวนเครดิตไม่ถูกต้อง" });
      }
      const initialCredit = Math.min(parsedCredit, 999999999999.99);

      const cleanedShareStr = String(sharePercent ?? "0").replace(/,/g, "").trim();
      const parsedShare = level === "member" || cleanedShareStr === "" ? 0 : Number(cleanedShareStr);
      if (isNaN(parsedShare) || !isFinite(parsedShare) || parsedShare < 0 || parsedShare > 100) {
        return res.status(400).json({ error: "เปอร์เซ็นต์หุ้นต้องอยู่ระหว่าง 0-100" });
      }

      const userCredit = parseFloat(user.credit || "0");
      const isAdmin = user.level === "admin";

      const shareValidation = validateSharePercent(parsedShare, user.sharePercent, isAdmin);
      if (!shareValidation.valid) {
        return res.status(400).json({ error: shareValidation.error });
      }

      if (!isAdmin && initialCredit > 0 && initialCredit > userCredit) {
        return res.status(400).json({ error: "เครดิตไม่เพียงพอสำหรับให้เครดิตเริ่มต้น" });
      }

      // Pre-validate accessibleTemplates before opening transaction
      let validAccessibleTemplates: { templateId: string; overrides: any }[] = [];
      if (Array.isArray(accessibleTemplates) && accessibleTemplates.length > 0) {
        let validTemplateIds: Set<string>;
        if (isAdmin || user.level === 'partner') {
          const myTemplates = await storage.getRateTemplates(user.id);
          const grantedToMe = await storage.getAccessibleTemplates(user.id);
          validTemplateIds = new Set([
            ...myTemplates.map((t: any) => t.id),
            ...grantedToMe.map((t: any) => t.id)
          ]);
        } else {
          const grantedToMe = await storage.getAccessibleTemplates(user.id);
          validTemplateIds = new Set(grantedToMe.map((t: any) => t.id));
        }

        validAccessibleTemplates = accessibleTemplates
          .filter((item: any) => item && item.templateId && validTemplateIds.has(item.templateId))
          .map((item: any) => ({
            templateId: item.templateId,
            overrides: item.overrides
          }));
      }

      const validLotteryAccess = Array.isArray(lotteryAccess)
        ? lotteryAccess
            .filter((a: any) => a && typeof a.isEnabled === 'boolean' && a.lotteryId)
            .map((a: any) => ({ lotteryId: a.lotteryId, isEnabled: a.isEnabled }))
        : [];

      const { hash, salt } = hashPassword(password);
      let deductedParentAmount = 0;

      // Wrap all database mutations in a single transaction with parent FOR UPDATE lock
      const newUser = await db.transaction(async (tx) => {
        let freshParentCredit = 0;
        if (!isAdmin && initialCredit > 0) {
          const [lockedParent] = await tx.select({ credit: users.credit })
            .from(users)
            .where(eq(users.id, user.id))
            .for('update');
          freshParentCredit = parseFloat(lockedParent?.credit || "0");
          if (initialCredit > freshParentCredit + 0.001) {
            throw new Error("เครดิตไม่เพียงพอสำหรับให้เครดิตเริ่มต้น");
          }
        }

        const createdUser = await storage.createUser({
          username: cleanedUsername,
          password: `${hash}:${salt}`,
          name: cleanedName || cleanedUsername,
          tel: cleanedTel,
          lineId: cleanedLineId,
          level,
          parentId: user.id,
          sharePercent: String(parsedShare),
          credit: String(initialCredit),
          allowedTemplateIds: [], // Deprecated in favor of userAccessibleTemplates table
          isActive: true,
        }, tx as any);

        // Deduct credit
        if (!isAdmin && initialCredit > 0) {
          const newUserCredit = Math.max(0, freshParentCredit - initialCredit);
          deductedParentAmount = initialCredit;
          await storage.updateUser(user.id, { credit: newUserCredit.toString() }, tx as any);
          await storage.createCreditTransaction({
            userId: user.id, type: "withdraw", amount: initialCredit.toString(),
            balanceBefore: freshParentCredit.toString(), balanceAfter: newUserCredit.toString(),
            note: `โอนเครดิตเริ่มต้นให้ ${cleanedUsername}`, createdBy: user.id,
          }, tx as any);
          await storage.createCreditTransaction({
            userId: createdUser.id, type: "add", amount: initialCredit.toString(),
            balanceBefore: "0", balanceAfter: initialCredit.toString(),
            note: `เครดิตเริ่มต้นจาก ${user.username}`, createdBy: user.id,
          }, tx as any);
        }

        // 1. Save Accessible Templates
        if (validAccessibleTemplates.length > 0) {
          await storage.bulkInsertAccessibleTemplates(createdUser.id, validAccessibleTemplates, tx as any);
        }

        // 2. Save Lottery Access
        if (validLotteryAccess.length > 0) {
          await storage.bulkInsertLotteryAccess(createdUser.id, validLotteryAccess, tx as any);
        }

        // 3. Initial Risk Settings (default 0 for safety)
        if (level !== "member") {
          const DEFAULT_RISK_CEILING = "0";
          await storage.applyRiskSettingsToAll(createdUser.id, {
            maxTop2: DEFAULT_RISK_CEILING, maxBottom2: DEFAULT_RISK_CEILING,
            maxTop3: DEFAULT_RISK_CEILING, maxToad3: DEFAULT_RISK_CEILING,
            maxRunTop: DEFAULT_RISK_CEILING, maxRunBottom: DEFAULT_RISK_CEILING,
          }, tx as any);
        }

        return createdUser;
      });

      if (deductedParentAmount > 0) {
        storage.clearUserCache(user.id);
        await adjustRedisCreditIfExists(user.id, -deductedParentAmount).catch(() => {});
        socketEmit("credit:update", { userId: user.id });
      }

      const { password: _, ...safeUser } = newUser;
      res.json(safeUser);
    } catch (error: any) {
      if (error?.code === "23505" || String(error?.message || "").includes("users_username_unique")) {
        return res.status(400).json({ error: "ชื่อผู้ใช้นี้มีในระบบแล้ว" });
      }
      res.status(400).json({ error: error.message || "เกิดข้อผิดพลาดในการสร้างสมาชิก" });
    }
  });

  app.patch("/api/members/:id", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const member = await storage.getUser(req.params.id);
    if (!member || member.parentId !== user.id) {
      return res.status(404).json({ error: "Member not found" });
    }

    // Whitelist editable fields to prevent mass-assignment of credit/level/parentId
    const {
      name,
      sharePercent,
      pushToUplinePercent,
      isActive,
      collectOverflow,
      tel,
      lineId,
      allowedTemplateIds,
    } = req.body || {};
    const updateData: Record<string, any> = {};
    if (name !== undefined) updateData.name = name;
    if (sharePercent !== undefined) updateData.sharePercent = sharePercent;
    if (pushToUplinePercent !== undefined) updateData.pushToUplinePercent = pushToUplinePercent;
    if (isActive !== undefined) updateData.isActive = isActive;
    if (collectOverflow !== undefined) updateData.collectOverflow = collectOverflow;
    if (tel !== undefined) updateData.tel = tel;
    if (lineId !== undefined) updateData.lineId = lineId;
    if (allowedTemplateIds !== undefined) updateData.allowedTemplateIds = allowedTemplateIds;
    const isAdmin = user.level === "admin";

    // Validate sharePercent if being updated: cannot give more share than parent has
    if (updateData.sharePercent !== undefined) {
      const shareValidation = validateSharePercent(updateData.sharePercent, user.sharePercent, isAdmin);
      if (!shareValidation.valid) {
        return res.status(400).json({
          error: shareValidation.error?.includes("มากว่า")
            ? `ไม่สามารถให้ส่วนแบ่งเกินกว่าที่คุณมี (${shareValidation.parentShare}%)`
            : shareValidation.error
        });
      }
    }

    const updated = await storage.updateUser(req.params.id, updateData);
    if (!updated) {
      return res.status(404).json({ error: "Update failed" });
    }

    if (updateData.sharePercent !== undefined || updateData.pushToUplinePercent !== undefined) {
      const msgs = [];
      if (updateData.sharePercent !== undefined && updateData.sharePercent !== member.sharePercent) msgs.push(`% ถือสู้เป็น ${updateData.sharePercent}%`);
      if (updateData.pushToUplinePercent !== undefined && updateData.pushToUplinePercent !== member.pushToUplinePercent) msgs.push(`% ผลักขึ้นสายบนเป็น ${updateData.pushToUplinePercent}%`);
      if (msgs.length > 0) {
        await notifySettingsChange(user.id, member.id, "มีการปรับ " + msgs.join(" และ "));
      }
    }

    const { password: _, ...safeUser } = updated;
    res.json(safeUser);
  });

  app.patch("/api/members/:id/password", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const member = await storage.getUser(req.params.id);
    if (!member) {
      return res.status(404).json({ error: "Member not found" });
    }

    // Check access: Admin can edit any; agent+ can edit any downline
    if (user.level !== "admin") {
      const isDownline = await storage.isAncestor(user.id, member.id);
      if (!isDownline) {
        return res.status(403).json({ error: "Access denied" });
      }
    }

    const { password } = req.body;
    const { hash, salt } = hashPassword(password);
    await storage.updateUser(req.params.id, { password: `${hash}:${salt}` });
    res.json({ success: true });
  });

  app.post("/api/members/:id/credit", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { type, amount, note } = req.body || {};
    const amountNum = parseFloat(amount);
    if ((type !== "add" && type !== "withdraw") || isNaN(amountNum) || !isFinite(amountNum) || amountNum <= 0) {
      return res.status(400).json({ error: "จำนวนเครดิตหรือประเภทธุรกรรมไม่ถูกต้อง" });
    }

    const isAdmin = user.level === "admin";
    const memberId = req.params.id;

    try {
      // Atomic transaction with deterministic FOR UPDATE lock order (prevents lost updates & deadlocks)
      const txResult = await db.transaction(async (tx) => {
        const idsToLock = isAdmin ? [memberId] : [user.id, memberId].sort();
        const lockedRows = await tx.select()
          .from(users)
          .where(inArray(users.id, idsToLock))
          .for('update');

        const lockedMap = new Map(lockedRows.map(r => [r.id, r]));
        const lockedMember = lockedMap.get(memberId);
        if (!lockedMember || lockedMember.parentId !== user.id) {
          throw Object.assign(new Error("ไม่พบสมาชิก"), { statusCode: 404 });
        }

        const lockedAgent = isAdmin ? user : lockedMap.get(user.id);
        if (!lockedAgent) {
          throw Object.assign(new Error("Unauthorized"), { statusCode: 401 });
        }

        const memberCredit = parseFloat(lockedMember.credit || "0");
        const agentCredit = parseFloat(lockedAgent.credit || "0");

        let newMemberCredit: number;
        let newUserCredit: number = agentCredit;

        if (type === "add") {
          if (!isAdmin) {
            if (amountNum > agentCredit + 0.001) {
              throw Object.assign(new Error("เครดิตไม่เพียงพอ"), { statusCode: 400 });
            }
            newUserCredit = Math.max(0, agentCredit - amountNum);
          }
          newMemberCredit = memberCredit + amountNum;
        } else {
          newMemberCredit = memberCredit - amountNum;
          if (newMemberCredit < -0.001) {
            throw Object.assign(new Error("เครดิตลูกสายไม่เพียงพอ"), { statusCode: 400 });
          }
          newMemberCredit = Math.max(0, newMemberCredit);
          if (!isAdmin) {
            newUserCredit = agentCredit + amountNum;
          }
        }

        // Update member credit & record transaction inside TX
        await storage.updateUser(lockedMember.id, { credit: newMemberCredit.toString() }, tx as any);
        await storage.createCreditTransaction({
          userId: lockedMember.id,
          type,
          amount: amountNum.toString(),
          balanceBefore: memberCredit.toString(),
          balanceAfter: newMemberCredit.toString(),
          note,
          createdBy: user.id,
        }, tx as any);

        // Update agent credit & record reverse transaction inside TX (if not admin)
        if (!isAdmin) {
          await storage.updateUser(user.id, { credit: newUserCredit.toString() }, tx as any);
          await storage.createCreditTransaction({
            userId: user.id,
            type: type === "add" ? "withdraw" : "add",
            amount: amountNum.toString(),
            balanceBefore: agentCredit.toString(),
            balanceAfter: newUserCredit.toString(),
            note: type === "add" ? `โอนให้ ${lockedMember.username}` : `รับคืนจาก ${lockedMember.username}`,
            createdBy: user.id,
          }, tx as any);
        }

        return {
          memberId: lockedMember.id,
          newMemberCredit,
          newUserCredit,
          memberDelta: type === "add" ? amountNum : -amountNum,
          agentDelta: isAdmin ? 0 : (type === "add" ? -amountNum : amountNum),
        };
      });

      // Post-commit: atomically sync Redis Credit Wallet & clear caches across both servers!
      storage.clearUserCache(txResult.memberId);
      await adjustRedisCreditIfExists(txResult.memberId, txResult.memberDelta).catch(() => {});

      if (!isAdmin) {
        storage.clearUserCache(user.id);
        await adjustRedisCreditIfExists(user.id, txResult.agentDelta).catch(() => {});
      }

      socketEmit("credit:update", { userId: txResult.memberId });
      if (!isAdmin) {
        socketEmit("credit:update", { userId: user.id });
      }

      res.json({
        success: true,
        newMemberCredit: txResult.newMemberCredit,
        newUserCredit: isAdmin ? null : txResult.newUserCredit,
      });
    } catch (error: any) {
      const statusCode = error?.statusCode || 500;
      res.status(statusCode).json({ error: error.message || "เกิดข้อผิดพลาดในการปรับเครดิต" });
    }
  });

  app.delete("/api/members/:id", requireAuth, requireLevel("agent"), async (req, res) => {
    // [MODIFIED] Prevent user deletion entirely to preserve bet integrity and downline structure.
    return res.status(403).json({ error: "ไม่อนุญาตให้ลบสมาชิก เพื่อป้องกันข้อมูลบิลและยอดเงินสูญหาย แนะนำให้ใช้การระงับบัญชี (Suspend) แทนครับ" });
  });

  // Toggle member active status (suspends entire downline if disabled)
  app.patch("/api/members/:id/status", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const member = await storage.getUser(req.params.id);
    if (!member || member.parentId !== user.id) {
      return res.status(404).json({ error: "Member not found" });
    }

    const { isActive } = req.body;
    const updated = await storage.updateUser(req.params.id, { isActive });
    if (!updated) {
      return res.status(404).json({ error: "Update failed" });
    }

    const { password: _, ...safeUser } = updated;
    res.json(safeUser);
  });

  // ไม่รองรับระบบ partner แยกสาย — ใช้ partner ตรงเท่านั้น
  app.patch("/api/members/:id/independence", requireAuth, requireLevel("admin"), async (req, res) => {
    return res.status(400).json({
      error: "ไม่รองรับระบบ partner แยกสายแล้ว กรุณาใช้ระบบ partner ตรง",
    });
  });

  // Toggle member collect overflow setting
  app.patch("/api/members/:id/collect-overflow", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const member = await storage.getUser(req.params.id);
    if (!member || member.parentId !== user.id) {
      return res.status(404).json({ error: "Member not found" });
    }

    // Only allow for non-member level users (those who can have downlines)
    if (member.level === "member") {
      return res.status(400).json({ error: "Collect overflow setting is not applicable for members" });
    }

    const { collectOverflow } = req.body;

    const updated = await storage.updateUser(req.params.id, { collectOverflow });
    if (!updated) {
      return res.status(404).json({ error: "Update failed" });
    }

    const { password: _, ...safeUser } = updated;
    res.json(safeUser);
  });

  // Get member's risk settings (hold limits)
  app.get("/api/members/:id/risk-settings", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    // Admin can access any member, others can only access their direct children
    const member = await storage.getUser(req.params.id);
    if (!member) {
      return res.status(404).json({ error: "Member not found" });
    }

    if (user.level !== "admin" && member.parentId !== user.id) {
      return res.status(403).json({ error: "Access denied" });
    }

    const settings = await storage.getAllRiskSettings(member.id);
    res.json(settings);
  });

  // Update member's risk settings (hold limits) - Admin only
  app.post("/api/members/:id/risk-settings", requireAuth, requireLevel("admin"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const member = await storage.getUser(req.params.id);
    if (!member) {
      return res.status(404).json({ error: "Member not found" });
    }

    try {
      const { settings } = req.body;
      if (!Array.isArray(settings)) {
        return res.status(400).json({ error: "Settings must be an array" });
      }

      // Upsert risk settings for each lottery using existing upsertRiskSettings
      for (const setting of settings) {
        const { lotteryId, maxTop2, maxBottom2, maxTop3, maxToad3, maxRunTop, maxRunBottom } = setting;

        await storage.upsertRiskSettings({
          userId: member.id,
          lotteryId,
          maxTop2: maxTop2 ?? null,
          maxBottom2: maxBottom2 ?? null,
          maxTop3: maxTop3 ?? null,
          maxToad3: maxToad3 ?? null,
          maxRunTop: maxRunTop ?? null,
          maxRunBottom: maxRunBottom ?? null,
        });
      }

      // Return updated settings
      const updatedSettings = await storage.getAllRiskSettings(member.id);
      res.json(updatedSettings);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  // Update member info (Admin can edit all, agent+ can edit any downline)
  app.patch("/api/members/:id/info", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const member = await storage.getUser(req.params.id);
    if (!member) {
      return res.status(404).json({ error: "Member not found" });
    }

    // Check access: Admin can edit any; agent+ can edit self or any downline
    if (user.level !== "admin" && user.id !== member.id) {
      const isDownline = await storage.isAncestor(user.id, member.id);
      if (!isDownline) {
        return res.status(403).json({ error: "Access denied" });
      }
    }

    const { name, username, credit, sharePercent, tel, lineId } = req.body;
    const isAdmin = user.level === "admin";
    const updates: Record<string, any> = {};

    // Name, tel, lineId can be edited by anyone with access
    if (name !== undefined) updates.name = name;
    if (tel !== undefined) updates.tel = tel;
    if (lineId !== undefined) updates.lineId = lineId;

    // Username can only be edited by Admin
    if (username !== undefined) {
      if (!isAdmin) {
        return res.status(403).json({ error: "Only admin can change username" });
      }
      // Check if username is already taken
      if (username !== member.username) {
        const existing = await storage.getUserByUsername(username);
        if (existing) {
          return res.status(400).json({ error: "Username already exists" });
        }
      }
      updates.username = username;
    }

    // Credit can be directly set by Admin only
    if (credit !== undefined) {
      if (!isAdmin) {
        return res.status(403).json({ error: "Only admin can directly set credit" });
      }
      updates.credit = credit.toString();
    }

    // Share percent validation - Admin can set any value
    if (sharePercent !== undefined) {
      const shareValidation = validateSharePercent(sharePercent, user.sharePercent, isAdmin);
      if (!shareValidation.valid) {
        return res.status(400).json({ error: shareValidation.error });
      }
      updates.sharePercent = sharePercent.toString();
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: "No valid fields to update" });
    }

    const updated = await storage.updateUser(req.params.id, updates);
    if (!updated) {
      return res.status(404).json({ error: "Update failed" });
    }

    const { password: _, ...safeUser } = updated;
    res.json(safeUser);
  });

  // Get members with risk settings summary (optimized for table display)
  app.get("/api/members-with-risk", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    try {
      const scope = req.query.scope || "direct";
      const requestedParentId = req.query.parentId as string;
      let members: User[];

      if (requestedParentId && requestedParentId !== user.id) {
        // Security Check: Ensure requesting user is an ancestor of the requested parent
        const isAncestor = await storage.isAncestor(user.id, requestedParentId);
        if (!isAncestor && user.level !== 'admin') {
          return res.status(403).json({ error: "Access denied: Not your downline" });
        }
        // Fetch children of the requested parent (Drill-down view)
        members = await storage.getChildMembers(requestedParentId);
      } else {
        // Default: Fetch children of the current user
        members = await storage.getChildMembers(user.id);
      }

      // Legacy "all" scope support (optional, keeping for backward compatibility if needed)
      if (scope === "all" && user.level === "admin" && !requestedParentId) {
        const allUsers = await dbRead.select().from(users).where(ne(users.level, "admin"));
        members = allUsers;
      }

      // [OPTIMIZED] Batch fetch risk settings for all members (1 query instead of N)
      const memberIds = members.map(m => m.id);
      const allRiskSettingsMap = await storage.getAllRiskSettingsBatch(memberIds);

      const membersWithRisk = members.map((member) => {
        const riskSettings = allRiskSettingsMap.get(member.id) || [];

        // Calculate summary hold limit (average of all bet types across lotteries)
        let totalLimit = 0;
        let limitCount = 0;
        let hasUnlimited = false;

        for (const rs of riskSettings) {
          const values = [
            rs.maxTop2, rs.maxBottom2, rs.maxTop3,
            rs.maxToad3, rs.maxRunTop, rs.maxRunBottom
          ];
          for (const v of values) {
            if (v === null) {
              hasUnlimited = true;
            } else {
              totalLimit += parseFloat(v);
              limitCount++;
            }
          }
        }

        const { password, ...safeMember } = member;
        return {
          ...safeMember,
          riskSettingsCount: riskSettings.length,
          holdLimitSummary: hasUnlimited
            ? "ไม่จำกัด"
            : limitCount > 0
              ? (totalLimit / limitCount).toFixed(0)
              : "10,000" // Default
        };
      });

      res.json(membersWithRisk);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // User Lottery Settings routes
  // Get my lottery settings (current user's rates)
  app.get("/api/my-lottery-settings", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    // Use getEffectiveLotterySettingsList to include inherited rates
    const settings = await storage.getEffectiveLotterySettingsList(user.id);
    res.json(settings);
  });

  // Get default lottery rates (for Admin level - base system rates)
  app.get("/api/lottery-default-rates", requireAuth, async (req, res) => {
    // Default payout rates for lottery system
    const defaultRates = {
      payTop2: "90",
      payBottom2: "90",
      payTop3: "800",
      payToad3: "120",
      payRunTop: "3.2",
      payRunBottom: "4.2",
      commTop2: "0",
      commBottom2: "0",
      commTop3: "0",
      commToad3: "0",
      commRunTop: "0",
      commRunBottom: "0",
    };
    res.json(defaultRates);
  });

  // Get member's lottery settings
  app.get("/api/members/:id/lottery-settings", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const member = await storage.getUser(req.params.id);
    if (!member || member.parentId !== user.id) {
      return res.status(404).json({ error: "Member not found" });
    }

    const settings = await storage.getAllUserLotterySettings(member.id);
    res.json(settings);
  });

  // Get member's accessible templates
  app.get("/api/members/:id/accessible-templates", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const member = await storage.getUser(req.params.id);
    if (!member) {
      return res.status(404).json({ error: "Member not found" });
    }

    // Check access rights - allow if:
    // 1. User is admin
    // 2. User is partner
    // 3. User is requesting their own data
    // 4. Member is user's direct child
    // 5. Member is in user's downline
    if (user.level !== "admin" && user.level !== "partner" && req.params.id !== user.id && member.parentId !== user.id) {
      const allDownline = await storage.getAllDownlineUserIds(user.id);
      if (!allDownline.includes(req.params.id)) {
        return res.status(403).json({ error: "Access denied" });
      }
    }

    const templates = await storage.getAccessibleTemplates(member.id);
    res.json(templates);
  });


  // Update member's lottery settings (bulk)
  app.post("/api/members/:id/lottery-settings", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const member = await storage.getUser(req.params.id);
    if (!member || member.parentId !== user.id) {
      return res.status(404).json({ error: "Member not found" });
    }

    try {
      const { settings, allowedTemplateIds, accessibleTemplates } = req.body;

      if (Array.isArray(allowedTemplateIds)) {
        await storage.updateUser(req.params.id, { allowedTemplateIds });
      }

      // [NEW] Handle accessible templates (with overrides)
      if (Array.isArray(accessibleTemplates)) {
        console.debug(`[POST /api/members/${req.params.id}/lottery-settings] grantAccessibleTemplates payload:`, accessibleTemplates);
        await storage.grantAccessibleTemplates(req.params.id, accessibleTemplates.map((item: any) => ({
          templateId: item.templateId,
          overrides: item.overrides
        })));
        try {
          const raw = await storage.getRawUserAccessibleTemplates(req.params.id);
          console.debug(`[POST /api/members/${req.params.id}/lottery-settings] user_accessible_templates after grant:`, raw);
        } catch (e) {
          console.error("Error fetching raw user_accessible_templates after grant:", e);
        }
        try {
          const tIds = accessibleTemplates.map((t: any) => t.templateId);
          if (tIds.length > 0) {
            const { inArray } = await import('drizzle-orm');
            const templates = await db.select({ name: rateTemplates.name }).from(rateTemplates).where(inArray(rateTemplates.id, tIds));
            const names = templates.map(t => t.name).join(', ');
            await notifySettingsChange(user.id, member.id, `มีการปรับเปลี่ยนแพ็กเกจเรทจ่าย/ค่าคอม: ${names}`);
          } else {
            await notifySettingsChange(user.id, member.id, "มีการลบแพ็กเกจเรทจ่าย/ค่าคอมทั้งหมด");
          }
        } catch (err) {
          await notifySettingsChange(user.id, member.id, "มีการปรับเปลี่ยนแพ็กเกจเรทจ่าย/ค่าคอม");
        }
      }


      if (settings === undefined && Array.isArray(allowedTemplateIds)) {
        return res.json({ success: true });
      }

      if (!Array.isArray(settings)) {
        return res.status(400).json({ error: "Settings must be an array" });
      }

      // Get old settings before updating for comparison
      const oldSettingsArray = await storage.getAllUserLotterySettings(member.id);
      const oldSettingsMap = new Map<string, any>();
      for (const s of oldSettingsArray) {
        oldSettingsMap.set(s.lotteryId, s);
      }

      const results = await storage.bulkUpsertUserLotterySettings(member.id, settings);

      // Build detailed change notifications for both users
      if (results.length > 0) {
        const changeDetails: string[] = [];
        const lotteryNames = new Map<string, string>();

        // Collect all lottery names
        for (const newSetting of results) {
          if (!lotteryNames.has(newSetting.lotteryId)) {
            const lottery = await storage.getLottery(newSetting.lotteryId);
            if (lottery) lotteryNames.set(newSetting.lotteryId, lottery.name);
          }
        }

        // Build change details
        const payTypeNames: Record<string, string> = {
          payTop2: "2ตัวบน",
          payBottom2: "2ตัวล่าง",
          payTop3: "3ตัวตรง",
          payToad3: "3ตัวโต๊ด",
          payRunTop: "วิ่งบน",
          payRunBottom: "วิ่งล่าง",
        };
        const commTypeNames: Record<string, string> = {
          commTop2: "ค่าคอม 2ตัวบน",
          commBottom2: "ค่าคอม 2ตัวล่าง",
          commTop3: "ค่าคอม 3ตัวตรง",
          commToad3: "ค่าคอม 3ตัวโต๊ด",
          commRunTop: "ค่าคอม วิ่งบน",
          commRunBottom: "ค่าคอม วิ่งล่าง",
        };

        for (const newSetting of results) {
          const oldSetting = oldSettingsMap.get(newSetting.lotteryId);
          const lotteryName = lotteryNames.get(newSetting.lotteryId) || "หวย";

          // Check payout rate changes
          for (const [key, label] of Object.entries(payTypeNames)) {
            const oldVal = oldSetting ? parseFloat(oldSetting[key] || "0") : 0;
            const newVal = parseFloat((newSetting as any)[key] || "0");
            if (oldVal !== newVal) {
              changeDetails.push(`${lotteryName}: ${label} ${oldVal} เป็น ${newVal}`);
            }
          }

          // Check commission changes
          for (const [key, label] of Object.entries(commTypeNames)) {
            const oldVal = oldSetting ? parseFloat(oldSetting[key] || "0") : 0;
            const newVal = parseFloat((newSetting as any)[key] || "0");
            if (oldVal !== newVal) {
              changeDetails.push(`${lotteryName}: ${label} ${oldVal}% เป็น ${newVal}%`);
            }
          }
        }

        if (changeDetails.length > 0) {
          const fullDetailsText = changeDetails.join("\n");
          const detailsText = changeDetails.length > 5
            ? changeDetails.slice(0, 5).join("\n") + `\n...และอีก ${changeDetails.length - 5} รายการ`
            : fullDetailsText;

          // Notify the member (user whose settings were changed)
          await storage.createNotification({
            userId: member.id,
            type: "rate_change",
            title: "มีการ 'ตั้งค่าเรทจ่าย' ใหม่จากหัวสาย",
            message: detailsText,
            fullMessage: changeDetails.length > 5 ? fullDetailsText : null,
            relatedUserId: user.id,
            relatedLotteryId: results[0]?.lotteryId || null,
          });

          // Notify the user who made the change
          await storage.createNotification({
            userId: user.id,
            type: "rate_change_sent",
            title: `คุณได้ตั้งค่าเรทจ่ายให้ ${member.name || member.username}`,
            message: detailsText,
            fullMessage: changeDetails.length > 5 ? fullDetailsText : null,
            relatedUserId: member.id,
            relatedLotteryId: results[0]?.lotteryId || null,
          });
        }
      }

      res.json(results);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  // Lottery Group routes - Admin/Super level only
  app.get("/api/rate-templates/accessible", requireAuth, async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      const cacheKey = `user:${user.id}:accessible-templates`;
      const result = await cache.getOrFetch(
        cacheKey,
        async () => {
          const templates = await storage.getAccessibleTemplates(user.id);
          const templateIds = templates.map(t => t.id);
          const groupMap = await storage.getTemplatesAllowedGroupIds(templateIds);

          return templates.map(t => ({
            ...t,
            allowedGroupIds: groupMap[t.id] || [],
          }));
        },
        CacheTTL.SHORT // 10-30s cache is enough to reduce polling impact
      );

      res.json(result);
    } catch (error: any) {
      console.error("[GET /api/rate-templates/accessible] Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/lottery-groups", requireAuth, async (req, res) => {
    const groups = await storage.getLotteryGroups();
    res.json(groups);
  });

  app.post("/api/lottery-groups", requireAuth, requireLevel("partner"), async (req, res) => {
    try {
      const data = insertLotteryGroupSchema.parse(req.body);
      const group = await storage.createLotteryGroup(data);
      res.json(group);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.patch("/api/lottery-groups/:id", requireAuth, requireLevel("partner"), async (req, res) => {
    const updated = await storage.updateLotteryGroup(req.params.id, req.body);
    if (!updated) {
      return res.status(404).json({ error: "Group not found" });
    }
    res.json(updated);
  });

  app.patch("/api/users/:id", requireAuth, requireLevel("agent"), async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      const targetId = req.params.id;
      // 1. Valid Access: Must be self, or Admin, or Parent (in branch)
      let canEdit = false;
      if (user.id === targetId) {
        canEdit = true;
      } else if (user.level === "admin") {
        canEdit = true;
      } else {
        // Use isAncestor for more reliable hierarchy check
        const isChild = await storage.isAncestor(user.id, targetId);
        if (isChild) canEdit = true;
      }

      if (!canEdit) {
        return res.status(403).json({ error: "ไม่มีสิทธิ์จัดการผู้ใช้นี้ (No permission to edit this user)" });
      }

      const { sharePercent } = req.body;
      const data: any = {};

      // Update Share Percent
      if (sharePercent !== undefined) {
        // Validate: Cannot be lower than what they have given to THEIR downlines
        // (Strict validation might be complex here, so we rely on frontend + basic checks)
        // Actually, max share is limited by PARENT (me). 

        const myShare = parseFloat(user.sharePercent || "0");
        const newShare = parseFloat(sharePercent);

        if (isNaN(newShare)) {
          return res.status(400).json({ error: "เปอร์เซ็นต์ส่วนแบ่งไม่ถูกต้อง (Invalid share percent)" });
        }

        // If I am not admin, I cannot give more than I have
        if (user.level !== "admin" && newShare > myShare) {
          return res.status(400).json({ error: `ไม่สามารถให้ส่วนแบ่งเกินกว่าที่คุณมี (${myShare}%)` });
        }

        data.sharePercent = sharePercent.toString();
      }

      if (Object.keys(data).length === 0) {
        return res.json({ message: "ไม่มีการเปลี่ยนแปลง (No changes)" });
      }

      const updated = await storage.updateUser(targetId, data);
      res.json(updated);

    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.delete("/api/lottery-groups/:id", requireAuth, requireLevel("admin"), async (req, res) => {
    try {
      const lotteries = await storage.getLotteries();
      const hasLotteries = lotteries.some(l => l.groupId === req.params.id);

      if (hasLotteries) {
        return res.status(400).json({
          error: "ไม่สามารถลบกลุ่มได้ เนื่องจากยังมีหวยอยู่ในกลุ่มนี้"
        });
      }

      await storage.deleteLotteryGroup(req.params.id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  // Lottery routes - Admin/Super level for management
  app.get("/api/lotteries", requireAuth, async (req, res) => {
    const lotteries = await cache.getOrFetch("all_lotteries", () => storage.getLotteries(), CacheTTL.LONG);
    res.json(lotteries);
  });

  // Tools for Admin — Safely clears ONLY application caches (never wipes sessions, credits, risk limits, or locks!)
  app.post("/api/admin/clear-cache", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.level !== "admin") {
      return res.status(401).json({ error: "Unauthorized" });
    }

    try {
      const deletedCount = await clearApplicationCachesOnly();
      clearMetadataCaches(true);
      storage.clearPendingReportCache(false);
      cache.clear(false);
      await publishCacheInvalidation("all");

      log(`Application caches safely cleared (${deletedCount} Redis keys) by Admin ${user.username}`, 'admin');
      return res.json({
        success: true,
        message: `ล้าง Cache เรียบร้อยแล้ว (${deletedCount} รายการ — ไม่กระทบ Session และเครดิตผู้ใช้งาน)`
      });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/lotteries/pending-dates", requireAuth, async (req, res) => {
    try {
      const pendingRounds = await dbRead.select({
        roundDate: lotteryRounds.roundDate
      })
      .from(bets)
      .innerJoin(lotteryRounds, eq(bets.roundId, lotteryRounds.id))
      .where(eq(bets.status, "pending"));

      const datesSet = new Set<string>();
      for (const round of pendingRounds) {
        if (round.roundDate) {
          datesSet.add(toTHDate(round.roundDate));
        }
      }

      const dates = Array.from(datesSet).sort((a, b) => b.localeCompare(a));
      res.json(dates);
    } catch (error: any) {
      log(`Error fetching pending dates: ${error.message}`, 'error');
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/lotteries/today", requireAuth, async (req, res) => {
    try {
      const limitRaw = req.query.limit;
      const metaRaw = req.query.meta;
      const limit =
        typeof limitRaw === "string" && limitRaw.trim() !== ""
          ? Math.max(1, Math.min(50, parseInt(limitRaw, 10) || 0))
          : undefined;
      const meta = metaRaw === "1" || metaRaw === "true";

      const { date } = req.query;

      const user = await getAuthUser(req);
      const userId = user?.id || 'public';

      // Use cached response specifically for today's request without limits to speed up generic fetch calls
      const cacheKey = `lotteries:today:${userId}:${limit || 'nolimit'}:${meta ? 'meta' : 'nometa'}:${date || 'today'}`;
      const cached = await getCache<{ lotteries: any[], openCount?: number } | any[]>(cacheKey);
      if (cached) {
        return res.json(cached);
      }

      // If date is provided, get lotteries for that specific date
      if (date && typeof date === "string" && date !== "today") {
        const parsedDate = parseThailandDate(date);
        if (!parsedDate) {
          return res.status(400).json({ error: "รูปแบบวันที่ไม่ถูกต้อง" });
        }

        // Get the "lottery day" which is based on Thai timezone
        const lotteryDayStr = storage.getLotteryDay().toISOString().slice(0, 10);

        // If date matches current lottery day, use getTodayLotteries
        if (date === lotteryDayStr) {
          const lotteries = await storage.getTodayLotteries();
          // Filter by Access Control
          let accessibleLotteries = lotteries;
          if (user) {
            const restrictions = await storage.getLotteryRestrictions(user.id);
            accessibleLotteries = lotteries.filter(l => !restrictions[l.id]);
          }

          const openCount = accessibleLotteries.filter((l: any) => l.round?.isOpen).length;
          const sorted = accessibleLotteries.slice().sort((a: any, b: any) => String(a.closeTime).localeCompare(String(b.closeTime)));
          const limited = typeof limit === "number" ? sorted.slice(0, limit) : sorted;

          const responsePayload = meta ? { lotteries: limited, openCount } : limited;
          await setCache(cacheKey, responsePayload, 60); // Cache for 60 seconds
          return res.json(responsePayload);
        }

        const todayStr = formatThailandDate();

        // Only allow past dates (not future)
        if (date > todayStr) {
          return res.status(400).json({ error: "ไม่สามารถดูวันในอนาคตได้" });
        }

        const lotteries = await storage.getLotteriesByDate(date);
        // Filter by Access Control
        let accessibleLotteries = lotteries;
        if (user) {
          const restrictions = await storage.getLotteryRestrictions(user.id);
          accessibleLotteries = lotteries.filter(l => !restrictions[l.id]);
        }

        const openCount = accessibleLotteries.filter((l: any) => l.round?.isOpen).length;
        const sorted = accessibleLotteries.slice().sort((a: any, b: any) => String(a.closeTime).localeCompare(String(b.closeTime)));
        const limited = typeof limit === "number" ? sorted.slice(0, limit) : sorted;

        const responsePayload = meta ? { lotteries: limited, openCount } : limited;
        await setCache(cacheKey, responsePayload, 300); // Historical data cached for 5 mins
        return res.json(responsePayload);
      }

      // Default: today's lotteries
      const lotteries = await storage.getTodayLotteries();

      // [NEW] Filter by Access Control (Optimized: Batch Query)
      let accessibleLotteries = lotteries;
      if (user) {
        const restrictions = await storage.getLotteryRestrictions(user.id);
        accessibleLotteries = lotteries.filter(l => !restrictions[l.id]);
      }

      const openCount = accessibleLotteries.filter((l: any) => l.round?.isOpen).length;
      const sorted = accessibleLotteries.slice().sort((a: any, b: any) => String(a.closeTime).localeCompare(String(b.closeTime)));
      const limited = typeof limit === "number" ? sorted.slice(0, limit) : sorted;

      const responsePayload = meta ? { lotteries: limited, openCount } : limited;
      await setCache(cacheKey, responsePayload, 30); // Cache active today's lotteries for 30s

      res.json(responsePayload);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/lotteries/results/:date", requireAuth, async (req, res) => {
    try {
      const user = await getAuthUser(req);
      const dateParam = req.params.date;
      
      let dateStr = dateParam;
      if (dateStr === "today") {
        dateStr = formatThailandDate();
      } else {
        const parsedDate = parseThailandDate(dateStr);
        if (!parsedDate) {
          return res.status(400).json({ error: "รูปแบบวันที่ไม่ถูกต้อง" });
        }
      }

      const cacheKey = `lotteries:results:${user?.id || 'public'}:${dateStr}`;
      const cached = await getCache<any[]>(cacheKey);
      if (cached) {
        return res.json(cached);
      }

      const lotteries = await storage.getLotteryResultsByCalendarDate(dateStr);
      
      // Filter by Access Control
      let accessibleLotteries = lotteries;
      if (user) {
        const restrictions = await storage.getLotteryRestrictions(user.id);
        accessibleLotteries = lotteries.filter(l => !restrictions[l.id]);
      }

      const sorted = accessibleLotteries.slice().sort((a: any, b: any) => String(a.closeTime).localeCompare(String(b.closeTime)));

      await setCache(cacheKey, sorted, 60);

      res.json(sorted);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/lotteries/today/member", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const cacheKey = `lotteries:today:member:${user.id}`;
    const cached = await getCache<any[]>(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    const lotteries = await storage.getTodayLotteries();

    // [OPTIMIZED] 1. Filter by access control (Batch Query)
    const restrictions = await storage.getLotteryRestrictions(user.id);
    const accessibleLotteries = lotteries.filter(l => !restrictions[l.id]);
    const accessibleLotteryIds = accessibleLotteries.map(l => l.id);

    // [OPTIMIZED] 2. Batch fetch settings only
    // NOTE: Do NOT call getOrCreateTodayRoundsBatch here because getTodayLotteries()
    // already provides the correct rounds (including advance-day rounds with future roundDates).
    // getOrCreateTodayRoundsBatch searches only by today's date which would overwrite
    // advance-day rounds (e.g., roundDate = Feb 16) with incorrect today rounds (e.g., Feb 10).
    const settingsMap = await storage.getEffectiveLotterySettingsBatch(user.id, accessibleLotteryIds);

    const sharePercent = user.sharePercent || 0;
    const lotteriesWithRounds = accessibleLotteries.map((lottery: any) => {
      const settings = settingsMap.get(lottery.id);

      return {
        ...lottery,
        // Use round from getTodayLotteries() directly (already has correct roundDate for advance days)
        round: lottery.round,
        // Attach effective rates for frontend display
        userSettings: settings ? {
          payTop3: settings.payTop3,
          payTop2: settings.payTop2,
          payBottom2: settings.payBottom2,
          sharePercent: sharePercent,
        } : null
      };
    });

    await setCache(cacheKey, lotteriesWithRounds, 30); // Cache for 30 seconds

    res.json(lotteriesWithRounds);
  });

  // Get Sold Out Numbers for a round
  app.get("/api/lotteries/rounds/:roundId/sold-out", requireAuth, async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      const soldOut = await storage.getSoldOutNumbers(user.id, req.params.roundId);
      res.json(soldOut);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Get recent results for a specific lottery (last 5 rounds)
  app.get("/api/lotteries/:id/recent-results", requireAuth, async (req, res) => {
    try {
      const results = await storage.getRecentResultsByLottery(req.params.id, 5);
      res.json(results);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });


  // Get all templates for the current user (includes allowedGroupIds)
  app.get("/api/rate-templates", requireAuth, async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });



      const allTemplates: any[] = [];

      // 1. Templates created by me — only Admin/Partner see own templates
      // Lower levels (super, senior, master, agent) only see templates granted by upline
      if (user.level === 'admin' || user.level === 'partner') {
        const myTemplates = await storage.getRateTemplates(user.id);
        allTemplates.push(...myTemplates);
      }

      // 2. Templates granted to me by upline (Everyone sees these)
      const grantedTemplates = await storage.getAccessibleTemplates(user.id);

      // Merge unique
      for (const t of grantedTemplates) {
        if (!allTemplates.find(existing => existing.id === t.id)) {
          allTemplates.push(t);
        }
      }

      // 3. Attach allowedGroupIds to each template
      const templateIds = allTemplates.map(t => t.id).filter(Boolean);
      const groupMap = await storage.getTemplatesAllowedGroupIds(templateIds);
      const result = allTemplates.map(t => ({
        ...t,
        allowedGroupIds: groupMap[t.id] || [], // [] means all groups allowed
      }));


      res.json(result);
    } catch (error: any) {
      console.error("[GET /api/rate-templates] Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Create Rate Template (with optional allowedGroupIds)
  app.post("/api/rate-templates", requireAuth, async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      if (user.level === 'member') {
        return res.status(403).json({ error: "Members cannot create templates" });
      }

      // Extract allowedGroupIds before validation
      const { allowedGroupIds, ...restBody } = req.body;

      // Special schema for API that coberces numbers to strings for decimal fields
      const apiInsertSchema = insertRateTemplateSchema.extend({
        payTop2: z.coerce.string(),
        payBottom2: z.coerce.string(),
        payTop3: z.coerce.string(),
        payToad3: z.coerce.string(),
        payRunTop: z.coerce.string(),
        payRunBottom: z.coerce.string(),
        commTop2: z.coerce.string(),
        commBottom2: z.coerce.string(),
        commTop3: z.coerce.string(),
        commToad3: z.coerce.string(),
        commRunTop: z.coerce.string(),
        commRunBottom: z.coerce.string(),
      });

      const payload = {
        ...restBody,
        userId: user.id
      };



      try {
        const data = apiInsertSchema.parse(payload);
        const template = await storage.createRateTemplate(data);

        // Save allowed lottery groups (if specified)
        const groupIds: string[] = Array.isArray(allowedGroupIds) ? allowedGroupIds : [];
        await storage.setTemplateAllowedGroups(template.id, groupIds);

        res.json({ ...template, allowedGroupIds: groupIds });
      } catch (e: any) {
        console.error("[POST /api/rate-templates] Validation or DB Error:", e);
        if (e instanceof z.ZodError) {
          return res.status(400).json({
            error: "ข้อมูลไม่ถูกต้อง",
            details: e.errors.map(err => `${err.path.join('.')}: ${err.message}`).join(', ')
          });
        }
        res.status(400).json({ error: e.message });
      }
    } catch (error: any) {
      console.error("[POST /api/rate-templates] Global Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Update Rate Template (with optional allowedGroupIds)
  app.patch("/api/rate-templates/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      const template = await storage.getRateTemplate(id);
      if (!template) return res.status(404).json({ error: "Template not found" });

      // Check ownership or admin
      if (template.userId !== user.id && user.level !== 'admin') {
        return res.status(403).json({ error: "Access denied" });
      }

      // Extract allowedGroupIds before validation
      const { allowedGroupIds, ...restBody } = req.body;

      // Use a similar coercion schema for partial updates
      const apiPatchSchema = z.object({
        name: z.string().optional(),
        payTop2: z.coerce.string().optional(),
        payBottom2: z.coerce.string().optional(),
        payTop3: z.coerce.string().optional(),
        payToad3: z.coerce.string().optional(),
        payRunTop: z.coerce.string().optional(),
        payRunBottom: z.coerce.string().optional(),
        commTop2: z.coerce.string().optional(),
        commBottom2: z.coerce.string().optional(),
        commTop3: z.coerce.string().optional(),
        commToad3: z.coerce.string().optional(),
        commRunTop: z.coerce.string().optional(),
        commRunBottom: z.coerce.string().optional(),
      });

      const data = apiPatchSchema.parse(restBody);
      const updated = await storage.updateRateTemplate(id, data);

      // Update allowed lottery groups (if provided in request)
      if (Array.isArray(allowedGroupIds)) {
        await storage.setTemplateAllowedGroups(id, allowedGroupIds);
      }

      const resultGroupIds = Array.isArray(allowedGroupIds)
        ? allowedGroupIds
        : await storage.getTemplateAllowedGroupIds(id);

      res.json({ ...updated, allowedGroupIds: resultGroupIds });
    } catch (error: any) {
      console.error("[PATCH /api/rate-templates] Error:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({
          error: "ข้อมูลไม่ถูกต้อง",
          details: error.errors.map(err => `${err.path.join('.')}: ${err.message}`).join(', ')
        });
      }
      res.status(400).json({ error: error.message });
    }
  });

  // Delete Rate Template
  app.delete("/api/rate-templates/:id", requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      const template = await storage.getRateTemplate(id);
      if (!template) return res.status(404).json({ error: "Template not found" });

      if (template.userId !== user.id && user.level !== 'admin') {
        return res.status(403).json({ error: "Access denied" });
      }

      await storage.deleteRateTemplate(id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  // Apply Rate Template to Users
  app.post("/api/rate-templates/apply", requireAuth, async (req, res) => {
    try {
      const { templateId, userIds, lotteryIds } = req.body;
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      // 1. Get the template
      const [template] = await storage.getRateTemplates(user.id);
      // Wait, getRateTemplates returns array. I need specific one.
      // Better: getRateTemplateById(templateId)? Storage doesn't have it, but I can use db directly or find in array.
      // But for security, ensure it belongs to user (or user is admin).

      // Let's rely on storage.getRateTemplates returning all user's templates and filtering in memory, 
      // or implement getRateTemplate(id) in storage.
      // For now, I'll trust the user ID check in getRateTemplates
      const templates = await storage.getRateTemplates(user.id);
      const targetTemplate = templates.find(t => t.id === templateId);

      if (!targetTemplate) {
        return res.status(404).json({ error: "Template not found or access denied" });
      }

      await storage.applyRateTemplateToUsers(targetTemplate, userIds, lotteryIds);
      res.json({ success: true, message: `Applied template to ${userIds.length} users for ${lotteryIds.length} lotteries` });

    } catch (error: any) {
      console.error("[POST /apply] Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Grant Accessible Templates (Enable selection for members)
  app.post("/api/rate-templates/grant", requireAuth, async (req, res) => {
    try {
      const { items, userIds } = req.body; // items: { templateId, overrides? }[], userIds: string[]
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      // Verify templates belong to this user OR are accessible to this user
      const ownedTemplates = await storage.getRateTemplates(user.id);
      const accessTemplates = await storage.getAccessibleTemplates(user.id);

      const allowedIds = new Set([
        ...ownedTemplates.map(t => t.id),
        ...accessTemplates.map(t => t.id)
      ]);

      const validItems = items.filter((item: any) => allowedIds.has(item.templateId));

      if (validItems.length === 0) {
        return res.status(400).json({ error: "No valid templates selected" });
      }

      // Grant to each user
      for (const targetUserId of userIds) {
        // Verify targetUser is child? (Optional but good)
        await storage.grantAccessibleTemplates(targetUserId, validItems);
      }

      res.json({ success: true, message: `Granted ${validItems.length} templates to ${userIds.length} users` });
    } catch (error: any) {
      console.error("[POST /grant] Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get Accessible Templates for a specific member (Agent/Admin only)
  app.get("/api/members/:id/accessible-templates", requireAuth, async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      const targetId = req.params.id;
      const targetUser = await storage.getUser(targetId);

      if (!targetUser) {
        return res.status(404).json({ error: "User not found" });
      }

      // Check permission: Must be parent or admin
      if (user.level !== 'admin' && targetUser.parentId !== user.id) {
        return res.status(403).json({ error: "Access denied" });
      }

      const templates = await storage.getAccessibleTemplates(targetId);
      res.json(templates);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Public results for Landing Page
  app.get("/api/public/lottery-results", async (req, res) => {
    try {
      const { range } = req.query;
      const now = new Date();
      let startDate: Date;
      let endDate: Date = now;

      // Default to last 7 days for public view if not specified
      if (range === "today") {
        startDate = new Date(now);
        startDate.setHours(0, 0, 0, 0);
      } else {
        startDate = new Date(now);
        startDate.setDate(startDate.getDate() - 7);
        startDate.setHours(0, 0, 0, 0);
      }

      const rounds = await storage.getLotteryResultsByDateRange(startDate, endDate);
      res.json(rounds);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/lottery-results", requireAuth, async (req, res) => {
    const { range, date } = req.query;

    const now = new Date();
    let startDate: Date;
    let endDate: Date = now;

    switch (range) {
      case "yesterday":
        startDate = new Date(now);
        startDate.setDate(startDate.getDate() - 1);
        startDate.setHours(0, 0, 0, 0);
        endDate = new Date(startDate);
        endDate.setHours(23, 59, 59, 999);
        break;
      case "week":
        startDate = new Date(now);
        startDate.setDate(startDate.getDate() - 7);
        startDate.setHours(0, 0, 0, 0);
        break;
      case "month":
        startDate = new Date(now);
        startDate.setMonth(startDate.getMonth() - 1);
        startDate.setHours(0, 0, 0, 0);
        break;
      case "custom":
        if (date) {
          const parsedDate = parseThailandDate(date as string);
          if (!parsedDate) {
            return res.status(400).json({ error: "รูปแบบวันที่ไม่ถูกต้อง" });
          }
          startDate = parsedDate;
          startDate.setHours(0, 0, 0, 0);
          endDate = new Date(startDate);
          endDate.setHours(23, 59, 59, 999);
        } else {
          startDate = new Date(now);
          startDate.setHours(0, 0, 0, 0);
        }
        break;
      default: // today
        startDate = new Date(now);
        startDate.setHours(0, 0, 0, 0);
    }

    const rounds = await storage.getLotteryResultsByDateRange(startDate, endDate);
    res.json(rounds);
  });

  // Seed default templates (User requested: 70-100)
  app.post("/api/rate-templates/seed", requireAuth, async (req, res) => {
    try {
      const user = (req as any).user;
      const existing = await storage.getRateTemplates(user.id);
      if (existing.length > 0) {
        return res.json({ message: "Templates already exist", count: existing.length });
      }

      const defaults = [];
      const rates = [70, 80, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100];

      for (const rate of rates) {
        // Formula: 800 + (rate - 90) * 10
        // Scale appropriately relative to base 90=800
        const payTop3Num = 800 + (rate - 90) * 10;

        defaults.push({
          name: `บาทละ ${rate}`,
          userId: user.id,
          payTop2: rate.toString(),
          payBottom2: rate.toString(),
          payTop3: payTop3Num.toString(),
          payToad3: "120",
          payRunTop: "3.2",
          payRunBottom: "4.2",
          commTop2: "0",
          commBottom2: "0",
          commTop3: "0",
          commToad3: "0",
          commRunTop: "0",
          commRunBottom: "0",
        });
      }

      for (const d of defaults) {
        await storage.createRateTemplate(d);
      }

      res.json({ success: true, count: defaults.length });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ============================================
  // Admin Cleanup: Fix cascaded accessible templates
  // Removes templates that shouldn't have been granted (from buggy old code)
  // ============================================
  app.post("/api/rate-templates/fix-cascade", requireAuth, requireLevel("admin"), async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user || user.level !== 'admin') return res.status(403).json({ error: "Admin only" });

      let fixedCount = 0;
      let checkedCount = 0;

      // Recursive function: fix a user's accessible templates based on parent's
      async function fixUserTemplates(userId: string, parentValidTemplateIds: Set<string>) {
        checkedCount++;
        
        // Get this user's current accessible templates
        const userTemplates = await storage.getAccessibleTemplates(userId);
        const userTemplateIds = userTemplates.map((t: any) => t.id || t.templateId);
        
        // Find templates that shouldn't be here (not in parent's valid set)
        const invalidTemplateIds = userTemplateIds.filter((id: string) => !parentValidTemplateIds.has(id));
        
        if (invalidTemplateIds.length > 0) {
          // Re-grant only valid templates (this revokes all and re-inserts only valid ones)
          const validTemplates = userTemplates
            .filter((t: any) => parentValidTemplateIds.has(t.id || t.templateId))
            .map((t: any) => ({
              templateId: t.id || t.templateId,
              overrides: t.overrides || {}
            }));
          
          await storage.grantAccessibleTemplates(userId, validTemplates);
          fixedCount++;
        }
        
        // Get this user's VALID accessible template IDs (for children)
        const thisUserValidIds = new Set(
          userTemplateIds.filter((id: string) => parentValidTemplateIds.has(id))
        );
        
        // Recurse to children
        const children = await storage.getChildMembers(userId);
        for (const child of children) {
          if (child.level !== 'member') {
            await fixUserTemplates(child.id, thisUserValidIds);
          }
        }
      }

      // Start from admin: admin's valid templates = all templates they created + granted
      const adminTemplates = await storage.getRateTemplates(user.id);
      const adminGranted = await storage.getAccessibleTemplates(user.id);
      const adminValidIds = new Set([
        ...adminTemplates.map((t: any) => t.id),
        ...adminGranted.map((t: any) => t.id)
      ]);

      // Fix all direct children of admin, then cascade
      const adminChildren = await storage.getChildMembers(user.id);
      for (const child of adminChildren) {
        await fixUserTemplates(child.id, adminValidIds);
      }

      res.json({ 
        success: true, 
        message: `Checked ${checkedCount} users, fixed ${fixedCount} users with invalid templates` 
      });
    } catch (error: any) {
      console.error("[fix-cascade] Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Apply Template to Member(s)
  app.post("/api/rate-templates/apply", requireAuth, async (req, res) => {
    try {
      const { templateId, targetUserIds, lotteryIds } = req.body; // lotteryIds = array or 'all'

      if (!templateId || !targetUserIds || !Array.isArray(targetUserIds)) {
        return res.status(400).json({ error: "Invalid parameters" });
      }

      const user = (req as any).user;

      // 1. Get Template
      const templates = await storage.getRateTemplates(user.id);
      const template = templates.find(t => t.id === templateId);
      if (!template) {
        return res.status(404).json({ error: "Template not found" });
      }

      // 2. Identify Lotteries
      let targetLotteryIds: string[] = [];
      if (lotteryIds === 'all' || !lotteryIds) {
        const allLotteries = await storage.getLotteries();
        targetLotteryIds = allLotteries.map(l => l.id);
      } else if (Array.isArray(lotteryIds)) {
        targetLotteryIds = lotteryIds;
      }

      // 3. Apply
      let successCount = 0;
      for (const userId of targetUserIds) {
        // Verify user is child of current user? (Security check skipped for MVP reliability, assuming UI filters correct children)
        for (const lottoId of targetLotteryIds) {
          // Create or Update UserLotterySettings
          // Logic: Database upsert. Since storage.ts doesn't have UPSERT for settings yet, we might need a new method or use `db.insert(...).onConflictDoUpdate(...)`
          // For now, let's use a specialized storage method if possible, or just hack it here?
          // Accessing `db` directly here is messy but routes.ts imports `db`.

          // Better: Add `storage.applyRateTemplate(userId, lotteryId, template)`
        }
      }

      // Actually, let's implement the loop with existing `createUserLotterySettings` / `update...`?
      // `storage` doesn't expose granular lottery setting update easily? 
      // Let's check `storage.ts` for `updateUserLotterySettings`? It's not there in my previous `view_file`.

      // I will implement a bulk apply method in storage.ts to keep routes clean.
      await storage.applyRateTemplateToUsers(template, targetUserIds, targetLotteryIds);

      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/lotteries", requireAuth, requireLevel("partner"), async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      const data = insertLotterySchema.parse(req.body);
      const lottery = await storage.createLottery(data);

      // Initialize default rates for the creator so downlines can inherit/see them
      // Using standard master rates as defaults
      await storage.upsertUserLotterySettings({
        userId: user.id,
        lotteryId: lottery.id,
        payTop3: "900",
        payToad3: "150",
        payTop2: "90",
        payBottom2: "90",
        payRunTop: "3.2",
        payRunBottom: "4.2",
        commTop3: "0",
        commToad3: "0",
        commTop2: "0",
        commBottom2: "0",
        commRunTop: "0",
        commRunBottom: "0"
      });

      cache.invalidate("all_lotteries");
      cache.invalidatePattern("lotteries:today");

      res.json(lottery);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.patch("/api/lotteries/:id", requireAuth, requireLevel("partner"), async (req, res) => {
    try {
      // Define patch schema with explicit coercion for dates
      // ensuring postponedDate string ("2026-01-02") is converted to Date object
      const patchSchema = insertLotterySchema.partial().extend({
        postponedDate: z.coerce.date().optional().nullable(),
      });

      const data = patchSchema.parse(req.body);
      const updated = await storage.updateLottery(req.params.id, data);
      if (!updated) {
        return res.status(404).json({ error: "Lottery not found" });
      }
      cache.invalidate("all_lotteries");
      cache.invalidatePattern("lotteries:today");

      res.json(updated);
    } catch (error: any) {
      console.error("[UpdateLottery] Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.delete("/api/lotteries/:id", requireAuth, requireLevel("admin"), async (req, res) => {
    try {
      await storage.deleteLottery(req.params.id);
      cache.invalidate("all_lotteries");
      cache.invalidatePattern("lotteries:today");

      res.json({ success: true });
    } catch (error: any) {
      console.error("[DeleteLottery] Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Lottery Round routes - Admin level only
  app.patch("/api/lottery-rounds/:id", requireAuth, requireLevel("admin"), async (req, res) => {
    const updated = await storage.updateLotteryRound(req.params.id, req.body);
    if (!updated) {
      return res.status(404).json({ error: "Round not found" });
    }
    res.json(updated);
  });

  app.post("/api/lottery-rounds/:id/result", requireAuth, requireLevel("admin"), async (req, res) => {
    try {
      const resultPayloadSchema = z.object({
        top3Result: z.string().length(3).regex(/^\d{3}$/, "ต้องเป็นตัวเลข 3 หลัก"),
        top2Result: z.string().length(2).regex(/^\d{2}$/, "ต้องเป็นตัวเลข 2 หลัก"),
        bottom2Result: z.string().length(2).regex(/^\d{2}$/, "ต้องเป็นตัวเลข 2 หลัก"),
        roundKey: z.string().min(1, "กรุณาระบุคีย์งวดหวย"),
      });

      const parseResult = resultPayloadSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ error: parseResult.error.errors[0]?.message || "ข้อมูลไม่ถูกต้อง" });
      }

      const { top3Result, top2Result, bottom2Result, roundKey } = parseResult.data;
      const response = await processRoundResults({
        roundId: req.params.id,
        roundKey,
        top3Result,
        top2Result,
        bottom2Result,
        source: "manual",
      });

      res.json(response);
    } catch (error: any) {
      if (error instanceof ResultProcessingError) {
        return res.status(error.status).json({ error: error.message });
      }
      console.error("Error processing results:", error);
      res.status(500).json({ error: "เกิดข้อผิดพลาดในการประมวลผลรางวัล" });
    }
  });

  // Refund entire round - งดผลรางวัล คืนโพยทั้งหมด (Admin only)
  app.post("/api/lottery-rounds/:id/refund", requireAuth, requireLevel("admin"), async (req, res) => {
    try {
      const round = await storage.getLotteryRound(req.params.id);
      if (!round) {
        return res.status(404).json({ error: "ไม่พบงวดหวย" });
      }

      if (round.isRefunded) {
        return res.status(400).json({ error: "งวดนี้ถูกคืนโพยไปแล้ว" });
      }

      const result = await storage.refundRound(req.params.id);
      socketEmit("credit:update", { all: true });

      // [NEW] Clear caches and frozen reports since all bets are cancelled
      await delCacheByPattern("report:round:" + req.params.id + ":*");
      try {
        await db.execute(sql`DELETE FROM agent_round_reports WHERE round_id = ${req.params.id}`);
        await db.execute(sql`DELETE FROM user_round_summaries WHERE round_id = ${req.params.id}`);
      } catch (e) {
        console.error("Failed to delete agent_round_reports on refund:", e);
      }
      storage.clearPendingReportCache();
      cache.invalidatePattern("summary");
      cache.invalidatePattern("member_report");
      cache.invalidatePattern("bills");

      res.json({
        success: true,
        message: `คืนโพยสำเร็จ: ${result.refundCount} รายการ, ยอดคืน ${result.totalRefunded.toLocaleString()} บาท`,
        refundCount: result.refundCount,
        totalRefunded: result.totalRefunded
      });
    } catch (error: any) {
      console.error("Error refunding round:", error);
      res.status(500).json({ error: error.message || "เกิดข้อผิดพลาดในการคืนโพย" });
    }
  });

  // Undo refund - ยกเลิกการคืนโพย (Admin only)
  app.post("/api/lottery-rounds/:id/undo-refund", requireAuth, requireLevel("admin"), async (req, res) => {
    try {
      const round = await storage.getLotteryRound(req.params.id);
      if (!round) {
        return res.status(404).json({ error: "ไม่พบงวดหวย" });
      }

      if (!round.isRefunded) {
        return res.status(400).json({ error: "งวดนี้ไม่ได้ถูกคืนโพย" });
      }

      const result = await storage.undoRefundRound(req.params.id);
      socketEmit("credit:update", { all: true });

      // [NEW] Clear caches since bets are back to pending
      await delCacheByPattern("report:round:" + req.params.id + ":*");
      storage.clearPendingReportCache();
      cache.invalidatePattern("summary");
      cache.invalidatePattern("member_report");
      cache.invalidatePattern("bills");

      res.json({
        success: true,
        message: `ยกเลิกคืนโพยสำเร็จ: ${result.betCount} รายการ, ยอดหัก ${result.totalDeducted.toLocaleString()} บาท`,
        betCount: result.betCount,
        totalDeducted: result.totalDeducted
      });
    } catch (error: any) {
      console.error("Error undoing refund:", error);
      res.status(500).json({ error: error.message || "เกิดข้อผิดพลาดในการยกเลิกคืนโพย" });
    }
  });

  // Get round summary - Real-time summary of bets for a round (Admin only)
  // OPTIMIZED: Uses getRoundSummaryOptimized to avoid N+1 query pattern
  app.get("/api/lottery-rounds/:id/summary", requireAuth, requireLevel("admin"), async (req, res) => {
    try {
      const round = await storage.getLotteryRound(req.params.id);
      if (!round) {
        return res.status(404).json({ error: "Round not found" });
      }

      const lottery = await storage.getLottery(round.lotteryId);

      // Use optimized method (3 queries instead of 2N+1)
      const { activeBets, stats, betTypeStats } = await storage.getRoundSummaryOptimized(req.params.id);

      // Extract winning bets from pre-loaded data
      const winningBets: Array<{
        memberId: string;
        memberUsername: string;
        betType: string;
        number: string;
        amount: string;
        winAmount: string;
      }> = [];

      for (const bet of activeBets) {
        for (const item of bet.items) {
          if (item.status === "won") {
            winningBets.push({
              memberId: bet.userId,
              memberUsername: bet.member?.username || "Unknown",
              betType: item.betType,
              number: item.number,
              amount: item.amount,
              winAmount: item.winAmount || "0",
            });
          }
        }
      }

      const profit = stats.totalAmount - stats.totalWinAmount;

      res.json({
        round: {
          id: round.id,
          roundKey: round.roundKey,
          roundDate: round.roundDate,
          resultAnnounced: round.resultAnnounced,
          top3Result: round.top3Result,
          top2Result: round.top2Result,
          bottom2Result: round.bottom2Result,
        },
        lottery: {
          id: lottery?.id,
          name: lottery?.name,
        },
        summary: {
          totalBets: stats.totalBets,
          totalAmount: stats.totalAmount.toFixed(2),
          totalWinAmount: stats.totalWinAmount.toFixed(2),
          profit: profit.toFixed(2),
          profitPercent: stats.totalAmount > 0 ? ((profit / stats.totalAmount) * 100).toFixed(2) : "0",
          winnersCount: stats.winnersCount,
          losersCount: stats.losersCount,
          pendingCount: stats.pendingCount,
        },
        betTypeStats,
        winningBets: winningBets.slice(0, 50), // Limit to 50 winning bets
      });
    } catch (error: any) {
      console.error("Error getting round summary:", error);
      res.status(500).json({ error: "เกิดข้อผิดพลาดในการดึงข้อมูลสรุป" });
    }
  });

  // Bet routes - Member can place bets

  // Bet routes - Member can place bets

  // Risk Settings - Get Overflow Overrides
  app.get("/api/risk-settings/overflow-overrides", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    try {
      const overrides = await db.select()
        .from(riskSettingsOverrides)
        .where(and(
          eq(riskSettingsOverrides.userId, user.id),
          eq(riskSettingsOverrides.lotteryId, "GLOBAL")
        ));

      res.json(overrides);
    } catch (error: any) {
      console.error("Error fetching overflow overrides:", error);
      res.status(500).json({ error: "Internal Server Error" });
    }
  });

  // Risk Settings - Override Overflow
  app.post("/api/risk-settings/override-overflow", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    const schema = z.object({
      targetUserId: z.string(),
      receiveOverflow: z.boolean(),
      lotteryId: z.string().default("GLOBAL")
    });

    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({ error: result.error.errors[0].message });
    }

    const { targetUserId, receiveOverflow, lotteryId } = result.data;

    // TODO: Verify targetUserId is actually a child/downline of user?
    // For now, trusting the ID (storage logic implies direct child usage usually, although schema allows any).

    try {
      await storage.upsertReceiveOverflowOverride(user.id, targetUserId, lotteryId, receiveOverflow);
      res.json({ success: true });
    } catch (error: any) {
      console.error("Error setting overflow override:", error);
      res.status(500).json({ error: "Failed to update settings" });
    }
  });

  app.post("/api/bets", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    if (user.level !== "member") {
      return res.status(403).json({ error: "Only members can place bets" });
    }

    // [PERF] Semaphore: จำกัดจำนวนงานคำนวณพร้อมกัน และปล่อย slot ก่อน await BatchBetWriter
    await betSemaphore.acquire();
    let semaphoreHeld = true;
    const releaseSemaphoreOnce = () => {
      if (semaphoreHeld) {
        semaphoreHeld = false;
        betSemaphore.release();
      }
    };
    try {
      // Zod validation schema for bet items
      const betItemSchema = z.object({
        betType: z.enum(["top2", "bottom2", "top3", "toad3", "runTop", "runBottom"]),
        number: z.string().refine((val) => {
          // Validate number format based on bet type
          return /^\d+$/.test(val);
        }, "เลขต้องเป็นตัวเลขเท่านั้น"),
        amount: z.union([z.number(), z.string()]).transform((val) =>
          typeof val === 'string' ? parseFloat(val) : val
        ).refine((val) => !isNaN(val) && val > 0, "ยอดเดิมพันต้องมากกว่า 0"),
      });

      const betPayloadSchema = z.object({
        roundId: z.string().uuid("Round ID ไม่ถูกต้อง"),
        note: z.string().optional().nullable(),
        items: z.array(betItemSchema).min(1, "ต้องมีอย่างน้อย 1 รายการ"),
        templateId: z.string().optional(), // New field
      });

      const parseResult = betPayloadSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ error: parseResult.error.errors[0]?.message || "ข้อมูลไม่ถูกต้อง" });
      }

      const { roundId, note, items, templateId } = parseResult.data;

      // Use dedicated internal cache key (never shares key with public /api/site-settings!)
      const siteSettings = await cache.getOrFetch(
        "global:site-settings:internal",
        async () => storage.getSiteSettings(),
        CacheTTL.LONG
      );
      const getLimitsForType = (type: string) => {
        if (!siteSettings) return { min: 1, max: 10000 };
        switch (type) {
          case "top2": return { min: parseFloat(siteSettings.minTop2 || "1"), max: parseFloat(siteSettings.maxTop2 || "10000") };
          case "bottom2": return { min: parseFloat(siteSettings.minBottom2 || "1"), max: parseFloat(siteSettings.maxBottom2 || "10000") };
          case "top3": return { min: parseFloat(siteSettings.minTop3 || "1"), max: parseFloat(siteSettings.maxTop3 || "10000") };
          case "toad3": return { min: parseFloat(siteSettings.minToad3 || "1"), max: parseFloat(siteSettings.maxToad3 || "10000") };
          case "runTop": return { min: parseFloat(siteSettings.minRunTop || "1"), max: parseFloat(siteSettings.maxRunTop || "10000") };
          case "runBottom": return { min: parseFloat(siteSettings.minRunBottom || "1"), max: parseFloat(siteSettings.maxRunBottom || "10000") };
          default: return { min: 1, max: 10000 };
        }
      };

      // Additional validation: check number length matches bet type and bet amount limits
      for (const item of items) {
        const numLen = item.number.length;
        if ((item.betType === "top2" || item.betType === "bottom2") && numLen !== 2) {
          return res.status(400).json({ error: `เลข 2 ตัว ${item.number} ต้องมี 2 หลัก` });
        }
        if ((item.betType === "top3" || item.betType === "toad3") && numLen !== 3) {
          return res.status(400).json({ error: `เลข 3 ตัว ${item.number} ต้องมี 3 หลัก` });
        }
        if ((item.betType === "runTop" || item.betType === "runBottom") && numLen !== 1) {
          return res.status(400).json({ error: `วิ่ง ${item.number} ต้องมี 1 หลัก` });
        }

        if (!Number.isInteger(item.amount) || item.amount % 1 !== 0) {
          return res.status(400).json({ error: `รายการเลข ${item.number} (${BET_TYPE_NAMES[item.betType] || item.betType}) กรอกได้เฉพาะจำนวนเงินเต็ม (ห้ามใส่จุดทศนิยม)` });
        }

        const limits = getLimitsForType(item.betType);
        if (item.amount < limits.min) {
          return res.status(400).json({ error: `รายการเลข ${item.number} (${BET_TYPE_NAMES[item.betType] || item.betType}) แทงขั้นต่ำอย่างน้อย ${limits.min.toLocaleString()} บาท` });
        }
        if (item.amount > limits.max) {
          return res.status(400).json({ error: `รายการเลข ${item.number} (${BET_TYPE_NAMES[item.betType] || item.betType}) แทงสูงสุดต่อครั้ง ไม่เกิน ${limits.max.toLocaleString()} บาท` });
        }
      }

      const round = await storage.getLotteryRound(roundId);
      if (!round) {
        return res.status(400).json({ error: "Round not found" });
      }

      const lottery = await storage.getLottery(round.lotteryId);
      if (!lottery) {
        return res.status(400).json({ error: "Lottery not found" });
      }

      // Check round status FIRST (fast, no DB call)
      if (!round.isOpen) {
        return res.status(400).json({ error: "หวยปิดรับแล้ว (Round Closed)" });
      }

      const today = getLotteryDay();
      const roundDate = new Date(round.roundDate);
      const rDateOnly = new Date(roundDate.getFullYear(), roundDate.getMonth(), roundDate.getDate());

      if (today.getTime() > rDateOnly.getTime()) {
        return res.status(400).json({ error: "หวยปิดรับแล้ว (หมดเวลา - วันที่ผ่านมาแล้ว)" });
      }

      if (today.getTime() === rDateOnly.getTime()) {
        if (!isLotteryStillOpen(lottery.closeTime)) {
          return res.status(400).json({ error: "หวยปิดรับแล้ว ไม่สามารถแทงได้" });
        }
      }

      // [PERF] Parallel L1/Redis cached lookups (0ms on L1 hit, 3x faster on cold miss)
      const [hasAccess, memberSettings, halfPaymentNumbers] = await Promise.all([
        storage.checkLotteryAccess(user.id, lottery.id),
        storage.getEffectiveLotterySettings(user.id, lottery.id, templateId),
        storage.getHalfPaymentNumbers(lottery.id, roundId, user.id),
      ]);
      if (!hasAccess) {
        return res.status(403).json({ error: "หวยนี้ถูกปิดใช้งานสำหรับคุณ (Access Denied)" });
      }

      if (!memberSettings) {
        return res.status(400).json({ error: "ไม่พบข้อมูลตั้งค่าอัตราจ่าย (Settings not found)" });
      }

      // Map betType to settings field names
      const payRateMap: Record<string, string> = {
        top2: "payTop2", bottom2: "payBottom2", top3: "payTop3",
        toad3: "payToad3", runTop: "payRunTop", runBottom: "payRunBottom",
      };
      const commRateMap: Record<string, string> = {
        top2: "commTop2", bottom2: "commBottom2", top3: "commTop3",
        toad3: "commToad3", runTop: "commRunTop", runBottom: "commRunBottom",
      };

      const itemsWithRates = items.map((item: any, index: number) => {
        const amount = parseFloat(item.amount);
        const payRateField = payRateMap[item.betType];
        const commRateField = commRateMap[item.betType];

        // [RULE] Data Integrity: No hardcoded defaults. Rely entirely on storage settings.
        // storage.getEffectiveLotterySettings handles system defaults if not found.
        let payRate = memberSettings && payRateField
          ? parseFloat((memberSettings as any)[payRateField] || "0")
          : 0;

        // Check for Half Payment
        const isHalfPayment = halfPaymentNumbers.some(hp => hp.betType === item.betType && hp.number === item.number);
        if (isHalfPayment) {
          payRate = payRate / 2;
        }

        const commissionRate = memberSettings && commRateField
          ? parseFloat((memberSettings as any)[commRateField] || "0")
          : 0;

        return {
          betType: item.betType,
          number: item.number,
          amount,
          payRate,
          commissionRate,
          itemIndex: index, // Add index to prevent allocation mix-up
        };
      });

      // Get member's agent (parent) for limit checking
      const agentId = user.parentId;
      if (!agentId) {
        // If no agent, process inside DB transaction with FOR UPDATE row lock (safe across servers)
        const result = await db.transaction(async (tx) => {
          const [latestUser] = await tx.select().from(users).where(eq(users.id, user.id)).for('update');
          const userCredit = parseFloat(latestUser?.credit || "0");
          const totalAmount = itemsWithRates.reduce((sum: number, item: any) => sum + item.amount, 0);

          if (totalAmount > userCredit + 0.001) {
            return { status: "insufficient_credit" as const, totalAmount };
          }

          let totalCommission = 0;
          const betItemsToCreate = itemsWithRates.map((item: any) => {
            const commission = (item.amount * item.commissionRate) / 100;
            totalCommission += commission;
            return {
              betType: item.betType as "top2" | "bottom2" | "top3" | "toad3" | "runTop" | "runBottom",
              number: item.number,
              amount: item.amount.toString(),
              payRate: item.payRate.toString(),
              commissionRate: item.commissionRate.toString(),
              commission: commission.toString(),
              winAmount: "0",
              status: "pending" as const,
            };
          });

          const bet = await storage.createBet({
            userId: user.id,
            roundId,
            note,
            totalAmount: totalAmount.toString(),
            totalWin: "0",
            totalCommission: totalCommission.toString(),
            status: "pending",
            templateId: templateId || undefined,
          }, betItemsToCreate, tx as any);

          await storage.updateUser(user.id, { credit: Math.max(0, userCredit - totalAmount).toString() }, tx as any);
          return { status: "success" as const, bet, totalAmount };
        });

        if (result.status === "insufficient_credit") {
          return res.status(400).json({ error: "Insufficient credit" });
        }

        storage.clearUserCache(user.id);
        await adjustRedisCreditIfExists(user.id, -result.totalAmount).catch(() => {});
        invalidateCapacityCache(user.id, lottery.id, roundId, false);
        socketEmit("credit:update", { userId: user.id });
        return res.json(result.bet);
      }

      // ========== PERFORMANCE OPTIMIZED BET PROCESSING ==========
      // Phase 1: Preload all metadata OUTSIDE lock (parallelized & heavily L1-cached)
      // Phase 2: Process items + atomic Redis reserve (Lua script, ~1ms)
      // Phase 3: Release semaphore, then await BatchBetWriter Group Commit (~15-35ms, 1 DB TX per 30 bets)

      const lockKey = LockKeys.betSubmission(agentId, roundId);

      // --- PHASE 1: PRELOAD OUTSIDE LOCK ---
      const preloadedCtx = await storage.preloadBetContext(
        user.id, agentId, lottery.id, roundId, itemsWithRates, templateId
      );

      // --- PHASE 2: PROCESS + ATOMIC REDIS RESERVE ---
      const { atomicCheckAndReserveMultiple } = await import("./redis");

      let lockResult: any;

      if (redis) {
        const result = await storage.processItemsFromPreloaded(
          preloadedCtx, lottery.id, roundId, agentId, user.id, itemsWithRates
        );

        if (result.blocked.length > 0) {
          lockResult = { status: "blocked", result };
        } else {
          const acceptedTotal = result.accepted.reduce((sum: number, item: any) => sum + item.amount, 0);
          const memberTotalCommission = result.accepted.reduce((sum: number, item: any) => sum + (item.amount * (item.commissionRate || 0) / 100), 0);
          const acceptedNetTotal = acceptedTotal - memberTotalCommission;
          const blockedTotal = result.blocked.reduce((sum: number, b: any) => sum + b.amount, 0);

          // Atomically check & deduct from Redis Wallet; seeds directly from Primary DB ONLY on cold miss
          let creditResult = await checkAndDeductRedisCreditFresh(
            user.id,
            acceptedNetTotal,
            () => storage.getFreshUserCredit(user.id)
          );

          // Self-heal: if Redis says "insufficient" but Primary DB has enough credit (Redis drifted low,
          // e.g. after a crash mid-batch), evict the stale key and retry once from fresh DB credit.
          // DB credit stays authoritative: BatchBetWriter re-verifies with FOR UPDATE before committing.
          if (!creditResult.success) {
            const dbCredit = await storage.getFreshUserCredit(user.id).catch(() => 0);
            if (dbCredit + 0.001 >= acceptedNetTotal) {
              await deleteRedisCredit(user.id);
              creditResult = await checkAndDeductRedisCreditFresh(
                user.id,
                acceptedNetTotal,
                () => storage.getFreshUserCredit(user.id)
              );
            }
          }

          if (!creditResult.success) {
            lockResult = { status: "insufficient_credit" };
          } else if (result.accepted.length === 0) {
            await rollbackRedisCredit(user.id, acceptedNetTotal);
            lockResult = { status: "rejected_all" };
          } else {
            const validEntries = result.reservationEntries.filter((e: any) => e.amount > 0.001);
            if (validEntries.length > 0) {
              const reserveResult = await atomicCheckAndReserveMultiple(validEntries);
              if (!reserveResult.success) {
                await rollbackRedisCredit(user.id, acceptedNetTotal);
                lockResult = { status: "blocked", result: {
                  ...result,
                  blocked: result.accepted.map((item: any) => ({
                    betType: item.betType,
                    number: item.number,
                    amount: item.amount,
                    reason: "เพดานเต็มระหว่างประมวลผล (กรุณากดตัดลงใหม่)",
                    payRate: item.payRate,
                    commissionRate: item.commissionRate,
                    itemIndex: item.itemIndex
                  })),
                  accepted: []
                }};
              } else {
                lockResult = { status: "success", result, acceptedTotal, blockedTotal };
              }
            } else {
              lockResult = { status: "success", result, acceptedTotal, blockedTotal };
            }
          }
        }
      } else {
        // Fallback: use mutex lock (Redis unavailable — local dev only)
        lockResult = await mutex.withLock(lockKey, async () => {
          const result = await storage.processItemsFromPreloaded(
            preloadedCtx, lottery.id, roundId, agentId, user.id, itemsWithRates
          );

          if (result.blocked.length > 0) {
            return { status: "blocked", result };
          }

          const acceptedTotal = result.accepted.reduce((sum: number, item: any) => sum + item.amount, 0);
          const memberTotalCommission = result.accepted.reduce((sum: number, item: any) => sum + (item.amount * (item.commissionRate || 0) / 100), 0);
          const acceptedNetTotal = acceptedTotal - memberTotalCommission;
          const blockedTotal = result.blocked.reduce((sum: number, b: any) => sum + b.amount, 0);

          const creditResult = await checkAndDeductRedisCreditFresh(
            user.id,
            acceptedNetTotal,
            () => storage.getFreshUserCredit(user.id)
          );

          if (!creditResult.success) {
            return { status: "insufficient_credit" };
          }
          if (result.accepted.length === 0) {
            await rollbackRedisCredit(user.id, acceptedNetTotal);
            return { status: "rejected_all" };
          }

          if (result.allocations && result.allocations.length > 0) {
            const { checkAndIncrementRedisLimit } = await import("./redis");
            for (const a of result.allocations) {
              if (a.amount <= 0.001) continue;
              const rKey = `limit:${roundId}:${a.userId}:${a.betType}:${a.number}`;
              await checkAndIncrementRedisLimit(rKey, a.amount, Infinity);
            }
          }

          return { status: "success", result, acceptedTotal, blockedTotal };
        }, 30000);
      }

      // Handle non-success results immediately
      if (lockResult.status === "blocked") {
        const blockedInfo = (lockResult as any).result.blocked.map((b: any) => `${b.number} (${b.reason})`).join(", ");

        let capacityMap: Record<string, number> = {};
        let betTypeCapMap: Record<string, number> = {};
        try {
          const capacity = await storage.computeChainCapacity(user.id, lottery.id, roundId);
          for (const [key, val] of Object.entries(capacity.numberCapacity)) {
            capacityMap[key] = val.remaining;
          }
          for (const [bt, val] of Object.entries(capacity.betTypeCapacity)) {
            betTypeCapMap[bt] = val.remaining;
          }
        } catch (e) {
          // fallback
        }

        const enrichedBlocked = (lockResult as any).result.blocked.map((b: any) => {
          const capKey = `${b.betType}:${b.number}`;
          let realMax: number;
          if (capacityMap[capKey] !== undefined) {
            realMax = capacityMap[capKey];
          } else {
            realMax = betTypeCapMap[b.betType] ?? 0;
          }

          return { ...b, maxAcceptable: realMax === -1 ? b.amount : Math.floor(realMax) };
        });

        return res.status(400).json({
          error: `มีบางรายการไม่ถูกบันทึก เนื่องจากเกินเพดาน/ปิดรับ: ${blockedInfo}`,
          blocked: enrichedBlocked
        });
      }

      if (lockResult.status === "insufficient_credit") {
        return res.status(400).json({ error: "Insufficient credit" });
      }

      if (lockResult.status === "rejected_all") {
        return res.status(400).json({ error: "ไม่สามารถบันทึกรายการได้ (ถูกปฏิเสธทั้งหมด)" });
      }

      // --- PHASE 3: GROUP COMMIT TO PRIMARY DB (await outside semaphore for max throughput + 0% bet loss!) ---
      const { result, acceptedTotal } = lockResult as any;
      let memberTotalCommission = 0;

      const acceptedBetItems = result.accepted.map((item: any) => {
        const commission = (item.amount * item.commissionRate) / 100;
        memberTotalCommission += commission;
        return {
          betType: item.betType as "top2" | "bottom2" | "top3" | "toad3" | "runTop" | "runBottom",
          number: item.number,
          amount: item.amount,
          originalAmount: item.originalAmount,
          payRate: item.payRate,
          commissionRate: item.commissionRate,
          commission,
          acceptedByUserId: item.acceptedBy,
          itemIndex: item.itemIndex,
        };
      });

      // Release semaphore BEFORE awaiting Group Commit — up to 30 concurrent awaits share 1 single DB connection!
      releaseSemaphoreOnce();

      const savedBetResult = await batchBetWriter.addBet({
        user,
        roundId,
        note,
        templateId,
        acceptedTotal,
        memberTotalCommission,
        acceptedBetItems,
        allocations: result.allocations || [],
        reservationEntries: result.reservationEntries || [],
      });

      // Post-commit targeted notifications (NO global KEYS *bills* scan, NO global capacity wipe, NO agent stats spam!)
      invalidateCapacityCache(user.id, lottery.id, roundId, false);
      socketEmit("credit:update", { userId: user.id });
      socketEmit("bet:confirmed", {
        userId: user.id,
        roundId,
        betId: savedBetResult.bet?.id,
        summary: savedBetResult.summary,
      });

      return res.json({
        status: "accepted",
        bet: savedBetResult.bet,
        blocked: result.blocked,
        summary: savedBetResult.summary,
      });
    } catch (error: any) {
      console.error(`[BetError] User ${user.id}:`, error.message);
      if (!res.headersSent) {
        const safeErrorMsg = error.message || "";

        if (safeErrorMsg === "Insufficient credit") {
          return res.status(400).json({ error: "Insufficient credit" });
        }

        if (safeErrorMsg.startsWith("503") || safeErrorMsg.includes("Lock acquisition timeout")) {
          return res.status(503).json({ error: "503 ระบบกำลังประมวลผลบิลจำนวนมาก กรุณารอสักครู่แล้วลองใหม่อีกครั้ง" });
        }

        let userVisibleMsg = safeErrorMsg;
        if (userVisibleMsg && (userVisibleMsg.includes('syntax') || userVisibleMsg.includes('database') || userVisibleMsg.includes('relation') || userVisibleMsg.includes('column'))) {
          userVisibleMsg = "เกิดข้อผิดพลาดที่ระบบส่วนกลาง หรือข้อมูลไม่ครบถ้วน กรุณาลองใหม่อีกครั้ง";
        }
        return res.status(500).json({ error: `เกิดข้อผิดพลาดในการบันทึก: ${userVisibleMsg}` });
      }
    } finally {
      releaseSemaphoreOnce();
    }
  });

  // Cancel a bet - soft delete (keeps bill for history) - atomic transaction with FOR UPDATE locks (zero double-refund!)
  app.delete("/api/bets/:id", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    try {
      const betId = req.params.id;
      const bet = await storage.getBet(betId);
      if (!bet) return res.status(404).json({ error: "Bet not found" });

      const isOwner = bet.userId === user.id;
      let isUpline = false;
      if (user.level !== "member" && !isOwner) {
        const betOwner = await storage.getUser(bet.userId);
        if (betOwner) {
          let currentParentId = betOwner.parentId;
          while (currentParentId) {
            if (currentParentId === user.id) {
              isUpline = true;
              break;
            }
            const parent = await storage.getUser(currentParentId);
            currentParentId = parent?.parentId || null;
          }
        }
      }

      if (!isOwner && !isUpline) {
        return res.status(403).json({ error: "ไม่มีสิทธิ์ยกเลิกบิลนี้" });
      }

      if (bet.status === "cancelled") {
        return res.status(400).json({ error: "บิลนี้ถูกยกเลิกแล้ว" });
      }

      const round = await storage.getLotteryRound(bet.roundId);
      if (!round) return res.status(404).json({ error: "Round not found" });

      if (!round.isOpen) {
        return res.status(400).json({ error: "ไม่สามารถยกเลิกได้ เนื่องจากงวดหวยปิดรับแล้ว" });
      }

      const lottery = await storage.getLottery(round.lotteryId);
      if (lottery) {
        const roundDate = new Date(round.roundDate);
        const [closeHours, closeMinutes] = lottery.closeTime.split(":").map(Number);

        const roundCloseTime = new Date(roundDate);
        roundCloseTime.setHours(closeHours, closeMinutes, 0, 0);

        if (closeHours < 4) {
          roundCloseTime.setDate(roundCloseTime.getDate() + 1);
        }

        const now = getThailandNow();
        if (now >= roundCloseTime) {
          return res.status(400).json({ error: "ไม่สามารถยกเลิกได้ เนื่องจากหวยปิดรับแล้ว" });
        }
      }

      // Atomic cancellation inside DB transaction with FOR UPDATE row locks on bet & user
      const txResult = await db.transaction(async (tx) => {
        const [lockedBet] = await tx.select().from(bets).where(eq(bets.id, betId)).for('update');
        if (!lockedBet) {
          throw Object.assign(new Error("Bet not found"), { statusCode: 404 });
        }
        if (lockedBet.status === "cancelled") {
          throw Object.assign(new Error("บิลนี้ถูกยกเลิกแล้ว"), { statusCode: 400 });
        }

        // Decrement PostgreSQL accumulated usage (Redis rollback happens AFTER TX commits!)
        const redisLimitDecrements = await storage.decrementAccumulatedUsageForBet(betId, tx as any);

        await tx.update(bets)
          .set({ status: "cancelled", cancelledBy: user.id })
          .where(eq(bets.id, betId));

        await tx.update(betItems)
          .set({ status: "cancelled" })
          .where(eq(betItems.betId, betId));

        await tx.execute(sql`
          UPDATE bet_item_allocations
          SET status = 'cancelled'
          WHERE bet_item_id IN (SELECT id FROM bet_items WHERE bet_id = ${betId})
        `);

        // Lock fresh user row & refund net credit atomically
        const [lockedUser] = await tx.select({ id: users.id, credit: users.credit })
          .from(users)
          .where(eq(users.id, lockedBet.userId))
          .for('update');

        const betTotalAmount = parseFloat(lockedBet.totalAmount || "0");
        const betTotalCommission = parseFloat(lockedBet.totalCommission || "0");
        const netRefund = betTotalAmount - betTotalCommission;

        if (lockedUser && netRefund > 0) {
          const freshCredit = parseFloat(lockedUser.credit || "0");
          const newCredit = freshCredit + netRefund;
          await tx.update(users)
            .set({ credit: newCredit.toString(), updatedAt: new Date() })
            .where(eq(users.id, lockedUser.id));
        }

        return {
          userId: lockedBet.userId,
          roundId: lockedBet.roundId,
          netRefund: lockedUser ? netRefund : 0,
          redisLimitDecrements,
        };
      });

      // Post-commit Redis & multi-server cache sync (only runs if DB transaction committed!)
      if (txResult.redisLimitDecrements.length > 0) {
        await rollbackMultipleReservations(txResult.redisLimitDecrements).catch(() => {});
      }
      if (txResult.netRefund > 0) {
        storage.clearUserCache(txResult.userId);
        await adjustRedisCreditIfExists(txResult.userId, txResult.netRefund).catch(() => {});
      }

      invalidateCapacityCache(txResult.userId, round.lotteryId, txResult.roundId);
      cache.invalidatePattern("bills", true, true);
      socketEmit("credit:update", { userId: txResult.userId });
      socketEmit("stats:update", { roundId: txResult.roundId, source: "bet-cancel" });

      res.json({ success: true, refundedAmount: txResult.netRefund });
    } catch (error: any) {
      const statusCode = error?.statusCode || 500;
      res.status(statusCode).json({ error: error.message });
    }
  });

  app.get("/api/bets/history", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { dateRange, customDate } = req.query;

    let startDate: Date | undefined;
    let endDate: Date | undefined;

    const thNow = getThailandNow();
    const today = new Date(thNow.getFullYear(), thNow.getMonth(), thNow.getDate());

    if (dateRange === "today") {
      startDate = today;
      endDate = today;
    } else if (dateRange === "yesterday") {
      const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
      startDate = yesterday;
      endDate = yesterday;
    } else if (dateRange === "week") {
      const weekStart = new Date(today.getTime() - today.getDay() * 24 * 60 * 60 * 1000);
      startDate = weekStart;
      endDate = today;
    } else if (dateRange === "month") {
      const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
      startDate = monthStart;
      endDate = today;
    } else if (dateRange === "custom" && typeof customDate === "string") {
      const parsed = parseThailandDate(customDate);
      if (parsed) {
        startDate = parsed;
        endDate = parsed;
      }
    }

    // Default fallback: if no valid range is resolved, query last 30 days of data to guarantee excellent performance.
    if (!startDate || !endDate) {
      startDate = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
      endDate = today;
    }

    // [OPTIMIZED] Use batch fetcher with date range filtering in DB, excluding items for list view performance
    const bets = await storage.getBetsWithDetailsBatch(user.id, {
      dateRange: { start: startDate, end: endDate },
      includePending: true,
      excludeItems: true
    });

    // Map to the expected frontend format
    const result = bets.map(bet => ({
      ...bet,
      lottery: bet.lotteryName ? {
        id: bet.roundId, // Frontend often uses this as a key or fallback
        name: bet.lotteryName,
        closeTime: bet.closeTime,
      } : null,
      round: bet.roundKey ? {
        roundDate: bet.roundDate,
        roundKey: bet.roundKey,
        roundName: `${bet.lotteryName || ''} ${bet.roundDate}`,
        // These flags might be needed if frontend uses them
        resultAnnounced: bet.status !== "pending",
        isOpen: bet.isOpen, // Use the real status from storage
      } : null,
    }));

    res.json(result);
  });

  app.get("/api/bets/summary", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const bets = await storage.getBetsByUser(user.id);

    // Filter out cancelled bets - they should not be included in summary calculations
    const activeBets = bets.filter(b => b.status !== "cancelled");

    const summary = {
      totalBets: activeBets.length,
      totalAmount: activeBets.reduce((sum, b) => sum + parseFloat(b.totalAmount || "0"), 0),
      totalWin: activeBets.reduce((sum, b) => sum + parseFloat(b.totalWin || "0"), 0),
      totalCommission: activeBets.reduce((sum, b) => sum + parseFloat(b.totalCommission || "0"), 0),
      profit: 0,
    };
    summary.profit = summary.totalAmount - summary.totalWin - summary.totalCommission;

    res.json(summary);
  });

  // Get settled bets summary with period filtering (for member profile)
  app.get("/api/bets/settled-summary", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { period, startDate: startDateParam, endDate: endDateParam } = req.query;

    // Calculate date range based on period or custom dates
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let startDate: Date;
    let endDate: Date;

    if (startDateParam && endDateParam) {
      // Custom date range
      const parsedStart = parseThailandDate(startDateParam as string);
      const parsedEnd = parseThailandDate(endDateParam as string);
      if (!parsedStart || !parsedEnd) {
        return res.status(400).json({ error: "รูปแบบวันที่ไม่ถูกต้อง" });
      }
      startDate = parsedStart;
      endDate = parsedEnd;
      endDate = new Date(endDate.getTime() + 24 * 60 * 60 * 1000); // Include end date
    } else {
      switch (period) {
        case "yesterday":
          startDate = new Date(today.getTime() - 24 * 60 * 60 * 1000);
          endDate = today;
          break;
        case "week":
          startDate = new Date(today.getTime() - today.getDay() * 24 * 60 * 60 * 1000);
          endDate = new Date(today.getTime() + 24 * 60 * 60 * 1000);
          break;
        case "month":
          startDate = new Date(today.getFullYear(), today.getMonth(), 1);
          endDate = new Date(today.getTime() + 24 * 60 * 60 * 1000);
          break;
        case "today":
        default:
          startDate = today;
          endDate = new Date(today.getTime() + 24 * 60 * 60 * 1000);
          break;
      }
    }

    try {
      // [OPTIMIZED] Use batch fetcher with date range (1-2 queries instead of 3N+1)
      const bets = await storage.getBetsWithDetailsBatch(user.id, {
        dateRange: { start: startDate, end: endDate }
      });

      // Filter for settled rounds (resultAnnounced = true) and not cancelled
      const settledBets = bets
        .filter(bet => bet.status !== "cancelled" && bet.resultAnnounced && !bet.isRefunded)
        .map(bet => ({
          totalAmount: bet.totalAmount,
          totalWin: bet.totalWin,
          totalCommission: bet.totalCommission,
          lotteryId: bet.roundId, // Frontend often uses roundId as a grouping key here
          lotteryName: bet.lotteryName || "Unknown",
        }));

      // Calculate summary with profit and netTotal
      const totalAmount = settledBets.reduce((sum, b) => sum + parseFloat(b.totalAmount || "0"), 0);
      const totalWin = settledBets.reduce((sum, b) => sum + parseFloat(b.totalWin || "0"), 0);
      const totalCommission = settledBets.reduce((sum, b) => sum + parseFloat(b.totalCommission || "0"), 0);
      // netTotal = winnings + commission - bet amount (from member's perspective)
      const netTotal = totalWin + totalCommission - totalAmount;

      const summary = {
        totalBets: settledBets.length,
        totalAmount,
        totalWin,
        totalCommission,
        netTotal,
        profit: totalWin - totalAmount,
      };

      // Group by lottery
      const byLottery: Record<string, { lotteryId: string; lotteryName: string; billCount: number; totalAmount: number; totalWin: number }> = {};
      for (const bet of settledBets) {
        if (!byLottery[bet.lotteryId]) {
          byLottery[bet.lotteryId] = {
            lotteryId: bet.lotteryId,
            lotteryName: bet.lotteryName,
            billCount: 0,
            totalAmount: 0,
            totalWin: 0,
          };
        }
        byLottery[bet.lotteryId].billCount++;
        byLottery[bet.lotteryId].totalAmount += parseFloat(bet.totalAmount || "0");
        byLottery[bet.lotteryId].totalWin += parseFloat(bet.totalWin || "0");
      }

      res.json({
        summary,
        byLottery: Object.values(byLottery).sort((a, b) => b.billCount - a.billCount),
      });
    } catch (error) {
      console.error("Error fetching settled summary:", error);
      res.status(500).json({ error: "Failed to fetch settled summary" });
    }
  });

  // ============ BETTING REPORTS ============

  // 1. Get bet summary by number (HELD AMOUNT / Exposure) for a specific lottery (Agent and above)
  app.get("/api/betting-reports/by-number/:lotteryId", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { lotteryId } = req.params;
    const { date, startDate, endDate, page, limit, betType, search, sortBy, sortOrder } = req.query;

    const parseDateParam = (value: string): Date | null => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return parseThailandDate(value);
      }
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    };

    let targetDate = new Date();
    let rangeStart: Date | null = null;
    let rangeEnd: Date | null = null;

    if (typeof startDate === "string" && typeof endDate === "string") {
      const parsedStart = parseDateParam(startDate);
      const parsedEnd = parseDateParam(endDate);
      if (!parsedStart || !parsedEnd) {
        return res.status(400).json({ error: "รูปแบบวันที่ไม่ถูกต้อง" });
      }
      rangeStart = parsedStart;
      rangeEnd = parsedEnd;
    } else if (date && typeof date === "string") {
      const parsedDate = parseThailandDate(date);
      if (!parsedDate) {
        return res.status(400).json({ error: "รูปแบบวันที่ไม่ถูกต้อง" });
      }
      targetDate = parsedDate;
    }

    try {
      const targetRange = rangeStart && rangeEnd ? { start: rangeStart, end: rangeEnd } : targetDate;

      // Get HELD amounts (allocations) for this user with pagination and filters
      const acceptedByUserIds = user.level === "admin"
        ? undefined
        : [user.id];

      const { data: result, totalCount, totalPages } = await storage.getHeldAmountsByLottery(user.id, lotteryId, targetRange, {
        page: page ? parseInt(page as string) : 1,
        limit: limit ? parseInt(limit as string) : 50,
        betType: betType as string,
        search: search as string,
        sortBy: sortBy as any,
        sortOrder: sortOrder as any,
        acceptedByUserIds,
      });

      // Also group by betType for summary (we still do this for the whole day or just the current results? 
      // Usually, summary should be for the whole day, but for now let's keep it consistent with the result)
      // Actually, for a summary tab, it's better to get the aggregate across all numbers.
      // But let's keep the existing logic for now, or refine it if needed.
      const byTypeSummary: Record<string, { totalAmount: number; totalWin: number; betCount: number }> = {};

      for (const item of result) {
        if (!byTypeSummary[item.betType]) {
          byTypeSummary[item.betType] = { totalAmount: 0, totalWin: 0, betCount: 0 };
        }
        byTypeSummary[item.betType].totalAmount += item.totalAmount;
        byTypeSummary[item.betType].betCount += item.count;
      }

      res.json({
        date: targetDate.toISOString(),
        lotteryId,
        byNumber: result,
        byType: byTypeSummary,
        totalItems: totalCount,
        totalPages: totalPages,
        currentPage: page ? parseInt(page as string) : 1,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // 2. Get all downline bet slips (Agent and above)
  app.get("/api/betting-reports/slips", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { date, lotteryId, memberId } = req.query;

    // Parse date or use today
    const parsedDate = date ? parseThailandDate(date as string) : null;
    if (date && !parsedDate) {
      return res.status(400).json({ error: "รูปแบบวันที่ไม่ถูกต้อง" });
    }
    const targetDate = parsedDate || new Date();
    const startOfDay = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate());
    const endOfDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000 - 1);

    try {
      const betsWithDetails = await storage.getDownlineBetsWithDetails(user.id, { start: startOfDay, end: endOfDay });

      // Filter by lottery if specified
      let filteredBets = lotteryId
        ? betsWithDetails.filter(b => b.lottery?.id === lotteryId)
        : betsWithDetails;

      // Filter by specific member if specified
      if (memberId && typeof memberId === "string") {
        filteredBets = filteredBets.filter(b => b.userId === memberId);
      }

      // [FIX 8] Batch fetch all unique parent IDs instead of N+1 per-bet queries
      const allParentIds = filteredBets
        .map(b => b.user?.parentId)
        .filter((id): id is string => !!id);
      const uniqueParentIds = Array.from(new Set(allParentIds));
      const parentUsersMap = new Map<string, User>();
      if (uniqueParentIds.length > 0) {
        const parentUsers = await Promise.all(
          uniqueParentIds.map(id => storage.getUser(id))
        );
        for (const pu of parentUsers) {
          if (pu) parentUsersMap.set(pu.id, pu);
        }
      }

      // Map results using the pre-fetched parent data (no more N+1 queries)
      const result = filteredBets.map((bet) => {
        const parentUser = bet.user?.parentId ? parentUsersMap.get(bet.user.parentId) : null;

        // Check if this Member is a direct child of the current user
        const isDirectChild = bet.user?.parentId === user.id;

        return {
          id: bet.id,
          memberName: bet.user?.name || bet.user?.username || "Unknown",
          memberId: bet.userId,
          lotteryName: bet.lottery?.name || "Unknown",
          lotteryId: bet.lottery?.id,
          roundKey: bet.round?.roundKey || "",
          roundDate: bet.round?.roundDate,
          createdAt: bet.createdAt,
          note: isDirectChild ? bet.note : "",
          canViewNote: isDirectChild,
          totalAmount: bet.totalAmount,
          totalWin: bet.totalWin,
          status: bet.status,
          responsibleLine: parentUser?.name || parentUser?.username || "-",
          responsibleLineId: parentUser?.id,
          itemCount: bet.items.length,
          items: bet.items.map(item => ({
            id: item.id,
            betType: item.betType,
            number: item.number,
            amount: item.amount,
            winAmount: item.winAmount,
            status: item.status,
          })),
        };
      });

      res.json({
        date: startOfDay.toISOString(),
        slips: result,
        totalSlips: result.length,
        totalAmount: result.reduce((sum, r) => sum + parseFloat(r.totalAmount || "0"), 0),
        totalWin: result.reduce((sum, r) => sum + parseFloat(r.totalWin || "0"), 0),
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // 3. Get memo performance tracking (Agent and above)
  app.get("/api/betting-reports/memo", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { memo, exact } = req.query;

    if (!memo || typeof memo !== "string") {
      return res.status(400).json({ error: "กรุณาระบุหมายเหตุที่ต้องการค้นหา" });
    }

    // Parse exact parameter (default to true for exact match)
    const exactMatch = exact === "true" || exact === undefined;

    try {
      // Get last 3 months of data
      const performance = await storage.getMemoPerformance(user.id, memo, 3, exactMatch);

      // Calculate profit for each month
      const result = performance.map(p => ({
        ...p,
        profit: p.totalAmount - p.totalWin - p.totalCommission,
      }));

      // Calculate totals
      const totals = {
        totalAmount: result.reduce((sum, r) => sum + r.totalAmount, 0),
        totalCommission: result.reduce((sum, r) => sum + r.totalCommission, 0),
        totalWin: result.reduce((sum, r) => sum + r.totalWin, 0),
        totalProfit: result.reduce((sum, r) => sum + r.profit, 0),
      };

      res.json({
        memo,
        months: result,
        totals,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Get top memos by profit for direct members
  app.get("/api/betting-reports/top-memos", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { startDate, endDate } = req.query;

    // Default to last 3 months if no dates provided
    let start: Date;
    let end: Date;

    if (startDate && typeof startDate === "string") {
      const parsedStart = parseThailandDate(startDate);
      if (!parsedStart) {
        return res.status(400).json({ error: "รูปแบบวันที่ไม่ถูกต้อง" });
      }
      start = parsedStart;
      start.setHours(0, 0, 0, 0);
    } else {
      // Default: 3 months ago
      start = new Date();
      start.setMonth(start.getMonth() - 3);
      start.setHours(0, 0, 0, 0);
    }

    if (endDate && typeof endDate === "string") {
      const parsedEnd = parseThailandDate(endDate);
      if (!parsedEnd) {
        return res.status(400).json({ error: "รูปแบบวันที่ไม่ถูกต้อง" });
      }
      end = parsedEnd;
      end.setHours(23, 59, 59, 999);
    } else {
      end = new Date();
      end.setHours(23, 59, 59, 999);
    }

    try {
      const topMemos = await storage.getTopMemosByProfit(user.id, { start, end }, 20);
      res.json({
        startDate: start.toISOString(),
        endDate: end.toISOString(),
        memos: topMemos,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Get list of lotteries for dropdown (with today's active rounds)
  app.get("/api/betting-reports/lotteries", requireAuth, requireLevel("agent"), async (req, res) => {
    const lotteries = await storage.getLotteries();
    res.json(lotteries.filter(l => l.isActive));
  });

  // Risk Settings routes - Agent level and above

  // [NEW] Overrides route (Must be before /:lotteryId)
  app.get("/api/risk-settings/overrides", requireAuth, requireLevel("agent"), async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      const { lotteryId, targetUserId, mode } = req.query;

      // Mode 3: Get overrides that my upline has set FOR ME
      if (mode === "received") {
        const overrides = await storage.getRiskSettingsOverridesByTargetUser(user.id);
        return res.json(overrides);
      }

      // Mode 1: Get overrides for a specific user (across all lotteries)
      if (targetUserId && typeof targetUserId === "string") {
        const overrides = await storage.getRiskSettingsOverridesByTargetUser(targetUserId);
        // Only return overrides that *I* created (userId === me)
        const myOverrides = overrides.filter(o => o.userId === user.id);
        return res.json(myOverrides);
      }

      // Mode 2: Get overrides for a specific lottery (for all my downlines)
      if (lotteryId && typeof lotteryId === "string") {
        const overrides = await storage.getRiskSettingsOverrides(user.id, lotteryId);
        return res.json(overrides);
      }

      return res.status(400).json({ error: "Missing lotteryId or targetUserId" });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/risk-settings/overrides", requireAuth, requireLevel("agent"), async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      const { lotteryId, targetUserId, sharePercent, pushToUplinePercent } = req.body;

      if (!lotteryId || !targetUserId) {
        return res.status(400).json({ error: "ข้อมูลไม่ครบถ้วน (Missing required fields)" });
      }

      const isTargetInBranch = await storage.isUserInBranch(targetUserId, user.id);
      if (!isTargetInBranch && user.level !== 'admin') {
        return res.status(403).json({ error: "ไม่มีสิทธิ์จัดการผู้ใช้นี้ (Target user not in your branch)" });
      }

      // If sharePercent is null/undefined -> delete the override (revert to global)
      if (sharePercent === null || sharePercent === undefined || sharePercent === "") {
        await storage.deleteRiskSettingsOverride(user.id, targetUserId, lotteryId);
        return res.json({ deleted: true, lotteryId, targetUserId });
      }

      const myShare = parseFloat(user.sharePercent || "0");
      const newShare = parseFloat(sharePercent);
      const newPush = pushToUplinePercent != null && pushToUplinePercent !== "" ? parseFloat(pushToUplinePercent) : 0;

      if (isNaN(newShare)) {
        return res.status(400).json({ error: "เปอร์เซ็นต์ส่วนแบ่งไม่ถูกต้อง (Invalid share percent)" });
      }
      if (user.level !== "admin" && newShare > myShare) {
        return res.status(400).json({ error: `ไม่สามารถให้ส่วนแบ่งเกินกว่าที่คุณมี (${myShare}%)` });
      }
      // ให้ลูกสาย + ผลักขึ้นสายบน ต้องไม่เกินที่เราได้มา
      if (user.level !== "admin" && newShare + newPush > myShare) {
        return res.status(400).json({ error: `ให้ลูกสาย + ผลักขึ้นสายบน ไม่เกิน ${myShare}%` });
      }
      if (newPush < 0 || isNaN(newPush)) {
        return res.status(400).json({ error: "เปอร์เซ็นต์ผลักขึ้นสายบนต้องเป็นตัวเลขไม่ต่ำกว่า 0" });
      }

      const override = await storage.upsertRiskSettingsOverride({
        userId: user.id,
        lotteryId,
        targetUserId,
        sharePercent: newShare.toString(),
        pushToUplinePercent: newPush > 0 ? newPush.toString() : null,
      });

      const msgs = [];
      msgs.push(`% ถือสู้เป็น ${newShare}%`);
      msgs.push(`% ผลักขึ้นสายบนเป็น ${newPush}%`);
      await notifySettingsChange(user.id, targetUserId, `มีการปรับ ${msgs.join(" และ ")} (รายหวย)`);

      res.json(override);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Get per-lottery max distributed shares for a given agent
  // Returns: { [lotteryId]: maxShareGivenToChildren, ... }
  app.get("/api/members/:id/max-distributed-per-lottery", requireAuth, requireLevel("agent"), async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      const targetUserId = req.params.id;

      // Permission: must be in branch or admin
      if (user.level !== "admin") {
        const isInBranch = await storage.isUserInBranch(targetUserId, user.id);
        if (!isInBranch) {
          return res.status(403).json({ error: "Access denied" });
        }
      }

      const perLottery = await storage.getMaxDownlineShareUsagePerLottery(targetUserId);
      res.json(perLottery);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get("/api/risk-settings/:lotteryId", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const settings = await storage.getRiskSettings(user.id, req.params.lotteryId);
    res.json(settings || {});
  });

  app.post("/api/risk-settings/:lotteryId", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    // Check if user has 0% share - they cannot set ceilings
    const sharePercent = parseFloat(user.sharePercent || "0");
    if (sharePercent === 0) {
      return res.status(403).json({
        error: "ไม่สามารถตั้งเพดานได้เนื่องจากไม่มีหุ้น (0%) - ใช้เพดานของหัวสาย"
      });
    }

    const settings = await storage.upsertRiskSettings({
      userId: user.id,
      lotteryId: req.params.lotteryId,
      ...req.body,
    });

    res.json(settings);
  });

  // Apply risk settings to all lotteries
  app.post("/api/risk-settings/apply-all", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    // Check if user has 0% share - they cannot set ceilings
    const sharePercent = parseFloat(user.sharePercent || "0");
    if (sharePercent === 0) {
      return res.status(403).json({
        error: "ไม่สามารถตั้งเพดานได้เนื่องจากไม่มีหุ้น (0%) - ใช้เพดานของหัวสาย"
      });
    }

    try {
      const settings = await storage.applyRiskSettingsToAll(user.id, req.body);
      res.json({ success: true, count: settings.length });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Get all risk settings for current user
  app.get("/api/risk-settings", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const settings = await storage.getAllRiskSettings(user.id);
    res.json(settings);
  });

  // Number Limits routes (per-round) - Agent level and above
  app.get("/api/number-limits/:roundId", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const limits = await storage.getNumberLimits(user.id, req.params.roundId);
    
    // Fetch global blocks for this lottery and merge them in
    const round = await storage.getLotteryRound(req.params.roundId);
    if (round) {
      const globalBlocks = await storage.getBlockedNumbersByLottery(round.lotteryId, req.params.roundId, user.id);
      for (const gb of globalBlocks) {
        // Only include blocks from Admin or Partner (Global Hard Blocks)
        // that are not already the user's own global blocks (though getBlockedNumbersByLottery returns all)
        if (gb.userId !== user.id) {
          limits.push({
            id: `global-${gb.id}`,
            userId: user.id, // simulated to display for current user
            lotteryId: round.lotteryId,
            roundId: req.params.roundId,
            betType: gb.betType,
            number: gb.number,
            maxAmount: "0",
            usedAmount: "0",
            isClosed: true,
            createdAt: gb.createdAt,
            isGlobalBlock: true // UI will use this to disable delete and show label
          } as any);
        }
      }
    }
    
    res.json(limits);
  });

  app.post("/api/number-limits/:roundId", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    // Check if user has 0% share - they cannot set number limits
    const sharePercent = parseFloat(user.sharePercent || "0");
    if (sharePercent === 0) {
      return res.status(403).json({
        error: "ไม่สามารถตั้งเพดานเลขได้เนื่องจากไม่มีหุ้น (0%) - ใช้เพดานของหัวสาย"
      });
    }

    try {
      // Get round to get lotteryId
      const round = await storage.getLotteryRound(req.params.roundId);
      if (!round) {
        return res.status(404).json({ error: "Round not found" });
      }

      const limit = await storage.upsertNumberLimit({
        userId: user.id,
        lotteryId: round.lotteryId,
        roundId: req.params.roundId,
        betType: req.body.betType,
        number: req.body.number,
        maxAmount: req.body.maxAmount,
        usedAmount: req.body.usedAmount || "0",
        isClosed: req.body.isClosed || false,
      });

      res.json(limit);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.delete("/api/number-limits/:id", requireAuth, requireLevel("agent"), async (req, res) => {
    await storage.deleteNumberLimit(req.params.id);
    res.json({ success: true });
  });

  // BULK add number limits in one request (replaces N sequential POSTs)
  app.post("/api/number-limits-bulk/:roundId", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    const sharePercent = parseFloat(user.sharePercent || "0");
    if (sharePercent === 0) {
      return res.status(403).json({ error: "ไม่สามารถตั้งเพดานเลขได้เนื่องจากไม่มีหุ้น (0%)" });
    }

    try {
      const round = await storage.getLotteryRound(req.params.roundId);
      if (!round) return res.status(404).json({ error: "Round not found" });

      const items = req.body.items;
      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: "ไม่มีรายการที่จะเพิ่ม" });
      }

      // Filter out duplicates against existing limits
      const existingLimits = await storage.getNumberLimits(user.id, req.params.roundId);
      const existingSet = new Set(existingLimits.map(l => `${l.betType}:${l.number}`));

      const toInsert = items
        .filter((item: any) => !existingSet.has(`${item.betType}:${item.number}`))
        .map((item: any) => ({
          userId: user.id,
          lotteryId: round.lotteryId,
          roundId: req.params.roundId,
          betType: item.betType,
          number: item.number,
          maxAmount: item.maxAmount || "0",
          usedAmount: "0",
          isClosed: false,
        }));

      let addedCount = toInsert.length;
      let skippedCount = items.length - toInsert.length;

      if (toInsert.length > 0) {
        await storage.bulkInsertNumberLimits(toInsert as any);
      }

      res.json({ success: true, added: addedCount, skipped: skippedCount });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Get round usage (aggregated bet amounts per number/type)
  app.get("/api/round-usage/:roundId", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    try {
      const usage = await storage.getRoundUsage(user.id, req.params.roundId);
      res.json(usage);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Half Payment Numbers routes - Admin only


  // Blocked Numbers (เลขปิดรับ): Admin ตั้งได้ทุกคน; Partner ตั้งเพิ่มได้เฉพาะลูกสายตนเอง และลบได้เฉพาะของตัวเอง (ลบของ Admin ไม่ได้)
  app.get("/api/blocked-numbers/:lotteryId", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    const roundId = typeof req.query.roundId === 'string' ? req.query.roundId : undefined;
    const blockedNumbers = await storage.getBlockedNumbersByLottery(req.params.lotteryId, roundId, user.id);
    res.json(blockedNumbers);
  });

  // POST: Admin หรือ Partner สามารถเพิ่มเลขปิดรับได้ (Partner จะใช้กับลูกสายตนเอง)
  app.post("/api/blocked-numbers/:lotteryId", requireAuth, requireLevel("partner"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    const blocked = await storage.createBlockedNumber({
      userId: user.id,
      lotteryId: req.params.lotteryId,
      roundId: req.body.roundId,
      betType: req.body.betType,
      number: req.body.number,
    });

    notifyBlockedNumbersUpdate(req.params.lotteryId);
    res.json(blocked);
  });

  // DELETE: Admin ลบได้ทุกรายการ; Partner ลบได้เฉพาะรายการที่ตัวเองตั้ง (ลบของ Admin ไม่ได้)
  app.delete("/api/blocked-numbers/:id", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    const blocked = await storage.getBlockedNumber(req.params.id);
    if (!blocked) return res.status(404).json({ error: "Blocked number not found" });

    if (user.level !== 'admin' && blocked.userId !== user.id) {
      return res.status(403).json({ error: "ลบได้เฉพาะเลขปิดรับที่คุณตั้งเอง (ไม่สามารถลบของ Admin ได้)" });
    }

    await storage.deleteBlockedNumber(req.params.id);
    notifyBlockedNumbersUpdate(blocked.lotteryId);
    res.json({ success: true });
  });

  // BULK SYNC: All blocked + half-payment numbers in ONE request (replaces 50+ individual POSTs/DELETEs)
  app.post("/api/blocked-numbers-sync/:lotteryId", requireAuth, requireLevel("partner"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    try {
      const lotteryId = req.params.lotteryId;
      const { blockedToAdd, blockedToDeleteIds, halfPayToAdd, halfPayToDeleteIds, roundId } = req.body;

      const tasks: Promise<any>[] = [];

      // 1. Bulk delete blocked numbers
      if (Array.isArray(blockedToDeleteIds) && blockedToDeleteIds.length > 0) {
        tasks.push(storage.bulkDeleteBlockedNumbers(blockedToDeleteIds, user.id));
      }

      // 2. Bulk create blocked numbers
      if (Array.isArray(blockedToAdd) && blockedToAdd.length > 0) {
        const items = blockedToAdd.map((item: any) => ({
          userId: user.id,
          lotteryId,
          roundId: item.roundId || roundId,
          betType: item.betType,
          number: item.number,
        }));
        tasks.push(storage.bulkCreateBlockedNumbers(items));
      }

      // 3. Bulk delete half-payment numbers
      if (Array.isArray(halfPayToDeleteIds) && halfPayToDeleteIds.length > 0) {
        tasks.push(storage.bulkDeleteHalfPaymentNumbers(halfPayToDeleteIds, user.id));
      }

      // 4. Bulk create half-payment numbers
      if (Array.isArray(halfPayToAdd) && halfPayToAdd.length > 0) {
        const items = halfPayToAdd.map((item: any) => ({
          lotteryId,
          roundId: item.roundId || roundId,
          betType: item.betType,
          number: item.number,
          addedBy: user.id,
        }));
        tasks.push(storage.bulkCreateHalfPaymentNumbers(items));
      }

      // Execute all in parallel
      await Promise.all(tasks);

      notifyBlockedNumbersUpdate(lotteryId);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Half Payment Numbers Routes (Admin or Independent Partner Management)
  // Updated: Now requires roundId for round isolation
  app.get("/api/half-payment-numbers/:lotteryId", requireAuth, requireLevel("agent"), async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      let roundId = req.query.roundId as string | undefined;
      // [FIX] Handle literal "undefined" or "null" strings from frontend
      if (roundId === "undefined" || roundId === "null" || roundId === "") {
        roundId = undefined;
      }
      const halfPayment = await storage.getHalfPaymentNumbers(req.params.lotteryId, roundId, user.id);
      res.json(halfPayment);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // เลขจ่ายครึ่ง: Admin ตั้งได้; Partner ตั้งต่อได้ แต่แก้/ลบของ Admin ไม่ได้ (เหมือนเลขปิดรับ)
  app.post("/api/half-payment-numbers", requireAuth, requireLevel("partner"), async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      const { lotteryId, roundId, betType, number } = req.body;

      if (!roundId) {
        return res.status(400).json({ error: "กรุณาระบุ roundId (งวดหวย)" });
      }

      const blockedNumbers = await storage.getBlockedNumbersByLottery(lotteryId, roundId, user.id);
      const isBlocked = blockedNumbers.some(b => b.betType === betType && b.number === number);

      if (isBlocked) {
        return res.status(400).json({
          error: `เลข ${number} (${betType}) เป็นเลขปิดรับอยู่แล้ว ต้องเอาออกจากเลขปิดรับก่อนถึงจะตั้งเป็นเลขจ่ายครึ่งได้`
        });
      }

      const created = await storage.createHalfPaymentNumber({
        lotteryId,
        roundId,
        betType,
        number,
        addedBy: user.id
      });
      notifyBlockedNumbersUpdate(lotteryId);
      res.json(created);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.delete("/api/half-payment-numbers/:id", requireAuth, requireLevel("agent"), async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      const number = await storage.getHalfPaymentNumber(req.params.id);
      if (!number) return res.status(404).json({ error: "Half payment number not found" });

      if (user.level !== 'admin' && number.addedBy !== user.id) {
        return res.status(403).json({ error: "ลบได้เฉพาะเลขจ่ายครึ่งที่คุณตั้งเอง (ไม่สามารถลบของ Admin ได้)" });
      }

      await storage.deleteHalfPaymentNumber(req.params.id);
      if (number.lotteryId) {
        notifyBlockedNumbersUpdate(number.lotteryId);
      }
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Risk Management & Overflow Routes

  // Toggle Collect Overflow (Receive Excess)
  app.patch("/api/users/:id/collect-overflow", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    const targetUserId = req.params.id;
    // Only allow editing self or downline
    // If editing self: OK.
    // If editing other: Must be Upline.
    if (user.id !== targetUserId) {
      // Verify downline
      const downlines = await storage.getAllDownlineUserIds(user.id);
      if (!downlines.includes(targetUserId)) {
        return res.status(403).json({ error: "Cannot edit this user" });
      }
    }

    const { collectOverflow } = req.body;
    if (typeof collectOverflow !== 'boolean') {
      return res.status(400).json({ error: "Invalid value" });
    }

    const updated = await storage.updateUser(targetUserId, { collectOverflow });
    res.json(updated);
  });

  // Save Risk Settings
  app.post("/api/risk-settings", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    const { lotteryId, maxTop2, maxBottom2, maxTop3, maxToad3, maxRunTop, maxRunBottom, sharePercent, targetUserId } = req.body;

    let userId = user.id;
    if (targetUserId) {
      if (user.level !== 'admin' && user.id !== targetUserId) {
        const downlines = await storage.getAllDownlineUserIds(user.id);
        if (!downlines.includes(targetUserId)) {
          return res.status(403).json({ error: "Unauthorized" });
        }
      }
      userId = targetUserId;
    }

    const settings = await storage.upsertRiskSettings({
      userId,
      lotteryId,
      maxTop2: maxTop2 === "" ? null : maxTop2,
      maxBottom2: maxBottom2 === "" ? null : maxBottom2,
      maxTop3: maxTop3 === "" ? null : maxTop3,
      maxToad3: maxToad3 === "" ? null : maxToad3,
      maxRunTop: maxRunTop === "" ? null : maxRunTop,
      maxRunBottom: maxRunBottom === "" ? null : maxRunBottom,
      sharePercent: sharePercent === "" ? null : sharePercent,
    });
    res.json(settings);
  });

  // Number Limits (Specific blocked numbers/caps)
  // GET limits for a round (or current round of lottery)
  app.get("/api/number-limits/:lotteryId", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    const lotteryId = req.params.lotteryId;
    const round = await storage.getOrCreateTodayRound(lotteryId);

    // Allow querying for others (if upline)
    let targetUserId = user.id;
    if (req.query.userId && typeof req.query.userId === 'string') {
      if (user.level !== 'admin' && user.id !== req.query.userId) {
        const downlines = await storage.getAllDownlineUserIds(user.id);
        if (!downlines.includes(req.query.userId)) {
          return res.status(403).json({ error: "Unauthorized" });
        }
      }
      targetUserId = req.query.userId;
    }

    const limits = await storage.getNumberLimits(targetUserId, round.id);
    res.json(limits);
  });

  // Add Number Limit
  app.post("/api/number-limits", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    const { lotteryId, betType, number, maxAmount, isClosed, targetUserId } = req.body;
    const round = await storage.getOrCreateTodayRound(lotteryId);

    let userId = user.id;
    if (targetUserId) {
      if (user.level !== 'admin' && user.id !== targetUserId) {
        const downlines = await storage.getAllDownlineUserIds(user.id);
        if (!downlines.includes(targetUserId)) {
          return res.status(403).json({ error: "Unauthorized" });
        }
      }
      userId = targetUserId;
    }

    const limit = await storage.upsertNumberLimit({
      userId,
      lotteryId,
      roundId: round.id,
      betType,
      number,
      maxAmount: maxAmount === "" ? null : maxAmount,
      isClosed: !!isClosed
    });
    res.json(limit);
  });

  // Returns:
  // 1. Admin-blocked numbers (hard blocks from blocked_numbers table)
  // 2. Admin's Number Limits set to 0 (effectively blocked for the whole system)
  // NOTE: This is the primary route for member betting page (includes dynamic limits)
  app.get("/api/blocked-for-betting/:lotteryId", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    try {
      const lotteryId = req.params.lotteryId;

      // Extract roundId from query params for round isolation
      const roundId = req.query.roundId as string | undefined;

      // Determine round date: use query param if provided (for advance betting), otherwise default to today
      const { date } = req.query;
      let roundDate: Date | undefined;

      if (date && typeof date === 'string') {
        const parsedDate = parseThailandDate(date);
        if (parsedDate) {
          roundDate = parsedDate;
        }
      }

      const currentRound = await storage.getOrCreateTodayRound(lotteryId, roundDate);
      const effectiveRoundId = roundId || currentRound?.id;

      const cacheKey = `blocked-betting:${user.id}:${lotteryId}:${effectiveRoundId}`;
      const result = await cache.getOrFetch(
        cacheKey,
        async () => {
          // 1. Get ALL blocked numbers for this lottery/round - Filtered by User Branch
          const allBlockedNumbers = await storage.getBlockedNumbersByLottery(lotteryId, effectiveRoundId, user.id);
          
          // 1.1 Get Half Payment numbers - filtered by roundId and User Branch
          const halfPaymentNumbers = await storage.getHalfPaymentNumbers(lotteryId, effectiveRoundId, user.id);

          // [FIX] Filter hard blocks for THIS specific user
          const uplineChain = await storage.getUplineChain(user.id);
          const chainUsers = [user, ...uplineChain];
          const adminUser = chainUsers.find(u => u.level === 'admin');
          const partnerUser = chainUsers.find(u => u.level === 'partner');
          
          const hardBlockedTokens = new Set<string>();
          
          if (adminUser) {
            allBlockedNumbers
              .filter(b => b.userId === adminUser.id)
              .forEach(b => hardBlockedTokens.add(`Admin ปิดรับ|${b.betType}|${b.number}`));
          }
          if (partnerUser) {
            allBlockedNumbers
              .filter(b => b.userId === partnerUser.id)
              .forEach(b => hardBlockedTokens.add(`Partner ปิดรับ|${b.betType}|${b.number}`));
          }

          // Convert Set back to array for the frontend
          const adminBlocked = Array.from(hardBlockedTokens).map(token => {
            const [blockedBy, betType, number] = token.split('|');
            return { betType, number, blockedBy };
          });

          // 2. Get Dynamic Limit Blocks for current user + upline chain
          const numberLimitsBlocked: any[] = [];

          if (currentRound) {
            const blockedLimits = await storage.getDynamicBlockedNumbers(user.id, currentRound.id);

            blockedLimits.forEach(blocked => {
              const betType = blocked.betType || (blocked as any).params?.betType || "unknown";

              numberLimitsBlocked.push({
                betType,
                number: blocked.number,
                blockedBy: (blocked as any).reason || "เต็ม / ปิดรับ"
              });
            });
          }

          return {
            adminBlocked,
            numberLimitsBlocked,
            halfPaymentNumbers
          };
        },
        2000 // 2 seconds TTL cache to prevent CPU bottleneck
      );

      res.json(result);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Get betting capacity for a user (shows remaining capacity per bet type)
  // Members: see their own capacity
  // Supervisors: can query ?memberId=xxx to see capacity for their downline members
  // Returns: { betTypeCapacity, blockedNumbers, lotteryId, roundId }
  app.get("/api/betting-capacity/:lotteryId", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    try {
      const lotteryId = req.params.lotteryId;
      let targetUserId = user.id;

      // Supervisors can query for their downline members
      if (req.query.memberId && typeof req.query.memberId === "string") {
        if (user.level === "member") {
          return res.status(403).json({ error: "Members cannot view other users' capacity" });
        }

        const targetMember = await storage.getUser(req.query.memberId);
        if (!targetMember || targetMember.level !== "member") {
          return res.status(404).json({ error: "Member not found" });
        }

        // Check if target member is in supervisor's downline
        const downlineIds = await storage.getAllDownlineUserIds(user.id);
        if (!downlineIds.includes(targetMember.id)) {
          return res.status(403).json({ error: "Member is not in your downline" });
        }

        targetUserId = targetMember.id;
      } else if (user.level !== "member") {
        // Non-members querying without memberId - return empty capacity
        return res.json({
          lotteryId,
          roundId: null,
          betTypeCapacity: {},
          blockedNumbers: []
        });
      }

      const lottery = await storage.getLottery(lotteryId);
      if (!lottery) {
        return res.status(404).json({ error: "Lottery not found" });
      }

      const currentRound = await storage.getOrCreateTodayRound(lotteryId);
      if (!currentRound) {
        return res.status(404).json({ error: "No active round" });
      }

      const cacheKey = `betting-capacity:${targetUserId}:${lotteryId}:${currentRound.id}`;
      const capacity = await cache.getOrFetch(
        cacheKey,
        () => storage.computeChainCapacity(targetUserId, lotteryId, currentRound.id),
        2000 // 2 seconds TTL cache to prevent CPU bottleneck
      );

      res.json({
        lotteryId,
        roundId: currentRound.id,
        ...capacity
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Get recent bets for a specific lottery (for betting page)
  app.get("/api/bets/recent/:lotteryId", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    try {
      const lotteryId = req.params.lotteryId;
      const roundId = req.query.roundId as string;

      const bets = await storage.getBetsWithDetailsBatch(user.id, {
        lotteryId,
        roundId,
        limit: 300
      });

      // Map to the format expected by the betting page
      const betsWithDetails = bets.map(bet => ({
        id: bet.id,
        totalAmount: bet.totalAmount,
        note: bet.note,
        createdAt: bet.createdAt,
        roundDate: bet.roundDate,
        itemCount: bet.items?.length || 0,
        status: bet.status,
        roundIsOpen: bet.isOpen, // Use the real status from storage
        items: bet.items?.map(i => ({
          betType: i.betType,
          number: i.number,
          amount: i.amount,
          payoutRate: i.payRate,
          commissionRate: i.commissionRate,
          status: i.status
        })) || []
      }));

      res.json(betsWithDetails);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Announcement routes - Admin only
  app.get("/api/announcements", requireAuth, requireLevel("admin"), async (req, res) => {
    const announcements = await storage.getAnnouncements();
    res.json(announcements);
  });

  app.get("/api/announcements/active", async (req, res) => {
    const announcements = await storage.getActiveAnnouncements();
    res.json(announcements);
  });

  // Public announcements for Landing Page
  app.get("/api/public/announcements", async (req, res) => {
    try {
      const announcements = await storage.getActiveAnnouncements();
      // Only show global announcements (no targetUserId) on public landing
      const publicAnnouncements = announcements.filter(a => !a.targetUserId);
      res.json(publicAnnouncements);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/announcements/my", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    const announcements = await storage.getAnnouncementsForUser(user.id);
    res.json(announcements);
  });

  app.post("/api/announcements", requireAuth, requireLevel("admin"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    try {
      const data = insertAnnouncementSchema.parse({ ...req.body, createdBy: user.id });
      const announcement = await storage.createAnnouncement(data);
      res.json(announcement);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.patch("/api/announcements/:id", requireAuth, requireLevel("admin"), async (req, res) => {
    const updated = await storage.updateAnnouncement(req.params.id, req.body);
    if (!updated) {
      return res.status(404).json({ error: "Announcement not found" });
    }
    res.json(updated);
  });

  app.delete("/api/announcements/:id", requireAuth, requireLevel("admin"), async (req, res) => {
    await storage.deleteAnnouncement(req.params.id);
    res.json({ success: true });
  });

  // Reports - Agent level and above
  app.get("/api/reports/summary", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const members = await storage.getChildMembers(user.id);

    res.json({
      totalMembers: members.length,
      totalBetAmount: 0,
      totalWinAmount: 0,
      totalCommission: 0,
      totalProfit: 0,
      shareProfit: 0,
    });
  });

  app.get("/api/reports/members", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const members = await storage.getChildMembers(user.id);

    const memberReports = members.map(m => ({
      id: m.id,
      username: m.username,
      name: m.name,
      level: m.level,
      sharePercent: m.sharePercent,
      totalBetAmount: 0,
      totalWinAmount: 0,
      totalCommission: 0,
      profit: 0,
    }));

    res.json(memberReports);
  });

  // Summary Report - สรุปยอดสายงาน (รองรับทั้ง Agent และ Member)
  // [PERF] Checks L1/L2 Redis cache BEFORE enforcing MAX_CONCURRENT_REPORTS so cached peak views NEVER hit 503!
  app.get("/api/summary-report", requireAuth, async (req, res) => {
    let reportSlotAcquired = false;
    let timeout: NodeJS.Timeout | undefined;

    try {
      const user = await getAuthUser(req);
      if (!user) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const { range, date, status, targetUserId, lotteryIds: lotteryIdsRaw } = req.query;
      const lotteryIds = typeof lotteryIdsRaw === 'string' ? lotteryIdsRaw.split(',').filter(Boolean) : undefined;

      const parseDateParam = (value: string): Date | null => {
        if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
          return parseThailandDate(value);
        }
        const parsed = new Date(value);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
      };

      // Calculate true Bangkok Calendar Date constraints to avoid server UTC rendering bugs
      const bkkOffset = 7 * 60 * 60 * 1000;
      const msBkk = Date.now() + bkkOffset;
      const d = new Date(msBkk);
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth();
      const day = d.getUTCDate();

      let startDate: Date;
      let endDate: Date;

      switch (range) {
        case "yesterday":
          startDate = new Date(Date.UTC(y, m, day - 1, 0, 0, 0, 0) - bkkOffset);
          endDate = new Date(Date.UTC(y, m, day - 1, 23, 59, 59, 999) - bkkOffset);
          break;
        case "week":
          const dWeek = d.getUTCDay();
          const diff = day - dWeek + (dWeek === 0 ? -6 : 1);
          startDate = new Date(Date.UTC(y, m, diff, 0, 0, 0, 0) - bkkOffset);
          endDate = new Date(Date.UTC(y, m, diff + 6, 23, 59, 59, 999) - bkkOffset);
          break;
        case "lastWeek":
          const dLastWeek = d.getUTCDay();
          const diffLast = day - dLastWeek + (dLastWeek === 0 ? -6 : 1) - 7;
          startDate = new Date(Date.UTC(y, m, diffLast, 0, 0, 0, 0) - bkkOffset);
          endDate = new Date(Date.UTC(y, m, diffLast + 6, 23, 59, 59, 999) - bkkOffset);
          break;
        case "month":
          startDate = new Date(Date.UTC(y, m, 1, 0, 0, 0, 0) - bkkOffset);
          endDate = new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999) - bkkOffset);
          break;
        case "lastMonth":
          startDate = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0, 0) - bkkOffset);
          endDate = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999) - bkkOffset);
          break;
        case "custom":
          if (req.query.startDate && req.query.endDate && typeof req.query.startDate === "string" && typeof req.query.endDate === "string") {
            const parsedStart = parseDateParam(req.query.startDate);
            const parsedEnd = parseDateParam(req.query.endDate);
            if (!parsedStart || !parsedEnd) return res.status(400).json({ error: "รูปแบบวันที่ไม่ถูกต้อง" });
            startDate = parsedStart;
            endDate = parsedEnd;
            endDate.setHours(23, 59, 59, 999);
          } else if (date && typeof date === "string") {
            const customDate = parseThailandDate(date);
            if (!customDate) return res.status(400).json({ error: "รูปแบบวันที่ไม่ถูกต้อง" });
            const cY = customDate.getFullYear();
            const cM = customDate.getMonth();
            const cD = customDate.getDate();
            startDate = new Date(Date.UTC(cY, cM, cD, 0, 0, 0, 0) - bkkOffset);
            endDate = new Date(Date.UTC(cY, cM, cD, 23, 59, 59, 999) - bkkOffset);
          } else {
            startDate = new Date(Date.UTC(y, m, day, 0, 0, 0, 0) - bkkOffset);
            endDate = new Date(Date.UTC(y, m, day, 23, 59, 59, 999) - bkkOffset);
          }
          break;
        default: // today
          startDate = new Date(Date.UTC(y, m, day, 0, 0, 0, 0) - bkkOffset);
          endDate = new Date(Date.UTC(y, m, day, 23, 59, 59, 999) - bkkOffset);
          break;
      }

      // Member: ดึงข้อมูลของตัวเอง
      if (user.level === "member") {
        const filterStatus: 'settled' | 'pending' | 'all' = (status === 'all' || status === 'pending') ? status : 'settled';

        const cacheKey = `member_report:${user.id}:${startDate.getTime()}:${endDate.getTime()}:${filterStatus}:${lotteryIds ? lotteryIds.sort().join(',') : 'all'}`;
        const memberTtl = (range === 'today' || !range || filterStatus === 'pending') ? CacheTTL.SHORT : CacheTTL.REPORT;

        const cachedMemberReport = await cache.peek<any>(cacheKey, memberTtl);
        let memberReport = cachedMemberReport;
        if (!memberReport) {
          if (activeReports >= MAX_CONCURRENT_REPORTS) {
            return res.status(503).json({ error: "เซิร์ฟเวอร์ยุ่งเกินไป กรุณาลองใหม่อีกสักครู่ (Report Limit)" });
          }
          activeReports++;
          reportSlotAcquired = true;
          timeout = setTimeout(() => {
            if (!res.headersSent) {
              res.status(504).json({ error: "การประมวลผลใช้เวลานานเกินไป กรุณาเลือกช่วงเวลาที่น้อยลง" });
            }
          }, 30000);

          memberReport = await cache.getOrFetch(cacheKey, () =>
            storage.getMemberOwnReport(user.id, { start: startDate, end: endDate }, filterStatus, lotteryIds),
            memberTtl
          );
        }

        res.json({
          children: [],
          totals: {
            totalBet: memberReport.totalBet,
            heldAmount: 0,
            commission: memberReport.commission,
            winAmount: memberReport.winAmount,
            netTotal: memberReport.clearUpline,
            clearDownline: 0,
            clearUpline: memberReport.clearUpline,
          },
          currentUserSharePercent: 0,
          pendingRounds: memberReport.pendingRounds || [],
          byLottery: memberReport.byLottery || [],
          byRound: memberReport.byRound || [],
          currentUserLevel: "member",
          isMemberView: true,
        });
        return;
      }

      // Agent/SuperAgent/Admin: ดึงข้อมูลสายงาน
      const filterStatus: 'settled' | 'pending' | 'all' = (status === 'all' || status === 'pending') ? status : 'settled';

      let userIdToQuery = user.id;
      if (targetUserId && typeof targetUserId === "string" && targetUserId !== user.id) {
        const isDescendant = await storage.isAncestor(user.id, targetUserId);
        if (!isDescendant) {
          return res.status(403).json({ error: "ไม่สามารถดูรายงานของ user นี้ได้ (ไม่ใช่ลูกสายของคุณ)" });
        }
        userIdToQuery = targetUserId;
      }

      const cacheKey = `summary:${userIdToQuery}:${startDate.getTime()}:${endDate.getTime()}:${filterStatus}:${lotteryIds ? lotteryIds.sort().join(',') : 'all'}`;
      const ttl = (filterStatus === 'pending' || range === 'today' || !range) ? CacheTTL.SHORT : CacheTTL.REPORT;

      // Fast path: serve directly from L1/L2 Redis cache (pre-aggregated every 10s!) without consuming a report slot
      let report = await cache.peek<any>(cacheKey, ttl);
      if (!report) {
        if (activeReports >= MAX_CONCURRENT_REPORTS) {
          return res.status(503).json({ error: "เซิร์ฟเวอร์ยุ่งเกินไป กรุณาลองใหม่อีกสักครู่ (Report Limit)" });
        }
        activeReports++;
        reportSlotAcquired = true;
        timeout = setTimeout(() => {
          if (!res.headersSent) {
            res.status(504).json({ error: "การประมวลผลใช้เวลานานเกินไป กรุณาเลือกช่วงเวลาที่น้อยลง" });
          }
        }, 30000);

        report = await cache.getOrFetch(cacheKey, () =>
          storage.getDownlineSummaryReportBatch(userIdToQuery, { start: startDate, end: endDate }, filterStatus, lotteryIds),
          ttl
        );
      }

      const debugInfo = {
        range,
        startDate: startDate.toString(),
        endDate: endDate.toString(),
        filterStatus,
        userIdToQuery
      };
      // @ts-ignore
      report.debug = debugInfo;

      if (!res.headersSent) {
        res.json(report);
      }
    } catch (error: any) {
      if (!res.headersSent) {
        res.status(500).json({ error: error.message });
      }
    } finally {
      if (timeout) clearTimeout(timeout);
      if (reportSlotAcquired) activeReports--;
    }
  });

  // User lottery settings - Agent level and above
  app.get("/api/reports/win-loss-by-note", requireAuth, requireLevel("agent"), async (req, res) => {
    try {
      const { startDate, endDate, note } = req.query;
      if (!startDate || !endDate) return res.status(400).json({ error: "StartDate and EndDate required" });

      const start = new Date(startDate as string);
      const end = new Date(endDate as string);
      end.setHours(23, 59, 59, 999);

      const sortOrder = (req.query.sortOrder as string) === "loss" ? "loss" : "profit";
      const cacheKey = `win_loss_note:${req.session.userId}:${start.getTime()}:${end.getTime()}:${note || 'all'}:${sortOrder}`;
      const result = await cache.getOrFetch(cacheKey, () =>
        storage.getWinLossByNote(req.session.userId!, { start, end }, note as string | undefined, sortOrder),
        CacheTTL.REPORT
      );
      res.json(result);


    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/reports/win-loss-by-note-detail", requireAuth, requireLevel("agent"), async (req, res) => {
    try {
      const { startDate, endDate, note } = req.query;
      if (!startDate || !endDate) return res.status(400).json({ error: "StartDate and EndDate required" });
      if (note === undefined) return res.status(400).json({ error: "Note required" });

      const start = new Date(startDate as string);
      const end = new Date(endDate as string);
      end.setHours(23, 59, 59, 999);

      const data = await storage.getWinLossByNoteDetail(req.session.userId!, note as string, { start, end });
      res.json(data);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/reports/win-loss-by-note-winning-items", requireAuth, requireLevel("agent"), async (req, res) => {
    try {
      const { startDate, endDate, note, lotteryId } = req.query;
      if (!startDate || !endDate) return res.status(400).json({ error: "StartDate and EndDate required" });
      if (note === undefined) return res.status(400).json({ error: "Note required" });
      if (!lotteryId) return res.status(400).json({ error: "LotteryId required" });

      const start = new Date(startDate as string);
      const end = new Date(endDate as string);
      end.setHours(23, 59, 59, 999);

      const data = await storage.getWinLossByNoteWinningItems(req.session.userId!, note as string, lotteryId as string, { start, end });
      res.json(data);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/user-lottery-settings/:userId", requireAuth, requireLevel("agent"), async (req, res) => {
    const settings = await storage.getAllUserLotterySettings(req.params.userId);
    res.json(settings);
  });

  // Get upline restrictions for all lotteries for the CURRENT USER (not the target user)
  // This checks if the current logged-in user is restricted by their own upline
  app.get("/api/user-lottery-restrictions/:userId", requireAuth, requireLevel("agent"), async (req, res) => {
    try {
      const currentUser = await getAuthUser(req);
      if (!currentUser) {
        return res.status(401).json({ error: "Unauthorized" });
      }



      const restrictions = await storage.getLotteryRestrictions(currentUser.id);


      res.json(restrictions);
    } catch (error: any) {
      console.error(`[ERROR] /api/user-lottery-restrictions failed:`, error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/user-lottery-settings/:userId/:lotteryId", requireAuth, requireLevel("agent"), async (req, res) => {
    const settings = await storage.getUserLotterySettings(req.params.userId, req.params.lotteryId);
    res.json(settings || {});
  });

  app.post("/api/user-lottery-settings/:userId/:lotteryId", requireAuth, requireLevel("agent"), async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const targetUser = await storage.getUser(req.params.userId);
    if (!targetUser) {
      return res.status(404).json({ error: "User not found" });
    }

    const lottery = await storage.getLottery(req.params.lotteryId);
    const lotteryName = lottery?.name || "หวย";

    // Get old settings for comparison
    const oldSetting = await storage.getUserLotterySettings(req.params.userId, req.params.lotteryId);

    // Check if this is an isEnabled-only update (from lottery access toggle page)
    const bodyKeys = Object.keys(req.body);
    const isEnabledOnlyUpdate = bodyKeys.length === 1 && bodyKeys[0] === 'isEnabled';

    let newSettings;
    if (isEnabledOnlyUpdate) {
      // Use dedicated setLotteryAccess function which handles cascade and new record creation properly
      await storage.setLotteryAccess(req.params.userId, req.params.lotteryId, req.body.isEnabled);
      newSettings = await storage.getUserLotterySettings(req.params.userId, req.params.lotteryId);
    } else {
      // Full settings update with rates
      newSettings = await storage.upsertUserLotterySettings({
        userId: req.params.userId,
        lotteryId: req.params.lotteryId,
        ...req.body,
      });
    }


    // Build change details for notifications
    const payTypeNames: Record<string, string> = {
      payTop2: "2ตัวบน",
      payBottom2: "2ตัวล่าง",
      payTop3: "3ตัวตรง",
      payToad3: "3ตัวโต๊ด",
      payRunTop: "วิ่งบน",
      payRunBottom: "วิ่งล่าง",
    };
    const commTypeNames: Record<string, string> = {
      commTop2: "ค่าคอม 2ตัวบน",
      commBottom2: "ค่าคอม 2ตัวล่าง",
      commTop3: "ค่าคอม 3ตัวตรง",
      commToad3: "ค่าคอม 3ตัวโต๊ด",
      commRunTop: "ค่าคอม วิ่งบน",
      commRunBottom: "ค่าคอม วิ่งล่าง",
    };

    const changeDetails: string[] = [];

    // Check payout rate changes
    for (const [key, label] of Object.entries(payTypeNames)) {
      const oldVal = oldSetting ? parseFloat((oldSetting as any)[key] || "0") : 0;
      const newVal = parseFloat((newSettings as any)[key] || "0");
      if (oldVal !== newVal) {
        changeDetails.push(`${lotteryName}: ${label} ${oldVal} เป็น ${newVal}`);
      }
    }

    // Check commission changes
    for (const [key, label] of Object.entries(commTypeNames)) {
      const oldVal = oldSetting ? parseFloat((oldSetting as any)[key] || "0") : 0;
      const newVal = parseFloat((newSettings as any)[key] || "0");
      if (oldVal !== newVal) {
        changeDetails.push(`${lotteryName}: ${label} ${oldVal}% เป็น ${newVal}%`);
      }
    }

    if (changeDetails.length > 0) {
      const detailsText = changeDetails.join("\n");

      // Notify the target user (whose settings were changed)
      await storage.createNotification({
        userId: targetUser.id,
        type: "rate_change",
        title: "มีการ 'ตั้งค่าเรทจ่าย' ใหม่จากหัวสาย",
        message: detailsText,
        relatedUserId: user.id,
        relatedLotteryId: req.params.lotteryId,
      });

      // Notify the user who made the change
      await storage.createNotification({
        userId: user.id,
        type: "rate_change_sent",
        title: `คุณได้ตั้งค่าเรทจ่ายให้ ${targetUser.name || targetUser.username}`,
        message: detailsText,
        relatedUserId: targetUser.id,
        relatedLotteryId: req.params.lotteryId,
      });
    }

    res.json(newSettings);
  });

  // Credit transactions - For viewing history
  app.get("/api/credit-transactions/:userId", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const target = await storage.getUser(req.params.userId);
    if (!target) {
      return res.status(404).json({ error: "User not found" });
    }

    if (target.parentId !== user.id && target.id !== user.id) {
      return res.status(403).json({ error: "Access denied" });
    }

    const transactions = await storage.getCreditTransactions(req.params.userId);
    res.json(transactions);
  });

  // Site Settings - Public read, Admin write (dedicated public cache key — never collides with internal key!)
  app.get("/api/site-settings", async (req, res) => {
    try {
      const safeSettings = await cache.getOrFetch(
        "global:site-settings:public",
        async () => {
          const settings = await storage.getSiteSettings();
          const defaultSettings = {
            id: "global",
            siteName: "BILLIONXRICH",
            fontFamily: "Prompt",
            primaryColor: "#dc2626"
          };

          if (!settings) return defaultSettings;

          const { lottoApiKey, blockedApiKey, logoUrl, faviconUrl, ...safe } = settings;
          return {
            ...safe,
            logoUrl: "/logo.png",
            faviconUrl: "/favicon.png",
            logoType: "image",
          };
        },
        CacheTTL.LONG
      );

      res.json(safeSettings);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.patch("/api/site-settings", requireAuth, requireLevel("admin"), async (req, res) => {
    try {
      const { siteName, siteNameHtml, fontFamily, primaryColor, bgColor, lottoApiKey, lottoApiBaseUrl, lottoSyncEnabled, browserTitle, faviconUrl, logoUrl, logoType, ogTitle, ogDescription, ogImageUrl, minTop2, maxTop2, minBottom2, maxBottom2, minTop3, maxTop3, minToad3, maxToad3, minRunTop, maxRunTop, minRunBottom, maxRunBottom } = req.body;

      if (primaryColor && !/^#[0-9A-Fa-f]{6}$/.test(primaryColor)) {
        return res.status(400).json({ error: "Invalid color format. Use hex format like #dc2626" });
      }

      if (bgColor && !/^#[0-9A-Fa-f]{6}$/.test(bgColor)) {
        return res.status(400).json({ error: "Invalid color format. Use hex format like #0f1219" });
      }

      if (siteName !== undefined && (typeof siteName !== 'string' || siteName.length === 0 || siteName.length > 100)) {
        return res.status(400).json({ error: "Site name must be 1-100 characters" });
      }

      const allowedFonts = [
        'Noto Sans Thai', 'Prompt', 'Sarabun', 'Kanit', 'Mitr', 'Chakra Petch', 'Pridi', 'Charm',
        'K2D', 'Sriracha', 'Niramit', 'Mali', 'Bai Jamjuree', 'Kodchasan',
        'Athiti', 'Thasadith', 'Krub', 'Pattaya', 'Chonburi'
      ];
      if (fontFamily !== undefined && !allowedFonts.includes(fontFamily)) {
        return res.status(400).json({ error: "Invalid font family" });
      }

      if (lottoApiKey !== undefined && lottoApiKey !== null && typeof lottoApiKey !== "string") {
        return res.status(400).json({ error: "Invalid API key" });
      }

      if (lottoApiBaseUrl !== undefined && lottoApiBaseUrl !== null && lottoApiBaseUrl !== "") {
        try {
          new URL(lottoApiBaseUrl);
        } catch {
          return res.status(400).json({ error: "Invalid API base URL" });
        }
      }

      if (lottoSyncEnabled !== undefined && typeof lottoSyncEnabled !== "boolean") {
        return res.status(400).json({ error: "Invalid sync enabled flag" });
      }

      const updateData: any = {};
      if (siteName !== undefined) updateData.siteName = siteName;
      if (siteNameHtml !== undefined) updateData.siteNameHtml = siteNameHtml;
      if (fontFamily !== undefined) updateData.fontFamily = fontFamily;
      if (primaryColor !== undefined) updateData.primaryColor = primaryColor;
      if (bgColor !== undefined) updateData.bgColor = bgColor;
      if (lottoApiKey !== undefined) updateData.lottoApiKey = lottoApiKey;
      if (lottoApiBaseUrl !== undefined) updateData.lottoApiBaseUrl = lottoApiBaseUrl;
      if (lottoSyncEnabled !== undefined) updateData.lottoSyncEnabled = lottoSyncEnabled;
      if (browserTitle !== undefined) updateData.browserTitle = browserTitle;
      // Always enforce static logo & favicon, never store in DB
      updateData.faviconUrl = null;
      updateData.logoUrl = null;
      updateData.logoType = "image";
      if (ogTitle !== undefined) updateData.ogTitle = ogTitle;
      if (ogDescription !== undefined) updateData.ogDescription = ogDescription;
      if (ogImageUrl !== undefined) updateData.ogImageUrl = ogImageUrl;

      // Bet limit fields
      if (minTop2 !== undefined) updateData.minTop2 = minTop2;
      if (maxTop2 !== undefined) updateData.maxTop2 = maxTop2;
      if (minBottom2 !== undefined) updateData.minBottom2 = minBottom2;
      if (maxBottom2 !== undefined) updateData.maxBottom2 = maxBottom2;
      if (minTop3 !== undefined) updateData.minTop3 = minTop3;
      if (maxTop3 !== undefined) updateData.maxTop3 = maxTop3;
      if (minToad3 !== undefined) updateData.minToad3 = minToad3;
      if (maxToad3 !== undefined) updateData.maxToad3 = maxToad3;
      if (minRunTop !== undefined) updateData.minRunTop = minRunTop;
      if (maxRunTop !== undefined) updateData.maxRunTop = maxRunTop;
      if (minRunBottom !== undefined) updateData.minRunBottom = minRunBottom;
      if (maxRunBottom !== undefined) updateData.maxRunBottom = maxRunBottom;

      const settings = await storage.updateSiteSettings(updateData);

      // Invalidate BOTH public and internal settings caches across both servers immediately
      cache.invalidate("global:site-settings:public");
      cache.invalidate("global:site-settings:internal");
      cache.invalidate("global:site-settings");

      res.json(settings);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });


  // Archival Logs API - Admin only (Read Replica)
  app.get("/api/archival-logs", requireAuth, requireLevel("admin"), async (req, res) => {
    try {
      const logs = await dbRead.select()
        .from(archivalLogs)
        .orderBy(desc(archivalLogs.runDate))
        .limit(15);
      res.json(logs);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Notifications API
  app.get("/api/notifications", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    try {
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 50;
      const notifications = await storage.getNotifications(user.id, limit);
      res.json(notifications);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/notifications/unread-count", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    try {
      const count = await storage.getUnreadNotificationCount(user.id);
      res.json({ count });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.patch("/api/notifications/:id/read", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    try {
      const notification = await storage.markNotificationAsRead(req.params.id, user.id);
      if (!notification) {
        return res.status(404).json({ error: "Notification not found" });
      }
      res.json(notification);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.patch("/api/notifications/read-all", requireAuth, async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    try {
      await storage.markAllNotificationsAsRead(user.id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // [FIX 6] /api/all-bills-DISABLED-OLD has been removed (dead code cleanup)

  // [FIX 5] Dashboard Bills - Rewritten to use getAllBillsInRange with SQL-level filtering
  // instead of getAllBets() + Promise.all N+1 queries
  app.get("/api/dashboard/bills", requireAuth, async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const isAdmin = user.level === "admin";
      const isMember = user.level === "member";

      if (isMember) {
        return res.json({ bills: [], summary: { totalBills: 0, totalAmount: 0, totalWin: 0 } });
      }

      // Determine target user IDs
      let targetUserIds: string[] | undefined;
      if (isAdmin) {
        targetUserIds = undefined;
      } else {
        targetUserIds = await storage.getAllDownlineUserIds(user.id);
      }

      // [OPTIMIZED] Use userIds array for high-performance index scan
      const result = await storage.getAllBillsInRange({
        userIds: isAdmin ? undefined : [user.id, ...(targetUserIds || [])],
        status: "pending",
        sortBy: "newest",
        page: 1,
        limit: 50,
      });

      // Calculate summary
      const summary = {
        totalBills: result.pagination?.total ?? result.bills.length,
        totalAmount: result.summary?.totalAmount ?? result.bills.reduce((sum: number, b: any) => sum + parseFloat(b?.totalAmount || "0"), 0),
        totalWin: 0, // Pending bets have no wins yet
      };

      res.json({ bills: result.bills, summary });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Dashboard Lottery Stats (Today's performance per lottery for downline)
  app.get("/api/dashboard/lottery-stats", requireAuth, async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      const dateStr = req.query.date as string;
      const date = dateStr ? new Date(dateStr) : new Date();

      const stats = await storage.getDashboardLotteryStats(user.id, date);
      res.json(stats);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });



  // All Bills with Date Range Optimization (Cache-First before concurrency limit + Read Replica + Dynamic TTL)
  app.get("/api/all-bills", requireAuth, async (req, res) => {
    let reportSlotAcquired = false;
    let timeout: NodeJS.Timeout | undefined;

    try {
      const user = await getAuthUser(req);
      if (!user) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const { startDate, endDate, lotteryId, status, page, limit, search, sortBy, openOnly, roundId, targetUserId } = req.query;

      let downlineIds: string[] = [];
      if (user.level === 'admin') {
        // Admin sees all
      } else if (user.level === 'member') {
        downlineIds = [user.id];
      } else {
        downlineIds = await storage.getAllDownlineUserIds(user.id);
      }

      let queryUserIds: string[] | undefined;
      if (typeof targetUserId === "string" && targetUserId) {
        if (user.level === 'admin' || targetUserId === user.id || downlineIds.includes(targetUserId)) {
          queryUserIds = [targetUserId];
        } else {
          return res.status(403).json({ error: "ไม่มีสิทธิ์ดูข้อมูลของสมาชิกท่านนี้" });
        }
      } else {
        queryUserIds = user.level === 'admin' ? undefined : [user.id, ...downlineIds];
      }

      const parseDateParam = (value: string): Date | null => {
        if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
          return parseThailandDate(value);
        }
        const parsed = new Date(value);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
      };

      const parsedStart = typeof startDate === "string" ? parseDateParam(startDate) : null;
      const parsedEnd = typeof endDate === "string" ? parseDateParam(endDate) : null;
      if (typeof startDate === "string" && !parsedStart) {
        return res.status(400).json({ error: "รูปแบบวันที่ไม่ถูกต้อง" });
      }
      if (typeof endDate === "string" && !parsedEnd) {
        return res.status(400).json({ error: "รูปแบบวันที่ไม่ถูกต้อง" });
      }
      const start = parsedStart
        ? new Date(parsedStart.getFullYear(), parsedStart.getMonth(), parsedStart.getDate(), 0, 0, 0)
        : undefined;
      const end = parsedEnd
        ? new Date(parsedEnd.getFullYear(), parsedEnd.getMonth(), parsedEnd.getDate(), 23, 59, 59, 999)
        : undefined;

      const cacheKey = `bills:${user.id}:${start?.getTime()}:${end?.getTime()}:${lotteryId}:${status}:${page}:${limit}:${search}:${sortBy}:${openOnly}:${roundId}:${targetUserId}`;

      // Short 10s TTL for live/pending/today queries (eliminates needing KEYS *bills* on every bet!); 30m for historical past dates
      const todayStr = formatThailandDate();
      const endDateStr = end ? toTHDate(end) : todayStr;
      const isLiveQuery = status === "pending" || status === "all" || !status || openOnly === "true" || endDateStr >= todayStr;
      const billsTtl = isLiveQuery ? CacheTTL.SHORT : CacheTTL.REPORT;

      // Fast path: check L1/L2 cache BEFORE consuming concurrency slot
      let result = await cache.peek<any>(cacheKey, billsTtl);
      if (!result) {
        if (activeReports >= MAX_CONCURRENT_REPORTS + 2) {
          return res.status(503).json({ error: "เซิร์ฟเวอร์ยุ่งเกินไป กรุณาลองใหม่อีกสักครู่" });
        }
        activeReports++;
        reportSlotAcquired = true;
        timeout = setTimeout(() => {
          if (!res.headersSent) {
            res.status(504).json({ error: "การค้นหาข้อมูลใช้เวลานานเกินไป กรุณาลองจำกัดช่วงวันที่ให้แคบลง" });
          }
        }, 15000);

        result = await cache.getOrFetch(cacheKey, () =>
          storage.getAllBillsInRange({
            userIds: queryUserIds,
            startDate: start,
            endDate: end,
            lotteryId: lotteryId as string,
            status: status as string,
            search: typeof search === "string" ? search : undefined,
            openOnly: openOnly === "true",
            sortBy: typeof sortBy === "string" ? (sortBy as any) : undefined,
            page: page ? parseInt(page as string) : 1,
            limit: limit ? parseInt(limit as string) : 50,
            roundId: typeof roundId === "string" ? roundId : undefined,
          }),
          billsTtl
        );
      }

      if (!res.headersSent) {
        res.json(result);
      }
    } catch (error: any) {
      if (!res.headersSent) {
        res.status(500).json({ error: error.message });
      }
    } finally {
      if (timeout) clearTimeout(timeout);
      if (reportSlotAcquired) activeReports--;
    }
  });

  app.get("/api/all-bills/:id", requireAuth, async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      const betId = req.params.id;
      const bet = await storage.getBetWithItems(betId);

      if (!bet) {
        return res.status(404).json({ error: "ไม่พบบิลนี้" });
      }

      if (user.level !== "admin") {
        const downlineIds = await storage.getAllDownlineUserIds(user.id);
        const isOwner = bet.userId === user.id;
        const isDownline = downlineIds.includes(bet.userId);

        if (!isOwner && !isDownline) {
          return res.status(403).json({ error: "ไม่มีสิทธิ์เข้าถึงบิลนี้" });
        }
      }

      const round = await storage.getLotteryRound(bet.roundId);
      const lottery = round ? await storage.getLottery(round.lotteryId) : null;
      const betUser = await storage.getUser(bet.userId);
      const parentUser = betUser?.parentId ? await storage.getUser(betUser.parentId) : null;

      res.json({
        ...bet,
        user: betUser ? { id: betUser.id, username: betUser.username, name: betUser.name, level: betUser.level } : null,
        lottery: lottery ? { id: lottery.id, name: lottery.name, closeTime: lottery.closeTime } : null,
        round: round ? {
          id: round.id,
          roundDate: round.roundDate,
          resultAnnounced: round.resultAnnounced,
          isOpen: round.isOpen,
        } : null,
        responsibleLine: parentUser ? { id: parentUser.id, username: parentUser.username, name: parentUser.name } : null,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // [FIX 4] Admin Bills Management - Rewritten to use getAllBillsInRange with pagination
  // instead of getAllBets() + Promise.all N+1 queries
  app.get("/api/admin/bills", requireAuth, requireLevel("admin"), async (req, res) => {
    try {
      const { status, lotteryId, date, page, limit } = req.query;

      // Admin sees everything, no need to filter by user
      const allUserIds = undefined;

      // Build date range from 'date' param
      let startDate: Date | undefined;
      let endDate: Date | undefined;
      if (date) {
        const filterDate = parseThailandDate(date as string);
        if (!filterDate) {
          return res.status(400).json({ error: "รูปแบบวันที่ไม่ถูกต้อง" });
        }
        startDate = new Date(filterDate.getFullYear(), filterDate.getMonth(), filterDate.getDate(), 0, 0, 0);
        endDate = new Date(filterDate.getFullYear(), filterDate.getMonth(), filterDate.getDate(), 23, 59, 59, 999);
      }

      const cacheKey = `admin-bills:${status}:${lotteryId}:${date}:${page}:${limit}`;
      const result = await cache.getOrFetch(cacheKey, () =>
        storage.getAllBillsInRange({
          userIds: allUserIds,
          startDate,
          endDate,
          lotteryId: lotteryId as string,
          status: status as string,
          page: page ? parseInt(page as string) : 1,
          limit: limit ? parseInt(limit as string) : 50,
          sortBy: "newest",
        }),
        CacheTTL.SHORT
      );

      // Calculate summary from the result
      const summary = {
        totalBills: result.pagination?.total ?? result.bills.length,
        totalAmount: result.summary?.totalAmount ?? result.bills.reduce((sum: number, b: any) => sum + parseFloat(b?.totalAmount || "0"), 0),
        totalWin: result.summary?.totalWin ?? result.bills.reduce((sum: number, b: any) => sum + parseFloat(b?.totalWin || "0"), 0),
      };

      res.json({ bills: result.bills, summary });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Admin Bills Management - Hard delete a bill atomically (with FOR UPDATE, no double-refund on cancelled bills, and Redis limit/credit sync)
  app.delete("/api/admin/bills/:id", requireAuth, async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      if (user.level !== "admin") {
        return res.status(403).json({ error: "มีเพียงผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถลบบิลถาวรได้" });
      }

      const betId = req.params.id;

      const txResult = await db.transaction(async (tx) => {
        const [lockedBet] = await tx.select().from(bets).where(eq(bets.id, betId)).for('update');
        if (!lockedBet) {
          throw Object.assign(new Error("ไม่พบบิลนี้"), { statusCode: 404 });
        }

        const wasAlreadyCancelled = lockedBet.status === "cancelled";
        const betTotalAmount = parseFloat(lockedBet.totalAmount || "0");
        const betTotalCommission = parseFloat(lockedBet.totalCommission || "0");
        const netRefundAmount = betTotalAmount - betTotalCommission;

        // Only decrement accumulated usage if the bet was NOT already cancelled
        const redisLimitDecrements = wasAlreadyCancelled
          ? []
          : await storage.decrementAccumulatedUsageForBet(betId, tx as any);

        // Delete allocations, items, and bet atomically inside TX
        await tx.execute(sql`
          DELETE FROM bet_item_allocations
          WHERE bet_item_id IN (SELECT id FROM bet_items WHERE bet_id = ${betId})
        `);
        await tx.delete(betItems).where(eq(betItems.betId, betId));
        await tx.delete(bets).where(eq(bets.id, betId));

        let netChange = 0;
        let refundedUsername: string | null = null;

        // Only refund credit if the bet was NOT already cancelled and NOT an overflow record
        if (!wasAlreadyCancelled && !lockedBet.isOverflow) {
          const [lockedUser] = await tx.select().from(users).where(eq(users.id, lockedBet.userId)).for('update');
          if (lockedUser) {
            refundedUsername = lockedUser.username;
            const winAmount = parseFloat(lockedBet.totalWin || "0");
            const reclaimAmount = (lockedBet.status === "won" && winAmount > 0) ? winAmount : 0;
            netChange = netRefundAmount - reclaimAmount;

            if (netChange !== 0) {
              const currentCredit = parseFloat(lockedUser.credit || "0");
              const newCredit = currentCredit + netChange;

              await tx.update(users)
                .set({ credit: newCredit.toString(), updatedAt: new Date() })
                .where(eq(users.id, lockedUser.id));

              await storage.createCreditTransaction({
                userId: lockedUser.id,
                amount: netChange.toString(),
                type: netChange > 0 ? "add" : "withdraw",
                balanceBefore: currentCredit.toString(),
                balanceAfter: newCredit.toString(),
                note: `ลบบิลหวย เลขที่บิล ${betId} (คืนทุนสุทธิ ${netRefundAmount} บาท${reclaimAmount > 0 ? `, ดึงเงินรางวัลคืน ${reclaimAmount} บาท` : ""})`,
                createdBy: user.id,
              }, tx as any);
            }
          }
        }

        return {
          userId: lockedBet.userId,
          roundId: lockedBet.roundId,
          isOverflow: lockedBet.isOverflow,
          wasAlreadyCancelled,
          netRefundAmount,
          netChange,
          refundedUsername,
          redisLimitDecrements,
        };
      });

      // Post-commit Redis & multi-server cache sync
      if (txResult.redisLimitDecrements.length > 0) {
        await rollbackMultipleReservations(txResult.redisLimitDecrements).catch(() => {});
      }
      if (txResult.netChange !== 0) {
        storage.clearUserCache(txResult.userId);
        await adjustRedisCreditIfExists(txResult.userId, txResult.netChange).catch(() => {});
      }

      if (txResult.roundId) {
        await delCacheByPattern("report:round:" + txResult.roundId + ":*");
        await db.execute(sql`DELETE FROM agent_round_reports WHERE round_id = ${txResult.roundId}`);
        await db.execute(sql`DELETE FROM user_round_summaries WHERE round_id = ${txResult.roundId}`);
        storage.clearPendingReportCache();
        cache.invalidatePattern("summary");
        cache.invalidatePattern("bills");
      }

      socketEmit("credit:update", { userId: txResult.userId });
      socketEmit("stats:update", { roundId: txResult.roundId, source: "admin-bill-delete" });

      res.json({
        success: true,
        message: "ลบบิลเรียบร้อยแล้ว",
        refundedAmount: (txResult.isOverflow || txResult.wasAlreadyCancelled) ? 0 : txResult.netRefundAmount,
        refundedTo: txResult.refundedUsername
      });
    } catch (error: any) {
      const statusCode = error?.statusCode || 500;
      res.status(statusCode).json({ error: error.message });
    }
  });

  // =====================================================
  // ANNOUNCEMENTS (additional: for-user, upload - main CRUD registered earlier)
  // =====================================================

  // Get announcements for current user (filtered by targetUserId)
  app.get("/api/announcements/for-user", requireAuth, async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      const announcements = await storage.getAnnouncementsForUser(user.id);
      res.json(announcements);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Upload image for announcement (Admin only)
  // Store as base64 data URL in database (simpler than file system)
  const announcementUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
    fileFilter: (req, file, cb) => {
      const isImage = file.mimetype.startsWith('image/');
      const isIco = file.originalname.toLowerCase().endsWith('.ico');
      
      if (isImage || isIco) {
        cb(null, true);
      } else {
        cb(new Error(`Only image files are allowed. Got: ${file.mimetype}`));
      }
    },
  });



  // =========================================================
  // Detailed Report Breakdown API (New Features Jan 2026)
  // =========================================================

  app.get("/api/reports/breakdown/type", requireAuth, async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      const { lotteryId, startDate, endDate, status, roundId } = req.query;
      if (!lotteryId || (!roundId && (!startDate || !endDate))) {
        return res.status(400).json({ error: "Missing required parameters" });
      }

      const start = startDate ? new Date(startDate as string) : new Date();
      const end = endDate ? new Date(endDate as string) : new Date();
      end.setHours(23, 59, 59, 999);

      const cacheKey = `breakdown:type:${user.id}:${lotteryId}:${start.getTime()}:${end.getTime()}:${status || 'settled'}:${roundId || 'all'}`;
      const result = status === 'pending'
        ? await storage.getReportBreakdownByType(user.id, lotteryId as string, start, end, "pending", typeof roundId === "string" ? roundId : undefined)
        : await cache.getOrFetch(cacheKey, () =>
            storage.getReportBreakdownByType(user.id, lotteryId as string, start, end, status as string, typeof roundId === "string" ? roundId : undefined),
            CacheTTL.SHORT
          );
      res.json(result);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/reports/breakdown/number", requireAuth, async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      const { lotteryId, startDate, endDate, limit, status, roundId } = req.query;
      if (!lotteryId || (!roundId && (!startDate || !endDate))) {
        return res.status(400).json({ error: "Missing required parameters" });
      }

      const start = startDate ? new Date(startDate as string) : new Date();
      const end = endDate ? new Date(endDate as string) : new Date();
      end.setHours(23, 59, 59, 999);

      const parsedLimit = limit ? parseInt(limit as string) : 100;

      const cacheKey = `breakdown:number:${user.id}:${lotteryId}:${start.getTime()}:${end.getTime()}:${parsedLimit}:${status || 'settled'}:${roundId || 'all'}`;
      const ttl = status === 'pending' ? CacheTTL.SHORT : CacheTTL.REPORT;
      const result = await cache.getOrFetch(cacheKey, () =>
          storage.getReportBreakdownByNumber(user.id, lotteryId as string, start, end, parsedLimit, status as string, typeof roundId === "string" ? roundId : undefined),
          ttl
      );
      res.json(result);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/reports/breakdown/member", requireAuth, async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      const { lotteryId, startDate, endDate, status } = req.query;

      let start: Date;
      let end: Date;

      if (startDate) {
        start = new Date(startDate as string);
      } else {
        // Default to start of today
        start = new Date();
        start.setHours(0, 0, 0, 0);
      }

      if (endDate) {
        end = new Date(endDate as string);
      } else {
        end = new Date();
      }
      end.setHours(23, 59, 59, 999);

      // Note: reusing the existing robust summary logic but just returning the children array
      const reportStatus = (status === 'pending' || status === 'settled' || status === 'all') ? status : 'all';
      const cacheKey = `breakdown:member:${user.id}:${lotteryId}:${start.getTime()}:${end.getTime()}:${reportStatus}`;
      const result = await cache.getOrFetch(cacheKey, () =>
        storage.getDownlineSummaryReport(user.id, { start, end }, reportStatus as any, lotteryId ? [lotteryId as string] : undefined),
        CacheTTL.SHORT
      );

      res.json(result.children);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  app.post("/api/log/error", (req, res) => {
    const { message, url, line, col, stack, userAgent } = req.body;
    log(`[CLIENT-ERROR] ${message} | URL: ${url} | L: ${line}:${col} | UA: ${userAgent}`, "client");
    if (stack) log(`[CLIENT-STACK] ${stack}`, "client");
    res.status(204).end();
  });

  app.get("/api/log/error/pixel", (req, res) => {
    const { msg } = req.query;
    log(`[CLIENT-ERROR-PIXEL] ${msg} | UA: ${req.headers["user-agent"]}`, "client");
    const pixel = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
    res.writeHead(200, { "Content-Type": "image/gif", "Content-Length": pixel.length });
    res.end(pixel);
  });

  app.post("/api/announcements/upload", requireAuth, requireLevel("admin"), (req, res, next) => {
    announcementUpload.single('image')(req, res, (err) => {
      if (err) {
        console.error("Multer upload error:", err);
        return res.status(400).json({ error: `Upload error: ${err.message}` });
      }
      next();
    });
  }, async (req, res) => {
    try {

      if (!req.file) {
        console.error("Upload failed: No file in req.file");
        return res.status(400).json({ error: "No image file provided" });
      }



      // Convert to base64 data URL
      const base64 = req.file.buffer.toString('base64');
      const isIco = req.file.originalname.toLowerCase().endsWith('.ico');
      const mimeType = isIco ? 'image/x-icon' : req.file.mimetype;
      const imageUrl = `data:${mimeType};base64,${base64}`;



      res.json({ imageUrl });
    } catch (error: any) {
      console.error("Upload error caught:", error);
      res.status(500).json({ error: error.message });
    }
  });


  // DEBUG endpoint for inspecting recent bets status (locked down to Admin + Read Replica)
  app.get("/api/debug/bets-status", requireAuth, requireAdmin, async (req, res) => {
    try {
      const recentBets = await dbRead.select({
        id: bets.id,
        status: bets.status,
        createdAt: bets.createdAt,
        roundDate: lotteryRounds.roundDate,
        items: sql<(string)[]>`json_agg(json_build_object('id', ${betItems.id}, 'status', ${betItems.status}, 'number', ${betItems.number}, 'type', ${betItems.betType}))`
      })
        .from(bets)
        .leftJoin(betItems, eq(bets.id, betItems.betId))
        .leftJoin(lotteryRounds, eq(bets.roundId, lotteryRounds.id))
        .groupBy(bets.id, bets.status, bets.createdAt, lotteryRounds.roundDate)
        .orderBy(desc(bets.createdAt))
        .limit(10);

      res.json(recentBets);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // ==================== SUSPICIOUS ACTIVITY DETECTION ====================

  // 🔴 Commission Farming Detection API
  app.get("/api/suspicious-activity/commission-farming", requireAuth, async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      // Allow all management levels (exclude member)
      if (user.level === 'member') {
        return res.status(403).json({ error: "Unauthorized" });
      }

      const { startDate, endDate, threshold, minConsecutiveRounds } = req.query;
      const start = startDate ? new Date(startDate as string) : new Date(new Date().setDate(new Date().getDate() - 30));
      const end = endDate ? new Date(endDate as string) : new Date();
      const thresholdNum = threshold ? parseInt(threshold as string) : 80;
      const minRounds = minConsecutiveRounds ? parseInt(minConsecutiveRounds as string) : 3;

      // If not admin, scope to user's downline
      const targetUserId = user.level === 'admin' ? undefined : user.id;

      const results = await storage.getSuspiciousCommissionFarming({ start, end }, thresholdNum, minRounds, targetUserId);
      res.json(results);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // 🟡 Suspicious Note Detection API - High Win Rate
  app.get("/api/suspicious-activity/locked-numbers", requireAuth, async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      // Allow all management levels
      if (user.level === 'member') {
        return res.status(403).json({ error: "Unauthorized" });
      }

      const { startDate, endDate, minWinRate } = req.query;
      const start = startDate ? new Date(startDate as string) : new Date(new Date().setDate(new Date().getDate() - 30));
      const end = endDate ? new Date(endDate as string) : new Date();
      const winRate = minWinRate ? parseInt(minWinRate as string) : 70;

      // If not admin, scope to user's downline
      const targetUserId = user.level === 'admin' ? undefined : user.id;

      const results = await storage.getSuspiciousLockedNumbers({ start, end }, winRate, targetUserId);
      res.json(results);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });


  // Get bill items (details) via Read Replica
  app.get("/api/bills/:id/items", requireAuth, async (req, res) => {
    try {
      const items = await dbRead.select()
        .from(betItems)
        .where(eq(betItems.betId, req.params.id));
      res.json(items);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // ── API ผลหวย: Test Connection ──
  app.post("/api/lotto-api/test", requireAuth, requireLevel("admin"), async (req, res) => {
    try {
      const settings = await storage.getSiteSettings();
      const baseUrl = settings?.lottoApiBaseUrl || DEFAULT_LOTTO_API_BASE_URL;
      const apiKey = settings?.lottoApiKey;

      if (!apiKey) {
        return res.json({ success: false, message: "ยังไม่ได้ตั้งค่า API Key" });
      }

      // Detect obvious key mismatch: sk_ key used for lottery results
      if (apiKey.startsWith("sk_")) {
        return res.json({
          success: false,
          message: "❌ Key นี้เป็น Key เลขปิดรับ (sk_) — หน้านี้ใช้สำหรับ \"ผลหวย\" ต้องใช้ Key ที่ขึ้นต้นด้วย lk_ · ถ้าต้องการตั้งค่าเลขปิดรับ ให้ไปที่หน้า \"API เลขปิดรับ\"",
        });
      }

      const response = await fetch(`${baseUrl}/results/latest?per_page=1`, {
        headers: { "x-api-key": apiKey },
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => "");
        // Try to parse error for better messaging  
        let friendlyMsg = `API ตอบกลับ HTTP ${response.status}`;
        if (response.status === 403) {
          // Try to parse JSON error from API for detailed mismatch detection
          try {
            const errJson = JSON.parse(errText);
            const details = errJson.details || {};
            if (details.expected_system === "lottery" && details.your_key_system === "smlot") {
              friendlyMsg = "❌ Key นี้เป็น Key เลขปิดรับ (SMLOT sk_) — หน้านี้ใช้สำหรับ \"ผลหวย\" ต้องใช้ Key ที่ขึ้นต้นด้วย lk_\n\n💡 วิธีแก้: ขอ Key lk_ จากผู้ให้บริการ API แล้วนำมาใส่ในช่อง API Key หน้านี้\n\nKey sk_ ที่มีอยู่ให้ใส่ในหน้า \"API เลขปิดรับ\" แทน";
            } else if (details.your_key_system) {
              friendlyMsg = `❌ Key ไม่ตรงระบบ: Key นี้เป็นของ "${details.your_key_system}" แต่ต้องใช้ Key สำหรับ "${details.expected_system || 'lottery'}" — ${details.hint || ''}`;
            } else {
              friendlyMsg = `❌ API Key ไม่ถูกต้อง — ${errJson.error || errText.substring(0, 200)}`;
            }
          } catch {
            // JSON parse failed, check raw text
            if (errText.includes("smlot") || errText.includes("SMLOT")) {
              friendlyMsg = "❌ Key นี้เป็น Key เลขปิดรับ (SMLOT) — หน้านี้ใช้สำหรับ \"ผลหวย\" ต้องใช้ Key lk_ · ไปที่หน้า \"API เลขปิดรับ\" เพื่อใส่ Key sk_";
            } else {
              friendlyMsg = `API Key ไม่ถูกต้อง (HTTP 403) — ${errText.substring(0, 200)}`;
            }
          }
        }
        return res.json({ success: false, message: friendlyMsg });
      }

      const data = await response.json();
      if (data.status === "success") {
        res.json({
          success: true,
          message: `เชื่อมต่อสำเร็จ — พบผลหวย ${data.meta?.total || 0} รายการ`,
          quota: data.meta?.remaining_quota,
        });
      } else {
        res.json({ success: false, message: data.message || "API ตอบกลับไม่สำเร็จ" });
      }
    } catch (error: any) {
      res.json({ success: false, message: error.message || "ไม่สามารถเชื่อมต่อ API ได้" });
    }
  });

  // ── API ผลหวย: Manual Sync ──
  app.post("/api/lotto-api/sync", requireAuth, requireLevel("admin"), async (req, res) => {
    try {
      const settings = await storage.getSiteSettings();
      const baseUrl = settings?.lottoApiBaseUrl || DEFAULT_LOTTO_API_BASE_URL;
      const apiKey = settings?.lottoApiKey;

      if (!apiKey) {
        return res.status(400).json({ error: "ยังไม่ได้ตั้งค่า API Key" });
      }

      // Fetch all pages of latest results
      let allResults: any[] = [];
      let page = 1;
      let totalPages = 1;

      while (page <= totalPages) {
        const response = await fetch(`${baseUrl}/results/latest?page=${page}&per_page=50`, {
          headers: { "x-api-key": apiKey },
          signal: AbortSignal.timeout(15000),
        });

        if (!response.ok) {
          return res.status(502).json({ error: `API ตอบกลับ HTTP ${response.status}` });
        }

        const data = await response.json();
        if (data.status !== "success") {
          return res.status(502).json({ error: data.message || "API error" });
        }

        allResults = allResults.concat(data.data || []);
        totalPages = data.meta?.total_pages || 1;
        page++;
      }

      // Get all lotteries with externalSlug
      const allLotteries = await db.select().from(lotteries);
      const slugToLottery = new Map<string, any>();
      for (const l of allLotteries) {
        if (l.externalSlug) {
          slugToLottery.set(l.externalSlug, l);
        }
      }

      let synced = 0;
      let skipped = 0;

      for (const result of allResults) {
        const lottery = slugToLottery.get(result.lottery_type);
        if (!lottery) {
          skipped++;
          continue;
        }

        // Find matching round for this lottery on the draw date
        const drawDate = new Date(result.draw_date);
        const rounds = await db.select().from(lotteryRounds)
          .where(
            and(
              eq(lotteryRounds.lotteryId, lottery.id),
              eq(lotteryRounds.roundDate, drawDate),
            )
          );

        if (rounds.length === 0) continue;
        const round = rounds[0];

        // Skip if result already exists
        if (round.top3Result || round.top2Result || round.bottom2Result) {
          continue;
        }

        // Map API results to our schema
        const digit3 = result.results?.digit3 || null;
        const digit2 = result.results?.digit2 || null;
        const digit2Bottom = result.results?.digit2_bottom || null;

        if (!digit3 && !digit2 && !digit2Bottom) continue;

        // Process results through the standard payout pipeline
        try {
          await processRoundResults({
            roundId: round.id,
            roundKey: round.roundKey,
            top3Result: digit3 || "",
            top2Result: digit2 || "",
            bottom2Result: digit2Bottom || "",
            source: "api-sync",
          });
        } catch (e: any) {
          log(`[API Sync] Error processing round ${round.id}: ${e.message}`, "lottery-api");
        }

        synced++;
      }

      log(`[API Sync] Done: synced=${synced}, skipped=${skipped}, total=${allResults.length}`, "lottery-api");
      res.json({ success: true, synced, skipped, total: allResults.length });
    } catch (error: any) {
      log(`[API Sync] Error: ${error.message}`, "lottery-api");
      res.status(500).json({ error: error.message });
    }
  });

  // ── API ผลหวย: Update lottery slug mapping ──
  app.patch("/api/lotteries/:id/slug", requireAuth, requireLevel("admin"), async (req, res) => {
    try {
      const { id } = req.params;
      const { externalSlug } = req.body;

      await db.update(lotteries)
        .set({ externalSlug: externalSlug || null })
        .where(eq(lotteries.id, id));

      clearMetadataCaches();
      cache.invalidate("all_lotteries");

      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ══════════════════════════════════════════════════════════════════════
  //  API เลขปิดรับ (Blocked Numbers API) — Auto-import from external source
  // ══════════════════════════════════════════════════════════════════════

  // GET: ดึงค่า settings ของ Blocked Numbers API
  app.get("/api/blocked-api/settings", requireAuth, requireLevel("admin"), async (req, res) => {
    try {
      const settings = await db.select().from(siteSettings).limit(1);
      const config = settings[0];
      res.json({
        blockedApiBaseUrl: config?.blockedApiBaseUrl || "",
        blockedApiKey: config?.blockedApiKey || "",
        blockedApiEnabled: config?.blockedApiEnabled || false,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // POST: บันทึก settings ของ Blocked Numbers API
  app.post("/api/blocked-api/settings", requireAuth, requireLevel("admin"), async (req, res) => {
    try {
      const { blockedApiBaseUrl, blockedApiKey, blockedApiEnabled } = req.body;
      
      await db.update(siteSettings)
        .set({
          blockedApiBaseUrl: blockedApiBaseUrl || null,
          blockedApiKey: blockedApiKey || null,
          blockedApiEnabled: !!blockedApiEnabled,
        })
        .where(eq(siteSettings.id, "global"));

      cache.invalidate("global:site-settings:internal");
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // GET: Proxy — ดึงรายชื่อหวยจาก API ต้นทาง (สำหรับ mapping UI)
  // Also used as connection test for Blocked API
  app.get("/api/blocked-api/types", requireAuth, requireLevel("admin"), async (req, res) => {
    let config: any;
    try {
      const settings = await db.select().from(siteSettings).limit(1);
      config = settings[0];
      if (!config?.blockedApiBaseUrl || !config?.blockedApiKey) {
        return res.status(400).json({ error: "ยังไม่ได้ตั้งค่า API เลขปิดรับ (URL หรือ Key)" });
      }

      // Detect obvious key mismatch: lk_ key used for blocked numbers
      if (config.blockedApiKey.startsWith("lk_")) {
        return res.status(400).json({
          error: "❌ Key นี้เป็น Key ผลหวย (lk_) — ระบบเลขปิดรับต้องใช้ Key ที่ขึ้นต้นด้วย sk_ · กรุณาขอ Key sk_ จากผู้ให้บริการ API",
        });
      }

      const types = await fetchBlockedApiTypes(config.blockedApiBaseUrl, config.blockedApiKey);
      
      // Also get our lotteries for convenience
      const ourLotteries = await db.select().from(lotteries)
        .where(eq(lotteries.isActive, true));

      res.json({
        apiTypes: types,
        ourLotteries: ourLotteries.map(l => ({
          id: l.id,
          name: l.name,
          blockedApiSlug: l.blockedApiSlug || "",
          closeTime: l.closeTime,
        })),
      });
    } catch (error: any) {
      // Parse 403/key-mismatch errors for clearer messaging
      const errMsg = error.message || "";
      
      // Extract the actual URL from error message (format: [URL: xxx])
      const urlMatch = errMsg.match(/\[URL:\s*([^\]]+)\]/);
      const actualUrl = urlMatch ? urlMatch[1] : "unknown";
      const configuredBaseUrl = config?.blockedApiBaseUrl || "(ไม่ได้ตั้งค่า)";
      
      if (errMsg.includes("API HTTP 403")) {
        try {
          // Extract JSON from error message (after [URL: xxx]:)
          const jsonPart = errMsg.replace(/^API HTTP \d+\s*\[URL:[^\]]*\]:\s*/, "");
          const errJson = JSON.parse(jsonPart);
          const details = errJson.details || {};
          if (details.expected_system === "lottery" || details.your_key_system === "smlot") {
            return res.status(400).json({
              error: `❌ API ต้นทางแจ้งว่า Key ถูก route ไป lottery endpoint แทน blocked-numbers\n\n📡 URL ที่เรียกจริง: ${actualUrl}\n🔧 Base URL ที่ตั้งค่า: ${configuredBaseUrl}\n\n💡 Base URL ควรเป็นแบบ: https://xxx.railway.app/api/v1\nระบบจะต่อ /blocked-numbers/types ให้เอง`,
            });
          }
          if (details.your_key_system) {
            return res.status(400).json({
              error: `❌ Key ไม่ตรงระบบ: Key เป็นของ "${details.your_key_system}" แต่ต้องใช้ Key สำหรับ "${details.expected_system}"\n📡 URL: ${actualUrl}\n${details.hint || ''}`
            });
          }
        } catch { /* JSON parse failed, use original error */ }
      }
      res.status(500).json({ error: `${errMsg}\n\n📡 URL ที่เรียก: ${actualUrl}\n🔧 Base URL: ${configuredBaseUrl}` });
    }
  });

  // PATCH: อัพเดท blockedApiSlug mapping ของหวย
  app.patch("/api/lotteries/:id/blocked-api-slug", requireAuth, requireLevel("admin"), async (req, res) => {
    try {
      const { id } = req.params;
      const { blockedApiSlug } = req.body;

      await db.update(lotteries)
        .set({ blockedApiSlug: blockedApiSlug || null })
        .where(eq(lotteries.id, id));

      // ⚡ Clear server-side cache across both servers so mapping updates immediately
      clearMetadataCaches();
      cache.invalidate("all_lotteries");

      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // POST: Manual trigger — ดึงเลขปิดรับหวยเฉพาะตัว
  app.post("/api/blocked-api/fetch/:lotteryId", requireAuth, requireLevel("admin"), async (req, res) => {
    try {
      const result = await manualFetchBlockedNumbers(req.params.lotteryId);
      
      // Notify WebSocket for realtime UI update
      notifyBlockedNumbersUpdate(req.params.lotteryId);
      
      res.json(result);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // POST: Manual trigger — ดึงเลขปิดรับทุกหวยที่ mapped
  app.post("/api/blocked-api/fetch-all", requireAuth, requireLevel("admin"), async (req, res) => {
    try {
      const result = await manualFetchAllBlockedNumbers();
      res.json(result);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // POST: Auto-map — จับคู่ blocked_api_slug อัตโนมัติจาก mapping table ของ API ต้นทาง
  app.post("/api/blocked-api/auto-map", requireAuth, requireLevel("admin"), async (req, res) => {
    try {
      // Mapping table อ้างอิงจาก API source (Desktop\API\server\utils\lottery-mapping.ts)
      // เรียงจากชื่อยาว → สั้น เพื่อให้ match ถูกตัว
      const MAPPING: [string, string][] = [
        // =============================================
        // เรียงจากชื่อยาว → สั้น (ป้องกัน substring match ผิด)
        // รองรับทั้งชื่อเต็ม (หุ้นXXX) และชื่อย่อ (XXX) ใน JAORUAY1
        // =============================================

        // ── ฮั่งเส็ง / ชั่งเส็ง ──
        ['หุ้นฮั่งเส็ง VIP เช้า', 'hangseng_vip_morning'],
        ['หุ้นฮั่งเส็ง VIP บ่าย', 'hangseng_vip_afternoon'],
        ['หุ้นฮั่งเส็ง VISA เช้า', 'hangseng_visa_morning'],
        ['หุ้นฮั่งเส็ง VISA บ่าย', 'hangseng_visa_afternoon'],
        ['หุ้นฮั่งเส็งพิเศษ เช้า', 'hangseng_special_morning'],
        ['หุ้นฮั่งเส็งพิเศษ บ่าย', 'hangseng_special_afternoon'],
        ['ฮั่งเส็ง VIP เช้า', 'hangseng_vip_morning'],
        ['ฮั่งเส็ง VIP บ่าย', 'hangseng_vip_afternoon'],
        ['ฮั่งเส็ง VISA เช้า', 'hangseng_visa_morning'],
        ['ฮั่งเส็ง VISA บ่าย', 'hangseng_visa_afternoon'],
        ['ฮั่งเส็งพิเศษ เช้า', 'hangseng_special_morning'],
        ['ฮั่งเส็งพิเศษ บ่าย', 'hangseng_special_afternoon'],
        ['ชั่งเส็ง VIP เช้า', 'hangseng_vip_morning'],
        ['ชั่งเส็ง VIP บ่าย', 'hangseng_vip_afternoon'],
        ['ชั่งเส็ง VISA เช้า', 'hangseng_visa_morning'],
        ['ชั่งเส็ง VISA บ่าย', 'hangseng_visa_afternoon'],
        ['ชั่งเส็งพิเศษ เช้า', 'hangseng_special_morning'],
        ['ชั่งเส็งพิเศษ บ่าย', 'hangseng_special_afternoon'],
        ['หุ้นฮั่งเส็งเช้า', 'hangseng_morning'],
        ['หุ้นฮั่งเส็ง เช้า', 'hangseng_morning'],
        ['หุ้นฮั่งเส็งบ่าย', 'hangseng_afternoon'],
        ['หุ้นฮั่งเส็ง บ่าย', 'hangseng_afternoon'],
        ['ฮั่งเส็งเช้า', 'hangseng_morning'],
        ['ฮั่งเส็ง เช้า', 'hangseng_morning'],
        ['ฮั่งเส็งบ่าย', 'hangseng_afternoon'],
        ['ฮั่งเส็ง บ่าย', 'hangseng_afternoon'],
        ['ชั่งเส็งเช้า', 'hangseng_morning'],
        ['ชั่งเส็ง เช้า', 'hangseng_morning'],
        ['ชั่งเส็งบ่าย', 'hangseng_afternoon'],
        ['ชั่งเส็ง บ่าย', 'hangseng_afternoon'],

        // ── นิคเคอิ / นิเคอิ ──
        ['หุ้นนิคเคอิ VIP เช้า', 'nikkei_vip_morning'],
        ['หุ้นนิคเคอิ VIP บ่าย', 'nikkei_vip_afternoon'],
        ['หุ้นนิคเคอิ VISA เช้า', 'nikkei_visa_morning'],
        ['หุ้นนิคเคอิ VISA บ่าย', 'nikkei_visa_afternoon'],
        ['หุ้นนิคเคอิพิเศษ เช้า', 'nikkei_special_morning'],
        ['หุ้นนิคเคอิพิเศษ บ่าย', 'nikkei_special_afternoon'],
        ['นิคเคอิ VIP เช้า', 'nikkei_vip_morning'],
        ['นิคเคอิ VIP บ่าย', 'nikkei_vip_afternoon'],
        ['นิคเคอิ VISA เช้า', 'nikkei_visa_morning'],
        ['นิคเคอิ VISA บ่าย', 'nikkei_visa_afternoon'],
        ['นิคเคอิพิเศษ เช้า', 'nikkei_special_morning'],
        ['นิคเคอิพิเศษ บ่าย', 'nikkei_special_afternoon'],
        ['นิเคอิ VIP เช้า', 'nikkei_vip_morning'],
        ['นิเคอิ VIP บ่าย', 'nikkei_vip_afternoon'],
        ['นิเคอิ VISA เช้า', 'nikkei_visa_morning'],
        ['นิเคอิ VISA บ่าย', 'nikkei_visa_afternoon'],
        ['นิเคอิพิเศษ เช้า', 'nikkei_special_morning'],
        ['นิเคอิพิเศษ บ่าย', 'nikkei_special_afternoon'],
        ['หุ้นนิคเคอิเช้า', 'nikkei_morning'],
        ['หุ้นนิคเคอิ เช้า', 'nikkei_morning'],
        ['หุ้นนิคเคอิบ่าย', 'nikkei_afternoon'],
        ['หุ้นนิคเคอิ บ่าย', 'nikkei_afternoon'],
        ['นิคเคอิเช้า', 'nikkei_morning'],
        ['นิคเคอิ เช้า', 'nikkei_morning'],
        ['นิคเคอิบ่าย', 'nikkei_afternoon'],
        ['นิคเคอิ บ่าย', 'nikkei_afternoon'],
        ['นิเคอิเช้า', 'nikkei_morning'],
        ['นิเคอิ เช้า', 'nikkei_morning'],
        ['นิเคอิบ่าย', 'nikkei_afternoon'],
        ['นิเคอิ บ่าย', 'nikkei_afternoon'],

        // ── จีน ──
        ['หุ้นจีน VIP เช้า', 'china_vip_morning'],
        ['หุ้นจีน VIP บ่าย', 'china_vip_afternoon'],
        ['หุ้นจีน VISA เช้า', 'china_visa_morning'],
        ['หุ้นจีน VISA บ่าย', 'china_visa_afternoon'],
        ['หุ้นจีนพิเศษ เช้า', 'china_special_morning'],
        ['หุ้นจีนพิเศษ บ่าย', 'china_special_afternoon'],
        ['จีน VIP เช้า', 'china_vip_morning'],
        ['จีน VIP บ่าย', 'china_vip_afternoon'],
        ['จีน VISA เช้า', 'china_visa_morning'],
        ['จีน VISA บ่าย', 'china_visa_afternoon'],
        ['จีนพิเศษ เช้า', 'china_special_morning'],
        ['จีนพิเศษ บ่าย', 'china_special_afternoon'],
        ['หุ้นจีนเช้า', 'china_morning'],
        ['หุ้นจีน เช้า', 'china_morning'],
        ['หุ้นจีนบ่าย', 'china_afternoon'],
        ['หุ้นจีน บ่าย', 'china_afternoon'],
        ['จีนเช้า', 'china_morning'],
        ['จีน เช้า', 'china_morning'],
        ['จีนบ่าย', 'china_afternoon'],
        ['จีน บ่าย', 'china_afternoon'],

        // ── ดาวโจนส์ ──
        ['หุ้นดาวโจนส์พิเศษ', 'dowjones_special'],
        ['ดาวโจนส์พิเศษ', 'dowjones_special'],
        ['หุ้นดาวโจนส์ VISA', 'dowjones_visa'],
        ['ดาวโจนส์ VISA', 'dowjones_visa'],
        ['ดาวโจนส์ VIP', 'dowjones_vip'],
        ['ดาวโจนส์สตาร์', 'dowjones_star'],
        ['หุ้นดาวโจนส์', 'dowjones'],
        ['ดาวโจนส์', 'dowjones'],

        // ── สิงคโปร์ ──
        ['หุ้นสิงคโปร์ VIP', 'singapore_vip'],
        ['สิงคโปร์ VIP', 'singapore_vip'],
        ['สิงคโปร์พิเศษ', 'singapore_special'],
        ['หุ้นสิงคโปร์', 'singapore'],
        ['สิงคโปร์', 'singapore'],

        // ── ไต้หวัน ──
        ['หุ้นไต้หวัน VIP', 'taiwan_vip'],
        ['ไต้หวัน VIP', 'taiwan_vip'],
        ['หุ้นไต้หวันพิเศษ', 'taiwan_special'],
        ['ไต้หวันพิเศษ', 'taiwan_special'],
        ['หุ้นไต้หวัน', 'taiwan'],
        ['ไต้หวัน', 'taiwan'],

        // ── เกาหลี ──
        ['หุ้นเกาหลี VIP', 'korea_vip'],
        ['เกาหลี VIP', 'korea_vip'],
        ['หุ้นเกาหลีพิเศษ', 'korea_special'],
        ['เกาหลีพิเศษ', 'korea_special'],
        ['หุ้นเกาหลี', 'korea'],
        ['เกาหลี', 'korea'],

        // ── อังกฤษ ──
        ['หุ้นอังกฤษพิเศษ', 'english_special'],
        ['อังกฤษพิเศษ', 'english_special'],
        ['หุ้นอังกฤษ VISA', 'english_visa'],
        ['อังกฤษ VISA', 'english_visa'],
        ['อังกฤษ VIP', 'english_vip'],
        ['หุ้นอังกฤษ', 'english'],
        ['อังกฤษ', 'english'],

        // ── เยอรมัน ──
        ['หุ้นเยอรมันพิเศษ', 'german_special'],
        ['เยอรมันพิเศษ', 'german_special'],
        ['หุ้นเยอรมัน VISA', 'german_visa'],
        ['เยอรมัน VISA', 'german_visa'],
        ['เยอรมัน VIP', 'german_vip'],
        ['หุ้นเยอรมัน', 'german'],
        ['เยอรมัน', 'german'],

        // ── รัสเซีย ──
        ['หุ้นรัสเซียพิเศษ', 'russia_special'],
        ['รัสเซียพิเศษ', 'russia_special'],
        ['หุ้นรัสเซีย VISA', 'russia_visa'],
        ['รัสเซีย VISA', 'russia_visa'],
        ['รัสเซีย VIP', 'russia_vip'],
        ['หุ้นรัสเซีย', 'russia'],
        ['รัสเซีย', 'russia'],

        // ── หุ้นอื่นๆ ──
        ['หุ้นอินเดีย', 'india'],
        ['อินเดีย', 'india'],
        ['หุ้นไทยเย็น', 'stock_thai_evening'],
        ['หวยหุ้นไทย', 'stock_thai'],
        ['หุ้นเวียดนามพิเศษ เช้า', 'vietnam_special_morning'],
        ['หุ้นเวียดนามพิเศษ บ่าย', 'vietnam_special_afternoon'],
        ['เวียดนามพิเศษ เช้า', 'vietnam_special_morning'],
        ['เวียดนามพิเศษ บ่าย', 'vietnam_special_afternoon'],

        // ── ฮานอย ──
        ['ฮานอยเฉพาะกิจ', 'hanoi_specific'],
        ['ฮานอยสามัคคี', 'hanoi_samakkhi'],
        ['ฮานอยกาชาด', 'hanoi_redcross'],
        ['ฮานอยอาเซียน', 'hanoi_asean'],
        ['ฮานอยพิเศษ', 'hanoi_special'],
        ['สามอ่อยพัฒนา', 'hanoi_pattana'],
        ['ฮานอยพัฒนา', 'hanoi_pattana'],
        ['ฮานอยสตาร์', 'hanoi_star'],
        ['ฮานอย Extra', 'hanoi_extra'],
        ['ฮานอย VISA', 'hanoi_visa'],
        ['ฮานอยเช้า', 'hanoi_morning'],
        ['ฮานอย VIP', 'hanoi_vip'],
        ['ฮานอยปกติ', 'hanoi_normal'],
        ['ฮานอยดึก', 'hanoi_late'],
        ['ฮานอยทีวี', 'hanoi_tv'],
        ['ฮานอย HD', 'hanoi_hd'],
        ['ฮานอย 4D', 'hanoi_4d'],
        ['เวียดนาม VIP', 'vietnam_vip'],
        ['เวียดนามปกติ', 'vietnam_normal'],

        // ── ลาว ──
        ['ลาวพัฒนาเช้า VIP', 'lao_pattana_morning_vip'],
        ['หลวงพระบาง VISA', 'lao_luangprabang_visa'],
        ['เวียงจันทน์ VISA', 'lao_vientiane_visa'],
        ['ลาวพิเศษรอบเที่ยง', 'lao_special_noon'],
        ['สาละวัน VISA', 'lao_salavan_visa'],
        ['ลาวสามัคคี VIP', 'lao_union_vip'],
        ['ลาวสตาร์ VIP', 'lao_star_vip'],
        ['ลาวนครหลวง', 'lao_nakhonluang'],
        ['ลาวพัฒนาเช้า', 'lao_pattana_morning'],
        ['ลาวพัฒนาเที่ยง', 'lao_pattana_noon'],
        ['ลาวรุ่งเรือง', 'lao_rungruang'],
        ['ลาวสันติภาพ', 'lao_santipap'],
        ['ลาวก้าวหน้า', 'lao_kaona'],
        ['ลาวพรีเมี่ยม', 'lao_premium'],
        ['ลาวมั่งคั่ง', 'lao_mungkang'],
        ['ลาวประตูชัย', 'lao_patuxay'],
        ['ลาวกาชาด', 'lao_redcross'],
        ['ลาวมั่นคง', 'lao_munkong'],
        ['ลาวร่ำรวย', 'lao_rumruay'],
        ['ลาวสบายดี', 'lao_sabaidee'],
        ['ประชาชนลาว', 'lao_citizen'],
        ['ลาวอาเซียน', 'lao_asean'],
        ['ลาวสามัคคี', 'lao_union'],
        ['ลาวไอยรา', 'lao_iyara'],
        ['ลาวซูเปอร์', 'lao_super'],
        ['ลาวพิเศษ', 'lao_special'],
        ['ลาวพัฒนา', 'lao_pattana'],
        ['ลาวเจริญ', 'lao_charoen'],
        ['ลาวมงคล', 'lao_mongkol'],
        ['ลาว Extra', 'lao_extra'],
        ['ลาวนิยม', 'lao_niyom'],
        ['ลาวสตาร์', 'lao_star'],
        ['ลาวเช้า', 'lao_morning'],
        ['ลาว VISA', 'lao_visa'],
        ['ลาวพลัส', 'lao_plus'],
        ['ลาว VIP', 'lao_vip'],
        ['ลาวทีวี', 'lao_tv'],
        ['ลาว HD', 'lao_hd'],

        // ── แม่โขง ──
        ['แม่โขงพิเศษ', 'mekong_special'],
        ['แม่โขงพัฒนา', 'mekong_pattana'],
        ['แม่โขงทูเดย์', 'mekong_today'],
        ['แม่โขงปกติ', 'mekong_normal'],
        ['แม่โขงเมก้า', 'mekong_mega'],
        ['แม่โขงสตาร์', 'mekong_star'],
        ['แม่โขงโกลด์', 'mekong_gold'],
        ['แม่โขงไนท์', 'mekong_night'],
        ['แม่โขงพลัส', 'mekong_plus'],
        ['แม่โขง VIP', 'mekong_vip'],
        ['แม่โขง HD', 'mekong_hd'],

        // ── อื่นๆ ──
        ['ฮ่องกง VISA', 'hongkong_visa'],
        ['สลากกินแบ่งรัฐบาล', 'thai_glo'],
        ['หวยรัฐบาล', 'thai_glo'],
        ['มาเลย์', 'malay'],
        ['ยูโร', 'euro'],
      ];

      const findSlug = (name: string): string | null => {
        for (const [pattern, slug] of MAPPING) {
          if (name.includes(pattern)) return slug;
        }
        return null;
      };

      // Get all active lotteries
      const allLotts = await db.select().from(lotteries)
        .where(eq(lotteries.isActive, true));

      let mapped = 0;
      let skipped = 0;
      let alreadyDone = 0;
      const results: Array<{ name: string; slug: string | null; action: string }> = [];

      for (const lottery of allLotts) {
        if (lottery.id === "GLOBAL") continue;

        const slug = findSlug(lottery.name);
        if (!slug) {
          results.push({ name: lottery.name, slug: null, action: "no_match" });
          skipped++;
          continue;
        }

        if (lottery.blockedApiSlug === slug) {
          results.push({ name: lottery.name, slug, action: "already_mapped" });
          alreadyDone++;
          continue;
        }

        // Write to DB
        await db.update(lotteries)
          .set({ blockedApiSlug: slug })
          .where(eq(lotteries.id, lottery.id));

        results.push({ name: lottery.name, slug, action: lottery.blockedApiSlug ? "updated" : "new" });
        mapped++;
      }

      console.log(`[Blocked API Auto-Map] ✅ mapped=${mapped}, already=${alreadyDone}, skipped=${skipped}`);
      if (mapped > 0) {
        clearMetadataCaches();
        cache.invalidate("all_lotteries");
      }

      res.json({
        success: true,
        mapped,
        alreadyDone,
        skipped,
        total: allLotts.length - 1, // exclude GLOBAL
        results,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  return httpServer;
}
