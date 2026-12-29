/**
 * Transparent fit scoring. Pure functions, used on the server (sync, filtering)
 * and in the browser (so scores update the instant the profile changes).
 *
 * The score is generic: six rule checks add up to 100, with no AI involved.
 * Any dealbreaker caps it at 35. Claude's read is optional and never changes it.
 */

import { homeRegions, isRemote, regionNames, remoteRegions } from "./places";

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
export type Fit = { checks: Check[]; score: number; verdict: Verdict; tone: Tone; dealbreaker: boolean };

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
  if (/san francisco|bay area|\bsf\b/.test(p)) return BAY_AREA;
  if (/new york|nyc/.test(p)) return NYC;
  // Whole words only, so "US" doesn't match "Austin".
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(place)}(?![\\p{L}\\p{N}])`, "iu");
}

/** Whether a location is on one of the person's lists. A remote job only counts where they can work from. */
function inList(location: string, list: string, p: ScoreProfile): boolean {
  const everywhere = [...splitList(p.preferredLocations), ...splitList(p.okLocations)];
  return splitList(list).some((place) => {
    if (!isRemote(place)) return placePattern(place).test(location);
    if (!isRemote(location)) return false;
    const theirs = remoteRegions(location), mine = homeRegions(place, everywhere);
    return !theirs || !mine || theirs.some((r) => mine.includes(r));
  });
}

/** Design work that isn't product, brand or interface design: chips, buildings, objects, pay plans, courses. */
const OTHER_DISCIPLINE = new RegExp(
  [
    // The field comes first, with up to three words between: "Wire Harness Design Engineer", "IC Package Layout Design".
    String.raw`\b(?:chip|silicon|asic|fpga|vlsi|rtl|pcb|ic|rf|microwave|analog|circuit|electronics?|hardware|mechanical|electrical|motor|harness|tooling|test|structur(?:al|es)|civil|physical|industrial|manufacturing|marine|piping|plant|utility|ict|interior|landscape|lighting|kitchen|fashion|apparel|eyewear|garment|textile|footwear|jewelry|floral|instructional|curriculum|(?<!machine )learning|incentive|compensation|benefits|building|store|architect(?:ure|ural)?|roadway|highway|rail|warehouse|facilit(?:y|ies)|data ?cent(?:er|re)|dc|food service|restaurant|cad|layout|lens|optical|optics|antenna|satellite|spacecraft|mission|solar|battery|bms|emc|avionics|powertrain|engine|propulsion|thermal|chassis|vehicle|body|rack|cable|signalling|signaling|transmission|logic|rfic|gan|controls?|organi[sz]ation(?:al)?|org)(?: (?!product|ux|ui|visual|brand|web|interaction|content|graphic|motion)\w+){0,3} design(?:ers?)?\b`,
    // Or after: "Design Engineer, Electrical & Mechanical".
    String.raw`\bdesign engineer (?:electrical|mechanical|connector)\b|\bdesign (?:verification|quality|release|for test)\b`,
    // These build physical products.
    String.raw`\b(?:product|innovation(?: and)?|solutions?|tool|core|reliability|validation) design engineer\b|\bdesign (?:reliability|validation) engineer\b`,
    // Jobs that work with designers.
    String.raw`\b(?:recruiter|talent|program manager|product management|advocates?)\b`,
  ].join("|"),
);
const otherDiscipline = (s: string) => OTHER_DISCIPLINE.test(normalize(s));

/** Seniority can sit anywhere in a title, so it isn't part of the phrase that has to match. */
const RANK = /^(?:lead|staff|principal|founding|junior|head)$/;
const wordRe = (w: string) => (w === "design" ? "design(?:ers?)?" : `${w}s?`);

/**
 * True when a title is one of the person's target titles. Used by sync to decide what to keep.
 * The words have to appear together and in order: "Product Brand Designer" and "Designer, Product" are
 * product designers, "Engineer, Design Quality Assurance" is not a design engineer.
 */
export function titleMatches(title: string, roles: string): boolean {
  const unranked = (s: string) => normalize(s).split(" ").filter((w) => w !== "senior" && !RANK.test(w)).join(" ");
  const parts = title.split(/,|\(|\s[-–—]\s/).map(unranked).filter(Boolean);
  const readings = parts.length > 1 ? [...parts, `${parts[1]} ${parts[0]}`] : parts;
  const whole = normalize(title);
  return splitList(roles).some((r) => {
    if (otherDiscipline(title) && !otherDiscipline(r)) return false;
    const words = normalize(r).split(" ").filter((w) => w && w !== "senior");
    const phrase = words.filter((w) => !RANK.test(w));
    if (!phrase.length) return false;
    const re = new RegExp(`\\b${phrase.map(wordRe).join("(?: (?:and|ux|ui|visual|brand|web|interaction|graphic|motion))*(?: \\w+)? ")}\\b`);
    return words.filter((w) => RANK.test(w)).every((w) => new RegExp(`\\b${w}\\b`).test(whole)) && readings.some((t) => re.test(t));
  });
}

const DIGITAL = /\b(?:product|ux|ui|user|interaction|visual|brand|web|graphic|motion|content|creative|marketing|growth|frontend|systems?)\b/;
const WORKSHOP = /\b(?:solidworks|autocad|catia|creo|ansys|altium|cadence virtuoso|(?:system)?verilog|vhdl|gd&t|finite element|fea|cfd|schematics?|pcbs?|revit|hvac|civil 3d|tolerance analysis|mechanical engineering|electrical engineering|civil engineering|machining|injection mou?lding|semiconductors?|building codes?|construction documents?)\b/g;
/** "Design Engineer" and "Designer" mean something else at a hardware or construction company. The tools in the description tell them apart. */
export const isPhysicalDesign = (title: string, description: string) =>
  otherDiscipline(title) || (!DIGITAL.test(normalize(title)) && new Set(description.toLowerCase().match(WORKSHOP)).size >= 2);

/** A looser net for sync: any design-practitioner title, so "Staff Product Designer" or "UI Designer" are kept too. */
export const looksLikeDesignRole = (title: string) =>
  /\b(product|ux|ui|interaction|visual|experience|web|brand|motion|content|service)\s+design(er|ers)?\b|\bdesign\s+(engineer|technologist|lead|manager|director|systems)\b|\bdesigner\b/i.test(title) &&
  !otherDiscipline(title);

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
  else if (/design/.test(title) && !otherDiscipline(j.title)) out.push({ key: "role", label: "Role", state: "warn", note: "A design role, but not a title you listed", short: "Off-title", points: 12, max: 25 });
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
  if (inList(loc, p.preferredLocations, p)) place = { state: "pass", note: loc + wp, points: 25 };
  else if (p.okLocations && inList(loc, p.okLocations, p)) place = { state: "warn", note: `${loc}${wp}. On your less-ideal list.`, short: "Less-ideal city", points: 14 };
  else if (isRemote(loc) && remoteRegions(loc) && splitList(`${p.preferredLocations},${p.okLocations}`).some(isRemote))
    place = { state: "fail", note: `${loc}. Remote only from ${regionNames(remoteRegions(loc)!)}.`, short: "Remote elsewhere", points: 0, dealbreaker: true };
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
  const dealbreaker = c.some((x) => x.dealbreaker);
  let score = Math.round((c.reduce((a, x) => a + x.points, 0) / max) * 100);
  if (dealbreaker) score = Math.min(score, 35);
  const verdict: Verdict = dealbreaker ? "Dealbreaker" : score >= 80 ? "Strong fit" : score >= 60 ? "Worth a look" : "Weak fit";
  const tone: Tone = dealbreaker ? "deal" : score >= 80 ? "strong" : score >= 60 ? "ok" : "weak";
  return { checks: c, score, verdict, tone, dealbreaker };
}

/** "Anduril Industries" and "Anduril" are the same company. */
const companyKey = (s: string) => normalize(s).replace(/( (?:inc|llc|ltd|corp|industries|technologies))+$/, "");
export const dedupeKey = (j: { company: string; title: string }) => `${companyKey(j.company)}|${normalize(j.title)}`;
