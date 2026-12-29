import { htmlToText, factsFromText, exactTime, isoDate, workplaceFrom } from "../text";
import { regionsIn } from "../places";
import { looksLikeDesignRole } from "../score";
import { getJson, type Feed, type FeedJob } from "./types";

type Hit = { objectID: string; title: string };
type Item = { id: number; text?: string | null; created_at?: string; children?: Item[] };

const PLACE = /remote|on-?site|hybrid|san francisco|\bsf\b|bay area|new york|nyc|seattle|london|berlin|austin|boston|toronto|europe|\busa?\b/i;
const STATE = /,\s*[A-Z]{2}\b/; // "Austin, TX"
// Capitalised on purpose: "Product Designer" in the body is an opening, "a designer in the loop" is not.
const ROLE = /\b(?:(?:Senior|Sr\.?|Staff|Lead|Principal|Founding)\s+)?(?:(?:Product|UX\/UI|UI\/UX|UX|UI|Interaction|Visual|Brand|Web|Motion|Graphic)\s+Designer|Design\s+(?:Engineer|Technologist|Lead|Manager))\b/g;

/** The first design opening named in the body. Reads the word before it too, so "Mechanical Design Engineer" is skipped. */
const roleInBody = (text: string) =>
  [...text.matchAll(ROLE)].find((m) => looksLikeDesignRole(`${text.slice(0, m.index).match(/[A-Za-z]+[ ]$/)?.[0] ?? ""}${m[0]}`))?.[0];

/** Headlines often list several jobs ("Full Stack Engineer, Product Designer, Copywriter"). Splits them, ignoring commas in brackets. */
const rolesIn = (part: string) =>
  part
    .split(/(?:[,;]|\s[+&/]\s|\sand\s)(?![^(]*\))/i)
    .map((s) => s.replace(/^\s*(?:and|full-?time|part-?time|contract)\s+/i, "").replace(/\b(designer|engineer|manager|lead)s\b/gi, "$1").trim())
    .filter((s) => s && s.split(/\s+/).length <= 9);

/** The monthly "Ask HN: Who is hiring?" thread. The token is ignored. */
export const hn: Feed = {
  kind: "hn",
  name: "Hacker News: Who is hiring",
  many: true,
  hint: "This month's hiring thread, mostly startups",
  async list(_token, _label, ctx) {
    const search = await getJson<{ hits: Hit[] }>(ctx.fetch, "https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=10");
    const story = search.hits.find((h) => /who is hiring/i.test(h.title));
    if (!story) return [];
    const thread = await getJson<Item>(ctx.fetch, `https://hn.algolia.com/api/v1/items/${story.objectID}`);
    const out: FeedJob[] = [];
    for (const c of thread.children ?? []) {
      if (!c.text) continue;
      // HN separates paragraphs with a bare <p>, so without this the whole post reads as its headline.
      const text = htmlToText(c.text.replace(/<p>/gi, "\n"));
      const first = text.split("\n")[0] ?? "";
      const parts = first.split("|").map((s) => s.trim()).filter(Boolean);
      const jobParts = parts.length > 1 ? parts.slice(1) : parts; // the first part is the company
      const titlePart = jobParts.find((p) => rolesIn(p).some(looksLikeDesignRole));
      const titled = titlePart ? rolesIn(titlePart).find(looksLikeDesignRole) : roleInBody(text);
      if (!titled || !ctx.wants(titled)) continue;
      const company = (parts[0] ?? "").replace(/\s*\(.*?\)\s*/g, " ").trim().slice(0, 60) || "HN company";
      const location = parts.filter((p) => p !== parts[0] && p !== titlePart && (PLACE.test(p) || STATE.test(p) || regionsIn(p).length > 0)).join(" · ").slice(0, 160);
      out.push({
        externalId: String(c.id),
        company,
        title: titled.slice(0, 120),
        location,
        workplace: workplaceFrom(location),
        url: `https://news.ycombinator.com/item?id=${c.id}`,
        applyUrl: `https://news.ycombinator.com/item?id=${c.id}`,
        posted: isoDate(c.created_at),
        postedAt: exactTime(c.created_at),
        ...factsFromText(text),
        description: text.slice(0, 6000),
        via: "Hacker News",
      });
    }
    return out;
  },
};
