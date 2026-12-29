import { exactTime, factsFromText, htmlToText, isoDate, workplaceFrom } from "../text";
import { getJson, type Feed, type FeedJob } from "./types";

type Listed = { uuid: string; name: string; url: string; workLocation?: { label?: string } };
type Detail = { description?: { company?: string; role?: string }; workLocations?: string[]; createdOn?: string; companyName?: string };

/** One company's jobs, from Rippling's public job board API. */
export const ripplingBoard: Feed["list"] = async (token, label, ctx) => {
  const base = `https://api.rippling.com/platform/api/ats/v1/board/${encodeURIComponent(token)}/jobs`;
  const listed = await getJson<Listed[]>(ctx.fetch, base);
  // A role is listed once for each of its locations.
  const roles = new Map(listed.filter((j) => ctx.wants(j.name)).map((j) => [j.uuid, j]));
  const out: FeedJob[] = [];
  for (const j of [...roles.values()].slice(0, 40)) {
    const d = await getJson<Detail>(ctx.fetch, `${base}/${encodeURIComponent(j.uuid)}`).catch((): Detail => ({}));
    const description = htmlToText([d.description?.role, d.description?.company].filter(Boolean).join("\n"));
    const places = d.workLocations?.length ? d.workLocations : listed.filter((x) => x.uuid === j.uuid).map((x) => x.workLocation?.label ?? "");
    const location = [...new Set(places.filter(Boolean))].join(" · ");
    out.push({
      externalId: j.uuid,
      company: d.companyName || label,
      title: j.name,
      location,
      workplace: workplaceFrom(location),
      url: j.url,
      applyUrl: j.url,
      posted: isoDate(d.createdOn),
      postedAt: exactTime(d.createdOn),
      ...factsFromText(description),
      description,
      via: "Rippling",
    });
  }
  return out;
};
