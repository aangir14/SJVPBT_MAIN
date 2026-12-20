import { relations, sql } from "drizzle-orm";
import {
  bigint,
  check,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// ============================================================================
// Enums
// ============================================================================

export const userRoleEnum = pgEnum("user_role", ["admin", "staff"]);

export const siteStatusEnum = pgEnum("site_status", [
  "active",
  "completed",
  "on_hold",
]);

export const categoryStatusEnum = pgEnum("category_status", [
  "active",
  "completed",
  "on_hold",
]);

export const pledgeStatusEnum = pgEnum("pledge_status", [
  "pending",
  "partial",
  "completed",
  "overdue",
]);

export const pledgeChangeTypeEnum = pgEnum("pledge_change_type", [
  "initial",
  "increase",
  "decrease",
  "adjustment",
]);

export const paymentModeEnum = pgEnum("payment_mode", [
  "cash",
  "cheque",
  "upi",
  "bank_transfer",
  "other",
]);

// ============================================================================
// Tables
// ============================================================================

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    username: text("username").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    displayName: text("display_name").notNull(),
    role: userRoleEnum("role").notNull().default("staff"),
    mustChangePassword: boolean("must_change_password").notNull().default(true),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check("users_username_len", sql`char_length(${table.username}) <= 64`),
    check(
      "users_password_hash_len",
      sql`char_length(${table.passwordHash}) <= 512`,
    ),
    check(
      "users_display_name_len",
      sql`char_length(${table.displayName}) <= 120`,
    ),
    check("users_role_valid", sql`${table.role} in ('admin', 'staff')`),
    uniqueIndex("users_username_lower_idx").on(sql`lower(${table.username})`),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    tokenHash: text("token_hash").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    absoluteExpiresAt: timestamp("absolute_expires_at", {
      withTimezone: true,
    }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    ip: text("ip"),
    userAgent: text("user_agent"),
  },
  (table) => [
    check(
      "sessions_token_hash_len",
      sql`char_length(${table.tokenHash}) <= 64`,
    ),
    check("sessions_ip_len", sql`char_length(${table.ip}) <= 64`),
    check(
      "sessions_user_agent_len",
      sql`char_length(${table.userAgent}) <= 512`,
    ),
    index("sessions_user_id_idx").on(table.userId),
  ],
);

// One lockable row per username serializes concurrent attempts, including unknown users.
export const loginAttempts = pgTable(
  "login_attempts",
  {
    username: text("username").primaryKey(),
    attemptedAt: timestamp("attempted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    failures: jsonb("failures").$type<number[]>().notNull().default([]),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
  },
  (table) => [
    check(
      "login_attempts_username_len",
      sql`char_length(${table.username}) <= 64`,
    ),
    index("login_attempts_username_time_idx").on(
      table.username,
      table.attemptedAt,
    ),
  ],
);

export const sites = pgTable(
  "sites",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    shortDescription: text("short_description"),
    address: text("address"),
    city: text("city"),
    status: siteStatusEnum("status").notNull().default("active"),
    startDate: date("start_date", { mode: "string" }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    check("sites_name_len", sql`char_length(${table.name}) <= 160`),
    check(
      "sites_short_description_len",
      sql`char_length(${table.shortDescription}) <= 400`,
    ),
    check("sites_address_len", sql`char_length(${table.address}) <= 400`),
    check("sites_city_len", sql`char_length(${table.city}) <= 120`),
    check("sites_notes_len", sql`char_length(${table.notes}) <= 2000`),
    check(
      "sites_status_valid",
      sql`${table.status} in ('active', 'completed', 'on_hold')`,
    ),
  ],
);

export const donationCategories = pgTable(
  "donation_categories",
  {
    id: serial("id").primaryKey(),
    siteId: integer("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    description: text("description"),
    // Stored as integer paise (1 INR = 100 paise) to avoid floating-point errors.
    targetAmountPaise: bigint("target_amount_paise", {
      mode: "number",
    }).notNull(),
    status: categoryStatusEnum("status").notNull().default("active"),
    displayOrder: integer("display_order").notNull().default(0),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    check(
      "donation_categories_name_len",
      sql`char_length(${table.name}) <= 160`,
    ),
    check(
      "donation_categories_description_len",
      sql`char_length(${table.description}) <= 400`,
    ),
    check(
      "donation_categories_notes_len",
      sql`char_length(${table.notes}) <= 2000`,
    ),
    check(
      "donation_categories_status_valid",
      sql`${table.status} in ('active', 'completed', 'on_hold')`,
    ),
    check(
      "donation_categories_targetAmountPaise_positive",
      sql`${table.targetAmountPaise} between 1 and 9007199254740991`,
    ),
    index("donation_categories_site_id_idx").on(table.siteId),
  ],
);

export const donors = pgTable(
  "donors",
  {
    id: serial("id").primaryKey(),
    fullName: text("full_name").notNull(),
    phone: text("phone"),
    altPhone: text("alt_phone"),
    email: text("email"),
    address: text("address"),
    city: text("city"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    check("donors_full_name_len", sql`char_length(${table.fullName}) <= 160`),
    check("donors_phone_len", sql`char_length(${table.phone}) <= 30`),
    check("donors_alt_phone_len", sql`char_length(${table.altPhone}) <= 30`),
    check("donors_email_len", sql`char_length(${table.email}) <= 254`),
    check("donors_address_len", sql`char_length(${table.address}) <= 400`),
    check("donors_city_len", sql`char_length(${table.city}) <= 120`),
    check("donors_notes_len", sql`char_length(${table.notes}) <= 2000`),
    index("donors_name_lower_idx").on(sql`lower(${table.fullName})`),

    index("donors_full_name_idx").on(table.fullName),
    index("donors_phone_idx").on(table.phone),
  ],
);

export const pledges = pgTable(
  "pledges",
  {
    id: serial("id").primaryKey(),
    categoryId: integer("category_id")
      .notNull()
      .references(() => donationCategories.id, { onDelete: "restrict" }),
    donorId: integer("donor_id")
      .notNull()
      .references(() => donors.id, { onDelete: "restrict" }),
    pledgedAmountPaise: bigint("pledged_amount_paise", {
      mode: "number",
    }).notNull(),
    pledgeDate: date("pledge_date", { mode: "string" }).notNull(),
    dueDate: date("due_date", { mode: "string" }),
    notes: text("notes"),
    statusOverride: pledgeStatusEnum("status_override"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    check("pledges_notes_len", sql`char_length(${table.notes}) <= 2000`),
    check(
      "pledges_statusOverride_valid",
      sql`${table.statusOverride} in ('pending', 'partial', 'completed', 'overdue')`,
    ),
    check(
      "pledges_pledgedAmountPaise_positive",
      sql`${table.pledgedAmountPaise} between 1 and 9007199254740991`,
    ),
    index("pledges_active_category_idx")
      .on(table.categoryId)
      .where(sql`deleted_at is null`),

    index("pledges_category_id_idx").on(table.categoryId),
    index("pledges_donor_id_idx").on(table.donorId),
    // One active pledge per donor per category; soft-deleted pledges do not block re-pledging.
    uniqueIndex("pledges_category_donor_active_idx")
      .on(table.categoryId, table.donorId)
      .where(sql`deleted_at IS NULL`),
  ],
);

export const pledgeLogs = pgTable(
  "pledge_logs",
  {
    id: serial("id").primaryKey(),
    pledgeId: integer("pledge_id")
      .notNull()
      .references(() => pledges.id, { onDelete: "restrict" }),
    changeType: pledgeChangeTypeEnum("change_type").notNull(),
    previousAmountPaise: bigint("previous_amount_paise", {
      mode: "number",
    }).notNull(),
    newAmountPaise: bigint("new_amount_paise", {
      mode: "number",
    }).notNull(),
    deltaPaise: bigint("delta_paise", { mode: "number" }).notNull(),
    effectiveDate: date("effective_date", { mode: "string" }).notNull(),
    reason: text("reason"),
    changedByUserId: integer("changed_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check("pledge_logs_reason_len", sql`char_length(${table.reason}) <= 2000`),
    check(
      "pledge_logs_changeType_valid",
      sql`${table.changeType} in ('initial', 'increase', 'decrease', 'adjustment')`,
    ),
    index("pledge_logs_changed_by_idx").on(table.changedByUserId),
    index("pledge_logs_pledge_id_idx").on(table.pledgeId),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: serial("id").primaryKey(),
    pledgeId: integer("pledge_id")
      .notNull()
      .references(() => pledges.id, { onDelete: "restrict" }),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    paymentDate: date("payment_date", { mode: "string" }).notNull(),
    paymentMode: paymentModeEnum("payment_mode").notNull(),
    receiptNumber: text("receipt_number"),
    referenceNo: text("reference_no"),
    receivedByUserId: integer("received_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    notes: text("notes"),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidReason: text("void_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    check(
      "payments_receipt_number_len",
      sql`char_length(${table.receiptNumber}) <= 80`,
    ),
    check(
      "payments_reference_no_len",
      sql`char_length(${table.referenceNo}) <= 120`,
    ),
    check("payments_notes_len", sql`char_length(${table.notes}) <= 2000`),
    check(
      "payments_void_reason_len",
      sql`char_length(${table.voidReason}) <= 500`,
    ),
    check(
      "payments_paymentMode_valid",
      sql`${table.paymentMode} in ('cash', 'cheque', 'upi', 'bank_transfer', 'other')`,
    ),
    check(
      "payments_amountPaise_positive",
      sql`${table.amountPaise} between 1 and 9007199254740991`,
    ),
    index("payments_active_pledge_idx")
      .on(table.pledgeId)
      .where(sql`voided_at is null`),
    index("payments_received_by_idx").on(table.receivedByUserId),

    index("payments_pledge_id_idx").on(table.pledgeId),
    index("payments_receipt_number_idx").on(table.receiptNumber),
  ],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, {
      onDelete: "restrict",
    }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: integer("entity_id").notNull(),
    before: jsonb("before").$type<Record<string, unknown> | null>(),
    after: jsonb("after").$type<Record<string, unknown> | null>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check("audit_logs_action_len", sql`char_length(${table.action}) <= 64`),
    check(
      "audit_logs_entity_type_len",
      sql`char_length(${table.entityType}) <= 64`,
    ),
    index("audit_logs_created_at_idx").on(table.createdAt),

    index("audit_logs_entity_idx").on(table.entityType, table.entityId),
    index("audit_logs_user_id_idx").on(table.userId),
  ],
);

// ============================================================================
// Relations (for Drizzle relational queries if needed)
// ============================================================================

export const usersRelations = relations(users, ({ many }) => ({
  sessions: many(sessions),
  receivedPayments: many(payments),
  auditLogs: many(auditLogs),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, {
    fields: [sessions.userId],
    references: [users.id],
  }),
}));

export const sitesRelations = relations(sites, ({ many }) => ({
  categories: many(donationCategories),
}));

export const donationCategoriesRelations = relations(
  donationCategories,
  ({ one, many }) => ({
    site: one(sites, {
      fields: [donationCategories.siteId],
      references: [sites.id],
    }),
    pledges: many(pledges),
  }),
);

export const donorsRelations = relations(donors, ({ many }) => ({
  pledges: many(pledges),
}));

export const pledgesRelations = relations(pledges, ({ one, many }) => ({
  category: one(donationCategories, {
    fields: [pledges.categoryId],
    references: [donationCategories.id],
  }),
  donor: one(donors, {
    fields: [pledges.donorId],
    references: [donors.id],
  }),
  payments: many(payments),
  logs: many(pledgeLogs),
}));

export const pledgeLogsRelations = relations(pledgeLogs, ({ one }) => ({
  pledge: one(pledges, {
    fields: [pledgeLogs.pledgeId],
    references: [pledges.id],
  }),
  changedBy: one(users, {
    fields: [pledgeLogs.changedByUserId],
    references: [users.id],
  }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  pledge: one(pledges, {
    fields: [payments.pledgeId],
    references: [pledges.id],
  }),
  receivedBy: one(users, {
    fields: [payments.receivedByUserId],
    references: [users.id],
  }),
}));

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  user: one(users, {
    fields: [auditLogs.userId],
    references: [users.id],
  }),
}));

// ============================================================================
// Inferred Types
// ============================================================================

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export type Session = typeof sessions.$inferSelect;
export type NewSession = typeof sessions.$inferInsert;

export type Site = typeof sites.$inferSelect;
export type NewSite = typeof sites.$inferInsert;

export type DonationCategory = typeof donationCategories.$inferSelect;
export type NewDonationCategory = typeof donationCategories.$inferInsert;

export type Donor = typeof donors.$inferSelect;
export type NewDonor = typeof donors.$inferInsert;

export type Pledge = typeof pledges.$inferSelect;
export type NewPledge = typeof pledges.$inferInsert;

export type PledgeLog = typeof pledgeLogs.$inferSelect;
export type NewPledgeLog = typeof pledgeLogs.$inferInsert;

export type Payment = typeof payments.$inferSelect;
export type NewPayment = typeof payments.$inferInsert;

export type AuditLog = typeof auditLogs.$inferSelect;
export type NewAuditLog = typeof auditLogs.$inferInsert;
