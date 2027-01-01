import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

// Requires the Firestore emulator: npm run test:rules
// (firebase-tools CLI + a Java runtime must be installed locally.)
let env: RulesTestEnvironment;

const claims = (role: string) => ({ role, emailEligible: true, email_verified: true });

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-lafeef",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "users/admin1"), { uid: "admin1", name: "Admin", email: "a@example.edu", interests: [], role: "admin", createdAt: 1 });
    await setDoc(doc(db, "users/pres1"), { uid: "pres1", name: "Pres", email: "p@example.edu", interests: [], role: "president", createdAt: 1 });
    await setDoc(doc(db, "users/stu1"), { uid: "stu1", name: "Stu", email: "s@example.edu", interests: [], role: "student", createdAt: 1 });
    await setDoc(doc(db, "users/stu2"), { uid: "stu2", name: "Stu Two", email: "s2@example.edu", interests: [], role: "student", createdAt: 1 });
    const club = {
      name: "Chess", categoryId: "cat1", description: "d", mission: "m", goals: [],
      contact: { email: "club@example.edu" }, socialLinks: [], status: "active",
      presidentId: "pres1", createdAt: 1, updatedAt: 1,
    };
    await setDoc(doc(db, "clubs/club1"), club);
    await setDoc(doc(db, "clubs/club2"), { ...club, name: "Hidden", status: "inactive", presidentId: null });
    await setDoc(doc(db, "club_memberships/club1_stu1"), { clubId: "club1", userId: "stu1", role: "member", status: "approved", requestedAt: 1 });
    await setDoc(doc(db, "assessment_responses/a1_stu1"), {
      assessmentId: "a1", clubId: "club1", userId: "stu1", answers: { q1: 5 }, submittedAt: 1,
    });
    await setDoc(doc(db, "recommendations/r1"), { clubId: "club1", status: "in_progress", createdAt: 1, updatedAt: 1 });
    await setDoc(doc(db, "notifications/n1"), { userId: "stu1", type: "x", title: "t", body: "b", read: false, createdAt: 1 });
    await setDoc(doc(db, "categories/cat1"), { name: "Sports", createdAt: 1 });
    await setDoc(doc(db, "notification_outbox/o1"), { userId: "stu1", status: "dead", attempts: 5 });
    await setDoc(doc(db, "cron_runs/run1"), { type: "weekly", status: "completed" });
    await setDoc(doc(db, "public_stats_cache/current"), { updatedAt: 1, expiresAt: 2, data: { clubs: 1 } });
    await setDoc(doc(db, "audit_logs/log1"), { action: "x", clubId: "club1", createdAt: 1 });
    await setDoc(doc(db, "retention_runs/run1"), { matched: 3, deleted: 3, createdAt: 1 });
    await setDoc(doc(db, "weekly_operations/club1_2027-W01"), { clubId: "club1", weekId: "2027-W01" });
    await setDoc(doc(db, "announcements/ann1"), {
      clubId: "club1", title: "Hi", body: "b", pinned: false, createdBy: "pres1", createdAt: 1,
    });
    await setDoc(doc(db, "events/ev1"), {
      clubId: "club1", title: "Meet", description: "d", startsAt: 10, createdBy: "pres1",
    });
  });
});

const as = (uid: string, role: string) => env.authenticatedContext(uid, claims(role)).firestore();

describe("firestore rules", () => {
  it("individual responses are owner-only, even for president and admin", async () => {
    await assertSucceeds(getDoc(doc(as("stu1", "student"), "assessment_responses/a1_stu1")));
    await assertFails(getDoc(doc(as("pres1", "president"), "assessment_responses/a1_stu1")));
    await assertFails(getDoc(doc(as("admin1", "admin"), "assessment_responses/a1_stu1")));
    await assertFails(getDoc(doc(as("stu2", "student"), "assessment_responses/a1_stu1")));
  });

  it("response and recommendation writes are server-only", async () => {
    await assertFails(setDoc(doc(as("stu1", "student"), "assessment_responses/a2_stu1"), {
      assessmentId: "a2", clubId: "club1", userId: "stu1", answers: { q1: 5 }, submittedAt: 2,
    }));
    await assertFails(updateDoc(doc(as("pres1", "president"), "recommendations/r1"), { status: "completed" }));
  });

  it("inactive clubs and contact data are hidden from non-members", async () => {
    await assertFails(getDoc(doc(as("stu2", "student"), "clubs/club1")));
    await assertFails(getDoc(doc(as("stu1", "student"), "clubs/club2")));
    await assertSucceeds(getDoc(doc(as("stu1", "student"), "clubs/club1")));
    await assertSucceeds(getDoc(doc(as("admin1", "admin"), "clubs/club2")));
  });

  it("admin access fails closed on claim/document mismatch", async () => {
    // Claim says admin, document says student.
    await assertFails(getDocs(collection(as("stu1", "admin"), "users")));
    // Document says admin, claim does not.
    await assertFails(getDocs(collection(as("admin1", "student"), "users")));
    await assertSucceeds(getDocs(collection(as("admin1", "admin"), "users")));
  });

  it("unverified or ineligible users cannot read shared data", async () => {
    const db = env.authenticatedContext("stu1", { role: "student", emailEligible: false, email_verified: false }).firestore();
    await assertFails(getDoc(doc(db, "categories/cat1")));
    await assertSucceeds(getDoc(doc(db, "users/stu1")));
  });

  it("profile updates cannot change role or add unknown fields", async () => {
    await assertSucceeds(updateDoc(doc(as("stu1", "student"), "users/stu1"), { name: "New Name" }));
    await assertFails(updateDoc(doc(as("stu1", "student"), "users/stu1"), { role: "admin" }));
    await assertFails(updateDoc(doc(as("stu1", "student"), "users/stu1"), { name: "x".repeat(101) }));
  });

  it("president club edits are field-limited and validated", async () => {
    await assertSucceeds(updateDoc(doc(as("pres1", "president"), "clubs/club1"), { description: "New", updatedAt: 2 }));
    await assertFails(updateDoc(doc(as("pres1", "president"), "clubs/club1"), { status: "inactive", updatedAt: 2 }));
    await assertFails(updateDoc(doc(as("pres1", "president"), "clubs/club1"), { contact: { email: "x".repeat(300) }, updatedAt: 2 }));
  });

  it("notifications can only be marked read by their owner", async () => {
    await assertSucceeds(updateDoc(doc(as("stu1", "student"), "notifications/n1"), { read: true }));
    await assertFails(updateDoc(doc(as("stu1", "student"), "notifications/n1"), { title: "forged" }));
    await assertFails(updateDoc(doc(as("stu2", "student"), "notifications/n1"), { read: true }));
  });

  it("outbox and cron run records are admin-read, server-write only", async () => {
    await assertSucceeds(getDoc(doc(as("admin1", "admin"), "notification_outbox/o1")));
    await assertSucceeds(getDoc(doc(as("admin1", "admin"), "cron_runs/run1")));
    await assertFails(getDoc(doc(as("stu1", "student"), "notification_outbox/o1")));
    await assertFails(getDoc(doc(as("pres1", "president"), "cron_runs/run1")));
    await assertFails(updateDoc(doc(as("admin1", "admin"), "notification_outbox/o1"), { status: "pending" }));
    await assertFails(setDoc(doc(as("admin1", "admin"), "cron_runs/forged"), { status: "completed" }));
  });

  it("ops collections are admin-read, server-write only", async () => {
    for (const path of [
      "public_stats_cache/current", "audit_logs/log1",
      "retention_runs/run1", "weekly_operations/club1_2027-W01",
    ]) {
      await assertSucceeds(getDoc(doc(as("admin1", "admin"), path)));
      await assertFails(getDoc(doc(as("stu1", "student"), path)));
      await assertFails(getDoc(doc(as("pres1", "president"), path)));
      await assertFails(updateDoc(doc(as("admin1", "admin"), path), { forged: true }));
    }
  });

  it("announcements and events are not directly readable by non-members", async () => {
    await assertFails(getDoc(doc(as("stu1", "student"), "announcements/ann1")));
    await assertSucceeds(getDoc(doc(as("admin1", "admin"), "announcements/ann1")));
    await assertSucceeds(getDoc(doc(as("stu1", "student"), "events/ev1")));
    await assertFails(getDoc(doc(as("stu2", "student"), "events/ev1")));
  });

  it("membership lists stay scoped to the owner", async () => {
    await assertSucceeds(getDocs(query(collection(as("stu1", "student"), "club_memberships"), where("userId", "==", "stu1"))));
    await assertFails(getDocs(collection(as("stu2", "student"), "club_memberships")));
  });
});
