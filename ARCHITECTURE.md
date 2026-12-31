# Lafeef architecture

This document records the Phase 1 architecture after the privacy/data-integrity
fixes. It is intentionally practical: boundaries exist where they prevent a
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
- Notifications are side effects. `safeNotify` logs failure without turning a
  committed core transition into an apparent failure, and dedupe keys make
  retries produce one notification per recipient.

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
  content in Phase 1. This matches the approved product decision; retention
  deletion after the term remains a later phase.
- **Firestore state document + deterministic ids** instead of an external queue
  or lock service. It fits the current Firebase/Vercel deployment and is
  testable with an in-memory Firestore double.
- **Domain modules inside the existing Next.js app** instead of a separate
  backend service. A service split would add deployment/auth complexity without
  fixing the Phase 1 integrity issues.
- **No visual redesign in Phase 1.** Only behavior/error surfacing and wording
  required by approved decisions changed.

## Known later-phase architecture work

- University-email verification with configurable domains (Phase 2).
- Response retention deletion after term + 30 days (Phase 2).
- Stronger Firestore rules validation and emulator tests (Phase 2).
- LLM timeout/retry/usage accounting, prompt-injection hardening, cron
  catch-up/checkpoints and notification outbox (Phase 3).
- Runtime parsers for all Firestore boundaries and broader API/E2E tests.
