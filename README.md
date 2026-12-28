# Fitboard

**Design roles from the job boards you follow, ranked by how well they fit you.**

Job hunting means drowning in tabs. Fitboard checks the boards of companies you care about every day, keeps the design roles, and ranks them with a score you can actually read: six transparent checks plus a written read from Claude. You stay in control of every application. Fitboard never submits anything for you.

![Fitboard board view](docs/screenshot.png)

## What it does

- **Pulls live roles daily** from Greenhouse, Ashby, Lever, SmartRecruiters and Workable boards, plus Hacker News "Who is hiring". Add a company by its board token, or paste any job link.
- **Scores every role, and shows its work.** Role, level, location, pay, visa and freshness checks each show pass, warn or fail and their points. Claude adds a read: what's in your favor, the gaps, red flags, and the angle to lead with.
- **Catches bad fits early.** A dealbreaker (wrong city, pay below your floor, no sponsorship when you need it) caps the score at 35. Stale posts are flagged, and roles that vanish from their board are marked as taken down.
- **Drafts your answers.** "Why this company", "why this role", a cover note and resume tweaks, written only from what's in your resume, with placeholders where you need to add a real example.
- **Tracks your pipeline:** Inbox → Shortlist → Applying → Applied → Interviewing → Passed. In Applying, you open the posting, paste your drafts, and press Submit yourself.

## Deploy your own (about 5 minutes)

You'll need a [Vercel](https://vercel.com) account and an [Anthropic API key](https://console.anthropic.com).

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fyutongchen0922%2Furjobboard&env=ANTHROPIC_API_KEY,APP_PASSWORD,AUTH_SECRET,CRON_SECRET&envDescription=See%20.env.example%20for%20what%20each%20one%20does&project-name=fitboard)

1. Click **Deploy with Vercel** and fill in the four variables:
   - `ANTHROPIC_API_KEY`: your key
   - `APP_PASSWORD`: the password you'll use to open your board
   - `AUTH_SECRET` and `CRON_SECRET`: any long random strings (`openssl rand -hex 32`)
2. In the new project, open **Storage → Create Database → Neon (Postgres)** and connect it. That sets `DATABASE_URL`.
3. **Redeploy** (Deployments → ⋯ → Redeploy). Each build runs the database migrations first.
4. Open your site, sign in, go to **Sources → Add the starter list**, then **Sync now**.
5. Fill in **Profile** (years, salary floor, resume) and press **Save and re-score all**.

After that, Vercel Cron syncs every day at 14:17 UTC (see `vercel.json`).

## Run it locally

```bash
git clone https://github.com/yutongchen0922/urjobboard fitboard && cd fitboard
npm install
cp .env.example .env.local      # fill in DATABASE_URL, ANTHROPIC_API_KEY, APP_PASSWORD, AUTH_SECRET
npm run db:migrate
npm run dev                     # http://localhost:3000
```

Any Postgres works: Neon, Supabase, or `docker run -e POSTGRES_PASSWORD=pw -p 5432:5432 postgres:16`.
Leave `APP_PASSWORD` empty locally to skip the login.

`npm run feeds:test` checks that each feed adapter still matches its board's live API.

## Following a company

On **Sources**, pick the board type and enter the token from any of that company's job links:

| Board | Link looks like | Token |
| --- | --- | --- |
| Greenhouse | `job-boards.greenhouse.io/mercury/jobs/123` | `mercury` |
| Ashby | `jobs.ashbyhq.com/harvey/…` | `harvey` |
| Lever | `jobs.lever.co/leverdemo/…` | `leverdemo` |
| SmartRecruiters | `jobs.smartrecruiters.com/Visa/…` | `Visa` |
| Workable | `apply.workable.com/huggingface/j/…` | `huggingface` |

Or paste a job link in **Add a job** and tick "Also follow this company's board".
Workday, careers pages and anything else work through **Add a job**: Claude reads the page, or the text you paste.

## How scoring works

`src/lib/score.ts` holds the whole engine, and it runs in the browser, so changing your profile updates every score instantly.

| Check | Max | Notes |
| --- | --- | --- |
| Role | 25 | Matches your target titles |
| Level | 15 | Years asked vs. your years; flags staff and principal titles |
| Location | 25 | Preferred, less-ideal, or outside your list (a dealbreaker) |
| Pay | 15 | Against your salary floor (below it is a dealbreaker) |
| Visa | 10 | Only matters if you need sponsorship (no sponsorship is a dealbreaker) |
| Fresh | 10 | Days since posted; taken-down roles score 0 |

`fit = 45% rules + 55% Claude` once Claude has read the role (rules alone before that), capped at 35 if any dealbreaker applies.

## Costs

Syncing is free. Claude scores up to `MAX_AI_SCORES_PER_SYNC` new roles a day (default 25, batched 8 per request), plus whatever you score or draft by hand. What that costs depends on your model and how many roles you score, so check your usage in the Anthropic Console after the first few syncs. Set `ANTHROPIC_MODEL` to change the model.

## Stack

Next.js 16 (App Router, server actions) · Postgres with Drizzle ORM · Anthropic API · Tailwind CSS 4 · Vercel Cron. Single-owner auth: one password, a signed cookie, no user table.

## Roadmap

- [ ] Browser agent that fills application forms in parallel and stops before Submit (needs a worker outside Vercel's serverless functions; Playwright on Fly.io or Railway)
- [ ] Follow-up reminders and response-rate stats for Applied roles
- [ ] Interview prep pack per role
- [ ] Multi-user mode

## License

MIT. Inter and Inter Tight are bundled under the SIL Open Font License.
