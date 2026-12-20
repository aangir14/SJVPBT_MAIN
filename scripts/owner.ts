import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ path: [".env.local", ".env"], quiet: true });

export function ownerUrl() {
  const parsed = z.url().safeParse(process.env.DATABASE_URL_UNPOOLED);
  if (!parsed.success) throw new Error("DATABASE_URL_UNPOOLED is required.");
  const url = new URL(parsed.data);
  if (
    !/^postgres(ql)?:$/.test(url.protocol) ||
    !url.hostname ||
    !url.password ||
    !url.username ||
    /-pooler\./.test(url.hostname) ||
    ["app_runtime", "backup_reader"].includes(decodeURIComponent(url.username))
  ) {
    throw new Error("Use a direct PostgreSQL owner URL.");
  }
  url.search = "?sslmode=verify-full";
  return url;
}
