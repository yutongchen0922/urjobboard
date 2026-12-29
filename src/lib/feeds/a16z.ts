import { exactTime, isoDate, workplaceFrom } from "../text";
import { ashby } from "./ashby";
import { greenhouseOne } from "./greenhouse";
import { leverOne } from "./lever";
import { FeedError, getText, type Feed, type FeedJob } from "./types";
import { parseJobUrl } from "./url";

type Job = {
  id: string;
  title: string;
  apply_url?: string | null;
  location?: string | null;
  locations?: string[];
  remote?: boolean;
  hybrid?: boolean;
  workplace_type?: string | null;
  salary_currency?: string | null;
  salary_min?: number | null;
  salary_max?: number | null;
  salary_period?: string | null;
  posted_at?: string | null;
  active?: boolean;
  company_name: string;
};
type Page = { total: number; jobs: Job[]; facets?: { markets?: { value: string; count: number }[] } };

/** The search page carries its first 25 results as data inside its scripts. This finds that block. */
export function readPage(html: string): Page {
  const text = [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)].map((m) => JSON.parse(m[1]) as string).join("");
  const start = text.indexOf('"initialData":{');
  if (start < 0) throw new FeedError("a16z's job page has changed, so it can't be read.");
  const from = start + '"initialData":'.length;
  let depth = 0, inString = false;
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return JSON.parse(text.slice(from, i + 1)) as Page;
  }
  throw new FeedError("a16z's job page has changed, so it can't be read.");
}

/** Design roles from the past month across a16z's portfolio companies. */
export const a16z: Feed = {
  kind: "a16z",
  name: "a16z",
  many: true,
  hint: "About 700 companies backed by Andreessen Horowitz",
  async list(_token, _label, ctx) {
    ctx.partial?.(); // a search of the past month, not the full list
    const jobs = new Map<string, Job>();
    const search = async (query: string) => {
      const page = readPage(await getText(ctx.fetch, `https://jobs.a16z.com/jobs?${query}`));
      for (const j of page.jobs) if (j.active !== false && ctx.wants(j.title)) jobs.set(j.id, j);
      return page;
    };
    // Four requests at a time.
    const inFours = async <T, R>(list: T[], run: (x: T) => Promise<R>): Promise<R[]> => {
      const out: R[] = [];
      for (let i = 0; i < list.length; i += 4) out.push(...(await Promise.all(list.slice(i, i + 4).map(run))));
      return out;
    };
    // Each search shows 25 results at most, so a big one is repeated for each market.
    const searches = ["q=designer&postedSince=P7D", "q=designer&postedSince=P30D", "jobTypes=design&postedSince=P30D", "q=design+engineer&postedSince=P30D"];
    const pages = await inFours(searches, search);
    const split = pages.flatMap((page, i) =>
      searches[i].startsWith("q=designer") && page.total > page.jobs.length ? (page.facets?.markets ?? []).slice(0, 12).map((m) => `${searches[i]}&markets=${encodeURIComponent(m.value)}`) : [],
    );
    await inFours(split, search);

    // The list has no description or pay, so read those from the company's own board where we can.
    const boards = new Map<string, Promise<FeedJob[]>>();
    const full = async (j: Job): Promise<FeedJob> => {
      const url = j.apply_url?.startsWith("https://") ? j.apply_url : "https://jobs.a16z.com/jobs";
      const known = parseJobUrl(url) ?? undefined;
      const place = (j.locations?.length ? [...new Set(j.locations)].join(" · ") : j.location) ?? "";
      const yearly = (!j.salary_currency || j.salary_currency === "USD") && (j.salary_min ?? j.salary_max ?? 0) >= 30_000;
      const basic: FeedJob = {
        externalId: j.id,
        company: j.company_name,
        title: j.title,
        location: j.remote && !/remote/i.test(place) ? (place ? `Remote (${place})` : "Remote") : place,
        workplace: workplaceFrom(j.workplace_type, j.hybrid ? "hybrid" : null, j.remote ? true : null),
        url,
        applyUrl: url,
        posted: isoDate(j.posted_at),
        postedAt: exactTime(j.posted_at),
        salaryMin: yearly ? (j.salary_min ?? null) : null,
        salaryMax: yearly ? (j.salary_max ?? null) : null,
        yearsMin: null,
        sponsorship: null,
        description: "",
        via: "a16z",
        known,
      };
      try {
        let own: FeedJob | undefined;
        if (known?.kind === "greenhouse") own = await greenhouseOne(ctx.fetch, known.token, known.id, j.company_name);
        if (known?.kind === "lever") own = await leverOne(ctx.fetch, known.token, known.id, j.company_name);
        if (known?.kind === "ashby") {
          if (!boards.has(known.token)) boards.set(known.token, ashby.list(known.token, j.company_name, ctx));
          own = (await boards.get(known.token)!).find((x) => x.externalId === known.id);
        }
        return own ? { ...own, company: j.company_name, known, via: `a16z · ${own.via}` } : basic;
      } catch {
        return basic;
      }
    };
    return inFours([...jobs.values()], full);
  },
};
