# Lafeef (لفيف)

**University clubs, run around one shared table.** Lafeef is a bilingual
(Arabic RTL / English) web platform where students discover and join clubs,
club presidents run events and read how their club is doing, and university
administrators oversee every club. Each week, confidential student feedback
is aggregated under a strict privacy model and turned — with AI assistance —
into tracked improvement recommendations. It runs in the browser on phones,
tablets, and desktops; it is not a native mobile app.

![Lafeef public landing page: the Semester Table scene beside a short introduction and live aggregate counts](docs/assets/landing.png)

*The public page — the "Semester Table" identity in one scene.*

![Club president analytics: satisfaction with its five-part scale, participation evidence, metric cards, and trend charts](docs/assets/analytics.png)

*President analytics — every figure beside its evidence, aggregate-only.*

## Roles

| Role | What they do in Lafeef |
|---|---|
| **Student** | Discover and join clubs, RSVP to events, check in by QR code, answer the weekly club assessment, and follow volunteer hours, badges, and a personal achievement summary. |
| **Club president** | Manage members and nominations, publish events and announcements, record attendance, review analytics and AI insights, act on recommendations, and export Excel reports. A student may preside over one club at a time and may belong to other clubs as a member. |
| **Admin** | Manage clubs, categories, and presidents; review university-wide analytics and improvement areas; export reports; and administer user roles. |

## Core workflows

- **Clubs and membership** — Students browse active clubs by category, join,
  and follow club announcements. Inactive clubs and club contact details are
  hidden from non-members.
- **Events and attendance** — Presidents publish events; students RSVP and
  check in with a signed QR code at the event. Volunteer hours are credited
  only through check-in, and the awarded hours are recorded on the attendance
  record at that moment, so later edits to an event never rewrite hours a
  student has already earned. Events with recorded attendance are archived
  rather than deleted.
- **Weekly assessment** — Each week, members of a club answer a short
  assessment about their experience. The assessment is generated for the
  club's context and keeps a stable set of metric keys over time so trends
  remain comparable.
- **Analytics and recommendations** — Responses are aggregated into metrics,
  trends, and participation figures. AI then drafts insights and improvement
  recommendations from those aggregates. Recommendations are tracked over a
  fixed measurement window, and their measured outcome is recorded by the
  server.
- **Reports** — Presidents and admins export Excel reports. The same privacy
  rules that govern the interface govern the export.
- **Achievement summary** — Each student has a personal summary of volunteer
  hours, badges, and club participation. It is a self-summary for the
  student, not an official verifiable certificate.

## The weekly cycle

A scheduled weekly job closes and analyses the previous week for every club
and generates the new week's assessments. Presidents can also trigger
generation and analysis manually. The job is idempotent and resumable: each
club and week has durable operation state, so re-running it resumes where it
stopped instead of duplicating assessments, insights, recommendations, or
notifications. A failure in one club never blocks the others, and missed
weeks are caught up within a bounded window. Notifications are delivered
through a durable outbox with retries and deduplication, so a notification
failure never fails or duplicates the operation that produced it.

## Privacy model

Assessment responses are **confidential and shown only in aggregate**. They
are not described as technically anonymous, because the system retains the
student's account identifier with each response to prevent duplicates and
verify eligibility. The exact model:

- Individual responses are never shown to club presidents or administrators
  in the application or in exports.
- Every metric, distribution, trend, and comment group must independently
  reach a minimum number of distinct respondents before it is shown. The
  production minimum is **5** (`MIN_RESPONSES_THRESHOLD` cannot lower it).
  Anything below the threshold stays hidden in the interface, in Excel
  exports, and in anything sent to the AI model.
- University-wide aggregates exclude clubs below the threshold entirely, so
  a small club's figures cannot be recovered by subtraction.
- Individual responses are deleted **30 days after the end of the semester**
  (semester end dates are configured in `SEMESTER_END_DATES`). Aggregates,
  analytics, and recommendations are kept. Deletion runs are logged by count
  and date only, never by content.
- Registration requires a verified email address on an allowed university
  domain (`ALLOWED_EMAIL_DOMAINS`). There is no production bypass.
- The public landing page shows only aggregate counts and public club and
  event names.

## How the AI is used

The AI never calculates statistics. All numbers — participation, averages,
distributions, trends — are computed deterministically in code
(`src/lib/analytics`). The language model (Claude API) works only from
privacy-filtered aggregates and comment groups that meet the threshold, and
every generated finding is verified against the computed figures before it
is stored: unsupported numbers, percentages, or counts, causal claims, and
theme mentions beyond the number of distinct respondents are dropped or
repaired, never published silently. Improvements are described as "the
metric increased after the recommendation was implemented", never as a
proven cause.

Text written by users (club names, descriptions, event titles, comments)
reaches the model only as framed, untrusted data with count and length caps,
so instructions embedded in that text are ignored. Model calls have
timeouts, bounded retries for transient errors, and usage/cost logging that
contains no response content.

## Measurement notes

- Participation is valid responses divided by the eligible membership
  **frozen when the assessment opened**, so membership changes during the
  week do not move the denominator.
- A trend always names the actual comparison week and any gap; it is only
  called a previous-week change when the weeks are adjacent.
- University figures are weighted by respondents or members, never simple
  averages of club averages.
- Multiple-choice results are reported per option, with sparse options
  suppressed under the same privacy threshold.
- Stored analytics are labelled with the week they were computed for and
  marked stale when a newer week has completed.

## Design

The interface follows the **"Semester Table"** design system. Lafeef means a
gathering, and club life gathers around a shared timetable — the week, the
event hour, the assessment deadline, the record of who came — so the
interface is composed like that table: calm, formal, and ordered by time and
evidence.

- **Typography** — Markazi Text for headings and large figures; IBM Plex
  Sans Arabic for the interface, tables, and forms. Both cover Arabic and
  Latin as one voice.
- **Colour** — flat slate, chalk, and brick tones drawn from campus
  materials; mostly neutral, with brick as a restrained accent. No
  gradients, glass effects, or decorative glow.
- **Composition** — space and hairlines separate sections; bordered surfaces
  are reserved for forms, passes, and grouped records. Figures sit beside
  their label, unit, and evidence. Dashboards open with the person's next
  obligation or decision.
- **Access** — full Arabic RTL and English layouts, keyboard-native
  patterns, text alternatives for charts, and status conveyed by words, not
  colour alone.

The full rationale and rules are in
[docs/design-system.md](docs/design-system.md).

## Tech stack

- **Next.js 15** (App Router), **React 19**, **TypeScript**
- **Tailwind CSS**
- **Firebase Auth** and **Firestore** (with security rules and indexes in
  `firestore.rules` and `firestore.indexes.json`)
- **Claude API** for assessment generation and insights
- **Recharts** for charts, **ExcelJS** for report export, **Zod** for
  runtime data validation
- **Node.js 22** (pinned in `.nvmrc`; `engines` allows 20–22), npm

## Architecture

The application is a single Next.js codebase. Pages and components live in
`src/app` and `src/components`; business rules that must hold under
concurrency (membership, presidency, RSVP, check-in, weekly operations) run
as server-side domain transactions; analytics are deterministic modules;
AI generation and verification are isolated in `src/lib/ai`. API routes
authenticate from the Firebase ID token, enforce the privacy policy in one
central module, and are rate limited. Firestore rules are a second,
independent line of defence with a default-deny posture.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the system structure and
invariants, and [OPERATIONS.md](OPERATIONS.md) for backup and restore,
retention, scaling limits, and the incident runbook.

## Getting started

Prerequisites: Node.js 22 and a Firebase project.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and fill in every value (see
   [Configuration](#configuration)). Never commit `.env.local`.

3. In the Firebase console, enable **Email/Password** authentication and
   create a **Firestore** database.

4. Deploy the Firestore rules and indexes:

   ```bash
   firebase deploy --only firestore:rules,firestore:indexes
   ```

5. Start the development server, create an account in the app, then grant
   the first admin role:

   ```bash
   npm run dev
   node --env-file=.env.local scripts/set-admin.mjs you@university.edu
   ```

   Sign out and back in so the new role takes effect.

6. As admin, add categories, create a club, and nominate its president.

## Configuration

All configuration is through environment variables; `.env.example` lists
every variable. The essentials:

| Variable | Where | Purpose |
|---|---|---|
| `NEXT_PUBLIC_FIREBASE_*` (6 values) | Browser | Firebase web app configuration, copied exactly from the Firebase console. |
| `FIREBASE_ADMIN_PROJECT_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL`, `FIREBASE_ADMIN_PRIVATE_KEY` | Server | Firebase Admin service account. Keep the `\n` escapes inside the quotes. |
| `ANTHROPIC_API_KEY`, `LLM_MODEL` | Server | Claude API access for assessment generation and insights. |
| `ALLOWED_EMAIL_DOMAINS` | Server | Comma-separated university email domains allowed to register (no `@`). Required in production; sensitive APIs fail closed when it is empty. |
| `NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS` | Browser | The same domains, used only for sign-up guidance. |
| `SEMESTER_END_DATES` | Server | Comma-separated semester end dates (`YYYY-MM-DD`) that drive response retention. No calendar is built in. |
| `RESPONSE_RETENTION_DAYS` | Server | Days after semester end before individual responses are deleted. Default and minimum: 30. |
| `MIN_RESPONSES_THRESHOLD` | Server | Minimum distinct respondents before a metric or comment group is shown. Default 5; production values below 5 are clamped to 5. |
| `CRON_SECRET` | Server | Protects the cron endpoints. At least 32 characters; shorter values fail closed. |
| `CHECKIN_SECRET` | Server | Signs event check-in QR codes. Use a long random value. |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | Browser | Address shown by the Support button. Leave empty until a real mailbox exists. |

Optional variables tune LLM timeouts and retries, prompt size caps, AI cost
logging, weekly cron concurrency and catch-up, notification retries, the
public-stats cache, and an error-report webhook. Their defaults are
documented in `.env.example`. Development-only allowances
(`DEV_ALLOWED_EMAILS`, `AUTH_DEV_ALLOW_UNVERIFIED_EMAIL`, and their
`NEXT_PUBLIC_` mirrors) exist for local and staging testing and are ignored
in production.

Scheduled jobs (configured in `vercel.json`): the weekly cycle runs hourly
on Mondays (UTC), the notification processor every 15 minutes, and response
retention daily. All are protected by `CRON_SECRET`.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run typecheck` | TypeScript check (`tsc --noEmit`) |
| `npm run lint` | ESLint |
| `npm test` | Unit and contract tests (Vitest) |
| `npm run test:coverage` | Tests with coverage thresholds |
| `npm run test:rules` | Firestore/Auth rules tests in the Firebase emulator (needs the Firebase CLI and Java) |
| `npm run test:e2e` | Playwright smoke tests (needs a production build and `npx playwright install chromium`) |
| `npm run bundle:check` | Client bundle budget check |

Before a release, `typecheck`, `lint`, `test`, and `build` must all pass.

Maintenance scripts in `scripts/` are dry-run by default and write only with
an explicit `--apply` flag after review and backup — for example the
data-integrity audit (`scripts/audit-data-integrity.mjs`), attendance-hours
backfill (`scripts/backfill-attendance-hours.mjs`), and expired-response
deletion (`scripts/delete-expired-responses.mjs`).

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md) — system structure, data model, and
  the invariants the code enforces.
- [OPERATIONS.md](OPERATIONS.md) — deployment configuration, backup and
  restore, retention, scaling limits, and incident response.
- [docs/design-system.md](docs/design-system.md) — the Semester Table design
  system: principles, typography, colour, and component rules.
- [REQUIREMENTS.md](REQUIREMENTS.md) — product requirements.
