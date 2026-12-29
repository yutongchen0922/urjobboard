import { pgTable, text, integer, boolean, timestamp, jsonb, serial, index } from "drizzle-orm/pg-core";

export const STAGES = ["inbox", "shortlist", "applying", "applied", "interview", "passed"] as const;
export type Stage = (typeof STAGES)[number];

export const FEED_KINDS = ["greenhouse", "ashby", "lever", "smartrecruiters", "workable", "hn", "greenhouse-all", "ashby-all", "lever-all", "gem", "rippling", "amazon", "workable-all", "smartrecruiters-all", "a16z", "speedrun", "ycombinator", "himalayas", "weworkremotely", "remoteok", "dribbble"] as const;
export type FeedKind = (typeof FEED_KINDS)[number];

/** One row, id = 1. The person whose board this is. */
export const profile = pgTable("profile", {
  id: integer("id").primaryKey().default(1),
  roles: text("roles").notNull().default("Product Designer, UX Designer, Design Engineer"),
  preferredLocations: text("preferred_locations").notNull().default("Remote"),
  okLocations: text("ok_locations").notNull().default(""),
  years: integer("years"),
  minPay: integer("min_pay"),
  needsVisa: boolean("needs_visa").notNull().default(false),
  workStyle: text("work_style").notNull().default("any"), // any | remote | hybrid
  portfolio: text("portfolio").notNull().default(""),
  resume: text("resume").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** A company job board to pull from every day. */
export const sources = pgTable("sources", {
  id: serial("id").primaryKey(),
  kind: text("kind").$type<FeedKind>().notNull(),
  token: text("token").notNull(), // board slug, e.g. "mercury" for job-boards.greenhouse.io/mercury
  label: text("label").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
  lastCount: integer("last_count"),
  lastError: text("last_error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type AiRead = {
  score: number;
  summary: string;
  strengths: string[];
  gaps: string[];
  flags: string[];
  pitch: string;
  basis: "resume" | "preferences";
  at: string;
};

export type Drafts = {
  whyCompany: string;
  whyRole: string;
  coverNote: string;
  resumeTweaks: string[];
  portfolioPick: string;
  at: string;
};

export const jobs = pgTable(
  "jobs",
  {
    id: text("id").primaryKey(), // "<kind>:<token>:<external id>" or "manual:<random>"
    sourceId: integer("source_id").references(() => sources.id, { onDelete: "set null" }),
    company: text("company").notNull(),
    title: text("title").notNull(),
    location: text("location").notNull().default(""),
    workplace: text("workplace").notNull().default(""), // remote | hybrid | onsite | ""
    url: text("url").notNull().default(""),
    applyUrl: text("apply_url").notNull().default(""),
    posted: text("posted"), // YYYY-MM-DD
    postedAt: timestamp("posted_at", { withTimezone: true }), // the exact time, when the board gives one
    salaryMin: integer("salary_min"),
    salaryMax: integer("salary_max"),
    yearsMin: integer("years_min"),
    sponsorship: boolean("sponsorship"),
    via: text("via").notNull().default(""),
    description: text("description").notNull().default(""),
    stage: text("stage").$type<Stage>().notNull().default("inbox"),
    notes: text("notes").notNull().default(""),
    ai: jsonb("ai").$type<AiRead>(),
    drafts: jsonb("drafts").$type<Drafts>(),
    stageAt: text("stage_at"),
    appliedAt: text("applied_at"),
    closedAt: text("closed_at"), // set when the posting disappears from its feed
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("jobs_stage_idx").on(t.stage), index("jobs_source_idx").on(t.sourceId)],
);

export type Job = typeof jobs.$inferSelect;
export type NewJob = typeof jobs.$inferInsert;
export type Profile = typeof profile.$inferSelect;
export type Source = typeof sources.$inferSelect;
