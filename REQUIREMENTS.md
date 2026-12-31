# Requirements

## Tools
- Node.js 20 or newer, and npm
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
| `LLM_MODEL` | Model name used for generation and analysis |
| `CRON_SECRET` | Any long random string; protects `/api/cron/weekly` |
| `CHECKIN_SECRET` | Any long random string (16+ characters); signs event QR codes |
| `MIN_RESPONSES_THRESHOLD` | Minimum valid responses per metric/comment group. Production values below `5` are clamped to `5` |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | Optional. Shown in the Support button; leave empty if there is no mailbox |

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

## Deployment checklist
- Add every variable above in Vercel → Settings → Environment Variables.
- Add the deployed domain in Firebase → Authentication → Settings → Authorized domains.
- Restrict the Firebase web API key to your domain in Google Cloud Console.
- Set `MIN_RESPONSES_THRESHOLD=5` (or higher).
- Deploy updated Firestore rules before/with the Phase 1 code: membership, event hours/archive, weekly state and audit logs are server-managed.
- Optionally backfill legacy attendance hours: `node --env-file=.env.local scripts/backfill-attendance-hours.mjs` (dry-run), then rerun with `--apply` after reviewing the count.