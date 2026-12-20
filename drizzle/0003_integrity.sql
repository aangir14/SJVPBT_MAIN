ALTER TABLE "audit_logs" DROP CONSTRAINT "audit_logs_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "donation_categories" DROP CONSTRAINT "donation_categories_site_id_sites_id_fk";
--> statement-breakpoint
ALTER TABLE "payments" DROP CONSTRAINT "payments_pledge_id_pledges_id_fk";
--> statement-breakpoint
ALTER TABLE "payments" DROP CONSTRAINT "payments_received_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "pledge_logs" DROP CONSTRAINT "pledge_logs_pledge_id_pledges_id_fk";
--> statement-breakpoint
ALTER TABLE "pledge_logs" DROP CONSTRAINT "pledge_logs_changed_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "pledges" DROP CONSTRAINT "pledges_category_id_donation_categories_id_fk";
--> statement-breakpoint
ALTER TABLE "pledges" DROP CONSTRAINT "pledges_donor_id_donors_id_fk";
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "donation_categories" ADD CONSTRAINT "donation_categories_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_pledge_id_pledges_id_fk" FOREIGN KEY ("pledge_id") REFERENCES "public"."pledges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_received_by_user_id_users_id_fk" FOREIGN KEY ("received_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pledge_logs" ADD CONSTRAINT "pledge_logs_pledge_id_pledges_id_fk" FOREIGN KEY ("pledge_id") REFERENCES "public"."pledges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pledge_logs" ADD CONSTRAINT "pledge_logs_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pledges" ADD CONSTRAINT "pledges_category_id_donation_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."donation_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pledges" ADD CONSTRAINT "pledges_donor_id_donors_id_fk" FOREIGN KEY ("donor_id") REFERENCES "public"."donors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "donors_name_lower_idx" ON "donors" USING btree (lower("full_name"));--> statement-breakpoint
CREATE INDEX "payments_active_pledge_idx" ON "payments" USING btree ("pledge_id") WHERE voided_at is null;--> statement-breakpoint
CREATE INDEX "payments_received_by_idx" ON "payments" USING btree ("received_by_user_id");--> statement-breakpoint
CREATE INDEX "pledge_logs_changed_by_idx" ON "pledge_logs" USING btree ("changed_by_user_id");--> statement-breakpoint
CREATE INDEX "pledges_active_category_idx" ON "pledges" USING btree ("category_id") WHERE deleted_at is null;--> statement-breakpoint
CREATE UNIQUE INDEX "users_username_lower_idx" ON "users" USING btree (lower("username"));--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_action_len" CHECK (char_length("audit_logs"."action") <= 64);--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_entity_type_len" CHECK (char_length("audit_logs"."entity_type") <= 64);--> statement-breakpoint
ALTER TABLE "donation_categories" ADD CONSTRAINT "donation_categories_name_len" CHECK (char_length("donation_categories"."name") <= 160);--> statement-breakpoint
ALTER TABLE "donation_categories" ADD CONSTRAINT "donation_categories_description_len" CHECK (char_length("donation_categories"."description") <= 400);--> statement-breakpoint
ALTER TABLE "donation_categories" ADD CONSTRAINT "donation_categories_notes_len" CHECK (char_length("donation_categories"."notes") <= 2000);--> statement-breakpoint
ALTER TABLE "donation_categories" ADD CONSTRAINT "donation_categories_status_valid" CHECK ("donation_categories"."status" in ('active', 'completed', 'on_hold'));--> statement-breakpoint
ALTER TABLE "donation_categories" ADD CONSTRAINT "donation_categories_targetAmountPaise_positive" CHECK ("donation_categories"."target_amount_paise" between 1 and 9007199254740991);--> statement-breakpoint
ALTER TABLE "donors" ADD CONSTRAINT "donors_full_name_len" CHECK (char_length("donors"."full_name") <= 160);--> statement-breakpoint
ALTER TABLE "donors" ADD CONSTRAINT "donors_phone_len" CHECK (char_length("donors"."phone") <= 30);--> statement-breakpoint
ALTER TABLE "donors" ADD CONSTRAINT "donors_alt_phone_len" CHECK (char_length("donors"."alt_phone") <= 30);--> statement-breakpoint
ALTER TABLE "donors" ADD CONSTRAINT "donors_email_len" CHECK (char_length("donors"."email") <= 254);--> statement-breakpoint
ALTER TABLE "donors" ADD CONSTRAINT "donors_address_len" CHECK (char_length("donors"."address") <= 400);--> statement-breakpoint
ALTER TABLE "donors" ADD CONSTRAINT "donors_city_len" CHECK (char_length("donors"."city") <= 120);--> statement-breakpoint
ALTER TABLE "donors" ADD CONSTRAINT "donors_notes_len" CHECK (char_length("donors"."notes") <= 2000);--> statement-breakpoint
ALTER TABLE "login_attempts" ADD CONSTRAINT "login_attempts_username_len" CHECK (char_length("login_attempts"."username") <= 64);--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_receipt_number_len" CHECK (char_length("payments"."receipt_number") <= 80);--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_reference_no_len" CHECK (char_length("payments"."reference_no") <= 120);--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_notes_len" CHECK (char_length("payments"."notes") <= 2000);--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_void_reason_len" CHECK (char_length("payments"."void_reason") <= 500);--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_paymentMode_valid" CHECK ("payments"."payment_mode" in ('cash', 'cheque', 'upi', 'bank_transfer', 'other'));--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_amountPaise_positive" CHECK ("payments"."amount_paise" between 1 and 9007199254740991);--> statement-breakpoint
ALTER TABLE "pledge_logs" ADD CONSTRAINT "pledge_logs_reason_len" CHECK (char_length("pledge_logs"."reason") <= 2000);--> statement-breakpoint
ALTER TABLE "pledge_logs" ADD CONSTRAINT "pledge_logs_changeType_valid" CHECK ("pledge_logs"."change_type" in ('initial', 'increase', 'decrease', 'adjustment'));--> statement-breakpoint
ALTER TABLE "pledges" ADD CONSTRAINT "pledges_notes_len" CHECK (char_length("pledges"."notes") <= 2000);--> statement-breakpoint
ALTER TABLE "pledges" ADD CONSTRAINT "pledges_statusOverride_valid" CHECK ("pledges"."status_override" in ('pending', 'partial', 'completed', 'overdue'));--> statement-breakpoint
ALTER TABLE "pledges" ADD CONSTRAINT "pledges_pledgedAmountPaise_positive" CHECK ("pledges"."pledged_amount_paise" between 1 and 9007199254740991);--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_token_hash_len" CHECK (char_length("sessions"."token_hash") <= 64);--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_ip_len" CHECK (char_length("sessions"."ip") <= 64);--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_agent_len" CHECK (char_length("sessions"."user_agent") <= 512);--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_name_len" CHECK (char_length("sites"."name") <= 160);--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_short_description_len" CHECK (char_length("sites"."short_description") <= 400);--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_address_len" CHECK (char_length("sites"."address") <= 400);--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_city_len" CHECK (char_length("sites"."city") <= 120);--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_notes_len" CHECK (char_length("sites"."notes") <= 2000);--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_status_valid" CHECK ("sites"."status" in ('active', 'completed', 'on_hold'));--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_username_len" CHECK (char_length("users"."username") <= 64);--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_password_hash_len" CHECK (char_length("users"."password_hash") <= 512);--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_display_name_len" CHECK (char_length("users"."display_name") <= 120);--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_role_valid" CHECK ("users"."role" in ('admin', 'staff'));