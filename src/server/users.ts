"use server";

import { read } from "@/db";
import { and, eq, isNull, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { transaction, sessions, users } from "@/db";
import { requireUser } from "@/lib/auth";
import { hashPassword } from "@/lib/auth/password";
import { passwordError } from "@/lib/auth/policy";
import { writeAuditLog } from "@/lib/audit";
import { loginSchema } from "@/lib/validations/auth";

const id = z.coerce.number().int().positive().max(2147483647);
const role = z.enum(["admin", "staff"]);
const input = z.discriminatedUnion("action", [
  loginSchema.extend({
    action: z.literal("create"),
    displayName: z.string().trim().min(1).max(120),
    role,
  }),
  z.object({ action: z.literal("role_change"), id, role }),
  z.object({ action: z.literal("deactivate"), id }),
  z.object({ action: z.literal("reactivate"), id }),
  z.object({
    action: z.literal("password_reset"),
    id,
    password: z.string().max(256),
  }),
]);
const fields = {
  id: users.id,
  username: users.username,
  displayName: users.displayName,
  role: users.role,
  isActive: users.isActive,
  mustChangePassword: users.mustChangePassword,
};

export async function listUsers() {
  await requireUser("users", true);
  return read((db) => db.select(fields).from(users).orderBy(users.username));
}

export async function manageUserAction(form: FormData) {
  const actor = await requireUser("users");
  if (!(form instanceof FormData)) redirect("/admin/users?error=invalid");
  const parsed = input.safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect("/admin/users?error=invalid");
  const data = parsed.data;
  const result = await transaction(async (tx) => {
    const event = {
      userId: actor.id,
      entityType: "user" as const,
      action: data.action,
    };
    if (data.action === "create") {
      const username = data.username.toLowerCase();
      if (passwordError(username, data.password)) return "password";
      const [after] = await tx
        .insert(users)
        .values({
          username,
          displayName: data.displayName,
          role: data.role,
          passwordHash: await hashPassword(data.password),
          mustChangePassword: true,
        })
        .onConflictDoNothing()
        .returning(fields);
      if (!after) return "duplicate";
      await writeAuditLog(tx, { ...event, entityId: after.id, after });
      return;
    }
    if (data.id === actor.id) return "self";
    // Serialize changes to administrators to protect against concurrent demotions.
    await tx.execute(
      sql`select id from users where role = 'admin' order by id for update`,
    );
    const [admin] = await tx
      .select(fields)
      .from(users)
      .where(eq(users.id, actor.id));
    if (!admin?.isActive || admin.role !== "admin" || admin.mustChangePassword)
      return "invalid";
    const [before] = await tx
      .select(fields)
      .from(users)
      .where(eq(users.id, data.id))
      .for("update");
    if (!before) return "invalid";
    if (
      data.action === "password_reset" &&
      passwordError(before.username, data.password)
    )
      return "password";
    const changes =
      data.action === "password_reset"
        ? {
            passwordHash: await hashPassword(data.password),
            mustChangePassword: true,
          }
        : data.action === "role_change"
          ? { role: data.role }
          : { isActive: data.action === "reactivate" };
    const [after] = await tx
      .update(users)
      .set(changes)
      .where(eq(users.id, data.id))
      .returning(fields);
    if (data.action !== "reactivate") {
      await tx
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(sessions.userId, data.id), isNull(sessions.revokedAt)));
    }
    await writeAuditLog(tx, { ...event, entityId: data.id, before, after });
  });
  redirect(result ? "/admin/users?error=" + result : "/admin/users");
}
