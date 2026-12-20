import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z
    .string()
    .url()
    .refine((value) => {
      try {
        const url = new URL(value);
        return (
          ["postgres:", "postgresql:"].includes(url.protocol) &&
          !!url.hostname &&
          url.username === "app_runtime" &&
          !!url.password &&
          url.pathname.length > 1 &&
          (!url.hostname.endsWith(".neon.tech") ||
            url.hostname.split(".")[0].endsWith("-pooler"))
        );
      } catch {
        return false;
      }
    }),
  SESSION_IDLE_MINUTES: z.coerce.number().int().min(1).max(10080).default(120),
  SESSION_ABSOLUTE_HOURS: z.coerce.number().int().min(1).max(720).default(24),
});

export function runtimeEnv(
  source: Record<string, string | undefined> = process.env,
) {
  const result = schema.safeParse(source);
  if (!result.success)
    throw new Error(
      "Missing or invalid environment variables: " +
        [
          ...new Set(result.error.issues.map((issue) => issue.path.join("."))),
        ].join(", "),
    );
  return result.data;
}
