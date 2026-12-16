import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Check, ShieldCheck } from "lucide-react";
import audit from "../data/audit.json";
import { CATEGORIES, ENTRIES, LAST_VERIFIED, OPEN_SOURCE_COUNT } from "../lib/data";
import { formatDate } from "../lib/format";
import { usePageMeta } from "../lib/hooks";

const SOURCES = [
  {
    name: "GitHub Search & topics",
    description: "Stars, push dates, licenses, topics, and repository archives for discovery and project-health checks.",
    href: "https://github.com/topics/awesome",
  },
  {
    name: "Awesome ecosystem",
    description:
      "sindresorhus/awesome and the highest-signal sub-lists, used to find categories and the lists that already earned trust.",
    href: "https://github.com/sindresorhus/awesome",
  },
  {
    name: "Hacker News",
    description: "Show HN and front-page discussions, queried through the public Algolia API for practitioner signal.",
    href: "https://news.ycombinator.com/show",
  },
  {
    name: "Hugging Face",
    description: "Popular models and Spaces by likes and downloads, used to keep the AI category grounded in actual use.",
    href: "https://huggingface.co/spaces",
  },
  {
    name: "Reddit",
    description: "r/selfhosted, r/opensource, r/webdev, and r/programming for recurring recommendations and real trade-offs.",
    href: "https://www.reddit.com/r/selfhosted/",
  },
  {
    name: "Product Hunt & AlternativeTo",
    description: "Launch context and substitute discovery, always cross-checked against official documentation.",
    href: "https://www.producthunt.com/",
  },
];

export function AboutPage() {
  usePageMeta(
    "Method & sources — Awesome Atlas",
    "How Awesome Atlas selects tools, verifies links, measures project health, and stays independent."
  );

  return (
    <div className="page">
      <header className="page-hero container about-hero">
        <p className="eyebrow">The method / no magic</p>
        <h1 className="page-title">
          A map is only useful
          <br />
          if you trust <em>the coordinates.</em>
        </h1>
        <p className="page-deck">
          Awesome Atlas is not scraped from a single list or generated from star counts. Every entry is read, written in
          our own words, and checked against the official source before it gets a page.
        </p>
      </header>

      <section className="container about-manifesto">
        <div className="about-manifesto-mark" aria-hidden="true">
          A.
        </div>
        <div>
          <p className="eyebrow">The premise</p>
          <p className="manifesto-text">
            The internet does not need another directory. It needs <em>editorial judgement</em>: fewer, better entries;
            plain language instead of README copy; and the courage to say what a tool is <em>not</em> good at.
          </p>
          <p>
            The target is not completeness. It is confidence. If a tool is on the atlas, you should be able to decide
            whether it belongs in your stack in under thirty seconds — and know where to go if you are wrong.
          </p>
        </div>
      </section>

      <section className="container about-stats" aria-label="Dataset statistics">
        <div>
          <span className="stat-number">{ENTRIES.length}</span>
          <span className="mono">REVIEWED ENTRIES</span>
        </div>
        <div>
          <span className="stat-number">{CATEGORIES.length}</span>
          <span className="mono">CATEGORIES</span>
        </div>
        <div>
          <span className="stat-number">{OPEN_SOURCE_COUNT}</span>
          <span className="mono">OPEN SOURCE</span>
        </div>
        <div>
          <span className="stat-number">{audit.licenses_detected}</span>
          <span className="mono">LICENSES DETECTED</span>
        </div>
      </section>

      <section className="container about-section">
        <div className="about-section-head">
          <p className="eyebrow">01 / Selection</p>
          <h2 className="section-title">
            The inclusion bar
            <br />
            <em>is deliberately high.</em>
          </h2>
        </div>
        <div className="about-two-col">
          <div>
            <p>
              Each category is capped at twenty entries. That cap is the most important editorial decision in the
              project: it forces a real choice instead of an exhaustive list.
            </p>
            <p>
              A tool is included when its official URL resolves, its purpose is explainable without jargon, it is
              meaningfully distinct from stronger entries, and there is evidence real people rely on it. Active
              maintenance and a clear license help. Popularity alone does not.
            </p>
          </div>
          <ul className="check-list about-check-list">
            {[
              "Official URL resolves and the product is available",
              "Purpose explainable in one sentence",
              "Meaningfully distinct within its category",
              "Pricing and open-source status are clear",
              "Real practitioner evidence, not just launch noise",
              "Written in our own words, never copied from a README",
            ].map((item) => (
              <li key={item}>
                <Check size={14} aria-hidden="true" /> {item}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="container about-section">
        <div className="about-section-head">
          <p className="eyebrow">02 / Sources</p>
          <h2 className="section-title">
            Where the signal
            <br />
            <em>comes from.</em>
          </h2>
        </div>
        <div className="source-list">
          {SOURCES.map((source, index) => (
            <a key={source.name} href={source.href} target="_blank" rel="noreferrer" className="source-row">
              <span className="mono">{String(index + 1).padStart(2, "0")}</span>
              <div>
                <h3>
                  {source.name} <ArrowUpRight size={14} aria-hidden="true" />
                </h3>
                <p>{source.description}</p>
              </div>
            </a>
          ))}
        </div>
        <p className="source-note mono">
          The live discovery snapshot is committed in <code>research/discovery-snapshot.json</code>.
        </p>
      </section>

      <section className="container about-section">
        <div className="about-section-head">
          <p className="eyebrow">03 / Verification</p>
          <h2 className="section-title">
            Links are checked.
            <br />
            <em>Failures are reported.</em>
          </h2>
        </div>
        <div className="verification-panel">
          <div className="verification-head">
            <ShieldCheck size={20} aria-hidden="true" />
            <div>
              <p className="mono">LAST FULL AUDIT · {formatDate(audit.checked_at)}</p>
              <h3>
                {audit.ok} of {audit.total} URLs reached successfully
              </h3>
            </div>
            <span className={`audit-badge${audit.dead ? " has-dead" : ""}`}>
              {audit.dead ? `${audit.dead} dead` : "0 dead links"}
            </span>
          </div>
          <div className="verification-grid">
            <div>
              <span className="mono muted">REACHABLE</span>
              <strong>{audit.ok}</strong>
            </div>
            <div>
              <span className="mono muted">BLOCKED / TIMEOUT</span>
              <strong>{audit.unverified}</strong>
            </div>
            <div>
              <span className="mono muted">DEAD</span>
              <strong>{audit.dead}</strong>
            </div>
            <div>
              <span className="mono muted">GITHUB REFRESHED</span>
              <strong>{audit.github_refreshed}</strong>
            </div>
          </div>
          <p className="verification-note">
            A blocked or timed-out URL is flagged as <strong>unverified</strong>, not hidden and not called dead.
            Cloudflare, bot protection, and slow servers are real. Every flagged entry says so on its page. When a URL
            genuinely returns 404 or 410, it is removed or fixed before publication.
          </p>
        </div>
        <p className="mono muted verification-date">
          Last dataset verification: {formatDate(LAST_VERIFIED)}. License and star data come from each project’s
          repository.
        </p>
      </section>

      <section className="container about-section">
        <div className="about-section-head">
          <p className="eyebrow">04 / Independence</p>
          <h2 className="section-title">
            No sponsorship.
            <br />
            <em>No invented numbers.</em>
          </h2>
        </div>
        <div className="about-two-col">
          <div>
            <p>
              There are no paid placements, affiliate links, or sponsored categories. A tool cannot buy a weekly pick.
              If that ever changes, this page will say so in the largest type on the site.
            </p>
            <p>
              Star counts and last-push dates are pulled from live repository metadata. Where a number is not measured,
              the interface says “not tracked” instead of filling the gap.
            </p>
          </div>
          <div className="correction-card">
            <p className="eyebrow">Corrections</p>
            <p>
              Pricing changes. Licenses change. Products get acquired. If something is stale, tell us — corrections are
              treated as a feature, not an insult.
            </p>
            <Link to="/submit" className="button button-outline button-small">
              Submit a correction <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section className="container about-cta">
        <p className="eyebrow">Start exploring</p>
        <h2>
          Enough about the map.
          <br />
          <em>Go find your next tool.</em>
        </h2>
        <div>
          <Link to="/" className="button button-signal">
            Open the atlas <ArrowRight size={15} aria-hidden="true" />
          </Link>
          <Link to="/stacks" className="button button-ghost">
            Build a stack
          </Link>
        </div>
      </section>
    </div>
  );
}
