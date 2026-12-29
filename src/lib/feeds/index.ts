import type { FeedKind } from "@/db/schema";
import { a16z } from "./a16z";
import { amazon } from "./amazon";
import { ashby } from "./ashby";
import { ashbyAll, gem, greenhouseAll, leverAll, rippling } from "./companies";
import { dribbble } from "./dribbble";
import { greenhouse } from "./greenhouse";
import { himalayas } from "./himalayas";
import { hn } from "./hn";
import { lever } from "./lever";
import { remoteok } from "./remoteok";
import { smartrecruiters } from "./smartrecruiters";
import { smartrecruitersAll } from "./smartrecruiters-all";
import { speedrun } from "./speedrun";
import { weworkremotely } from "./weworkremotely";
import { workable } from "./workable";
import { workableAll } from "./workable-all";
import { ycombinator } from "./ycombinator";
import type { Feed } from "./types";

/** Boards covering many companies come first. Their order is the order they sync in, so a company's own link wins over a repost. */
export const FEEDS: Record<FeedKind, Feed> = { "greenhouse-all": greenhouseAll, "ashby-all": ashbyAll, "lever-all": leverAll, gem, rippling, amazon, "workable-all": workableAll, "smartrecruiters-all": smartrecruitersAll, a16z, speedrun, ycombinator, himalayas, weworkremotely, remoteok, dribbble, hn, greenhouse, ashby, lever, smartrecruiters, workable };
export type { Feed, FeedJob } from "./types";
export { parseJobUrl } from "./url";

/** The starter list: job boards that each cover many companies. */
export const STARTER_SOURCES: { kind: FeedKind; token: string; label: string }[] = Object.values(FEEDS)
  .filter((f) => f.many)
  .map((f) => ({ kind: f.kind, token: f.kind === "hn" ? "whoishiring" : "all", label: f.name }));
