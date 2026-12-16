import fs from "node:fs";

const repos = [
  "langgenius/dify",
  "zed-industries/zed",
  "astral-sh/uv",
  "forgejo/forgejo",
  "tldraw/tldraw",
  "biomejs/biome",
];

const entries = JSON.parse(
  fs.readFileSync("src/data/entries.json", "utf8")
);

console.log(
  "Repo".padEnd(28) +
  " | Stored Stars | Official Stars | Stored License | Official License | Stored Updated | Official Updated"
);
console.log(
  "-".repeat(28) +
    "-|-".repeat(14) +
    "-|-".repeat(16) +
    "-|-".repeat(16) +
    "-|-".repeat(16)
);

for (const repo of repos) {
  const entry = entries.find((e) => e.github_repo === repo);
  const storedStars = entry ? entry.github_stars : "N/A";
  const storedLicense = entry ? entry.license : "N/A";
  const storedUpdated = entry ? entry.last_updated : "N/A";

  try {
    const res = await fetch(
      `https://api.github.com/repos/${repo}`,
      {
        headers: {
          Accept: "application/vnd.github.v3+json",
          "User-Agent": "AwesomeAtlas-Check/1.0",
        },
      }
    );
    const j = await res.json();
    if (j.message) {
      console.log(
        repo.padEnd(28) +
          " | " +
          String(storedStars).padEnd(13) +
          " | API ERROR: " +
          j.message
      );
    } else {
      console.log(
        repo.padEnd(28) +
          " | " +
          String(storedStars).padEnd(13) +
          " | " +
          String(j.stargazers_count).padEnd(14) +
          " | " +
          String(storedLicense).padEnd(14) +
          " | " +
          String(j.license ? j.license.spdx_id : "null").padEnd(15) +
          " | " +
          String(storedUpdated).padEnd(14) +
          " | " +
          String(j.pushed_at ? j.pushed_at.slice(0, 10) : "null")
      );
    }
  } catch (err) {
    console.log(
      repo.padEnd(28) +
        " | " +
        String(storedStars).padEnd(13) +
        " | FETCH ERROR: " +
        err.message
    );
  }
}
