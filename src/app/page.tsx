import { desc, getTableColumns } from "drizzle-orm";
import { db, getProfile, schema } from "@/db";
import { aiConfigured } from "@/lib/ai";
import { Board, type BoardJob } from "@/components/Board";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // "Sync now" runs from this page

// Descriptions make up most of the data, so a job's own is loaded when it's opened.
const { description: _, ...listColumns } = getTableColumns(schema.jobs);

export default async function Home() {
  const [profile, rows, sources] = await Promise.all([
    getProfile(),
    db.select(listColumns).from(schema.jobs).orderBy(desc(schema.jobs.createdAt)),
    db.select({ id: schema.sources.id, lastSyncAt: schema.sources.lastSyncAt }).from(schema.sources),
  ]);
  const jobs: BoardJob[] = rows.map(({ createdAt, updatedAt, postedAt, ...j }) => ({ ...j, createdAt: createdAt.toISOString(), postedAt: postedAt?.toISOString() ?? null }));
  const lastSync = sources.map((s) => s.lastSyncAt?.getTime() ?? 0).reduce((a, b) => Math.max(a, b), 0);
  return (
    <Board
      jobs={jobs}
      profile={{
        roles: profile.roles,
        preferredLocations: profile.preferredLocations,
        okLocations: profile.okLocations,
        years: profile.years,
        minPay: profile.minPay,
        needsVisa: profile.needsVisa,
        workStyle: profile.workStyle,
        hasResume: Boolean(profile.resume),
      }}
      sourceCount={sources.length}
      lastSync={lastSync ? new Date(lastSync).toISOString() : null}
      aiReady={aiConfigured()}
    />
  );
}
