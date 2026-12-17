import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { and, eq, gt } from "drizzle-orm";
import { unstable_cache, updateTag } from "next/cache";
import { cookies } from "next/headers";
import { APP_CONFIG } from "@/config/app";
import { db, dbRead, sessions, users } from "@/db";
import { CACHE_TAGS, SESSION_CACHE_TTL_SECONDS } from "@/lib/cache";
import type { AuthUser } from "@/lib/permissions";

/**
 * Generates a cryptographically random 256-bit token (64 hex characters).
 * Only the SHA-256 hash of this token is stored in the database.
 */
function generateSessionToken(): string {
  return randomBytes(32).toString("hex");
}

function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function getSessionExpiry(): Date {
  const expires = new Date();
  expires.setDate(expires.getDate() + APP_CONFIG.sessionDurationDays);
  return expires;
}

interface CachedSessionRecord {
  user: AuthUser;
  expiresAtMs: number;
}

async function fetchSessionRecord(
  tokenHash: string
): Promise<CachedSessionRecord | null> {
  return unstable_cache(
    async (): Promise<CachedSessionRecord | null> => {
      const now = new Date();
      const [row] = await dbRead
        .select({
          id: users.id,
          username: users.username,
          displayName: users.displayName,
          role: users.role,
          expiresAt: sessions.expiresAt,
        })
        .from(sessions)
        .innerJoin(users, eq(sessions.userId, users.id))
        .where(
          and(
            eq(sessions.tokenHash, tokenHash),
            gt(sessions.expiresAt, now),
            eq(users.isActive, true)
          )
        )
        .limit(1);

      if (!row) {
        return null;
      }

      return {
        user: {
          id: row.id,
          username: row.username,
          displayName: row.displayName,
          role: row.role,
        },
        expiresAtMs: row.expiresAt.getTime(),
      };
    },
    ["session-user", tokenHash],
    {
      revalidate: SESSION_CACHE_TTL_SECONDS,
      tags: [CACHE_TAGS.session(tokenHash)],
    }
  )();
}

/**
 * Creates a persistent session in Postgres and writes the raw token to an httpOnly cookie.
 */
export async function createSession(userId: number): Promise<void> {
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = getSessionExpiry();

  await db.insert(sessions).values({
    userId,
    tokenHash,
    expiresAt,
  });

  const cookieStore = await cookies();
  cookieStore.set(APP_CONFIG.sessionCookieName, rawToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

/**
 * Reads the session cookie and returns the authenticated active user, or null.
 * Wrapped in React `cache()` so multiple calls in the same request (layout + page + queries)
 * only execute once, and backed by a 60s Data Cache to avoid hitting Neon on every click.
 */
export const getSessionUser = cache(async (): Promise<AuthUser | null> => {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(APP_CONFIG.sessionCookieName)?.value;
  if (!rawToken) {
    return null;
  }

  const tokenHash = hashSessionToken(rawToken);
  const record = await fetchSessionRecord(tokenHash);
  if (!record || record.expiresAtMs <= Date.now()) {
    return null;
  }

  return record.user;
});

/**
 * Deletes the current session row from Postgres, invalidates its cache tag, and clears the cookie.
 */
export async function deleteCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(APP_CONFIG.sessionCookieName)?.value;

  if (rawToken) {
    const tokenHash = hashSessionToken(rawToken);
    await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
    try {
      updateTag(CACHE_TAGS.session(tokenHash));
    } catch {
      // Safe no-op if called outside a Server Action context.
    }
  }

  cookieStore.delete(APP_CONFIG.sessionCookieName);
}
