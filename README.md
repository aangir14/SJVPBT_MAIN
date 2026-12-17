# Derasar Donation Tracker (v0 Demo)

An internal donation-tracking web application built to replace paper registers for Jain derasar (temple) trust staff. Designed for 2–3 staff members working concurrently, with a calm, light-themed UI and centralized configuration so field lists and labels can be updated easily after client review.

---

## Tech Stack

- **Framework:** Next.js 16.5.3 (App Router) + TypeScript (strict mode)
- **Styling & UI:** Tailwind CSS v4 + shadcn/ui (Radix Nova)
- **Tables:** TanStack Table (`@tanstack/react-table` v9)
- **Forms & Validation:** `react-hook-form` + `@hookform/resolvers` + `zod` (shared schemas between client and server)
- **Database & ORM:** Neon Postgres + Drizzle ORM (`drizzle-orm/neon-serverless` with WebSocket `Pool` for interactive transactions) + `drizzle-kit`
- **Auth & Hashing:** `@node-rs/argon2` (Argon2id password hashing) + DB-backed httpOnly cookie sessions
- **Testing:** Vitest

---

## Getting Started (from a clean clone)

### 1. Prerequisites

- Node.js 22+ and npm
- A [Neon](https://neon.tech/) Postgres database (both the **pooled** and **unpooled/direct** connection strings)

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Copy `.env.example` to `.env.local` (already created in this workspace) and fill in the values:

```env
DATABASE_URL="postgresql://user:pass@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require"
DATABASE_URL_UNPOOLED="postgresql://user:pass@ep-xxx.region.aws.neon.tech/neondb?sslmode=require"
SEED_ADMIN_USERNAME="admin"
SEED_ADMIN_PASSWORD="your-strong-password"
```

- `DATABASE_URL` (pooled) is used by the Next.js server at runtime.
- `DATABASE_URL_UNPOOLED` (direct) is used by `drizzle-kit` for schema migrations.

### 4. Apply database migrations

```bash
npm run db:migrate
```

### 5. Seed users and sample data

```bash
npm run db:seed
```

This creates:
- The `admin` account from `SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD`
- One `staff` demo account (credentials printed in the console)
- 2 placeholder sites, 6 donation categories (5 on Site 1, 1 on Site 2), 40 neutral fake donors, 45 pledges across mixed states (`pending`, `partial`, `completed`, `overdue`), and 61 sample installments.

### 6. Start the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Available Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production bundle |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Generate Next.js route types and run `tsc --noEmit` |
| `npm test` | Run Vitest unit tests (money helpers, paid/balance, pledge status) |
| `npm run db:generate` | Generate SQL migrations from `src/db/schema.ts` |
| `npm run db:migrate` | Apply pending migrations to Neon Postgres (`DATABASE_URL_UNPOOLED`) |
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
      layout.tsx                          # Top bar shell + requireAuth()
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
    index.ts                              # Lazy Neon Pool (writes/tx) + Neon HTTP batch client (reads)
    schema.ts                             # 9 PostgreSQL tables (incl. pledge_logs), enums, indexes, relations
    seed.ts                               # Idempotent seed script
  lib/
    __tests__/money.test.ts               # Unit tests for money & pledge status math
    auth/                                 # Argon2id password hashing + React.cache/cached DB sessions
    validations/                          # Shared client/server Zod schemas
    audit.ts                              # writeAuditLog() helper
    cache.ts                              # Cache tags, TTLs, and updateTag invalidation helpers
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
   - Inspect the generated SQL and run `npm run db:migrate` to apply it to Neon.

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
- **Zero-Cost Caching & Neon Optimization:** Read queries use `drizzle-orm/neon-http` (`dbRead.batch`) wrapped in Next.js Data Cache (`unstable_cache`, 120s TTL for pages, 60s TTL + `React.cache` for sessions), and mutations immediately call `updateTag()` for read-your-own-writes.
- **Next.js `cacheComponents`:** Disabled in `next.config.ts` so authenticated Server Components can read `cookies()` and query live database state directly.
- **Extra Dependencies Added Beyond Core Stack:**
  - `ws` & `@types/ws`: required by `@neondatabase/serverless` `Pool` for WebSocket connections and interactive transactions in Node.js.
  - `dotenv`: loads `.env.local` for `drizzle-kit` and CLI scripts (`db:seed`).
  - `tsx`: executes TypeScript CLI scripts (`npm run db:seed`).
  - `@hookform/resolvers`: connects Zod schemas to `react-hook-form`.
  - `lucide-react`: icon set used by `shadcn/ui`.
  - `vitest`: unit test runner for money and pledge status calculations.
