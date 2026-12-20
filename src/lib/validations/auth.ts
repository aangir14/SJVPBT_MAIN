import { z } from "zod";

export const loginSchema = z.object({
  username: z
    .string()
    .trim()
    .max(64)
    .regex(/^[A-Za-z0-9_.-]+$/, "Invalid username or password")
    .min(1, "Please enter your username."),
  password: z.string().max(256).min(1, "Please enter your password."),
});

export type LoginInput = z.infer<typeof loginSchema>;
