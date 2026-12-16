/**
 * Step 5 targeted evidence round 3: Dify vector stores, Forgejo Go/license,
 * OrbStack .orb.local, Realtime Colors share/WCAG.
 */
import fs from "node:fs";
import path from "node:path";

const OUT = "C:\\tmp\\atlas-spotcheck-extra";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function get(url) {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(25000) });
    const text = await res.text();
    return { status: res.status, text };
  } catch (err) {
    return { status: "ERROR", text: err.message };
  }
}

// 1. Dify vector DB directory listing
{
  const r = await get("https://ungh.cc/repos/langgenius/dify/files/HEAD/api/core/rag/datasource/vdb");
  console.log(`\n===== dify vdb listing | HTTP ${r.status} =====`);
  console.log(r.text.slice(0, 900));
}

// 2. Forgejo go.mod + LICENSE via Codeberg API
for (const [label, url] of [
  ["forgejo go.mod", "https://codeberg.org/api/v1/repos/forgejo/forgejo/contents/go.mod?ref=forgejo"],
  ["forgejo LICENSE", "https://codeberg.org/api/v1/repos/forgejo/forgejo/contents/LICENSE?ref=forgejo"],
]) {
  const r = await get(url);
  console.log(`\n===== ${label} | HTTP ${r.status} =====`);
  // Codeberg API returns JSON with base64 content
  try {
    const j = JSON.parse(r.text);
    const decoded = Buffer.from(j.content || "", "base64").toString("utf8");
    console.log("path:", j.path, "| size:", j.size);
    const lower = decoded.toLowerCase();
    for (const term of label.includes("go.mod") ? ["module ", "sqlite", "lib/pq", "pgx"] : ["gnu general public license", "version 3"]) {
      console.log(`  ${term}: ${lower.includes(term) ? "HIT" : "MISS"}`);
    }
    console.log(decoded.slice(0, 260).replace(/\s+/g, " "));
  } catch {
    console.log(r.text.slice(0, 300));
  }
}

// 3. OrbStack docs: docker domains
{
  const r = await get("https://docs.orbstack.dev/docker/");
  const visible = r.text.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  console.log(`\n===== orbstack docker docs | HTTP ${r.status} | visible ${visible.length} =====`);
  for (const term of ["orb.local", "domain", "rosetta", "virtiofs"]) {
    const i = visible.toLowerCase().indexOf(term);
    console.log(`  ${term}: ${i === -1 ? "MISS" : "…" + visible.slice(Math.max(0, i - 100), i + term.length + 130).trim() + "…"}`);
  }
}

// 4. Realtime Colors visible text
{
  const text = fs.readFileSync("C:\\tmp\\atlas-spotcheck\\realtime-colors-page.txt", "utf8");
  const visible = text.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  console.log(`\n===== realtime colors visible text =====`);
  for (const term of ["wcag", "contrast", "share", "qr", "tailwind", "figma", "css variables", "export"]) {
    const i = visible.toLowerCase().indexOf(term);
    console.log(`  ${term}: ${i === -1 ? "MISS" : "…" + visible.slice(Math.max(0, i - 110), i + term.length + 150).trim() + "…"}`);
  }
}
