import { describe, expect, it } from "vitest";
import { authErrorMessage } from "@/lib/auth/errors";
import { toUserMessage } from "@/lib/errors";
import { translate } from "@/lib/i18n/core";
import { SERVER_MESSAGE_KEYS, localizeServerMessage } from "@/lib/i18n/serverMessages";

describe("localised error messages", () => {
  it("translates Firestore, network and unknown errors to Arabic", () => {
    expect(toUserMessage({ code: "permission-denied" }, "ar")).toBe(translate("ar", "err.permission-denied"));
    expect(toUserMessage(new TypeError("Failed to fetch"), "ar")).toBe(translate("ar", "err.network"));
    expect(toUserMessage("x", "ar")).toBe(translate("ar", "err.generic"));
  });

  it("translates auth errors, grouping wrong-password and user-not-found with invalid-credential", () => {
    const expected = translate("ar", "err.auth.invalid-credential");
    expect(authErrorMessage({ code: "auth/invalid-credential" }, "ar")).toBe(expected);
    expect(authErrorMessage({ code: "auth/wrong-password" }, "ar")).toBe(expected);
    expect(authErrorMessage({ code: "auth/user-not-found" }, "ar")).toBe(expected);
    expect(authErrorMessage({ code: "auth/something-new" }, "ar")).toBe(translate("ar", "err.auth.generic"));
  });

  it("keeps English output unchanged by default (server and tests run in English)", () => {
    expect(toUserMessage({ code: "auth/invalid-credential" })).toBe("Incorrect email or password.");
  });

  it("every server message key reproduces the exact English text and has a different Arabic text", () => {
    for (const [message, key] of Object.entries(SERVER_MESSAGE_KEYS)) {
      expect(translate("en", key), message).toBe(message);
      expect(translate("ar", key), message).not.toBe(message);
    }
  });

  it("translates known server messages and passes unknown ones through", () => {
    expect(localizeServerMessage("You do not manage this club", "ar")).toBe(translate("ar", "srv.notYourClub"));
    expect(localizeServerMessage("Cannot change a pending membership to pending", "ar")).toBe("Cannot change a pending membership to pending");
  });
});