import { checkUrl } from "./lib/atlas-live.mjs";
import fs from "node:fs";
import path from "node:path";

const entriesPath = path.resolve(import.meta.dirname, "..", "src", "data", "entries.json");
const entries = JSON.parse(fs.readFileSync(entriesPath, "utf8"));

const byStatus = {};

for (const entry of entries) {
  const result = await checkUrl(entry.url);
  const code = result.httpStatus ?? "timeout/error";
  byStatus[code] = (byStatus[code] || 0) + 1;
}

console.log("Link results by HTTP status code:");
console.log("====================================");
const sorted = Object.entries(byStatus).sort((a, b) => {
  const an = parseInt(a[0]) || 9999;
  const bn = parseInt(b[0]) || 9999;
  return an - bn;
});
for (const [code, count] of sorted) {
  console.log("HTTP " + code + ": " + count + " entries");
}
console.log("");
console.log("Total: " + entries.length);

let okCount = 0;
for (const [code, count] of Object.entries(byStatus)) {
  const n = parseInt(code);
  if (!isNaN(n) && n >= 200 && n < 300) okCount += count;
}
console.log("OK (2xx): " + okCount);
