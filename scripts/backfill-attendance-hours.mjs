/** Backfill legacy hoursAwarded. Dry-run by default; use --apply to write. */
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { scanCollection } from "./lib/scan.mjs";

const apply = process.argv.includes("--apply");
const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");
if (!projectId || !clientEmail || !privateKey) {
  console.error("Missing Firebase Admin environment variables.");
  process.exit(1);
}

initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
const db = getFirestore();
const attendance = await scanCollection(db, "event_attendance");
const missing = attendance.filter((d) => typeof d.data().hoursAwarded !== "number");
console.log(`${missing.length} legacy attendance documents need hoursAwarded (${apply ? "apply" : "dry-run"}).`);

let updated = 0;
for (let i = 0; i < missing.length; i += 400) {
  const chunk = missing.slice(i, i + 400);
  const events = await db.getAll(...chunk.map((d) => db.doc(`events/${d.data().eventId}`)));
  const batch = db.batch();
  chunk.forEach((doc, index) => {
    const hours = events[index]?.data()?.hours;
    const hoursAwarded = typeof hours === "number" && Number.isFinite(hours) && hours > 0 && hours <= 24
      ? Math.round(hours * 100) / 100
      : 0;
    if (apply) batch.update(doc.ref, { hoursAwarded, hoursSource: "legacy_event_snapshot" });
    updated++;
  });
  if (apply) await batch.commit();
}
console.log(`${apply ? "Updated" : "Would update"} ${updated} documents.`);
