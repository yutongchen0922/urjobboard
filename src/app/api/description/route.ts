import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { COOKIE, validSession } from "@/lib/auth";

/** One job's description. A route and not a server action, because actions wait for each other and a sync takes a minute. */
export async function GET(req: Request) {
  if (!(await validSession((await cookies()).get(COOKIE)?.value))) return new Response("Please sign in again.", { status: 401 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const [job] = await db.select({ description: schema.jobs.description }).from(schema.jobs).where(eq(schema.jobs.id, id));
  return job ? Response.json({ description: job.description }) : new Response("Not found", { status: 404 });
}
