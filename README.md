# Fitboard

**Design roles from the job boards you follow, ranked by how well they fit you.**

Job hunting means drowning in tabs. Fitboard checks job boards covering hundreds of companies every day, keeps the design roles, and ranks them with a score you can actually read: six plain checks that add up to 100, no AI needed. You stay in control of every application. Fitboard never submits anything for you.

![Fitboard board view](docs/screenshot.png)

## What it does

- **Pulls live roles daily** from boards that cover many companies: Greenhouse, Ashby and Lever (650+ companies between them), SmartRecruiters, Workable, Rippling, Gem, Amazon, a16z's portfolio, a16z speedrun, Y Combinator, Himalayas, We Work Remotely, Remote OK, Dribbble and Hacker News "Who is hiring". You can also follow one company on Greenhouse, Ashby, Lever, SmartRecruiters or Workable, or paste any job link.
- **Skips reposts.** A role found on several boards is kept once, from the company's own page when possible.
- **Scores every role, and shows its work.** Role, level, location, pay, visa and freshness checks each show pass, warn or fail and their points.
- **Catches bad fits early.** A dealbreaker (wrong city, pay below your floor, no sponsorship when you need it) caps the score at 35. Stale posts are flagged, and roles that vanish from their board are marked as taken down.
- **Optional: Claude reads and drafts.** Add an Anthropic API key to get a written second opinion on a role (it never changes the score) and draft answers: "Why this company", "why this role", a cover note and resume tweaks, written only from what's in your resume, with placeholders where you need to add a real example.
- **Filters by posting time:** past 12 hours, 24 hours, 3 days, week or month. Boards sync once a day, so press Sync now for the latest before using the shorter ranges.
- **Tracks your pipeline:** Inbox → Shortlist → Applying → Applied → Interviewing → Passed. In Applying, you open the posting, paste your drafts, and press Submit yourself.

## Deploy your own (about 5 minutes)

You'll need a [Vercel](https://vercel.com) account. An [Anthropic API key](https://console.anthropic.com) is optional. Everyone who deploys uses their own accounts, database and key.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fyutongchen0922%2Furjobboard&env=APP_PASSWORD,AUTH_SECRET,CRON_SECRET&envDescription=See%20.env.example%20for%20what%20each%20one%20does&project-name=fitboard)

1. Click **Deploy with Vercel** and fill in the three variables:
   - `APP_PASSWORD`: the password you'll use to open your board
   - `AUTH_SECRET` and `CRON_SECRET`: any long random strings (`openssl rand -hex 32`)
2. In the new project, open **Storage → Create Database → Neon (Postgres)** and connect it. That sets `DATABASE_URL`.
3. **Redeploy** (Deployments → ⋯ → Redeploy). Each build runs the database migrations first.
4. Open your site, sign in, go to **Sources → Add the starter list**, then **Sync now**.
5. Fill in **Profile** (years, salary floor, locations) and press **Save**.
6. Optional: add `ANTHROPIC_API_KEY` under Settings → Environment Variables and redeploy to turn on Claude.

After that, Vercel Cron syncs every day at 14:17 UTC (see `vercel.json`).

## Run it locally

```bash
git clone https://github.com/yutongchen0922/urjobboard fitboard && cd fitboard
npm install
cp .env.example .env.local      # fill in DATABASE_URL; the rest is optional locally
npm run db:migrate
npm run dev                     # http://localhost:3000
```

Any Postgres works: Neon, Supabase, or `docker run -e POSTGRES_PASSWORD=pw -p 5432:5432 postgres:16`.
Leave `APP_PASSWORD` empty locally to skip the login.

`npm run feeds:test` checks that each feed adapter still matches its board's live API.

## Job boards

The starter list adds every board that covers many companies. They need no token.

- **Greenhouse, Ashby, Lever, Rippling and Gem** have no search across companies, so each reads a list in `src/lib/feeds/`, such as `greenhouse-companies.ts`. Add a line to include another company. Lever asks for a second between requests, so it takes about a minute.
- **Workable** covers every company that uses it, but allows about one request a minute. Each sync adds up to 20 new roles, so its list grows over time.
- **SmartRecruiters** covers the past two months from every company that uses it.
- **Amazon** covers the Design category on amazon.jobs.
- **a16z** covers the past month of design roles.
- **a16z speedrun** covers startups in a16z's accelerator and other tech companies.
- **Himalayas, We Work Remotely, Remote OK and Dribbble** list their newest roles. Their links go to that site's listing, which their terms ask for.
- **Y Combinator** only gives a rough posting date, such as "2 months ago".

LinkedIn, Indeed, Jobvite, BambooHR and Lenny's Jobs (run by TrueUp) don't allow automated reading, and Workday sites answer it with a CAPTCHA, so they aren't included. Add those jobs yourself with **Add a job**.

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
Workday, careers pages and anything else work through **Add a job**: with an API key set, Claude reads the page or the text you paste.

## How scoring works

`src/lib/score.ts` holds the whole engine, and it runs in the browser, so changing your profile updates every score instantly.

| Check | Max | Notes |
| --- | --- | --- |
| Role | 25 | Matches your target titles |
| Level | 15 | Years asked vs. your years; flags staff and principal titles |
| Location | 25 | Preferred, less-ideal, or outside your list (a dealbreaker). "Remote" only counts jobs you can do from your country: it follows your other locations, or the US if you list none. Write "Remote Canada" or "Remote worldwide" to change that |
| Pay | 15 | Against your salary floor (below it is a dealbreaker) |
| Visa | 10 | Only matters if you need sponsorship (no sponsorship is a dealbreaker) |
| Fresh | 10 | Days since posted; taken-down roles score 0 |

The score is the sum of the six checks, capped at 35 if any dealbreaker applies. 80 and up is a strong fit, 60 to 79 is worth a look.

## Costs

Syncing and scoring use no paid API. Claude runs only when you ask for a read or a draft, on your own key. To have it read new roles after each sync, set `MAX_AI_SCORES_PER_SYNC` above 0. Set `ANTHROPIC_MODEL` to change the model.

## Stack

Next.js 16 (App Router, server actions) · Postgres with Drizzle ORM · Anthropic API · Tailwind CSS 4 · Vercel Cron. Single-owner auth: one password, a signed cookie, no user table.

## Roadmap

- [ ] Browser agent that fills application forms in parallel and stops before Submit (needs a worker outside Vercel's serverless functions; Playwright on Fly.io or Railway)
- [ ] Follow-up reminders and response-rate stats for Applied roles
- [ ] Interview prep pack per role
- [ ] Multi-user mode

## License

MIT. Inter is bundled under the SIL Open Font License.
