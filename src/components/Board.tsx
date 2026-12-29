"use client";

import Link from "next/link";
import { useMemo, useState, useTransition, useEffect } from "react";
import { useRouter } from "next/navigation";
import type { Stage } from "@/db/schema";
import { dedupeKey, fit, payText } from "@/lib/score";
import { POSTED_WITHIN, postedWithin, STAGE_LABELS, type BoardJob, type BoardProfile, type Within } from "./shared";
import { scoreNew, syncNow } from "@/app/actions";
import { Score } from "./Score";
import { JobDetail } from "./JobDetail";
import { AddJob } from "./AddJob";

export type { BoardJob, BoardProfile };

type Sort = "fit" | "new" | "pay";

export function Board({ jobs: initial, profile, sourceCount, lastSync, aiReady }: { jobs: BoardJob[]; profile: BoardProfile; sourceCount: number; lastSync: string | null; aiReady: boolean }) {
  const router = useRouter();
  const [jobs, setJobs] = useState(initial);
  useEffect(() => setJobs(initial), [initial]);
  const [tab, setTab] = useState<Stage>("inbox");
  const [sel, setSel] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [hideWeak, setHideWeak] = useState(false);
  const [within, setWithin] = useState<Within>("any");
  const [sort, setSort] = useState<Sort>("fit");
  const [adding, setAdding] = useState(false);
  const [status, setStatus] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, start] = useTransition();

  const fits = useMemo(() => new Map(jobs.map((j) => [j.id, fit(j, profile)])), [jobs, profile]);
  const dupes = useMemo(() => {
    const m = new Map<string, number>();
    for (const j of jobs) m.set(dedupeKey(j), (m.get(dedupeKey(j)) ?? 0) + 1);
    return m;
  }, [jobs]);
  const counts = useMemo(() => Object.fromEntries(STAGE_LABELS.map(([s]) => [s, jobs.filter((j) => j.stage === s).length])) as Record<Stage, number>, [jobs]);
  const strong = jobs.filter((j) => j.stage === "inbox" && fits.get(j.id)!.tone === "strong").length;
  const unscored = jobs.filter((j) => !j.ai && !j.closedAt && (j.stage === "inbox" || j.stage === "shortlist")).length;

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = jobs
      .filter((j) => j.stage === tab)
      .filter((j) => !needle || `${j.company} ${j.title} ${j.location}`.toLowerCase().includes(needle))
      .filter((j) => !hideWeak || ["strong", "ok"].includes(fits.get(j.id)!.tone))
      .filter((j) => postedWithin(j, within));
    const by: Record<Sort, (a: BoardJob, b: BoardJob) => number> = {
      fit: (a, b) => fits.get(b.id)!.score - fits.get(a.id)!.score,
      new: (a, b) => String(b.postedAt ?? b.posted ?? b.createdAt).localeCompare(String(a.postedAt ?? a.posted ?? a.createdAt)),
      pay: (a, b) => (b.salaryMax ?? 0) - (a.salaryMax ?? 0),
    };
    return list.sort(by[sort]);
  }, [jobs, tab, q, hideWeak, within, sort, fits]);

  const selected = jobs.find((j) => j.id === sel) ?? null;
  const patch = (id: string, p: Partial<BoardJob>) => setJobs((all) => all.map((j) => (j.id === id ? { ...j, ...p } : j)));

  const run = (label: string, fn: () => Promise<{ ok: boolean; error?: string; data?: unknown }>, done: (d: unknown) => string) =>
    start(async () => {
      setStatus({ text: label });
      const r = await fn();
      setStatus(r.ok ? { text: done(r.data) } : { text: r.error ?? "Something went wrong.", bad: true });
      router.refresh();
    });

  return (
    <main className="mx-auto max-w-[1240px] px-5 pb-24 sm:px-8">
      <section className="grid gap-4 pb-6 pt-8 md:grid-cols-2 md:items-end">
        <div>
          <h1 className="display text-[24px]">Design roles, ranked by fit</h1>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn btn-dark" onClick={() => setAdding(true)}>Add a job</button>
            <button
              className="btn btn-light"
              disabled={busy || !sourceCount}
              onClick={() => run("Checking your boards for new roles…", syncNow, (d) => {
                const r = d as { added: number; scored: number; errors: string[] };
                return `${r.added} new ${r.added === 1 ? "role" : "roles"}${r.errors.length ? ` · ${r.errors.length} ${r.errors.length === 1 ? "board" : "boards"} failed` : ""}`;
              })}
            >
              {busy ? "Working…" : "Sync now"}
            </button>
            {aiReady && unscored > 0 && (
              <button className="btn btn-light" disabled={busy} onClick={() => run(`Claude is reading ${unscored} roles…`, scoreNew, (n) => `Claude read ${n} roles.`)}>
                Ask Claude to read {unscored}
              </button>
            )}
          </div>
        </div>
        <div className="text-[15px] text-mute">
          <p>
            <span className="text-ink">{jobs.length}</span> roles from {sourceCount} {sourceCount === 1 ? "board" : "boards"} · <span className="text-ink">{strong}</span> strong fits waiting · <span className="text-ink">{counts.applied + counts.interview}</span> applied.
          </p>
          <p className="mt-1 text-[14px]">
            {lastSync ? `Last synced ${new Date(lastSync).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}. Syncs daily.` : sourceCount ? "Not synced yet." : <>No boards yet. <Link className="underline" href="/sources">Add the starter list</Link>.</>}
            {profile.years == null && <> <Link className="underline" href="/profile">Add your years and salary floor</Link> for a sharper score.</>}
            
          </p>
        </div>
      </section>

      {status && (
        <p role="status" className={`mb-4 flex items-center gap-2 text-[14px] ${status.bad ? "text-bad" : "text-mute"}`}>
          <span className={`dot ${busy ? "animate-pulse" : ""}`} data-s={status.bad ? "fail" : busy ? "warn" : "pass"} />
          {status.text}
        </p>
      )}

      <div className="seg" role="tablist" aria-label="Pipeline stages">
        {STAGE_LABELS.map(([s, label]) => (
          <button key={s} role="tab" aria-pressed={tab === s} aria-selected={tab === s} onClick={() => { setTab(s); if (selected?.stage !== s) setSel(null); }}>
            {label} <span className="count">{counts[s]}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 py-4">
        <input className="field min-w-[220px] flex-1" type="search" placeholder="Search company, title or city" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search roles" />
        <label className="flex h-11 items-center gap-2 text-[14px] text-mute">
          <input type="checkbox" className="h-4 w-4 accent-black" checked={hideWeak} onChange={(e) => setHideWeak(e.target.checked)} /> Hide weak fits
        </label>
        <select className="field w-auto pr-8 text-[14px]" value={within} onChange={(e) => setWithin(e.target.value as Within)} aria-label="Posted">
          <option value="any">Posted any time</option>
          {POSTED_WITHIN.map(([v, , label]) => <option key={v} value={v}>{label}</option>)}
        </select>
        <select className="field w-auto pr-8 text-[14px]" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort">
          <option value="fit">Best fit first</option>
          <option value="new">Newest first</option>
          <option value="pay">Highest pay first</option>
        </select>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <ol className="grid content-start gap-2" aria-label="Roles">
          {rows.length === 0 && (
            <li className="rounded-[8px] bg-panel px-6 py-12 text-center text-mute">
              {jobs.length ? (q || hideWeak || within !== "any" ? "Nothing matches these filters." : "Nothing in this stage yet.") : "Your board is empty. Add boards on the Sources page, then Sync now."}
            </li>
          )}
          {rows.map((j) => {
            const f = fits.get(j.id)!;
            const flags = f.checks.filter((c) => c.state === "fail" || c.state === "warn").slice(0, 3);
            return (
              <li key={j.id}>
                <button
                  onClick={() => setSel(j.id)}
                  className={`grid w-full grid-cols-[44px_minmax(0,1fr)_auto] items-start gap-x-4 rounded-[8px] p-4 text-left transition ${sel === j.id ? "shadow-[var(--shadow-lift)]" : "hover:bg-panel"}`}
                >
                  <Score score={f.score} tone={f.tone} />
                  <span className="grid gap-0.5">
                    <span className="text-[15.5px] font-medium leading-snug">{j.title}</span>
                    <span className="text-[13.5px] text-mute">{j.company} · {j.location || "Location not stated"}</span>
                    <span className="mt-1.5 flex flex-wrap gap-1.5">
                      {flags.map((c) => <span key={c.key} className={`chip ${c.state === "fail" ? "chip-bad" : ""}`}>{c.short ?? c.label}</span>)}
                      {(dupes.get(dedupeKey(j)) ?? 0) > 1 && <span className="chip">Possible duplicate</span>}
                      
                    </span>
                  </span>
                  <span className="pt-0.5 text-[13.5px] font-medium tabular-nums">{payText(j)}</span>
                </button>
              </li>
            );
          })}
        </ol>

        <aside className={`${selected ? "fixed inset-0 z-40 overflow-y-auto bg-canvas p-5 lg:static lg:z-auto lg:overflow-visible lg:bg-transparent lg:p-0" : "hidden lg:block"}`}>
          <div className="lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
            {selected ? (
              <JobDetail key={selected.id} job={selected} fit={fits.get(selected.id)!} aiReady={aiReady} hasResume={profile.hasResume} onBack={() => setSel(null)} onPatch={(p) => patch(selected.id, p)} onRemoved={() => { setJobs((all) => all.filter((x) => x.id !== selected.id)); setSel(null); }} />
            ) : (
              <div className="grid place-items-center rounded-[8px] bg-panel px-8 py-20 text-center text-mute">
                Pick a role to see exactly why it scored the way it did.
              </div>
            )}
          </div>
        </aside>
      </div>

      {adding && <AddJob onClose={() => setAdding(false)} onAdded={(id) => { setAdding(false); setTab("inbox"); setSel(id); router.refresh(); }} />}
    </main>
  );
}
