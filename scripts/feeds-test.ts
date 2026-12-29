// Quick check that each feed adapter still matches its board's API: npm run feeds:test
import type { FeedKind } from "../src/db/schema";
import { FEEDS, STARTER_SOURCES } from "../src/lib/feeds";
import { looksLikeDesignRole } from "../src/lib/score";

const samples: { kind: FeedKind; token: string }[] = [...STARTER_SOURCES, { kind: "greenhouse", token: "mercury" }, { kind: "ashby", token: "harvey" }, { kind: "lever", token: "leverdemo" }];

// Mostly different sites, so they can all run at once. Workable answers 429 if it was read in the past minute or so.
await Promise.all(
  samples.map(async ({ kind, token }) => {
    const t0 = Date.now();
    const many = FEEDS[kind].many;
    try {
      const jobs = await FEEDS[kind].list(token, token, { wants: many ? looksLikeDesignRole : () => true, fetch });
      const design = jobs.filter((j) => looksLikeDesignRole(j.title));
      const first = design[0] ?? jobs[0];
      console.log(`✓ ${kind}/${token}: ${many ? "" : `${jobs.length} roles, `}${design.length} design (${Date.now() - t0} ms)`);
      if (first) console.log("   ", first.company, "|", first.title, "|", first.location, "|", first.posted, "|", first.salaryMin, first.salaryMax, "|", first.url);
    } catch (e) {
      console.log(`✗ ${kind}/${token}: ${e instanceof Error ? e.message : e}`);
      process.exitCode = 1;
    }
  }),
);
