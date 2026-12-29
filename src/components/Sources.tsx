"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { FeedKind } from "@/db/schema";
import { addSource, addStarterSources, removeSource, syncNow, toggleSource } from "@/app/actions";

type Row = { id: number; kind: FeedKind; token: string; label: string; enabled: boolean; lastSyncAt: string | null; lastCount: number | null; lastError: string | null };

export function Sources({ sources, kinds }: { sources: Row[]; kinds: { kind: FeedKind; name: string; hint: string; many: boolean }[] }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [kind, setKind] = useState<FeedKind>("ashby-all");
  const [token, setToken] = useState("");
  const [label, setLabel] = useState("");
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const { hint, many } = kinds.find((k) => k.kind === kind)!;

  const go = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) =>
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? { text: ok } : { text: r.error ?? "Something went wrong.", bad: true });
      router.refresh();
    });

  return (
    <>
      <form
        className="card mt-10 grid gap-4 p-6 sm:grid-cols-[180px_1fr_1fr_auto] sm:items-end"
        onSubmit={(e) => { e.preventDefault(); go(async () => { const r = await addSource(kind, token, label); if (r.ok) { setToken(""); setLabel(""); } return r; }, "Added and synced."); }}
      >
        <label className="grid gap-1.5"><span className="label">Board</span>
          <select className="field" value={kind} onChange={(e) => setKind(e.target.value as FeedKind)}>
            <optgroup label="Many companies">{kinds.filter((k) => k.many).map((k) => <option key={k.kind} value={k.kind}>{k.name}</option>)}</optgroup>
            <optgroup label="One company">{kinds.filter((k) => !k.many).map((k) => <option key={k.kind} value={k.kind}>{k.name}</option>)}</optgroup>
          </select>
        </label>
        <label className="grid gap-1.5"><span className="label">Token</span>
          <input className="field" value={token} onChange={(e) => setToken(e.target.value)} placeholder={many ? "Not needed" : "e.g. mercury"} disabled={many} />
        </label>
        <label className="grid gap-1.5"><span className="label">Company name</span>
          <input className="field" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={many ? "Not needed" : "Mercury"} disabled={many} />
        </label>
        <button className="btn btn-dark h-11" disabled={busy}>Add board</button>
        <p className="text-[13px] text-mute sm:col-span-4">{hint}</p>
      </form>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <button className="btn btn-light" disabled={busy} onClick={() => go(addStarterSources, "Starter boards added. Press Sync now to pull them.")}>Add the starter list</button>
        <button className="btn btn-light" disabled={busy || !sources.length} onClick={() => go(syncNow, "Synced.")}>{busy ? "Working…" : "Sync now"}</button>
        {msg && <span role="status" className={`text-[14px] ${msg.bad ? "text-bad" : "text-mute"}`}>{msg.text}</span>}
      </div>

      <ul className="mt-6 grid gap-2">
        {sources.length === 0 && <li className="rounded-[8px] bg-panel px-6 py-12 text-center text-mute">No boards yet. Add one above, or start with the starter list of job boards.</li>}
        {sources.map((s) => (
          <li key={s.id} className="card grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_160px_auto]">
            <div className="min-w-0">
              <p className="font-medium">{s.label}</p>
              <p className="truncate text-[13px] text-mute">{(() => { const k = kinds.find((x) => x.kind === s.kind); return k?.many ? k.hint : `${k?.name} · ${s.token}`; })()}</p>
              {s.lastError && <p className="text-[13px] text-bad">{s.lastError}</p>}
            </div>
            <p className="hidden text-[13px] text-mute sm:block">
              {s.lastSyncAt ? <>{s.lastCount ?? 0} design roles<br />{new Date(s.lastSyncAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</> : "Not synced yet"}
            </p>
            <div className="flex gap-1">
              <button className="btn btn-light btn-sm" disabled={busy} onClick={() => go(() => toggleSource(s.id, !s.enabled), s.enabled ? "Paused." : "Resumed.")}>{s.enabled ? "Pause" : "Resume"}</button>
              <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => go(() => removeSource(s.id), "Removed. Its roles stay on your board.")}>Remove</button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
