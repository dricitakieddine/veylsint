/**
 * Step 5 targeted evidence round 2: resolve the remaining disputed claims.
 */
import fs from "node:fs";
import path from "node:path";

const OUT = "C:\\tmp\\atlas-spotcheck-extra";
fs.mkdirSync(OUT, { recursive: true });
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const TARGETS = [
  { id: "groq-rate-limits", url: "https://console.groq.com/docs/rate-limits", terms: ["free", "developer", "credit card", "rate limit", "tokens per minute"] },
  { id: "groq-models", url: "https://console.groq.com/docs/models", terms: ["whisper", "llama", "gemma", "openai"] },
  { id: "forgejo-federation", url: "https://forgejo.org/docs/latest/admin/federation/", terms: ["activitypub", "federation", "experimental"] },
  { id: "orbstack-faq", url: "https://orbstack.dev/faq", terms: ["virtualization", "virtiofs", "rosetta", "orb.local", "memory", "swift"] },
  { id: "zap-build", url: "https://raw.githubusercontent.com/zaproxy/zaproxy/HEAD/build.gradle.kts", terms: ["selenium", "java", "playwright"] },
  { id: "zap-ajaxspider", url: "https://www.zaproxy.org/docs/desktop/addons/ajax-spider/", terms: ["selenium", "browser", "ajax", "spider"] },
  { id: "zed-crdt-blog", url: "https://zed.dev/blog/zed-decoded-rope", terms: ["crdt", "rope", "collaborat", "buffer"] },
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
    const i = visible.toLowerCase().indexOf(term.toLowerCase());
    if (i === -1) {
      console.log(`  [MISS] ${term}`);
    } else {
      const snip = visible.slice(Math.max(0, i - 100), i + term.length + 130).trim();
      console.log(`  [hit] ${term} :: …${snip}…`);
    }
  }
}
