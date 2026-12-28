import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import { FEEDS } from "@/lib/feeds";
import { Sources } from "@/components/Sources";

export const dynamic = "force-dynamic";

export default async function SourcesPage() {
  const rows = await db.select().from(schema.sources).orderBy(asc(schema.sources.label));
  return (
    <main className="mx-auto max-w-[1000px] px-5 pb-24 pt-10 sm:px-8 md:pt-16">
      <h1 className="display text-[40px] sm:text-[48px]">Boards you follow</h1>
      <p className="mt-3 max-w-[62ch] text-[17px] text-mute">Fitboard checks each of these every day and keeps the design roles. When a role disappears from its board, it's marked as taken down so it stops looking open.</p>
      <Sources
        sources={rows.map((s) => ({ id: s.id, kind: s.kind, token: s.token, label: s.label, enabled: s.enabled, lastSyncAt: s.lastSyncAt?.toISOString() ?? null, lastCount: s.lastCount, lastError: s.lastError }))}
        kinds={Object.values(FEEDS).map((f) => ({ kind: f.kind, name: f.name, hint: f.hint }))}
      />
    </main>
  );
}
