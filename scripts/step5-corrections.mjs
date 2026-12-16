/**
 * Step 5 content corrections: rewrite only the fields whose claims were
 * unsupported or contradicted by the fetched official sources (see
 * scripts/verification-report.json and C:\tmp\atlas-spotcheck* evidence).
 */
import fs from "node:fs";
import path from "node:path";

const ENTRIES_PATH = path.resolve("src/data/entries.json");
const entries = JSON.parse(fs.readFileSync(ENTRIES_PATH, "utf8"));
const byId = new Map(entries.map((e) => [e.id, e]));

const FIXES = {
  dify: {
    "how_it_works.summary":
      "Compiles visual node graphs into orchestrated Python pipelines with a RAG knowledge pipeline and model management.",
    "how_it_works.tech_stack": ["TypeScript", "Next.js", "Python", "Flask"],
    "how_it_works.steps[1].detail":
      "Embeds documents into the knowledge base so workflows can retrieve context via RAG.",
  },
  zed: {
    pricing: "freemium",
    "how_it_works.summary":
      "Renders text buffers directly through GPUI GPU shaders and syncs multiplayer edits in real time.",
    "how_it_works.tech_stack": ["Rust", "GPUI", "Tree-sitter"],
    "how_it_works.steps[1].title": "Sync in Real Time",
    "how_it_works.steps[1].detail":
      "Shares buffer edits and terminal sessions with teammates in real time.",
    what_it_does:
      "Zed starts fast, handles large monorepos smoothly, and embeds real-time cursor and voice collaboration natively. It supports LSP, Tree-sitter, and AI agent panels.",
  },
  orbstack: {
    "how_it_works.summary":
      "Runs a lightweight Linux virtual machine with Rosetta x86 emulation, VirtioFS file sharing, and native macOS networking.",
    "how_it_works.tech_stack": ["Swift", "Rosetta", "Docker"],
    "how_it_works.steps[0].detail": "Boots a fast Linux virtual machine on demand.",
    "how_it_works.steps[1].detail":
      "Shares files between macOS and Linux via VirtioFS for fast I/O.",
    "how_it_works.steps[2].detail":
      "Exposes running containers with automatic local domains.",
    what_it_does:
      "OrbStack launches Docker containers and full Linux distros in seconds while keeping battery and memory use low. It provides automatic local container domains, Rosetta x86 emulation, and fast file sharing.",
  },
  forgejo: {
    "how_it_works.summary":
      "Ships as a self-contained Go binary with runner-based Forgejo Actions CI and federation support.",
    "how_it_works.tech_stack": ["Go", "SQLite", "PostgreSQL"],
    "how_it_works.steps[0].detail":
      "Boots from a self-hosted binary with SQLite or Postgres.",
    "how_it_works.steps[2].detail":
      "Runs Forgejo Actions workflows with configurable runners.",
    what_it_does:
      "Forgejo delivers Git hosting, pull requests, issue tracking, and Forgejo Actions CI under the democratic stewardship of Codeberg e.V., a non-profit. It prioritizes security, federation, and privacy.",
  },
  "paperless-ngx": {
    "how_it_works.tech_stack": ["Python", "Django", "Angular", "OCRmyPDF", "SQLite"],
    what_it_does:
      "Drop PDFs or scanned receipts into Paperless-ngx and it embeds searchable text via OCRmyPDF, classifies correspondents and document types automatically, and archives everything in a searchable library.",
  },
  "groq-api": {
    "how_it_works.summary":
      "Runs open-weight models on Groq's Language Processing Unit (LPU) inference hardware for low-latency generation.",
    "how_it_works.tech_stack": ["LPU Hardware", "OpenAI-Compat API"],
    "how_it_works.steps[2].detail":
      "Tests Llama and Whisper models under free plan rate limits.",
    what_it_does:
      "Groq serves open-weight LLMs and Whisper speech-to-text with a free developer tier, making it easy to build real-time voice and chat apps without upfront cost.",
  },
  "realtime-colors": {
    "how_it_works.summary":
      "Binds your palette onto a realistic live website layout and checks contrast in real time.",
    "how_it_works.tech_stack": ["CSS", "HSL/OKLCH", "Tailwind CSS"],
    "how_it_works.steps[1].detail":
      "Inspects contrast ratios between selected colors and backgrounds.",
    "how_it_works.steps[2].detail":
      "Copies exports as CSS, Tailwind CSS, or SCSS, or shares via link and QR code.",
    what_it_does:
      "Instead of staring at abstract color swatches, Realtime Colors applies your background, text, primary, and accent choices onto a live website layout. It shows contrast ratios for your choices and exports CSS, Tailwind CSS, or SCSS; a Figma plugin brings the same workflow into design files.",
  },
  "owasp-zap": {
    "how_it_works.summary":
      "Acts as a local MITM HTTP/HTTPS proxy written in Java; its spider (including the Selenium-driven AJAX spider) discovers endpoints for active scanning.",
    "how_it_works.tech_stack": ["Java", "MITM Proxy", "Selenium"],
    "how_it_works.steps[0].detail":
      "Proxies manual or Selenium-automated browser sessions.",
    what_it_does:
      "ZAP intercepts HTTP/HTTPS traffic between your browser and target app, discovers endpoints with an AJAX-capable spider, and runs active scans against APIs and single-page apps.",
  },
};

const CHANGES = [];

function setPath(obj, dotted, value) {
  const keys = dotted.split(".");
  let cur = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    const k = /^\d+$/.test(keys[i]) ? Number(keys[i]) : keys[i];
    cur = cur[k];
    if (cur == null) throw new Error(`Missing path ${dotted} (${k})`);
  }
  const last = /^\d+$/.test(keys[keys.length - 1])
    ? Number(keys[keys.length - 1])
    : keys[keys.length - 1];
  const before = cur[last];
  cur[last] = value;
  return before;
}

for (const [id, fields] of Object.entries(FIXES)) {
  const entry = byId.get(id);
  if (!entry) throw new Error("No entry " + id);
  for (const [dotted, value] of Object.entries(fields)) {
    const before = setPath(entry, dotted, value);
    CHANGES.push({ id, field: dotted, before: String(before).slice(0, 120), after: String(value).slice(0, 120) });
  }
}

fs.writeFileSync(ENTRIES_PATH, JSON.stringify(entries, null, 2) + "\n");
console.log(`Applied ${CHANGES.length} field corrections across ${Object.keys(FIXES).length} entries:`);
for (const c of CHANGES) {
  console.log(`  ${c.id} :: ${c.field}`);
  console.log(`    was: ${c.before}`);
  console.log(`    now: ${c.after}`);
}
