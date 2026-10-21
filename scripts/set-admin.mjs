// Promote an existing registered user to admin (the only way to create the first admin).
// Usage:  node --env-file=.env.local scripts/set-admin.mjs user@university.edu
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const email = process.argv[2];
if (!email) {
  console.error("Usage: node --env-file=.env.local scripts/set-admin.mjs <email>");
  process.exit(1);
}

initializeApp({
  credential: cert({
    projectId: process.env.FIREBASE_ADMIN_PROJECT_ID,
    clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n"),
  }),
});

const user = await getAuth().getUserByEmail(email);
await getAuth().setCustomUserClaims(user.uid, { role: "admin" });
await getFirestore().doc(`users/${user.uid}`).set({ role: "admin" }, { merge: true });
console.log(`✔ ${email} (${user.uid}) is now an admin. Sign out and back in to refresh the token.`);
