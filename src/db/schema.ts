import { relations, sql } from "drizzle-orm";
import {
  bigint,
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

export const users = pgTable("users", {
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
});

export const sessions = pgTable("sessions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  tokenHash: text("token_hash").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  absoluteExpiresAt: timestamp("absolute_expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  ip: text("ip"),
  userAgent: text("user_agent"),
}, t => [index("sessions_user_id_idx").on(t.userId)]);

// One lockable row per username serializes concurrent attempts, including unknown users.
export const loginAttempts = pgTable("login_attempts", {
  username: text("username").primaryKey(),
  attemptedAt: timestamp("attempted_at", { withTimezone: true }).notNull().defaultNow(),
  failures: jsonb("failures").$type<number[]>().notNull().default([]),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
}, t => [index("login_attempts_username_time_idx").on(t.username, t.attemptedAt)]);

export const sites = pgTable("sites", {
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
});

export const donationCategories = pgTable(
  "donation_categories",
  {
    id: serial("id").primaryKey(),
    siteId: integer("site_id")
      .notNull()
      .references(() => sites.id),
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
  (table) => [index("donation_categories_site_id_idx").on(table.siteId)]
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
    index("donors_full_name_idx").on(table.fullName),
    index("donors_phone_idx").on(table.phone),
  ]
);

export const pledges = pgTable(
  "pledges",
  {
    id: serial("id").primaryKey(),
    categoryId: integer("category_id")
      .notNull()
      .references(() => donationCategories.id),
    donorId: integer("donor_id")
      .notNull()
      .references(() => donors.id),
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
    index("pledges_category_id_idx").on(table.categoryId),
    index("pledges_donor_id_idx").on(table.donorId),
    // One active pledge per donor per category; soft-deleted pledges do not block re-pledging.
    uniqueIndex("pledges_category_donor_active_idx")
      .on(table.categoryId, table.donorId)
      .where(sql`deleted_at IS NULL`),
  ]
);

export const pledgeLogs = pgTable(
  "pledge_logs",
  {
    id: serial("id").primaryKey(),
    pledgeId: integer("pledge_id")
      .notNull()
      .references(() => pledges.id),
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
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("pledge_logs_pledge_id_idx").on(table.pledgeId)]
);

export const payments = pgTable(
  "payments",
  {
    id: serial("id").primaryKey(),
    pledgeId: integer("pledge_id")
      .notNull()
      .references(() => pledges.id),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    paymentDate: date("payment_date", { mode: "string" }).notNull(),
    paymentMode: paymentModeEnum("payment_mode").notNull(),
    receiptNumber: text("receipt_number"),
    referenceNo: text("reference_no"),
    receivedByUserId: integer("received_by_user_id")
      .notNull()
      .references(() => users.id),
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
    index("payments_pledge_id_idx").on(table.pledgeId),
    index("payments_receipt_number_idx").on(table.receiptNumber),
  ]
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id),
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
    index("audit_logs_entity_idx").on(table.entityType, table.entityId),
    index("audit_logs_user_id_idx").on(table.userId),
  ]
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
  })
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
