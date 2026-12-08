# Tashbek

Where startup partnerships are found, structured and tracked — from first contact to a signed agreement with vesting.

This is the V1 web app described in the *Startup Ecosystem Platform — Product Strategy & PRD*: two sides (founders and builders), one region (Egypt first), seeded through accelerator partnerships. Investors and programs appear as directory data, not as serviced customers.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000. All data is fictional seed data in `src/lib/seed.ts`; no backend is needed yet.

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
- `src/lib/seed.ts` — fictional launch-region data
- `supabase/migrations/0001_init.sql` — Postgres schema with the PRD's database-level rules and row-level security

## Database rules enforced in SQL

The migration was applied to a local Postgres 16 with a stub `auth` schema, and each rule was checked:

- An opportunity cannot be `published` without a complete terms payload.
- Declining an application requires a reason.
- Intro requests need a message of at least 80 characters and always have an expiry.
- Verifications and the audit log are append-only; confirmed contributions are immutable.
- Gated opportunity detail lives in its own table and is readable only by the startup's members and by requesters whose intro was accepted.

## Stack

Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · IBM Plex Sans + IBM Plex Sans Arabic. Layout uses logical CSS properties throughout, so RTL is a `dir` attribute rather than a second stylesheet. Planned backend: Supabase (Postgres, Auth, Realtime, Storage, pgvector) on Vercel.

## Next steps

1. Connect Supabase: create the project, apply the migration, replace `src/lib/seed.ts` reads with queries.
2. Auth and real intro credits, replacing the localStorage demo state.
3. Arabic translation and the `/ar` locale prefix.
4. Nightly match precomputation and the weekly digest email.
5. Verification queue and the admin console.
