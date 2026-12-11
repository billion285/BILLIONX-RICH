DROP INDEX "idx_user_lottery_settings_user_lottery";--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "bg_color" varchar(7) DEFAULT '#0f1219';--> statement-breakpoint
CREATE UNIQUE INDEX "idx_user_lottery_settings_user_lottery" ON "user_lottery_settings" USING btree ("user_id","lottery_id");