import { checkUrl } from "./lib/atlas-live.mjs";
import fs from "node:fs";
import path from "node:path";

const entriesPath = path.resolve(import.meta.dirname, "..", "src", "data", "entries.json");
const entries = JSON.parse(fs.readFileSync(entriesPath, "utf8"));

const nonOk = [];

for (const entry of entries) {
  const result = await checkUrl(entry.url);
  const code = result.httpStatus ?? "timeout/error";
  if (!(code >= 200 && code < 300)) {
    nonOk.push({ id: entry.id, name: entry.name, url: entry.url, status: result.status, http: result.httpStatus, error: result.error });
  }
}

console.log("Non-200 entries (" + nonOk.length + "):");
console.log("============================================");
for (const r of nonOk) {
  console.log(r.id.padEnd(25) + " | HTTP " + String(r.http).padEnd(8) + " | " + r.status + " | " + r.url + (r.error ? " | error=" + r.error : ""));
}
