/**
 * Step 5 targeted evidence round 4: last checks.
 */
import fs from "node:fs";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";

async function get(url, headers = {}) {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, ...headers }, redirect: "follow", signal: AbortSignal.timeout(25000) });
    return { status: res.status, text: await res.text() };
  } catch (err) {
    return { status: "ERROR", text: err.message };
  }
}

for (const [label, url] of [
  ["forgejo go.mod", "https://codeberg.org/api/v1/repos/forgejo/forgejo/contents/go.mod?ref=forgejo"],
  ["forgejo LICENSE", "https://codeberg.org/api/v1/repos/forgejo/forgejo/contents/LICENSE?ref=forgejo"],
]) {
  const r = await get(url, { Accept: "application/json" });
  console.log(`\n===== ${label} | HTTP ${r.status} =====`);
  try {
    const j = JSON.parse(r.text);
    const decoded = Buffer.from(j.content || "", "base64").toString("utf8");
    console.log("path:", j.path, "| size:", j.size);
    const lower = decoded.toLowerCase();
    const terms = label.includes("go.mod") ? ["module ", "sqlite", "lib/pq", "pgx", "go "] : ["gnu general public license", "version 3"];
    for (const term of terms) console.log(`  ${term}: ${lower.includes(term) ? "HIT" : "MISS"}`);
    console.log(decoded.slice(0, 300).replace(/\s+/g, " "));
  } catch {
    console.log(r.text.slice(0, 300));
  }
}

{
  const r = await get("https://docs.orbstack.dev/features/domains");
  const visible = r.text.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  console.log(`\n===== orbstack domains | HTTP ${r.status} | visible ${visible.length} =====`);
  for (const term of ["orb.local", "domain", ".local"]) {
    const i = visible.toLowerCase().indexOf(term);
    console.log(`  ${term}: ${i === -1 ? "MISS" : "…" + visible.slice(Math.max(0, i - 110), i + term.length + 150).trim() + "…"}`);
  }
  fs.writeFileSync("C:\\tmp\\atlas-spotcheck-extra\\orbstack-domains.txt", `URL: https://docs.orbstack.dev/features/domains\nHTTP: ${r.status}\n\n${r.text}`);
}

{
  const r = await get("https://ungh.cc/repos/langgenius/dify/files/HEAD/api/core/rag/datasource");
  console.log(`\n===== dify datasource listing | HTTP ${r.status} =====`);
  console.log(r.text.slice(0, 1200));
}
