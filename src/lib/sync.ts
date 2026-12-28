import { and, eq, inArray, isNull, notInArray, sql } from "drizzle-orm";
import { db, getProfile, schema } from "@/db";
import type { NewJob, Profile, Source } from "@/db/schema";
import { aiConfigured, scoreJobs } from "./ai";
import { FEEDS, type FeedJob } from "./feeds";
import { looksLikeDesignRole, titleMatches } from "./score";

const today = () => new Date().toISOString().slice(0, 10);
const wantsFor = (p: Profile) => (title: string) => titleMatches(title, p.roles) || looksLikeDesignRole(title);

export const jobId = (kind: string, token: string, externalId: string) => `${kind}:${token.toLowerCase()}:${externalId}`;

export function toRow(f: FeedJob, id: string, sourceId: number | null): NewJob {
  return {
    id,
    sourceId,
    company: f.company,
    title: f.title,
    location: f.location,
    workplace: f.workplace,
    url: f.url,
    applyUrl: f.applyUrl,
    posted: f.posted,
    salaryMin: f.salaryMin,
    salaryMax: f.salaryMax,
    yearsMin: f.yearsMin,
    sponsorship: f.sponsorship,
    via: f.via,
    description: f.description,
  };
}

/** Pulls one board, upserts matching roles, and marks roles that vanished from it as taken down. */
export async function syncSource(source: Source, p: Profile): Promise<{ found: number; added: number; error?: string }> {
  const feed = FEEDS[source.kind];
  try {
    const found = await feed.list(source.token, source.label, { wants: wantsFor(p), fetch });
    const rows = found.map((f) => toRow(f, jobId(source.kind, source.token, f.externalId), source.id));
    const ids = rows.map((r) => r.id);
    const existing = ids.length ? (await db.select({ id: schema.jobs.id }).from(schema.jobs).where(inArray(schema.jobs.id, ids))).map((r) => r.id) : [];
    if (rows.length) {
      await db
        .insert(schema.jobs)
        .values(rows)
        .onConflictDoUpdate({
          target: schema.jobs.id,
          // Refresh the posting's facts, never the person's own fields (stage, notes, Claude's read, drafts).
          set: {
            company: sql`excluded.company`,
            title: sql`excluded.title`,
            location: sql`excluded.location`,
            workplace: sql`excluded.workplace`,
            url: sql`excluded.url`,
            applyUrl: sql`excluded.apply_url`,
            posted: sql`coalesce(excluded.posted, ${schema.jobs.posted})`,
            salaryMin: sql`coalesce(excluded.salary_min, ${schema.jobs.salaryMin})`,
            salaryMax: sql`coalesce(excluded.salary_max, ${schema.jobs.salaryMax})`,
            yearsMin: sql`coalesce(excluded.years_min, ${schema.jobs.yearsMin})`,
            sponsorship: sql`coalesce(excluded.sponsorship, ${schema.jobs.sponsorship})`,
            description: sql`excluded.description`,
            closedAt: sql`null`,
            updatedAt: sql`now()`,
          },
        });
    }
    // Anything from this board that is no longer listed gets flagged, so stale roles stop looking open.
    await db
      .update(schema.jobs)
      .set({ closedAt: today() })
      .where(and(eq(schema.jobs.sourceId, source.id), isNull(schema.jobs.closedAt), ids.length ? notInArray(schema.jobs.id, ids) : sql`true`));
    await db.update(schema.sources).set({ lastSyncAt: new Date(), lastCount: rows.length, lastError: null }).where(eq(schema.sources.id, source.id));
    return { found: rows.length, added: rows.length - existing.length };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await db.update(schema.sources).set({ lastSyncAt: new Date(), lastError: error.slice(0, 300) }).where(eq(schema.sources.id, source.id));
    return { found: 0, added: 0, error };
  }
}

/** Has Claude read roles it hasn't scored yet, newest first, up to a cap per run. */
export async function scorePending(limit: number, p?: Profile) {
  if (!aiConfigured() || limit <= 0) return 0;
  const profile = p ?? (await getProfile());
  const pending = await db
    .select()
    .from(schema.jobs)
    .where(and(isNull(schema.jobs.ai), isNull(schema.jobs.closedAt), inArray(schema.jobs.stage, ["inbox", "shortlist"])))
    .orderBy(sql`${schema.jobs.posted} desc nulls last`)
    .limit(limit);
  if (!pending.length) return 0;
  const reads = await scoreJobs(pending, profile);
  for (const [id, ai] of reads) await db.update(schema.jobs).set({ ai, updatedAt: new Date() }).where(eq(schema.jobs.id, id));
  return reads.size;
}

export async function syncAll() {
  const p = await getProfile();
  const all = await db.select().from(schema.sources).where(eq(schema.sources.enabled, true));
  const results: { source: string; found: number; added: number; error?: string }[] = [];
  // A few boards at a time keeps us polite and inside serverless time limits.
  for (let i = 0; i < all.length; i += 4) {
    const batch = await Promise.all(all.slice(i, i + 4).map(async (s) => ({ source: s.label, ...(await syncSource(s, p)) })));
    results.push(...batch);
  }
  const cap = Number(process.env.MAX_AI_SCORES_PER_SYNC ?? 25);
  let scored = 0;
  try {
    scored = await scorePending(Number.isFinite(cap) ? cap : 25, p);
  } catch (e) {
    results.push({ source: "Claude scoring", found: 0, added: 0, error: e instanceof Error ? e.message : String(e) });
  }
  return { results, scored, added: results.reduce((a, r) => a + r.added, 0) };
}
