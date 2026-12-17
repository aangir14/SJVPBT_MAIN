CREATE TYPE "public"."pledge_change_type" AS ENUM('initial', 'increase', 'decrease', 'adjustment');--> statement-breakpoint
CREATE TABLE "pledge_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"pledge_id" integer NOT NULL,
	"change_type" "pledge_change_type" NOT NULL,
	"previous_amount_paise" bigint NOT NULL,
	"new_amount_paise" bigint NOT NULL,
	"delta_paise" bigint NOT NULL,
	"effective_date" date NOT NULL,
	"reason" text,
	"changed_by_user_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pledge_logs" ADD CONSTRAINT "pledge_logs_pledge_id_pledges_id_fk" FOREIGN KEY ("pledge_id") REFERENCES "public"."pledges"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pledge_logs" ADD CONSTRAINT "pledge_logs_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pledge_logs_pledge_id_idx" ON "pledge_logs" USING btree ("pledge_id");