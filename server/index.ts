import 'dotenv/config';
// Trigger restart: 2
import express, { type Request, type Response, type NextFunction } from "express";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import RedisStore from "connect-redis";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { storage } from "./storage";
import { setupWebSocket, closeWebSocket } from "./websocket";
import { formatThailandDate, getThailandNow } from "./time";
import { setupSocketIO, closeSocketIO } from "./socket";
import { setupCronJobs } from "./cron";
import { setupLottoApiSync } from "./lotto-api-sync";
import { setupBlockedApiSync } from "./blocked-api-sync";
import { pool, poolRead, hasReadReplica } from "./db";
import { redis, subscribeToCacheInvalidation, closeRedisConnections } from "./redis";
import {
  clearMetadataCaches,
  invalidateCapacityCache,
  invalidateUplineChainCache,
  initMetadataCacheVersion,
  setMetadataCacheVersion,
} from "./storage";
import { cache } from "./cache";
import { batchBetWriter } from "./batchWriter";
import * as crypto from "crypto";

const app = express();
const httpServer = createServer(app);

// Trust proxy for Cloudflare + Render deployment
// Chain: Client → Cloudflare (proxy #1) → Render LB (proxy #2) → App
// "2" = trust exactly 2 proxies to correctly extract client's real IP
app.set("trust proxy", 2);

// Detect production mode
const isProduction = process.env.NODE_ENV === "production" ||
  process.env.RENDER === "true" ||
  !!(process.env.REPLIT_DOMAINS && !process.env.REPLIT_DEV_DOMAIN?.includes('dev'));

// CORS Setup for separate Frontend deployments
import cors from "cors";
const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(",").map(s => s.trim()).filter(Boolean) || [];
app.use(cors({
  origin: allowedOrigins.length > 0 ? allowedOrigins : true,
  credentials: true
}));


// Block direct access that bypasses Cloudflare (prevent origin IP DDoS)
// Set REQUIRE_CLOUDFLARE=false to allow direct access (e.g. testing on *.onrender.com before Cloudflare is set up)
if (isProduction && process.env.REQUIRE_CLOUDFLARE !== "false") {
  app.use((req, res, next) => {
    // Health check must always be accessible (Render needs it)
    if (req.path === "/api/health") return next();
    // CF-Connecting-IP header is only present when request comes through Cloudflare
    if (!req.headers["cf-connecting-ip"]) {
      return res.status(403).json({ message: "Access denied" });
    }
    next();
  });
}

// Security Headers
import helmet from "helmet";
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));

// Compression
import compression from "compression";
app.use(compression());

// Rate Limiting
import { rateLimit } from "express-rate-limit";

// 1. Strict rate limit for authentication (Login) - Run THIS first
const authLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  limit: 10, // 10 attempts per 5 minutes
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => {
    // Explicitly grab IP from X-Forwarded-For if available (Render standard)
    const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() || req.ip || "unknown";
    return ip;
  },
  message: { message: "คุณพยายามล็อคอินเกินครั้งที่กำหนด กรุณาลองใหม่ในอีก 5 นาที หรือติดต่อ หัวสาย" },
  handler: (req, res, _next, options) => {
    log(`[SECURITY] Brute-force blocked IP: ${req.ip}`, "security");
    res.status(options.statusCode).send(options.message);
  }
});

// Apply strict limit to login route BEFORE global API limiter
app.use("/api/auth/login", authLimiter);

// 2. General API rate limit
const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  limit: 2000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: "Too many requests from this IP, please try again later." },
});
app.use("/api", apiLimiter);

// Session store: Redis (fast, 0.1ms per request) with PG fallback
// Isolate session key prefix by APP_ROLE in production so Frontend and Backend tokens cannot cross portals
const PgStore = connectPgSimple(session);
let sessionStore: any;
const sessionPrefix = process.env.APP_ROLE ? `sess:${process.env.APP_ROLE}:` : "sess:";

if (redis) {
  const RedisStoreConstructor = (RedisStore as any).default || RedisStore;
  sessionStore = new RedisStoreConstructor({
    client: redis,
    prefix: sessionPrefix,
    ttl: 86400, // 24 hours
  });
  console.log(`[session] Using Redis session store (prefix: ${sessionPrefix})`);
} else {
  sessionStore = new PgStore({
    conString: process.env.DATABASE_URL,
    createTableIfMissing: true,
    tableName: "sessions",
  });
  console.log("[session] Using PostgreSQL session store (fallback)");
}

// Session configuration (reused by both Express and Socket.IO handshake auth)
const sessionMiddleware = session({
  store: sessionStore,
  secret: process.env.SESSION_SECRET || "thai-lottery-secret-key-change-in-production",
  resave: false,
  saveUninitialized: false,
  proxy: true, // Required for secure cookies behind a proxy
  cookie: {
    secure: isProduction,
    httpOnly: true,
    sameSite: isProduction ? "none" : "lax",
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
  },
});

app.use(sessionMiddleware);

setupWebSocket(httpServer);
setupSocketIO(httpServer, sessionMiddleware, sessionStore);
if (process.env.DISABLE_CRON !== 'true') {
  setupCronJobs();
  log("Cron jobs enabled for this instance.", "system");
} else {
  log("Cron jobs disabled for this instance (DISABLE_CRON=true).", "system");
}

// Multi-instance Cache Sync: เมื่อเครื่องอื่นล้าง cache → เครื่องนี้ล้าง L1 ตามด้วย
subscribeToCacheInvalidation((type) => {
  if (type.startsWith("metadata:")) {
    const ver = parseInt(type.substring("metadata:".length), 10);
    if (!isNaN(ver) && ver > 0) {
      setMetadataCacheVersion(ver);
    }
    clearMetadataCaches(false);
    return;
  }
  if (type === "metadata" || type === "all") {
    clearMetadataCaches(false); // false = ไม่ broadcast ซ้ำ (ป้องกัน infinite loop)
  }
  if (type === "capacity" || type === "all") {
    invalidateCapacityCache(undefined, undefined, undefined, false);
  }
  if (type === "upline" || type === "all") {
    invalidateUplineChainCache(undefined, false);
  }
  if (type === "summary" || type === "all") {
    storage.clearPendingReportCache(false);
    cache.invalidatePattern("summary", false, false);
    cache.invalidatePattern("member_report", false, false);
    cache.invalidatePattern("bills", false, false);
  }
  if (type === "summary_l1") {
    storage.clearPendingReportCache(false);
    cache.invalidatePattern("summary", false, false);
  }
  if (type.startsWith("cache:key:")) {
    const key = type.substring("cache:key:".length);
    cache.invalidate(key, false); // L1 only
  }
  if (type.startsWith("cache:pattern:")) {
    const pattern = type.substring("cache:pattern:".length);
    cache.invalidatePattern(pattern, false, false); // L1 only
  }
  if (type.startsWith("user:clear:")) {
    const userId = type.substring("user:clear:".length);
    storage.clearUserCache(userId, false);
  }
});

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    limit: "50mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false, limit: "50mb" }));

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      const logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      log(logLine);
    }
  });

  next();
});

// Global error handlers — prevent process crash on unhandled errors
process.on("uncaughtException", (error) => {
  log(`UNCAUGHT EXCEPTION: ${error.message}\n${error.stack}`, "crash-guard");
});

process.on("unhandledRejection", (reason) => {
  log(`UNHANDLED REJECTION: ${reason}`, "crash-guard");
});

import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db } from "./db";

(async () => {
  // Sync shared Redis metadata cache version before serving traffic (prevents version drift after restarts)
  await initMetadataCacheVersion();

  // Only Backend (or single-instance local dev) runs DDL migrations, index verification, and seeding
  // Prevents simultaneous ACCESS EXCLUSIVE lock contention when Frontend & Backend deploy together
  const shouldRunStartupMaintenance = process.env.APP_ROLE !== "frontend" && process.env.DISABLE_CRON !== "true";

  if (shouldRunStartupMaintenance) {
    let lockClient: any = null;
    const STARTUP_ADVISORY_LOCK_ID = 88168001;
    let lockAcquired = false;

    try {
      lockClient = await pool.connect();
      const lockRes = await lockClient.query(`SELECT pg_try_advisory_lock($1) AS locked`, [STARTUP_ADVISORY_LOCK_ID]);
      lockAcquired = Boolean(lockRes.rows?.[0]?.locked);
    } catch (lockErr) {
      log(`Warning: Could not acquire startup advisory lock: ${lockErr}`, "startup");
    }

    if (lockAcquired) {
      try {
        // 0. Perform Database Migration/Sync
        log("Checking database schema...", "startup");
        try {
          await migrate(db, { migrationsFolder: "migrations" });
          log("Database schema is up to date", "startup");
        } catch (err) {
          log(`Migration failed (tables might already exist or migrations folder missing): ${err}`, "startup");
        }

        // [FIX] Ensure unique index exists WITHOUT dropping it on every restart!
        try {
          log("Verifying unique index on user_lottery_settings & risk_settings...", "startup");
          await pool.query(`
            CREATE UNIQUE INDEX IF NOT EXISTS idx_user_lottery_settings_user_lottery ON user_lottery_settings(user_id, lottery_id);
            CREATE UNIQUE INDEX IF NOT EXISTS idx_risk_settings_user_lottery_unique ON risk_settings(user_id, lottery_id);
          `);
          log("Unique index verified", "startup");
        } catch (err) {
          log(`Warning: Failed to ensure unique index: ${err}`, "startup");
        }

        // [PERF] Create performance indexes for summary report queries
        try {
          log("Creating report performance indexes...", "startup");
          await pool.query(`
            CREATE INDEX IF NOT EXISTS idx_allocations_accepted_status_item ON bet_item_allocations(accepted_by_user_id, status, bet_item_id);
            CREATE INDEX IF NOT EXISTS idx_bets_user_status_round ON bets(user_id, status, round_id);
            CREATE INDEX IF NOT EXISTS idx_rounds_date_announced ON lottery_rounds(round_date, result_announced, lottery_id);
            CREATE INDEX IF NOT EXISTS idx_half_payment_full_lookup ON half_payment_numbers(lottery_id, bet_type, number, round_id, added_by);
            CREATE INDEX IF NOT EXISTS idx_bet_items_id_bettype_status ON bet_items(id, bet_type, status);
            CREATE INDEX IF NOT EXISTS idx_users_parent_id ON users(parent_id);
            CREATE INDEX IF NOT EXISTS idx_blocked_numbers_lookup ON blocked_numbers(lottery_id, user_id, number, bet_type);
            CREATE INDEX IF NOT EXISTS idx_user_accessible_templates_active ON user_accessible_templates(user_id, is_active);
            CREATE INDEX IF NOT EXISTS idx_bets_round_id ON bets(round_id);
            CREATE INDEX IF NOT EXISTS idx_bet_items_bet_id ON bet_items(bet_id);
            CREATE INDEX IF NOT EXISTS idx_allocations_bet_item_id ON bet_item_allocations(bet_item_id);
          `);
          log("Report performance indexes created", "startup");
        } catch (err) {
          log(`Warning: Failed to create report indexes: ${err}`, "startup");
        }

        // [ARCHIVAL] Ensure archival tables exist
        try {
          log("Ensuring archival tables exist...", "startup");
          await pool.query(`
            CREATE TABLE IF NOT EXISTS user_round_summaries (
              id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
              user_id varchar NOT NULL REFERENCES users(id),
              round_id varchar NOT NULL REFERENCES lottery_rounds(id),
              total_bet numeric(15, 2) NOT NULL DEFAULT '0',
              held_amount numeric(15, 2) NOT NULL DEFAULT '0',
              commission numeric(15, 2) NOT NULL DEFAULT '0',
              win_amount numeric(15, 2) NOT NULL DEFAULT '0',
              net_profit numeric(15, 2) NOT NULL DEFAULT '0',
              clear_downline numeric(15, 2) NOT NULL DEFAULT '0',
              clear_upline numeric(15, 2) NOT NULL DEFAULT '0',
              upline_passthrough numeric(15, 2) NOT NULL DEFAULT '0',
              upline_commission numeric(15, 2) NOT NULL DEFAULT '0',
              upline_win_amount numeric(15, 2) NOT NULL DEFAULT '0',
              created_at timestamp DEFAULT now()
            );
            ALTER TABLE user_round_summaries ADD COLUMN IF NOT EXISTS upline_passthrough numeric(15, 2) NOT NULL DEFAULT '0';
            ALTER TABLE user_round_summaries ADD COLUMN IF NOT EXISTS upline_commission numeric(15, 2) NOT NULL DEFAULT '0';
            ALTER TABLE user_round_summaries ADD COLUMN IF NOT EXISTS upline_win_amount numeric(15, 2) NOT NULL DEFAULT '0';
            CREATE UNIQUE INDEX IF NOT EXISTS idx_user_round_summary_lookup ON user_round_summaries(user_id, round_id);
            CREATE INDEX IF NOT EXISTS idx_user_round_summary_round ON user_round_summaries(round_id);

            CREATE TABLE IF NOT EXISTS agent_round_reports (
              user_id varchar NOT NULL REFERENCES users(id),
              round_id varchar NOT NULL REFERENCES lottery_rounds(id),
              report_data jsonb NOT NULL,
              created_at timestamp DEFAULT CURRENT_TIMESTAMP,
              PRIMARY KEY (user_id, round_id)
            );

            CREATE TABLE IF NOT EXISTS archival_logs (
              id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
              run_date timestamp DEFAULT now(),
              status varchar(20) NOT NULL DEFAULT 'success',
              rounds_processed integer NOT NULL DEFAULT 0,
              bills_deleted integer NOT NULL DEFAULT 0,
              summaries_created integer NOT NULL DEFAULT 0,
              message text,
              duration_ms integer
            );
          `);
          log("Archival tables verified", "startup");
        } catch (err) {
          log(`Warning: Failed to ensure archival tables: ${err}`, "startup");
        }

        // [BLOCKED API] Ensure blocked API columns exist
        try {
          await pool.query(`
            ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS blocked_api_base_url VARCHAR(300);
            ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS blocked_api_key TEXT;
            ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS blocked_api_enabled BOOLEAN NOT NULL DEFAULT false;
            ALTER TABLE lotteries ADD COLUMN IF NOT EXISTS blocked_api_slug VARCHAR(100);
          `);
        } catch (err) {
          log(`Warning: Failed to ensure blocked API columns: ${err}`, "startup");
        }

        // [BET LIMITS] Ensure bet limit columns exist in site_settings
        try {
          await pool.query(`
            ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS min_top2 NUMERIC(15, 2) NOT NULL DEFAULT '1';
            ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS max_top2 NUMERIC(15, 2) NOT NULL DEFAULT '10000';
            ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS min_bottom2 NUMERIC(15, 2) NOT NULL DEFAULT '1';
            ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS max_bottom2 NUMERIC(15, 2) NOT NULL DEFAULT '10000';
            ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS min_top3 NUMERIC(15, 2) NOT NULL DEFAULT '1';
            ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS max_top3 NUMERIC(15, 2) NOT NULL DEFAULT '10000';
            ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS min_toad3 NUMERIC(15, 2) NOT NULL DEFAULT '1';
            ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS max_toad3 NUMERIC(15, 2) NOT NULL DEFAULT '10000';
            ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS min_run_top NUMERIC(15, 2) NOT NULL DEFAULT '1';
            ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS max_run_top NUMERIC(15, 2) NOT NULL DEFAULT '10000';
            ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS min_run_bottom NUMERIC(15, 2) NOT NULL DEFAULT '1';
            ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS max_run_bottom NUMERIC(15, 2) NOT NULL DEFAULT '10000';
          `);
        } catch (err) {
          log(`Warning: Failed to ensure bet limit columns: ${err}`, "startup");
        }

        // Ensure cancelled_by column exists
        try {
          await pool.query(`
            ALTER TABLE bets ADD COLUMN IF NOT EXISTS cancelled_by VARCHAR(255) REFERENCES users(id);
          `);
        } catch (err) {
          log(`Warning: Failed to ensure cancelled_by column: ${err}`, "startup");
        }

        // Ensure lottery_accumulated_usage table and indexes exist, and auto-migrate active rounds
        try {
          await pool.query(`
            CREATE TABLE IF NOT EXISTS lottery_accumulated_usage (
              id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
              user_id varchar NOT NULL REFERENCES users(id),
              round_id varchar NOT NULL REFERENCES lottery_rounds(id),
              bet_type varchar(20) NOT NULL,
              number varchar(6) NOT NULL,
              accumulated_amount numeric(15, 2) NOT NULL DEFAULT '0',
              updated_at timestamp DEFAULT now()
            );
            CREATE UNIQUE INDEX IF NOT EXISTS idx_lottery_accumulated_usage_lookup ON lottery_accumulated_usage(user_id, round_id, bet_type, number);
            CREATE INDEX IF NOT EXISTS idx_lottery_accumulated_usage_round ON lottery_accumulated_usage(round_id);
          `);

          try {
            const rounds = await pool.query(`SELECT id, round_key FROM lottery_rounds WHERE is_open = true`);
            for (const round of rounds.rows) {
              const usageCheck = await pool.query(`SELECT 1 FROM lottery_accumulated_usage WHERE round_id = $1 LIMIT 1`, [round.id]);
              if (usageCheck.rows.length === 0) {
                log(`Pre-populating accumulated usage for round: ${round.round_key}...`, "startup");
                await storage.rebuildAccumulatedUsage(round.id);
              }
            }
          } catch (e) {
            log(`Warning: Failed to auto-migrate active rounds: ${e}`, "startup");
          }
        } catch (err) {
          log(`Warning: Failed to ensure lottery_accumulated_usage table: ${err}`, "startup");
        }

        // Auto-seed database on startup (only from Backend maintenance instance)
        try {
          const { seed } = await import("./seed");
          await seed();
        } catch (err) {
          log(`Auto-seed failed: ${err}`, "startup");
        }
      } finally {
        if (lockClient) {
          await lockClient.query(`SELECT pg_advisory_unlock($1)`, [STARTUP_ADVISORY_LOCK_ID]).catch(() => {});
          lockClient.release();
        }
      }
    } else {
      if (lockClient) lockClient.release();
      log("Startup maintenance skipped (already running on another instance).", "startup");
    }
  } else {
    log("Startup DDL/seed skipped for Frontend role (handled by Backend instance).", "startup");
  }

  await registerRoutes(httpServer, app);

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";
    
    // Mask sensitive database errors
    let safeMessage = message;
    if (status === 500 && (message.includes('syntax') || message.includes('database') || message.includes('relation') || message.includes('column'))) {
      safeMessage = "เกิดข้อผิดพลาดที่ระบบส่วนกลาง กรุณาลองใหม่อีกครั้ง หรือติดต่อผู้ดูแลระบบ";
    }

    if (status >= 500) {
      console.error(`[FATAL ERROR] ${message}\nStack: ${err.stack}`);
    } else {
      log(`Error: ${message}`, "error");
    }
    res.status(status).json({ message: safeMessage });
  });


  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Default to 5000 if not specified.
  // this serves both the API and the client.
  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0", // Must be 0.0.0.0 for Railway/cloud deployment
    },
    () => {
      log(`serving on port ${port}`);

      if (process.env.DISABLE_CRON !== 'true') {
        // Start the lottery round scheduler
        startLotteryRoundScheduler();

        // Start Smart Lottery API Auto Sync
        setupLottoApiSync();

        // Start Blocked Numbers API Auto Sync
        setupBlockedApiSync();
        
        log("Background schedulers and API sync enabled.", "system");
      } else {
        log("Background schedulers and API sync disabled (DISABLE_CRON=true).", "system");
      }
    },
  );

  // Graceful Shutdown: stop accepting new connections, flush BatchBetWriter to DB, close pools/Redis cleanly
  let isShuttingDown = false;
  const gracefulShutdown = async (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    log(`Received ${signal} — initiating graceful shutdown...`, "shutdown");

    const forceTimer = setTimeout(() => {
      log("Graceful shutdown timed out after 20s, forcing exit.", "shutdown");
      process.exit(1);
    }, 20000);
    forceTimer.unref();

    const withTimeout = (p: Promise<unknown>, ms: number) =>
      Promise.race([p, new Promise((resolve) => setTimeout(resolve, ms))]);

    try {
      // 1. Stop accepting new connections. Open WebSockets keep httpServer.close() pending,
      //    so we never block on it before draining the bet queue.
      const httpClosed = new Promise<void>((resolve) => {
        httpServer.close(() => resolve());
      });
      httpServer.closeIdleConnections?.();
      log("HTTP server stopped accepting new connections.", "shutdown");

      // 2. Disconnect realtime clients (bounded) so in-flight HTTP requests can finish
      await withTimeout(Promise.allSettled([closeSocketIO(), closeWebSocket()]), 3000);

      // 3. Give in-flight HTTP requests (e.g. POST /api/bets awaiting group commit) time to finish
      await withTimeout(httpClosed, 6000);

      // 4. Flush any remaining queued bets to PostgreSQL BEFORE closing Redis/DB
      await batchBetWriter.drain(8000);
      log("BatchBetWriter drained cleanly.", "shutdown");

      await Promise.allSettled([
        closeRedisConnections(),
        pool.end(),
        hasReadReplica && poolRead !== pool ? poolRead.end() : Promise.resolve(),
      ]);
      log("All connections closed cleanly. Exiting.", "shutdown");
      process.exit(0);
    } catch (err: any) {
      log(`Error during shutdown: ${err?.message || err}`, "shutdown");
      process.exit(1);
    }
  };

  process.on("SIGTERM", () => void gracefulShutdown("SIGTERM"));
  process.on("SIGINT", () => void gracefulShutdown("SIGINT"));
})();

// Scheduler to auto-create lottery rounds at 04:00 Thailand time every day
function startLotteryRoundScheduler() {
  let lastCreatedDate: string | null = null;

  const checkAndCreateRounds = async () => {
    const thailandNow = getThailandNow();
    const currentHour = thailandNow.getHours();
    const todayStr = formatThailandDate(thailandNow);

    // Only create rounds after 04:00 Thailand time and only once per day
    if (currentHour >= 4 && lastCreatedDate !== todayStr) {
      try {
        log(`Auto-creating lottery rounds for today (Thailand time: ${thailandNow.toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' })})...`, "scheduler");
        const lotteries = await storage.getTodayLotteries();
        log(`Created/verified ${lotteries.length} lottery rounds for ${todayStr}`, "scheduler");
        lastCreatedDate = todayStr;
      } catch (error) {
        log(`Error creating lottery rounds: ${error}`, "scheduler");
      }
    }
  };

  // Check immediately on startup
  checkAndCreateRounds();

  // Check every minute
  setInterval(checkAndCreateRounds, 60 * 1000);

  log("Lottery round scheduler started (creates rounds at 04:00 Thailand time daily)", "scheduler");
}
