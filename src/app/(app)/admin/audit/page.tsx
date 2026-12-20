import Link from "next/link";
import { read } from "@/db";
import { and, desc, eq, gte, lt } from "drizzle-orm";
import { z } from "zod";
import { auditLogs, users } from "@/db";
import { requireUser } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const filters = z.object({
  user: z
    .string()
    .regex(/^\d{0,9}$/)
    .catch(""),
  action: z.string().max(64).catch(""),
  date: z.iso.date().catch(""),
  before: z.coerce.number().int().positive().max(2147483647).catch(2147483647),
});

export default async function Audit({
  searchParams,
}: PageProps<"/admin/audit">) {
  await requireUser("audit", true);
  const { user, action, date, before } = filters.parse(await searchParams);
  const start = new Date(date + "T00:00:00+05:30");
  const people = await read((db) =>
    db
      .select({ id: users.id, username: users.username })
      .from(users)
      .orderBy(users.username),
  );
  const rows = await read((db) =>
    db
      .select()
      .from(auditLogs)
      .where(
        and(
          user ? eq(auditLogs.userId, Number(user)) : undefined,
          action ? eq(auditLogs.action, action) : undefined,
          date ? gte(auditLogs.createdAt, start) : undefined,
          date
            ? lt(auditLogs.createdAt, new Date(+start + 86400000))
            : undefined,
          lt(auditLogs.id, before),
        ),
      )
      .orderBy(desc(auditLogs.id))
      .limit(101),
  );
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Audit log</h1>
      <form className="grid gap-3 sm:grid-cols-4">
        <select
          name="user"
          aria-label="User"
          defaultValue={user}
          className="rounded border p-2"
        >
          <option value="">All users</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.username}
            </option>
          ))}
        </select>
        <Input
          name="action"
          aria-label="Action"
          placeholder="Action"
          defaultValue={action}
          maxLength={64}
        />
        <Input
          name="date"
          aria-label="Date in India"
          type="date"
          defaultValue={date}
        />
        <Button>Filter</Button>
      </form>
      {rows.slice(0, 100).map((row) => (
        <details key={row.id} className="border-b py-2 text-sm">
          <summary className="cursor-pointer">
            {row.createdAt.toLocaleString("en-IN", {
              timeZone: "Asia/Kolkata",
            })}{" "}
            IST ·{" "}
            {people.find((p) => p.id === row.userId)?.username ?? "Unknown"} ·{" "}
            {row.action} · {row.entityType} #{row.entityId}
          </summary>
          <pre className="whitespace-pre-wrap break-all bg-muted p-3">
            {JSON.stringify({ before: row.before, after: row.after }, null, 2)}
          </pre>
        </details>
      ))}
      {!rows.length && <p>No matching events.</p>}
      {rows.length > 100 && (
        <Link
          href={
            "?" +
            new URLSearchParams({
              user,
              action,
              date,
              before: String(rows[99].id),
            })
          }
        >
          Older events
        </Link>
      )}
    </section>
  );
}
