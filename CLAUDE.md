# Fitboard: notes for Claude Code

Open-source, self-hosted job board for designers: pulls postings from company ATS boards daily, ranks them with generic rule checks (no AI). Claude reads and drafts are optional extras. The human always submits.

## Commands

- `npm run dev`: local server (needs `.env.local`, see `.env.example`; empty `APP_PASSWORD` skips login in dev)
- `npm run lint`: TypeScript check (`tsc --noEmit`). Run it after every change.
- `npm run build`: production build. Run it before committing.
- `npm run db:generate -- --name <change>`: after editing `src/db/schema.ts`, creates SQL in `drizzle/`. Commit the SQL.
- `npm run db:migrate`: applies migrations (Vercel runs this in `vercel-build`).
- `npm run feeds:test`: hits the live board APIs to check the adapters still parse them.

## Map

- `src/db/schema.ts`: tables `profile` (single row, id 1), `sources` (boards to follow), `jobs`.
- `src/lib/score.ts`: the scoring engine. Pure, runs on server and client. Keep it dependency-free.
- `src/lib/places.ts`: which countries a location names, and where a remote job can be done from. Used by `score.ts`, so also pure and dependency-free. An unlimited or unclear "Remote" counts as open, so a good role isn't hidden by a guess.
- `src/lib/feeds/*`: one adapter per ATS, all returning `FeedJob`. Register new ones in `feeds/index.ts` and add the kind to `FEED_KINDS` in the schema. Set `many` on a board that covers many companies: it needs no token, joins the starter list, and syncs after single companies, one board at a time, in the order of `FEEDS`. It calls `ctx.partial()` when its list isn't complete, and sets `known` when a role can be read from the company's own board. Set `slow` on one that has to be read slowly, so it loads while others sync. `companies.ts` turns a one-company adapter and a list of companies (`*-companies.ts`) into a `many` board.
- `src/lib/text.ts`: HTML → text, and regex reading of years, pay and sponsorship from prose.
- `src/lib/sync.ts`: upserts feed results. It must never overwrite the person's fields (`stage`, `notes`, `ai`, `drafts`). Marks vanished roles `closedAt`, except for partial lists. Skips roles that another source already has, and physical-product or construction design jobs (`isPhysicalDesign` in `score.ts`).
- `src/lib/ai.ts`: all Anthropic calls. Uses a forced tool call for structured output. Model from `ANTHROPIC_MODEL`.
- `src/app/actions.ts`: every mutation. Each action calls `guard()` first, because server actions are public endpoints.
- `src/proxy.ts`: password gate (Next 16 renamed middleware to proxy). `/api/cron/sync` is excluded and checks `CRON_SECRET` itself.
- `src/app/api/description`: one job's description, loaded when it's opened. The board page leaves descriptions out, because they'd make it several MB.
- `src/components/*`: client UI. `shared.ts` holds the stage list and serialized types.

## Design language

Plain and neutral, on purpose: the owner asked for no decorative styling. White page, grey borders, Inter only, 24px semibold page titles, 6-8px radii, no gradients, orbs or shadows. The score is a small tinted number (`.score[data-tone]`). Colour only signals state. Tokens are in `src/app/globals.css` under `@theme`.

## Rules

- The fit score comes only from `score.ts`. Claude's read must never change it, and Claude runs only when asked.
- The app must be fully usable without `ANTHROPIC_API_KEY`.
- Never auto-submit applications or add anything that does so without an explicit human click.
- Claude prompts must never invent candidate experience; drafts use placeholders instead.
- Values from feeds and Claude are untrusted text. Render them as text, and only link `https://` URLs.
- Keep feeds polite: no more than 4 boards at a time, 20 s timeouts, and detail requests only for titles that pass `wants()`. Lever gets one request a second and Workable's search a single request per sync. Check a site's robots.txt and terms before adding it, and never work around a CAPTCHA or block.
