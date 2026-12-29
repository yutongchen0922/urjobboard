import { htmlToText, factsFromText, exactTime, isoDate, workplaceFrom } from "../text";
import { getJson, type Feed, type FeedJob } from "./types";

type SrPosting = {
  id: string;
  name: string;
  releasedDate?: string;
  company?: { name?: string };
  location?: { city?: string; region?: string; country?: string; remote?: boolean; hybrid?: boolean; fullLocation?: string };
};
type SrDetail = SrPosting & { jobAd?: { sections?: Record<string, { title?: string; text?: string }> } };

export const smartrecruiters: Feed = {
  kind: "smartrecruiters",
  name: "SmartRecruiters",
  hint: "The word after jobs.smartrecruiters.com/ in a job link, e.g. Visa",
  async list(token, label, ctx) {
    const base = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(token)}/postings`;
    const keep: SrPosting[] = [];
    for (let offset = 0; offset < 1000; offset += 100) {
      const page = await getJson<{ content: SrPosting[]; totalFound: number }>(ctx.fetch, `${base}?limit=100&offset=${offset}`);
      keep.push(...(page.content ?? []).filter((p) => ctx.wants(p.name)));
      if (offset + 100 >= (page.totalFound ?? 0)) break;
    }
    const out: FeedJob[] = [];
    for (const p of keep.slice(0, 40)) {
      const d = await getJson<SrDetail>(ctx.fetch, `${base}/${encodeURIComponent(p.id)}`).catch(() => p as SrDetail);
      const description = htmlToText(Object.values(d.jobAd?.sections ?? {}).map((s) => `${s.title ?? ""}\n${s.text ?? ""}`).join("\n\n"));
      const loc = d.location ?? {};
      const location = loc.fullLocation || [loc.city, loc.region, loc.country?.toUpperCase()].filter(Boolean).join(", ") + (loc.remote ? " (Remote)" : "");
      const url = `https://jobs.smartrecruiters.com/${encodeURIComponent(token)}/${encodeURIComponent(p.id)}`;
      out.push({
        externalId: p.id,
        company: d.company?.name || label,
        title: p.name,
        location,
        workplace: loc.hybrid ? "hybrid" : loc.remote ? "remote" : workplaceFrom(location),
        url,
        applyUrl: url,
        posted: isoDate(p.releasedDate),
        postedAt: exactTime(p.releasedDate),
        ...factsFromText(description),
        description,
        via: "SmartRecruiters",
      });
    }
    return out;
  },
};
