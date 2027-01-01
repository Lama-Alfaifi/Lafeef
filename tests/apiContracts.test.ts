import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}

interface ServiceCall { method: "GET" | "POST"; path: string; source: string }

function serviceCalls(): ServiceCall[] {
  const calls: ServiceCall[] = [];
  for (const file of filesUnder(join(root, "src/services")).filter((f) => f.endsWith(".ts"))) {
    const text = readFileSync(file, "utf8");
    const pattern = /api(Get|Post)(?:<[^>]*>)?\(\s*([`"'])(\/api\/[^`"']+)\2/g;
    for (const match of text.matchAll(pattern)) {
      calls.push({
        method: match[1] === "Get" ? "GET" : "POST",
        path: match[3]!.split("?")[0]!,
        source: file.slice(root.length + 1),
      });
    }
  }
  return calls;
}

describe("service/API route contract", () => {
  it("every apiGet/apiPost call in services has a matching route handler", () => {
    const missing: string[] = [];
    for (const call of serviceCalls()) {
      // Template segments map to dynamic route folders, e.g. /api/clubs/${id} -> /api/clubs/[id].
      const normalized = call.path
        .replace(/\$\{[^}]*\}/g, "[id]")
        .replace(/\[id\]\?$/, "")
        .replace(/\?$/, "");
      const candidates = [normalized, normalized.replace(/\[id\]$/, "")];
      const routeFile = candidates
        .map((candidate) => join(root, "src/app", candidate, "route.ts"))
        .find((candidate) => existsSync(candidate)) ?? join(root, "src/app", normalized, "route.ts");
      if (!existsSync(routeFile)) {
        missing.push(`${call.method} ${call.path} (${call.source}) -> missing route.ts`);
        continue;
      }
      const route = readFileSync(routeFile, "utf8");
      if (!new RegExp(`export const ${call.method}\\b`).test(route)) {
        missing.push(`${call.method} ${call.path} (${call.source}) -> route has no ${call.method} export`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("student event status is not silently replaced with empty data", () => {
    const page = readFileSync(join(root, "src/app/(student)/events/page.tsx"), "utf8");
    expect(page).not.toContain("getMyEventStatus().catch");
  });
});
