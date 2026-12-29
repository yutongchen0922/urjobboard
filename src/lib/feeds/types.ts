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
  /** The exact time, or null when the board only gives a date. */
  postedAt: Date | null;
  salaryMin: number | null;
  salaryMax: number | null;
  yearsMin: number | null;
  sponsorship: boolean | null;
  description: string;
  via: string;
  /** Set when a multi-company board links to a posting we can also read from the company's own board, so it's stored once. */
  known?: { kind: FeedKind; token: string; id: string };
};

export type FeedContext = {
  /** Called with each title before any per-job detail request, so feeds can skip work on irrelevant roles. */
  wants: (title: string) => boolean;
  fetch: typeof fetch;
  /** Call this when the list may be missing open roles, so roles that aren't in it aren't marked as taken down. */
  partial?: () => void;
};

export type Feed = {
  kind: FeedKind;
  name: string;
  /** Covers many companies, so it needs no token. */
  many?: true;
  /** Reads slowly because the board asks for it, so it loads while other boards sync. */
  slow?: true;
  /** How a person finds the token, shown on the Sources page. */
  hint: string;
  list: (token: string, label: string, ctx: FeedContext) => Promise<FeedJob[]>;
};

export class FeedError extends Error {}

async function get(f: typeof fetch, url: string, accept: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await f(url, {
      ...init,
      headers: { accept, "user-agent": "Fitboard/0.1 (+https://github.com)", ...(init?.headers ?? {}) },
      signal: AbortSignal.timeout(20_000),
    });
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    throw new FeedError(timedOut ? "The board took too long to answer." : `Couldn't reach ${new URL(url).hostname}.`);
  }
  if (res.status === 404) throw new FeedError("Board not found. Check the token.");
  if (!res.ok) throw new FeedError(`The board answered ${res.status}.`);
  return res;
}

export const getJson = async <T>(f: typeof fetch, url: string, init?: RequestInit): Promise<T> => (await get(f, url, "application/json", init)).json() as Promise<T>;
export const getText = async (f: typeof fetch, url: string): Promise<string> => (await get(f, url, "text/html, application/rss+xml")).text();
