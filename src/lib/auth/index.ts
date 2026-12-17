import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { dbRead, users } from "@/db";
import { isAdmin, type AuthUser } from "@/lib/permissions";
import { hashPassword, verifyPassword } from "./password";
import {
  createSession,
  deleteCurrentSession,
  getSessionUser,
} from "./session";

export {
  createSession,
  deleteCurrentSession,
  getSessionUser,
  hashPassword,
  verifyPassword,
};
export type { AuthUser };

/**
 * Verifies username + password against active users.
 * Returns the safe AuthUser on success, or null on failure (never reveals which field failed).
 */
export async function authenticateUser(
  username: string,
  password: string
): Promise<AuthUser | null> {
  // TODO: Add per-IP / per-username rate limiting or progressive delay before production hardening.
  const normalizedUsername = username.trim().toLowerCase();
  if (!normalizedUsername || !password) {
    return null;
  }

  const [user] = await dbRead
    .select({
      id: users.id,
      username: users.username,
      passwordHash: users.passwordHash,
      displayName: users.displayName,
      role: users.role,
      isActive: users.isActive,
    })
    .from(users)
    .where(
      and(eq(users.username, normalizedUsername), eq(users.isActive, true))
    )
    .limit(1);

  if (!user) {
    return null;
  }

  const passwordValid = await verifyPassword(user.passwordHash, password);
  if (!passwordValid) {
    return null;
  }

  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
  };
}

/**
 * Ensures the request has a valid session; otherwise redirects to `/login`.
 * Use in protected Server Components and layouts.
 */
export async function requireAuth(): Promise<AuthUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

/**
 * Ensures the caller is authenticated in a Server Action (throws instead of redirecting).
 */
export async function requireActionUser(): Promise<AuthUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new Error("Authentication required. Please log in again.");
  }
  return user;
}

/**
 * Ensures the caller is an authenticated admin in a Server Action.
 */
export async function requireAdminUser(): Promise<AuthUser> {
  const user = await requireActionUser();
  if (!isAdmin(user)) {
    throw new Error("Admin permission is required for this action.");
  }
  return user;
}
