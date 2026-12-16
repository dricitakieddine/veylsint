/**
 * One-off audit: find mojibake (UTF-8 text decoded as Windows-1252) in entries.
 */
import fs from "node:fs";
import path from "node:path";

const entries = JSON.parse(fs.readFileSync(path.resolve("src/data/entries.json"), "utf8"));

const PATTERNS = ["â€”", "â€“", "â€™", "â€œ", "â€\u009d", "Ã©", "Ã¨", "Ã ", "Ã¢", "Â ", "Â·", "â€¦"];

function walk(value, trail, out) {
  if (typeof value === "string") {
    for (const p of PATTERNS) {
      if (value.includes(p)) out.push({ field: trail, pattern: p, sample: value.slice(0, 140) });
    }
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => walk(v, `${trail}[${i}]`, out));
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) walk(v, trail ? `${trail}.${k}` : k, out);
  }
}

let affected = 0;
const rows = [];
for (const e of entries) {
  const out = [];
  walk(e, "", out);
  if (out.length) {
    affected++;
    const patterns = [...new Set(out.map((o) => o.pattern))];
    rows.push({ id: e.id, category: e.category, patterns, fields: [...new Set(out.map((o) => o.field))] });
  }
}

console.log(`Scanned ${entries.length} entries.`);
console.log(`Entries containing mojibake: ${affected}`);
for (const r of rows) {
  console.log(`  ${r.id} | ${r.category} | ${r.patterns.join(" ")} | fields: ${r.fields.join(", ")}`);
}
