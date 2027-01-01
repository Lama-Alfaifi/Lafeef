// Delete individual assessment responses after the configured semester end
// plus the retention review period. Dry-run by default; --apply deletes.
// Usage: node --env-file=.env.local scripts/delete-expired-responses.mjs [--apply]
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const apply = process.argv.includes("--apply");
const DAY_MS = 24 * 60 * 60_000;
const retentionDays = Math.max(30, Number.parseInt(process.env.RESPONSE_RETENTION_DAYS ?? "30", 10) || 30);
const semesterEnds = (process.env.SEMESTER_END_DATES ?? "")
  .split(/[\s,;]+/)
  .filter(Boolean)
  .map((part) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(part);
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59, 999) : null;
  })
  .filter((v) => v !== null);
const now = Date.now();
const due = semesterEnds.filter((end) => now >= end + retentionDays * DAY_MS);
if (due.length === 0) {
  console.log("No semester end is due for retention deletion (check SEMESTER_END_DATES). Nothing deleted.");
  process.exit(0);
}
const semesterEnd = Math.max(...due);

initializeApp({
  credential: cert({
    projectId: process.env.FIREBASE_ADMIN_PROJECT_ID,
    clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n"),
  }),
});
const db = getFirestore();
const query = db.collection("assessment_responses").where("submittedAt", "<=", semesterEnd);
const matched = (await query.count().get()).data().count;
let deleted = 0;
if (apply) {
  for (;;) {
    const snap = await query.orderBy("submittedAt").limit(400).get();
    if (snap.empty) break;
    const batch = db.batch();
    snap.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    deleted += snap.size;
    if (snap.size < 400) break;
  }
}
await db.collection("retention_runs").add({
  type: "assessment_response_retention",
  actor: "script",
  dryRun: !apply,
  semesterEnd,
  retentionDays,
  matched,
  deleted,
  createdAt: now,
});
console.log(`${apply ? "Deleted" : "Dry run: would delete"} ${apply ? deleted : matched} individual response(s) submitted on or before ${new Date(semesterEnd).toISOString()}. Aggregates were not touched.`);
