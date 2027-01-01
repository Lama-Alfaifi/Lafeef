import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)), "server-only": fileURLToPath(new URL("./tests/helpers/serverOnly.ts", import.meta.url)) } },
  test: {
    include: ["tests/**/*.test.ts"],
    exclude: ["tests/rules/**", "node_modules/**"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      include: ["src/lib/**/*.ts", "src/utils/**/*.ts", "src/services/**/*.ts"],
      exclude: ["src/lib/i18n/**", "**/*.d.ts"],
      // Ratchet only: raise as coverage grows, never lower to pass CI.
      thresholds: { lines: 75, functions: 80, branches: 75, statements: 75 },
    },
  },
});
