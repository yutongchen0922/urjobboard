import { and, eq, inArray, isNull, notInArray, sql } from "drizzle-orm";
import { db, getProfile, schema } from "@/db";
import type { NewJob, Profile, Source } from "@/db/schema";
import { aiConfigured, scoreJobs } from "./ai";
import { FEEDS, type FeedJob } from "./feeds";
import { dedupeKey, isPhysicalDesign, looksLikeDesignRole, titleMatches } from "./score";

const today = () => new Date().toISOString().slice(0, 10);
const wantsFor = (p: Profile) => (title: string) => titleMatches(title, p.roles) || looksLikeDesignRole(title);

export const jobId = (kind: string, token: string, externalId: string) => `${kind}:${token.toLowerCase()}:${externalId}`;

/** Boards sometimes send pay with cents; the database keeps whole dollars. */
const whole = (n: number | null) => (n == null ? null : Math.round(n));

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
    postedAt: f.postedAt,
    salaryMin: whole(f.salaryMin),
    salaryMax: whole(f.salaryMax),
    yearsMin: whole(f.yearsMin),
    sponsorship: f.sponsorship,
    via: f.via,
    description: f.description,
  };
}

type Listed = { found: FeedJob[]; partial: boolean };

async function readBoard(source: Source, p: Profile): Promise<Listed> {
  let partial = false;
  const list = await FEEDS[source.kind].list(source.token, source.label, { wants: wantsFor(p), fetch, partial: () => (partial = true) });
  // Kept if it's a kind of design the person asked for by name, such as "Industrial Designer".
  const asked = p.roles.split(/[,\n]/).filter((r) => isPhysicalDesign(r, "")).join(",");
  const found = list.filter((f) => !isPhysicalDesign(f.title, f.description) || (asked && titleMatches(f.title, asked)));
  return { found, partial };
}

/** Pulls one board, upserts matching roles, and marks roles that vanished from it as taken down. */
export async function syncSource(source: Source, p: Profile, listed = readBoard(source, p)): Promise<{ found: number; added: number; error?: string }> {
  const feed = FEEDS[source.kind];
  try {
    const { found, partial } = await listed;
    const byId = new Map(found.map((f) => {
      const id = f.known ? jobId(f.known.kind, f.known.token, f.known.id) : jobId(source.kind, source.token, f.externalId);
      return [id, toRow(f, id, source.id)];
    }));
    const existing = new Map((await db.select({ id: schema.jobs.id, sourceId: schema.jobs.sourceId, company: schema.jobs.company, title: schema.jobs.title, closedAt: schema.jobs.closedAt }).from(schema.jobs)).map((r) => [r.id, r]));
    // Multi-company boards repost roles we may already have from a better source. Those stay as they are.
    if (feed.many) {
      const theirs = [...existing.values()].filter((r) => r.sourceId !== source.id && r.sourceId != null && !r.closedAt);
      const keys = new Set(theirs.map(dedupeKey));
      // Some boards reuse the original posting's long id, which survives a different spelling of the company.
      const tail = (id: string) => id.split(":").pop()!;
      const tails = new Set(theirs.map((r) => tail(r.id)).filter((t) => t.length > 30));
      for (const [id, row] of byId) {
        const mine = existing.get(id)?.sourceId === source.id;
        if (!mine && (theirs.some((r) => r.id === id) || tails.has(tail(id)) || keys.has(dedupeKey(row)))) byId.delete(id);
      }
    }
    const rows = [...byId.values()];
    const ids = [...byId.keys()];
    for (let i = 0; i < rows.length; i += 200) {
      await db
        .insert(schema.jobs)
        .values(rows.slice(i, i + 200))
        .onConflictDoUpdate({
          target: schema.jobs.id,
          // Refresh the posting's facts, never the person's own fields (stage, notes, Claude's read, drafts).
          set: {
            sourceId: sql`coalesce(${schema.jobs.sourceId}, excluded.source_id)`,
            company: sql`excluded.company`,
            title: sql`excluded.title`,
            location: sql`excluded.location`,
            workplace: sql`excluded.workplace`,
            url: sql`excluded.url`,
            applyUrl: sql`excluded.apply_url`,
            posted: sql`coalesce(excluded.posted, ${schema.jobs.posted})`,
            postedAt: sql`coalesce(excluded.posted_at, ${schema.jobs.postedAt})`,
            salaryMin: sql`coalesce(excluded.salary_min, ${schema.jobs.salaryMin})`,
            salaryMax: sql`coalesce(excluded.salary_max, ${schema.jobs.salaryMax})`,
            yearsMin: sql`coalesce(excluded.years_min, ${schema.jobs.yearsMin})`,
            sponsorship: sql`coalesce(excluded.sponsorship, ${schema.jobs.sponsorship})`,
            description: sql`coalesce(nullif(excluded.description, ''), ${schema.jobs.description})`,
            closedAt: sql`null`,
            updatedAt: sql`now()`,
          },
        });
    }
    // Anything from this board that is no longer listed gets flagged, so stale roles stop looking open.
    if (!partial)
      await db
        .update(schema.jobs)
        .set({ closedAt: today() })
        .where(and(eq(schema.jobs.sourceId, source.id), isNull(schema.jobs.closedAt), ids.length ? notInArray(schema.jobs.id, ids) : sql`true`));
    await db.update(schema.sources).set({ lastSyncAt: new Date(), lastCount: rows.length, lastError: null }).where(eq(schema.sources.id, source.id));
    return { found: rows.length, added: ids.filter((id) => !existing.has(id)).length };
  } catch (e) {
    // A failed save wraps the useful message in the whole query, so show the cause.
    const cause = e instanceof Error && e.cause instanceof Error ? e.cause : e;
    const error = cause instanceof Error ? cause.message : String(cause);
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
  const sources = await db.select().from(schema.sources).where(eq(schema.sources.enabled, true));
  const results: { source: string; found: number; added: number; error?: string }[] = [];
  const run = async (s: Source, listed?: Promise<Listed>) => ({ source: s.label, ...(await syncSource(s, p, listed)) });
  // A few boards at a time keeps us polite and inside serverless time limits.
  const single = sources.filter((s) => !FEEDS[s.kind].many);
  for (let i = 0; i < single.length; i += 4) results.push(...(await Promise.all(single.slice(i, i + 4).map((s) => run(s)))));
  // Boards covering many companies make several requests each, so they are read one by one, with slow ones alongside.
  // They are always saved in order, so reposts are skipped reliably.
  const order = Object.keys(FEEDS);
  const many = sources.filter((s) => FEEDS[s.kind].many).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  let last: Promise<unknown> = Promise.resolve();
  const lists = many.map((s) => {
    const list = FEEDS[s.kind].slow ? readBoard(s, p) : last.then(() => readBoard(s, p));
    // syncSource reports a failure; this only keeps the next board going.
    const settled = list.catch(() => null);
    if (!FEEDS[s.kind].slow) last = settled;
    return list;
  });
  for (const [i, s] of many.entries()) results.push(await run(s, lists[i]));
  const cap = Number(process.env.MAX_AI_SCORES_PER_SYNC || 0);
  let scored = 0;
  try {
    scored = await scorePending(Number.isFinite(cap) ? cap : 0, p);
  } catch (e) {
    results.push({ source: "Claude scoring", found: 0, added: 0, error: e instanceof Error ? e.message : String(e) });
  }
  return { results, scored, added: results.reduce((a, r) => a + r.added, 0) };
}
