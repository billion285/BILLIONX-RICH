import { sql, relations } from "drizzle-orm";
import {
  pgTable,
  text,
  varchar,
  integer,
  decimal,
  boolean,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
  pgEnum,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Enums
// New 4-level hierarchy: admin > superagent > agent > member
// New 7-level hierarchy: admin > partner > super > senior > master > agent > member
export const userLevelEnum = pgEnum("user_level", [
  "admin",
  "partner",    // Was superagent
  "super",      // New (Level 3)
  "senior",     // New (Level 4)
  "master",     // New (Level 5)
  "superagent", // DEPRECATED: Kept for migration, will become partner
  "agent",
  "member",
]);

export const betTypeEnum = pgEnum("bet_type", [
  "top2",      // 2ตัวบน
  "bottom2",   // 2ตัวล่าง
  "top3",      // 3ตัวตรง
  "toad3",     // 3ตัวโต๊ด
  "runTop",    // วิ่งบน
  "runBottom", // วิ่งล่าง
]);

export const betStatusEnum = pgEnum("bet_status", [
  "pending",   // รอผล
  "won",       // ถูกรางวัล
  "lost",      // ไม่ถูก
  "cancelled", // ยกเลิก
]);

// Sessions table for Replit Auth
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)]
);

// Users table with hierarchy
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: varchar("username", { length: 50 }).notNull().unique(),
  password: varchar("password", { length: 255 }).notNull(),
  name: varchar("name", { length: 100 }),
  level: userLevelEnum("level").notNull().default("member"),
  parentId: varchar("parent_id").references((): any => users.id),
  credit: decimal("credit", { precision: 15, scale: 2 }).notNull().default("0"),
  sharePercent: decimal("share_percent", { precision: 5, scale: 2 }).notNull().default("0"),
  email: varchar("email", { length: 255 }),
  firstName: varchar("first_name", { length: 100 }),
  lastName: varchar("last_name", { length: 100 }),
  tel: varchar("tel", { length: 20 }), // เบอร์โทรศัพท์
  lineId: varchar("line_id", { length: 50 }), // Line ID
  profileImageUrl: varchar("profile_image_url", { length: 500 }),
  isActive: boolean("is_active").notNull().default(true),
  isIndependent: boolean("is_independent").notNull().default(false),
  collectOverflow: boolean("collect_overflow").notNull().default(true), // true = หัวสาย (parent) รับหุ้นเกินจากคนนี้, false = หัวสายไม่รับ ส่งต่อขึ้นไป
  allowedTemplateIds: jsonb("allowed_template_ids").$type<string[]>(), // รายการ ID ของ Template ที่อนุญาตให้ใช้
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_users_parent_id").on(table.parentId),
  index("idx_users_level").on(table.level),
]);

export const usersRelations = relations(users, ({ one, many }) => ({
  parent: one(users, {
    fields: [users.parentId],
    references: [users.id],
    relationName: "parentChild",
  }),
  children: many(users, { relationName: "parentChild" }),
  userLotterySettings: many(userLotterySettings),
  bets: many(bets),
  riskSettings: many(riskSettings),
  blockedNumbers: many(blockedNumbers),
  creditTransactions: many(creditTransactions),
}));

// Lottery Groups
export const lotteryGroups = pgTable("lottery_groups", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 100 }).notNull(),
  description: text("description"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow(),
});

export const lotteryGroupsRelations = relations(lotteryGroups, ({ many }) => ({
  lotteries: many(lotteries),
}));

// Schedule type enum
export const scheduleTypeEnum = pgEnum("schedule_type", [
  "weekly",  // เปิดตามวันในสัปดาห์ (อา-ส)
  "monthly", // เปิดตามวันที่ของเดือน (1-31)
]);

// Lotteries
export const lotteries = pgTable("lotteries", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  groupId: varchar("group_id").references(() => lotteryGroups.id, { onDelete: "set null" }),
  name: varchar("name", { length: 100 }).notNull(),
  externalSlug: varchar("external_slug", { length: 100 }),
  blockedApiSlug: varchar("blocked_api_slug", { length: 100 }), // Slug สำหรับ API เลขปิดรับต้นทาง (แยกจาก externalSlug ของ API ผลหวย)
  closeTime: varchar("close_time", { length: 5 }).notNull(), // HH:MM format
  resultTime: varchar("result_time", { length: 5 }).notNull(), // HH:MM format
  scheduleType: varchar("schedule_type", { length: 10 }).notNull().default("weekly"), // weekly or monthly
  openDays: jsonb("open_days").$type<number[]>().default([]), // 0-6 (Sun-Sat) for weekly
  openDates: jsonb("open_dates").$type<number[]>().default([]), // 1-31 for monthly (เช่น [1, 16] สำหรับหวยรัฐบาล)
  advanceDays: integer("advance_days").notNull().default(0), // เปิดรับล่วงหน้ากี่วัน (นับย้อนหลังจากวันออกผล)
  postponedDate: timestamp("postponed_date"), // วันที่เลื่อนออกผล (ถ้ามี)
  isOpen: boolean("is_open").notNull().default(true),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow(),
});

export const lotteriesRelations = relations(lotteries, ({ one, many }) => ({
  group: one(lotteryGroups, {
    fields: [lotteries.groupId],
    references: [lotteryGroups.id],
  }),
  rounds: many(lotteryRounds),
  userLotterySettings: many(userLotterySettings),
  riskSettings: many(riskSettings),
  blockedNumbers: many(blockedNumbers),
}));

// Lottery Rounds (งวดหวย)
export const lotteryRounds = pgTable("lottery_rounds", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  lotteryId: varchar("lottery_id").notNull().references(() => lotteries.id),
  roundKey: varchar("round_key", { length: 20 }).notNull(), // คีย์งวดหวย เช่น TH-241204-001
  roundDate: timestamp("round_date").notNull(), // วันที่งวด
  isOpen: boolean("is_open").notNull().default(true), // เปิดรับแทง
  top3Result: varchar("top3_result", { length: 3 }), // ผล3ตัวบน
  top2Result: varchar("top2_result", { length: 2 }), // ผล2ตัวบน
  bottom2Result: varchar("bottom2_result", { length: 2 }), // ผล2ตัวล่าง
  resultAnnounced: boolean("result_announced").notNull().default(false),
  isRefunded: boolean("is_refunded").notNull().default(false), // งดผลรางวัล - คืนโพยทั้งหมด
  autoSyncLastAttemptAt: timestamp("auto_sync_last_attempt_at"),
  autoSyncLastSuccessAt: timestamp("auto_sync_last_success_at"),
  autoSyncLastError: text("auto_sync_last_error"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_rounds_lottery_id").on(table.lotteryId),
  index("idx_rounds_round_date").on(table.roundDate),
  index("idx_rounds_lottery_date").on(table.lotteryId, table.roundDate),
  index("idx_rounds_is_open").on(table.isOpen),
  index("idx_rounds_result_announced").on(table.resultAnnounced),
]);

export const lotteryRoundsRelations = relations(lotteryRounds, ({ one, many }) => ({
  lottery: one(lotteries, {
    fields: [lotteryRounds.lotteryId],
    references: [lotteries.id],
  }),
  bets: many(bets),
}));

// User Lottery Settings (ตั้งค่าเรทจ่าย/ค่าคอมของแต่ละหวยต่อผู้ใช้)
export const userLotterySettings = pgTable("user_lottery_settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  lotteryId: varchar("lottery_id").notNull().references(() => lotteries.id),
  // Payout rates per bet type
  payTop2: decimal("pay_top2", { precision: 10, scale: 2 }).notNull().default("90"),
  payBottom2: decimal("pay_bottom2", { precision: 10, scale: 2 }).notNull().default("90"),
  payTop3: decimal("pay_top3", { precision: 10, scale: 2 }).notNull().default("800"),
  payToad3: decimal("pay_toad3", { precision: 10, scale: 2 }).notNull().default("120"),
  payRunTop: decimal("pay_run_top", { precision: 10, scale: 2 }).notNull().default("3.2"),
  payRunBottom: decimal("pay_run_bottom", { precision: 10, scale: 2 }).notNull().default("4.2"),
  // Commission rates per bet type
  commTop2: decimal("comm_top2", { precision: 5, scale: 2 }).notNull().default("0"),
  commBottom2: decimal("comm_bottom2", { precision: 5, scale: 2 }).notNull().default("0"),
  commTop3: decimal("comm_top3", { precision: 5, scale: 2 }).notNull().default("0"),
  commToad3: decimal("comm_toad3", { precision: 5, scale: 2 }).notNull().default("0"),
  commRunTop: decimal("comm_run_top", { precision: 5, scale: 2 }).notNull().default("0"),
  commRunBottom: decimal("comm_run_bottom", { precision: 5, scale: 2 }).notNull().default("0"),
  isEnabled: boolean("is_enabled").notNull().default(true), // เปิด/ปิดหวยสำหรับ User นี้
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  index("idx_user_lottery_settings_user").on(table.userId),
  index("idx_user_lottery_settings_lottery").on(table.lotteryId),
  uniqueIndex("idx_user_lottery_settings_user_lottery").on(table.userId, table.lotteryId),
]);

export const userLotterySettingsRelations = relations(userLotterySettings, ({ one }) => ({
  user: one(users, {
    fields: [userLotterySettings.userId],
    references: [users.id],
  }),
  lottery: one(lotteries, {
    fields: [userLotterySettings.lotteryId],
    references: [lotteries.id],
  }),
}));

// Bets (บิลแทงหวย)
export const bets = pgTable("bets", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  roundId: varchar("round_id").notNull().references(() => lotteryRounds.id),
  note: text("note"), // หมายเหตุ
  totalAmount: decimal("total_amount", { precision: 15, scale: 2 }).notNull().default("0"),
  totalWin: decimal("total_win", { precision: 15, scale: 2 }).notNull().default("0"),
  totalCommission: decimal("total_commission", { precision: 15, scale: 2 }).notNull().default("0"),
  status: betStatusEnum("status").notNull().default("pending"),
  // For overflow bets sent to upline
  isOverflow: boolean("is_overflow").notNull().default(false),
  originalBetId: varchar("original_bet_id"), // Links to the original bet that created this overflow
  receivedFromUserId: varchar("received_from_user_id").references(() => users.id), // Who sent this overflow
  // [NEW] Template ID used for this bet (Multi-Rate System)
  templateId: varchar("template_id").references(() => rateTemplates.id),
  cancelledBy: varchar("cancelled_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  index("idx_bets_user_id").on(table.userId),
  index("idx_bets_round_id").on(table.roundId),
  index("idx_bets_user_round").on(table.userId, table.roundId),
  index("idx_bets_status").on(table.status),
  index("idx_bets_created_at").on(table.createdAt),
  index("idx_bets_user_created").on(table.userId, table.createdAt),
  index("idx_bets_template_id").on(table.templateId),
  index("idx_bets_round_status_user").on(table.roundId, table.status, table.userId),
]);

export const betsRelations = relations(bets, ({ one, many }) => ({
  user: one(users, {
    fields: [bets.userId],
    references: [users.id],
  }),
  canceller: one(users, {
    fields: [bets.cancelledBy],
    references: [users.id],
  }),
  round: one(lotteryRounds, {
    fields: [bets.roundId],
    references: [lotteryRounds.id],
  }),
  template: one(rateTemplates, {
    fields: [bets.templateId],
    references: [rateTemplates.id],
  }),
  items: many(betItems),
}));

// Bet Items (รายการแทงในบิล)
export const betItems = pgTable("bet_items", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  betId: varchar("bet_id").notNull().references(() => bets.id, { onDelete: "cascade" }),
  betType: betTypeEnum("bet_type").notNull(),
  number: varchar("number", { length: 6 }).notNull(),
  amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
  payRate: decimal("pay_rate", { precision: 10, scale: 2 }).notNull(),
  commissionRate: decimal("commission_rate", { precision: 5, scale: 2 }).notNull().default("0"),
  commission: decimal("commission", { precision: 15, scale: 2 }).notNull().default("0"),
  winAmount: decimal("win_amount", { precision: 15, scale: 2 }).notNull().default("0"),
  status: betStatusEnum("status").notNull().default("pending"),
  // For overflow tracking
  originalAmount: decimal("original_amount", { precision: 15, scale: 2 }), // Original amount before limit applied
  overflowAmount: decimal("overflow_amount", { precision: 15, scale: 2 }), // Amount sent to upline
  acceptedByUserId: varchar("accepted_by_user_id").references(() => users.id), // Which agent accepted this bet
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  index("idx_bet_items_bet_id").on(table.betId),
  index("idx_bet_items_number_type").on(table.number, table.betType),
  index("idx_bet_items_bet_id_status").on(table.betId, table.status),
]);

export const betItemsRelations = relations(betItems, ({ one, many }) => ({
  bet: one(bets, {
    fields: [betItems.betId],
    references: [bets.id],
  }),
  allocations: many(betItemAllocations),
}));

// Bet Item Allocations (การจัดสรรยอดแทงให้แต่ละระดับ)
// เก็บว่าแต่ละระดับ (Agent, Master, Senior, Super) รับยอดเท่าไหร่ต่อเลข
// passthroughAmount = ยอดที่ผ่านมือ (สำหรับคำนวณค่าคอมของ 0% share users)
export const betItemAllocations = pgTable("bet_item_allocations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  betItemId: varchar("bet_item_id").notNull().references(() => betItems.id, { onDelete: "cascade" }),
  acceptedByUserId: varchar("accepted_by_user_id").notNull().references(() => users.id),
  acceptedByLevel: userLevelEnum("accepted_by_level").notNull(),
  amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
  passthroughAmount: decimal("passthrough_amount", { precision: 15, scale: 2 }).notNull().default("0"),
  payRate: decimal("pay_rate", { precision: 10, scale: 2 }).notNull(),
  commissionRate: decimal("commission_rate", { precision: 5, scale: 2 }).notNull().default("0"),
  commission: decimal("commission", { precision: 15, scale: 2 }).notNull().default("0"),
  winAmount: decimal("win_amount", { precision: 15, scale: 2 }).notNull().default("0"),
  status: betStatusEnum("status").notNull().default("pending"),
  forwardedFromUserId: varchar("forwarded_from_user_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  index("idx_allocations_bet_item_id").on(table.betItemId),
  index("idx_allocations_accepted_by").on(table.acceptedByUserId),
  index("idx_bia_item_status_accepted").on(table.betItemId, table.status, table.acceptedByUserId),
]);

export const betItemAllocationsRelations = relations(betItemAllocations, ({ one }) => ({
  betItem: one(betItems, {
    fields: [betItemAllocations.betItemId],
    references: [betItems.id],
  }),
  acceptedBy: one(users, {
    fields: [betItemAllocations.acceptedByUserId],
    references: [users.id],
  }),
  forwardedFrom: one(users, {
    fields: [betItemAllocations.forwardedFromUserId],
    references: [users.id],
  }),
}));

// Risk Settings (ตั้งค่าการรับสู้)
// null = ไม่จำกัด (unlimited), 0 = ไม่รับเลย (reject all)
export const riskSettings = pgTable("risk_settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  lotteryId: varchar("lottery_id").notNull().references(() => lotteries.id),
  maxTop2: decimal("max_top2", { precision: 15, scale: 2 }), // null = unlimited
  maxBottom2: decimal("max_bottom2", { precision: 15, scale: 2 }), // null = unlimited
  maxTop3: decimal("max_top3", { precision: 15, scale: 2 }), // null = unlimited
  maxToad3: decimal("max_toad3", { precision: 15, scale: 2 }), // null = unlimited
  maxRunTop: decimal("max_run_top", { precision: 15, scale: 2 }), // null = unlimited
  maxRunBottom: decimal("max_run_bottom", { precision: 15, scale: 2 }), // null = unlimited
  sharePercent: decimal("share_percent", { precision: 5, scale: 2 }), // null = use global
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  uniqueIndex("idx_risk_settings_user_lottery_unique").on(table.userId, table.lotteryId),
]);

export const riskSettingsRelations = relations(riskSettings, ({ one }) => ({
  user: one(users, {
    fields: [riskSettings.userId],
    references: [users.id],
  }),
  lottery: one(lotteries, {
    fields: [riskSettings.lotteryId],
    references: [lotteries.id],
  }),
}));

// Risk Settings Overrides (Share per downline)
// Allows a User to set a specific "effective share" for a specific Downline path
// This overrides the User's global/lottery-specific share *just for that downline*
export const riskSettingsOverrides = pgTable("risk_settings_overrides", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id), // The adjuster (upline)
  targetUserId: varchar("target_user_id").notNull().references(() => users.id), // The downline
  lotteryId: varchar("lottery_id").notNull().references(() => lotteries.id),
  sharePercent: decimal("share_percent", { precision: 5, scale: 2 }).notNull(), // หุ้นที่ให้ลูกสาย (Member) รับ
  pushToUplinePercent: decimal("push_to_upline_percent", { precision: 5, scale: 2 }), // % ที่ผลักขึ้นให้หัวสาย (ไม่ถือเอง)
  receiveOverflow: boolean("receive_overflow").notNull().default(true), // รับของเกินจากลูกทีมคนนี้หรือไม่ (true=รับ, false=ไม่รับ)
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  uniqueIndex("idx_risk_settings_overrides_lookup").on(table.userId, table.targetUserId, table.lotteryId),
]);

export const riskSettingsOverridesRelations = relations(riskSettingsOverrides, ({ one }) => ({
  user: one(users, {
    fields: [riskSettingsOverrides.userId],
    references: [users.id],
  }),
  targetUser: one(users, {
    fields: [riskSettingsOverrides.targetUserId],
    references: [users.id],
  }),
  lottery: one(lotteries, {
    fields: [riskSettingsOverrides.lotteryId],
    references: [lotteries.id],
  }),
}));

// Blocked Numbers (เลขปิดรับ)
export const blockedNumbers = pgTable("blocked_numbers", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  lotteryId: varchar("lottery_id").notNull().references(() => lotteries.id),
  roundId: varchar("round_id").references(() => lotteryRounds.id),
  betType: betTypeEnum("bet_type").notNull(),
  number: varchar("number", { length: 6 }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  index("idx_blocked_numbers_user_lottery").on(table.userId, table.lotteryId),
  index("idx_blocked_numbers_lottery_round").on(table.lotteryId, table.roundId),
]);

// Number Limits (เพดานความเสี่ยงตามตัวเลข - per round)
export const numberLimits = pgTable("number_limits", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  lotteryId: varchar("lottery_id").notNull().references(() => lotteries.id),
  roundId: varchar("round_id").notNull().references(() => lotteryRounds.id),
  betType: betTypeEnum("bet_type").notNull(),
  number: varchar("number", { length: 6 }).notNull(),
  maxAmount: decimal("max_amount", { precision: 15, scale: 2 }).notNull().default("0"),
  usedAmount: decimal("used_amount", { precision: 15, scale: 2 }).notNull().default("0"),
  isClosed: boolean("is_closed").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_number_limits_user_round").on(table.userId, table.roundId),
  index("idx_number_limits_round_bettype_number").on(table.roundId, table.betType, table.number),
]);

export const blockedNumbersRelations = relations(blockedNumbers, ({ one }) => ({
  user: one(users, {
    fields: [blockedNumbers.userId],
    references: [users.id],
  }),
  lottery: one(lotteries, {
    fields: [blockedNumbers.lotteryId],
    references: [lotteries.id],
  }),
  round: one(lotteryRounds, {
    fields: [blockedNumbers.roundId],
    references: [lotteryRounds.id],
  }),
}));

export const numberLimitsRelations = relations(numberLimits, ({ one }) => ({
  user: one(users, {
    fields: [numberLimits.userId],
    references: [users.id],
  }),
  lottery: one(lotteries, {
    fields: [numberLimits.lotteryId],
    references: [lotteries.id],
  }),
  round: one(lotteryRounds, {
    fields: [numberLimits.roundId],
    references: [lotteryRounds.id],
  }),
}));

export const halfPaymentNumbers = pgTable("half_payment_numbers", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  lotteryId: varchar("lottery_id").notNull().references(() => lotteries.id),
  roundId: varchar("round_id").references(() => lotteryRounds.id), // Added: links to specific round
  betType: betTypeEnum("bet_type").notNull(),
  number: varchar("number", { length: 6 }).notNull(),
  addedBy: varchar("added_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  index("idx_half_payment_lottery_round").on(table.lotteryId, table.roundId),
]);

export const halfPaymentNumbersRelations = relations(halfPaymentNumbers, ({ one }) => ({
  lottery: one(lotteries, {
    fields: [halfPaymentNumbers.lotteryId],
    references: [lotteries.id],
  }),
  round: one(lotteryRounds, {
    fields: [halfPaymentNumbers.roundId],
    references: [lotteryRounds.id],
  }),
  addedByUser: one(users, {
    fields: [halfPaymentNumbers.addedBy],
    references: [users.id],
  }),
}));

// Announcements (ประกาศ)
export const announcements = pgTable("announcements", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: varchar("title", { length: 200 }).notNull(),
  content: text("content").notNull(),
  imageUrl: text("image_url"),
  titleSize: varchar("title_size", { length: 20 }).default("lg"), // sm, md, lg, xl, 2xl
  titleColor: varchar("title_color", { length: 20 }).default("default"), // default, primary, red, blue, green, yellow, purple
  titleWeight: varchar("title_weight", { length: 20 }).default("bold"), // normal, medium, semibold, bold
  contentSize: varchar("content_size", { length: 20 }).default("md"), // sm, md, lg, xl
  contentColor: varchar("content_color", { length: 20 }).default("default"), // default, muted, primary, red, blue, green, yellow, purple
  contentWeight: varchar("content_weight", { length: 20 }).default("normal"), // normal, medium, semibold, bold
  showOnLogin: boolean("show_on_login").notNull().default(false),
  showOnTop: boolean("show_on_top").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
  targetUserId: varchar("target_user_id").references(() => users.id), // ถ้าเลือก = แสดงเฉพาะสายงานนั้น, ถ้า null = แสดงทุกคน
  createdBy: varchar("created_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const announcementsRelations = relations(announcements, ({ one }) => ({
  creator: one(users, {
    fields: [announcements.createdBy],
    references: [users.id],
  }),
  targetUser: one(users, {
    fields: [announcements.targetUserId],
    references: [users.id],
  }),
}));

// Credit Transactions (ประวัติเครดิต)
export const creditTransactions = pgTable("credit_transactions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  type: varchar("type", { length: 20 }).notNull(), // add, subtract
  amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
  balanceBefore: decimal("balance_before", { precision: 15, scale: 2 }).notNull(),
  balanceAfter: decimal("balance_after", { precision: 15, scale: 2 }).notNull(),
  note: text("note"),
  createdBy: varchar("created_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
});

export const creditTransactionsRelations = relations(creditTransactions, ({ one }) => ({
  user: one(users, {
    fields: [creditTransactions.userId],
    references: [users.id],
  }),
  creator: one(users, {
    fields: [creditTransactions.createdBy],
    references: [users.id],
  }),
}));

// Notifications (การแจ้งเตือน - สำหรับการเปลี่ยนเรทจ่าย/ค่าคอม)
export const notifications = pgTable("notifications", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  type: varchar("type", { length: 50 }).notNull(), // rate_change, commission_change, etc.
  title: varchar("title", { length: 200 }).notNull(),
  message: text("message").notNull(),
  fullMessage: text("full_message"), // Full message for "view all details" dialog
  relatedUserId: varchar("related_user_id").references(() => users.id), // ผู้กระทำ/ผู้ถูกกระทำ
  relatedLotteryId: varchar("related_lottery_id").references(() => lotteries.id),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  index("idx_notifications_user_id").on(table.userId),
  index("idx_notifications_created_at").on(table.createdAt),
]);

export const userAccessibleTemplates = pgTable("user_accessible_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  templateId: varchar("template_id").notNull().references(() => rateTemplates.id),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  // Overrides (Optional - if null, use template default)
  payTop3: decimal("pay_top3", { precision: 10, scale: 2 }),
  payToad3: decimal("pay_toad3", { precision: 10, scale: 2 }),
  payTop2: decimal("pay_top2", { precision: 10, scale: 2 }),
  payBottom2: decimal("pay_bottom2", { precision: 10, scale: 2 }),
  payRunTop: decimal("pay_run_top", { precision: 10, scale: 2 }),
  payRunBottom: decimal("pay_run_bottom", { precision: 10, scale: 2 }),
  commTop3: decimal("comm_top3", { precision: 5, scale: 2 }),
  commToad3: decimal("comm_toad3", { precision: 5, scale: 2 }),
  commTop2: decimal("comm_top2", { precision: 5, scale: 2 }),
  commBottom2: decimal("comm_bottom2", { precision: 5, scale: 2 }),
  commRunTop: decimal("comm_run_top", { precision: 5, scale: 2 }),
  commRunBottom: decimal("comm_run_bottom", { precision: 5, scale: 2 }),
}, (table) => [
  index("idx_user_accessible_templates_user_id").on(table.userId),
  index("idx_user_accessible_templates_template_id").on(table.templateId),
]);

export const userAccessibleTemplatesRelations = relations(userAccessibleTemplates, ({ one }) => ({
  user: one(users, {
    fields: [userAccessibleTemplates.userId],
    references: [users.id],
  }),
  template: one(rateTemplates, {
    fields: [userAccessibleTemplates.templateId],
    references: [rateTemplates.id],
  }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userId],
    references: [users.id],
  }),
  relatedUser: one(users, {
    fields: [notifications.relatedUserId],
    references: [users.id],
  }),
  relatedLottery: one(lotteries, {
    fields: [notifications.relatedLotteryId],
    references: [lotteries.id],
  }),
}));

// Insert Schemas
export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertUserAccessibleTemplateSchema = createInsertSchema(userAccessibleTemplates).omit({
  id: true,
  createdAt: true,
});

export const insertLotteryGroupSchema = createInsertSchema(lotteryGroups).omit({
  id: true,
  createdAt: true,
});

export const insertLotterySchema = createInsertSchema(lotteries, {
  postponedDate: z.coerce.date().optional().nullable(),
}).omit({
  id: true,
  createdAt: true,
});

export const insertLotteryRoundSchema = createInsertSchema(lotteryRounds).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertUserLotterySettingsSchema = createInsertSchema(userLotterySettings).omit({
  id: true,
  createdAt: true,
});

export const insertBetSchema = createInsertSchema(bets).omit({
  id: true,
  createdAt: true,
}).extend({
  templateId: z.string().optional(),
});

export const insertBetItemSchema = createInsertSchema(betItems).omit({
  id: true,
  createdAt: true,
  betId: true,
});

export const insertBetItemAllocationSchema = createInsertSchema(betItemAllocations).omit({
  id: true,
  createdAt: true,
});

export const insertRiskSettingsSchema = createInsertSchema(riskSettings).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertRiskSettingsOverridesSchema = createInsertSchema(riskSettingsOverrides).omit({
  id: true,
  updatedAt: true,
});

export const insertBlockedNumberSchema = createInsertSchema(blockedNumbers).omit({
  id: true,
  createdAt: true,
});

export const insertNumberLimitSchema = createInsertSchema(numberLimits).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertAnnouncementSchema = createInsertSchema(announcements).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertCreditTransactionSchema = createInsertSchema(creditTransactions).omit({
  id: true,
  createdAt: true,
});

export const insertNotificationSchema = createInsertSchema(notifications).omit({
  id: true,
  createdAt: true,
});

export const insertHalfPaymentNumberSchema = createInsertSchema(halfPaymentNumbers).omit({
  id: true,
  createdAt: true,
});

// Types
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type UpsertUser = typeof users.$inferInsert;

export type LotteryGroup = typeof lotteryGroups.$inferSelect;
export type InsertLotteryGroup = z.infer<typeof insertLotteryGroupSchema>;

export type Lottery = typeof lotteries.$inferSelect;
export type InsertLottery = z.infer<typeof insertLotterySchema>;

export type LotteryRound = typeof lotteryRounds.$inferSelect;
export type InsertLotteryRound = z.infer<typeof insertLotteryRoundSchema>;

export type UserLotterySettings = typeof userLotterySettings.$inferSelect;
export type InsertUserLotterySettings = z.infer<typeof insertUserLotterySettingsSchema>;

export type Bet = typeof bets.$inferSelect;
export type InsertBet = z.infer<typeof insertBetSchema>;

export type BetItem = typeof betItems.$inferSelect;
export type InsertBetItem = z.infer<typeof insertBetItemSchema>;

export type BetItemAllocation = typeof betItemAllocations.$inferSelect;
export type InsertBetItemAllocation = z.infer<typeof insertBetItemAllocationSchema>;

export type RiskSettings = typeof riskSettings.$inferSelect;
export type InsertRiskSettings = z.infer<typeof insertRiskSettingsSchema>;

export type RiskSettingsOverride = typeof riskSettingsOverrides.$inferSelect;
export type InsertRiskSettingsOverride = z.infer<typeof insertRiskSettingsOverridesSchema>;

export type BlockedNumber = typeof blockedNumbers.$inferSelect;
export type InsertBlockedNumber = z.infer<typeof insertBlockedNumberSchema>;

export type NumberLimit = typeof numberLimits.$inferSelect;
export type InsertNumberLimit = z.infer<typeof insertNumberLimitSchema>;

export type Announcement = typeof announcements.$inferSelect;
export type InsertAnnouncement = z.infer<typeof insertAnnouncementSchema>;

export type CreditTransaction = typeof creditTransactions.$inferSelect;
export type InsertCreditTransaction = z.infer<typeof insertCreditTransactionSchema>;

export type Notification = typeof notifications.$inferSelect;
export type InsertNotification = z.infer<typeof insertNotificationSchema>;

export type HalfPaymentNumber = typeof halfPaymentNumbers.$inferSelect;
export type InsertHalfPaymentNumber = z.infer<typeof insertHalfPaymentNumberSchema>;

// Site Settings (single row for global settings)
export const siteSettings = pgTable("site_settings", {
  id: varchar("id").primaryKey().default("global"),
  siteName: varchar("site_name", { length: 100 }).default("BILLIONXRICH"),
  browserTitle: varchar("browser_title", { length: 100 }).default("BILLIONXRICH"),
  faviconUrl: text("favicon_url"),
  logoUrl: text("logo_url"),
  logoType: varchar("logo_type", { length: 20 }).default("text"), // 'text' or 'image'
  siteNameHtml: text("site_name_html"), // Rich text HTML for formatted site name
  fontFamily: varchar("font_family", { length: 50 }).default("Noto Sans Thai"),
  primaryColor: varchar("primary_color", { length: 7 }).default("#dc2626"),
  bgColor: varchar("bg_color", { length: 7 }).default("#0f1219"),
  lottoApiKey: text("lotto_api_key"),
  lottoApiBaseUrl: varchar("lotto_api_base_url", { length: 300 }),
  lottoSyncEnabled: boolean("lotto_sync_enabled").notNull().default(true),
  // Open Graph / SEO Settings
  ogTitle: varchar("og_title", { length: 200 }).default("BILLIONXRICH - Premium Lottery System"),
  ogDescription: text("og_description").default("BILLIONXRICH"),
  ogImageUrl: text("og_image_url"),
  // Blocked Numbers API Settings (API เลขปิดรับ)
  blockedApiBaseUrl: varchar("blocked_api_base_url", { length: 300 }),
  blockedApiKey: text("blocked_api_key"),
  blockedApiEnabled: boolean("blocked_api_enabled").notNull().default(false),
  // Global Bet Limits per Bet Type (ขั้นต่ำ - สูงสุด)
  minTop2: decimal("min_top2", { precision: 15, scale: 2 }).notNull().default("1"),
  maxTop2: decimal("max_top2", { precision: 15, scale: 2 }).notNull().default("10000"),
  minBottom2: decimal("min_bottom2", { precision: 15, scale: 2 }).notNull().default("1"),
  maxBottom2: decimal("max_bottom2", { precision: 15, scale: 2 }).notNull().default("10000"),
  minTop3: decimal("min_top3", { precision: 15, scale: 2 }).notNull().default("1"),
  maxTop3: decimal("max_top3", { precision: 15, scale: 2 }).notNull().default("10000"),
  minToad3: decimal("min_toad3", { precision: 15, scale: 2 }).notNull().default("1"),
  maxToad3: decimal("max_toad3", { precision: 15, scale: 2 }).notNull().default("10000"),
  minRunTop: decimal("min_run_top", { precision: 15, scale: 2 }).notNull().default("1"),
  maxRunTop: decimal("max_run_top", { precision: 15, scale: 2 }).notNull().default("10000"),
  minRunBottom: decimal("min_run_bottom", { precision: 15, scale: 2 }).notNull().default("1"),
  maxRunBottom: decimal("max_run_bottom", { precision: 15, scale: 2 }).notNull().default("10000"),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertSiteSettingsSchema = createInsertSchema(siteSettings).omit({
  updatedAt: true,
});

export type SiteSettings = typeof siteSettings.$inferSelect;
export type InsertSiteSettings = z.infer<typeof insertSiteSettingsSchema>;

// Rate Templates (จดจำเรทจ่าย/ค่าคอม)
export const rateTemplates = pgTable("rate_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 100 }).notNull(),
  userId: varchar("user_id").notNull().references(() => users.id),

  // Payout rates
  payTop2: decimal("pay_top2", { precision: 10, scale: 2 }).notNull().default("90"),
  payBottom2: decimal("pay_bottom2", { precision: 10, scale: 2 }).notNull().default("90"),
  payTop3: decimal("pay_top3", { precision: 10, scale: 2 }).notNull().default("800"),
  payToad3: decimal("pay_toad3", { precision: 10, scale: 2 }).notNull().default("120"),
  payRunTop: decimal("pay_run_top", { precision: 10, scale: 2 }).notNull().default("3.2"),
  payRunBottom: decimal("pay_run_bottom", { precision: 10, scale: 2 }).notNull().default("4.2"),

  // Commission rates
  commTop2: decimal("comm_top2", { precision: 5, scale: 2 }).notNull().default("0"),
  commBottom2: decimal("comm_bottom2", { precision: 5, scale: 2 }).notNull().default("0"),
  commTop3: decimal("comm_top3", { precision: 5, scale: 2 }).notNull().default("0"),
  commToad3: decimal("comm_toad3", { precision: 5, scale: 2 }).notNull().default("0"),
  commRunTop: decimal("comm_run_top", { precision: 5, scale: 2 }).notNull().default("0"),
  commRunBottom: decimal("comm_run_bottom", { precision: 5, scale: 2 }).notNull().default("0"),

  createdAt: timestamp("created_at").defaultNow(),
});

export const rateTemplatesRelations = relations(rateTemplates, ({ one, many }) => ({
  user: one(users, {
    fields: [rateTemplates.userId],
    references: [users.id],
  }),
  allowedGroups: many(rateTemplateLotteryGroups),
}));

// Rate Template ↔ Lottery Group (Many-to-Many)
// ถ้า template ไม่มี row ในตารางนี้เลย = ใช้ได้ทุกกลุ่มหวย (backward compatible)
// ถ้ามี row = ใช้ได้เฉพาะกลุ่มที่ระบุ
export const rateTemplateLotteryGroups = pgTable("rate_template_lottery_groups", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  templateId: varchar("template_id").notNull().references(() => rateTemplates.id, { onDelete: "cascade" }),
  groupId: varchar("group_id").notNull().references(() => lotteryGroups.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  index("idx_rt_lg_template_id").on(table.templateId),
  index("idx_rt_lg_group_id").on(table.groupId),
]);

export const rateTemplateLotteryGroupsRelations = relations(rateTemplateLotteryGroups, ({ one }) => ({
  template: one(rateTemplates, {
    fields: [rateTemplateLotteryGroups.templateId],
    references: [rateTemplates.id],
  }),
  group: one(lotteryGroups, {
    fields: [rateTemplateLotteryGroups.groupId],
    references: [lotteryGroups.id],
  }),
}));

export const insertRateTemplateSchema = createInsertSchema(rateTemplates).omit({
  id: true,
  createdAt: true,
});

export type RateTemplate = typeof rateTemplates.$inferSelect;
export type InsertRateTemplate = z.infer<typeof insertRateTemplateSchema>;

// User levels hierarchy (7 levels: admin > partner > super > senior > master > agent > member)
// Note: superagent is deprecated but kept for type compatibility
export const USER_LEVELS = ["admin", "partner", "super", "senior", "master", "superagent", "agent", "member"] as const;
export type UserLevel = (typeof USER_LEVELS)[number];

export const USER_LEVEL_NAMES: Record<UserLevel, string> = {
  admin: "ผู้ดูแลระบบ (Admin)",
  partner: "Partner",
  super: "Super",
  senior: "Senior",
  master: "Master",
  superagent: "Superagent (Legacy)",
  agent: "Agent",
  member: "Member",
};

export const BET_TYPE_NAMES: Record<string, string> = {
  top2: "2ตัวบน",
  bottom2: "2ตัวล่าง",
  top3: "3ตัวตรง",
  toad3: "3ตัวโต๊ด",
  runTop: "วิ่งบน",
  runBottom: "วิ่งล่าง",
};

// Helper to check if a user level can create another level
export function canCreateLevel(creatorLevel: UserLevel, targetLevel: UserLevel): boolean {
  const creatorIndex = USER_LEVELS.indexOf(creatorLevel);
  const targetIndex = USER_LEVELS.indexOf(targetLevel);

  // Members cannot create anyone - they are the lowest level
  if (creatorLevel === "member") {
    return false;
  }

  // Admin can create any level except admin
  if (creatorLevel === "admin") {
    return targetLevel !== "admin";
  }

  // Other levels can only create levels lower than themselves (higher index)
  return targetIndex > creatorIndex;
}

// ============================================
// Settlement Calculation Types (7-Column Report)
// ============================================

// Configuration for ceiling calculation
export interface CeilingConfig {
  ceilingByType: Record<string, number>;  // betType -> ceiling amount
  ceilingByNumber: Record<string, number>; // number -> ceiling amount (for specific numbers)
}

// Rate configuration per level
export interface RateConfig {
  payRate: Record<string, number>;   // betType -> pay rate
  commRate: Record<string, number>;  // betType -> commission rate (%)
}

// Flow node for a single bet item through the hierarchy
export interface BetItemFlowNode {
  betItemId: string;
  betId: string;
  betType: string;
  number: string;
  originalAmount: number;
  status: string;
  winAmount: number;
  // Flow through each level
  levels: {
    userId: string;
    level: UserLevel;
    sharePercent: number;
    incomingAmount: number;     // Amount received from downline
    holdAmount: number;         // Amount kept (after ceiling calculation)
    sendUpAmount: number;       // Amount sent to upline (overflow)
    commissionReceived: number; // Commission from upline on sendUp
    commissionPaid: number;     // Commission paid to downline
    payRateReceived: number;    // Pay rate from upline
    payRatePaid: number;        // Pay rate given to downline
    winPaid: number;            // Win amount paid to downline
    winReceived: number;        // Win amount claimed from upline
  }[];
}

// 7-Column result for each user
export interface SettlementColumns {
  incomingBet: number;      // 1. ยอดแทงรวม - Amount received from downline
  holdAmount: number;       // 2. ถือสู้ - Amount held (MIN of share%, ceilings)
  netCommission: number;    // 3. ค่าคอม - (CommReceived*SendUp) - (CommPaid*Incoming)
  winLoss: number;          // 4. ยอดถูกรางวัล - (ClaimFromUpline) - (PayToDownline) + HoldImpact
  netProfit: number;        // 5. ยอดสุทธิ์ตนเอง - netCommission + winLoss
  clearDownline: number;    // 6. เคลียร์ลูกสาย - Cash settlement with level below
  clearUpline: number;      // 7. เคลียร์หัวสาย - Cash settlement with level above
}

// Per-child settlement result (for report display)
export interface ChildSettlementResult {
  userId: string;
  username: string;
  name: string | null;
  level: UserLevel;
  sharePercent: number;
  isIndependent: boolean;
  columns: SettlementColumns;
  // Flattened properties for frontend convenience
  totalBet: number;
  heldAmount: number;
  mySharePercent: number;
  myHeldAmount: number;
  commission: number;
  winAmount: number;
  netTotal: number;
  clearDownline: number;
  clearUpline: number;
}

// Full settlement report result
export interface SettlementReportResult {
  children: ChildSettlementResult[];
  totals: SettlementColumns;
  viewerSharePercent: number;
  viewerLevel: UserLevel;
}

// Input for calculating flow
export interface CalculateFlowInput {
  viewerUserId: string;
  childUserId: string;
  betItems: {
    id: string;
    betId: string;
    betType: string;
    number: string;
    amount: number;
    status: string;
    winAmount: number;
  }[];
  dateRange: { start: Date; end: Date };
}

// Half Payment Numbers table

// ============================================
// Database Archival (Summary Tracking)
// ============================================

export const userRoundSummaries = pgTable("user_round_summaries", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  roundId: varchar("round_id").notNull().references(() => lotteryRounds.id),
  totalBet: decimal("total_bet", { precision: 15, scale: 2 }).notNull().default("0"),
  heldAmount: decimal("held_amount", { precision: 15, scale: 2 }).notNull().default("0"),
  commission: decimal("commission", { precision: 15, scale: 2 }).notNull().default("0"),
  winAmount: decimal("win_amount", { precision: 15, scale: 2 }).notNull().default("0"),
  netProfit: decimal("net_profit", { precision: 15, scale: 2 }).notNull().default("0"),
  clearDownline: decimal("clear_downline", { precision: 15, scale: 2 }).notNull().default("0"),
  clearUpline: decimal("clear_upline", { precision: 15, scale: 2 }).notNull().default("0"),
  uplinePassthrough: decimal("upline_passthrough", { precision: 15, scale: 2 }).notNull().default("0"),
  uplineCommission: decimal("upline_commission", { precision: 15, scale: 2 }).notNull().default("0"),
  uplineWinAmount: decimal("upline_win_amount", { precision: 15, scale: 2 }).notNull().default("0"),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  uniqueIndex("idx_user_round_summary_lookup").on(table.userId, table.roundId),
  index("idx_user_round_summary_round").on(table.roundId),
]);

export const userRoundSummariesRelations = relations(userRoundSummaries, ({ one }) => ({
  user: one(users, {
    fields: [userRoundSummaries.userId],
    references: [users.id],
  }),
  round: one(lotteryRounds, {
    fields: [userRoundSummaries.roundId],
    references: [lotteryRounds.id],
  }),
}));

export const insertUserRoundSummarySchema = createInsertSchema(userRoundSummaries).omit({
  id: true,
  createdAt: true,
});

export type UserRoundSummary = typeof userRoundSummaries.$inferSelect;
export type InsertUserRoundSummary = z.infer<typeof insertUserRoundSummarySchema>;

// Archival Logs — Tracks cron job activity for admin dashboard
export const archivalLogs = pgTable("archival_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  runDate: timestamp("run_date").defaultNow(),
  status: varchar("status", { length: 20 }).notNull().default("success"), // success, error, partial
  roundsProcessed: integer("rounds_processed").notNull().default(0),
  billsDeleted: integer("bills_deleted").notNull().default(0),
  summariesCreated: integer("summaries_created").notNull().default(0),
  message: text("message"),
  durationMs: integer("duration_ms"),
});

export type ArchivalLog = typeof archivalLogs.$inferSelect;

// Lottery Accumulated Usage (สะสมยอดเดิมพันรายตัวเลขล่วงหน้าเรียลไทม์)
export const lotteryAccumulatedUsage = pgTable("lottery_accumulated_usage", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  roundId: varchar("round_id").notNull().references(() => lotteryRounds.id),
  betType: betTypeEnum("bet_type").notNull(),
  number: varchar("number", { length: 6 }).notNull(),
  accumulatedAmount: decimal("accumulated_amount", { precision: 15, scale: 2 }).notNull().default("0"),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  uniqueIndex("idx_lottery_accumulated_usage_lookup").on(table.userId, table.roundId, table.betType, table.number),
  index("idx_lottery_accumulated_usage_round").on(table.roundId),
]);

export const lotteryAccumulatedUsageRelations = relations(lotteryAccumulatedUsage, ({ one }) => ({
  user: one(users, {
    fields: [lotteryAccumulatedUsage.userId],
    references: [users.id],
  }),
  round: one(lotteryRounds, {
    fields: [lotteryAccumulatedUsage.roundId],
    references: [lotteryRounds.id],
  }),
}));

export const insertLotteryAccumulatedUsageSchema = createInsertSchema(lotteryAccumulatedUsage).omit({
  id: true,
  updatedAt: true,
});

export type LotteryAccumulatedUsage = typeof lotteryAccumulatedUsage.$inferSelect;
export type InsertLotteryAccumulatedUsage = z.infer<typeof insertLotteryAccumulatedUsageSchema>;

