"use server";

import { redirect } from "next/navigation";
import {
  authenticateUser,
  createSession,
  deleteCurrentSession,
} from "@/lib/auth";
import { loginSchema, type LoginInput } from "@/lib/validations/auth";

export interface LoginActionResult {
  error?: string;
}

export async function loginAction(
  input: LoginInput
): Promise<LoginActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return { error: "Please enter both username and password." };
  }

  const user = await authenticateUser(
    parsed.data.username,
    parsed.data.password
  );

  if (!user) {
    // Intentionally generic so attackers cannot tell whether username or password failed.
    return { error: "Invalid username or password." };
  }

  await createSession(user.id);
  redirect("/sites");
}

export async function logoutAction(): Promise<void> {
  await deleteCurrentSession();
  redirect("/login");
}
