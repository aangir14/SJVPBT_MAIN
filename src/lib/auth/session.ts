import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { APP_CONFIG } from "@/config/app";
import { db, sessions, users } from "@/db";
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
 */
export async function getSessionUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(APP_CONFIG.sessionCookieName)?.value;
  if (!rawToken) {
    return null;
  }

  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();

  const [row] = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      role: users.role,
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

  return row ?? null;
}

/**
 * Deletes the current session row from Postgres and clears the cookie.
 */
export async function deleteCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(APP_CONFIG.sessionCookieName)?.value;

  if (rawToken) {
    const tokenHash = hashSessionToken(rawToken);
    await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
  }

  cookieStore.delete(APP_CONFIG.sessionCookieName);
}
