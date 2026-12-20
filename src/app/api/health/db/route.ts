import { sql } from "drizzle-orm";
import { read } from "@/db";
import { requireUser } from "@/lib/auth";

export async function GET() {
  await requireUser("system");
  await read((db) =>
    db.select({ ok: sql<number>`1` }).from(sql`(select 1) probe`),
  );
  return Response.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
