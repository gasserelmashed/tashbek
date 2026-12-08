# Tashbek

Where startup partnerships are found, structured and tracked — from first contact to a signed agreement with vesting.

This is the V1 web app described in the *Startup Ecosystem Platform — Product Strategy & PRD*: two sides (founders and builders), one region (Egypt first), seeded through accelerator partnerships. Investors and programs appear as directory data, not as serviced customers.

## Run it

```bash
npm install
cp .env.example .env.local   # fill in your Supabase URL and publishable key
npm run dev
```

Open http://localhost:3000. Data lives in Supabase; the starting rows are fictional (`supabase/seed-data.ts`).

### Set up a Supabase project

1. Apply `supabase/migrations/*.sql` in order (SQL editor, or `supabase db push`).
2. Load the seed: `npx tsx scripts/generate-seed.ts > supabase/seed.sql`, then run that file.
3. Authentication → URL Configuration: set **Site URL** to your deployed URL and add `https://<your-domain>/auth/callback` to **Redirect URLs**, so confirmation emails come back to the app.

### Deploy on Vercel

Import the GitHub repo and set three environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`. Both Supabase values are public by design; access is controlled by row-level security.

## What's built

| Area | Routes | PRD reference |
| --- | --- | --- |
| Landing | `/` | Positioning, the five-step "structure the deal" sequence |
| Startup directory | `/startups`, `/startup/[slug]` | Faceted search, filter rail + preview pane, public indexable profiles |
| Opportunity marketplace | `/opportunities`, `/opportunities/[id]` | Terms on every card, staged disclosure, intro requests with credits |
| Opportunity composer | `/opportunities/new` | Terms required before publish, comparable ranges, autosave |
| Matching | `/matches` | Reciprocal rules engine, harmonic mean, explainable reasons, compatibility report |
| Onboarding | `/onboarding` | Three steps, no role choice up front, role facets, completeness meter |
| Person profiles | `/u/[handle]` | Public but contact-free, terms block, response rate |
| Dashboard, messages | `/dashboard`, `/messages` | Needs-action / suggestions / activity; messaging gated behind accepted intros |
| Startup workspace | `/s/[slug]` | Applicant pipeline board |
| Program console | `/p/[slug]` | Rubric scoring, reviewer conflict flags |
| Programs, investors | `/programs`, `/programs/[slug]`, `/investors` | Directory only; pre-seeded and claimable |
| Free templates | `/templates`, `/templates/[slug]` | Contributor, advisor and co-founder agreement outlines |
| Programmatic SEO | `/sector/[name]`, `/country/[name]`, `sitemap.xml`, `robots.txt` | Browse pages with canonical tags |

## Code map

- `src/lib/types.ts` — domain model (one user, many role facets)
- `src/lib/taxonomy.ts` — controlled vocabularies: skills, sectors, stages, archetypes
- `src/lib/matching.ts` — Stage 1 matching: hard filters, soft scoring, harmonic mean, reasons
- `src/lib/data.ts` — reads: the public catalog (cached with `"use cache"`, tag `catalog`), the signed-in viewer, intro access and inbox
- `src/app/actions.ts` — every write (sign in/up, onboarding, publish, intro requests, replies, messages)
- `src/lib/supabase/` — server, browser and session-less clients; `src/proxy.ts` refreshes the session cookie
- `supabase/migrations/` — schema, row-level security, and the SECURITY DEFINER write paths
- `supabase/seed-data.ts`, `scripts/generate-seed.ts` — fictional launch-region data and its SQL generator

## Database rules enforced in SQL

Each rule was checked against a local Postgres 16, and the full flow (sign in → onboarding → publish → intro request → accept → gated detail → messages) was run end to end against the live project:

- An opportunity cannot be `published` without a complete terms payload.
- Declining an application requires a reason.
- Intro requests need a message of at least 80 characters and always have an expiry.
- Verifications and the audit log are append-only; confirmed contributions are immutable.
- Gated opportunity detail lives in its own table and is readable only by the startup's members and by requesters whose intro was accepted; opening it is logged for the founder.
- Intro requests go through `request_intro()`, which meters 5 credits a month; declined and expired requests refund. An hourly `pg_cron` job expires unanswered requests after 7 days.
- Opportunities publish only through `publish_opportunity()`, which checks membership and sets dates and counters server-side.
- Users cannot change their own trust stats (verification tier, response rate) or an organization's verified flag.

## Stack

Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · IBM Plex Sans + IBM Plex Sans Arabic. Layout uses logical CSS properties throughout, so RTL is a `dir` attribute rather than a second stylesheet. Supabase (Postgres, Auth, row-level security, pg_cron), deployed on Vercel.

## Next steps

1. Applicant pipeline on `/s/[slug]` from real intro requests (it still shows suggested candidates).
2. Program console on `/p/[slug]` backed by real applications.
3. Arabic translation and the `/ar` locale prefix.
4. Nightly match precomputation and the weekly digest email.
5. Verification queue and the admin console.
