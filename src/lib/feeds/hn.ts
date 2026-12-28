import { htmlToText, factsFromText, isoDate, workplaceFrom } from "../text";
import { looksLikeDesignRole } from "../score";
import { getJson, type Feed, type FeedJob } from "./types";

type Hit = { objectID: string; title: string };
type Item = { id: number; text?: string | null; created_at?: string; children?: Item[] };

const PLACE = /remote|on-?site|hybrid|san francisco|\bsf\b|bay area|new york|nyc|seattle|london|berlin|austin|boston|toronto|europe|\busa?\b/i;
const STATE = /,\s*[A-Z]{2}\b/; // "Austin, TX"
const ROLE = /\b((?:senior|sr\.?|staff|lead|principal|founding)\s+)?(product|ux|ui|interaction|visual|brand)?\s*design(?:er| engineer)\b/i;

/** The monthly "Ask HN: Who is hiring?" thread. The token is ignored. */
export const hn: Feed = {
  kind: "hn",
  name: "Hacker News: Who is hiring",
  hint: "No token needed. Reads this month's thread.",
  async list(_token, _label, ctx) {
    const search = await getJson<{ hits: Hit[] }>(ctx.fetch, "https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=10");
    const story = search.hits.find((h) => /who is hiring/i.test(h.title));
    if (!story) return [];
    const thread = await getJson<Item>(ctx.fetch, `https://hn.algolia.com/api/v1/items/${story.objectID}`);
    const out: FeedJob[] = [];
    for (const c of thread.children ?? []) {
      if (!c.text) continue;
      const text = htmlToText(c.text);
      const first = text.split("\n")[0] ?? "";
      const parts = first.split("|").map((s) => s.trim()).filter(Boolean);
      const titled = parts.find((p) => looksLikeDesignRole(p)) ?? text.match(ROLE)?.[0];
      if (!titled || !ctx.wants(titled)) continue;
      const company = (parts[0] ?? "").replace(/\s*\(.*?\)\s*/g, " ").trim().slice(0, 60) || "HN company";
      const location = parts.filter((p) => p !== parts[0] && p !== titled && (PLACE.test(p) || STATE.test(p))).join(" · ").slice(0, 160);
      out.push({
        externalId: String(c.id),
        company,
        title: titled.slice(0, 120),
        location,
        workplace: workplaceFrom(location),
        url: `https://news.ycombinator.com/item?id=${c.id}`,
        applyUrl: `https://news.ycombinator.com/item?id=${c.id}`,
        posted: isoDate(c.created_at),
        ...factsFromText(text),
        description: text.slice(0, 6000),
        via: "Hacker News",
      });
    }
    return out;
  },
};
