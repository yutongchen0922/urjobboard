import { exactTime, factsFromText, htmlToText, isoDate, workplaceFrom } from "../text";
import { getJson, type Feed } from "./types";

type Job = {
  id: string;
  title: string;
  url: string;
  description?: string;
  requirementsSection?: string;
  benefitsSection?: string;
  locations?: string[]; // "TELECOMMUTE" marks remote roles
  workplace?: string;
  created?: string;
  company?: { title?: string };
};

/**
 * New design roles from Workable's own job search, which covers every company that uses it. Workable allows about
 * one request a minute, so each sync makes a single one, for the past 3 days. Daily syncs build up the full list.
 */
export const workableAll: Feed = {
  kind: "workable-all",
  name: "Workable",
  many: true,
  hint: "New design jobs from every company on Workable, added at each sync",
  async list(_token, _label, ctx) {
    ctx.partial?.(); // Older roles are left out, so a missing role may still be open.
    const page = await getJson<{ jobs?: Job[] }>(ctx.fetch, "https://jobs.workable.com/api/v1/jobs?query=product%20designer&day_range=3");
    // Some companies post one role again for every city, so only the first is kept.
    const seen = new Set<string>();
    const jobs = (page.jobs ?? []).filter((j) => {
      const key = `${j.company?.title}|${j.title}`;
      return ctx.wants(j.title) && !seen.has(key) && seen.add(key);
    });
    return jobs.map((j) => {
      const description = htmlToText([j.description, j.requirementsSection, j.benefitsSection].filter(Boolean).join("\n"));
      const places = (j.locations ?? []).filter((l) => l !== "TELECOMMUTE");
      const remote = places.length < (j.locations?.length ?? 0) || j.workplace === "remote";
      return {
        externalId: j.id,
        company: j.company?.title ?? "",
        title: j.title,
        location: remote ? (places.length ? `Remote (${places.join(" · ")})` : "Remote") : places.join(" · "),
        workplace: workplaceFrom(j.workplace?.replace("on_site", "onsite"), remote || null),
        url: j.url,
        applyUrl: j.url,
        posted: isoDate(j.created),
        postedAt: exactTime(j.created),
        ...factsFromText(description),
        description,
        via: "Workable",
      };
    });
  },
};
