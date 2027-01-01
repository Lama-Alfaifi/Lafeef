import { describe, expect, it } from "vitest";
import { adminRoleMismatch } from "@/lib/server/auth";
import { setAdminRole, syncUserClaims, type ClaimsAuth } from "@/lib/server/domain/adminRole";
import { FakeFirestore, asFirestore } from "./helpers/fakeFirestore";

function fakeAuth(claims: Record<string, unknown> = {}) {
  const state = { claims, revoked: [] as string[] };
  const auth: ClaimsAuth = {
    async getUser() { return { customClaims: state.claims }; },
    async setCustomUserClaims(_uid, next) { state.claims = next ?? {}; },
    async revokeRefreshTokens(uid) { state.revoked.push(uid); },
  };
  return { auth, state };
}

describe("admin role source of truth", () => {
  it("detects mismatch in either direction", () => {
    expect(adminRoleMismatch("admin", "admin")).toBe(false);
    expect(adminRoleMismatch("admin", "student")).toBe(true);
    expect(adminRoleMismatch("student", "admin")).toBe(true);
    expect(adminRoleMismatch("president", "president")).toBe(false);
  });

  it("syncs derived claims without dropping unrelated claims", async () => {
    const { auth, state } = fakeAuth({ other: 1 });
    expect(await syncUserClaims(auth, "u1", { role: "admin", emailEligible: true })).toBe(true);
    expect(state.claims).toEqual({ other: 1, role: "admin", emailEligible: true });
    expect(await syncUserClaims(auth, "u1", { role: "admin", emailEligible: true })).toBe(false);
  });

  it("grants and revokes in Firestore and claims, revoking refresh tokens", async () => {
    const db = new FakeFirestore().seed("users/u1", { name: "A", email: "a@example.edu", role: "student" });
    const { auth, state } = fakeAuth({ emailEligible: true });
    await setAdminRole({ auth, db: asFirestore(db) }, { uid: "u1", makeAdmin: true, actorUid: "root", now: 1 });
    expect(db.raw("users/u1")?.role).toBe("admin");
    expect(state.claims).toEqual({ emailEligible: true, role: "admin" });
    await setAdminRole({ auth, db: asFirestore(db) }, { uid: "u1", makeAdmin: false, actorUid: "root", now: 2 });
    expect(db.raw("users/u1")?.role).toBe("student");
    expect(state.claims.role).toBe("student");
    expect(state.revoked).toEqual(["u1", "u1"]);
    expect(db.all("audit_logs").map((a) => a.data.type)).toEqual(["admin_granted", "admin_revoked"]);
  });

  it("revoking a club president restores the president role", async () => {
    const db = new FakeFirestore()
      .seed("users/u1", { name: "A", email: "a@example.edu", role: "admin" })
      .seed("clubs/c1", { presidentId: "u1", status: "active" });
    const { auth } = fakeAuth({ role: "admin" });
    expect((await setAdminRole({ auth, db: asFirestore(db) }, { uid: "u1", makeAdmin: false, actorUid: "root" })).role).toBe("president");
  });

  it("refuses incomplete profiles instead of creating a partial admin", async () => {
    const db = new FakeFirestore().seed("users/u1", { role: "student" });
    const { auth } = fakeAuth();
    await expect(
      setAdminRole({ auth, db: asFirestore(db) }, { uid: "u1", makeAdmin: true, actorUid: "root" }),
    ).rejects.toMatchObject({ status: 404 });
  });
});
