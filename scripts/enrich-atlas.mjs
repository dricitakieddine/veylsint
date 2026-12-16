/**
 * Enrich reviewed entries with live GitHub project health.
 *
 * Uses the public ungh.cc mirror so the pipeline works without a token.
 * For every repository it records stars, last push, and license (detected
 * from the repository's license file). A dated snapshot is kept so that the
 * weekly refresh can compute *measured* seven-day star growth.
 *
 * Run: node scripts/enrich-atlas.mjs
 */
import fs from "node:fs";
import path from "node:path";

const ENTRIES_PATH = path.resolve("src/data/entries.json");
const CACHE_PATH = path.resolve("scripts/.repo-cache.json");
const SNAPSHOT_PATH = path.resolve("scripts/.stars-snapshot.json");

const CONCURRENCY = 8;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getText(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "AwesomeAtlas-Enrich/1.0" },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  return res.text();
}

async function getJson(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "AwesomeAtlas-Enrich/1.0" },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return { error: res.status };
  return res.json();
}

async function fetchRepo(repo) {
  try {
    const data = await getJson(`https://ungh.cc/repos/${repo}`);
    if (data.error) return { ok: false, status: data.error };
    return { ok: true, ...data.repo };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

const LICENSE_FILES = [
  "LICENSE",
  "LICENSE.md",
  "LICENSE.txt",
  "COPYING",
  "COPYING.md",
  "LICENCE",
];

function detectLicense(text) {
  if (!text) return null;
  const t = text.slice(0, 12000);
  const upper = t.toUpperCase();
  if (upper.includes("GNU AFFERO GENERAL PUBLIC LICENSE")) return "AGPL-3.0";
  if (upper.includes("GNU LESSER GENERAL PUBLIC LICENSE")) return "LGPL-3.0";
  if (upper.includes("GNU GENERAL PUBLIC LICENSE") && upper.includes("VERSION 3")) return "GPL-3.0";
  if (upper.includes("GNU GENERAL PUBLIC LICENSE") && upper.includes("VERSION 2")) return "GPL-2.0";
  if (upper.includes("MOZILLA PUBLIC LICENSE")) return "MPL-2.0";
  if (upper.includes("APACHE LICENSE") && upper.includes("VERSION 2.0")) return "Apache-2.0";
  if (upper.includes("SERVER SIDE PUBLIC LICENSE")) return "SSPL-1.0";
  if (upper.includes("ELASTIC LICENSE")) return "Elastic-2.0";
  if (upper.includes("BUSINESS SOURCE LICENSE")) return "BUSL-1.1";
  if (upper.includes("MIT LICENSE") || upper.includes("PERMISSION IS HEREBY GRANTED, FREE OF CHARGE")) return "MIT";
  if (upper.includes("REDISTRIBUTION AND USE IN SOURCE AND BINARY FORMS") && upper.includes("3. NEITHER")) return "BSD-3-Clause";
  if (upper.includes("REDISTRIBUTION AND USE IN SOURCE AND BINARY FORMS")) return "BSD-2-Clause";
  if (upper.includes("ISC LICENSE") || upper.includes("PERMISSION TO USE, COPY, MODIFY, AND/OR DISTRIBUTE")) return "ISC";
  if (upper.includes("THIS IS FREE AND UNENCUMBERED SOFTWARE RELEASED INTO THE PUBLIC DOMAIN")) return "Unlicense";
  if (upper.includes("CC0 1.0 UNIVERSAL")) return "CC0-1.0";
  if (upper.includes("CREATIVE COMMONS ATTRIBUTION 4.0")) return "CC-BY-4.0";
  if (upper.includes("THE UNLICENSE")) return "Unlicense";
  return null;
}

async function fetchLicense(repo, branch) {
  for (const file of LICENSE_FILES) {
    try {
      const text = await getText(`https://ungh.cc/repos/${repo}/files/${branch}/${file}`);
      if (!text || text.startsWith("404")) continue;
      const license = detectLicense(text);
      if (license) return license;
    } catch {
      // The next candidate file may exist.
    }
  }
  return null;
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function workerLoop() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index], index);
      if ((index + 1) % 25 === 0) {
        console.log(`  ${index + 1}/${items.length} repositories`);
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, workerLoop));
  return results;
}

async function main() {
  const entries = JSON.parse(fs.readFileSync(ENTRIES_PATH, "utf8"));
  const prior = fs.existsSync(CACHE_PATH)
    ? JSON.parse(fs.readFileSync(CACHE_PATH, "utf8"))
    : { repos: {} };
  const priorStars = fs.existsSync(SNAPSHOT_PATH)
    ? JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf8"))
    : {};
  const priorDate = prior.fetched_at ? new Date(prior.fetched_at).getTime() : 0;
  const daysSincePrior = priorDate ? (Date.now() - priorDate) / 86_400_000 : 0;
  const canMeasureGrowth = priorDate > 0 && daysSincePrior >= 6.5;

  const repos = [...new Set(entries.map((entry) => entry.github_repo).filter(Boolean))];
  console.log(`Fetching live metadata for ${repos.length} repositories…`);

  const results = await runPool(repos, CONCURRENCY, async (repo) => {
    const data = await fetchRepo(repo);
    if (!data.ok) {
      console.warn(`  ! ${repo}: ${data.error ?? data.status}`);
      return { repo, ok: false };
    }
    const license =
      (await fetchLicense(repo, data.defaultBranch || "main")) ||
      prior.repos?.[repo]?.license ||
      null;
    return {
      repo,
      ok: true,
      stars: data.stars,
      pushed_at: data.pushedAt?.slice(0, 10) ?? null,
      license,
      archived: false,
      description: data.description ?? null,
    };
  });

  const byRepo = new Map(results.filter((result) => result.ok).map((result) => [result.repo, result]));
  const nextSnapshot = { ...priorStars };
  let updated = 0;
  let missing = 0;
  let licenses = 0;

  for (const entry of entries) {
    if (!entry.github_repo) continue;
    const live = byRepo.get(entry.github_repo);
    if (!live) {
      entry.link_status = "unverified";
      missing++;
      continue;
    }
    const previous = nextSnapshot[entry.id];
    if (canMeasureGrowth && typeof previous === "number" && typeof live.stars === "number") {
      entry.stars_delta_7d = Math.max(0, live.stars - previous);
    } else if (entry.stars_delta_7d == null) {
      entry.stars_delta_7d = 0;
    }
    entry.github_stars = live.stars ?? entry.github_stars ?? null;
    entry.last_updated = live.pushed_at ?? entry.last_updated ?? null;
    if (live.license) {
      entry.license = live.license;
      licenses++;
    }
    nextSnapshot[entry.id] = live.stars ?? null;
    updated++;
    await sleep(0);
  }

  fs.writeFileSync(
    CACHE_PATH,
    JSON.stringify({ fetched_at: new Date().toISOString(), repos: Object.fromEntries(byRepo) }, null, 2) + "\n"
  );
  fs.writeFileSync(SNAPSHOT_PATH, JSON.stringify(nextSnapshot, null, 2) + "\n");
  fs.writeFileSync(ENTRIES_PATH, JSON.stringify(entries, null, 2) + "\n");

  console.log(
    `Updated ${updated} entries · ${licenses} licenses detected · ${missing} repo lookups failed`
  );
  if (!canMeasureGrowth) {
    console.log("No 7-day baseline yet; star deltas stay 0 until the next weekly refresh.");
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
