import { decodeEntities, factsFromText, isoDate, workplaceFrom } from "../text";
import { FeedError, getText, type Feed } from "./types";

type YcJob = { id: number; title: string; url: string; location?: string; salaryRange?: string; minExperience?: string | null; visa?: string | null; companyName: string; companyOneLiner?: string; companyBatchName?: string; createdAt?: string };

const DAYS: Record<string, number> = { hour: 0, day: 1, month: 30, year: 365 };

/** YC only says "about 2 months", so this is the approximate day. */
function roughDate(ago: string | undefined, now = Date.now()): string | null {
  const m = ago?.match(/(\d+)\s+(hour|day|month|year)/);
  return m ? isoDate(now - Number(m[1]) * DAYS[m[2]] * 86_400_000) : null;
}

/** Design jobs at Y Combinator startups, from the data in YC's public jobs page. */
export const ycombinator: Feed = {
  kind: "ycombinator",
  name: "Y Combinator",
  many: true,
  hint: "Design jobs at YC startups",
  async list(_token, _label, ctx) {
    const html = await getText(ctx.fetch, "https://www.ycombinator.com/jobs/role/designer");
    const data = html.match(/data-page="([^"]+)"/)?.[1];
    const jobs = data ? (JSON.parse(decodeEntities(data)) as { props?: { jobPostings?: YcJob[] } }).props?.jobPostings : undefined;
    if (!jobs) throw new FeedError("Y Combinator's job page has changed, so it can't be read.");
    return jobs
      .filter((j) => ctx.wants(j.title))
      .map((j) => {
        const url = new URL(j.url, "https://www.ycombinator.com").href;
        const pay = factsFromText(/hour|month/i.test(j.salaryRange ?? "") ? "" : (j.salaryRange ?? ""));
        return {
          externalId: String(j.id),
          company: j.companyName,
          title: j.title.trim(),
          location: (j.location ?? "").replace(/\s\/\s/g, " · "),
          workplace: workplaceFrom(j.location),
          url,
          applyUrl: url,
          posted: roughDate(j.createdAt),
          postedAt: null,
          yearsMin: Number(j.minExperience?.match(/\d+/)?.[0]) || null,
          sponsorship: /will sponsor/i.test(j.visa ?? "") ? true : /citizen\/visa only/i.test(j.visa ?? "") ? false : null,
          salaryMin: pay.salaryMin,
          salaryMax: pay.salaryMax,
          description: [j.companyOneLiner, j.companyBatchName && `Y Combinator ${j.companyBatchName}`].filter(Boolean).join("\n\n"),
          via: "Y Combinator",
        };
      });
  },
};
