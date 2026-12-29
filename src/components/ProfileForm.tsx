"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { rescore, saveProfile } from "@/app/actions";

type P = { roles: string; preferredLocations: string; okLocations: string; years: number | null; minPay: number | null; needsVisa: boolean; workStyle: string; portfolio: string; resume: string };

export function ProfileForm({ initial, aiReady }: { initial: P; aiReady: boolean }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);

  const submit = (form: HTMLFormElement, andRescore: boolean) =>
    start(async () => {
      setMsg({ text: "Saving…" });
      const r = await saveProfile(new FormData(form));
      if (!r.ok) return setMsg({ text: r.error, bad: true });
      if (andRescore) {
        setMsg({ text: "Saved. Claude is re-reading your roles…" });
        const s = await rescore("all");
        setMsg(s.ok ? { text: `Saved. Claude re-read ${s.data} roles.` } : { text: `Saved, but the Claude reads failed: ${s.error}`, bad: true });
      } else setMsg({ text: "Saved. Scores are updated." });
      router.refresh();
    });

  return (
    <form className="mt-10 grid gap-5" onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget, false); }}>
      <Field label="Target titles" hint="Comma-separated. Sync keeps roles matching these, plus other design titles.">
        <input className="field" name="roles" defaultValue={initial.roles} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Preferred locations" hint="“Remote” means remote from the same country as your other locations, or the US if you list none. For another, write “Remote Canada”, or “Remote worldwide” for anywhere."><input className="field" name="preferredLocations" defaultValue={initial.preferredLocations} placeholder="San Francisco Bay Area, Remote" /></Field>
        <Field label="Less ideal but OK"><input className="field" name="okLocations" defaultValue={initial.okLocations} placeholder="New York, Seattle" /></Field>
        <Field label="Years of experience"><input className="field" name="years" type="number" min={0} max={50} inputMode="numeric" defaultValue={initial.years ?? ""} /></Field>
        <Field label="Minimum base salary (USD)"><input className="field" name="minPay" type="number" min={0} step={5000} inputMode="numeric" defaultValue={initial.minPay ?? ""} placeholder="170000" /></Field>
        <Field label="Work style">
          <select className="field" name="workStyle" defaultValue={initial.workStyle}>
            <option value="any">Remote, hybrid or onsite</option>
            <option value="hybrid">Remote or hybrid</option>
            <option value="remote">Remote only</option>
          </select>
        </Field>
        <Field label="Portfolio link"><input className="field" name="portfolio" type="url" defaultValue={initial.portfolio} placeholder="https://" /></Field>
      </div>
      <label className="flex items-center gap-2 text-[15px]">
        <input type="checkbox" name="needsVisa" defaultChecked={initial.needsVisa} className="h-4 w-4 accent-black" /> I need visa sponsorship
      </label>
      <Field label="Resume" hint="Paste the text. Claude only uses what's here; it never invents experience.">
        <textarea className="field min-h-[280px]" name="resume" defaultValue={initial.resume} placeholder="Paste your resume text" />
      </Field>
      {msg && <p role="status" className={`text-[14px] ${msg.bad ? "text-bad" : "text-mute"}`}>{msg.text}</p>}
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-dark" disabled={busy}>Save</button>
        {aiReady && <button type="button" className="btn btn-light" disabled={busy} onClick={(e) => submit(e.currentTarget.form!, true)}>Save and refresh Claude reads</button>}
      </div>
    </form>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="grid content-start gap-1.5">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="text-[12.5px] text-faint">{hint}</span>}
    </label>
  );
}
