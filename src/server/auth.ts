"use server";

import { and, eq, ne, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { transaction, sessions, users } from "@/db";
import { writeAuditLog } from "@/lib/audit";
import { requireUser, getSession } from "@/lib/auth";
import { signIn, clearCookie } from "@/lib/auth/session";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { passwordError } from "@/lib/auth/policy";
import { loginSchema, type LoginInput } from "@/lib/validations/auth";

export async function loginAction(
  input: LoginInput,
): Promise<{ error?: string }> {
  const parsed = loginSchema.safeParse(input);
  if (parsed.success) {
    const path = await signIn(
      parsed.data.username.toLowerCase(),
      parsed.data.password,
    );
    if (path) redirect(path);
  }
  return { error: "Invalid username or password" };
}

export async function logoutAction() {
  const user = await requireUser("account");
  const session = await getSession();
  if (session)
    await transaction(async (tx) => {
      await tx
        .delete(sessions)
        .where(and(eq(sessions.id, session.id), eq(sessions.userId, user.id)));
      await writeAuditLog(tx, {
        userId: user.id,
        action: "logout",
        entityType: "user",
        entityId: user.id,
      });
    });
  await clearCookie();
  redirect("/login");
}

export async function changePasswordAction(form: FormData) {
  const user = await requireUser("account");
  const session = await getSession();
  if (!(form instanceof FormData)) redirect("/change-password?error=invalid");
  const input = z
    .object({
      current: z.string().min(1).max(256),
      password: z.string().max(256),
    })
    .safeParse(Object.fromEntries(form));
  if (!session || !input.success) redirect("/change-password?error=invalid");
  const { current, password } = input.data;
  if (password === current || passwordError(user.username, password))
    redirect("/change-password?error=weak");
  const changed = await transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(users)
      .where(eq(users.id, user.id))
      .for("update");
    if (!row.isActive || !(await verifyPassword(row.passwordHash, current)))
      return false;
    await tx
      .update(users)
      .set({
        passwordHash: await hashPassword(password),
        mustChangePassword: false,
      })
      .where(eq(users.id, user.id));
    await tx
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(sessions.userId, user.id),
          ne(sessions.id, session.id),
          isNull(sessions.revokedAt),
        ),
      );
    await writeAuditLog(tx, {
      userId: user.id,
      action: "password_change",
      entityType: "user",
      entityId: user.id,
      before: { mustChangePassword: row.mustChangePassword },
      after: { mustChangePassword: false },
    });
    return true;
  });
  redirect(changed ? "/sites" : "/change-password?error=invalid");
}
