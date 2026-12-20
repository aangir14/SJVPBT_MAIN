import "server-only";
import { read } from "@/db";
import { createHash, randomBytes } from "node:crypto";
import { runtimeEnv } from "../env";
import { cache } from "react";
import { and, eq, isNull, lt, sql, or } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { transaction, loginAttempts, sessions, users } from "@/db";
import { writeAuditLog } from "../audit";
import { failedAttempt, sessionValid } from "./policy";
import { verifyPassword } from "./password";

const production = process.env.NODE_ENV === "production";
export const cookieName = production ? "__Host-sid" : "sid";
const options = {
  httpOnly: true,
  secure: production,
  sameSite: "lax",
  path: "/",
} as const;
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const dummy =
  "$argon2id$v=19$m=19456,t=2,p=1$Y05NZZsYmN+FtfZpQBlJ1A$CLD14vX+KClCVtPscuSw+7onlmWEMIEOCjdCAOjpQv8";

export async function clearCookie() {
  (await cookies()).set(cookieName, "", { ...options, maxAge: 0 });
}

// React deduplicates within one render only. No cross-request session cache.
export const getSession = cache(async () => {
  const { SESSION_IDLE_MINUTES: idle } = runtimeEnv();
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[\w-]{43}$/.test(token)) return null;
  const [row] = await read((db) =>
    db
      .select({
        id: sessions.id,
        revokedAt: sessions.revokedAt,
        lastSeenAt: sessions.lastSeenAt,
        absoluteExpiresAt: sessions.absoluteExpiresAt,
        isActive: users.isActive,
        user: {
          id: users.id,
          role: users.role,
          username: users.username,
          displayName: users.displayName,
          mustChangePassword: users.mustChangePassword,
        },
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(eq(sessions.tokenHash, digest(token))),
  );
  const now = Date.now();
  if (!row || !sessionValid(row, now, idle)) return null;
  if (now - row.lastSeenAt.getTime() >= 60_000) {
    await transaction((tx) =>
      tx
        .update(sessions)
        .set({ lastSeenAt: new Date(now) })
        .where(
          and(
            eq(sessions.id, row.id),
            eq(sessions.lastSeenAt, row.lastSeenAt),
            isNull(sessions.revokedAt),
          ),
        ),
    );
  }
  return { id: row.id, user: row.user };
});

export async function signIn(username: string, password: string) {
  const { SESSION_IDLE_MINUTES: idle, SESSION_ABSOLUTE_HOURS: absolute } =
    runtimeEnv();
  const token = randomBytes(32).toString("base64url");
  const old = (await cookies()).get(cookieName)?.value;
  const h = await headers();
  const result = await transaction(async (tx) => {
    await tx.insert(loginAttempts).values({ username }).onConflictDoNothing();
    const match = eq(loginAttempts.username, username);
    const [attempt] = await tx
      .select()
      .from(loginAttempts)
      .where(match)
      .for("update");
    const [user] = await tx
      .select()
      .from(users)
      .where(sql`lower(${users.username}) = ${username}`)
      .for("update");
    const now = new Date();
    const actor = {
      userId: user?.id ?? null,
      entityId: user?.id ?? 0,
      entityType: "user" as const,
    };
    const locked = attempt.lockedUntil && attempt.lockedUntil > now;
    if (
      locked ||
      !(await verifyPassword(user?.passwordHash ?? dummy, password)) ||
      !user?.isActive
    ) {
      if (!locked) {
        const next = failedAttempt(attempt.failures, +now);
        await tx
          .update(loginAttempts)
          .set({ ...next, attemptedAt: now })
          .where(match);
        if (next.lockedUntil)
          await writeAuditLog(tx, {
            ...actor,
            action: "lockout",
            after: { username, until: next.lockedUntil },
          });
      }
      await writeAuditLog(tx, {
        ...actor,
        action: "login_failure",
        after: { username, locked: !!locked },
      });
      return null;
    }
    const weekAgo = new Date(+now - 7 * 86400000);
    await tx
      .delete(sessions)
      .where(
        or(
          old ? eq(sessions.tokenHash, digest(old)) : undefined,
          lt(sessions.absoluteExpiresAt, weekAgo),
          lt(sessions.revokedAt, weekAgo),
          lt(sessions.lastSeenAt, new Date(+weekAgo - idle * 60000)),
        ),
      );
    await tx
      .update(loginAttempts)
      .set({ failures: [], lockedUntil: null, attemptedAt: now })
      .where(match);
    await tx
      .delete(loginAttempts)
      .where(lt(loginAttempts.attemptedAt, new Date(+now - 30 * 86400000)));
    await tx.insert(sessions).values({
      userId: user.id,
      tokenHash: digest(token),
      lastSeenAt: now,
      createdAt: now,
      absoluteExpiresAt: new Date(+now + absolute * 3600000),
      ip: h.get("x-forwarded-for")?.split(",")[0].trim().slice(0, 64),
      userAgent: h.get("user-agent")?.slice(0, 512),
    });
    await writeAuditLog(tx, { ...actor, action: "login_success" });
    return user.mustChangePassword ? "/change-password" : "/sites";
  });
  if (result) (await cookies()).set(cookieName, token, options);
  return result;
}
