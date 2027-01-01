# Requirements

## Tools
- Node.js 22 (pinned in `.nvmrc`; `engines` allows 20–22) and npm 10 (`packageManager`)
- A Firebase CLI install for deploying rules: `npm install -g firebase-tools`
- A GitHub account and a Vercel account (only if you deploy)

## External accounts and services
| Service | Needed for | What to create |
|---|---|---|
| Firebase project | Authentication and database | Enable **Email/Password** sign-in, create a **Firestore** database, register a **Web app**, and create a **service account** key (Project settings → Service accounts) |
| Anthropic API | Weekly assessments, analysis and insights | An API key from console.anthropic.com |
| Vercel (optional) | Hosting and the weekly cron job | A project connected to the repository |

## Required environment variables
Copy `.env.example` to `.env.local` and fill in every value. Never commit `.env.local`.

| Variable | Where to get it |
|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase → Project settings → Your apps → Web app config |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | same config |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | same config |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | same config |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | same config |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | same config (copy exactly, a stray character breaks sign-in) |
| `FIREBASE_ADMIN_PROJECT_ID` | service account JSON → `project_id` |
| `FIREBASE_ADMIN_CLIENT_EMAIL` | service account JSON → `client_email` |
| `FIREBASE_ADMIN_PRIVATE_KEY` | service account JSON → `private_key` (keep the `\n` escapes inside quotes) |
| `ANTHROPIC_API_KEY` | Anthropic console |
| `LLM_MODEL` | Model name for generation/analysis; empty uses the documented default in `src/lib/ai/config.ts` |
| `LLM_TIMEOUT_MS` / `LLM_MAX_RETRIES` / `LLM_RETRY_BASE_MS` / `LLM_RETRY_MAX_MS` | LLM per-attempt timeout and bounded transient retry (defaults 60000 / 2 / 500 / 8000) |
| `LLM_MAX_PROMPT_CHARS` / `LLM_MAX_COMMENTS` / `LLM_MAX_COMMENT_CHARS` | Prompt safety caps (defaults 30000 / 60 / 500) |
| `LLM_INPUT_COST_PER_MTOK_USD` / `LLM_OUTPUT_COST_PER_MTOK_USD` | Optional token prices for estimated AI cost logging |
| `WEEKLY_CRON_CONCURRENCY` / `WEEKLY_CATCHUP_WEEKS` / `WEEKLY_CRON_TIME_BUDGET_MS` | Weekly cron parallelism, catch-up window, run budget (defaults 3 / 4 / 270000) |
| `NOTIFICATION_MAX_ATTEMPTS` / `NOTIFICATION_RETRY_BASE_MS` / `NOTIFICATION_RETRY_MAX_MS` / `NOTIFICATION_BATCH_SIZE` / `NOTIFICATION_OUTBOX_RETENTION_DAYS` | Notification outbox retry and retention (defaults 5 / 60000 / 3600000 / 100 / 30) |
| `CRON_SECRET` | Long random string, at least 32 characters; protects all cron endpoints (shorter values fail closed) |
| `CHECKIN_SECRET` | Any long random string (16+ characters); signs event QR codes |
| `MIN_RESPONSES_THRESHOLD` | Minimum valid responses per metric/comment group. Production values below `5` are clamped to `5` |
| `ALLOWED_EMAIL_DOMAINS` | Comma-separated university email domains (no `@`). Required in production; no domain is hard-coded |
| `NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS` | Same value for browser UX states |
| `SEMESTER_END_DATES` | Comma-separated semester end dates (`YYYY-MM-DD`) driving response retention; set the real academic calendar |
| `RESPONSE_RETENTION_DAYS` | Review period after semester end before individual responses are deleted (default/minimum `30`) |
| `DEV_ALLOWED_EMAILS` / `AUTH_DEV_ALLOW_UNVERIFIED_EMAIL` (+ `NEXT_PUBLIC_` mirrors) | Local/staging test allowances only; ignored in production |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | Optional. Shown in the Support button; leave empty if there is no mailbox |
| `ERROR_WEBHOOK_URL` | Optional JSON error-report webhook; empty means structured logs only |
| `PUBLIC_STATS_TTL_MS` | Shared public-stats snapshot TTL in ms (default `300000`, clamped 30000–3600000) |

Generate a random secret in PowerShell:
```powershell
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }) -as [byte[]])
```

## First run
```
npm install
firebase deploy --only firestore:rules,firestore:indexes
npm run dev
node --env-file=.env.local scripts/set-admin.mjs you@university.edu
```
Sign up in the app first, then run the admin script, then sign out and in again.

## Before a release
`npm run typecheck`, `npm run lint`, `npm test` and `npm run build` must all pass.
CI (`.github/workflows/ci.yml`) enforces this plus emulator rules tests and
Playwright smoke specs. See `OPERATIONS.md` for backup/restore, rollback,
retention, scaling limits, alerts and the incident runbook.

## Deployment checklist
- Add every variable above in Vercel → Settings → Environment Variables.
- Add the deployed domain in Firebase → Authentication → Settings → Authorized domains.
- Restrict the Firebase web API key to your domain in Google Cloud Console.
- Set `MIN_RESPONSES_THRESHOLD=5` (or higher).
- Deploy updated Firestore rules and indexes before/with the code: membership, responses, recommendations, event hours/archive, weekly state, audit and retention logs are server-managed, and direct club/event reads are authorized-only.
- Set `ALLOWED_EMAIL_DOMAINS` and `NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS` to the real university domain(s) before launch and test verification with a real university mailbox. Existing accounts on other domains, or unverified accounts, are blocked from sensitive APIs and shared data until they verify an approved address or an administrator migrates the account; there is no production bypass.
- Set `SEMESTER_END_DATES` from the real academic calendar. The daily retention cron deletes individual responses 30 days after each semester end and keeps aggregates. Run `scripts/delete-expired-responses.mjs` as a dry run first when changing the calendar.
- Backups/PITR must expire on a documented schedule no later than 35 days after a retention deletion, and must only be restored for disaster recovery; after any restore, rerun retention deletion before reopening access.
- Restrict Firebase Console, Admin SDK credentials and backup access to authorized system administrators, and record why individual-response data was accessed.
- Optionally backfill legacy attendance hours: `node --env-file=.env.local scripts/backfill-attendance-hours.mjs` (dry-run), then rerun with `--apply` after reviewing the count.
- Rules tests: `npm run test:rules` needs the Firebase CLI (`firebase-tools`) and a Java runtime for the Firestore emulator.
- Deploy updated Firestore rules/indexes with this release: `notification_outbox` and `cron_runs` are server-only (admin read), with composite indexes for outbox processing.
- Cron schedule (`vercel.json`): weekly job hourly on Mondays UTC, notification processor every 15 minutes, retention daily. Check your Vercel plan's cron limits before deploying; if the plan allows fewer jobs, keep the weekly + retention jobs and invoke `/api/cron/notifications` from an external scheduler with the same `Authorization: Bearer $CRON_SECRET` header.
- Rotate `CRON_SECRET` to at least 32 characters before deploying; cron endpoints reject shorter secrets as unconfigured.
- Dead-letter notifications (`notification_outbox` with `status: "dead"`) are inspected by an admin in Firestore; to requeue one, set `status` back to `"pending"`, `attempts` to `0`, and `nextAttemptAt` to now. Delivered outbox entries are cleaned after `NOTIFICATION_OUTBOX_RETENTION_DAYS`.
- AI usage/cost/latency is logged as structured `llm_call` lines (no prompt/output content) and stored per week in `weekly_operations` (`generationAiUsage` / `analysisAiUsage`, plus `analysisVerification` drop counts/reason codes). Set the `LLM_*_COST_PER_MTOK_USD` prices to enable cost estimates; verify the configured model name and prices against your Anthropic account.
- The app does not use Firebase Storage. If Storage is ever enabled, review and deploy restrictive Storage rules first; do not rely on defaults.
- Measurement methodology (Phase 4): participation denominators freeze at assessment open (legacy values labelled as estimates); trends name their comparison week/gap; university aggregates are respondent-/member-weighted with below-threshold clubs excluded entirely; multiple-choice results use per-option privacy suppression; generated assessments enforce metric-key continuity and focus metrics; recommendations dedupe across weeks with a frozen baseline/target/measurement window and server-only completion values; runtime schemas guard Firestore boundaries; stale analytics are labelled with their computed week.
- Before relying on historical data, run the data-integrity audit as a dry run (`node --env-file=.env.local scripts/audit-data-integrity.mjs --json`), review duplicate presidencies/assessments manually, and only then consider `--apply` for its idempotent safe fixes (stale nominations, legacy attendance hours, legacy denominator freeze) with a backup in place.
