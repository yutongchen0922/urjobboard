import { factsFromText, exactTime, isoDate, workplaceFrom } from "../text";
import { getJson, type Feed, type FeedJob } from "./types";

type AshbyJob = {
  id: string;
  title: string;
  location?: string;
  secondaryLocations?: { location?: string }[];
  isRemote?: boolean;
  isListed?: boolean;
  workplaceType?: string | null; // "Remote" | "Hybrid" | "OnSite"
  publishedAt?: string;
  jobUrl: string;
  applyUrl?: string;
  descriptionPlain?: string;
  compensation?: {
    summaryComponents?: { compensationType?: string; interval?: string; currencyCode?: string | null; minValue?: number | null; maxValue?: number | null }[];
  };
};

export const ashby: Feed = {
  kind: "ashby",
  name: "Ashby",
  hint: "The word after jobs.ashbyhq.com/ in a job link, e.g. harvey",
  async list(token, label, ctx) {
    const data = await getJson<{ jobs: AshbyJob[] }>(ctx.fetch, `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(token)}?includeCompensation=true`);
    return (data.jobs ?? []).filter((j) => j.isListed !== false && ctx.wants(j.title)).map((j) => toJob(j, label));
  },
};

export function toJob(j: AshbyJob, label: string): FeedJob {
  const description = j.descriptionPlain ?? "";
  const facts = factsFromText(description);
  const salary = (j.compensation?.summaryComponents ?? []).find(
    (c) => c.compensationType === "Salary" && (!c.interval || /year/i.test(c.interval)) && (!c.currencyCode || c.currencyCode === "USD"),
  );
  const location = [j.location, ...(j.secondaryLocations ?? []).map((s) => s.location)].filter(Boolean).join(" · ");
  return {
    externalId: j.id,
    company: label,
    title: j.title,
    location: location || (j.isRemote ? "Remote" : ""),
    workplace: workplaceFrom(j.workplaceType, j.isRemote && !j.workplaceType ? true : null),
    url: j.jobUrl,
    applyUrl: j.applyUrl || j.jobUrl,
    posted: isoDate(j.publishedAt),
    postedAt: exactTime(j.publishedAt),
    yearsMin: facts.yearsMin,
    sponsorship: facts.sponsorship,
    salaryMin: salary?.minValue ?? facts.salaryMin,
    salaryMax: salary?.maxValue ?? facts.salaryMax,
    description,
    via: "Ashby",
  };
}
