"use client";

import { useActionState } from "react";
import { login } from "@/app/actions";

export function LoginForm() {
  const [error, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="mt-6 grid gap-3">
      <label className="grid gap-1.5">
        <span className="label">Password</span>
        <input className="field" type="password" name="password" autoComplete="current-password" required autoFocus />
      </label>
      {error && <p role="alert" className="text-[14px] text-bad">{error}</p>}
      <button className="btn btn-dark h-11" disabled={pending}>{pending ? "Checking…" : "Open my board"}</button>
    </form>
  );
}
