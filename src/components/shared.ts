import type { Job, Stage } from "@/db/schema";
import type { ScoreProfile } from "@/lib/score";

export type BoardJob = Omit<Job, "createdAt" | "updatedAt" | "postedAt" | "description"> & { createdAt: string; postedAt: string | null };
export type BoardProfile = ScoreProfile & { hasResume: boolean };

export const STAGE_LABELS: [Stage, string][] = [
  ["inbox", "Inbox"],
  ["shortlist", "Shortlist"],
  ["applying", "Applying"],
  ["applied", "Applied"],
  ["interview", "Interviewing"],
  ["passed", "Passed"],
];

/** Choices for "how recently was it posted", as value, hours and label. */
export const POSTED_WITHIN = [
  ["12h", 12, "Past 12 hours"],
  ["24h", 24, "Past 24 hours"],
  ["3d", 72, "Past 3 days"],
  ["1w", 168, "Past week"],
  ["1m", 720, "Past month"],
] as const;
export type Within = "any" | (typeof POSTED_WITHIN)[number][0];

/**
 * Whether a role was posted in the chosen range. With only a date, it counts if any part of that day is in
 * range, so a new role isn't hidden by a guess. With no date at all it can't be placed, so it's left out.
 */
export function postedWithin(j: Pick<BoardJob, "posted" | "postedAt">, within: Within, now = Date.now()): boolean {
  const hours = POSTED_WITHIN.find(([v]) => v === within)?.[1];
  if (!hours) return true;
  const cutoff = now - hours * 3_600_000;
  if (j.postedAt) return Date.parse(j.postedAt) >= cutoff;
  if (!j.posted) return false;
  const [y, m, d] = j.posted.split("-").map(Number);
  return new Date(y, m - 1, d + 1).getTime() > cutoff;
}
