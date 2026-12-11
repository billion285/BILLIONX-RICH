import 'dotenv/config';
import fs from "fs";
import path from "path";
import { db } from "./db";
import { users, lotteryGroups, lotteries, lotteryRounds, siteSettings } from "@shared/schema";
import { eq } from "drizzle-orm";
import * as crypto from "crypto";

function generateSalt(): string {
  return crypto.randomBytes(16).toString("hex");
}

function hashPassword(password: string): string {
  const salt = generateSalt();
  const hash = crypto.pbkdf2Sync(password, salt, 10000, 64, "sha512").toString("hex");
  return `${hash}:${salt}`;
}

type LotterySnapshot = {
  version: number;
  generatedAt: string;
  includeRounds?: boolean;
  roundsAfter?: string | null;
  groups: { id: string; name: string; description: string | null; isActive: boolean; createdAt?: string | null }[];
  lotteries: {
    id: string;
    groupId: string | null;
    name: string;
    externalSlug: string | null;
    blockedApiSlug?: string | null;
    closeTime: string;
    resultTime: string;
    scheduleType: string;
    openDays: number[];
    openDates: number[];
    advanceDays: number;
    postponedDate: string | null;
    isOpen: boolean;
    isActive: boolean;
    createdAt?: string | null;
  }[];
  rounds?: {
    id: string;
    lotteryId: string;
    roundKey: string;
    roundDate: string | null;
    isOpen: boolean;
    top3Result: string | null;
    top2Result: string | null;
    bottom2Result: string | null;
    resultAnnounced: boolean;
    autoSyncLastAttemptAt: string | null;
    autoSyncLastSuccessAt: string | null;
    autoSyncLastError: string | null;
    createdAt: string | null;
    updatedAt: string | null;
  }[];
};

function readLotterySnapshot(): LotterySnapshot | null {
  const snapshotPath =
    process.env.LOTTERY_SNAPSHOT_PATH ??
    path.join(process.cwd(), "server", "seed", "lotterySnapshot.json");
  if (!fs.existsSync(snapshotPath)) return null;
  try {
    const raw = fs.readFileSync(snapshotPath, "utf8");
    return JSON.parse(raw) as LotterySnapshot;
  } catch (e) {
    console.warn("Failed to read lottery snapshot, falling back to default seed:", e);
    return null;
  }
}

async function upsertLotteriesFromSnapshotIfPresent() {
  const snapshot = readLotterySnapshot();
  if (!snapshot) {
    return;
  }

  console.log(
    `Upserting lotteries from snapshot (groups=${snapshot.groups.length}, lotteries=${snapshot.lotteries.length}${snapshot.rounds ? `, rounds=${snapshot.rounds.length}` : ""
    })...`
  );

  // Groups (by id)
  for (const g of snapshot.groups) {
    await db
      .insert(lotteryGroups)
      .values({
        id: g.id,
        name: g.name,
        description: g.description,
        isActive: g.isActive,
        createdAt: g.createdAt ? new Date(g.createdAt) : undefined,
      })
      .onConflictDoUpdate({
        target: lotteryGroups.id,
        set: {
          name: g.name,
          description: g.description,
          isActive: g.isActive,
        },
      });
  }

  // Lotteries (by id)
  for (const l of snapshot.lotteries) {
    await db
      .insert(lotteries)
      .values({
        id: l.id,
        groupId: l.groupId,
        name: l.name,
        externalSlug: l.externalSlug ?? undefined,
        blockedApiSlug: l.blockedApiSlug ?? undefined,
        closeTime: l.closeTime,
        resultTime: l.resultTime,
        scheduleType: l.scheduleType,
        openDays: l.openDays ?? [],
        openDates: l.openDates ?? [],
        advanceDays: l.advanceDays ?? 0,
        postponedDate: l.postponedDate ? new Date(l.postponedDate) : undefined,
        isOpen: l.isOpen,
        isActive: l.isActive,
        createdAt: l.createdAt ? new Date(l.createdAt) : undefined,
      })
      .onConflictDoUpdate({
        target: lotteries.id,
        set: {
          groupId: l.groupId,
          name: l.name,
          externalSlug: l.externalSlug ?? null,
          blockedApiSlug: l.blockedApiSlug ?? null,
          closeTime: l.closeTime,
          resultTime: l.resultTime,
          scheduleType: l.scheduleType,
          openDays: l.openDays ?? [],
          openDates: l.openDates ?? [],
          advanceDays: l.advanceDays ?? 0,
          postponedDate: l.postponedDate ? new Date(l.postponedDate) : null,
          isOpen: l.isOpen,
          isActive: l.isActive,
        },
      });
  }
}

export async function seed() {
  console.log("Seeding database check...");

  // 1. Ensure Site Settings are up to date (Fix branding)
  const existingSettings = await db.select().from(siteSettings).limit(1);
  if (existingSettings.length === 0) {
    console.log("Initializing site settings...");
    await db.insert(siteSettings).values({
      id: "global",
      siteName: "BILLIONXRICH",
      browserTitle: "BILLIONXRICH",
      ogTitle: "BILLIONXRICH - Premium Lottery System",
      ogDescription: "BILLIONXRICH",
    });
  } else {
    // Force update branding if it's still the old default
    const current = existingSettings[0];
    if (current.siteName === "Quick-168" || current.siteName === "Energy Lottery" || current.siteName === "SP88LOT" || current.siteName === "ZAA LOTTO" || current.siteName === "INFINITY" || current.siteName === "GRAVITY" || current.siteName === "" || current.siteName === "Boss" || current.siteName === "ZAA DEV DEMO" || current.siteName === "RUEYPAINA888" || current.siteName === "ระบบคีย์หวย RUEYPAINA888" || current.siteName === "ระบบคีย์หวย RUAYVER" || current.siteName === "RUEYVER" || current.siteName === "MONEYLOTT") {
      console.log("Updating site branding to BILLIONXRICH...");
      await db.update(siteSettings)
        .set({
          siteName: "BILLIONXRICH",
          browserTitle: "BILLIONXRICH",
          ogTitle: "BILLIONXRICH - Premium Lottery System",
          ogDescription: "BILLIONXRICH",
          // Also reset siteNameHtml so it gets regenerated or cleared from the old layout
          siteNameHtml: null,
        })
        .where(eq(siteSettings.id, "global"));
    }
  }

  // 2. Ensure Admin User
  const existingAdmin = await db.select().from(users).where(eq(users.username, "admin")).limit(1);

  if (existingAdmin.length === 0) {
    console.log("Creating admin user...");
    await db.insert(users).values({
      username: "admin",
      password: hashPassword("admin123"),
      name: "ผู้ดูแลระบบ",
      level: "admin",
      credit: "1000000",
      sharePercent: "100",
      isActive: true,
    });
    console.log("Admin user created: username=admin, password=admin123");
  }

  // 3. Ensure Member User
  const existingMember = await db.select().from(users).where(eq(users.username, "member")).limit(1);

  if (existingMember.length === 0) {
    console.log("Creating member user...");
    await db.insert(users).values({
      username: "member",
      password: hashPassword("member123"),
      name: "สมาชิกทดสอบ",
      level: "member",
      credit: "1000",
      sharePercent: "0",
      isActive: true,
    });
    console.log("Member user created: username=member, password=member123");
  }

  // 3. Ensure lottery groups/types exist (Initial Seed only).
  const existingGroups = await db.select().from(lotteryGroups);
  if (existingGroups.length === 0) {
    console.log("Database empty, seeding from snapshot/defaults...");
    await upsertLotteriesFromSnapshotIfPresent();

    // Check if snapshot seeded anything, if not, use default fallback
    const postSnapshotGroups = await db.select().from(lotteryGroups);
    if (postSnapshotGroups.length === 0) {
      console.log("No snapshot data found, creating default lottery groups...");
      const snapshot = readLotterySnapshot();
      if (snapshot) {
        // ... (snapshot logic remains same, just ensuring it runs)
        // Already handled by upsertLotteriesFromSnapshotIfPresent largely, but let's keep the fallback structure
        // For brevity in this refactor, if upsertLotteriesFromSnapshotIfPresent ran and found data, existingGroups will > 0.
        // So we only reach here if NO groups exist AND NO snapshot was found (or snapshot was empty).
      } else {
        console.log("Creating default lottery groups...");
        // ... (default groups creation)

        const [thaiGroup] = await db.insert(lotteryGroups).values({
          name: "หวยไทย",
          description: "หวยรัฐบาลไทย",
          isActive: true,
        }).returning();

        const [laoGroup] = await db.insert(lotteryGroups).values({
          name: "หวยลาว",
          description: "หวยลาว",
          isActive: true,
        }).returning();

        const [vietGroup] = await db.insert(lotteryGroups).values({
          name: "หวยเวียดนาม",
          description: "หวยเวียดนาม",
          isActive: true,
        }).returning();

        const [stockGroup] = await db.insert(lotteryGroups).values({
          name: "หวยหุ้น",
          description: "หวยหุ้นต่างประเทศ",
          isActive: true,
        }).returning();

        await db.insert(lotteries).values([
          {
            groupId: thaiGroup.id,
            name: "หวยรัฐบาลไทย",
            closeTime: "14:00",
            resultTime: "16:30",
            openDays: [1, 4],
            advanceDays: 7,
            isOpen: true,
            isActive: true,
          },
          {
            groupId: laoGroup.id,
            name: "หวยลาว พิเศษ",
            closeTime: "19:30",
            resultTime: "20:30",
            openDays: [1, 3, 5],
            advanceDays: 0,
            isOpen: true,
            isActive: true,
          },
          {
            groupId: laoGroup.id,
            name: "หวยลาว VIP",
            closeTime: "21:00",
            resultTime: "22:00",
            openDays: [0, 1, 2, 3, 4, 5, 6],
            advanceDays: 0,
            isOpen: true,
            isActive: true,
          },
          {
            groupId: vietGroup.id,
            name: "หวยฮานอย",
            closeTime: "17:30",
            resultTime: "18:30",
            openDays: [0, 1, 2, 3, 4, 5, 6],
            advanceDays: 0,
            isOpen: true,
            isActive: true,
          },
          {
            groupId: stockGroup.id,
            name: "หวยหุ้นไทย เช้า",
            closeTime: "11:00",
            resultTime: "12:00",
            openDays: [1, 2, 3, 4, 5],
            advanceDays: 0,
            isOpen: true,
            isActive: true,
          },
          {
            groupId: stockGroup.id,
            name: "หวยหุ้นไทย เย็น",
            closeTime: "15:30",
            resultTime: "16:30",
            openDays: [1, 2, 3, 4, 5],
            advanceDays: 0,
            isOpen: true,
            isActive: true,
          },
        ]);
        console.log("Default lotteries created");
      }
    }
  }

  // Ensure GLOBAL lottery placeholder exists for risk settings
  const existingGlobalLottery = await db.select().from(lotteries).where(eq(lotteries.id, "GLOBAL")).limit(1);
  if (existingGlobalLottery.length === 0) {
    console.log("Creating GLOBAL lottery placeholder...");
    await db.insert(lotteries).values({
      id: "GLOBAL",
      name: "การตั้งค่ารวม (GLOBAL)",
      closeTime: "23:59",
      resultTime: "23:59",
      scheduleType: "daily",
      openDays: [0, 1, 2, 3, 4, 5, 6],
      advanceDays: 0,
      isOpen: false,
      isActive: false,
    });
  }

  console.log("Database check/seed completed!");
}

// Allow running directly if needed ("tsx server/seed.ts")
if (import.meta.url === `file://${process.argv[1]}`) {
  seed().then(() => process.exit(0)).catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  });
}
