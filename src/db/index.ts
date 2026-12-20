import "server-only";
import { neon, neonConfig, Pool } from "@neondatabase/serverless";
import { drizzle as drizzleHttp, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import ws from "ws";
import * as schema from "./schema";

// Required by @neondatabase/serverless Pool when running in Node.js (outside Edge).
// Using Pool + WebSockets enables full interactive db.transaction() support for writes.
neonConfig.webSocketConstructor = ws;

type AppDatabase = NeonDatabase<typeof schema> & { $client: Pool };
type AppReadDatabase = NeonHttpDatabase<typeof schema>;

const globalForDb = globalThis as unknown as {
  pool?: Pool;
  db?: AppDatabase;
  dbRead?: AppReadDatabase;
};

/**
 * Lazily creates and caches the Drizzle + Neon Pool instance (supports interactive transactions).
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
 * Lazily creates and caches a stateless Neon HTTP Drizzle instance for fast read queries
 * and `dbRead.batch([...])` without WebSocket handshake overhead.
 */
export function getReadDb(): AppReadDatabase {
  if (globalForDb.dbRead) {
    return globalForDb.dbRead;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Add your pooled Neon Postgres connection string to .env.local."
    );
  }

  const sqlClient = neon(connectionString);
  const instance = drizzleHttp({ client: sqlClient, schema });

  if (process.env.NODE_ENV !== "production") {
    globalForDb.dbRead = instance;
  }

  return instance;
}

/**
 * Transactional Drizzle client (Neon WebSocket Pool) — use for writes and db.transaction().
 */
export const db: AppDatabase = new Proxy({} as AppDatabase, {
  get(_target, prop, receiver) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

/**
 * Stateless HTTP Drizzle client (Neon HTTP) — use for read queries and dbRead.batch([...]).
 */
export const dbRead: AppReadDatabase = new Proxy({} as AppReadDatabase, {
  get(_target, prop, receiver) {
    const instance = getReadDb();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

export type DbClient = AppDatabase;
export * from "./schema";
