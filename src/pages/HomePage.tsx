import { useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Shuffle, Sparkles, Star } from "lucide-react";
import {
  CATEGORIES,
  COLLECTIONS,
  ENTRIES,
  OPEN_SOURCE_COUNT,
  STACKS,
  WEEKLY_PICKS,
  entriesForCollection,
  randomGem,
  trendingEntries,
} from "../lib/data";
import { formatMonthYear, formatStars, relativeDate } from "../lib/format";
import { LAST_VERIFIED } from "../lib/data";
import { usePageMeta } from "../lib/hooks";
import { SectionHeading } from "../components/SectionHeading";
import { EntryRow } from "../components/EntryCard";
import { Explorer } from "../components/Explorer";
import { GlobalMap } from "../components/Map/GlobalMap";
import { BackendStatus } from "../components/BackendStatus/BackendStatus";
import { ImageInvestigation } from "../components/ImageUpload/ImageInvestigation";

const categoryCounts = new Map(CATEGORIES.map((category) => [category.id, ENTRIES.filter((entry) => entry.category === category.id).length]));

export function HomePage() {
  const navigate = useNavigate();
  const [heroQuery, setHeroQuery] = useState("");
  usePageMeta(
    "Awesome Atlas — a field guide to the best tools on the internet",
    "320 hand-reviewed tools across 16 categories. Understand what a tool does, how it works, and whether it is for you in under 30 seconds."
  );

  const trending = useMemo(() => trendingEntries(5), []);
  const featuredCollections = COLLECTIONS.slice(0, 3);
  const featuredStack = STACKS[0];
  const heroPicks = WEEKLY_PICKS.slice(0, 3);

  function submitHero(event: FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (heroQuery.trim()) params.set("q", heroQuery.trim());
    navigate({ pathname: "/", search: `?${params.toString()}` });
    window.setTimeout(() => {
      document.getElementById("explorer")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  }

  function browseCategory(categoryId: string) {
    navigate({ pathname: "/", search: `?category=${encodeURIComponent(categoryId)}` });
    window.setTimeout(() => {
      document.getElementById("explorer")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  }

  return (
    <>
      <section className="hero">
        <div className="hero-grid-lines" aria-hidden="true" />
        <div className="container hero-inner">
          <div className="hero-main">
            <div className="hero-kicker">
              <span className="status-dot" aria-hidden="true" />
              <span className="mono">A living field guide · Edition 01 · {formatMonthYear("2026-12-01")}</span>
            </div>

            <h1 className="hero-title">
              The internet’s best tools,
              <br />
              <em>properly mapped.</em>
            </h1>

            <p className="hero-deck">
              Not another link dump. {ENTRIES.length} hand-reviewed tools, apps, APIs, and open-source projects —
              explained in plain English, checked for life, and organised around what you actually want to do.
            </p>

            <form className="hero-search" onSubmit={submitHero} role="search">
              <label htmlFor="hero-search-input" className="sr-only">
                What do you want to do?
              </label>
              <input
                id="hero-search-input"
                type="search"
                value={heroQuery}
                onChange={(event) => setHeroQuery(event.target.value)}
                placeholder="I want to… scrape a site, self-host my photos, launch a SaaS"
                autoComplete="off"
              />
              <button type="submit" aria-label="Search the atlas">
                Search <ArrowRight size={17} aria-hidden="true" />
              </button>
            </form>

            <div className="hero-quick">
              <span className="mono muted">Start with a goal</span>
              <Link to="/stack/build-an-ai-agent">Build an AI agent</Link>
              <Link to="/stack/launch-a-saas">Launch a SaaS</Link>
              <Link to="/stack/self-host-digital-life">Self-host my life</Link>
              <Link to="/stack/modern-data-stack">Build a data stack</Link>
            </div>

            <div className="hero-stats">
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
              <button
                type="button"
                className="surprise-button"
                onClick={() => navigate(`/tool/${randomGem().id}`)}
              >
                <Shuffle size={15} aria-hidden="true" /> Surprise me
              </button>
            </div>
          </div>

          <aside className="hero-ledger" aria-label="This week's field notes">
            <div className="ledger-top">
              <span className="mono">FIELD NOTES</span>
              <span className="mono">W49 / 2026</span>
            </div>
            <h2>
              Three coordinates
              <br />
              worth your attention.
            </h2>
            <div className="ledger-list">
              {heroPicks.map((entry, index) => (
                <Link to={`/tool/${entry.id}`} className="ledger-item" key={entry.id}>
                  <span className="mono ledger-number">{String(index + 1).padStart(2, "0")}</span>
                  <span>
                    <strong>{entry.name}</strong>
                    <small className="mono">{entry.category}</small>
                  </span>
                  <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              ))}
            </div>
            <div className="ledger-foot">
              <span className="mono">Last link audit · {LAST_VERIFIED}</span>
              <Link to="/collections" className="mono">
                All field notes <ArrowRight size={12} aria-hidden="true" />
              </Link>
            </div>
          </aside>
        </div>
        <div className="hero-scroll mono" aria-hidden="true">
          <ArrowDownRight size={14} /> SCROLL TO EXPLORE
        </div>
      </section>

      <section className="category-index section" aria-labelledby="category-index-title">
        <div className="container">
          <SectionHeading
            index="01"
            eyebrow="The map"
            title={
              <>
                Sixteen territories. <em>One taste filter.</em>
              </>
            }
            aside={
              <p>
                Every category is capped at twenty entries. If it is here, it earned the slot — a stronger, more useful
                alternative was not left on the cutting-room floor.
              </p>
            }
          />
          <div className="category-grid">
            {CATEGORIES.map((category, index) => (
              <button
                type="button"
                className="category-row"
                key={category.id}
                onClick={() => browseCategory(category.id)}
              >
                <span className="mono category-row-index">{String(index + 1).padStart(2, "0")}</span>
                <span className="category-row-name">{category.name}</span>
                <span className="category-row-desc">{category.description}</span>
                <span className="mono category-row-count">{categoryCounts.get(category.id)}</span>
                <ArrowUpRight size={16} className="category-row-arrow" aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="weekly section" aria-labelledby="weekly-title">
        <div className="container weekly-grid">
          <div className="weekly-intro">
            <p className="eyebrow">02 / Editor’s picks</p>
            <h2 className="section-title" id="weekly-title">
              Worth installing <em>this week.</em>
            </h2>
            <p className="weekly-note">
              No pay-for-placement. No trending bandwagon. These are the tools we keep recommending in group chats,
              opening on new machines, and quietly relying on.
            </p>
            <p className="weekly-note muted">
              Picks rotate weekly. The rest of the atlas is permanent until something better arrives.
            </p>
            <Link to="/collections" className="text-link">
              Browse curated collections <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>

          <div className="weekly-list">
            <div className="weekly-list-head mono">
              <span>SELECTION</span>
              <span className="muted">WHAT IT IS</span>
              <span className="muted">SIGNAL</span>
            </div>
            {WEEKLY_PICKS.slice(0, 6).map((entry, index) => (
              <EntryRow key={entry.id} entry={entry} rank={index + 1} metric="category" />
            ))}
          </div>
        </div>
      </section>

      <Explorer />

      <section className="signal section" aria-labelledby="signal-title">
        <div className="container signal-inner">
          <div className="signal-copy">
            <p className="eyebrow">04 / Signal, not noise</p>
            <h2 className="section-title" id="signal-title">
              {trending.measured ? (
                <>
                  Fastest rising <em>this week.</em>
                </>
              ) : (
                <>
                  Most starred. <em>Still shipping.</em>
                </>
              )}
            </h2>
            <p>
              {trending.measured
                ? "Ranked by measured GitHub star growth over the last seven days. A rising project with recent commits is usually a safer bet than a famous one that stopped moving."
                : "A single snapshot is not momentum. Until seven days of history exist, this is a live ranking by stars among recently active projects — honestly labelled, never fabricated."}
            </p>
            <div className="signal-note">
              <span className="mono">REFRESH CADENCE</span>
              <p>Stars, licenses, push dates, and every URL are refreshed weekly by a scheduled GitHub Action.</p>
            </div>
          </div>

          <div className="signal-list">
            <div className="signal-list-head mono">
              <span>RANK / TOOL</span>
              <span>STARS</span>
              <span>LAST PUSH</span>
            </div>
            {trending.entries.map((entry, index) => {
              const max = Math.max(...trending.entries.map((item) => item.github_stars ?? 0), 1);
              const width = Math.max(2, Math.round(((entry.github_stars ?? 0) / max) * 100));
              return (
                <Link to={`/tool/${entry.id}`} className="signal-row" key={entry.id}>
                  <span className="signal-rank mono">{String(index + 1).padStart(2, "0")}</span>
                  <span className="signal-tool">
                    <strong>{entry.name}</strong>
                    <span className="mono muted">{entry.category}</span>
                    <span className="signal-bar" aria-hidden="true">
                      <span style={{ width: `${width}%` }} />
                    </span>
                  </span>
                  <span className="mono signal-stars">
                    <Star size={11} aria-hidden="true" /> {formatStars(entry.github_stars)}
                  </span>
                  <span className="mono muted signal-updated">{relativeDate(entry.last_updated)}</span>
                  <ArrowUpRight size={15} className="signal-arrow" aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="collections-preview section" aria-labelledby="collections-title">
        <div className="container">
          <SectionHeading
            index="05"
            eyebrow="Curated routes"
            title={
              <>
                Collections for a <em>specific job.</em>
              </>
            }
            aside={
              <p>
                A stack is more than a list. Each collection is a route through the atlas, with a point of view about
                what works together and why.
              </p>
            }
          />

          <div className="collection-grid">
            {featuredCollections.map((collection, index) => {
              const entries = entriesForCollection(collection);
              return (
                <Link to={`/collection/${collection.id}`} className={`collection-card accent-${collection.accent}`} key={collection.id}>
                  <div className="collection-card-top">
                    <span className="mono">COLLECTION {String(index + 1).padStart(2, "0")}</span>
                    <span className="mono">{entries.length} TOOLS</span>
                  </div>
                  <h3>{collection.title}</h3>
                  <p>{collection.subtitle}</p>
                  <div className="collection-card-tools">
                    {entries.slice(0, 3).map((entry) => (
                      <span key={entry.id} className="mono">
                        {entry.name}
                      </span>
                    ))}
                  </div>
                  <span className="collection-card-arrow">
                    <ArrowUpRight size={18} aria-hidden="true" />
                  </span>
                </Link>
              );
            })}
          </div>
          <div className="section-tail">
            <Link to="/collections" className="button button-outline">
              All six collections <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section className="stack-preview section" aria-labelledby="stack-preview-title">
        <div className="container stack-preview-grid">
          <div>
            <p className="eyebrow">06 / Stack builder</p>
            <h2 className="section-title" id="stack-preview-title">
              Don’t just find a tool.
              <br />
              <em>Assemble a working stack.</em>
            </h2>
            <p className="stack-preview-copy">
              Pick a goal and Atlas lays out every layer — the primary pick, two credible swaps, and the connective
              tissue between them. It is the difference between a list of hammers and a house.
            </p>
            <Link to="/stacks" className="button button-signal">
              Build your stack <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>

          {featuredStack ? (
            <Link to={`/stack/${featuredStack.id}`} className="stack-blueprint-card">
              <div className="stack-blueprint-head">
                <span className="mono">BLUEPRINT / 01</span>
                <span className="mono">{featuredStack.time_to_launch}</span>
              </div>
              <h3>{featuredStack.title}</h3>
              <p>{featuredStack.goal}</p>
              <div className="stack-layer-preview">
                {featuredStack.layers.map((layer, index) => (
                  <div key={layer.layer_name}>
                    <span className="mono">{String(index + 1).padStart(2, "0")}</span>
                    <span>{layer.layer_name}</span>
                    <strong>{ENTRIES.find((entry) => entry.id === layer.primary_id)?.name}</strong>
                  </div>
                ))}
              </div>
              <div className="stack-blueprint-foot">
                <span className="mono">{featuredStack.estimated_cost}</span>
                <span className="mono">
                  Open blueprint <ArrowRight size={12} aria-hidden="true" />
                </span>
              </div>
            </Link>
          ) : null}
        </div>
      </section>

      <section className="submit-cta section">
        <div className="container submit-cta-inner">
          <Sparkles size={22} aria-hidden="true" />
          <p className="eyebrow">The atlas is never finished</p>
          <h2>
            Know a tool that deserves
            <br />
            <em>a coordinate?</em>
          </h2>
          <p>Send it in. We check every submission against the same bar as everything else on this map.</p>
          <Link to="/submit" className="button button-outline">
            Submit a tool <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="global-map-section section" aria-labelledby="global-map-title">
        <div className="container">
          <SectionHeading
            index="07"
            eyebrow="Global camera map"
            title={
              <>
                Public camera <em>research map.</em>
              </>
            }
            aside={
              <p>
                Markers reflect only publicly disclosed, verified camera locations.
                No private IP addresses or leaked feeds are ever shown. Use{" "}
                <a href="/api/cameras" target="_blank" rel="noopener noreferrer">
                  the public API
                </a>
                to inspect the underlying data.
              </p>
            }
          />
          <div className="global-map-area">
            <GlobalMap height="420px" />
          </div>
        </div>
      </section>

      <section className="image-investigation-section section" aria-labelledby="image-investigation-title">
        <div className="container">
          <ImageInvestigation />
        </div>
      </section>

      <section className="backend-status-section section">
        <div className="container">
          <BackendStatus />
        </div>
      </section>
    </>
  );
}
