import { htmlToText, factsFromText, exactTime, isoDate, workplaceFrom } from "../text";
import { getJson, type Feed, type FeedJob } from "./types";

type WkJob = {
  shortcode: string;
  title: string;
  remote?: boolean;
  workplace?: string; // "remote" | "hybrid" | "on_site"
  published?: string;
  location?: { city?: string; region?: string; country?: string };
  locations?: { city?: string; region?: string; country?: string }[];
};

/** Workable's public careers API. It is undocumented, so this adapter is best-effort. */
export const workable: Feed = {
  kind: "workable",
  name: "Workable",
  hint: "The word after apply.workable.com/ in a job link, e.g. huggingface",
  async list(token, label, ctx) {
    const acct = encodeURIComponent(token);
    const results: WkJob[] = [];
    let next: string | undefined;
    for (let i = 0; i < 10; i++) {
      const page = await getJson<{ results: WkJob[]; nextPage?: string }>(ctx.fetch, `https://apply.workable.com/api/v3/accounts/${acct}/jobs`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query: "", location: [], department: [], worktype: [], remote: [], ...(next ? { token: next } : {}) }),
      });
      results.push(...(page.results ?? []));
      if (!page.nextPage) break;
      next = page.nextPage;
    }
    const out: FeedJob[] = [];
    for (const j of results.filter((r) => ctx.wants(r.title)).slice(0, 40)) {
      const d = await getJson<{ description?: string; requirements?: string; benefits?: string }>(ctx.fetch, `https://apply.workable.com/api/v2/accounts/${acct}/jobs/${encodeURIComponent(j.shortcode)}`).catch(() => ({}) as { description?: string; requirements?: string; benefits?: string });
      const description = htmlToText([d.description, d.requirements, d.benefits].filter(Boolean).join("\n"));
      const places = (j.locations?.length ? j.locations : [j.location]).filter(Boolean).map((l) => [l!.city, l!.region, l!.country].filter(Boolean).join(", "));
      const location = places.join(" · ") + (j.remote ? (places.length ? " (Remote)" : "Remote") : "");
      const url = `https://apply.workable.com/${acct}/j/${encodeURIComponent(j.shortcode)}/`;
      out.push({
        externalId: j.shortcode,
        company: label,
        title: j.title,
        location,
        workplace: workplaceFrom(j.workplace?.replace("on_site", "onsite"), j.remote ? true : null),
        url,
        applyUrl: url,
        posted: isoDate(j.published),
        postedAt: exactTime(j.published),
        ...factsFromText(description),
        description,
        via: "Workable",
      });
    }
    return out;
  },
};
