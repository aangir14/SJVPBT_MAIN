import { neonConfig, Pool } from "@neondatabase/serverless";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import ws from "ws";
import * as schema from "./schema";

// Required by @neondatabase/serverless when running in Node.js (outside Edge).
// Using Pool + WebSockets enables full interactive db.transaction() support.
neonConfig.webSocketConstructor = ws;

type AppDatabase = NeonDatabase<typeof schema> & { $client: Pool };

const globalForDb = globalThis as unknown as {
  pool?: Pool;
  db?: AppDatabase;
};

/**
 * Lazily creates and caches the Drizzle + Neon Pool instance.
 *
 * Lazy initialization ensures `next build` does not crash if DATABASE_URL
 * has not been populated in `.env.local` yet.
 */
export function getDb(): AppDatabase {
  if (globalForDb.db) {
    return globalForDb.db;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Add your pooled Neon Postgres connection string to .env.local."
    );
  }

  const pool =
    globalForDb.pool ??
    new Pool({
      connectionString,
    });

  const instance = drizzle({ client: pool, schema });

  if (process.env.NODE_ENV !== "production") {
    globalForDb.pool = pool;
    globalForDb.db = instance;
  }

  return instance;
}

/**
 * Proxy around `getDb()` so callers can import `db` directly (`import { db } from "@/db"`).
 */
export const db: AppDatabase = new Proxy({} as AppDatabase, {
  get(_target, prop, receiver) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

export type DbClient = AppDatabase;
export * from "./schema";
