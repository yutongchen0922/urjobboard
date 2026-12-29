const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", bull: "•" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Turns posting HTML (even HTML-escaped HTML, as Greenhouse sends) into readable plain text. */
export function htmlToText(html: string): string {
  let s = String(html || "");
  if (/&lt;\/?[a-z]/i.test(s)) s = decodeEntities(s);
  s = s
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|ul|ol|section|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(s)
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const money = (raw: string): number | null => {
  const s = raw.replace(/[$,\s]/g, "").toLowerCase();
  const n = s.endsWith("k") ? parseFloat(s) * 1000 : parseFloat(s);
  return Number.isFinite(n) && n >= 30_000 && n <= 2_000_000 ? Math.round(n) : null;
};

/** Best-effort reading of facts many postings state in prose. Claude refines these when it scores. */
export function factsFromText(text: string) {
  const t = text.replace(/\s+/g, " ");
  let yearsMin: number | null = null;
  const yrs = t.match(/(\d{1,2})\s*\+?\s*(?:[-–]|to)?\s*(?:\d{1,2}\s*\+?\s*)?years?(?:'|’)?\s+(?:of\s+)?(?:professional\s+|relevant\s+|industry\s+|hands-on\s+|continuous\s+|full-time\s+)?(?:experience|exp\b|in\b|as\b|designing|building|working)/i);
  if (yrs) {
    const n = parseInt(yrs[1], 10);
    if (n > 0 && n < 25) yearsMin = n;
  }

  let sponsorship: boolean | null = null;
  const NO = /\b(?:unable|not able|cannot|can't|can not|do not|don't|does not|doesn't|won't|will not|are not|aren't|is not|isn't|not)\b[^.]{0,40}?\bsponsor/i;
  const NO2 = /without (?:the need for )?(?:current or future )?(?:visa |employer )?sponsorship|sponsorship:?\s*(?:is )?not (?:available|offered|provided)|no (?:visa )?sponsorship/i;
  const YES = /\b(?:will|happy to|(?<!un)able to|can|do|does)\s+(?:provide\s+)?(?:visa\s+)?sponsor|sponsorship (?:is )?(?:available|offered|provided)|(?:we )?sponsor (?:visas|international candidates)|support (?:for )?(?:relocation and )?visas?/i;
  if (NO.test(t) || NO2.test(t)) sponsorship = false;
  else if (YES.test(t)) sponsorship = true;

  let salaryMin: number | null = null, salaryMax: number | null = null;
  const range = t.match(/\$\s?(\d{2,3}(?:,\d{3})+|\d{2,3}(?:\.\d)?\s?[kK])\s*(?:USD)?\s*(?:[-–—]|to)\s*\$?\s?(\d{2,3}(?:,\d{3})+|\d{2,3}(?:\.\d)?\s?[kK])/);
  if (range) {
    salaryMin = money(range[1]);
    salaryMax = money(range[2]);
    if (salaryMin && salaryMax && salaryMin > salaryMax) [salaryMin, salaryMax] = [salaryMax, salaryMin];
  }
  return { yearsMin, sponsorship, salaryMin, salaryMax };
}

export const isoDate = (v: string | number | null | undefined): string | null => {
  if (v == null || v === "") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

/** The exact moment a role was posted, or null when the board only gives a date (which some send as midnight UTC). */
export const exactTime = (v: string | number | null | undefined): Date | null => {
  if (v == null || (typeof v === "string" && !/T\d{2}:\d{2}/.test(v))) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) || d.getTime() % 86_400_000 === 0 ? null : d;
};

export function workplaceFrom(...hints: (string | boolean | null | undefined)[]): "remote" | "hybrid" | "onsite" | "" {
  const s = hints.map((h) => (h === true ? "remote" : h || "")).join(" ").toLowerCase();
  if (/hybrid/.test(s)) return "hybrid";
  if (/remote/.test(s)) return "remote";
  if (/on-?site|in[- ]office|in person/.test(s)) return "onsite";
  return "";
}
