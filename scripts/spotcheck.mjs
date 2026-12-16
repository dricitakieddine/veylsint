/**
 * Content spot-check: dump full JSON for named entries + 2 seeded random entries,
 * and fetch each tool's official page/markdown for manual comparison.
 *
 * Random method: deterministic LCG seeded with 20261203, applied to the full
 * entries array after excluding the 8 named ids.
 */
import fs from "node:fs";
import path from "node:path";

const ENTRIES_PATH = path.resolve("src/data/entries.json");
const OUT_DIR = path.resolve("C:\\tmp\\atlas-spotcheck");
fs.mkdirSync(OUT_DIR, { recursive: true });

const entries = JSON.parse(fs.readFileSync(ENTRIES_PATH, "utf8"));

const NAMED = [
  "dify",
  "zed",
  "uv",
  "orbstack",
  "forgejo",
  "paperless-ngx",
  "groq-api",
  "realtime-colors",
];

// Deterministic LCG
function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const rand = lcg(20261203);
const pool = entries.filter((e) => !NAMED.includes(e.id));
const picked = [];
const used = new Set();
while (picked.length < 2) {
  const idx = Math.floor(rand() * pool.length);
  const e = pool[idx];
  if (used.has(e.id)) continue;
  used.add(e.id);
  picked.push(e);
}

const selected = [
  ...NAMED.map((id) => entries.find((e) => e.id === id)).filter(Boolean),
  ...picked,
];

console.log("Selected entries (8 named + 2 random):");
selected.forEach((e) => console.log("  " + e.id + " | " + e.name + " | " + e.category + " | " + e.url));

// Dump full JSON
fs.writeFileSync(
  path.join(OUT_DIR, "selected-entries.json"),
  JSON.stringify(selected, null, 2) + "\n"
);
console.log("\nFull JSON written to " + path.join(OUT_DIR, "selected-entries.json"));

// Fetch each tool's official page (GET, browser UA) and save text
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

for (const e of selected) {
  const urls = [e.url];
  // Also try GitHub README for repo-backed entries (better signal for how_it_works)
  if (e.github_repo) {
    urls.push(`https://raw.githubusercontent.com/${e.github_repo}/HEAD/README.md`);
  }
  for (const url of urls) {
    const slug = (e.id + "-" + (url.includes("raw.githubusercontent") ? "readme" : "page")).replace(/[^a-z0-9-]/gi, "-");
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(20000) });
      const text = await res.text();
      fs.writeFileSync(path.join(OUT_DIR, slug + ".txt"), `URL: ${url}\nHTTP: ${res.status}\n\n` + text);
      console.log(`  fetched ${e.id} ${url} -> HTTP ${res.status} (${text.length} bytes)`);
    } catch (err) {
      fs.writeFileSync(path.join(OUT_DIR, slug + ".txt"), `URL: ${url}\nERROR: ${err.message}\n`);
      console.log(`  FAILED ${e.id} ${url} -> ${err.message}`);
    }
  }
}
