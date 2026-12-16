/**
 * Step 5 evidence extractor: for each spot-check entry, search the fetched
 * official page / README text for the keywords behind its factual claims.
 */
import fs from "node:fs";
import path from "node:path";

const DIR = "C:\\tmp\\atlas-spotcheck";
const selected = JSON.parse(fs.readFileSync(path.join(DIR, "selected-entries.json"), "utf8"));

const TERMS = {
  dify: ["workflow", "node", "rag", "qdrant", "weaviate", "pgvector", "postgresql", "flask", "next.js", "dataset", "pipeline"],
  zed: ["gpui", "rust", "crdt", "tree-sitter", "metal", "vulkan", "lsp", "collaborat", "rope"],
  uv: ["rust", "pubgrub", "hardlink", "cache", "pep 723", "uv.lock", "resolver", "virtualenv"],
  orbstack: ["virtualization.framework", "swift", "virtiofs", "rosetta", "orb.local", "2 seconds", "memory", "docker"],
  forgejo: ["go ", "actions", "federation", "activitypub", "codeberg", "gpl", "postgresql", "sqlite", "forgejo runner"],
  "paperless-ngx": ["ocrmypdf", "tesseract", "whoosh", "scikit-learn", "celery", "django", "angular", "classifier", "consume"],
  "groq-api": ["lpu", "openai", "tokens per second", "free", "whisper", "llama", "gemma", "credit card", "api"],
  "realtime-colors": ["contrast", "wcag", "tailwind", "figma", "css", "palette", "font", "export"],
  marimo: ["reactive", "ast", "wasm", "webassembly", "python", "jupyter", "dag", "dependen", "reproducib"],
  "owasp-zap": ["java", "proxy", "selenium", "playwright", "ajax", "dast", "apache", "fuzz", "spider"],
};

function readEvidence(id) {
  const files = fs.readdirSync(DIR).filter((f) => f.startsWith(id + "-") && f.endsWith(".txt"));
  return files.map((f) => ({ file: f, text: fs.readFileSync(path.join(DIR, f), "utf8") }));
}

function snippets(text, term, max = 2) {
  const lower = text.toLowerCase();
  const out = [];
  let from = 0;
  while (out.length < max) {
    const i = lower.indexOf(term, from);
    if (i === -1) break;
    const start = Math.max(0, i - 90);
    const end = Math.min(text.length, i + term.length + 90);
    out.push(text.slice(start, end).replace(/\s+/g, " ").trim());
    from = i + term.length;
  }
  return out;
}

for (const entry of selected) {
  console.log(`\n===== ${entry.id} (${entry.name}) =====`);
  const evidence = readEvidence(entry.id);
  console.log("sources:", evidence.map((e) => e.file).join(", "));
  for (const term of TERMS[entry.id] || []) {
    let total = 0;
    const samples = [];
    for (const src of evidence) {
      const lower = src.text.toLowerCase();
      let from = 0;
      while (true) {
        const i = lower.indexOf(term, from);
        if (i === -1) break;
        total++;
        from = i + term.length;
      }
      if (samples.length < 2) samples.push(...snippets(src.text, term, 2 - samples.length));
    }
    console.log(`  [${total === 0 ? "MISS" : "hit " + total}] ${term}`);
    for (const s of samples.slice(0, 1)) console.log(`      …${s}…`);
  }
}
