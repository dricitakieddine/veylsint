/**
 * Research snapshot for Awesome Atlas.
 *
 * Collects live discovery evidence from GitHub Search, Hacker News (Show HN),
 * and Hugging Face. The output is evidence for editorial selection — the app
 * itself reads the smaller, hand-reviewed src/data/entries.json dataset.
 *
 * Run: node scripts/research-sources.mjs
 */
import fs from "node:fs";
import path from "node:path";

const OUT_PATH = path.resolve("research/discovery-snapshot.json");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchJson(url, headers = {}) {
  const res = await fetch(url, {
    headers: {
      "User-Agent": "AwesomeAtlas-Research/1.0 (+https://github.com/awesome-atlas)",
      Accept: "application/json",
      ...headers,
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} — ${url}`);
  return res.json();
}

const GITHUB_QUERIES = [
  ["awesome-lists", "topic:awesome stars:>15000"],
  ["ai-agents", "topic:ai-agents stars:>3000"],
  ["self-hosted", "topic:self-hosted stars:>5000"],
  ["dev-tools", "topic:developer-tools stars:>5000"],
  ["design-ui", "topic:design-system stars:>5000"],
  ["security", "topic:security stars:>5000"],
];

async function collectGitHub() {
  const result = {};
  for (const [label, query] of GITHUB_QUERIES) {
    const url =
      "https://api.github.com/search/repositories?q=" +
      encodeURIComponent(query) +
      "&sort=stars&order=desc&per_page=30";
    try {
      const data = await fetchJson(url, {
        Accept: "application/vnd.github+json",
      });
      result[label] = {
        query,
        total_count: data.total_count,
        repos: (data.items ?? []).map((repo) => ({
          full_name: repo.full_name,
          url: repo.html_url,
          description: repo.description,
          stars: repo.stargazers_count,
          pushed_at: repo.pushed_at,
          license: repo.license?.spdx_id ?? null,
          topics: repo.topics ?? [],
        })),
      };
      console.log(`GitHub ${label}: ${data.items?.length ?? 0} records`);
    } catch (error) {
      result[label] = { query, error: error.message, repos: [] };
      console.warn(`GitHub ${label}: ${error.message}`);
    }
    await sleep(6500);
  }
  return result;
}

async function collectHackerNews() {
  const queries = [
    ["show-hn", "https://hn.algolia.com/api/v1/search?tags=show_hn&numericFilters=points%3E250&hitsPerPage=60"],
    ["top", "https://hn.algolia.com/api/v1/search?tags=front_page&numericFilters=points%3E300&hitsPerPage=40"],
  ];
  const output = {};
  for (const [label, url] of queries) {
    try {
      const data = await fetchJson(url);
      output[label] = (data.hits ?? []).map((hit) => ({
        title: hit.title,
        url: hit.url,
        points: hit.points,
        comments: hit.num_comments,
        created_at: hit.created_at,
        hn_url: `https://news.ycombinator.com/item?id=${hit.objectID}`,
      }));
      console.log(`Hacker News ${label}: ${output[label].length} records`);
    } catch (error) {
      output[label] = { error: error.message };
      console.warn(`Hacker News ${label}: ${error.message}`);
    }
  }
  return output;
}

async function collectHuggingFace() {
  try {
    const [spaces, models] = await Promise.all([
      fetchJson("https://huggingface.co/api/spaces?sort=likes&direction=-1&limit=30"),
      fetchJson("https://huggingface.co/api/models?sort=likes&direction=-1&limit=30"),
    ]);
    console.log(`Hugging Face: ${spaces.length} spaces, ${models.length} models`);
    return {
      spaces: spaces.map((space) => ({
        id: space.id,
        likes: space.likes,
        sdk: space.sdk,
        url: `https://huggingface.co/spaces/${space.id}`,
      })),
      models: models.map((model) => ({
        id: model.id,
        likes: model.likes,
        downloads: model.downloads,
        pipeline_tag: model.pipeline_tag,
        url: `https://huggingface.co/${model.id}`,
      })),
    };
  } catch (error) {
    console.warn(`Hugging Face: ${error.message}`);
    return { error: error.message };
  }
}

async function main() {
  console.log("Collecting research evidence…");
  const [github, hackerNews, huggingFace] = await Promise.all([
    collectGitHub(),
    collectHackerNews(),
    collectHuggingFace(),
  ]);
  const snapshot = {
    collected_at: new Date().toISOString(),
    method:
      "Live public APIs queried by scripts/research-sources.mjs. Repositories were shortlisted by stars, recent activity, license clarity, and usefulness to a broad audience; every published entry was then reviewed and link-checked separately.",
    sources: {
      github_search: "https://github.com/search",
      awesome_topic: "https://github.com/topics/awesome",
      hacker_news: "https://news.ycombinator.com/show",
      hugging_face: "https://huggingface.co/spaces",
    },
    github,
    hacker_news: hackerNews,
    hugging_face: huggingFace,
  };
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(snapshot, null, 2) + "\n");
  console.log(`Wrote ${OUT_PATH}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
