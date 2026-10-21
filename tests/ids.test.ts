import { describe, expect, it } from "vitest";
import { idSchema } from "@/lib/ids";

describe("idSchema", () => {
  it("accepts Firestore-style ids", () => {
    expect(idSchema.safeParse("Xk3fT9aQ2LmZ").success).toBe(true);
    expect(idSchema.safeParse("club_user-1").success).toBe(true);
  });
  it("rejects anything that could change a document path or is empty/oversized", () => {
    for (const bad of ["", "a/b", "../x", "a b", "x".repeat(129)]) expect(idSchema.safeParse(bad).success, bad).toBe(false);
  });
});