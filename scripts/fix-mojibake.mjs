/**
 * One-off repair: undo UTF-8 -> Windows-1252 mojibake in entry text fields.
 * Only applies exact, observable sequences (primarily the em/en dash).
 */
import fs from "node:fs";
import path from "node:path";

const ENTRIES_PATH = path.resolve("src/data/entries.json");
const entries = JSON.parse(fs.readFileSync(ENTRIES_PATH, "utf8"));

const MAP = [
  ["â€”", "—"],
  ["â€“", "–"],
  ["â€™", "’"],
  ["â€œ", "“"],
  ["â€\u009d", "”"],
  ["â€¦", "…"],
  ["Ã©", "é"],
  ["Ã¨", "è"],
  ["Ã ", "à"],
  ["Ã¢", "â"],
  ["Â·", "·"],
];

let fieldsFixed = 0;
let entriesTouched = 0;

function repairString(s) {
  let out = s;
  for (const [bad, good] of MAP) out = out.split(bad).join(good);
  return out;
}

function walk(value) {
  if (typeof value === "string") {
    const fixed = repairString(value);
    if (fixed !== value) {
      fieldsFixed++;
      return fixed;
    }
    return value;
  }
  if (Array.isArray(value)) return value.map(walk);
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = walk(v);
    return out;
  }
  return value;
}

const repaired = entries.map((entry) => {
  const next = walk(entry);
  if (JSON.stringify(next) !== JSON.stringify(entry)) entriesTouched++;
  return next;
});

fs.writeFileSync(ENTRIES_PATH, JSON.stringify(repaired, null, 2) + "\n");
console.log(`Entries touched: ${entriesTouched}`);
console.log(`String fields repaired: ${fieldsFixed}`);
