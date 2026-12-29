import { exactTime, factsFromText, htmlToText, isoDate } from "../text";
import { rssItems } from "./rss";
import { getText, type Feed, type FeedJob } from "./types";

/** We Work Remotely's public design feed. */
export const weworkremotely: Feed = {
  kind: "weworkremotely",
  name: "We Work Remotely",
  many: true,
  hint: "Remote design jobs",
  async list(_token, _label, ctx) {
    ctx.partial?.();
    const out: FeedJob[] = [];
    for (const get of rssItems(await getText(ctx.fetch, "https://weworkremotely.com/categories/remote-design-jobs.rss"))) {
      const [, company, title] = get("title").match(/^(.+?):\s+(.+)$/) ?? [];
      const url = get("link").split("?")[0];
      if (!title || !url || !ctx.wants(title)) continue;
      const country = get("country").replace(/[^\p{L}\s,.-]/gu, "").trim();
      const description = htmlToText(get("description"));
      out.push({
        externalId: url.split("/").pop()!,
        company,
        title,
        location: `Remote (${country || get("region") || "Anywhere in the World"})`,
        workplace: "remote",
        url,
        applyUrl: url,
        posted: isoDate(get("pubDate")),
        postedAt: exactTime(Date.parse(get("pubDate"))),
        ...factsFromText(description),
        description,
        via: "We Work Remotely",
      });
    }
    return out;
  },
};
