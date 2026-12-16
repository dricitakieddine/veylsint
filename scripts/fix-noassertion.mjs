/**
 * One-off reconciliation: apply the authoritative cached license value to every
 * entry currently holding the literal GitHub sentinel "NOASSERTION".
 *
 * The refresh writer now assigns null for NOASSERTION; this repairs entries that
 * were written before that fix, using scripts/.repo-cache.json (already resolved).
 */
import fs from "node:fs";
import path from "node:path";

const ENTRIES_PATH = path.resolve("src/data/entries.json");
const CACHE_PATH = path.resolve("scripts/.repo-cache.json");

const entries = JSON.parse(fs.readFileSync(ENTRIES_PATH, "utf8"));
const cache = JSON.parse(fs.readFileSync(CACHE_PATH, "utf8"));

let fixed = 0;
for (const entry of entries) {
  if (entry.license !== "NOASSERTION") continue;
  const cached = entry.github_repo ? cache.repos?.[entry.github_repo] : null;
  const before = entry.license;
  entry.license = cached?.license ?? null;
  fixed++;
  console.log(`${entry.id}: ${before} -> ${entry.license ?? "null"} (cache source: ${cached?.source ?? "none"})`);
}

fs.writeFileSync(ENTRIES_PATH, JSON.stringify(entries, null, 2) + "\n");
console.log(`\nReconciled ${fixed} entries.`);
