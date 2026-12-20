import { sql } from "drizzle-orm";
import { transaction } from "@/db";
import { requireUser } from "@/lib/auth";
import { runtimeEnv } from "@/lib/env";

export default async function SystemPage() {
  await requireUser("system", true);
  const idle = runtimeEnv().SESSION_IDLE_MINUTES;
  const {
    rows: [stats],
  } = await transaction(
    (tx) =>
      tx.execute<Record<string, string>>(sql`
    select pg_database_size(current_database()) as bytes,
      (select count(*) from sessions s join users u on u.id=s.user_id
         where u.is_active and s.revoked_at is null and s.absolute_expires_at > now()
           and s.last_seen_at > now() - ${idle} * interval '1 minute') as active,
      (select count(*) from sites) sites, (select count(*) from donation_categories) donation_categories,
      (select count(*) from donors) donors, (select count(*) from pledges) pledges,
      (select count(*) from payments) payments, (select count(*) from pledge_logs) pledge_logs,
      (select count(*) from users) users, (select count(*) from sessions) sessions,
      (select count(*) from login_attempts) login_attempts, (select count(*) from audit_logs) audit_logs
  `),
    "snapshot",
  );
  const { bytes, active, ...counts } = stats;
  const mb = Number(bytes) / 1e6;
  return (
    <section className="max-w-2xl space-y-4">
      <h1 className="text-2xl font-semibold">Database health</h1>
      <p>
        {mb.toFixed(1)} MB in this database · {active} active sessions
      </p>
      {mb >= 700 && (
        <p role="alert" className="text-destructive">
          Storage has reached 700 MB. Check project usage and backup capacity
          now.
        </p>
      )}
      <p className="text-muted-foreground text-sm">
        Neon Free allows 1 GB and 100 CU-hours per project each month. Check all
        branches, transfer and compute usage in Neon. Compute can suspend when
        the allowance runs out.
      </p>
      <table className="w-full text-left text-sm">
        <thead>
          <tr>
            <th>Table</th>
            <th>Rows including archived records</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(counts).map(([name, count]) => (
            <tr key={name} className="border-t">
              <td className="py-2">{name}</td>
              <td>{count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
