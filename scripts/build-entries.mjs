import fs from "node:fs";
import path from "node:path";
import { batch1 } from "./seed/batch1.mjs";
import { batch2 } from "./seed/batch2.mjs";
import { batch3 } from "./seed/batch3.mjs";
import { batch4 } from "./seed/batch4.mjs";

const OUT_PATH = path.resolve(process.cwd(), "src/data/entries.json");
const CACHE_PATH = path.resolve(process.cwd(), "scripts/.repo-cache.json");
const OVERRIDES_PATH = path.resolve(process.cwd(), "src/data/overrides.json");

const all = [...batch1, ...batch2, ...batch3, ...batch4];

// Apply editorial corrections (canonical URLs and repository moves).
if (fs.existsSync(OVERRIDES_PATH)) {
  const overrides = JSON.parse(fs.readFileSync(OVERRIDES_PATH, "utf8"));
  for (const entry of all) {
    const patch = overrides[entry.id];
    if (!patch) continue;
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) delete entry[key];
      else entry[key] = value;
    }
  }
}

// Preserve the latest verified link state when regenerating from seed copy.
if (fs.existsSync(OUT_PATH)) {
  const existingById = new Map(
    JSON.parse(fs.readFileSync(OUT_PATH, "utf8")).map((entry) => [entry.id, entry])
  );
  for (const entry of all) {
    const previous = existingById.get(entry.id);
    if (!previous) continue;
    if (previous.link_status) entry.link_status = previous.link_status;
    if (previous.verified_at) entry.verified_at = previous.verified_at;
    if (previous.stars_delta_7d != null) entry.stars_delta_7d = previous.stars_delta_7d;
  }
}

const VALID_PRICING = new Set(["free", "freemium", "paid", "open_source"]);
const VALID_TYPES = new Set(["tool", "awesome_list", "app", "platform", "resource", "api"]);

// Merge the most recent live GitHub snapshot.
const cache = fs.existsSync(CACHE_PATH)
  ? JSON.parse(fs.readFileSync(CACHE_PATH, "utf8")).repos ?? {}
  : {};

const seenIds = new Set();
const seenUrls = new Set();
const errors = [];

for (const entry of all) {
  if (!entry.id || seenIds.has(entry.id)) {
    errors.push(`Duplicate or missing id: ${entry.id}`);
  }
  seenIds.add(entry.id);

  if (!entry.url || seenUrls.has(entry.url)) {
    errors.push(`Duplicate or missing url for ${entry.id}: ${entry.url}`);
  }
  seenUrls.add(entry.url);

  if (!VALID_PRICING.has(entry.pricing)) {
    errors.push(`Invalid pricing on ${entry.id}: ${entry.pricing}`);
  }
  if (!VALID_TYPES.has(entry.entry_type)) {
    errors.push(`Invalid entry_type on ${entry.id}: ${entry.entry_type}`);
  }
  if (!entry.how_it_works || !Array.isArray(entry.how_it_works.steps) || entry.how_it_works.steps.length < 3) {
    errors.push(`Missing how_it_works.steps on ${entry.id}`);
  }
  if (!entry.source?.name || !entry.source?.url) {
    errors.push(`Missing source on ${entry.id}`);
  }

  if (entry.github_repo) {
    const match = cache[entry.github_repo] ?? cache[entry.github_repo.toLowerCase()];
    if (match) {
      if (typeof match.stars === "number") entry.github_stars = match.stars;
      if (match.pushed_at) entry.last_updated = match.pushed_at;
      if (match.license && match.license !== "NOASSERTION") entry.license = match.license;
    }
  }
}

if (errors.length > 0) {
  console.error("Schema validation failed:\n" + errors.join("\n"));
  process.exit(1);
}

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, JSON.stringify(all, null, 2) + "\n");

const byCategory = {};
for (const e of all) {
  byCategory[e.category] = (byCategory[e.category] || 0) + 1;
}
console.log(`Built ${all.length} entries into ${OUT_PATH}`);
console.table(byCategory);
