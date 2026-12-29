import { exactTime, factsFromText, htmlToText, isoDate, workplaceFrom } from "../text";
import { getJson, type Feed } from "./types";

type GemJob = {
  id: string;
  title: string;
  absolute_url: string;
  content?: string;
  first_published_at?: string | null;
  created_at?: string | null;
  location?: { name?: string } | null;
  location_type?: string | null; // "remote" | "hybrid" | "in_office"
};

/** One company's jobs, from Gem's public job board API. */
export const gemBoard: Feed["list"] = async (token, label, ctx) => {
  const jobs = await getJson<GemJob[]>(ctx.fetch, `https://api.gem.com/job_board/v0/${encodeURIComponent(token)}/job_posts/`);
  return jobs.filter((j) => ctx.wants(j.title)).map((j) => {
    const description = htmlToText(j.content ?? "");
    const place = j.location?.name ?? "";
    const published = j.first_published_at ?? j.created_at;
    return {
      externalId: j.id,
      company: label,
      title: j.title,
      location: j.location_type === "remote" && !/remote/i.test(place) ? (place ? `Remote (${place})` : "Remote") : place,
      workplace: workplaceFrom(j.location_type?.replace("in_office", "onsite"), place),
      url: j.absolute_url,
      applyUrl: j.absolute_url,
      posted: isoDate(published),
      postedAt: exactTime(published),
      ...factsFromText(description),
      description,
      via: "Gem",
    };
  });
};
