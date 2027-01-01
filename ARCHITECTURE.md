# Lafeef architecture

This document records the architecture after the Phase 1 privacy/data-integrity
fixes, the Phase 2 privacy/security foundation, the Phase 3 AI/cron/
notification reliability work, the Phase 4 data-integrity/measurement
methodology work, and the Phase 5 scale/operations work. It is intentionally practical: boundaries exist where they prevent a
class of bugs, not as a cosmetic layering exercise.

## Layers and boundaries

```text
React pages/components
  -> src/services (client data access + API calls)
  -> src/lib/contracts/api.ts (shared request schemas and DTO types)
  -> src/app/api/**/route.ts (auth + parse + delegate; thin)
  -> src/lib/server/domain/* (business rules, permissions, transactions)
  -> Firestore (Admin SDK) / AI client / notifications

Deterministic calculations: src/lib/analytics
Privacy policy:             src/lib/privacy/policy.ts
AI prompts/schemas/verify:  src/lib/ai/*
Weekly orchestration:       src/lib/server/pipeline.ts
Weekly state/idempotency:   src/lib/server/domain/weekly.ts
```

Rules of thumb:

- Route handlers authenticate, validate the contract, and delegate. They do
  not own state-transition logic.
- Domain modules revalidate authority and current state inside Firestore
  transactions. A check performed only in React or only before a transaction
  is not a security/integrity boundary.
- Client services may read Firestore directly where rules allow it, but
  critical writes (membership, presidency, RSVP/check-in, event hours/archive,
  weekly operations) go through server domain functions.
- Notifications are side effects delivered through a durable outbox (below);
  delivery failure never turns a committed core transition into an apparent
  failure, and dedupe keys make retries produce one notification per recipient.

## Privacy model

Assessment responses remain linked to the student account in storage to prevent
duplicates and verify eligibility. The product promise is therefore
**confidential responses shown only in aggregate**, not technical anonymity.

`src/lib/privacy/policy.ts` is the single policy used by analytics, display
view-models, Excel export, university aggregation, and LLM comment release:

- production threshold is clamped to at least 5;
- every metric, distribution and trend must meet the threshold independently;
- empty/invalid responses do not count;
- comments reach the LLM only from at least the threshold number of distinct
  respondents;
- stored analytics are sanitized again at display/export time, so legacy
  documents and later threshold increases cannot leak sparse metrics.

## Weekly operation state

`weekly_operations/{clubId}_{weekId}` is the idempotency record shared by cron
and manual triggers. It stores generation/analysis status, lock token/expiry,
attempts, cooldown, outcome and completion timestamps.

- New assessments use deterministic id `{clubId}_{weekId}`.
- Insights/recommendations use deterministic ids per club/week/index.
- Analysis completion is recorded in weekly state, independent of whether any
  insight was produced. A closed below-threshold week is therefore final.
- Concurrent cron/manual callers receive `in_progress`; failed AI work enters
  a cooldown instead of immediately recalling the model.
- Closing the current/future week early requires an admin and a reason; the
  reason is stored in weekly state.

## State transitions

- Membership request/decision/withdraw are server transactions. Firestore
  rules deny direct client writes to `club_memberships`.
- Presidency nominations expire after 7 days. Acceptance revalidates club
  status, nominee role, and the one-presidency rule inside the transaction.
- RSVP cancel and check-in read/write RSVP + attendance in one transaction, so
  races resolve to one consistent outcome. Duplicate check-in is idempotent.

## Volunteer hours and event lifecycle

- Check-in writes `hoursAwarded` as a snapshot on the attendance record.
- Achievement summaries prefer the snapshot; legacy attendance without one
  falls back to current event hours until `scripts/backfill-attendance-hours.mjs`
  is run (dry-run by default, `--apply` to write).
- Changing event hours is server-only and writes an `audit_logs` record.
  Existing snapshots are not rewritten.
- Deleting an event with attendance archives it (`archivedAt`/`archivedBy`)
  instead of deleting history. Archived events are hidden from normal lists
  but remain available to achievement history.

## Decisions and rejected alternatives

- **Keep linked responses, fix the promise** instead of splitting identity from
  content. This matches the approved product decision; retention deletion
  after the term is implemented in Phase 2.
- **Firestore state document + deterministic ids** instead of an external queue
  or lock service. It fits the current Firebase/Vercel deployment and is
  testable with an in-memory Firestore double.
- **Domain modules inside the existing Next.js app** instead of a separate
  backend service. A service split would add deployment/auth complexity without
  fixing the Phase 1 integrity issues.
- **No visual redesign in Phase 1.** Only behavior/error surfacing and wording
  required by approved decisions changed.

## Phase 2 security foundation

- **Verified university email.** `ALLOWED_EMAIL_DOMAINS` configures allowed
  domains; no university domain is hard-coded. Sensitive APIs require a
  verified address on an allowed domain and fail closed in production when
  unconfigured. Development allowances (`DEV_ALLOWED_EMAILS`,
  `AUTH_DEV_ALLOW_UNVERIFIED_EMAIL`, Auth emulator) are ignored in production.
  After sign-in the client calls `POST /api/auth/session`, which re-checks
  eligibility and syncs derived claims (`role`, `emailEligible`) that
  Firestore rules require. Existing ineligible accounts keep only their own
  profile read plus the verification UX until migrated/verified.
- **Admin role.** `users/{uid}.role` is the source of truth; custom claims are
  a synced copy. Grant/revoke (Admin → Users, `/api/admin/role`,
  `scripts/set-admin.mjs [--revoke]`) updates both, revokes refresh tokens and
  writes an audit log. Admin API access and rules fail closed when the claim
  and document disagree; session sync repairs the claim from the document.
  ID tokens are verified with revocation checking.
- **Response retention.** `SEMESTER_END_DATES` (configurable calendar, no
  built-in dates) plus `RESPONSE_RETENTION_DAYS` (minimum 30) drive the daily
  `/api/cron/retention` job and `scripts/delete-expired-responses.mjs`
  (dry-run by default). Only `assessment_responses` are deleted; analytics,
  insights and recommendations remain. `retention_runs` audit entries store
  counts and dates only. Runs are idempotent. Backups must expire within 35
  days after deletion and, after a disaster restore, retention is rerun
  before access reopens.
- **Data exposure.** Club/event/activity discovery goes through redacting
  APIs: inactive clubs are hidden from unauthorized users, and non-members
  receive no contact details, location, event description/hours or creator
  ids. Direct Firestore reads of clubs/events/activities require admin,
  president or approved-member access. Response submission and recommendation
  status changes are server-only so answers and completion values are
  validated server-side.
- **Firestore rules and indexes.** Rules validate field sets, types, sizes
  and ownership for users, categories, clubs, events and activities, and deny
  direct writes to server-managed collections. Composite indexes match the
  actual club/assessment/analytics/recommendation/notification/assignment/
  announcement queries. Emulator rules tests live in `tests/rules` and run via
  `npm run test:rules` where the Firebase CLI and Java are available.
- **Headers and rate limits.** Next.js sends CSP (compatible with Firebase,
  Next.js, Recharts and the QR scanner), Referrer-Policy, Permissions-Policy,
  frame/content-type protections and production HSTS. Every API route applies
  a named rate-limit policy scoped by IP/user/club/route as appropriate, with
  a `429 { error, code: "rate_limited", retryAfterSeconds }` contract and
  `Retry-After` header. The default store is per-instance memory behind a
  `RateLimitStore` abstraction: it damps abuse per instance but is not a
  strict distributed limit until a shared store is plugged in.

## Phase 3 AI/cron/notification reliability

- **LLM client** (`src/lib/ai/client.ts`, config in `src/lib/ai/config.ts`).
  Per-attempt timeout (`LLM_TIMEOUT_MS`), bounded retries with exponential
  backoff and full jitter for transient failures only (timeout, network,
  HTTP 408/409/429/5xx; `Retry-After` honoured up to the cap). Auth, config,
  oversized-input, invalid/truncated (`max_tokens`) and refused output fail
  immediately with a structured `AiError` kind. Every attempt logs a
  structured `llm_call` line (model, outcome, latency, token usage,
  estimated cost when prices are configured, stop reason) with no prompt,
  output, or credential content; per-week usage is also stored in
  `weekly_operations`. Model and all knobs are environment-configured and
  clamped to safe ranges.
- **Prompt safety** (`src/lib/ai/promptSafety.ts`). Trusted computed data and
  untrusted club/student text are separated: names, descriptions, goals,
  event/activity titles, previous questions, metric labels, earlier
  recommendation text and comments are JSON-framed between untrusted-data
  delimiters under an explicit instruction hierarchy, with control patterns
  (delimiters, role markers, fences, invisible/bidi characters, override
  phrases in English/Arabic) stripped. Comment count, per-comment length and
  total prompt size are capped (`LLM_MAX_*`); excess comments are evenly
  sampled, and the sample never drops below the privacy threshold.
- **AI output verification** (`src/lib/ai/verify.ts`). Deterministic checks
  run before anything is stored: free-text numbers/percentages/counts
  (including Arabic-Indic digits and spelled-out counts) must match computed
  analytics within rounding tolerance; causal claims (English/Arabic
  patterns) are rejected in every field; theme `mentions` must fit distinct
  respondents and comments actually included, with verbatim-quote and
  duplicate detection; strengths/areas keep only evidence-backed metric
  citations; recommendations must tie evidence to their area, state a goal
  above the baseline (or a supported participation target), and not duplicate
  open recommendations. Fail-safe policy: unsupported items are dropped,
  bad citations pruned, and an unsupported executive summary is replaced by
  a deterministic fallback. Drop counts and reason codes (never dropped
  text) are stored as `analysisVerification` and logged. Generated
  assessments are likewise checked for duplicates, personal-data questions,
  links/contacts, control patterns and missing focus metrics.
- **Resumable cron** (`src/lib/server/cronWeekly.ts`). Per-club jobs run with
  bounded concurrency (`WEEKLY_CRON_CONCURRENCY`) and a time budget
  (`WEEKLY_CRON_TIME_BUDGET_MS`); unfinished clubs defer to the next run.
  Each run closes/analyses up to `WEEKLY_CATCHUP_WEEKS` past weeks
  oldest-first, then generates the current week. Close, analysis and
  generation failures are isolated per club/week/stage: a close failure
  skips only that week's analysis and never blocks generation or other
  clubs. `weekly_operations` carries checkpoints, heartbeat timestamps and
  the last cron stage/outcome per club/week; `cron_runs` records each run's
  status, outcomes, failures and duration. Long LLM calls heartbeat the
  weekly lock (`withLockHeartbeat`) and results are committed only while
  the lock token is still owned, so a lock cannot expire unsafely under a
  slow call or be written over by a stale runner. Failed operations back
  off exponentially (1m doubling to a 6h cap). Cron authorization is a
  constant-time comparison with a 32-character minimum secret.
- **Notification outbox** (`src/lib/server/domain/notificationOutbox.ts`).
  Core operations queue notifications inside their own Firestore transaction
  (membership, presidency, announcements, weekly generation/analysis), so
  the core write and its notifications commit or roll back together.
  Entries are deduped by key+recipient, claimed with a lock, delivered to
  deterministic notification ids, retried with backoff up to
  `NOTIFICATION_MAX_ATTEMPTS`, then dead-lettered (`status: "dead"`) for
  admin inspection/requeue. Immediate delivery is attempted after enqueue;
  `/api/cron/notifications` (every 15 minutes) and the weekly cron process
  due entries and clean delivered entries past retention. One entry failing
  never stops the batch, and delivery can never duplicate a notification or
  fail the core operation.

## Phase 4 measurement methodology

Every published number has a definition, a period and a denominator, and
historical values do not move when membership or configuration changes later.

- **Participation denominator.** Eligible members are frozen when an
  assessment opens (`eligibleMembersSnapshot`, source `at_open`) and copied
  into analytics as `eligibleMembers`/`denominatorSource`. Participation is
  valid responses divided by that snapshot and is **not clipped** at 100%:
  members who join after opening may respond, so a rate above 1 is shown
  as-is. Legacy assessments freeze once, labelled `at_close_legacy` (frozen
  at close), `legacy_analytics` (copied from stored analytics) or
  `legacy_analysis_estimate` (current membership at first analysis/audit);
  the label travels into analytics and exports so estimates are never
  presented as exact.
- **Trends.** Each metric compares against the newest earlier week where
  that metric itself met the privacy threshold. The trend stores
  `previousWeekId` and `gapWeeks`; UI, AI prompts and exports name the actual
  comparison week and only call it a previous-week change when the gap is 1.
  Legacy trends without a comparison week are dropped at display/export.
- **Overall and university aggregates.** Overall satisfaction is the
  `overall_satisfaction` metric when visible, otherwise the
  respondent-weighted mean of visible metrics. University satisfaction is
  respondent-weighted (`overallResponseCount`) and participation is
  member-weighted (total responses / total eligible), never simple club
  averages. Clubs below the privacy threshold contribute **nothing** to
  university totals, so a sparse club cannot be recovered by differencing.
  Residual risk: when a club crosses the threshold, its own already-visible
  values enter the aggregate and an observer comparing weeks can see that
  entry; no below-threshold value is ever included.
- **Multiple choice.** Choice results are computed, stored
  (`choiceResults`), shown, exported and given to the AI. The threshold
  applies per option: sparse options merge into a suppressed bucket, and
  smallest visible options merge into it until the bucket itself is safe, so
  it cannot be recovered by subtraction. A bucket-only result is hidden.
  Option text reaches the LLM as untrusted data; only counts/percents are
  trusted.
- **Generated assessments.** The schema enforces the prompt mix (mostly
  rating, 1–2 multiple choice, at most 2 optional short answer), required
  flags, unique options and metric keys on rating/choice questions.
  Deterministic verification additionally requires a rating question for
  every focus metric (open recommendations), a `newMetricReason` for every
  metric key not used before, and — once at least 4 keys exist — at most 2
  new keys with at least half of keyed questions reusing existing keys.
  Duplicate/near-duplicate, repeated previous, leading, personal-data and
  wrong-language questions are rejected.
- **Recommendations.** Near-duplicates are detected deterministically
  (normalized token containment with stopwords, light stemming and synonyms,
  English and Arabic) within a batch and against open/recently completed
  recommendations across weeks; dismissed ones do not block re-proposal.
  Baseline, target (baseline + 0.3, capped at 5) and the measurement window
  (measure from creation week +2, deadline +4) freeze at creation. The
  outcome is the first privacy-visible value inside that window and after
  completion, snapshotted server-side (`measuredValue`/`measuredWeekId`);
  later weeks never move it, and an empty window expires. Status changes go
  through the API with authorization, a transition table
  (open ↔ in progress, complete, dismiss, reopen, restore), server-only
  completion snapshots and an `audit_logs` entry per change. The strict API
  schema has no field a client could use to forge completion values.
- **Runtime schemas.** `src/lib/data/schemas.ts` holds Zod schemas for the
  core collections (users, categories, clubs, assignments, memberships,
  events, activities, assessments, responses, analytics, insights,
  recommendations, notifications, attendance, announcements). Client and
  server reads parse through them; invalid legacy documents are skipped and
  logged (`invalid_firestore_doc` with collection/id/issue paths, never
  values) instead of crashing. Core write paths validate before writing.
- **Staleness.** Stored analytics always carry their computed week (and
  `computedAt`). Dashboards, insights and exports label that week and mark
  it stale once it is older than the last completed week; "latest" is never
  presented as the current week when it is not.
- **Audit/migration.** `scripts/audit-data-integrity.mjs` is dry-run by
  default and reports duplicate presidencies, role mismatches, stale
  nominations, duplicate weekly assessments/analytics, legacy attendance
  hours, denominator gaps, legacy analytics and recommendations without a
  measurement window. `--apply` performs only idempotent safe fixes (expire
  stale nominations, backfill attendance hours from the event, freeze legacy
  denominators) and writes an audit summary. Duplicates need a human
  decision and are never auto-merged or demoted.

## Phase 5 scale and operations

- **Pagination everywhere.** List APIs are cursor-paged (`?limit=&cursor=`,
  default 50, max 100) with stable ordering (sort field + document id) and
  `{ items, nextCursor, hasMore, limit }` contracts
  (`src/lib/pagination.ts`, `src/lib/server/pagination.ts`). Client services
  expose page variants plus capped collect wrappers for aggregates/exports;
  chronological lists (news, announcements, notifications) have load-more
  wiring. No code path issues a single unbounded Firestore read: internal
  scans (pipeline, cron, fan-out, scripts) read in bounded chunks and throw
  past a 10,000-item scan cap instead of silently truncating. The pipeline
  fetches only recent activities/events/assessments and the last ~2 years of
  analytics. Composite indexes in `firestore.indexes.json` match the paged
  queries. Search/filter pages still collect via bounded pages so filtering
  stays correct; moving search server-side is future work if collections
  outgrow the scan cap.
- **Announcement feed past 30 clubs.** Club ids are chunked under Firestore's
  30-value `in` limit; each chunk is cursor-paged and merged under the same
  pinned/newest ordering. `markAllRead` writes in chunks of 400.
- **Shared public-stats cache.** `/api/public/stats` serves a Firestore
  snapshot (`public_stats_cache/current`, server-write only) with TTL
  (`PUBLIC_STATS_TTL_MS`), a refresh lock with stale-while-refresh, and HTTP
  `Cache-Control`/`ETag`. Computation uses count aggregations and bounded,
  batch-loaded rows; only active clubs and upcoming non-archived events
  appear. Invalidation is TTL-based (delete the cache doc to force refresh).
- **CI and tooling.** GitHub Actions runs typecheck/lint/test/build, emulator
  rules tests (Firebase CLI + Java), and Playwright smoke specs, all with
  dummy env values. Node is pinned (`.nvmrc` 22, `engines`, `packageManager`).
  Coverage uses `@vitest/coverage-v8` with ratcheting thresholds.
- **Observability.** Structured JSON logs with request ids
  (`src/lib/server/observability.ts`), sensitive-field stripping, an
  env-gated error-report webhook (no vendor lock-in), in-process counters,
  and `GET /api/health` liveness/readiness. Cron/AI/outbox/retention signals
  are consolidated in `OPERATIONS.md` with dashboards/alerts to configure.
- **Operations docs.** `OPERATIONS.md` covers backup/restore, rollback
  (code + rules + indexes), retention, incident runbook, scaling limits
  (Firestore reads, cron duration, LLM cost) and the deployment checklist.

## Known later-phase architecture work

- A shared (distributed) rate-limit store and queue-based cron sharding if
  club count outgrows the per-run time budget.
- Server-side search/aggregates if collections outgrow the 10,000-item scan
  cap; authenticated E2E coverage beyond public smoke paths.

## Phase 6 UI redesign (design system, shell, all roles)

The interface was rebuilt as the "campus ledger" design system
(`docs/design-system.md`): semantic CSS-variable tokens in
`src/app/globals.css` exposed through `tailwind.config.ts` (legacy palette
aliases removed in 6B), Arabic-first type
(IBM Plex Sans Arabic + Plus Jakarta Sans), arch/ruled-line motifs, and
rebuilt primitives behind unchanged prop APIs. `RoleShell` was split into
presentational `NavList`/`MobileTabBar` (icons keyed by href, not English
label) plus a `useUnreadCount` hook; permission (`RoleGuard`, email gate,
`ClubGate` render-prop), service signatures, API/Firestore contracts,
pagination/load-more, QR and export flows are unchanged. Assessment rating
questions now use native radio inputs; charts ship sr-only data tables;
status is never colour-only. Landing, auth (incl. verification gate) and
every student route were recomposed in 6A. Phase 6B recomposed every
president and admin route on the same primitives (role-eyebrow
`PageHeader`, `SectionCard`, `StatGrid`, `FilterBar`, captioned
`DataTable`, `EmptyState` variants incl. `below-threshold` for suppressed
analytics), split `ItemsManager`/`AnnouncementsManager` into container +
presentation components, and deleted the legacy palette aliases after a
grep confirmed zero usage; `tests/designSystem6B.test.ts` keeps legacy
classes and direct `firebase/*` imports out of pages/components (the admin
dashboard reads through services only). No API/Firestore contract,
permission, pagination, export, QR or privacy semantics changed. No
dark-mode toggle existed; dark variable values are defined for readiness
only.
