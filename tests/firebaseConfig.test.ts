import { describe, expect, it } from "vitest";
import { invalidFirebaseSettings } from "@/lib/firebase/config";

const good = {
  apiKey: "AIzaSyExampleKey123", authDomain: "demo.firebaseapp.com", projectId: "demo",
  appId: "1:123456789012:web:abcdef123456", storageBucket: "demo.firebasestorage.app", messagingSenderId: "123456789012",
};

describe("Firebase settings check", () => {
  it("accepts a complete, clean configuration", () => {
    expect(invalidFirebaseSettings(good)).toEqual([]);
  });
  it("reports missing required settings by name", () => {
    expect(invalidFirebaseSettings({ ...good, appId: undefined, projectId: "" })).toEqual(["projectId", "appId"]);
  });
  it("catches characters that break request headers (spaces, quotes, Arabic, invisible)", () => {
    expect(invalidFirebaseSettings({ ...good, appId: "1:123:web:abc " })).toEqual(["appId"]);
    expect(invalidFirebaseSettings({ ...good, appId: "\"1:123:web:abc\"".replace(/"/g, "\u201c") })).toEqual(["appId"]);
    expect(invalidFirebaseSettings({ ...good, apiKey: "AIza\u200bKey" })).toEqual(["apiKey"]);
    expect(invalidFirebaseSettings({ ...good, authDomain: "دومين.com" })).toEqual(["authDomain"]);
  });
  it("allows optional settings to be empty but not corrupt", () => {
    expect(invalidFirebaseSettings({ ...good, storageBucket: undefined, messagingSenderId: "" })).toEqual([]);
    expect(invalidFirebaseSettings({ ...good, storageBucket: "bad bucket" })).toEqual(["storageBucket"]);
  });
  it("never includes the values themselves in the result", () => {
    expect(JSON.stringify(invalidFirebaseSettings({ ...good, apiKey: "secret value" }))).not.toContain("secret");
  });
});