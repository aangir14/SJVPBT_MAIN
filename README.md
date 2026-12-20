# Derasar Donation Tracker

An internal donation-tracking web application built to replace paper registers for Jain derasar (temple) trust staff. Designed for 2–3 staff members working concurrently, with a calm, light-themed UI and centralized configuration so field lists and labels can be updated easily after client review.

---

## Tech Stack

- **Framework:** Next.js 16.5.3 (App Router) + TypeScript (strict mode)
- **Styling & UI:** Tailwind CSS v4 + shadcn/ui (Radix Nova)
- **Tables:** TanStack Table (`@tanstack/react-table` v9)
- **Forms & Validation:** `react-hook-form` + `@hookform/resolvers` + `zod` (shared schemas between client and server)
- **Database & ORM:** Neon Postgres + Drizzle ORM (`drizzle-orm/node-postgres` with verified TLS `pg.Pool` for interactive transactions) + `drizzle-kit`
- **Auth & Hashing:** `@node-rs/argon2` (Argon2id password hashing) + DB-backed httpOnly cookie sessions
- **Testing:** Vitest

---

## Getting started

Use Node 22.18+ or 24 LTS and run `npm ci`. Copy `.env.example` to `.env.local`. Follow [database setup and grants](docs/DB.md) before connecting. Set the two timeouts to 120 minutes and 24 hours. Use the pooled app_runtime URL at runtime, and a direct owner URL only for administrative scripts.

For a disposable development database only, allow-list its direct hostname in SEED_ALLOWED_HOST. Set private seed credentials and run `npm run db:seed`. Sample records and a staff account are created. Sign in as the admin, replace the temporary password and reset the test staff password if needed. Production bootstrap is separate and documented in DB.md.

Start locally with `npm run dev`. See [security and test evidence](SECURITY.md), [backup setup](docs/BACKUP.md) and the [recovery runbook](docs/RESTORE.md).

## Available Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production bundle |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Generate Next.js route types and run `tsc --noEmit` |
| `npm test` | Run Vitest unit tests (security, database retries and financial logic) |
| `npm run db:generate` | Generate SQL migrations from `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations and reapply grants (`DATABASE_URL_UNPOOLED`) |
| `npm run db:seed` | Seed admin, demo staff, and sample data |
| `npm run db:studio` | Open Drizzle Studio to inspect database tables |

---

## Folder Map

```text
drizzle/                                  # Generated SQL migrations
src/
  app/
    globals.css                           # Tailwind v4 theme variables
    layout.tsx                            # Root HTML layout & metadata
    (public)/page.tsx                     # Public landing page (/)
    login/page.tsx                        # Staff/Admin login page (/login)
    (app)/                                # Authenticated route group (requires session)
      layout.tsx                          # Top bar shell + requireUser()
      loading.tsx / error.tsx / not-found.tsx
      sites/
        page.tsx                          # Sites list (/sites)
        [siteId]/
          page.tsx                        # Site overview + stacked sections (/sites/[siteId])
          loading.tsx
          categories/[categoryId]/
            page.tsx                      # Category stats + donor table (/sites/[siteId]/categories/[categoryId])
            loading.tsx
      receipts/[paymentId]/page.tsx       # Printable receipt (/receipts/[paymentId])
  components/
    auth/login-form.tsx                   # Login form
    common/status-badge.tsx               # Site, category, and pledge status badges
    layout/app-header.tsx                 # Top bar with user badge & logout
    sites/                                # Sites list, site detail, site & category dialogs
    categories/                           # Category detail, TanStack donor table, add pledge dialog, pledge sheet
    receipts/print-receipt-button.tsx     # Print trigger button
    ui/                                   # shadcn/ui primitives
  config/
    app.ts                                # Centralized app title, labels, statuses, FIELD_META, TABLE_COLUMNS
    site-sections.ts                      # Site page stacked sections registry
  db/
    index.ts                              # Singleton pg pool, retries and transactions
    schema.ts                             # 10 PostgreSQL tables (incl. pledge_logs), enums, indexes, relations
    seed.ts                               # Idempotent seed script
  lib/
    __tests__/money.test.ts               # Unit tests for money & pledge status math
    auth/                                 # Argon2id password hashing + request-scoped DB session checks
    validations/                          # Shared client/server Zod schemas
    audit.ts                              # writeAuditLog() helper
    format.ts                             # DD/MM/YYYY & Asia/Kolkata date formatters
    money.ts                              # Integer paise conversions, formatINR, balance & status math
    permissions.ts                        # Role checks (admin vs staff)
    utils.ts                              # Tailwind class merge helper
  server/
    auth.ts                               # loginAction, logoutAction
    sites.ts                              # Site queries + admin CRUD actions
    categories.ts                         # Category CRUD actions
    donors.ts                             # Donor list & update/delete actions
    pledges.ts                            # Category data query + pledge CRUD actions
    payments.ts                           # Installment queries, create/void actions, printable receipt query
```

---

## How to Add or Change a Field End-to-End

Because field lists will evolve after client feedback, labels and structures are centralized:

1. **Labels, Status Text & Column Headers (`src/config/app.ts`)**
   - Update `FIELD_META`, `TABLE_COLUMNS`, `UI_LABELS`, or `*_LABELS` in `src/config/app.ts` to rename any label, placeholder, or column header in one place.

2. **Database Schema (`src/db/schema.ts`)**
   - Add or modify the column on the target `pgTable(...)` in `src/db/schema.ts`.
   - Store money as `bigint(..., { mode: "number" })` in **paise** and calendar dates as `date(..., { mode: "string" })` (`YYYY-MM-DD`).

3. **Generate & Apply Migration**
   - Run `npm run db:generate` to generate a new SQL migration in `drizzle/`.
   - Inspect the generated SQL, complete the pre-migration backup in [DB.md](docs/DB.md) and run `npm run db:migrate` to apply it to Neon.

4. **Shared Zod Validation (`src/lib/validations/`)**
   - Add/update the field in the relevant Zod schema (`sites.ts` or `pledges.ts`). Both `react-hook-form` on the client and Server Actions on the server validate against the same schema.

5. **Server Queries & Actions (`src/server/`)**
   - Include the new field in the query select/projection (`listSitesWithStats`, `getSiteDetail`, `getCategoryPageData`, etc.) and pass it in the `insert` / `update` values inside the Server Action transaction (audit logs record `before` and `after` snapshots automatically).

6. **Forms & Tables (`src/components/`)**
   - Add the form input (reading label/placeholder from `FIELD_META`) and/or add the column definition (reading header text from `TABLE_COLUMNS`).

---

## Assumptions

- **Primary Keys:** `serial` integer primary keys are used consistently across all tables for simple, readable URLs (`/sites/1/categories/2`, `/receipts/15`).
- **Money Math:** All monetary values are stored in integer **paise** (`bigint` in Postgres, `number` mode in Drizzle). Forms accept rupees and convert using integer string parsing (`rupeesToPaise`) with zero floating-point arithmetic.
- **Calendar Dates & Timezone:** Date-only fields (`start_date`, `pledge_date`, `due_date`, `payment_date`) are stored as Postgres `date` strings (`YYYY-MM-DD`) so timezone offsets never shift calendar days, and displayed as `DD/MM/YYYY` in `Asia/Kolkata`.
- **Category Status Values:** `donation_categories.status` uses `'active' | 'completed' | 'on_hold'`, matching `sites.status`.
- **Category Permissions:** Creating, editing, and soft-deleting sites and categories are restricted to `admin` users; `staff` users can add/edit donors, pledges, and installments, and view printable receipts, while `void` and soft-delete actions remain `admin`-only.
- **Outstanding & Totals Consistency:** Outstanding balance per pledge is `max(0, pledged - paid)`. Category and Site outstanding totals sum per-pledge balances so Site totals, Category stat tiles, and Donor Table footer totals match exactly even if individual pledges are overpaid.
- **Soft Deletes & Voids:** `sites`, `donation_categories`, `donors`, `pledges`, and `payments` all include `deleted_at`, and `payments` also has `voided_at` / `void_reason`. All financial totals exclude both soft-deleted rows and voided payments. Voided installments stay visibly marked as `Voided` in the Pledge Drawer table for transparency.
- **Active Pledge Uniqueness & Revisions:** A partial unique index (`pledges_category_donor_active_idx`) enforces one consolidated active pledge row per donor per category. Additional commitments or reductions are added onto that pledge and recorded chronologically in `pledge_logs` (shown inside the Pledge Detail drawer).
- Financial read models use repeatable-read snapshots. Authentication is checked on every request. No cross-request data cache is needed.
