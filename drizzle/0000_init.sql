CREATE TABLE "jobs" (
	"id" text PRIMARY KEY NOT NULL,
	"source_id" integer,
	"company" text NOT NULL,
	"title" text NOT NULL,
	"location" text DEFAULT '' NOT NULL,
	"workplace" text DEFAULT '' NOT NULL,
	"url" text DEFAULT '' NOT NULL,
	"apply_url" text DEFAULT '' NOT NULL,
	"posted" text,
	"salary_min" integer,
	"salary_max" integer,
	"years_min" integer,
	"sponsorship" boolean,
	"via" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"stage" text DEFAULT 'inbox' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"ai" jsonb,
	"drafts" jsonb,
	"stage_at" text,
	"applied_at" text,
	"closed_at" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profile" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"roles" text DEFAULT 'Product Designer, UX Designer, Design Engineer' NOT NULL,
	"preferred_locations" text DEFAULT 'Remote' NOT NULL,
	"ok_locations" text DEFAULT '' NOT NULL,
	"years" integer,
	"min_pay" integer,
	"needs_visa" boolean DEFAULT false NOT NULL,
	"work_style" text DEFAULT 'any' NOT NULL,
	"portfolio" text DEFAULT '' NOT NULL,
	"resume" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"token" text NOT NULL,
	"label" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"last_sync_at" timestamp with time zone,
	"last_count" integer,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "jobs_stage_idx" ON "jobs" USING btree ("stage");--> statement-breakpoint
CREATE INDEX "jobs_source_idx" ON "jobs" USING btree ("source_id");