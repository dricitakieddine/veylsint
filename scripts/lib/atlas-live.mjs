/**
 * Shared live-data helpers for the Atlas pipeline.
 *
 * Repository metadata is fetched from the official GitHub API first
 * (token optional, rate-limit aware), falling back to the ungh.cc mirror
 * only if the API fails. A `github_source` field records where each value
 * came from: "api" | "ungh" | null.
 */

const USER_AGENT = "AwesomeAtlas-DataPipeline/1.1 (+https://github.com/awesome-atlas)";
const TIMEOUT_MS = 15_000;

const GITHUB_API = "https://api.github.com";

export async function getJson(url, headers = {}) {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json", ...headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, data: await res.json() };
  } catch (error) {
    return { ok: false, error: error.name === "TimeoutError" ? "timeout" : error.message };
  }
}

/**
 * Fetch repository metadata from the official GitHub API.
 * Returns { ok, source: "api", stars, pushed_at, default_branch, license, description, url }
 * or { ok: false, status, source: "api" } on failure.
 * Handles rate limits: if a 403 includes rate-limit headers, reports status "rate_limited".
 */
export async function fetchRepoFromApi(repo) {
  const res = await fetch(`${GITHUB_API}/repos/${repo}`, {
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "application/vnd.github.v3+json",
      ...(process.env.GITHUB_TOKEN ? { Authorization: `token ${process.env.GITHUB_TOKEN}` } : {}),
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  // Rate limited by GitHub API
  if (res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0") {
    return { ok: false, status: 403, source: "api", rate_limited: true };
  }

  if (!res.ok) return { ok: false, status: res.status, source: "api" };

  const j = await res.json();
  return {
    ok: true,
    source: "api",
    stars: j.stargazers_count ?? null,
    pushed_at: j.pushed_at ? j.pushed_at.slice(0, 10) : null,
    default_branch: j.default_branch || "main",
    license: j.license && j.license.spdx_id !== "NOASSERTION" ? j.license.spdx_id : null,
    description: j.description ?? null,
    url: `https://github.com/${repo}`,
  };
}

/**
 * Fetch repository metadata: GitHub API first, ungh.cc mirror fallback.
 */
export async function fetchRepo(repo) {
  const api = await fetchRepoFromApi(repo);
  if (api.ok) return api;

  // API failed (404, rate limited, network error) → fall back to ungh.cc mirror
  const mirror = await getJson(`https://ungh.cc/repos/${repo}`);
  if (!mirror.ok) return { ok: false, status: mirror.status ?? api.status, source: null };
  const data = mirror.data.repo;
  if (!data) return { ok: false, status: 404, source: null };

  return {
    ok: true,
    source: "ungh",
    stars: data.stars ?? null,
    pushed_at: data.pushedAt ? data.pushedAt.slice(0, 10) : null,
    default_branch: data.defaultBranch || "main",
    license: null, // ungh.cc doesn't provide license; detected separately below
    description: data.description ?? null,
    url: `https://github.com/${repo}`,
  };
}

const LICENSE_FILES = ["LICENSE", "LICENSE.md", "LICENSE.txt", "COPYING", "COPYING.md", "LICENCE"];

export function detectLicense(text) {
  if (!text) return null;
  const upper = text.slice(0, 12_000).toUpperCase();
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
  if (upper.includes("CC0 1.0 UNIVERSAL")) return "CC0-1.0";
  if (upper.includes("CREATIVE COMMONS ATTRIBUTION 4.0")) return "CC-BY-4.0";
  if (upper.includes("THIS IS FREE AND UNENCUMBERED SOFTWARE RELEASED INTO THE PUBLIC DOMAIN")) return "Unlicense";
  return null;
}

export async function fetchLicense(repo, branch = "main") {
  for (const file of LICENSE_FILES) {
    try {
      const res = await fetch(`https://ungh.cc/repos/${repo}/files/${branch}/${file}`, {
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) continue;
      const text = await res.text();
      if (!text || text.startsWith("404")) continue;
      const license = detectLicense(text);
      if (license) return license;
    } catch {
      // Try the next conventional license filename.
    }
  }
  return null;
}

export async function checkUrl(url) {
  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Accept: "text/html,application/xhtml+xml,application/json,*/*;q=0.8",
  };

  async function request(method) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      return await fetch(url, { method, redirect: "follow", signal: controller.signal, headers });
    } finally {
      clearTimeout(timeout);
    }
  }

  try {
    let res = await request("HEAD");
    if ([400, 401, 403, 405, 406, 429, 501].includes(res.status)) {
      res = await request("GET");
    }
    const result = {
      status: "unverified",
      httpStatus: res.status,
      finalUrl: res.url || url,
    };
    if (res.status >= 200 && res.status < 400) {
      result.status = "ok";
    } else if (res.status === 404 || res.status === 410) {
      result.status = "dead";
    }
    return result;
  } catch (error) {
    return {
      status: "unverified",
      error: error.name === "AbortError" ? "timeout" : error.message,
      finalUrl: url,
    };
  }
}

export async function pool(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function consume() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, consume));
  return results;
}
