import { drizzle } from "drizzle-orm/postgres-js";
import { eq } from "drizzle-orm";
import postgres from "postgres";
import * as schema from "./schema";

declare global {
  // Reuse one connection pool across hot reloads in dev.
  var __fitboardSql: ReturnType<typeof postgres> | undefined;
}

function client() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.");
  // prepare: false keeps this working behind poolers such as Neon's or PgBouncer.
  globalThis.__fitboardSql ??= postgres(url, { prepare: false, max: 5 });
  return globalThis.__fitboardSql;
}

type DB = ReturnType<typeof drizzle<typeof schema>>;
let instance: DB | undefined;

/** Connects on first use, so importing this file never needs DATABASE_URL (e.g. during `next build`). */
export const db = new Proxy({} as DB, {
  get(_t, prop) {
    instance ??= drizzle(client(), { schema });
    const value = Reflect.get(instance, prop, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

/** The single profile row, created with defaults on first use. */
export async function getProfile(): Promise<schema.Profile> {
  const [row] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
  if (row) return row;
  const [created] = await db.insert(schema.profile).values({ id: 1 }).onConflictDoNothing().returning();
  return created ?? (await db.select().from(schema.profile).where(eq(schema.profile.id, 1)))[0];
}

export { schema };
