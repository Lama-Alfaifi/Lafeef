// Grant or revoke admin for an existing, complete user profile.
// Firestore users/{uid}.role is the source of truth; custom claims are synced.
// Usage:
//   node --env-file=.env.local scripts/set-admin.mjs user@university.edu
//   node --env-file=.env.local scripts/set-admin.mjs user@university.edu --revoke
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const email = process.argv[2];
const revoke = process.argv.includes("--revoke");
if (!email) {
  console.error("Usage: node --env-file=.env.local scripts/set-admin.mjs <email> [--revoke]");
  process.exit(1);
}

initializeApp({
  credential: cert({
    projectId: process.env.FIREBASE_ADMIN_PROJECT_ID,
    clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n"),
  }),
});

const auth = getAuth();
const db = getFirestore();
const user = await auth.getUserByEmail(email);
const profileRef = db.doc(`users/${user.uid}`);
const profile = await profileRef.get();
if (!profile.exists || !profile.data()?.name || !profile.data()?.email) {
  console.error("User profile is missing or incomplete. Sign up in the app first; this script never creates partial profiles.");
  process.exit(1);
}

let role = "admin";
if (revoke) {
  const presidencies = await db.collection("clubs").where("presidentId", "==", user.uid).limit(1).get();
  role = presidencies.empty ? "student" : "president";
}
await profileRef.update({ role });
await auth.setCustomUserClaims(user.uid, { ...(user.customClaims ?? {}), role });
await auth.revokeRefreshTokens(user.uid);
await db.collection("audit_logs").add({
  type: revoke ? "admin_revoked" : "admin_granted",
  actorId: "script",
  targetUserId: user.uid,
  createdAt: Date.now(),
});
console.log(`${email} (${user.uid}) role is now ${role} in Firestore and custom claims. Sign out and back in.`);
