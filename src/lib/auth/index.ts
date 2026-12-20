import "server-only";
import { cookies } from "next/headers";
import { forbidden, redirect, unauthorized } from "next/navigation";
import { clearCookie, cookieName, getSession } from "./session";
export { getSession };
export type { AuthUser } from "@/lib/permissions";

export async function requireUser(permission: "account" | "read" | "admin", page = false) {
  const session = await getSession();
  if (!session) {
    if (page) redirect((await cookies()).has(cookieName) ? "/api/session/expired" : "/login");
    if ((await cookies()).has(cookieName)) await clearCookie();
    unauthorized();
  }
  const { user } = session;
  if (user.mustChangePassword && permission !== "account") {
    if (page) redirect("/change-password");
    forbidden();
  }
  if (permission === "admin" && user.role !== "admin") forbidden();
  return user;
}

export const requireAuth = () => requireUser("read", true);
export const requireActionUser = () => requireUser("read");
export const requireAdminUser = () => requireUser("admin");
