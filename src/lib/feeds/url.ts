import type { FeedKind } from "@/db/schema";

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
