import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Firestore rules tests run against the emulator, not in the default suite.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["tests/rules/**/*.test.ts"], testTimeout: 30_000 },
});
