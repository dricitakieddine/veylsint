/**
 * Weekly data refresh for Awesome Atlas.
 *
 * - verifies every published URL (HEAD with GET fallback)
 * - refreshes GitHub stars, last push, and license via the official GitHub API
 *   (ungh.cc mirror fallback when the API is unavailable)
 * - measures star growth against the rolling snapshot when it is ≥ 6.5 days old
 * - writes a machine-readable verification report
 *
 * Run: node scripts/refresh-atlas.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { checkUrl, fetchLicense, fetchRepo, pool } from "./lib/atlas-live.mjs";

const ENTRIES_PATH = path.resolve("src/data/entries.json");
const REPORT_PATH = path.resolve("scripts/verification-report.json");
const AUDIT_PATH = path.resolve("src/data/audit.json");
const SNAPSHOT_PATH = path.resolve("scripts/.stars-snapshot.json");
const CACHE_PATH = path.resolve("scripts/.repo-cache.json");

const LINK_CONCURRENCY = 16;
const REPO_CONCURRENCY = 8;

async function main() {
  if (!fs.existsSync(ENTRIES_PATH)) {
    throw new Error(`Missing ${ENTRIES_PATH}. Run node scripts/build-entries.mjs first.`);
  }

  const entries = JSON.parse(fs.readFileSync(ENTRIES_PATH, "utf8"));
  const priorCache = fs.existsSync(CACHE_PATH)
    ? JSON.parse(fs.readFileSync(CACHE_PATH, "utf8"))
    : { fetched_at: null, repos: {} };
  const priorSnapshot = fs.existsSync(SNAPSHOT_PATH)
    ? JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf8"))
    : {};
  const priorDate = priorCache.fetched_at ? new Date(priorCache.fetched_at).getTime() : 0;
  const canMeasureGrowth = priorDate > 0 && (Date.now() - priorDate) / 86_400_000 >= 6.5;

  console.log(`Checking ${entries.length} URLs and refreshing project health…`);

  const linkResults = await pool(entries, LINK_CONCURRENCY, async (entry, index) => {
    const result = await checkUrl(entry.url);
    if ((index + 1) % 50 === 0) console.log(`  links ${index + 1}/${entries.length}`);
    return result;
  });

  const repos = [...new Set(entries.map((entry) => entry.github_repo).filter(Boolean))];
  const repoResults = await pool(repos, REPO_CONCURRENCY, async (repo) => {
    const result = await fetchRepo(repo);
    if (!result.ok) return { repo, ok: false, ...result };
    let license = result.license;
    // If the mirror (ungh.cc) was used, try to detect the license from LICENSE files.
    if (!license && result.source === "ungh") {
      license =
        (await fetchLicense(repo, result.default_branch)) ||
        priorCache.repos?.[repo]?.license ||
        null;
    }
    return { repo, ...result, license };
  });
  const byRepo = new Map(repoResults.filter((result) => result.ok).map((result) => [result.repo, result]));

  const deadLinks = [];
  const unverifiedLinks = [];
  const redirected = [];
  const nextSnapshot = { ...priorSnapshot };
  const nextRepos = { ...priorCache.repos };
  let okCount = 0;
  let reposUpdated = 0;
  let licensesDetected = 0;
  const today = new Date().toISOString().slice(0, 10);

  entries.forEach((entry, index) => {
    const link = linkResults[index];
    entry.verified_at = today;
    entry.link_status = link.status;
    if (link.status === "ok") {
      okCount++;
      try {
        if (link.finalUrl && new URL(link.finalUrl).hostname !== new URL(entry.url).hostname) {
          redirected.push({ id: entry.id, url: entry.url, final_url: link.finalUrl });
        }
      } catch {
        // Keep the original URL if the redirect target is malformed.
      }
    } else if (link.status === "dead") {
      deadLinks.push({ id: entry.id, name: entry.name, url: entry.url, http_status: link.httpStatus });
    } else {
      unverifiedLinks.push({
        id: entry.id,
        name: entry.name,
        url: entry.url,
        http_status: link.httpStatus ?? null,
        error: link.error ?? null,
      });
    }

    if (!entry.github_repo) return;
    const live = byRepo.get(entry.github_repo);
    if (!live) {
      unverifiedLinks.push({
        id: entry.id,
        name: entry.name,
        url: `https://github.com/${entry.github_repo}`,
        error: "repository metadata unavailable",
      });
      return;
    }

    // Record where the data came from.
    entry.github_source = live.source ?? null;

    const previousStars = nextSnapshot[entry.id];
    if (canMeasureGrowth && typeof previousStars === "number" && previousStars > 0) {
      entry.stars_delta_7d = Math.max(0, (live.stars ?? previousStars) - previousStars);
    }
    if (typeof live.stars === "number") {
      entry.github_stars = live.stars;
      nextSnapshot[entry.id] = live.stars;
    }
    if (live.pushed_at) entry.last_updated = live.pushed_at;
    // Always assign the freshly resolved license. A null means "not verifiable"
    // (for example GitHub's NOASSERTION) and must clear any stale stored value.
    entry.license = live.license ?? null;
    if (live.license) licensesDetected++;
    nextRepos[entry.github_repo] = {
      ok: true,
      stars: live.stars,
      pushed_at: live.pushed_at,
      license: live.license,
      source: live.source,
      url: live.url,
    };
    reposUpdated++;
  });

  fs.writeFileSync(ENTRIES_PATH, JSON.stringify(entries, null, 2) + "\n");
  fs.writeFileSync(SNAPSHOT_PATH, JSON.stringify(nextSnapshot, null, 2) + "\n");
  fs.writeFileSync(
    CACHE_PATH,
    JSON.stringify(
      {
        fetched_at: new Date().toISOString(),
        repos: nextRepos,
      },
      null,
      2
    ) + "\n"
  );
  fs.writeFileSync(
    REPORT_PATH,
    JSON.stringify(
      {
        checked_at: new Date().toISOString(),
        total: entries.length,
        ok: okCount,
        dead_count: deadLinks.length,
        unverified_count: unverifiedLinks.length,
        github_refreshed: reposUpdated,
        licenses_detected: licensesDetected,
        measured_star_growth: canMeasureGrowth,
        redirected,
        dead_links: deadLinks,
        unverified_links: unverifiedLinks,
      },
      null,
      2
    ) + "\n"
  );
  fs.writeFileSync(
    AUDIT_PATH,
    JSON.stringify(
      {
        checked_at: new Date().toISOString(),
        total: entries.length,
        ok: okCount,
        unverified: unverifiedLinks.length,
        dead: deadLinks.length,
        github_refreshed: reposUpdated,
        licenses_detected: licensesDetected,
        measured_star_growth: canMeasureGrowth,
      },
      null,
      2
    ) + "\n"
  );

  console.log("\nVerification complete");
  console.log(`  entries: ${entries.length}`);
  console.log(`  link OK: ${okCount}`);
  console.log(`  unverified (blocked/timeout): ${unverifiedLinks.length}`);
  console.log(`  dead: ${deadLinks.length}`);
  console.log(`  GitHub records refreshed: ${reposUpdated}`);
  if (deadLinks.length) {
    console.log("\nDead links:");
    for (const link of deadLinks) console.log(`  - ${link.id}: ${link.url} (${link.http_status})`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
