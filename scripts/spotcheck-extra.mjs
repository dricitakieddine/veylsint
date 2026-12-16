/**
 * Step 5 targeted evidence: fetch the exact manifest/doc/pricing sources behind
 * the remaining spot-check claims and print matching snippets.
 */
import fs from "node:fs";
import path from "node:path";

const OUT = "C:\\tmp\\atlas-spotcheck-extra";
fs.mkdirSync(OUT, { recursive: true });
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const TARGETS = [
  { id: "dify-web", url: "https://raw.githubusercontent.com/langgenius/dify/HEAD/web/package.json", terms: ["next", "typescript", "react"] },
  { id: "dify-api", url: "https://raw.githubusercontent.com/langgenius/dify/HEAD/api/pyproject.toml", terms: ["flask", "postgres", "sqlalchemy", "qdrant", "weaviate", "pgvector"] },
  { id: "dify-pricing", url: "https://dify.ai/pricing", terms: ["free", "professional", "team", "price", "sandbox", "self-host"] },
  { id: "uv-cache", url: "https://docs.astral.sh/uv/concepts/cache/", terms: ["hardlink", "cache", "reflink", "copy"] },
  { id: "paperless-pyproject", url: "https://raw.githubusercontent.com/paperless-ngx/paperless-ngx/HEAD/pyproject.toml", terms: ["django", "celery", "whoosh", "scikit-learn", "ocr", "tesseract"] },
  { id: "paperless-ui", url: "https://raw.githubusercontent.com/paperless-ngx/paperless-ngx/HEAD/src-ui/package.json", terms: ["@angular", "angular"] },
  { id: "forgejo-gomod", url: "https://codeberg.org/forgejo/forgejo/raw/branch/forgejo/go.mod", terms: ["go ", "sqlite", "pq", "postgres"] },
  { id: "forgejo-docs", url: "https://forgejo.org/docs/latest/", terms: ["actions", "runner", "sqlite", "postgresql", "activitypub", "federation"] },
  { id: "orbstack-pricing", url: "https://orbstack.dev/pricing", terms: ["free", "personal", "commercial", "price", "per month", "per user"] },
  { id: "orbstack-docs", url: "https://docs.orbstack.dev/", terms: ["orb.local", "rosetta", "virtiofs", "virtualization", "docker"] },
  { id: "zed-collab", url: "https://zed.dev/docs/collaboration", terms: ["crdt", "collaborat", "real-time", "shared"] },
  { id: "zed-pricing", url: "https://zed.dev/pricing", terms: ["free", "pro", "business", "price", "per user"] },
  { id: "groq-pricing", url: "https://groq.com/pricing", terms: ["free", "credit card", "per million", "whisper", "llama", "gemma", "rate limit"] },
  { id: "groq-openai", url: "https://console.groq.com/docs/openai", terms: ["openai", "base_url", "compatib", "sdk"] },
  { id: "zap-docs", url: "https://www.zaproxy.org/docs/", terms: ["proxy", "spider", "ajax", "selenium", "dast", "fuzz"] },
];

for (const t of TARGETS) {
  let res, text = "";
  try {
    res = await fetch(t.url, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(25000) });
    text = await res.text();
  } catch (err) {
    console.log(`\n===== ${t.id} | ${t.url} | ERROR ${err.message} =====`);
    continue;
  }
  fs.writeFileSync(path.join(OUT, t.id + ".txt"), `URL: ${t.url}\nHTTP: ${res.status}\n\n${text}`);
  const visible = text
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
  console.log(`\n===== ${t.id} | HTTP ${res.status} | visible ${visible.length} chars =====`);
  for (const term of t.terms) {
    const lower = visible.toLowerCase();
    const i = lower.indexOf(term.toLowerCase());
    if (i === -1) {
      console.log(`  [MISS] ${term}`);
    } else {
      const snip = visible.slice(Math.max(0, i - 100), i + term.length + 120).trim();
      console.log(`  [hit] ${term} :: …${snip}…`);
    }
  }
}
