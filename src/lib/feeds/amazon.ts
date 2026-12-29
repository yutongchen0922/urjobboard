import { factsFromText, htmlToText, isoDate, workplaceFrom } from "../text";
import { getJson, type Feed } from "./types";

type AmazonJob = {
  id_icims: string;
  title: string;
  company_name?: string;
  job_path: string;
  posted_date?: string; // "December 28, 2026"
  normalized_location?: string;
  location?: string;
  locations?: string[]; // each one is JSON
  description?: string;
  basic_qualifications?: string;
  preferred_qualifications?: string;
};

/** Everything in the Design category on amazon.jobs. */
export const amazon: Feed = {
  kind: "amazon",
  name: "Amazon",
  many: true,
  hint: "Design jobs at Amazon and the companies it owns",
  async list(_token, _label, ctx) {
    const jobs: AmazonJob[] = [];
    for (let offset = 0; offset < 500; offset += 100) {
      const page = await getJson<{ hits: number; jobs: AmazonJob[] }>(ctx.fetch, `https://www.amazon.jobs/en/search.json?category%5B%5D=design&sort=recent&result_limit=100&offset=${offset}`);
      jobs.push(...(page.jobs ?? []));
      if (offset + 100 >= (page.hits ?? 0)) break;
    }
    return jobs.filter((j) => ctx.wants(j.title)).map((j) => {
      const places = (j.locations ?? []).flatMap((raw) => {
        try {
          const l = JSON.parse(raw) as { normalizedLocation?: string; type?: string };
          return [{ name: l.normalizedLocation ?? "", type: l.type ?? "" }];
        } catch {
          return [];
        }
      });
      const location = [...new Set(places.map((p) => p.name).filter(Boolean))].join(" · ") || j.normalized_location || j.location || "";
      const description = htmlToText([j.description, j.basic_qualifications && `Basic qualifications<br/>${j.basic_qualifications}`, j.preferred_qualifications && `Preferred qualifications<br/>${j.preferred_qualifications}`].filter(Boolean).join("<br/><br/>"));
      const url = `https://www.amazon.jobs${j.job_path}`;
      return {
        externalId: j.id_icims,
        company: "Amazon",
        title: j.title,
        location,
        workplace: workplaceFrom(places[0]?.type.toLowerCase(), location),
        url,
        applyUrl: url,
        posted: isoDate(j.posted_date),
        postedAt: null,
        ...factsFromText(description),
        description,
        via: "Amazon",
      };
    });
  },
};
