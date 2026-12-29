import { exactTime, factsFromText, htmlToText, isoDate } from "../text";
import { getJson, type Feed, type FeedJob } from "./types";

type HmJob = {
  title: string;
  companyName: string;
  minSalary?: number | null;
  maxSalary?: number | null;
  currency?: string | null;
  locationRestrictions?: string[];
  description?: string;
  pubDate?: number; // seconds
  applicationLink?: string;
  guid: string;
};

/** Himalayas' public job search API, newest first. */
export const himalayas: Feed = {
  kind: "himalayas",
  name: "Himalayas",
  many: true,
  hint: "Remote jobs worldwide",
  async list(_token, _label, ctx) {
    ctx.partial?.(); // the newest pages only
    const jobs = new Map<string, FeedJob>();
    for (const q of ["product designer", "ux designer", "design engineer", "visual designer"]) {
      for (let page = 1; page <= 4; page++) {
        const data = await getJson<{ jobs: HmJob[] }>(ctx.fetch, `https://himalayas.app/jobs/api/search?q=${encodeURIComponent(q)}&sort=recent&page=${page}`);
        for (const j of data.jobs ?? []) {
          if (!j.guid?.startsWith("https://") || !ctx.wants(j.title)) continue;
          const description = htmlToText(j.description ?? "");
          const facts = factsFromText(description);
          const usd = j.currency === "USD" && (j.maxSalary ?? j.minSalary ?? 0) >= 30_000; // skips hourly rates
          const where = [...(j.locationRestrictions ?? [])].sort((a, b) => Number(b === "United States") - Number(a === "United States"));
          jobs.set(j.guid, {
            externalId: new URL(j.guid).pathname.replace(/^\/companies\//, ""),
            company: j.companyName,
            title: j.title,
            location: where.length ? `Remote (${where.slice(0, 8).join(", ")}${where.length > 8 ? ` and ${where.length - 8} more` : ""})` : "Remote (worldwide)",
            workplace: "remote",
            url: j.guid,
            applyUrl: j.guid,
            posted: isoDate(j.pubDate ? j.pubDate * 1000 : null),
            postedAt: exactTime(j.pubDate ? j.pubDate * 1000 : null),
            yearsMin: facts.yearsMin,
            sponsorship: facts.sponsorship,
            salaryMin: usd ? (j.minSalary ?? null) : facts.salaryMin,
            salaryMax: usd ? (j.maxSalary ?? null) : facts.salaryMax,
            description,
            via: "Himalayas",
          });
        }
        if ((data.jobs ?? []).length < 20) break;
      }
    }
    return [...jobs.values()];
  },
};
