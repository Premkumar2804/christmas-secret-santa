# Christmas Secret Santa — 3D Interactive Web Application

A production-ready, cinematic 3D Christmas Secret Santa application built with **Next.js App Router**, **TypeScript**, **Tailwind CSS**, **Three.js / React Three Fiber / Drei**, **Framer Motion**, **Supabase (PostgreSQL + Auth + RLS)**, **Zod**, and **Excel (xlsx)** import/export.

## Features Implemented
- **Cinematic 3D Landing Page (`/`)**: Realistic multi-tiered 3D Christmas tree, glowing fairy lights, ornaments, velvet & gold 3D presents, falling snow & golden particles, live celebration countdown, and WebGL fallback.
- **Participant Registration (`/register`) & Magic-Link/OTP Login (`/login`)**: Shared registration link, Zod validation, duplicate prevention, profile editing before lock date.
- **3D Gift Selection (`/choose-gift`)**: Numbered 3D gift boxes (`01`, `02`, ...) with hover glow/rotation, camera focus animation, Web Audio chime, confirmation modal, and transactional lazy-swap Secret Santa matching in PostgreSQL (`select_gift`).
- **Participant Dashboard (`/dashboard`)**: Large 3D gift box, live countdowns to name & address reveal, **10-step 3D Gift Opening & Name Reveal** with confetti and `"Open My Gift Again"` replay, and separate backend-authorized Delivery Address & Phone reveal.
- **Admin Suite (`/admin/*`)**:
  - `/admin` — Overview KPIs, selection progress bar, reveal & event status
  - `/admin/events` — Create events, open/close registration & selection, finalize participants, Excel import
  - `/admin/participants` — Searchable participant directory & export
  - `/admin/gifts` — Gift box claim status & authorized selection reset
  - `/admin/assignments` — Protected admin-only Gift → Giver → Recipient view
  - `/admin/reveal-settings` — Scheduled auto/manual/disabled reveals, instant manual release (name, address, phone separately or together), and revoke future access
  - `/admin/reports` — Excel exports (`.xlsx`) for Participants, Selection Status, Assignments, and Delivery Addresses
  - `/admin/audit-logs` — Admin action audit logs & address/reveal access logs
- **Scheduled Reveal Cron (`/api/cron/reveal-tick`)**: Vercel Cron every 5 minutes, plus direct server-clock validation on every request so a missed cron never blocks a scheduled reveal.

## Quick Start
1. Create a Supabase project and run the SQL migrations in `supabase/migrations/` in order (`000001_schema.sql` → `000004_registration.sql`).
2. In **Supabase → Authentication → URL Configuration**, set Site URL to your app URL and add `<app url>/auth/callback` to Redirect URLs. Include `{{ .Token }}` in the Magic Link email template for 6-digit OTP support.
3. Copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only)
   - `NEXT_PUBLIC_APP_URL`
   - `CRON_SECRET`
   - `ORGANIZER_EMAILS` (comma-separated organizer emails)
4. Install & run:
   ```bash
   npm install
   npm run dev
   ```

## Vercel Deployment
1. Push repository to GitHub and import into Vercel.
2. Add all environment variables from `.env.example` in Vercel Project Settings.
3. `vercel.json` automatically configures the `/api/cron/reveal-tick` cron (`*/5 * * * *`). Set `CRON_SECRET` in Vercel so Vercel Cron authenticates with `Authorization: Bearer <CRON_SECRET>`.

## Tests & Verification
- `npm test` — Unit & security tests (reveal authorization, timezones, Excel validation, rate limiting)
- `npm run test:db` — PostgreSQL migration, lazy-swap matching, RLS, and registration tests
- `npm run typecheck` — TypeScript check (`tsc --noEmit`)
- `npm run build` — Production Next.js build

## Production Testing Checklist
- [ ] Organizer creates event on `/admin/events` and opens registration
- [ ] Participants register via `/register?event=<id>` or Excel import on `/admin/events`
- [ ] Organizer closes registration and clicks **Finalize** (generates numbered boxes)
- [ ] Organizer opens selection; participants pick boxes on `/choose-gift` (verify taken boxes lock immediately)
- [ ] Verify `/api/dashboard` returns `recipient: null` before reveal date
- [ ] Trigger reveal via schedule or `/admin/reveal-settings` and verify 3D gift opening on `/dashboard`
- [ ] Verify Delivery Address and Phone Number unlock separately per `/admin/reveal-settings`
- [ ] Verify Excel exports on `/admin/reports` and audit entries on `/admin/audit-logs`
