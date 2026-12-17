# Derasar Donation Tracker (v0 Demo)

An internal donation-tracking web application built to replace paper registers for temple (derasar) trust staff. Designed for 2–3 staff members working concurrently, with a clean UI and centralized configuration so field lists and labels can be adjusted quickly after client review.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router) + TypeScript (strict mode)
- **Styling & UI:** Tailwind CSS v4 + shadcn/ui (Radix Nova)
- **Tables:** TanStack Table (`@tanstack/react-table`)
- **Forms & Validation:** `react-hook-form` + `@hookform/resolvers` + `zod`
- **Database & ORM:** Neon Postgres + Drizzle ORM (`drizzle-orm/neon-serverless` with WebSocket `Pool` for transaction support) + `drizzle-kit`
- **Auth & Hashing:** `@node-rs/argon2` (Argon2id password hashing) + cookie-based DB sessions
- **Testing:** Vitest

---

## Getting Started

### 1. Prerequisites

- Node.js 22+ and npm
- A [Neon](https://neon.tech/) Postgres database (copy both the **pooled** and **unpooled/direct** connection strings)

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

`.env.local` and `.env.example` are already created. Open `.env.local` and fill in your credentials:

```env
DATABASE_URL="postgresql://user:pass@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require"
DATABASE_URL_UNPOOLED="postgresql://user:pass@ep-xxx.region.aws.neon.tech/neondb?sslmode=require"
SEED_ADMIN_USERNAME="admin"
SEED_ADMIN_PASSWORD="your-strong-password"
```

- `DATABASE_URL` (pooled) is used by the Next.js server at runtime.
- `DATABASE_URL_UNPOOLED` (direct) is used by `drizzle-kit` for schema migrations.

### 4. Run database migrations

```bash
npm run db:migrate
```

### 5. Seed sample data (available after Phase 2)

```bash
npm run db:seed
```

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
| `npm run build` | Production build |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run TypeScript compiler check (`tsc --noEmit`) |
| `npm test` | Run Vitest unit tests |
| `npm run db:generate` | Generate SQL migrations from `src/db/schema.ts` |
| `npm run db:migrate` | Apply pending migrations to Neon Postgres (`DATABASE_URL_UNPOOLED`) |
| `npm run db:seed` | Seed initial users and sample data |
| `npm run db:studio` | Open Drizzle Studio to inspect database tables |

---

## Folder Map

```text
drizzle/                  # Generated SQL migrations (do not edit manually)
src/
  app/                    # Next.js App Router pages, layouts, and route handlers
    globals.css           # Tailwind v4 theme variables and base styles
    layout.tsx            # Root HTML layout & metadata
  components/
    ui/                   # shadcn/ui primitives (Button, Dialog, Sheet, Table, etc.)
  config/
    app.ts                # Centralized placeholder names, labels, statuses, field & column metadata
  db/
    index.ts              # Lazy Neon Pool + Drizzle ORM client (supports transactions)
    schema.ts             # All 8 PostgreSQL tables, enums, indexes, and relations
```

*Planned directories in upcoming phases:* `src/lib/` (money math, formatting, auth, permissions, audit log helper), `src/server/` (data queries & Server Actions), `src/app/(public)/`, `src/app/login/`, and `src/app/(app)/`.

---

## How to Add or Change a Field End-to-End

Because client feedback will refine the data fields, field labels and schemas are kept simple and centralized:

1. **Labels & Table Headers (`src/config/app.ts`)**
   - To rename a field label, placeholder, status text, or table column header without touching the database, edit `FIELD_META`, `TABLE_COLUMNS`, or `*_LABELS` in `src/config/app.ts`.

2. **Database Schema (`src/db/schema.ts`)**
   - Add or modify the column on the appropriate `pgTable(...)` definition in `src/db/schema.ts`.
   - Use `bigint(..., { mode: "number" })` for money (always stored in integer **paise**), `date(..., { mode: "string" })` for calendar dates (`YYYY-MM-DD`), and `timestamp(..., { withTimezone: true })` for timestamps.

3. **Generate & Apply Migration**
   - Run `npm run db:generate` to create a new SQL migration file in `drizzle/`.
   - Review the generated SQL file, then run `npm run db:migrate` to apply it to Neon.

4. **Validation Schema (Zod)**
   - Update the shared Zod schema (used by both `react-hook-form` on the client and Server Actions on the server) to validate the new/updated field.

5. **Form UI**
   - Add/update the form input in the corresponding form component, pulling the label and placeholder from `FIELD_META` in `src/config/app.ts`.

6. **Table / Drawer Display**
   - Update the query projection in `src/server/` (if needed) and add/update the column definition using `TABLE_COLUMNS` in `src/config/app.ts`.

---

## Assumptions

- **Primary Keys:** `serial` integer primary keys are used consistently across all tables for simplicity, readable URLs (`/sites/1/categories/2`), and easy debugging.
- **Money Storage:** All monetary amounts are stored as integer **paise** (`bigint` in Postgres, `number` mode in Drizzle). UI forms accept rupees and convert via integer arithmetic (`Math.round` on parsed decimal input) to avoid floating-point drift.
- **Calendar Dates:** Date-only fields (`start_date`, `pledge_date`, `due_date`, `payment_date`) are stored as Postgres `date` with Drizzle `{ mode: "string" }` (`YYYY-MM-DD`) so values do not shift across timezones; display formatting uses `DD/MM/YYYY` in `Asia/Kolkata`.
- **Category Status Values:** `donation_categories.status` uses the same `'active' | 'completed' | 'on_hold'` enum as `sites.status`.
- **Soft Deletes & Voids:** `sites`, `donation_categories`, `donors`, `pledges`, and `payments` all include `deleted_at`; `payments` also has `voided_at` and `void_reason`. Financial totals always exclude both soft-deleted rows and voided payments.
- **Active Pledge Uniqueness:** A partial unique index (`pledges_category_donor_active_idx`) enforces at most one active (non-soft-deleted) pledge per donor per category.
- **Next.js `cacheComponents`:** Disabled in `next.config.ts` so authenticated Server Components can read `cookies()` and query live database state directly without complex cache boundary wrappers.
- **Extra Dependencies Added Beyond Core Stack:**
  - `ws` and `@types/ws`: required by `@neondatabase/serverless` `Pool` for WebSocket connections and interactive transactions in Node.js.
  - `dotenv`: loads `.env.local` for `drizzle-kit` and CLI scripts (`db:seed`).
  - `tsx`: executes TypeScript CLI scripts (`npm run db:seed`).
  - `@hookform/resolvers`: connects Zod schemas to `react-hook-form`.
  - `lucide-react`: icon set used by `shadcn/ui`.
  - `vitest`: unit test runner for money and pledge status calculations.
