import { readFile } from "node:fs/promises";
import { Client } from "pg";
import { ownerUrl } from "./owner";

async function grants() {
  const client = new Client({ connectionString: ownerUrl().toString() });
  try {
    await client.connect();
    await client.query(await readFile("scripts/apply-grants.sql", "utf8"));
    console.log("Database grants applied.");
  } finally {
    await client.end();
  }
}

grants().catch(() => {
  console.error(
    "Grants failed. Check the direct owner URL and create roles with drizzle/roles.sql.",
  );
  process.exitCode = 1;
});
