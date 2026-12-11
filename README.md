# Tashbek — Opportunity Matching Platform (V0)

Startups in Egypt and the Arab region create one structured company profile. The platform matches it against
opportunities (grants, accelerators, competitions, programs, events) and against other companies, explains every
match, and delivers the results in the app and by email. Arabic first (RTL), English second.

Built from *Build Spec — Opportunity Matching Platform V0*.

## Stack

- **Next.js 16** (App Router, Cache Components, `proxy.ts`), React 19, Tailwind 4, next-intl (`/ar`, `/en`)
- **Supabase**: Postgres with row-level security, Auth, Storage (company logos), `pg_cron` + `pg_net` for scheduling
- **Gemini API** (Google AI Studio free tier) for the AI matching pass; Claude (`@anthropic-ai/sdk`) and Vercel AI Gateway by config
- **Resend** + React Email for transactional email; optional **PostHog** analytics
- **Vercel** hosting; deploys from GitHub

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in the values (see the comments in the file)
npm run dev
```

Open http://localhost:3000 (it redirects to `/ar`).

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build, then scans the client bundle for leaked secrets |
| `npm test` | Vitest: matching rules, validation, message catalogue parity |
| `npm run typecheck` | `next typegen` + `tsc` |
| `npm run lint` | ESLint (also bans physical `ml-/pr-/left-` classes so RTL stays correct) |

## Set up Supabase

1. Apply `supabase/migrations/*.sql` in order (SQL editor or `supabase db push`). `0001` removes the previous prototype's tables.
2. Optional demo data: run `supabase/seed.sql` (20 fictional companies, 8 opportunities, an operator `operator@seed.invalid`). Seed users cannot sign in.
3. Background jobs: run once in the SQL editor, with the same value as `CRON_SECRET`:
   ```sql
   insert into private.app_settings (key, value) values
     ('site_url', 'https://your-domain'),
     ('worker_secret_sha256', encode(sha256(convert_to('<CRON_SECRET>', 'UTF8')), 'hex'))
   on conflict (key) do update set value = excluded.value;
   select vault.create_secret('<CRON_SECRET>', 'cron_secret');
   ```
   `pg_cron` then ticks every minute and calls `/api/cron/worker` when jobs are waiting.
4. **Authentication → URL Configuration**: Site URL = your domain; Redirect URLs = `https://your-domain/auth/callback` and `https://your-domain/auth/confirm`.
5. **Authentication → SMTP**: use a real SMTP sender (e.g. Resend: host `smtp.resend.com`, port 465, user `resend`, password = API key). The built-in sender allows only a few emails per hour, which makes sign-up fail under any real traffic.
6. Make yourself an operator: `update public.profiles set role = 'operator' where id = (select id from auth.users where email = 'you@example.com');`
7. Check RLS: run `supabase/tests/rls.sql` (it rolls back; any failure raises an exception naming the policy).

## Deploy on Vercel

Import the repo and set the variables from `.env.example`: at least the three `NEXT_PUBLIC_*` Supabase/site values,
`CRON_SECRET` and `UNSUBSCRIBE_TOKEN_SECRET`; then `GEMINI_API_KEY`, `RESEND_API_KEY` and `EMAIL_FROM`. In Resend, add a
webhook to `https://your-domain/api/email/webhook` and put its signing secret in `RESEND_WEBHOOK_SECRET`.

## How matching works

1. **Rules gate** (`src/lib/matching/filters.ts`): hard eligibility — country, stage, sector, legal registration,
   founder requirements, deadline. Each failed check is kept so the UI can say exactly why something doesn't fit.
2. **AI pass** (`src/lib/matching/ai.ts`): companies that pass the gate are scored 1–5 by Claude with a one-sentence
   reason in Arabic and English. Capped per run by `AI_MAX_CALLS_PER_RUN`.
   The default model is `gemini-3.5-flash-lite` on Google AI Studio's free tier (`GEMINI_API_KEY`). Calls are paced
   by one shared schedule in the database: `AI_REQUESTS_PER_MINUTE` (default 12) and `AI_REQUESTS_PER_DAY` (default
   400, counted per Pacific day, when Google resets). Set both to the limits AI Studio shows for the project. When the
   day's budget is used, or Google answers 429 for the per-day quota, the remaining jobs wait until after midnight
   Pacific; a per-minute 429 backs off for Google's retry delay. Without a key, jobs wait rather than fail.
   `AI_PROVIDER=anthropic` (with `ANTHROPIC_API_KEY`) or `AI_PROVIDER=gateway` (Vercel AI Gateway, paid credits)
   switch the route; `AI_MODEL` overrides the model. On the free tier Google may use what is sent to improve its
   products.
3. **Delivery**: matches at or above the threshold appear under *Matches*, trigger an in-app notification, and go
   into the weekly digest (Sunday 09:00 Cairo). Deadline reminders go out 7 and 2 days before closing.
   Company-to-company matches are held and released in a batch by the nightly job.

Jobs live in `public.job_queue`; the worker (`src/lib/jobs/runner.ts`) claims them in small batches.

## Map

| Area | Routes |
| --- | --- |
| Public | `/`, `/opportunities`, `/opportunities/[slug]`, `/companies`, `/companies/[slug]`, `/privacy`, `/terms` |
| Auth | `/signup`, `/login`, `/forgot-password`, `/reset-password`, `/auth/callback`, `/auth/confirm` |
| Founder | `/onboarding`, `/dashboard`, `/matches`, `/saved`, `/notifications`, `/settings/*` |
| Operator | `/admin`, `/admin/opportunities`, `/admin/companies`, `/admin/matches` |
| API | `/api/cron/worker`, `/api/unsubscribe`, `/api/email/*`, `/api/me/export`, `/api/admin/companies.csv` |

All pages live under `src/app/[locale]/`. Copy is in `messages/ar.json` and `messages/en.json`.
