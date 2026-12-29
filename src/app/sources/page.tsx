import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import { FEEDS } from "@/lib/feeds";
import { Sources } from "@/components/Sources";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // "Sync now" runs from this page

export default async function SourcesPage() {
  const rows = await db.select().from(schema.sources).orderBy(asc(schema.sources.label));
  return (
    <main className="mx-auto max-w-[1000px] px-5 pb-24 pt-8 sm:px-8">
      <h1 className="display text-[24px]">Boards you follow</h1>
      <p className="mt-3 max-w-[62ch] text-[15px] text-mute">Fitboard checks each of these every day and keeps the design roles. Some boards cover many companies; you can also follow a single company.</p>
      <Sources
        sources={rows.map((s) => ({ id: s.id, kind: s.kind, token: s.token, label: s.label, enabled: s.enabled, lastSyncAt: s.lastSyncAt?.toISOString() ?? null, lastCount: s.lastCount, lastError: s.lastError }))}
        kinds={Object.values(FEEDS).map((f) => ({ kind: f.kind, name: f.name, hint: f.hint, many: !!f.many }))}
      />
    </main>
  );
}
