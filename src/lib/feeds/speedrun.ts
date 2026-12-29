import { decodeEntities, exactTime, factsFromText, htmlToText, isoDate, workplaceFrom } from "../text";
import { FeedError, getText, type Feed, type FeedJob } from "./types";

type Job = {
  id: string;
  title: string;
  company_key: string;
  location?: string | null;
  workplace_type?: string | null;
  is_remote?: number | null;
  comp_min?: number | null;
  comp_max?: number | null;
  comp_currency?: string | null;
  published_at?: string | null;
  tier?: string | null; // "speedrun" | "a16z" | "market"
  path: string;
};

const SITE = "https://speedrun-talent-network.com";
/** The site plants fake postings to catch careless scrapers, and robots.txt asks readers to skip them. */
const DECOY = /-ad0000[0-9a-f]*$/;

/** Astro stores a component's data as [0, value] or [1, list]. This turns it back into plain values. */
function plain(v: unknown): unknown {
  if (!Array.isArray(v)) return v;
  const [kind, x] = v;
  if (kind === 1 && Array.isArray(x)) return x.map(plain);
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, plain(y)]));
  return x;
}

function readPage(html: string): { jobs: Job[]; total: number } {
  for (const [, props] of html.matchAll(/<astro-island[^>]*?\sprops="([^"]*)"/g)) {
    const text = decodeEntities(props);
    if (!text.includes('"initial":')) continue;
    const data = plain((JSON.parse(text) as { initial?: unknown }).initial) as { jobs?: Job[]; total?: number } | undefined;
    if (data?.jobs) return { jobs: data.jobs, total: data.total ?? data.jobs.length };
  }
  throw new FeedError("The speedrun job page has changed, so it can't be read.");
}

/** Every design role on the a16z speedrun talent network's job board. */
export const speedrun: Feed = {
  kind: "speedrun",
  name: "a16z speedrun",
  many: true,
  hint: "Early startups from a16z's accelerator, plus other tech companies",
  async list(_token, _label, ctx) {
    const jobs = new Map<string, Job>();
    // The second search adds design engineers at speedrun startups, which the site files under engineering.
    for (const query of ["fn=design", "q=designer&portfolio=speedrun"]) {
      const load = async (page: number) => {
        const data = readPage(await getText(ctx.fetch, `${SITE}/jobs?${query}${page ? `&page=${page}` : ""}`));
        for (const j of data.jobs) if (!DECOY.test(j.path) && ctx.wants(j.title)) jobs.set(j.id, j);
        return data;
      };
      const first = await load(0);
      const pages = Math.min(Math.ceil(first.total / Math.max(first.jobs.length, 1)), 20);
      for (let i = 1; i < pages; i += 4) await Promise.all([i, i + 1, i + 2, i + 3].filter((p) => p < pages).map(load));
    }

    const toJob = async (j: Job): Promise<FeedJob> => {
      const url = SITE + j.path;
      // Only speedrun's own startups get a second request, for the description. Most other roles come from another board too.
      let description = "";
      if (j.tier === "speedrun") {
        const page = await getText(ctx.fetch, url).catch(() => "");
        for (const [, json] of page.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
          try {
            const d = JSON.parse(json) as { "@type"?: string; description?: string };
            if (d["@type"] === "JobPosting") description = htmlToText(d.description ?? "");
          } catch {
            // Not the block we need.
          }
        }
      }
      const facts = factsFromText(description);
      const yearly = (!j.comp_currency || j.comp_currency === "USD") && (j.comp_max ?? j.comp_min ?? 0) >= 30_000;
      const place = j.location ?? "";
      return {
        externalId: j.id,
        company: j.company_key,
        title: j.title,
        location: j.is_remote && !/remote/i.test(place) ? (place ? `Remote (${place})` : "Remote") : place,
        workplace: workplaceFrom(j.workplace_type, j.is_remote && !j.workplace_type ? true : null),
        url,
        applyUrl: url,
        posted: isoDate(j.published_at),
        postedAt: exactTime(j.published_at),
        yearsMin: facts.yearsMin,
        sponsorship: facts.sponsorship,
        salaryMin: yearly ? (j.comp_min ?? null) : facts.salaryMin,
        salaryMax: yearly ? (j.comp_max ?? null) : facts.salaryMax,
        description,
        via: "a16z speedrun",
      };
    };
    const list = [...jobs.values()], out: FeedJob[] = [];
    for (let i = 0; i < list.length; i += 4) out.push(...(await Promise.all(list.slice(i, i + 4).map(toJob))));
    return out;
  },
};
