# Awesome Atlas — Implementation Plan

**Status:** Final · research pipeline and dataset pass complete before UI build
**Product name:** **Awesome Atlas** (working name kept — it reads like a map, not a directory)
**One-line promise:** The shortest path from “I need to do X” to the best tool that does it.

---

## 1. Why this product exists

Awesome lists are extraordinary archives and terrible products. They are long, unsearchable, stale, and written for insiders. Developers still spend 20–40 minutes stitching together recommendations from GitHub, Reddit, Hacker News, and Product Hunt before they can start a task.

Awesome Atlas is a **curated, editorial map** of the internet’s best tools — not a link dump. Every entry answers four questions in under 30 seconds:

1. **What is it?** — a plain-English one-liner.
2. **What does it actually do?** — two or three concrete sentences.
3. **How does it work?** — a three-step visual flow plus the core technology.
4. **Is it for me?** — best-fit audience, trade-offs, alternatives, pricing, and live project health.

The experience should feel like a beautifully edited field guide: quiet, fast, confident, and useful before it is impressive.

---

## 2. Research method

### 2.1 Sources actually queried

| Source | What we pull | How it is used |
| --- | --- | --- |
| GitHub Search + topics | Stars, push date, license, topics, archive status | Discovery and live project-health signals |
| [sindresorhus/awesome](https://github.com/sindresorhus/awesome) and sub-lists | Taxonomy, high-signal lists, category breadth | Candidate discovery and “Awesome Lists” category |
| Hacker News (Show HN, front page) via Algolia API | Launch signal, points, discussion | Discovery validation for newer products |
| Hugging Face API | Popular Spaces and models, likes/downloads | AI category discovery |
| Product Hunt | Launch quality and category context | Editorial validation |
| Reddit: r/selfhosted, r/opensource, r/webdev, r/programming | Practitioner recommendations and recurring pain points | Self-hosted and devtool shortlists |
| AlternativeTo | Substitutes and category context | “Alternatives” field cross-check |
| Official docs and repositories | Pricing, license, technology, workflow | Fact-checking every entry |
| Direct HTTP verification | Final URL status, redirect destination | Remove or flag dead links before publishing |

Research evidence is stored in [`research/discovery-snapshot.json`](../research/discovery-snapshot.json). Selection is deliberately opinionated: **320 reviewed entries** across **16 categories**, capped at 20 per category to prevent any one category from becoming a link dump.

### 2.2 Inclusion bar

An entry is included only when every one of these is true:

- The official product or repository URL resolves.
- The tool is genuinely useful to a broad audience, not merely popular.
- Its purpose can be explained without jargon.
- It is meaningfully distinct from stronger entries in the same category.
- Pricing and open-source status can be stated accurately.
- The source is identifiable.

Bonus signals: active maintenance, a clear license, an unusually good free tier, strong practitioner word-of-mouth, or a genuinely novel interaction model.

### 2.3 Categories (20 entries each)

1. AI & Agents
2. Automation & No-Code
3. Web Development
4. Design & UI
5. Developer Tools
6. CLI & Terminal
7. Self-Hosted
8. Productivity & PKM
9. Data & Analytics
10. Databases & Backend
11. Security & Privacy
12. Creator Tools
13. Free APIs
14. Learning Resources
15. Cloud & DevOps
16. Awesome Lists

---

## 3. Data model

`src/data/entries.json` is generated from reviewed seed modules and then enriched with live GitHub metadata. Static JSON keeps the product free to host, instant to search, and trivially forkable.

```ts
interface AtlasEntry {
  id: string;                    // stable slug, used by favorites and routes
  name: string;
  url: string;                   // official destination, verified
  category: CategoryId;
  entry_type: "tool" | "awesome_list" | "app" | "platform" | "resource" | "api";
  tags: string[];
  one_liner: string;             // one sentence, own words
  what_it_does: string;          // 2–3 short sentences
  how_it_works: {
    summary: string;
    tech_stack: string[];
    steps: { title: string; detail: string }[];  // 3 steps
  };
  best_for: string;
  why_awesome: string;
  alternatives: string[];        // 2–3 names
  pricing: "free" | "freemium" | "paid" | "open_source";
  is_open_source: boolean;
  github_repo?: string;
  github_stars?: number | null;
  stars_delta_7d?: number | null; // only measured, never invented
  last_updated?: string | null;
  license?: string | null;
  source: { name: string; url: string };
  weekly_pick?: boolean;
  verified_at: string;
  link_status: "ok" | "unverified" | "dead";
}
```

Supporting static data:

- `src/data/categories.ts` — category metadata and descriptions.
- `src/data/collections.json` — six curated, themed collections with editorial notes.
- `src/data/stacks.json` — six goal-driven stacks with primary and alternative tools per layer.
- `scripts/.repo-cache.json` — last live GitHub snapshot, used to merge and audit.
- `scripts/verification-report.json` — machine-readable link audit.

---

## 4. Information architecture

### Routes

| Route | Purpose |
| --- | --- |
| `/` | Editorial home: search, category index, weekly picks, trending, full explorer |
| `/tool/:id` | Entry page: 30-second answer, animated “How it works”, facts, alternatives, compare, share card |
| `/collections` | All curated collections |
| `/collection/:id` | Collection story + entries + share/export link |
| `/stacks` | Goal picker |
| `/stack/:id` | Full stack blueprint with connections and swap options |
| `/compare` | Side-by-side comparison for 2–3 tools |
| `/favorites` | Locally saved tools |
| `/submit` | Validated submit form → pre-filled GitHub issue |
| `/about` | Methodology, data sources, corrections policy |

Hash routing (`#/tool/ollama`) is used intentionally so every page is deep-linkable on GitHub Pages, Netlify, and Vercel with zero rewrite rules.

### Entry page anatomy (the 30-second contract)

1. Breadcrumb, category, bookmark.
2. Name, one-liner, primary action (Visit site), share card, compare.
3. “In 30 seconds” strip: pricing, open source, stars, last commit, license.
4. **How it works** — animated three-step vertical flow with technology chips.
5. What it does / Best for / Why it stands out.
6. Alternatives as clickable comparisons.
7. Source attribution and verification date.

---

## 5. Feature specification

### Discovery

- **Command palette** (`⌘K` / `Ctrl+K`): instant fuzzy search across name, category, tags, one-liner, and alternatives. Typos tolerated via trigram similarity + token prefix scoring. Arrow-key navigation, `Enter` to open, `Esc` to close. Fully focus-trapped.
- **Explorer filters:** category, pricing, open source, tag, and “updated in the last 90 days”. Filters compose; URL state is preserved so a filtered view can be shared.
- **Surprise me:** weighted random gem, preferring weekly picks and entries with strong project health. Opens the entry page.
- **Weekly Picks:** editorially chosen (`weekly_pick`) and presented as a numbered editorial list, not a carousel.
- **Trending:** if measured 7-day star growth exists, rank by it with the delta shown. Until a week of history is collected, the section is honestly labelled **“Most starred & recently active”** and ranks by a transparent signal, never fabricated growth.

### Understanding

- **How it works flow:** three numbered steps that reveal on scroll, connected by a thin animated line. Technology chips sit alongside.
- **Compare mode:** select up to 3 tools; sticky compare tray; side-by-side specs, pricing, stars, license, best-for, and alternatives.
- **Stack Builder:** choose a goal; each layer names a primary tool, explains the connection, and offers two swap options. Every tool links to its entry.
- **Collections:** six themed, opinionated lists, each with a curator note and an explainer of why the combination works.

### Personal utility

- **Favorites:** `localStorage`, instant, with a count in the header, dedicated page, and empty state.
- **Shareable tool cards:** generate a branded 1200×630 card on `<canvas>` with name, category, one-liner, stars, and URL; download PNG, native-share, or copy link.
- **Collection export:** copy a stable link or download the collection as Markdown.
- **Submit a tool:** client-side validated form that builds a pre-filled GitHub issue body. Repo configurable via `VITE_GITHUB_REPO`; fallback copies the issue Markdown to the clipboard.
- **Deep links:** every tool, collection, stack, and comparison is a URL.

### Data freshness

- `scripts/refresh-atlas.mjs` checks every URL (HEAD → GET fallback), refreshes stars, push date, and license, measures star deltas against a rolling snapshot, and flags `dead` links.
- `.github/workflows/refresh-atlas.yml` runs weekly and commits only when data changes.
- A verification report is committed with every refresh; entries that could not be verified are reported, not hidden.

---

## 6. Design direction

**Concept: “The field guide, not the feed.”**

- **Palette:** near-black graphite (`#0c0d0c`), warm paper (`#f4f1e8`), bone text, and a single vermilion signal accent (`#ff5a36`). No purple gradients, no neon glow, no robot imagery.
- **Typography:** an editorial serif for headlines (Newsreader), a precise grotesk for UI (Inter), and a mono for metadata (JetBrains Mono). Large type, short line lengths, generous vertical rhythm.
- **Layout:** fine 1px rules, asymmetric editorial grids, numbered indexes, and deliberate whitespace. Cards are quiet surfaces with a single accent detail; no glassmorphism, no floating blobs.
- **Motion:** 180–400 ms, ease-out, purposeful — palette reveal, staggered list entrance, scroll-triggered flow steps, subtle star-count ticker. Respects `prefers-reduced-motion`.
- **Texture:** a 2% paper grain overlay and a thin map-grid motif in the hero. Low-cost CSS/SVG, no hero image.
- **Themes:** dark by default, warm ivory light theme, persisted in `localStorage`; no flash of wrong theme via an inline boot script.
- **Responsive:** mobile-first; single column below 720 px, two-column editorial grid at 1024 px, max width 1280 px; 44 px minimum touch targets.
- **Accessibility:** semantic landmarks, skip link, visible focus rings, keyboard-functional dialog and filters, WCAG AA contrast, `aria-live` result counts, labelled inputs, alt text on all meaningful images, reduced-motion support.

### Performance budget

- No web font blocking: self-hosted Fontsource files with `font-display: swap`.
- No runtime data fetching for the core experience; JSON is bundled once.
- CSS-only grain/grid; SVG logo and icons.
- Route-level code splitting for secondary pages.
- Target Lighthouse: Performance ≥ 90, Accessibility ≥ 95, Best Practices ≥ 95, SEO ≥ 95 on mobile.

---

## 7. Technical architecture

- **Vite + React 19 + TypeScript** — static SPA, no backend.
- **Tailwind CSS v4** with CSS custom properties for theme tokens.
- **React Router (hash router)** for GitHub Pages-safe deep links.
- **Local JSON imports** for entries, collections, and stacks.
- **No analytics, no cookies, no tracking.**
- **Testing:** Vitest for search/ranking logic + Playwright for browser flows and screenshots.
- **Deployment:** `npm run build` → `dist/`; ready for Vercel, Netlify, Cloudflare Pages, or GitHub Pages. `base` is configurable via `VITE_BASE_PATH`.

---

## 8. Build sequence

1. **Research evidence** — live GitHub / HN / HF snapshot. ✅
2. **Dataset** — repair schema, verify links, enrich stars/activity/licenses, remove dead entries. In progress.
3. **Foundations** — Vite, Tailwind, fonts, theme, routing, data layer.
4. **Core UI** — shell, home, explorer, entry page, search palette.
5. **Power features** — compare, stacks, collections, favorites, share cards, submit.
6. **Data automation** — refresh script, report, GitHub Action, README.
7. **QA** — responsive browser pass, keyboard, light/dark, link audit, Lighthouse.
8. **Delivery** — screenshots, verification report, run/deploy instructions, growth ideas.

---

## 9. Definition of done

- [ ] ≥ 300 entries across ≥ 15 categories, each with a verified official URL.
- [ ] All required fields present; no copied README copy; all links to original sources.
- [ ] Command palette works with typos and full keyboard control.
- [ ] Filters compose and survive reload/share.
- [ ] Entry pages have three animated how-it-works steps.
- [ ] Surprise, stacks, compare, collections, weekly picks, trending, favorites, share cards, collection export, and submit flow all work.
- [ ] Dark + light themes, mobile + desktop, no horizontal overflow.
- [ ] Automated refresh updates metadata and flags dead links.
- [ ] Build passes; browser test screenshots captured; README documents setup and deploy.
