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
| `ANTHROPIC_API_KEY`, `LLM_MODEL` | server only | Used for assessment generation and insights. |
| `CRON_SECRET` | server only | Protects `/api/cron/weekly`. |
| `CHECKIN_SECRET` | server only | Signs event check-in QR codes. Use a long random value (16+ characters). |
| `MIN_RESPONSES_THRESHOLD` | server only | Minimum valid responses for each metric/comment group. Default 5; production values below 5 are clamped to 5. |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | browser | Shown in the Support button. Leave empty until a real mailbox exists. |

Never commit `.env.local`.

## Scripts
`npm run dev` · `npm run build` · `npm run typecheck` · `npm run lint` · `npm test`

Before every release: `typecheck`, `lint`, `test` and `build` must all pass.

## Privacy rules (enforced in code and Firestore rules)
- Individual assessment responses are confidential and are never shown to presidents or admins in the app; only aggregates are shown. Responses remain linked to the account in storage to prevent duplicates and verify eligibility, so they are not described as technically anonymous.
- Every metric, distribution, trend and comment group must independently meet `MIN_RESPONSES_THRESHOLD`; sparse metrics stay hidden in the app, Excel exports and LLM input.
- The AI never calculates statistics. All numbers are computed deterministically in `src/lib/analytics`, and every AI finding is checked against them (`src/lib/ai/verify.ts`).
- Improvements are described as "metric increased after the recommendation was implemented", never as a proven cause.
- Volunteer hours are credited only through QR check-in. The awarded hours are snapshotted on the attendance record, so later event edits do not rewrite earned hours. Events with attendance are archived instead of deleted.
- The public landing page reads only aggregate counts and public club/event names through `/api/public/stats` (cached 5 minutes).

## Weekly AI cycle
`vercel.json` calls `GET /api/cron/weekly` (Mondays 03:00 UTC, protected by `CRON_SECRET`):
close and analyse last week, then generate this week's assessments. Presidents can also trigger both manually.
Cron and manual triggers share a per-club/week idempotency state (`weekly_operations`), so concurrent runs do not duplicate assessments, insights, recommendations or notifications. See `ARCHITECTURE.md`.