import type { FeedKind } from "@/db/schema";

/** One posting as a feed returns it, before it becomes a row in `jobs`. */
export type FeedJob = {
  externalId: string;
  company: string;
  title: string;
  location: string;
  workplace: "remote" | "hybrid" | "onsite" | "";
  url: string;
  applyUrl: string;
  posted: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  yearsMin: number | null;
  sponsorship: boolean | null;
  description: string;
  via: string;
};

export type FeedContext = {
  /** Called with each title before any per-job detail request, so feeds can skip work on irrelevant roles. */
  wants: (title: string) => boolean;
  fetch: typeof fetch;
};

export type Feed = {
  kind: FeedKind;
  name: string;
  /** How a person finds the token, shown on the Sources page. */
  hint: string;
  list: (token: string, label: string, ctx: FeedContext) => Promise<FeedJob[]>;
};

export class FeedError extends Error {}

export async function getJson<T>(f: typeof fetch, url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await f(url, {
      ...init,
      headers: { accept: "application/json", "user-agent": "Fitboard/0.1 (+https://github.com)", ...(init?.headers ?? {}) },
      signal: AbortSignal.timeout(20_000),
    });
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    throw new FeedError(timedOut ? "The board took too long to answer." : `Couldn't reach ${new URL(url).hostname}.`);
  }
  if (res.status === 404) throw new FeedError("Board not found. Check the token.");
  if (!res.ok) throw new FeedError(`The board answered ${res.status}.`);
  return (await res.json()) as T;
}
