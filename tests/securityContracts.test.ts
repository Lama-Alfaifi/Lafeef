import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}

describe("Phase 2 security contracts", () => {
  it("every API route applies a named rate-limit policy", () => {
    const routes = filesUnder(join(root, "src/app/api")).filter((f) => f.endsWith("route.ts"));
    const missing = routes.filter((f) => !readFileSync(f, "utf8").includes("enforceRateLimit("));
    expect(missing).toEqual([]);
  });

  it("sensitive client writes go through the server, not direct Firestore", () => {
    const assessments = readFileSync(join(root, "src/services/assessments.ts"), "utf8");
    const insights = readFileSync(join(root, "src/services/insights.ts"), "utf8");
    expect(assessments).not.toContain('setDoc(doc(db, "assessment_responses"');
    expect(insights).not.toContain('updateDoc(doc(db, "recommendations"');
  });

  it("no product copy claims technical anonymity", () => {
    const files = [
      ...filesUnder(join(root, "src")),
      join(root, "README.md"),
      join(root, "REQUIREMENTS.md"),
      join(root, "ARCHITECTURE.md"),
    ].filter((f) => /\.(ts|tsx|md)$/.test(f));
    const offenders = files.filter((f) => {
      const text = readFileSync(f, "utf8");
      return /\banonymous\b/i.test(text) && !/not (?:described as )?technically anonymous/i.test(text);
    });
    expect(offenders).toEqual([]);
  });
});
