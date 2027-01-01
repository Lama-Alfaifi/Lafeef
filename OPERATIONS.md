# Lafeef operations

Day-to-day operation, scaling limits, backup/restore, rollback, retention and
incident response. Product rules live in `README.md`; system design in
`ARCHITECTURE.md`; environment requirements in `REQUIREMENTS.md`.

## Health and observability

- `GET /api/health` — liveness: cheap, dependency-free, exposes only config
  presence booleans and in-process counters. Safe for uptime checks.
- `GET /api/health?ready=1` — readiness: also pings Firestore (3s timeout);
  returns `503` when Firestore is unreachable. Use for deploy verification,
  not high-frequency polling.
- Every API response carries `x-request-id`. Structured JSON log lines
  (`api_request`, `weekly_cron`, `llm_call`, `retention_run`,
  `notification_delivery_deferred`, `public_stats_stale_served`,
  `invalid_firestore_doc`, `ai_output_verification`) contain ids, counts and
  durations only — never names, emails, response content, prompts or secrets.
  Sensitive-looking fields are stripped by the logger as a second line of
  defence.
- Error reporting: set `ERROR_WEBHOOK_URL` to POST JSON error reports
  (`event`, `requestId`, `route`, error name, truncated message) to any
  collector/vendor. Unset means log-only. Reporting is fire-and-forget and
  never blocks a request.

### Dashboards and alerts to configure externally

| Signal | Source | Suggested alert |
|---|---|---|
| HTTP 5xx rate, p95 latency | `api_request` logs / counters | 5xx > 1% for 10 min |
| Weekly cron partial/failed | `weekly_cron` log, `cron_runs` | any `partial` run, or no run on Monday |
| Cron duration vs budget | `weekly_cron.durationMs` | > 80% of `WEEKLY_CRON_TIME_BUDGET_MS` |
| AI cost/tokens/errors | `llm_call` logs, `weekly_operations.*AiUsage` | daily cost above budget; error rate > 10% |
| Outbox dead letters | `notification_outbox` where `status == "dead"` | any dead entry older than 1 day |
| Retention deletions | `retention_run` log, `retention_runs` | no run in 48h during term end + 30d |
| Firestore reads/writes | Firebase console usage | reads > 2× weekly baseline |
| Public stats cache | `x-cache` header, `public_stats_*` counters | stale served repeatedly |
| Health | `/api/health?ready=1` | non-200 for 5 min |

## Pagination and scaling limits

- List APIs are cursor-paged (`?limit=&cursor=`, default 50, max 100) with
  stable ordering (sort field + document id) and return
  `{ <items>, nextCursor, hasMore, limit }`. Bad cursors return
  `400 { code: "invalid_pagination" }`.
- No code path issues a single unbounded Firestore read. Internal scans
  (pipeline, cron, fan-out, aggregates, exports) read in bounded chunks and
  throw past a 10,000-item scan cap instead of silently truncating an
  aggregate or export. If a club/university outgrows that cap, move the
  aggregate server-side before raising it.
- Announcement feed chunks club ids under Firestore's 30-value `in` limit and
  merges cursor pages, so it works for students in more than 30 clubs.
- `markAllRead` writes in chunks of 400 (batch limit is 500).
- Weekly cron: bounded concurrency (`WEEKLY_CRON_CONCURRENCY`, default 3) and
  time budget (`WEEKLY_CRON_TIME_BUDGET_MS`, default 270s of the 300s route
  limit). Deferred clubs resume next run; per-club/week idempotency makes
  reruns safe. If clubs × weeks routinely exceed the budget, shard by club
  group across multiple cron invocations before raising concurrency (LLM
  rate limits and cost are the real ceiling).
- LLM cost scales with clubs × weeks analysed/generated. Prompt caps
  (`LLM_MAX_*`), cooldowns and completion markers prevent duplicate calls.
  Set `LLM_*_COST_PER_MTOK_USD` so `llm_call` logs carry cost estimates.
- Rate limiting is per-instance memory (abuse damping, not a distributed
  quota). Plug a shared store into `RateLimitStore` before relying on strict
  cross-instance limits.
- Client bundle: `npm run build && npm run bundle:check` enforces a total
  client-JS budget and prints the largest chunks.

## Public stats cache

`/api/public/stats` serves a shared Firestore snapshot
(`public_stats_cache/current`, server-write only) with TTL
`PUBLIC_STATS_TTL_MS` (default 5 min, clamped 30s–1h), a refresh lock so one
instance recomputes while others serve stale, plus HTTP
`Cache-Control: public, s-maxage=…, stale-while-revalidate=60` and `ETag`
conditional requests. Only active clubs and their upcoming, non-archived
events appear. There is no write-through invalidation: freshness is bounded
by the TTL. To force a refresh, delete `public_stats_cache/current` in the
Firebase console; the next request recomputes it.

## CI

`.github/workflows/ci.yml` runs three jobs on push to `main` and on pull
requests, with dummy environment values only (no real secrets):

1. **verify** — `npm ci`, typecheck, lint, unit tests, production build.
2. **rules** — Firestore rules tests against the emulator
   (`firebase-tools` + Java 21 installed in CI).
3. **e2e-smoke** — Playwright Chromium smoke specs against a local production
   server with mocked public stats.

Node is pinned by `.nvmrc` (22) and `engines` in `package.json`
(`>=20 <23`); `packageManager` pins npm. Local equivalents:

```bash
npm run typecheck && npm run lint && npm test && npm run build
npm run test:coverage          # thresholds ratchet; never lower to pass
npm run test:rules             # needs firebase-tools CLI + Java
npm run build && npx playwright install chromium && npm run test:e2e
```

## Backup and restore

- Enable Firestore scheduled backups (or PITR) in the Firebase/Google Cloud
  console for the production project. Backups must expire no later than
  35 days after a retention deletion (see Retention), and access is limited
  to authorized system administrators.
- Also export before risky migrations: `gcloud firestore export
  gs://<bucket>/<date>` with the project owner account.
- Restore is disaster recovery only: restore into a **new** database/project
  first, run `scripts/audit-data-integrity.mjs` (dry-run) against it, rerun
  retention deletion (`scripts/delete-expired-responses.mjs --apply`) so
  deleted individual responses do not come back, and only then point the app
  at it. Never restore a backup to recover individual responses that
  retention deleted.
- Auth users are not part of a Firestore export; keep the Firebase project
  itself (do not delete it) so accounts survive a database restore.

## Rollback

1. **Code**: redeploy the previous known-good commit (Vercel → Deployments →
   Promote, or `git revert` + deploy). API contracts are additive
   (pagination fields, cache headers), so old clients keep working.
2. **Firestore rules/indexes**: rules and indexes deploy from this repo
   (`firebase deploy --only firestore:rules,firestore:indexes`). To roll
   back, check out the previous `firestore.rules`/`firestore.indexes.json`
   and redeploy. Index deletion is slow and rarely necessary; leaving an
   unused index is harmless.
3. **Data**: there is no automatic data rollback. Prefer forward fixes with
   the audit script's idempotent safe actions; use backup restore only for
   disasters (above).
4. After any rollback, verify `/api/health?ready=1`, sign-in, one club page,
   and the next cron run summary in `cron_runs`.

## Retention

- Individual assessment responses are deleted 30 days
  (`RESPONSE_RETENTION_DAYS`, minimum 30) after a configured semester end
  (`SEMESTER_END_DATES`) by the daily `/api/cron/retention` job. Aggregates,
  analytics, insights and recommendations are kept. `retention_runs` records
  counts and dates only.
- Delivered notification-outbox entries are cleaned after
  `NOTIFICATION_OUTBOX_RETENTION_DAYS` (default 30). Dead letters are kept
  for admin inspection until manually requeued or deleted.
- `cron_runs`, `audit_logs` and `weekly_operations` are operational history;
  review yearly and archive/delete per university policy. They contain ids,
  counts and outcomes, not response content.
- Backups expire within 35 days after a retention deletion (above).

## Incident runbook

1. **Site down / 5xx spike**: check `/api/health?ready=1`, Vercel deployment
   status, and `api_unhandled_error` logs by `x-request-id`. Roll back code
   first if a deploy correlates.
2. **Cron did not run**: check Vercel Cron logs and `cron_runs`. Rerunning
   `/api/cron/weekly` with the `CRON_SECRET` bearer token is safe
   (idempotent, resumable). A `partial` summary lists per-club failures.
3. **AI failures**: `llm_call` logs show error kind/latency/cost without
   content. Failed weeks enter cooldown and retry on later runs; metrics are
   saved even when analysis fails. Check Anthropic status/quota and
   `LLM_MODEL` validity.
4. **Notifications stuck**: inspect `notification_outbox` for `dead` entries;
   requeue by setting `status: "pending"`, `attempts: 0`,
   `nextAttemptAt: now`. The processor runs every 15 minutes.
5. **Suspected privacy issue**: stop the affected feature (rollback or
   disable the route), preserve logs, and check the privacy threshold
   configuration (`MIN_RESPONSES_THRESHOLD` is clamped to ≥5 in production).
   Individual responses must never be shown to presidents/admins; treat any
   exposure as a reportable incident per university policy.
6. **Secret leak**: rotate `CRON_SECRET`/`CHECKIN_SECRET`/service-account
   keys in Vercel + Firebase, redeploy, and revoke old keys. Check-in QR
   codes signed with the old secret stop working by design.
7. **Firestore quota/cost spike**: check usage by collection in the Firebase
   console, look for retry loops in logs, and confirm pagination caps are
   deployed. Public stats and health endpoints are cached/cheap by design.

## Deployment checklist

- [ ] CI green (verify + rules + e2e-smoke).
- [ ] `firebase deploy --only firestore:rules,firestore:indexes` for the
      target project (indexes can take minutes to build; deploy before code
      that needs new queries).
- [ ] Environment variables set in Vercel (see `REQUIREMENTS.md`), including
      real `ALLOWED_EMAIL_DOMAINS`, `SEMESTER_END_DATES`,
      `MIN_RESPONSES_THRESHOLD=5`, `CRON_SECRET` ≥ 32 chars.
- [ ] Cron schedules within the Vercel plan's limits (`vercel.json`).
- [ ] Backup/PITR enabled with the retention expiry above.
- [ ] `ERROR_WEBHOOK_URL` set (or consciously log-only) and alerts configured.
- [ ] Post-deploy: `/api/health?ready=1`, landing stats, sign-in with a real
      university mailbox, one weekly cron summary.
