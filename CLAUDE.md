# Fitboard: notes for Claude Code

Open-source, self-hosted job board for designers: pulls postings from company ATS boards daily, ranks them with transparent rule checks plus a Claude read, drafts application answers. The human always submits.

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
- `src/lib/feeds/*`: one adapter per ATS, all returning `FeedJob`. Register new ones in `feeds/index.ts` and add the kind to `FEED_KINDS` in the schema.
- `src/lib/text.ts`: HTML → text, and regex reading of years, pay and sponsorship from prose.
- `src/lib/sync.ts`: upserts feed results. It must never overwrite the person's fields (`stage`, `notes`, `ai`, `drafts`). Marks vanished roles `closedAt`.
- `src/lib/ai.ts`: all Anthropic calls. Uses a forced tool call for structured output. Model from `ANTHROPIC_MODEL`.
- `src/app/actions.ts`: every mutation. Each action calls `guard()` first, because server actions are public endpoints.
- `src/proxy.ts`: password gate (Next 16 renamed middleware to proxy). `/api/cron/sync` is excluded and checks `CRON_SECRET` itself.
- `src/components/*`: client UI. `shared.ts` holds the stage list and serialized types.

## Design language

Warm off-white canvas (`#fdfcfc`), black ink, light display type (Inter Tight 300, tight tracking), Inter body, pill buttons (`.btn-dark`, `.btn-light`), soft-grey segmented controls (`.seg`), white cards with hairline ring shadows, and grainy gradient **orbs** that carry the fit score (`.orb[data-tone]`: strong = warm orange, ok = lilac, weak = stone, deal = grey). Tokens live in `src/app/globals.css` under `@theme`. Colour appears only in the orbs; everything else is monochrome.

## Rules

- Never auto-submit applications or add anything that does so without an explicit human click.
- Claude prompts must never invent candidate experience; drafts use placeholders instead.
- Values from feeds and Claude are untrusted text. Render them as text, and only link `https://` URLs.
- Keep feeds polite: no more than 4 boards at a time, 20 s timeouts, and detail requests only for titles that pass `wants()`.
