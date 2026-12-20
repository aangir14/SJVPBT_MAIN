import "server-only";
import { allowed, type Permission } from "../permissions";
import { cookies } from "next/headers";
import { forbidden, redirect, unauthorized } from "next/navigation";
import { clearCookie, cookieName, getSession } from "./session";
export { getSession };
export type { AuthUser } from "@/lib/permissions";

export async function requireUser(permission: Permission, page = false) {
  const session = await getSession();
  if (!session) {
    if (page)
      redirect(
        (await cookies()).has(cookieName) ? "/api/session/expired" : "/login",
      );
    if ((await cookies()).has(cookieName)) await clearCookie();
    unauthorized();
  }
  const { user } = session;
  if (user.mustChangePassword && permission !== "account") {
    if (page) redirect("/change-password");
    forbidden();
  }
  if (!allowed(user.role, permission)) forbidden();
  return user;
}
