"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Stage } from "@/db/schema";
import { payText, type Fit } from "@/lib/score";
import { draft, removeJob, rescore, saveNotes, setStage } from "@/app/actions";
import { Score } from "./Score";
import { STAGE_LABELS, type BoardJob } from "./shared";

const safe = (u: string) => (/^https:\/\//i.test(u) ? u : "");

export function JobDetail({ job, fit, aiReady, hasResume, onBack, onPatch, onRemoved }: {
  job: BoardJob; fit: Fit; aiReady: boolean; hasResume: boolean;
  onBack: () => void; onPatch: (p: Partial<BoardJob>) => void; onRemoved: () => void;
}) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [notes, setNotes] = useState(job.notes);
  const [armed, setArmed] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [description, setDescription] = useState<string | null>(null);
  useEffect(() => {
    let open = true;
    fetch(`/api/description?id=${encodeURIComponent(job.id)}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ description: string }>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => d.description, () => "Couldn't load the description. Open the posting to read it.")
      .then((text) => open && setDescription(text));
    return () => { open = false; };
  }, [job.id]);
  const url = safe(job.applyUrl || job.url);
  const a = job.ai, d = job.drafts;

  const act = (label: string, fn: () => Promise<{ ok: boolean; error?: string }>, done: string) =>
    start(async () => {
      setMsg({ text: label });
      const r = await fn();
      setMsg(r.ok ? { text: done } : { text: r.error ?? "Something went wrong.", bad: true });
      router.refresh();
    });

  const move = (stage: Stage) => {
    const today = new Date().toISOString().slice(0, 10);
    onPatch({ stage, stageAt: today, ...(stage === "applied" && !job.appliedAt ? { appliedAt: today } : {}) });
    start(async () => {
      const r = await setStage(job.id, stage);
      if (!r.ok) setMsg({ text: r.error, bad: true });
      router.refresh();
    });
  };

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      setMsg({ text: "Couldn't copy. Select the text instead.", bad: true });
    }
  };

  return (
    <article className="card p-5 sm:p-6">
      <button className="btn btn-ghost btn-sm -ml-3 mb-2 lg:hidden" onClick={onBack}>← All roles</button>
      <p className="text-[13.5px] text-mute">{job.company}{job.via ? ` · via ${job.via}` : ""}</p>
      <h2 className="display mt-1 text-[22px]">{job.title}</h2>

      <div className="mt-4 flex items-start gap-4">
        <Score score={fit.score} tone={fit.tone} />
        <div className="grid gap-1">
          <span className="text-[16px] font-medium leading-8">{fit.verdict}</span>
          <span className="text-[14px] text-mute">{[job.location, payText(job)].filter(Boolean).join(" · ")}</span>
          {url && <a href={url} target="_blank" rel="noopener noreferrer" className="text-[14px] font-medium underline underline-offset-4">Open the posting ↗</a>}
        </div>
      </div>

      <div className="seg mt-6 flex-wrap" role="group" aria-label="Move to stage">
        {STAGE_LABELS.map(([s, label]) => (
          <button key={s} aria-pressed={job.stage === s} onClick={() => move(s)} disabled={busy && job.stage === s}>{label}</button>
        ))}
      </div>

      {job.stage === "applying" && (
        <div className="mt-5 rounded-[8px] bg-panel p-5">
          <p className="font-medium">You press submit, not Fitboard.</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-[14px] text-mute">
            <li>Open the posting and paste in your drafts below.</li>
            <li>Check every answer the form asks for.</li>
            <li>Submit it on their site.</li>
          </ol>
          <button className="btn btn-dark mt-4" onClick={() => move("applied")}>I submitted it. Move to Applied.</button>
        </div>
      )}
      {job.appliedAt && <p className="mt-3 text-[13px] text-mute">Applied {job.appliedAt}</p>}
      {msg && <p role="status" className={`mt-4 text-[14px] ${msg.bad ? "text-bad" : "text-mute"}`}>{msg.text}</p>}

      <Section title="Fit breakdown" meta={`${fit.score} of 100${fit.dealbreaker ? " · capped at 35 by a dealbreaker" : ""}`}>
        <ul className="divide-y divide-hair">
          {fit.checks.map((c) => (
            <li key={c.key} className="grid grid-cols-[10px_72px_minmax(0,1fr)_56px] items-center gap-3 py-2.5 text-[14px]">
              <span className="dot" data-s={c.state} aria-label={c.state} />
              <span className="font-medium">{c.label}</span>
              <span className={c.state === "fail" ? "text-bad" : "text-mute"}>{c.note}</span>
              <span className="bar" data-s={c.state} aria-label={`${c.points} of ${c.max} points`}><i style={{ width: `${Math.round((c.points / c.max) * 100)}%` }} /></span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Claude's read (optional)" meta={a ? (a.basis === "resume" ? `From your resume · ${a.at}` : `From your preferences only · ${a.at}`) : undefined}>
        {a ? (
          <div className="grid gap-4 text-[14.5px]">
            <p className="text-[16px]">{a.summary}</p>
            <List title="In your favor" items={a.strengths} />
            <List title="Gaps to address" items={a.gaps} />
            <List title="Watch out for" items={a.flags} />
            {a.pitch && <div><p className="label mb-1">Lead with</p><p>{a.pitch}</p></div>}
            {a.basis !== "resume" && !hasResume && <p className="text-[13px] text-mute">Add your resume in Profile for a sharper read.</p>}
          </div>
        ) : (
          <p className="text-mute">{aiReady ? "A written second opinion. It never changes the score." : "Add ANTHROPIC_API_KEY to turn this on. Scoring works without it."}</p>
        )}
        <button className="btn btn-light btn-sm mt-4" disabled={busy || !aiReady} onClick={() => act("Claude is reading this role…", () => rescore([job.id]), "Updated Claude's read.")}>{a ? "Read again" : "Ask Claude to read this"}</button>
      </Section>

      <Section title="Application drafts" meta={d ? d.at : undefined}>
        {d ? (
          <div className="grid gap-3">
            {([["whyCompany", "Why this company"], ["whyRole", "Why this role"], ["coverNote", "Cover note"], ["resumeTweaks", "Resume tweaks"], ["portfolioPick", "Portfolio pick"]] as const).map(([k, label]) => {
              const v = d[k];
              if (!v || (Array.isArray(v) && !v.length)) return null;
              const text = Array.isArray(v) ? v.map((x) => `• ${x}`).join("\n") : v;
              return (
                <div key={k} className="rounded-[8px] bg-panel p-4">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-[13px] font-medium">{label}</span>
                    <button className="btn btn-light btn-sm h-7" onClick={() => copy(k, text)}>{copied === k ? "Copied" : "Copy"}</button>
                  </div>
                  <p className="whitespace-pre-wrap text-[14.5px]">{text}</p>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-mute">Claude drafts answers from your resume and this posting. You edit them and paste them in yourself.</p>
        )}
        <button className="btn btn-dark btn-sm mt-4" disabled={busy || !aiReady} onClick={() => act(`Drafting answers for ${job.company}…`, () => draft(job.id), "Drafts ready.")}>{d ? "Redraft" : "Draft answers for this role"}</button>
      </Section>

      {description !== "" && (
        <Section title="From the posting">
          <p className="max-h-72 overflow-y-auto whitespace-pre-wrap text-[14px] text-mute">{description ?? "Loading…"}</p>
        </Section>
      )}

      <Section title="Notes">
        <textarea
          className="field"
          value={notes}
          placeholder="Referral, recruiter, follow-up date…"
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => { if (notes !== job.notes) { onPatch({ notes }); saveNotes(job.id, notes).then((r) => !r.ok && setMsg({ text: r.error, bad: true })); } }}
          aria-label="Notes"
        />
      </Section>

      <button
        className={`mt-6 text-[13px] underline underline-offset-4 ${armed ? "text-bad" : "text-mute"}`}
        onClick={() => {
          if (!armed) return setArmed(true);
          start(async () => {
            const r = await removeJob(job.id);
            if (r.ok) onRemoved();
            else setMsg({ text: r.error, bad: true });
          });
        }}
      >
        {armed ? "Tap again to remove it" : "Remove from board"}
      </button>
    </article>
  );
}

function Section({ title, meta, children }: { title: string; meta?: string; children: React.ReactNode }) {
  return (
    <section className="mt-8 border-t border-hair pt-6">
      <h3 className="mb-3 flex flex-wrap items-baseline gap-x-3 text-[17px] font-medium">
        {title}
        {meta && <span className="text-[13px] font-normal text-mute">{meta}</span>}
      </h3>
      {children}
    </section>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items?.length) return null;
  return (
    <div>
      <p className="label mb-1">{title}</p>
      <ul className="list-disc space-y-0.5 pl-5">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
    </div>
  );
}
