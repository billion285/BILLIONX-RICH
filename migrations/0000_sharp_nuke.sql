CREATE TYPE "public"."bet_status" AS ENUM('pending', 'won', 'lost', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."bet_type" AS ENUM('top2', 'bottom2', 'top3', 'toad3', 'runTop', 'runBottom');--> statement-breakpoint
CREATE TYPE "public"."schedule_type" AS ENUM('weekly', 'monthly');--> statement-breakpoint
CREATE TYPE "public"."user_level" AS ENUM('admin', 'partner', 'super', 'senior', 'master', 'superagent', 'agent', 'member');--> statement-breakpoint
CREATE TABLE "announcements" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(200) NOT NULL,
	"content" text NOT NULL,
	"image_url" text,
	"title_size" varchar(20) DEFAULT 'lg',
	"title_color" varchar(20) DEFAULT 'default',
	"title_weight" varchar(20) DEFAULT 'bold',
	"content_size" varchar(20) DEFAULT 'md',
	"content_color" varchar(20) DEFAULT 'default',
	"content_weight" varchar(20) DEFAULT 'normal',
	"show_on_login" boolean DEFAULT false NOT NULL,
	"show_on_top" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"target_user_id" varchar,
	"created_by" varchar,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "bet_item_allocations" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bet_item_id" varchar NOT NULL,
	"accepted_by_user_id" varchar NOT NULL,
	"accepted_by_level" "user_level" NOT NULL,
	"amount" numeric(15, 2) NOT NULL,
	"passthrough_amount" numeric(15, 2) DEFAULT '0' NOT NULL,
	"pay_rate" numeric(10, 2) NOT NULL,
	"commission_rate" numeric(5, 2) DEFAULT '0' NOT NULL,
	"commission" numeric(15, 2) DEFAULT '0' NOT NULL,
	"win_amount" numeric(15, 2) DEFAULT '0' NOT NULL,
	"status" "bet_status" DEFAULT 'pending' NOT NULL,
	"forwarded_from_user_id" varchar,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "bet_items" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bet_id" varchar NOT NULL,
	"bet_type" "bet_type" NOT NULL,
	"number" varchar(6) NOT NULL,
	"amount" numeric(15, 2) NOT NULL,
	"pay_rate" numeric(10, 2) NOT NULL,
	"commission_rate" numeric(5, 2) DEFAULT '0' NOT NULL,
	"commission" numeric(15, 2) DEFAULT '0' NOT NULL,
	"win_amount" numeric(15, 2) DEFAULT '0' NOT NULL,
	"status" "bet_status" DEFAULT 'pending' NOT NULL,
	"original_amount" numeric(15, 2),
	"overflow_amount" numeric(15, 2),
	"accepted_by_user_id" varchar,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "bets" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar NOT NULL,
	"round_id" varchar NOT NULL,
	"note" text,
	"total_amount" numeric(15, 2) DEFAULT '0' NOT NULL,
	"total_win" numeric(15, 2) DEFAULT '0' NOT NULL,
	"total_commission" numeric(15, 2) DEFAULT '0' NOT NULL,
	"status" "bet_status" DEFAULT 'pending' NOT NULL,
	"is_overflow" boolean DEFAULT false NOT NULL,
	"original_bet_id" varchar,
	"received_from_user_id" varchar,
	"template_id" varchar,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "blocked_numbers" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar NOT NULL,
	"lottery_id" varchar NOT NULL,
	"round_id" varchar,
	"bet_type" "bet_type" NOT NULL,
	"number" varchar(6) NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "credit_transactions" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar NOT NULL,
	"type" varchar(20) NOT NULL,
	"amount" numeric(15, 2) NOT NULL,
	"balance_before" numeric(15, 2) NOT NULL,
	"balance_after" numeric(15, 2) NOT NULL,
	"note" text,
	"created_by" varchar,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "half_payment_numbers" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lottery_id" varchar NOT NULL,
	"round_id" varchar,
	"bet_type" "bet_type" NOT NULL,
	"number" varchar(6) NOT NULL,
	"added_by" varchar NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "lotteries" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" varchar,
	"name" varchar(100) NOT NULL,
	"external_slug" varchar(100),
	"close_time" varchar(5) NOT NULL,
	"result_time" varchar(5) NOT NULL,
	"schedule_type" varchar(10) DEFAULT 'weekly' NOT NULL,
	"open_days" jsonb DEFAULT '[]'::jsonb,
	"open_dates" jsonb DEFAULT '[]'::jsonb,
	"advance_days" integer DEFAULT 0 NOT NULL,
	"postponed_date" timestamp,
	"is_open" boolean DEFAULT true NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "lottery_groups" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "lottery_rounds" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lottery_id" varchar NOT NULL,
	"round_key" varchar(20) NOT NULL,
	"round_date" timestamp NOT NULL,
	"is_open" boolean DEFAULT true NOT NULL,
	"top3_result" varchar(3),
	"top2_result" varchar(2),
	"bottom2_result" varchar(2),
	"result_announced" boolean DEFAULT false NOT NULL,
	"is_refunded" boolean DEFAULT false NOT NULL,
	"auto_sync_last_attempt_at" timestamp,
	"auto_sync_last_success_at" timestamp,
	"auto_sync_last_error" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar NOT NULL,
	"type" varchar(50) NOT NULL,
	"title" varchar(200) NOT NULL,
	"message" text NOT NULL,
	"full_message" text,
	"related_user_id" varchar,
	"related_lottery_id" varchar,
	"is_read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "number_limits" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar NOT NULL,
	"lottery_id" varchar NOT NULL,
	"round_id" varchar NOT NULL,
	"bet_type" "bet_type" NOT NULL,
	"number" varchar(6) NOT NULL,
	"max_amount" numeric(15, 2) DEFAULT '0' NOT NULL,
	"used_amount" numeric(15, 2) DEFAULT '0' NOT NULL,
	"is_closed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "rate_template_lottery_groups" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"template_id" varchar NOT NULL,
	"group_id" varchar NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "rate_templates" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"user_id" varchar NOT NULL,
	"pay_top2" numeric(10, 2) DEFAULT '90' NOT NULL,
	"pay_bottom2" numeric(10, 2) DEFAULT '90' NOT NULL,
	"pay_top3" numeric(10, 2) DEFAULT '800' NOT NULL,
	"pay_toad3" numeric(10, 2) DEFAULT '120' NOT NULL,
	"pay_run_top" numeric(10, 2) DEFAULT '3.2' NOT NULL,
	"pay_run_bottom" numeric(10, 2) DEFAULT '4.2' NOT NULL,
	"comm_top2" numeric(5, 2) DEFAULT '0' NOT NULL,
	"comm_bottom2" numeric(5, 2) DEFAULT '0' NOT NULL,
	"comm_top3" numeric(5, 2) DEFAULT '0' NOT NULL,
	"comm_toad3" numeric(5, 2) DEFAULT '0' NOT NULL,
	"comm_run_top" numeric(5, 2) DEFAULT '0' NOT NULL,
	"comm_run_bottom" numeric(5, 2) DEFAULT '0' NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "risk_settings" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar NOT NULL,
	"lottery_id" varchar NOT NULL,
	"max_top2" numeric(15, 2),
	"max_bottom2" numeric(15, 2),
	"max_top3" numeric(15, 2),
	"max_toad3" numeric(15, 2),
	"max_run_top" numeric(15, 2),
	"max_run_bottom" numeric(15, 2),
	"share_percent" numeric(5, 2),
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "risk_settings_overrides" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar NOT NULL,
	"target_user_id" varchar NOT NULL,
	"lottery_id" varchar NOT NULL,
	"share_percent" numeric(5, 2) NOT NULL,
	"push_to_upline_percent" numeric(5, 2),
	"receive_overflow" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"sid" varchar PRIMARY KEY NOT NULL,
	"sess" jsonb NOT NULL,
	"expire" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_settings" (
	"id" varchar PRIMARY KEY DEFAULT 'global' NOT NULL,
	"site_name" varchar(100) DEFAULT 'ZAA LOTTO',
	"browser_title" varchar(100) DEFAULT 'ZAA LOTTO',
	"favicon_url" text,
	"logo_url" text,
	"logo_type" varchar(20) DEFAULT 'text',
	"site_name_html" text,
	"font_family" varchar(50) DEFAULT 'Noto Sans Thai',
	"primary_color" varchar(7) DEFAULT '#dc2626',
	"lotto_api_key" text,
	"lotto_api_base_url" varchar(300),
	"lotto_sync_enabled" boolean DEFAULT true NOT NULL,
	"line_channel_secret" text,
	"line_channel_access_token" text,
	"telegram_bot_token" text,
	"telegram_bot_username" text,
	"og_title" varchar(200) DEFAULT 'ZAA LOTTO - Premium Lottery System',
	"og_description" text DEFAULT 'ระบบคีย์หวยออนไลน์ ZAA LOTTO จัดการสายงาน แบ่งหุ้น เช็คยอด รายงานสรุป',
	"og_image_url" text,
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "user_accessible_templates" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar NOT NULL,
	"template_id" varchar NOT NULL,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now(),
	"pay_top3" numeric(10, 2),
	"pay_toad3" numeric(10, 2),
	"pay_top2" numeric(10, 2),
	"pay_bottom2" numeric(10, 2),
	"pay_run_top" numeric(10, 2),
	"pay_run_bottom" numeric(10, 2),
	"comm_top3" numeric(5, 2),
	"comm_toad3" numeric(5, 2),
	"comm_top2" numeric(5, 2),
	"comm_bottom2" numeric(5, 2),
	"comm_run_top" numeric(5, 2),
	"comm_run_bottom" numeric(5, 2)
);
--> statement-breakpoint
CREATE TABLE "user_lottery_settings" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar NOT NULL,
	"lottery_id" varchar NOT NULL,
	"pay_top2" numeric(10, 2) DEFAULT '90' NOT NULL,
	"pay_bottom2" numeric(10, 2) DEFAULT '90' NOT NULL,
	"pay_top3" numeric(10, 2) DEFAULT '800' NOT NULL,
	"pay_toad3" numeric(10, 2) DEFAULT '120' NOT NULL,
	"pay_run_top" numeric(10, 2) DEFAULT '3.2' NOT NULL,
	"pay_run_bottom" numeric(10, 2) DEFAULT '4.2' NOT NULL,
	"comm_top2" numeric(5, 2) DEFAULT '0' NOT NULL,
	"comm_bottom2" numeric(5, 2) DEFAULT '0' NOT NULL,
	"comm_top3" numeric(5, 2) DEFAULT '0' NOT NULL,
	"comm_toad3" numeric(5, 2) DEFAULT '0' NOT NULL,
	"comm_run_top" numeric(5, 2) DEFAULT '0' NOT NULL,
	"comm_run_bottom" numeric(5, 2) DEFAULT '0' NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"username" varchar(50) NOT NULL,
	"password" varchar(255) NOT NULL,
	"name" varchar(100),
	"level" "user_level" DEFAULT 'member' NOT NULL,
	"parent_id" varchar,
	"credit" numeric(15, 2) DEFAULT '0' NOT NULL,
	"share_percent" numeric(5, 2) DEFAULT '0' NOT NULL,
	"email" varchar(255),
	"first_name" varchar(100),
	"last_name" varchar(100),
	"tel" varchar(20),
	"line_id" varchar(50),
	"profile_image_url" varchar(500),
	"is_active" boolean DEFAULT true NOT NULL,
	"is_independent" boolean DEFAULT false NOT NULL,
	"collect_overflow" boolean DEFAULT true NOT NULL,
	"allowed_template_ids" jsonb,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "users_username_unique" UNIQUE("username")
);
--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_target_user_id_users_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bet_item_allocations" ADD CONSTRAINT "bet_item_allocations_bet_item_id_bet_items_id_fk" FOREIGN KEY ("bet_item_id") REFERENCES "public"."bet_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bet_item_allocations" ADD CONSTRAINT "bet_item_allocations_accepted_by_user_id_users_id_fk" FOREIGN KEY ("accepted_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bet_item_allocations" ADD CONSTRAINT "bet_item_allocations_forwarded_from_user_id_users_id_fk" FOREIGN KEY ("forwarded_from_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bet_items" ADD CONSTRAINT "bet_items_bet_id_bets_id_fk" FOREIGN KEY ("bet_id") REFERENCES "public"."bets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bet_items" ADD CONSTRAINT "bet_items_accepted_by_user_id_users_id_fk" FOREIGN KEY ("accepted_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bets" ADD CONSTRAINT "bets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bets" ADD CONSTRAINT "bets_round_id_lottery_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."lottery_rounds"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bets" ADD CONSTRAINT "bets_received_from_user_id_users_id_fk" FOREIGN KEY ("received_from_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bets" ADD CONSTRAINT "bets_template_id_rate_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."rate_templates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blocked_numbers" ADD CONSTRAINT "blocked_numbers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blocked_numbers" ADD CONSTRAINT "blocked_numbers_lottery_id_lotteries_id_fk" FOREIGN KEY ("lottery_id") REFERENCES "public"."lotteries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blocked_numbers" ADD CONSTRAINT "blocked_numbers_round_id_lottery_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."lottery_rounds"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_transactions" ADD CONSTRAINT "credit_transactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_transactions" ADD CONSTRAINT "credit_transactions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "half_payment_numbers" ADD CONSTRAINT "half_payment_numbers_lottery_id_lotteries_id_fk" FOREIGN KEY ("lottery_id") REFERENCES "public"."lotteries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "half_payment_numbers" ADD CONSTRAINT "half_payment_numbers_round_id_lottery_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."lottery_rounds"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "half_payment_numbers" ADD CONSTRAINT "half_payment_numbers_added_by_users_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotteries" ADD CONSTRAINT "lotteries_group_id_lottery_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."lottery_groups"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lottery_rounds" ADD CONSTRAINT "lottery_rounds_lottery_id_lotteries_id_fk" FOREIGN KEY ("lottery_id") REFERENCES "public"."lotteries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_related_user_id_users_id_fk" FOREIGN KEY ("related_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_related_lottery_id_lotteries_id_fk" FOREIGN KEY ("related_lottery_id") REFERENCES "public"."lotteries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "number_limits" ADD CONSTRAINT "number_limits_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "number_limits" ADD CONSTRAINT "number_limits_lottery_id_lotteries_id_fk" FOREIGN KEY ("lottery_id") REFERENCES "public"."lotteries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "number_limits" ADD CONSTRAINT "number_limits_round_id_lottery_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."lottery_rounds"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rate_template_lottery_groups" ADD CONSTRAINT "rate_template_lottery_groups_template_id_rate_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."rate_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rate_template_lottery_groups" ADD CONSTRAINT "rate_template_lottery_groups_group_id_lottery_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."lottery_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rate_templates" ADD CONSTRAINT "rate_templates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_settings" ADD CONSTRAINT "risk_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_settings" ADD CONSTRAINT "risk_settings_lottery_id_lotteries_id_fk" FOREIGN KEY ("lottery_id") REFERENCES "public"."lotteries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_settings_overrides" ADD CONSTRAINT "risk_settings_overrides_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_settings_overrides" ADD CONSTRAINT "risk_settings_overrides_target_user_id_users_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_settings_overrides" ADD CONSTRAINT "risk_settings_overrides_lottery_id_lotteries_id_fk" FOREIGN KEY ("lottery_id") REFERENCES "public"."lotteries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_accessible_templates" ADD CONSTRAINT "user_accessible_templates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_accessible_templates" ADD CONSTRAINT "user_accessible_templates_template_id_rate_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."rate_templates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_lottery_settings" ADD CONSTRAINT "user_lottery_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_lottery_settings" ADD CONSTRAINT "user_lottery_settings_lottery_id_lotteries_id_fk" FOREIGN KEY ("lottery_id") REFERENCES "public"."lotteries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_parent_id_users_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_allocations_bet_item_id" ON "bet_item_allocations" USING btree ("bet_item_id");--> statement-breakpoint
CREATE INDEX "idx_allocations_accepted_by" ON "bet_item_allocations" USING btree ("accepted_by_user_id");--> statement-breakpoint
CREATE INDEX "idx_bet_items_bet_id" ON "bet_items" USING btree ("bet_id");--> statement-breakpoint
CREATE INDEX "idx_bet_items_number_type" ON "bet_items" USING btree ("number","bet_type");--> statement-breakpoint
CREATE INDEX "idx_bets_user_id" ON "bets" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_bets_round_id" ON "bets" USING btree ("round_id");--> statement-breakpoint
CREATE INDEX "idx_bets_user_round" ON "bets" USING btree ("user_id","round_id");--> statement-breakpoint
CREATE INDEX "idx_bets_status" ON "bets" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_bets_created_at" ON "bets" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_bets_user_created" ON "bets" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_bets_template_id" ON "bets" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "idx_blocked_numbers_user_lottery" ON "blocked_numbers" USING btree ("user_id","lottery_id");--> statement-breakpoint
CREATE INDEX "idx_blocked_numbers_lottery_round" ON "blocked_numbers" USING btree ("lottery_id","round_id");--> statement-breakpoint
CREATE INDEX "idx_half_payment_lottery_round" ON "half_payment_numbers" USING btree ("lottery_id","round_id");--> statement-breakpoint
CREATE INDEX "idx_rounds_lottery_id" ON "lottery_rounds" USING btree ("lottery_id");--> statement-breakpoint
CREATE INDEX "idx_rounds_round_date" ON "lottery_rounds" USING btree ("round_date");--> statement-breakpoint
CREATE INDEX "idx_rounds_lottery_date" ON "lottery_rounds" USING btree ("lottery_id","round_date");--> statement-breakpoint
CREATE INDEX "idx_rounds_is_open" ON "lottery_rounds" USING btree ("is_open");--> statement-breakpoint
CREATE INDEX "idx_notifications_user_id" ON "notifications" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_notifications_created_at" ON "notifications" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_number_limits_user_round" ON "number_limits" USING btree ("user_id","round_id");--> statement-breakpoint
CREATE INDEX "idx_number_limits_round_bettype_number" ON "number_limits" USING btree ("round_id","bet_type","number");--> statement-breakpoint
CREATE INDEX "idx_rt_lg_template_id" ON "rate_template_lottery_groups" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "idx_rt_lg_group_id" ON "rate_template_lottery_groups" USING btree ("group_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_risk_settings_user_lottery_unique" ON "risk_settings" USING btree ("user_id","lottery_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_risk_settings_overrides_lookup" ON "risk_settings_overrides" USING btree ("user_id","target_user_id","lottery_id");--> statement-breakpoint
CREATE INDEX "IDX_session_expire" ON "sessions" USING btree ("expire");--> statement-breakpoint
CREATE INDEX "idx_user_accessible_templates_user_id" ON "user_accessible_templates" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_user_accessible_templates_template_id" ON "user_accessible_templates" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "idx_user_lottery_settings_user" ON "user_lottery_settings" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_user_lottery_settings_lottery" ON "user_lottery_settings" USING btree ("lottery_id");--> statement-breakpoint
CREATE INDEX "idx_user_lottery_settings_user_lottery" ON "user_lottery_settings" USING btree ("user_id","lottery_id");--> statement-breakpoint
CREATE INDEX "idx_users_parent_id" ON "users" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "idx_users_level" ON "users" USING btree ("level");