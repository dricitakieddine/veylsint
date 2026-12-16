// Discovery script to query GitHub Search API and Hacker News Algolia API
// for verified high-signal awesome lists, open-source tools, and Show HN launches.

const githubQueries = [
  "topic:awesome stars:>10000",
  "awesome-selfhosted OR awesome-python OR awesome-go OR awesome-rust OR awesome-react",
  "topic:ai-agents stars:>3000",
  "topic:self-hosted stars:>5000",
  "topic:cli stars:>8000",
  "topic:developer-tools stars:>5000",
  "topic:analytics stars:>5000",
  "topic:security stars:>5000",
  "topic:design-system OR topic:ui-components stars:>5000",
];

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: {
      "User-Agent": "Awesome-Atlas-Researcher/1.0",
      Accept: "application/vnd.github+json",
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

async function main() {
  console.log("Testing GitHub API & HN Algolia API connectivity...");
  const gh = await fetchJson(
    "https://api.github.com/search/repositories?q=topic:awesome+stars:>20000&sort=stars&order=desc&per_page=15"
  );
  console.log(`GitHub awesome top count: ${gh.total_count}`);
  for (const r of gh.items.slice(0, 10)) {
    console.log(`- ${r.full_name} (${r.stargazers_count} stars, ${r.license?.spdx_id || "none"}) -> ${r.html_url}`);
  }

  const hn = await fetchJson(
    "https://hn.algolia.com/api/v1/search?query=Show%20HN&tags=show_hn&numericFilters=points>300&hitsPerPage=15"
  );
  console.log(`\nHN Show HN >300pts hits: ${hn.nbHits}`);
  for (const h of hn.hits.slice(0, 10)) {
    console.log(`- ${h.title} (${h.points} pts) -> ${h.url || `https://news.ycombinator.com/item?id=${h.objectID}`}`);
  }
}

main().catch((err) => {
  console.error("Discovery error:", err.message);
  process.exit(1);
});
