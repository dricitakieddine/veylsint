import fs from "node:fs";
import path from "node:path";

const OUT_PATH =
  "C:/Users/drici/.gemini/antigravity/brain/6c18e643-74ae-4d63-b8bb-6b4f16818309/scratch/discovery_raw.json";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url, retries = 2) {
  for (let i = 0; i <= retries; i++) {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Awesome-Atlas-Researcher/1.0",
        Accept: "application/vnd.github+json",
      },
    });
    if (res.status === 403 || res.status === 429) {
      const wait = 8000;
      console.log(`Rate limited on ${url}, waiting ${wait}ms...`);
      await sleep(wait);
      continue;
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    return res.json();
  }
  throw new Error(`Failed after retries: ${url}`);
}

async function main() {
  const queries = [
    { label: "awesome-lists", q: "topic:awesome stars:>15000" },
    { label: "ai-agents", q: "topic:llm stars:>8000" },
    { label: "self-hosted", q: "topic:self-hosted stars:>6000" },
    { label: "web-dev", q: "topic:react stars:>15000" },
    { label: "cli-terminal", q: "topic:cli stars:>10000" },
    { label: "devtools", q: "topic:developer-tools stars:>5000" },
    { label: "data-analytics", q: "topic:analytics stars:>4000" },
    { label: "security", q: "topic:security stars:>8000" },
  ];

  const github = {};
  for (const { label, q } of queries) {
    console.log(`Querying GitHub [${label}]...`);
    try {
      const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(
        q
      )}&sort=stars&order=desc&per_page=30`;
      const data = await fetchJson(url);
      github[label] = (data.items || []).map((r) => ({
        full_name: r.full_name,
        name: r.name,
        html_url: r.html_url,
        homepage: r.homepage,
        description: r.description,
        stars: r.stargazers_count,
        pushed_at: r.pushed_at?.slice(0, 10) || null,
        license: r.license?.spdx_id || null,
        topics: r.topics || [],
        language: r.language,
      }));
      console.log(`  -> ${github[label].length} repos`);
    } catch (e) {
      console.error(`  -> Failed [${label}]: ${e.message}`);
      github[label] = [];
    }
    await sleep(6500);
  }

  console.log("Querying HN Algolia (Show HN top tools)...");
  const hnData = await fetchJson(
    "https://hn.algolia.com/api/v1/search?tags=show_hn&numericFilters=points>250&hitsPerPage=60"
  );
  const showHn = (hnData.hits || []).map((h) => ({
    title: h.title,
    url: h.url,
    points: h.points,
    hn_url: `https://news.ycombinator.com/item?id=${h.objectID}`,
    created_at: h.created_at?.slice(0, 10) || null,
  }));

  console.log("Querying Hugging Face popular Spaces & Models...");
  const hfSpaces = await fetchJson(
    "https://huggingface.co/api/spaces?sort=likes&direction=-1&limit=25"
  );
  const hfModels = await fetchJson(
    "https://huggingface.co/api/models?sort=likes&direction=-1&limit=25"
  );

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(
    OUT_PATH,
    JSON.stringify(
      {
        fetched_at: new Date().toISOString(),
        github,
        showHn,
        hfSpaces: hfSpaces.map((s) => ({
          id: s.id,
          likes: s.likes,
          sdk: s.sdk,
          url: `https://huggingface.co/spaces/${s.id}`,
        })),
        hfModels: hfModels.map((m) => ({
          id: m.id,
          likes: m.likes,
          downloads: m.downloads,
          pipeline_tag: m.pipeline_tag,
          url: `https://huggingface.co/${m.id}`,
        })),
      },
      null,
      2
    )
  );
  console.log(`Saved discovery snapshot to ${OUT_PATH}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
