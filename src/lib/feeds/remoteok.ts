import { exactTime, factsFromText, htmlToText, isoDate } from "../text";
import { getJson, type Feed } from "./types";

type RokJob = { id?: string; position?: string; company?: string; location?: string; date?: string; url?: string; salary_min?: number; salary_max?: number; description?: string };

/** The feed sometimes sends UTF-8 that was read as Latin-1 ("â€“" for a dash). */
const unmangle = (s = "") => (/[\u00c2-\u00f4][\u0080-\u00bf]/.test(s) && !/[^\u0000-\u00ff]/.test(s) ? new TextDecoder().decode(Uint8Array.from(s, (c) => c.charCodeAt(0))) : s);

/** Remote OK's public API. Its terms ask for a link back and a credit, so `url` and `via` point there. */
export const remoteok: Feed = {
  kind: "remoteok",
  name: "Remote OK",
  many: true,
  hint: "Remote jobs tagged design",
  async list(_token, _label, ctx) {
    ctx.partial?.();
    const data = await getJson<RokJob[]>(ctx.fetch, "https://remoteok.com/api?tag=design");
    return data
      .filter((j) => j.id && j.url && j.position && ctx.wants(unmangle(j.position)))
      .map((j) => {
        const description = htmlToText(unmangle(j.description));
        const facts = factsFromText(description);
        const place = unmangle(j.location).trim();
        return {
          externalId: String(j.id),
          company: unmangle(j.company) || "Unknown company",
          title: unmangle(j.position).trim(),
          location: /remote/i.test(place) ? place : place ? `Remote (${place})` : "Remote",
          workplace: "remote" as const,
          url: j.url!,
          applyUrl: j.url!,
          posted: isoDate(j.date),
          postedAt: exactTime(j.date),
          yearsMin: facts.yearsMin,
          sponsorship: facts.sponsorship,
          salaryMin: (j.salary_min ?? 0) >= 30_000 ? j.salary_min! : facts.salaryMin,
          salaryMax: (j.salary_max ?? 0) >= 30_000 ? j.salary_max! : facts.salaryMax,
          description,
          via: "Remote OK",
        };
      });
  },
};
