import type { FeedKind } from "@/db/schema";
import { ashby } from "./ashby";
import { ASHBY_COMPANIES } from "./ashby-companies";
import { gemBoard } from "./gem";
import { GEM_COMPANIES } from "./gem-companies";
import { greenhouseSlim } from "./greenhouse";
import { GREENHOUSE_COMPANIES } from "./greenhouse-companies";
import { lever } from "./lever";
import { LEVER_COMPANIES } from "./lever-companies";
import { ripplingBoard } from "./rippling";
import { RIPPLING_COMPANIES } from "./rippling-companies";
import { FeedError, type Feed, type FeedJob } from "./types";

/**
 * These platforms have no search across companies, so each source reads a list of companies, four at a time.
 * `one` is the kind used when a single company on the platform is followed, so a role has the same id either way.
 */
function companyList(kind: FeedKind, name: string, companies: [token: string, name: string][], list: Feed["list"], one?: FeedKind): Feed {
  return {
    kind,
    name,
    many: true,
    hint: `${companies.length} companies that hire through ${name}`,
    async list(_token, _label, ctx) {
      const out: FeedJob[] = [];
      const queue = [...companies];
      let failed = 0;
      const work = async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          const [token, company] = next;
          try {
            const jobs = await list(token, company, ctx);
            out.push(...jobs.map((j) => (one ? { ...j, known: { kind: one, token, id: j.externalId } } : { ...j, externalId: `${token}:${j.externalId}` })));
          } catch {
            failed++;
          }
        }
      };
      await Promise.all([work(), work(), work(), work()]);
      if (failed === companies.length) throw new FeedError(`Couldn't reach ${name}.`);
      if (failed) ctx.partial?.();
      return out;
    },
  };
}

export const ashbyAll = companyList("ashby-all", "Ashby", ASHBY_COMPANIES, ashby.list, "ashby");
export const greenhouseAll = companyList("greenhouse-all", "Greenhouse", GREENHOUSE_COMPANIES, greenhouseSlim, "greenhouse");
export const leverAll: Feed = { ...companyList("lever-all", "Lever", LEVER_COMPANIES, lever.list, "lever"), slow: true };
export const gem = companyList("gem", "Gem", GEM_COMPANIES, gemBoard);
export const rippling = companyList("rippling", "Rippling", RIPPLING_COMPANIES, ripplingBoard);
