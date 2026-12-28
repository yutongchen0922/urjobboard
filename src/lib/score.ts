/**
 * Transparent fit scoring. Pure functions, used on the server (sync, filtering)
 * and in the browser (so scores update the instant the profile changes).
 *
 * The final score blends six rule checks with Claude's read:
 *   fit = 45% rules + 55% Claude   (rules only until Claude has scored it)
 * and any dealbreaker caps it at 35.
 */

export type ScoreProfile = {
  roles: string;
  preferredLocations: string;
  okLocations: string;
  years: number | null;
  minPay: number | null;
  needsVisa: boolean;
  workStyle: string;
};

export type ScoreJob = {
  title: string;
  location: string;
  workplace: string;
  salaryMin: number | null;
  salaryMax: number | null;
  yearsMin: number | null;
  sponsorship: boolean | null;
  posted: string | null;
  closedAt?: string | null;
  ai?: { score: number } | null;
};

export type CheckState = "pass" | "warn" | "fail" | "none";
export type Check = {
  key: "role" | "level" | "location" | "pay" | "visa" | "fresh";
  label: string;
  state: CheckState;
  note: string;
  short?: string;
  points: number;
  max: number;
  dealbreaker?: boolean;
};

export type Verdict = "Strong fit" | "Worth a look" | "Weak fit" | "Dealbreaker";
export type Tone = "strong" | "ok" | "weak" | "deal";
export type Fit = { checks: Check[]; rule: number; ai: number | null; score: number; verdict: Verdict; tone: Tone; dealbreaker: boolean };

export const normalize = (s: string) =>
  String(s || "")
    .toLowerCase()
    .replace(/\bsr\b\.?/g, "senior")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const splitList = (s: string) =>
  String(s || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

const BAY_AREA = /san francisco|\bsf\b|bay area|oakland|berkeley|san jose|palo alto|mountain view|menlo park|redwood city|sunnyvale|san mateo|south san francisco/i;
const NYC = /new york|nyc|\bny\b|brooklyn|manhattan/i;
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function placePattern(place: string): RegExp {
  const p = place.toLowerCase();
  if (/remote/.test(p)) return /remote|anywhere|distributed/i;
  if (/san francisco|bay area|\bsf\b/.test(p)) return BAY_AREA;
  if (/new york|nyc/.test(p)) return NYC;
  return new RegExp(escapeRe(place), "i");
}

const inList = (location: string, list: string) => splitList(list).some((p) => placePattern(p).test(location));

/** True when a title is one of the person's target titles. Used by sync to decide what to keep. */
export function titleMatches(title: string, roles: string): boolean {
  const t = normalize(title);
  return splitList(roles).some((r) => {
    const words = normalize(r).split(" ").filter((w) => w && w !== "senior");
    return words.length > 0 && words.every((w) => t.includes(w));
  });
}

/** A looser net for sync: any design-practitioner title, so "Staff Product Designer" or "UI Designer" are kept too. */
export const looksLikeDesignRole = (title: string) =>
  /\b(product|ux|ui|interaction|visual|experience|web|brand|motion|content|service)\s+design(er|ers)?\b|\bdesign\s+(engineer|technologist|lead|manager|director|systems)\b|\bdesigner\b/i.test(title) &&
  !/\b(chip|asic|circuit|mechanical|hardware|pcb|rtl|analog|verification|interior|instructional|landscape)\b/i.test(title);

export function daysSince(date: string | null, now = new Date()): number | null {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const [y, m, d] = date.split("-").map(Number);
  return Math.max(0, Math.floor((now.getTime() - new Date(y, m - 1, d).getTime()) / 86_400_000));
}

const k = (n: number) => `$${Math.round(n / 1000)}k`;
export function payText(j: Pick<ScoreJob, "salaryMin" | "salaryMax">): string {
  if (j.salaryMin && j.salaryMax) return `$${Math.round(j.salaryMin / 1000)}–${Math.round(j.salaryMax / 1000)}k`;
  if (j.salaryMax) return `Up to ${k(j.salaryMax)}`;
  if (j.salaryMin) return `From ${k(j.salaryMin)}`;
  return "";
}

export function checks(j: ScoreJob, p: ScoreProfile, now = new Date()): Check[] {
  const out: Check[] = [];
  const title = normalize(j.title);
  const loc = j.location || "";

  // Role
  if (titleMatches(j.title, p.roles)) out.push({ key: "role", label: "Role", state: "pass", note: "Matches your target titles", points: 25, max: 25 });
  else if (/design/.test(title)) out.push({ key: "role", label: "Role", state: "warn", note: "A design role, but not a title you listed", short: "Off-title", points: 12, max: 25 });
  else out.push({ key: "role", label: "Role", state: "fail", note: "Not one of your target titles", short: "Wrong role", points: 0, max: 25 });

  // Level
  const y = p.years, ym = j.yearsMin;
  const staff = /\b(staff|principal|lead|head|director)\b/.test(title);
  let level: Omit<Check, "key" | "label" | "max">;
  if (y == null) level = staff ? { state: "warn", note: `Staff-level title${ym ? `, asks ${ym}+ yrs` : ""}`, short: "Staff level", points: 6 } : { state: "none", note: ym ? `Asks ${ym}+ yrs. Add your years in Profile to check.` : "Add your years in Profile to check", points: 10 };
  else if (ym == null) level = staff && y < 8 ? { state: "warn", note: "Staff-level title", short: "Staff level", points: 8 } : { state: "pass", note: "No years requirement stated", points: 13 };
  else if (ym <= y) level = staff && y < 8 ? { state: "warn", note: `Asks ${ym}+ yrs, but it's staff level`, short: "Staff level", points: 8 } : { state: "pass", note: `Asks ${ym}+ yrs, you have ${y}`, points: 15 };
  else if (ym <= y + 1) level = { state: "warn", note: `Asks ${ym}+ yrs, you have ${y}. Close enough to apply.`, short: `Asks ${ym}+ yrs`, points: 9 };
  else level = { state: "fail", note: `Asks ${ym}+ yrs, you have ${y}`, short: `Asks ${ym}+ yrs`, points: 2 };
  out.push({ key: "level", label: "Level", max: 15, ...level });

  // Location
  const wp = j.workplace ? ` · ${j.workplace}` : "";
  let place: Omit<Check, "key" | "label" | "max">;
  if (inList(loc, p.preferredLocations)) place = { state: "pass", note: loc + wp, points: 25 };
  else if (p.okLocations && inList(loc, p.okLocations)) place = { state: "warn", note: `${loc}${wp}. On your less-ideal list.`, short: "Less-ideal city", points: 14 };
  else place = { state: "fail", note: `${loc || "Location not stated"}${wp}. Outside your locations.`, short: "Wrong location", points: 0, dealbreaker: !!loc };
  if (place.state !== "fail" && j.workplace) {
    if (p.workStyle === "remote" && j.workplace !== "remote") place = { state: "warn", note: `${loc} · ${j.workplace}, and you want remote`, short: j.workplace === "onsite" ? "Onsite" : "Hybrid", points: Math.min(place.points, 10) };
    if (p.workStyle === "hybrid" && j.workplace === "onsite") place = { state: "warn", note: `${loc} · onsite, and you want remote or hybrid`, short: "Onsite", points: Math.min(place.points, 12) };
  }
  out.push({ key: "location", label: "Location", max: 25, ...place });

  // Pay
  const pt = payText(j), floor = p.minPay;
  let pay: Omit<Check, "key" | "label" | "max">;
  if (!j.salaryMax && !j.salaryMin) pay = { state: "none", note: "No pay range posted", short: "No pay range", points: 7 };
  else if (!floor) pay = { state: "none", note: `${pt}. Set a salary floor in Profile to check.`, points: 10 };
  else if ((j.salaryMax || j.salaryMin || 0) < floor) pay = { state: "fail", note: `${pt} tops out below your ${k(floor)} floor`, short: "Below your pay floor", points: 0, dealbreaker: true };
  else if ((j.salaryMin || 0) >= floor) pay = { state: "pass", note: `${pt}, at or above your floor`, points: 15 };
  else pay = { state: "warn", note: `${pt}, starts below your ${k(floor)} floor`, short: "Low end below floor", points: 10 };
  out.push({ key: "pay", label: "Pay", max: 15, ...pay });

  // Visa
  let visa: Omit<Check, "key" | "label" | "max">;
  if (!p.needsVisa) visa = { state: "pass", note: "You don't need sponsorship", points: 10 };
  else if (j.sponsorship === true) visa = { state: "pass", note: "Sponsors visas", points: 10 };
  else if (j.sponsorship === false) visa = { state: "fail", note: "No visa sponsorship", short: "No sponsorship", points: 0, dealbreaker: true };
  else visa = { state: "warn", note: "Sponsorship not stated. Ask the recruiter.", short: "Visa unclear", points: 4 };
  out.push({ key: "visa", label: "Visa", max: 10, ...visa });

  // Freshness, including postings that vanished from their feed
  const d = daysSince(j.posted, now);
  let fresh: Omit<Check, "key" | "label" | "max">;
  if (j.closedAt) fresh = { state: "fail", note: `No longer listed on the company's board (since ${j.closedAt})`, short: "Taken down", points: 0 };
  else if (d == null) fresh = { state: "none", note: "Post date not shown", points: 5 };
  else if (d <= 14) fresh = { state: "pass", note: d <= 1 ? "Posted in the last day" : `Posted ${d} days ago`, points: 10 };
  else if (d <= 45) fresh = { state: "warn", note: `Posted ${d} days ago`, short: `${d} days old`, points: 5 };
  else fresh = { state: "fail", note: `Posted ${d} days ago. May be stale or a ghost listing.`, short: "Possibly stale", points: 0 };
  out.push({ key: "fresh", label: "Fresh", max: 10, ...fresh });

  return out;
}

export function fit(j: ScoreJob, p: ScoreProfile, now = new Date()): Fit {
  const c = checks(j, p, now);
  const max = c.reduce((a, x) => a + x.max, 0);
  const rule = Math.round((c.reduce((a, x) => a + x.points, 0) / max) * 100);
  const ai = j.ai && Number.isFinite(+j.ai.score) ? Math.round(+j.ai.score) : null;
  const dealbreaker = c.some((x) => x.dealbreaker);
  let score = ai == null ? rule : Math.round(rule * 0.45 + ai * 0.55);
  if (dealbreaker) score = Math.min(score, 35);
  const verdict: Verdict = dealbreaker ? "Dealbreaker" : score >= 75 ? "Strong fit" : score >= 58 ? "Worth a look" : "Weak fit";
  const tone: Tone = dealbreaker ? "deal" : score >= 75 ? "strong" : score >= 58 ? "ok" : "weak";
  return { checks: c, rule, ai, score, verdict, tone, dealbreaker };
}

export const dedupeKey = (j: { company: string; title: string }) => `${normalize(j.company)}|${normalize(j.title)}`;
