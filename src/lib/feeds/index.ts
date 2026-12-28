import type { FeedKind } from "@/db/schema";
import { ashby } from "./ashby";
import { greenhouse } from "./greenhouse";
import { hn } from "./hn";
import { lever } from "./lever";
import { smartrecruiters } from "./smartrecruiters";
import { workable } from "./workable";
import type { Feed } from "./types";

export const FEEDS: Record<FeedKind, Feed> = { greenhouse, ashby, lever, smartrecruiters, workable, hn };
export type { Feed, FeedJob } from "./types";

/** A starter watchlist of design-forward companies whose boards were live in December 2026. Edit freely. */
export const STARTER_SOURCES: { kind: FeedKind; token: string; label: string }[] = [
  { kind: "greenhouse", token: "mercury", label: "Mercury" },
  { kind: "greenhouse", token: "cortex", label: "Cortex" },
  { kind: "greenhouse", token: "calm", label: "Calm" },
  { kind: "greenhouse", token: "branch", label: "Branch" },
  { kind: "greenhouse", token: "databento", label: "Databento" },
  { kind: "ashby", token: "harvey", label: "Harvey" },
  { kind: "ashby", token: "rula", label: "Rula" },
  { kind: "ashby", token: "ashby", label: "Ashby" },
  { kind: "ashby", token: "exa", label: "Exa" },
  { kind: "ashby", token: "writer", label: "WRITER" },
  { kind: "ashby", token: "hud", label: "HUD" },
  { kind: "ashby", token: "office-hours", label: "Office Hours" },
  { kind: "ashby", token: "welltheory", label: "WellTheory" },
  { kind: "ashby", token: "hims-and-hers", label: "Hims & Hers" },
  { kind: "hn", token: "whoishiring", label: "Hacker News" },
];

/** Recognises a job link from a supported board, for "Add a job". */
export function parseJobUrl(raw: string): { kind: FeedKind; token: string; id: string } | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const seg = u.pathname.split("/").filter(Boolean);
  const host = u.hostname.replace(/^www\./, "");
  if (/(^|\.)greenhouse\.io$/.test(host)) {
    const i = seg.indexOf("jobs");
    const token = seg[0] === "embed" ? u.searchParams.get("for") : seg[0];
    const id = i >= 0 ? seg[i + 1] : u.searchParams.get("token");
    if (token && id) return { kind: "greenhouse", token, id };
  }
  if (host === "jobs.ashbyhq.com" && seg.length >= 2) return { kind: "ashby", token: seg[0], id: seg[1] };
  if (/^jobs(\.eu)?\.lever\.co$/.test(host) && seg.length >= 2) return { kind: "lever", token: seg[0], id: seg[1] };
  if (host === "jobs.smartrecruiters.com" && seg.length >= 2) return { kind: "smartrecruiters", token: seg[0], id: seg[1].split("-")[0] };
  if (host === "apply.workable.com" && seg[1] === "j" && seg[2]) return { kind: "workable", token: seg[0], id: seg[2] };
  return null;
}
