/**
 * Reads which parts of the world a location names, so "Remote - Canada" isn't
 * treated as remote for someone in the US. Pure, no dependencies: score.ts runs
 * it in the browser.
 */

export type Region = "us" | "canada" | "uk" | "europe" | "latam" | "apac" | "mea";

const REGION_NAMES: Record<Region, string> = {
  us: "the US",
  canada: "Canada",
  uk: "the UK",
  europe: "Europe",
  latam: "Latin America",
  apac: "Asia-Pacific",
  mea: "the Middle East or Africa",
};

/** Names that cover several regions. Taken out first, so "Latin America" doesn't also read as "America". */
const WIDE: [RegExp, Region[]][] = [
  [/\bnorth america\b/gi, ["us", "canada"]],
  [/\b(?:latin|south|central) america\b|\blatam\b/gi, ["latam"]],
  [/\b(?:the )?americas\b/gi, ["us", "canada", "latam"]],
  [/\bemea\b/gi, ["uk", "europe", "mea"]],
  [/\beuropean union\b|\beurozone\b/gi, ["europe"]],
  [/\beurope\b/gi, ["uk", "europe"]],
  [/\bapac\b|\basia\b|\boceania\b/gi, ["apac"]],
];

const NAMED: [RegExp, Region][] = [
  [/\bunited states\b|\bamerica\b|\bbay area\b|\bsilicon valley\b|\b(?:san francisco|san jose|san diego|san mateo|oakland|berkeley|palo alto|mountain view|menlo park|redwood city|sunnyvale|los angeles|new york|brooklyn|manhattan|seattle|portland|boston|austin|dallas|houston|chicago|denver|boulder|atlanta|miami|philadelphia|pittsburgh|phoenix|minneapolis|detroit|ann arbor|raleigh|nashville|salt lake city|washington|california|oregon|texas|colorado|illinois|massachusetts|florida|virginia|north carolina|pennsylvania|utah|michigan|minnesota|arizona|new jersey|new mexico)\b/i, "us"],
  [/\bcanada\b|\b(?:toronto|vancouver|montreal|montréal|ottawa|calgary|edmonton|waterloo|ontario|quebec|british columbia|alberta)\b/i, "canada"],
  [/\bunited kingdom\b|\bgreat britain\b|\b(?:england|scotland|wales|northern ireland|london|manchester|edinburgh|glasgow|bristol|leeds)\b/i, "uk"],
  [/\b(?:germany|france|spain|portugal|italy|netherlands|belgium|switzerland|austria|ireland|sweden|norway|denmark|finland|iceland|estonia|latvia|lithuania|poland|czech republic|czechia|slovakia|slovenia|hungary|romania|bulgaria|croatia|serbia|greece|ukraine|berlin|munich|hamburg|frankfurt|stuttgart|paris|madrid|barcelona|lisbon|porto|milan|rome|amsterdam|brussels|zurich|zürich|geneva|vienna|dublin|stockholm|oslo|copenhagen|helsinki|tallinn|warsaw|krakow|prague|budapest|bucharest|athens|kyiv)\b/i, "europe"],
  [/(?<!new )\bmexico\b|\b(?:brazil|argentina|colombia|chile|peru|uruguay|costa rica|são paulo|sao paulo|buenos aires|bogota|bogotá|santiago)\b/i, "latam"],
  [/\b(?:india|china|japan|south korea|korea|singapore|australia|new zealand|philippines|vietnam|indonesia|malaysia|thailand|taiwan|hong kong|pakistan|bangladesh|bangalore|bengaluru|mumbai|delhi|hyderabad|pune|tokyo|seoul|sydney|melbourne|beijing|shanghai|taipei|manila|jakarta|bangkok)\b/i, "apac"],
  [/\b(?:israel|tel aviv|united arab emirates|dubai|abu dhabi|saudi arabia|egypt|turkey|türkiye|istanbul|africa|nigeria|lagos|kenya|nairobi|cape town|johannesburg)\b/i, "mea"],
  // Short forms stay case-sensitive, so "join us" isn't a country.
  [/\bU\.?S\.?(?:A\b\.?|(?![A-Za-z]))|\b(?:SF|NYC|NY|LA|DC)\b/, "us"],
  [/\bU\.?K\b/, "uk"],
  [/\bEU\b/, "europe"],
  [/\bUAE\b/, "mea"],
];

const US_STATE = /,\s*(?:A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])\b/;

/** Every region a piece of text names, in a fixed order. */
export function regionsIn(text: string): Region[] {
  const found = new Set<Region>();
  let rest = text;
  for (const [re, regions] of WIDE) {
    rest = rest.replace(re, () => {
      regions.forEach((r) => found.add(r));
      return " ";
    });
  }
  for (const [re, region] of NAMED) if (re.test(rest)) found.add(region);
  // ", CA" and ", DE" are also country codes, so a state only counts when no country is named.
  if (!found.size && US_STATE.test(rest)) found.add("us");
  return (Object.keys(REGION_NAMES) as Region[]).filter((r) => found.has(r));
}

const REMOTE = /remote|anywhere|distributed/i;
const WORLD = /\bworld-?wide\b|\bglobal(?:ly)?\b|\bany country\b|anywhere in the world/i;

export const isRemote = (location: string) => REMOTE.test(location);

/**
 * Where a remote job can be done from, or null when the posting doesn't limit it.
 * "San Francisco · Remote (Asia)" is limited to Asia-Pacific: the office doesn't widen the remote part.
 */
export function remoteRegions(location: string): Region[] | null {
  const all = new Set<Region>();
  for (const part of location.split(/[·;|\n]/)) {
    const at = part.search(REMOTE);
    if (at < 0) continue;
    if (WORLD.test(part)) return null;
    // "Austin, TX or Remote (Canada)" is about Canada; "UK - Remote" only names it before.
    const after = regionsIn(part.slice(at));
    const regions = after.length ? after : regionsIn(part);
    if (!regions.length) return null;
    regions.forEach((r) => all.add(r));
  }
  return all.size ? [...all] : null;
}

/**
 * Where a person's "Remote" entry means. "Remote Canada" says so itself. A bare "Remote" follows
 * their other locations, or the US if there are none. Null means anywhere, including when none of
 * their other locations is a place we know.
 */
export function homeRegions(entry: string, otherPlaces: string[]): Region[] | null {
  const own = regionsIn(entry.toUpperCase());
  if (own.length) return own;
  if (WORLD.test(entry) || /anywhere/i.test(entry)) return null;
  const places = otherPlaces.filter((p) => !isRemote(p));
  if (!places.length) return ["us"];
  const known = new Set(places.flatMap((p) => regionsIn(p.toUpperCase())));
  return known.size ? [...known] : null;
}

export const regionNames = (regions: Region[]) => regions.map((r) => REGION_NAMES[r]).join(", ");
