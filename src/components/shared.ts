import type { Job, Stage } from "@/db/schema";
import type { ScoreProfile } from "@/lib/score";

export type BoardJob = Omit<Job, "createdAt" | "updatedAt"> & { createdAt: string };
export type BoardProfile = ScoreProfile & { hasResume: boolean };

export const STAGE_LABELS: [Stage, string][] = [
  ["inbox", "Inbox"],
  ["shortlist", "Shortlist"],
  ["applying", "Applying"],
  ["applied", "Applied"],
  ["interview", "Interviewing"],
  ["passed", "Passed"],
];
