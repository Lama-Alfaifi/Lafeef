/**
 * Bundle sanity report from the last `next build` output.
 * Usage: npm run build && npm run bundle:check
 * Warns (exit 1) when total client JS exceeds the budget below.
 */
import { readdir, stat } from "node:fs/promises";
import path from "node:path";

// Total .next/static JS across all routes (not per-page first load),
// uncompressed. Measured ~3.6MB at Phase 5; budget leaves headroom and
// catches accidental heavy client imports. Per-page first load is in the
// `next build` route table (shared ~102kB).
const BUDGET_BYTES = 4_000_000;
const root = path.join(process.cwd(), ".next", "static");

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await walk(full));
    else if (entry.name.endsWith(".js")) files.push(full);
  }
  return files;
}

const files = await walk(root);
if (!files.length) {
  console.error("No build output found. Run `npm run build` first.");
  process.exit(1);
}
const sizes = await Promise.all(files.map(async (file) => ({
  file: path.relative(root, file),
  bytes: (await stat(file)).size,
})));
sizes.sort((a, b) => b.bytes - a.bytes);
const total = sizes.reduce((sum, f) => sum + f.bytes, 0);
console.log(`Client JS: ${files.length} files, ${(total / 1024).toFixed(0)} KiB total (budget ${(BUDGET_BYTES / 1024).toFixed(0)} KiB)`);
for (const f of sizes.slice(0, 10)) console.log(`  ${(f.bytes / 1024).toFixed(0).padStart(6)} KiB  ${f.file}`);
if (total > BUDGET_BYTES) {
  console.error("Bundle budget exceeded. Check for accidental client imports of server/heavy modules.");
  process.exit(1);
}
