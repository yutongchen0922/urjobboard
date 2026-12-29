import { exactTime, factsFromText, htmlToText, isoDate, workplaceFrom } from "../text";
import { getJson, getText, type Feed, type FeedJob } from "./types";

type Hit = {
  id: string;
  name: string;
  company?: { identifier?: string; name?: string };
  releasedDate?: string;
  location?: { city?: string; region?: string; country?: string; remote?: boolean; hybrid?: boolean };
  applyUrl: string;
};

const SEARCHES = ["product designer", "ux designer", "ui designer", "user experience", "interaction designer", "visual designer", "brand designer", "design systems"]
const DAYS = 60; // Some companies leave roles up for years.;

/** SmartRecruiters' own job search, which covers every company that uses it. It returns about 100 roles for each search. */
export const smartrecruitersAll: Feed = {
  kind: "smartrecruiters-all",
  name: "SmartRecruiters",
  many: true,
  hint: "The past two months of design jobs from every company on SmartRecruiters",
  async list(_token, _label, ctx) {
    ctx.partial?.();
    const hits = new Map<string, Hit>();
    for (let i = 0; i < SEARCHES.length; i += 3)
      await Promise.all(
        SEARCHES.slice(i, i + 3).map(async (q) => {
          const page = await getJson<{ content?: Hit[] }>(ctx.fetch, `https://jobs.smartrecruiters.com/sr-jobs/search?limit=100&keyword=${encodeURIComponent(`"${q}"`)}`);
          const recent = Date.now() - DAYS * 86_400_000;
          for (const h of page.content ?? []) if (ctx.wants(h.name) && Date.parse(h.releasedDate ?? "") > recent) hits.set(h.id, h);
        }),
      );
    const toJob = async (h: Hit): Promise<FeedJob> => {
      const html = await getText(ctx.fetch, h.applyUrl).catch(() => "");
      const from = html.search(/itemprop="description"/), to = html.indexOf("</main>", from);
      const description = from < 0 ? "" : htmlToText(html.slice(html.indexOf(">", from) + 1, to < 0 ? undefined : to));
      const l = h.location ?? {};
      const place = [l.city, l.region, l.country?.toUpperCase()].filter(Boolean).join(", ");
      const token = h.company?.identifier;
      return {
        externalId: h.id,
        company: h.company?.name ?? "",
        title: h.name,
        location: l.remote ? (place ? `Remote (${place})` : "Remote") : place,
        workplace: l.hybrid ? "hybrid" : l.remote ? "remote" : workplaceFrom(place),
        url: h.applyUrl,
        applyUrl: h.applyUrl,
        posted: isoDate(h.releasedDate),
        postedAt: exactTime(h.releasedDate),
        ...factsFromText(description),
        description,
        via: "SmartRecruiters",
        ...(token ? { known: { kind: "smartrecruiters" as const, token, id: h.id } } : {}),
      };
    };
    const list = [...hits.values()], out: FeedJob[] = [];
    for (let i = 0; i < list.length; i += 4) out.push(...(await Promise.all(list.slice(i, i + 4).map(toJob))));
    return out;
  },
};
