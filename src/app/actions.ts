"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, getProfile, schema } from "@/db";
import { STAGES, FEED_KINDS, type FeedKind, type Stage } from "@/db/schema";
import { aiConfigured, draftAnswers, extractPosting, scoreJobs } from "@/lib/ai";
import { COOKIE, passwordMatches, sessionToken, validSession } from "@/lib/auth";
import { FEEDS, STARTER_SOURCES, parseJobUrl } from "@/lib/feeds";
import { ashby as ashbyFeed } from "@/lib/feeds/ashby";
import { greenhouseOne } from "@/lib/feeds/greenhouse";
import { leverOne } from "@/lib/feeds/lever";
import { jobId, scorePending, syncAll, syncSource, toRow } from "@/lib/sync";
import { htmlToText } from "@/lib/text";

type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };
const today = () => new Date().toISOString().slice(0, 10);
const fail = (e: unknown): { ok: false; error: string } => ({ ok: false, error: e instanceof Error ? e.message : String(e) });

/** Server actions are public endpoints, so each one checks the session itself as well. */
async function guard() {
  const jar = await cookies();
  if (!(await validSession(jar.get(COOKIE)?.value))) throw new Error("Please sign in again.");
}

export async function login(_prev: string | null, form: FormData): Promise<string | null> {
  if (!process.env.APP_PASSWORD) return "Set APP_PASSWORD in your environment first.";
  if (!(await passwordMatches(String(form.get("password") ?? "")))) return "That password didn't match.";
  (await cookies()).set(COOKIE, await sessionToken(), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 60 });
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(COOKIE);
  redirect("/login");
}

export async function setStage(id: string, stage: Stage): Promise<Result> {
  try {
    await guard();
    if (!STAGES.includes(stage)) throw new Error("Unknown stage.");
    const [job] = await db.select({ appliedAt: schema.jobs.appliedAt }).from(schema.jobs).where(eq(schema.jobs.id, id));
    await db
      .update(schema.jobs)
      .set({ stage, stageAt: today(), appliedAt: stage === "applied" && !job?.appliedAt ? today() : job?.appliedAt, updatedAt: new Date() })
      .where(eq(schema.jobs.id, id));
    revalidatePath("/");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function saveNotes(id: string, notes: string): Promise<Result> {
  try {
    await guard();
    await db.update(schema.jobs).set({ notes: notes.slice(0, 8000), updatedAt: new Date() }).where(eq(schema.jobs.id, id));
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function removeJob(id: string): Promise<Result> {
  try {
    await guard();
    await db.delete(schema.jobs).where(eq(schema.jobs.id, id));
    revalidatePath("/");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function rescore(ids: string[] | "all"): Promise<Result<number>> {
  try {
    await guard();
    if (!aiConfigured()) throw new Error("Add ANTHROPIC_API_KEY to use Claude.");
    const p = await getProfile();
    const rows = ids === "all" ? await db.select().from(schema.jobs) : await Promise.all(ids.map(async (id) => (await db.select().from(schema.jobs).where(eq(schema.jobs.id, id)))[0]));
    const todo = rows.filter((j) => j && j.stage !== "passed").slice(0, 120);
    const reads = await scoreJobs(todo, p);
    for (const [id, ai] of reads) await db.update(schema.jobs).set({ ai, updatedAt: new Date() }).where(eq(schema.jobs.id, id));
    revalidatePath("/");
    return { ok: true, data: reads.size };
  } catch (e) {
    return fail(e);
  }
}

export async function draft(id: string): Promise<Result> {
  try {
    await guard();
    if (!aiConfigured()) throw new Error("Add ANTHROPIC_API_KEY to use Claude.");
    const [job] = await db.select().from(schema.jobs).where(eq(schema.jobs.id, id));
    if (!job) throw new Error("That role is gone.");
    const drafts = await draftAnswers(job, await getProfile());
    await db.update(schema.jobs).set({ drafts, updatedAt: new Date() }).where(eq(schema.jobs.id, id));
    revalidatePath("/");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function syncNow(): Promise<Result<{ added: number; scored: number; errors: string[] }>> {
  try {
    await guard();
    const s = await syncAll();
    revalidatePath("/");
    revalidatePath("/sources");
    return { ok: true, data: { added: s.added, scored: s.scored, errors: s.results.filter((r) => r.error).map((r) => `${r.source}: ${r.error}`) } };
  } catch (e) {
    return fail(e);
  }
}

/** Adds one posting by link (supported boards read directly; anything else via its page text) or pasted text. */
export async function addJob(input: { url?: string; text?: string; watch?: boolean }): Promise<Result<string>> {
  try {
    await guard();
    const url = (input.url ?? "").trim();
    const pasted = (input.text ?? "").trim();
    if (url && !/^https:\/\//i.test(url)) throw new Error("Use a full https:// link.");
    const known = url ? parseJobUrl(url) : null;
    let row: ReturnType<typeof toRow> | null = null;

    if (known?.kind === "greenhouse") row = toRow(await greenhouseOne(fetch, known.token, known.id), jobId("greenhouse", known.token, known.id), null);
    else if (known?.kind === "lever") row = toRow(await leverOne(fetch, known.token, known.id), jobId("lever", known.token, known.id), null);
    else if (known?.kind === "ashby") {
      const all = await ashbyFeed.list(known.token, known.token, { wants: () => true, fetch });
      const hit = all.find((j) => j.externalId === known.id);
      if (hit) row = toRow(hit, jobId("ashby", known.token, known.id), null);
    }

    if (!row) {
      if (!aiConfigured()) throw new Error("This board isn't one Fitboard reads directly. Add ANTHROPIC_API_KEY so Claude can read the page.");
      let text = pasted;
      if (!text && url) {
        const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 Fitboard" }, signal: AbortSignal.timeout(20_000) });
        if (!res.ok) throw new Error(`That page answered ${res.status}. Paste the posting text instead.`);
        text = htmlToText(await res.text());
        if (text.length < 400) throw new Error("That page loads its posting with JavaScript. Paste the posting text instead.");
      }
      if (!text) throw new Error("Add a link or paste the posting.");
      const x = await extractPosting(text, url || undefined);
      row = {
        id: `manual:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        company: x.company || "Unknown company",
        title: x.title || "Untitled role",
        location: x.location ?? "",
        workplace: x.workplace ?? "",
        url,
        applyUrl: url,
        posted: x.posted && /^\d{4}-\d{2}-\d{2}$/.test(x.posted) ? x.posted : null,
        salaryMin: x.salaryMin,
        salaryMax: x.salaryMax,
        yearsMin: x.yearsMin,
        sponsorship: x.sponsorship,
        via: url ? new URL(url).hostname.replace(/^www\./, "") : "Pasted",
        description: x.description ?? text.slice(0, 5000),
      };
    }

    if (known && input.watch) {
      const exists = await db.select().from(schema.sources).where(and(eq(schema.sources.kind, known.kind), eq(schema.sources.token, known.token)));
      if (!exists.length) {
        const [s] = await db.insert(schema.sources).values({ kind: known.kind, token: known.token, label: row.company }).returning();
        row.sourceId = s.id;
      } else row.sourceId = exists[0].id;
    }
    await db.insert(schema.jobs).values(row).onConflictDoNothing();
    if (aiConfigured()) {
      const [saved] = await db.select().from(schema.jobs).where(eq(schema.jobs.id, row.id));
      if (saved && !saved.ai) {
        const reads = await scoreJobs([saved], await getProfile());
        const ai = reads.get(saved.id);
        if (ai) await db.update(schema.jobs).set({ ai }).where(eq(schema.jobs.id, saved.id));
      }
    }
    revalidatePath("/");
    return { ok: true, data: row.id };
  } catch (e) {
    return fail(e);
  }
}

export async function saveProfile(form: FormData): Promise<Result> {
  try {
    await guard();
    const s = (k: string) => String(form.get(k) ?? "").trim();
    const n = (k: string) => {
      const v = s(k);
      if (!v) return null;
      const x = Math.round(Number(v));
      return Number.isFinite(x) && x >= 0 ? x : null;
    };
    const values = {
      roles: s("roles"),
      preferredLocations: s("preferredLocations"),
      okLocations: s("okLocations"),
      years: n("years"),
      minPay: n("minPay"),
      needsVisa: form.get("needsVisa") === "on",
      workStyle: ["any", "remote", "hybrid"].includes(s("workStyle")) ? s("workStyle") : "any",
      portfolio: s("portfolio").slice(0, 500),
      resume: s("resume").slice(0, 20000),
      updatedAt: new Date(),
    };
    await getProfile();
    await db.update(schema.profile).set(values).where(eq(schema.profile.id, 1));
    revalidatePath("/");
    revalidatePath("/profile");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function addSource(kind: FeedKind, token: string, label: string): Promise<Result> {
  try {
    await guard();
    if (!FEED_KINDS.includes(kind)) throw new Error("Unknown board type.");
    const t = token.trim().replace(/^https?:\/\/[^/]+\//, "").split(/[/?#]/)[0];
    if (!t && kind !== "hn") throw new Error(`Add the board's token. ${FEEDS[kind].hint}.`);
    const [s] = await db.insert(schema.sources).values({ kind, token: t || "whoishiring", label: label.trim() || t || FEEDS[kind].name }).returning();
    const r = await syncSource(s, await getProfile());
    revalidatePath("/sources");
    revalidatePath("/");
    return r.error ? { ok: false, error: `Added, but the first sync failed: ${r.error}` } : { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function addStarterSources(): Promise<Result> {
  try {
    await guard();
    const have = await db.select().from(schema.sources);
    const fresh = STARTER_SOURCES.filter((s) => !have.some((h) => h.kind === s.kind && h.token === s.token));
    if (fresh.length) await db.insert(schema.sources).values(fresh);
    revalidatePath("/sources");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function toggleSource(id: number, enabled: boolean): Promise<Result> {
  try {
    await guard();
    await db.update(schema.sources).set({ enabled }).where(eq(schema.sources.id, id));
    revalidatePath("/sources");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function removeSource(id: number): Promise<Result> {
  try {
    await guard();
    await db.delete(schema.sources).where(eq(schema.sources.id, id));
    revalidatePath("/sources");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function scoreNew(): Promise<Result<number>> {
  try {
    await guard();
    const n = await scorePending(40);
    revalidatePath("/");
    return { ok: true, data: n };
  } catch (e) {
    return fail(e);
  }
}
