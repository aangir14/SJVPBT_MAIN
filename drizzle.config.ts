import { defineConfig } from "drizzle-kit";
import { ownerUrl } from "./scripts/owner";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  ...(process.argv.includes("generate")
    ? {}
    : { dbCredentials: { url: ownerUrl().toString() } }),
});
