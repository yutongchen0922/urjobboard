"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { addJob } from "@/app/actions";

export function AddJob({ onClose, onAdded }: { onClose: () => void; onAdded: (id: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [watch, setWatch] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const submit = () =>
    start(async () => {
      setError(null);
      const r = await addJob({ url, text, watch });
      if (r.ok && r.data) onAdded(r.data);
      else if (!r.ok) setError(r.error);
    });

  return (
    <dialog ref={ref} onClose={onClose} className="m-auto w-[min(600px,calc(100%-24px))] rounded-[24px] bg-canvas p-0 text-ink shadow-[var(--shadow-lift)] backdrop:bg-black/30 backdrop:backdrop-blur-sm">
      <form className="grid gap-4 p-6 sm:p-8" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div>
          <h2 className="display text-[30px]">Add a job</h2>
          <p className="mt-1 text-mute">Paste a link. Greenhouse, Ashby and Lever links are read directly; for anything else (Workday, careers pages), Claude reads the page or the text you paste.</p>
        </div>
        <label className="grid gap-1.5">
          <span className="label">Link to the posting</span>
          <input className="field" type="url" inputMode="url" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
        <label className="grid gap-1.5">
          <span className="label">Or paste the posting text</span>
          <textarea className="field" value={text} onChange={(e) => setText(e.target.value)} placeholder="Useful when a page needs a login or loads with JavaScript" />
        </label>
        <label className="flex items-center gap-2 text-[14px] text-mute">
          <input type="checkbox" className="h-4 w-4 accent-black" checked={watch} onChange={(e) => setWatch(e.target.checked)} />
          Also follow this company's board, so its new design roles show up daily
        </label>
        {error && <p role="alert" className="text-[14px] text-bad">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-light" onClick={() => ref.current?.close()}>Cancel</button>
          <button className="btn btn-dark" disabled={busy || (!url.trim() && !text.trim())}>{busy ? "Reading…" : "Add and score"}</button>
        </div>
      </form>
    </dialog>
  );
}
