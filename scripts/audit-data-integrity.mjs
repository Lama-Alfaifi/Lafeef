/**
 * Data-integrity audit. Dry-run by default; --apply performs only the
 * idempotent safe fixes (expire stale nominations, backfill legacy
 * attendance hours, freeze legacy participation denominators).
 * Duplicate presidencies/assessments and legacy analytics are reported
 * for a human decision and never changed automatically.
 *
 * Usage: node --env-file=.env.local scripts/audit-data-integrity.mjs [--apply] [--json]
 * Review the dry-run output first. Do not run --apply against production
 * without a backup and a reviewed dry run.
 */
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { auditData, auditSummary } from "./lib/data-audit.mjs";
import { scanCollection } from "./lib/scan.mjs";

const apply = process.argv.includes("--apply");
const asJson = process.argv.includes("--json");
const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");
if (!projectId || !clientEmail || !privateKey) {
  console.error("Missing Firebase Admin environment variables.");
  process.exit(1);
}

initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
const db = getFirestore();

const COLLECTIONS = [
  "clubs", "users", "president_assignments", "assessments", "analytics",
  "event_attendance", "events", "club_memberships", "recommendations",
];
const collections = {};
for (const name of COLLECTIONS) {
  const docs = await scanCollection(db, name);
  collections[name] = docs.map((d) => ({ id: d.id, data: d.data() }));
}

const report = auditData(collections, Date.now());
if (asJson) {
  console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", ...report }, null, 2));
} else {
  console.log(`Data-integrity audit (${apply ? "apply" : "dry-run"}) for project ${projectId}`);
  for (const [key, count] of Object.entries(auditSummary(report))) {
    console.log(`  ${key}: ${count}`);
  }
  console.log(`  safe actions: ${report.safeActions.length}`);
  console.log("Run with --json for full findings (ids only, no response content).");
}

if (apply) {
  let applied = 0;
  for (let i = 0; i < report.safeActions.length; i += 400) {
    const batch = db.batch();
    for (const action of report.safeActions.slice(i, i + 400)) {
      batch.update(db.doc(`${action.collection}/${action.id}`), action.patch);
      applied++;
    }
    await batch.commit();
  }
  await db.collection("audit_logs").add({
    action: "data_integrity_audit_apply",
    actor: "script",
    summary: auditSummary(report),
    appliedActions: applied,
    createdAt: Date.now(),
  });
  console.log(`Applied ${applied} safe action(s). Re-run the audit to verify idempotency.`);
} else {
  console.log("Dry run only; nothing was written. Re-run with --apply after review.");
}
