# Lafeef (لفيف)

AI-assisted university club management and continuous-improvement platform, available in English and Arabic (RTL).
Next.js 15 · React 19 · TypeScript · Tailwind · Firebase Auth/Firestore · Claude API · Recharts.

Three roles:
- **Student**: discover and join clubs, RSVP to events and check in with a QR code, answer confidential weekly feedback shown only in aggregate, track volunteer hours, badges and a printable achievement summary.
- **Club president**: members, events, announcements, attendance, volunteer hours, analytics, AI insights, recommendations, Excel report export.
- **Admin**: clubs, categories, presidents, university-wide analytics and Excel report export.

## Setup
1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in every value (see the table below).
3. Firebase console: enable **Email/Password** auth and create a **Firestore** database.
4. Deploy rules and indexes: `firebase deploy --only firestore:rules,firestore:indexes`
5. `npm run dev`, create an account in the app, then make yourself the first admin:
   `node --env-file=.env.local scripts/set-admin.mjs you@university.edu` (log out and in again).
6. Admin → **Categories** → add categories → **Clubs** → create a club and nominate a president.

## Environment variables
| Variable | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_FIREBASE_*` (6 values) | browser | Copy exactly from the Firebase web app config. A stray character in `APP_ID` breaks sign-in with `auth/network-request-failed`. |
| `FIREBASE_ADMIN_PROJECT_ID`, `_CLIENT_EMAIL`, `_PRIVATE_KEY` | server only | Service account. Keep the `\n` escapes inside the quotes. |
| `ANTHROPIC_API_KEY`, `LLM_MODEL` | server only | Used for assessment generation and insights. Empty `LLM_MODEL` uses the default in `src/lib/ai/config.ts`. |
| `LLM_TIMEOUT_MS`, `LLM_MAX_RETRIES`, `LLM_RETRY_BASE_MS`, `LLM_RETRY_MAX_MS` | server only | Per-attempt timeout and bounded retry (transient errors only). Defaults 60000 / 2 / 500 / 8000. |
| `LLM_MAX_PROMPT_CHARS`, `LLM_MAX_COMMENTS`, `LLM_MAX_COMMENT_CHARS` | server only | Prompt safety caps. Defaults 30000 / 60 / 500. |
| `LLM_INPUT_COST_PER_MTOK_USD`, `LLM_OUTPUT_COST_PER_MTOK_USD` | server only | Optional prices for estimated AI cost logging; empty logs tokens only. |
| `WEEKLY_CRON_CONCURRENCY`, `WEEKLY_CATCHUP_WEEKS`, `WEEKLY_CRON_TIME_BUDGET_MS` | server only | Parallel clubs, catch-up window, and per-run budget. Defaults 3 / 4 / 270000. |
| `NOTIFICATION_MAX_ATTEMPTS`, `NOTIFICATION_RETRY_BASE_MS`, `NOTIFICATION_RETRY_MAX_MS`, `NOTIFICATION_BATCH_SIZE`, `NOTIFICATION_OUTBOX_RETENTION_DAYS` | server only | Notification outbox retry/backoff/batch/retention. Defaults 5 / 60000 / 3600000 / 100 / 30. |
| `CRON_SECRET` | server only | Protects cron endpoints. At least 32 characters; shorter values fail closed. |
| `CHECKIN_SECRET` | server only | Signs event check-in QR codes. Use a long random value (16+ characters). |
| `MIN_RESPONSES_THRESHOLD` | server only | Minimum valid responses for each metric/comment group. Default 5; production values below 5 are clamped to 5. |
| `ALLOWED_EMAIL_DOMAINS` | server only | Comma-separated university email domains (no `@`). Required in production; sensitive APIs fail closed when empty. |
| `NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS` | browser | Same value, used only for sign-up/verification UX. |
| `SEMESTER_END_DATES` | server only | Comma-separated semester end dates (`YYYY-MM-DD`) for response retention. No default calendar is built in. |
| `RESPONSE_RETENTION_DAYS` | server only | Days after semester end before individual responses are deleted. Default/minimum 30. |
| `DEV_ALLOWED_EMAILS`, `AUTH_DEV_ALLOW_UNVERIFIED_EMAIL` (+ `NEXT_PUBLIC_` mirrors) | local/staging only | Test-address/unverified allowances. Ignored in production. |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | browser | Shown in the Support button. Leave empty until a real mailbox exists. |
| `ERROR_WEBHOOK_URL` | server only | Optional JSON error-report webhook (any collector). Empty = structured logs only. |
| `PUBLIC_STATS_TTL_MS` | server only | Shared public-stats snapshot TTL. Default 300000; clamped 30000–3600000. |

Never commit `.env.local`.

## Scripts
`npm run dev` · `npm run build` · `npm run typecheck` · `npm run lint` · `npm test` · `npm run test:coverage` · `npm run test:rules` (Firestore emulator; needs the Firebase CLI and Java) · `npm run test:e2e` (Playwright smoke; needs `npm run build` + `npx playwright install chromium`) · `npm run bundle:check`

Node is pinned by `.nvmrc` (22; `engines` allows 20–22). CI
(`.github/workflows/ci.yml`) runs typecheck/lint/test/build, the emulator
rules tests, and Playwright smoke specs with dummy environment values.
Operations, backup/restore, rollback, retention, scaling limits and the
incident runbook live in `OPERATIONS.md`.

Before every release: `typecheck`, `lint`, `test` and `build` must all pass.

## Privacy rules (enforced in code and Firestore rules)
- Individual assessment responses are confidential and are never shown to presidents or admins in the app; only aggregates are shown. Responses remain linked to the account in storage to prevent duplicates and verify eligibility, so they are not described as technically anonymous.
- Every metric, distribution, trend and comment group must independently meet `MIN_RESPONSES_THRESHOLD`; sparse metrics stay hidden in the app, Excel exports and LLM input.
- The AI never calculates statistics. All numbers are computed deterministically in `src/lib/analytics`. AI free text is verified against them (`src/lib/ai/verify.ts`): unsupported numbers/percentages/counts, causal claims, theme mentions beyond the distinct respondents, and inconsistent recommendation evidence/goals are dropped or repaired, never published silently.
- Club/student text (names, descriptions, goals, event titles, comments) reaches the LLM only as framed untrusted data with count/length/total prompt caps; instruction-like content inside it is ignored and stripped of control patterns.
- Improvements are described as "metric increased after the recommendation was implemented", never as a proven cause.
- Volunteer hours are credited only through QR check-in. The awarded hours are snapshotted on the attendance record, so later event edits do not rewrite earned hours. Events with attendance are archived instead of deleted.
- The public landing page reads only aggregate counts and public club/event names through `/api/public/stats`, served from a shared Firestore snapshot cache (TTL + stale-while-refresh) with HTTP cache headers/ETag. Only active clubs and their upcoming, non-archived events appear.
- List APIs are cursor-paged (default 50, max 100, stable ordering); no code path issues a single unbounded Firestore read. Internal scans/aggregates/exports read in bounded chunks and fail past a 10,000-item cap instead of silently truncating.
- `GET /api/health` (liveness) and `?ready=1` (Firestore readiness) expose config presence and counters only. API logs are structured JSON with request ids and no sensitive content; `ERROR_WEBHOOK_URL` optionally forwards error reports.
- Individual responses are deleted 30 days after a configured semester end (`SEMESTER_END_DATES`); aggregates, analytics and recommendations are kept. The daily `/api/cron/retention` job and `scripts/delete-expired-responses.mjs` (dry-run by default) record counts only in `retention_runs`.
- Accounts need a verified email on an allowed university domain. The server checks this on sensitive APIs, and Firestore rules require the server-synced eligibility claim. Existing users who cannot verify a university address need an account/email migration by an administrator; there is no production bypass.
- Inactive clubs and club contact/location details are hidden from non-members. Discovery data is served through redacting APIs; direct Firestore reads are limited to admins, presidents and approved members.
- The Firestore user document is the admin-role source of truth. Custom claims are a synced copy; a mismatch fails closed for admin access until session sync or a grant/revoke repairs it. Grant/revoke from Admin → Users or `scripts/set-admin.mjs [--revoke]`.
- API routes are rate limited per IP/user/club/route with a `429` + `Retry-After` contract. The default store is per-instance memory, so limits are abuse damping, not a strict distributed quota; see `ARCHITECTURE.md`.

## Weekly AI cycle
`vercel.json` calls `GET /api/cron/weekly` hourly on Mondays UTC (protected by `CRON_SECRET`),
`GET /api/cron/notifications` every 15 minutes, and `GET /api/cron/retention` daily.
The weekly job closes and analyses up to `WEEKLY_CATCHUP_WEEKS` past weeks per club (bounded
concurrency and time budget), then generates this week's assessments. Presidents can also trigger
generation/analysis manually. Cron and manual triggers share per-club/week idempotency state
(`weekly_operations`) with checkpoints and lock heartbeats, so reruns resume without duplicating
assessments, insights, recommendations or notifications, and one club/stage failing never blocks
the rest. Run summaries are recorded in `cron_runs`.

## Measurement methodology
- Participation = valid responses / eligible members **frozen when the assessment opened**; it is not clipped at 100% (late joiners may respond). Legacy denominators freeze once and are labelled as estimates in analytics and exports.
- A metric trend compares against the newest earlier privacy-visible week for that metric and always names the comparison week and gap; it is only called a previous-week change when the weeks are adjacent.
- Overall satisfaction and university aggregates are respondent-/member-weighted, never simple club averages. Clubs below the privacy threshold contribute nothing to university totals, so they cannot be recovered by differencing.
- Multiple-choice results are included in analytics, AI input and Excel exports with per-option privacy suppression (sparse options are merged into a combined bucket).
- Generated assessments must reuse metric keys for continuity (new keys need a stored justification, at most 2 once enough keys exist) and include a rating question for every focus metric from open recommendations.
- Recommendations are de-duplicated across weeks; baseline, target and the measurement window (creation +2 to +4 weeks) freeze at creation, and the measured outcome is snapshotted server-side inside that window only.
- Stored analytics are labelled with their computed week/date and marked stale when older than the last completed week.
- Firestore documents are parsed with runtime schemas (`src/lib/data/schemas.ts`); invalid legacy documents are skipped and logged instead of crashing pages or the weekly pipeline.
- Data audit: `node --env-file=.env.local scripts/audit-data-integrity.mjs` (dry-run; `--json` for full findings, `--apply` only for the documented idempotent safe fixes after review and backup).

Notifications go through a durable outbox (`notification_outbox`): core operations queue them in
the same transaction, delivery is attempted immediately and retried by the processor with
backoff, dedupe keys prevent duplicates, and exhausted entries land in a `dead` state for admin
inspection. Notification failure never fails or duplicates a core operation. See `ARCHITECTURE.md`.