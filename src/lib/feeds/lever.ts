import { htmlToText, factsFromText, exactTime, isoDate, workplaceFrom } from "../text";
import { FeedError, getJson, type Feed, type FeedJob } from "./types";

type LeverJob = {
  id: string;
  text: string;
  categories?: { location?: string; allLocations?: string[]; commitment?: string };
  workplaceType?: string; // "remote" | "hybrid" | "on-site" | "unspecified"
  createdAt?: number;
  hostedUrl: string;
  applyUrl?: string;
  descriptionPlain?: string;
  lists?: { text?: string; content?: string }[];
  additionalPlain?: string;
  salaryRange?: { min?: number; max?: number; currency?: string; interval?: string };
};

/** Lever's robots.txt asks for a second between requests, so they all wait their turn here. */
let turn = Promise.resolve();
function getLever<T>(f: typeof fetch, url: string): Promise<T> {
  const mine = turn;
  turn = mine.then(() => new Promise((done) => setTimeout(done, 1000)));
  return mine.then(() => getJson<T>(f, url));
}

const hosts = ["https://api.lever.co", "https://api.eu.lever.co"];

export const lever: Feed = {
  kind: "lever",
  name: "Lever",
  hint: "The word after jobs.lever.co/ in a job link, e.g. leverdemo",
  async list(token, label, ctx) {
    let lastError: unknown;
    for (const host of hosts) {
      try {
        const data = await getLever<LeverJob[]>(ctx.fetch, `${host}/v0/postings/${encodeURIComponent(token)}?mode=json`);
        return data.filter((j) => ctx.wants(j.text)).map((j) => toJob(j, label));
      } catch (e) {
        lastError = e;
        if (!(e instanceof FeedError)) throw e;
      }
    }
    throw lastError;
  },
};

export function toJob(j: LeverJob, label: string): FeedJob {
  const description = [j.descriptionPlain, ...(j.lists ?? []).map((l) => `${l.text ?? ""}\n${htmlToText(l.content ?? "")}`), j.additionalPlain].filter(Boolean).join("\n\n");
  const facts = factsFromText(description);
  const yearly = j.salaryRange && (!j.salaryRange.interval || /year/i.test(j.salaryRange.interval)) && (!j.salaryRange.currency || j.salaryRange.currency === "USD");
  const location = (j.categories?.allLocations?.length ? j.categories.allLocations : [j.categories?.location]).filter(Boolean).join(" · ");
  return {
    externalId: j.id,
    company: label,
    title: j.text,
    location,
    workplace: workplaceFrom(j.workplaceType === "unspecified" ? "" : j.workplaceType, location),
    url: j.hostedUrl,
    applyUrl: j.applyUrl || j.hostedUrl,
    posted: isoDate(j.createdAt),
    postedAt: exactTime(j.createdAt),
    yearsMin: facts.yearsMin,
    sponsorship: facts.sponsorship,
    salaryMin: yearly ? (j.salaryRange?.min ?? null) : facts.salaryMin,
    salaryMax: yearly ? (j.salaryRange?.max ?? null) : facts.salaryMax,
    description,
    via: "Lever",
  };
}

export async function leverOne(f: typeof fetch, token: string, id: string, label = token) {
  for (const host of hosts) {
    try {
      return toJob(await getLever<LeverJob>(f, `${host}/v0/postings/${encodeURIComponent(token)}/${encodeURIComponent(id)}`), label);
    } catch (e) {
      if (!(e instanceof FeedError)) throw e;
    }
  }
  throw new FeedError("Posting not found on Lever.");
}
