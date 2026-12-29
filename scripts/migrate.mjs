// Applies the SQL migrations in ./drizzle. Runs before every Vercel build (see "vercel-build").
import { config } from "dotenv";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

// Locally the settings are in .env.local, as in the README. On Vercel they are already set.
config({ path: [".env.local", ".env"], quiet: true });

const url = process.env.DATABASE_URL;
if (!url) {
  console.warn("DATABASE_URL is not set, so no migrations were run.");
  process.exit(0);
}
const sql = postgres(url, { max: 1, prepare: false });
try {
  await migrate(drizzle(sql), { migrationsFolder: "./drizzle" });
  console.log("Database is up to date.");
} finally {
  await sql.end();
}
