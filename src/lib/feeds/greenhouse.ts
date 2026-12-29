import { htmlToText, factsFromText, exactTime, isoDate, workplaceFrom } from "../text";
import { getJson, type Feed, type FeedJob } from "./types";

type GhJob = {
  id: number;
  title: string;
  absolute_url: string;
  updated_at?: string;
  first_published?: string | null;
  company_name?: string;
  location?: { name?: string };
  offices?: { name?: string }[];
  content?: string;
};

export const greenhouse: Feed = {
  kind: "greenhouse",
  name: "Greenhouse",
  hint: "The word after job-boards.greenhouse.io/ (or boards.greenhouse.io/) in a job link, e.g. mercury",
  async list(token, label, ctx) {
    const data = await getJson<{ jobs: GhJob[] }>(ctx.fetch, `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs?content=true`);
    return (data.jobs ?? []).filter((j) => ctx.wants(j.title)).map((j) => toJob(j, token, label));
  },
};

export function toJob(j: GhJob, token: string, label: string): FeedJob {
  const description = htmlToText(j.content ?? "");
  const url = j.absolute_url.replace(/^http:/, "https:"); // Some companies still list the old form.
  const location = j.location?.name || (j.offices ?? []).map((o) => o.name).filter(Boolean).join(" · ");
  return {
    externalId: String(j.id),
    company: j.company_name || label,
    title: j.title,
    location,
    workplace: workplaceFrom(location, (j.offices ?? []).map((o) => o.name).join(" ")),
    url,
    applyUrl: url,
    posted: isoDate(j.first_published ?? j.updated_at),
    postedAt: exactTime(j.first_published ?? j.updated_at),
    ...factsFromText(description),
    description,
    via: "Greenhouse",
  };
}

/** Reads the short list first, and the full one (several MB for a big company) only when it has a role we want. */
export const greenhouseSlim: Feed["list"] = async (token, label, ctx) => {
  const data = await getJson<{ jobs: GhJob[] }>(ctx.fetch, `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs`);
  return (data.jobs ?? []).some((j) => ctx.wants(j.title)) ? greenhouse.list(token, label, ctx) : [];
};

/** Single posting, for "Add a job" by link. */
export async function greenhouseOne(f: typeof fetch, token: string, id: string, label = token) {
  const j = await getJson<GhJob>(f, `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs/${encodeURIComponent(id)}`);
  return toJob(j, token, label);
}
