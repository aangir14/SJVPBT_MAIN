import "server-only";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { runtimeEnv } from "@/lib/env";
import { connectionError, retry } from "./retry";
import * as schema from "./schema";

function connect() {
  const url = new URL(runtimeEnv().DATABASE_URL);
  // pg connection-string SSL parameters override the explicit ssl object.
  const channelBinding = url.searchParams.get("channel_binding") === "require";
  url.search = "";
  const pool = new Pool({
    connectionString: url.toString(),
    ssl: { rejectUnauthorized: true },
    enableChannelBinding: channelBinding,
    max: 3,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 20000,
    query_timeout: 15000,
    application_name: "donations",
  });
  pool.on("error", (error) =>
    console.error("Idle database connection closed", error.name),
  );
  return { pool, database: drizzle({ client: pool, schema }) };
}

const state = globalThis as typeof globalThis & {
  donationDb?: ReturnType<typeof connect>;
  donationSignals?: boolean;
};

function runtime() {
  return (state.donationDb ??= connect());
}

export type DbClient = ReturnType<typeof connect>["database"];
type Tx = Parameters<Parameters<DbClient["transaction"]>[0]>[0];

export function read<T>(fn: (db: Pick<DbClient, "select">) => Promise<T>) {
  return retry(() => fn(runtime().database));
}

export function transaction<T>(
  fn: (tx: Tx) => Promise<T>,
  mode: "write" | "snapshot" | "stream" = "write",
) {
  let canReplay = true;
  return retry(
    async () => {
      const client = await runtime().pool.connect();
      let discard = false;
      try {
        const db = drizzle({ client, schema });
        return await db.transaction(
          async (tx) => {
            if (mode === "stream") canReplay = false;
            const result = await fn(tx);
            // Drizzle sends COMMIT after this callback. A lost acknowledgement is ambiguous.
            canReplay = false;
            return result;
          },
          mode === "write"
            ? undefined
            : { isolationLevel: "repeatable read", accessMode: "read only" },
        );
      } catch (error) {
        discard = connectionError(error) || !canReplay;
        throw error;
      } finally {
        client.release(discard);
      }
    },
    () => canReplay,
  );
}

export async function closePool() {
  await state.donationDb?.pool.end();
  console.info("Donation database pool closed");
}

export function registerShutdown() {
  if (state.donationSignals) return;
  state.donationSignals = true;
  const shutdown = () => {
    void closePool().catch(() => console.error("Database shutdown failed"));
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}

export * from "./schema";
