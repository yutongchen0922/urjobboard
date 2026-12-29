import { decodeEntities } from "../text";

/** Reads the items of an RSS feed. Small on purpose: it covers the plain tags job feeds use. */
export function rssItems(xml: string): ((tag: string) => string)[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item]) => (tag) => {
    const raw = item.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`))?.[1].trim() ?? "";
    const cdata = raw.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/);
    return cdata ? cdata[1].trim() : decodeEntities(raw);
  });
}
