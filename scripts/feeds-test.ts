// Quick check that each feed adapter still matches its board's API: npm run feeds:test
import { FEEDS } from "../src/lib/feeds";
import { looksLikeDesignRole } from "../src/lib/score";

const samples: [keyof typeof FEEDS, string][] = [
  ["greenhouse", "mercury"],
  ["ashby", "harvey"],
  ["lever", "leverdemo"],
  ["hn", "whoishiring"],
];

for (const [kind, token] of samples) {
  const t0 = Date.now();
  try {
    const all = await FEEDS[kind].list(token, token, { wants: () => true, fetch });
    const design = all.filter((j) => looksLikeDesignRole(j.title));
    const first = design[0] ?? all[0];
    console.log(`✓ ${kind}/${token}: ${all.length} roles, ${design.length} design (${Date.now() - t0} ms)`);
    if (first) console.log("   ", first.title, "|", first.location, "|", first.posted, "|", first.salaryMin, first.salaryMax, "|", first.url);
  } catch (e) {
    console.log(`✗ ${kind}/${token}: ${e instanceof Error ? e.message : e}`);
  }
}
