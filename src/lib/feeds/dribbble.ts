import { exactTime, isoDate, workplaceFrom } from "../text";
import { rssItems } from "./rss";
import { getText, type Feed, type FeedJob } from "./types";

/** Dribbble's public job feed. It gives a title, company, place and date, with no description. */
export const dribbble: Feed = {
  kind: "dribbble",
  name: "Dribbble",
  many: true,
  hint: "Design jobs posted on Dribbble",
  async list(_token, _label, ctx) {
    ctx.partial?.();
    const out: FeedJob[] = [];
    for (const get of rssItems(await getText(ctx.fetch, "https://dribbble.com/jobs.rss"))) {
      // "Acme is hiring for a position of Senior Designer in Boston, MA"
      const [, company, title, location = ""] = get("title").match(/^(.+?) is hiring for a position of (.+?)(?: in ((?:(?! in ).)+))?$/) ?? [];
      const url = get("link").split("?")[0];
      if (!title || !url || !ctx.wants(title)) continue;
      out.push({
        externalId: url.match(/\/jobs\/(\d+)/)?.[1] ?? url,
        company,
        title,
        location,
        workplace: workplaceFrom(location),
        url,
        applyUrl: url,
        posted: isoDate(get("pubDate")),
        postedAt: exactTime(Date.parse(get("pubDate"))),
        salaryMin: null,
        salaryMax: null,
        yearsMin: null,
        sponsorship: null,
        description: "",
        via: "Dribbble",
      });
    }
    return out;
  },
};
