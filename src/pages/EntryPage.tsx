import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Check,
  GitCompare,
  Github,
  Share2,
  ShieldCheck,
  Star,
} from "lucide-react";
import {
  ENTRIES,
  getCategory,
  getEntry,
  relatedEntries,
} from "../lib/data";
import { formatDate, formatStarsExact, PRICING_LABEL, relativeDate } from "../lib/format";
import { usePageMeta, usePersistentIds, useReveal, useToast } from "../lib/hooks";
import { EntryCard } from "../components/EntryCard";
import { ShareCardDialog } from "../components/ShareCardDialog";

export function EntryPage() {
  const { id } = useParams();
  const entry = getEntry(id);
  const [shareOpen, setShareOpen] = useState(false);
  const favorites = usePersistentIds("atlas:favorites");
  const compare = usePersistentIds("atlas:compare", 3);
  const { toast } = useToast();

  const saved = entry ? favorites.has(entry.id) : false;
  const compared = entry ? compare.has(entry.id) : false;
  const category = entry ? getCategory(entry.category) : undefined;
  const alternatives = useMemo(
    () =>
      entry?.alternatives.map((name) => ({
        name,
        match: ENTRIES.find((candidate) => candidate.name.toLowerCase() === name.toLowerCase()),
      })) ?? [],
    [entry]
  );
  const related = useMemo(() => (entry ? relatedEntries(entry, 3) : []), [entry]);
  const flowRef = useReveal<HTMLOListElement>();

  usePageMeta(
    entry ? `${entry.name} — ${entry.category} — Awesome Atlas` : "Tool not found — Awesome Atlas",
    entry?.one_liner
  );

  if (!entry) {
    return (
      <div className="container not-found">
        <p className="eyebrow">404 / Off the map</p>
        <h1>This coordinate is empty.</h1>
        <p>The tool may have moved, or the link may be mistyped. The atlas is still here.</p>
        <Link to="/" className="button button-signal">
          Back to the atlas <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
    );
  }

  return (
    <>
      <article className="entry-page">
        <div className="container">
          <nav className="breadcrumb mono" aria-label="Breadcrumb">
            <Link to="/">
              <ArrowLeft size={13} aria-hidden="true" /> Atlas
            </Link>
            <span>/</span>
            <Link to={`/?category=${encodeURIComponent(entry.category)}`}>{entry.category}</Link>
            <span>/</span>
            <span className="muted">{entry.name}</span>
          </nav>

          <header className="entry-hero">
            <div className="entry-hero-main">
              <div className="entry-hero-kicker">
                <span className="mono">{entry.category}</span>
                {entry.weekly_pick ? <span className="pick-label">Weekly pick</span> : null}
                {entry.is_open_source ? <span className="mono muted">Open source</span> : null}
              </div>
              <h1>{entry.name}</h1>
              <p className="entry-deck">{entry.one_liner}</p>
              <div className="entry-tags">
                {entry.tags.map((tag) => (
                  <Link to={`/?tag=${encodeURIComponent(tag)}`} className="tag" key={tag}>
                    #{tag}
                  </Link>
                ))}
              </div>

              <div className="entry-actions">
                <a href={entry.url} target="_blank" rel="noreferrer" className="button button-signal">
                  Visit {new URL(entry.url).hostname.replace(/^www\./, "")}{" "}
                  <ArrowUpRight size={15} aria-hidden="true" />
                </a>
                <button
                  type="button"
                  className={`button button-outline${saved ? " is-active" : ""}`}
                  onClick={() => {
                    favorites.toggle(entry.id);
                    toast(saved ? "Removed from saved tools" : "Saved to your atlas");
                  }}
                  aria-pressed={saved}
                >
                  <Bookmark size={15} fill={saved ? "currentColor" : "none"} aria-hidden="true" />
                  {saved ? "Saved" : "Save"}
                </button>
                <button
                  type="button"
                  className={`button button-ghost${compared ? " is-active" : ""}`}
                  aria-pressed={compared}
                  onClick={() => {
                    const result = compare.toggle(entry.id);
                    if (result.full) toast("Compare holds 3 tools. Remove one first.");
                    else toast(result.added ? "Added to comparison" : "Removed from comparison");
                  }}
                >
                  {compared ? <Check size={15} aria-hidden="true" /> : <GitCompare size={15} aria-hidden="true" />}
                  Compare
                </button>
                <button type="button" className="button button-ghost" onClick={() => setShareOpen(true)}>
                  <Share2 size={15} aria-hidden="true" /> Share card
                </button>
              </div>
            </div>

            <aside className="passport" aria-label={`${entry.name} at a glance`}>
              <div className="passport-head">
                <span className="mono">FIELD PASSPORT</span>
                <ShieldCheck size={15} aria-hidden="true" />
              </div>
              <dl>
                <div>
                  <dt>Price</dt>
                  <dd>{PRICING_LABEL[entry.pricing]}</dd>
                </div>
                <div>
                  <dt>Model</dt>
                  <dd>{entry.is_open_source ? "Open source" : "Proprietary"}</dd>
                </div>
                <div>
                  <dt>GitHub</dt>
                  <dd>
                    {typeof entry.github_stars === "number" ? (
                      <>
                        <Star size={13} aria-hidden="true" /> {formatStarsExact(entry.github_stars)}
                      </>
                    ) : (
                      "Not tracked"
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Last push</dt>
                  <dd>{relativeDate(entry.last_updated)}</dd>
                </div>
                <div>
                  <dt>License</dt>
                  <dd>{entry.license ?? "See project"}</dd>
                </div>
                <div>
                  <dt>Link audit</dt>
                  <dd className={`status-${entry.link_status}`}>
                    {entry.link_status === "ok" ? "Verified" : entry.link_status} · {formatDate(entry.verified_at)}
                  </dd>
                </div>
              </dl>
              <p className="passport-foot mono">
                {entry.github_repo ? (
                  <a href={`https://github.com/${entry.github_repo}`} target="_blank" rel="noreferrer">
                    <Github size={12} aria-hidden="true" /> {entry.github_repo}
                  </a>
                ) : (
                  "Independent / hosted project"
                )}
              </p>
            </aside>
          </header>

          {entry.link_status !== "ok" ? (
            <div className="link-warning" role="status">
              <ShieldCheck size={17} aria-hidden="true" />
              <p>
                Automated verification could not reach this URL ({entry.link_status}). The link may still work in a
                browser — it is blocked or slow for bots. We are reporting it rather than guessing.
              </p>
            </div>
          ) : null}

          <div className="entry-body">
            <div className="entry-column">
              <section className="entry-section" aria-labelledby="what-it-does">
                <p className="eyebrow">01 / The honest summary</p>
                <h2 id="what-it-does">What it actually does.</h2>
                <p className="entry-prose">{entry.what_it_does}</p>
              </section>

              <section className="entry-section how-section" aria-labelledby="how-it-works">
                <p className="eyebrow">02 / Under the hood</p>
                <h2 id="how-it-works">How it works.</h2>
                <p className="entry-prose">{entry.how_it_works.summary}</p>

                <ol className="flow" ref={flowRef}>
                  {entry.how_it_works.steps.map((step, index) => (
                    <li className="flow-step" key={step.title} style={{ "--step": index } as React.CSSProperties}>
                      <span className="flow-marker mono">{String(index + 1).padStart(2, "0")}</span>
                      <div className="flow-content">
                        <h3>{step.title}</h3>
                        <p>{step.detail}</p>
                      </div>
                    </li>
                  ))}
                </ol>

                <div className="tech-row">
                  <span className="mono muted">MAIN TECHNOLOGY</span>
                  {entry.how_it_works.tech_stack.map((tech) => (
                    <span className="tech-chip mono" key={tech}>
                      {tech}
                    </span>
                  ))}
                </div>
              </section>

              <section className="entry-section" aria-labelledby="why-awesome">
                <p className="eyebrow">03 / The case for it</p>
                <h2 id="why-awesome">Why it earns its place.</h2>
                <blockquote className="pull-quote">
                  <span aria-hidden="true">“</span>
                  {entry.why_awesome}
                </blockquote>
              </section>

              <section className="entry-section" aria-labelledby="best-for">
                <p className="eyebrow">04 / Fit check</p>
                <h2 id="best-for">Who it is actually for.</h2>
                <p className="entry-prose">{entry.best_for}</p>
              </section>
            </div>

            <aside className="entry-sidebar">
              <div className="sidebar-block">
                <p className="eyebrow">Source</p>
                <a href={entry.source.url} target="_blank" rel="noreferrer" className="sidebar-source">
                  Found via {entry.source.name} <ArrowUpRight size={13} aria-hidden="true" />
                </a>
                <p className="sidebar-note">
                  Every entry links to the original project. Descriptions are written in our own words.
                </p>
              </div>

              <div className="sidebar-block">
                <p className="eyebrow">Credible alternatives</p>
                <ul className="alternatives">
                  {alternatives.map((alternative) => (
                    <li key={alternative.name}>
                      {alternative.match ? (
                        <Link to={`/tool/${alternative.match.id}`}>
                          <span>{alternative.name}</span>
                          <span className="mono">→</span>
                        </Link>
                      ) : (
                        <Link to={`/?q=${encodeURIComponent(alternative.name)}`}>
                          <span>{alternative.name}</span>
                          <span className="mono">search →</span>
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="sidebar-block sidebar-compare">
                <p className="eyebrow">Still deciding?</p>
                <p>Put {entry.name} next to two alternatives and compare the trade-offs, not the marketing pages.</p>
                <Link to={`/compare?ids=${entry.id}`} className="text-link">
                  Open compare <ArrowRight size={13} aria-hidden="true" />
                </Link>
              </div>

              <div className="sidebar-block">
                <p className="eyebrow">Corrections</p>
                <p className="sidebar-note">
                  Pricing and licenses change. Spot something stale?{" "}
                  <Link to="/submit" className="inline-link">
                    Tell us
                  </Link>
                  .
                </p>
              </div>
            </aside>
          </div>
        </div>
      </article>

      {related.length ? (
        <section className="related section">
          <div className="container">
            <div className="related-head">
              <div>
                <p className="eyebrow">Nearby coordinates</p>
                <h2 className="section-title">
                  More in <em>{category?.shortName ?? entry.category}.</em>
                </h2>
              </div>
              <Link to={`/?category=${encodeURIComponent(entry.category)}`} className="text-link">
                See all 20 <ArrowRight size={13} aria-hidden="true" />
              </Link>
            </div>
            <div className="entry-grid">
              {related.map((candidate, index) => (
                <EntryCard key={candidate.id} entry={candidate} index={index} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <ShareCardDialog entry={entry} open={shareOpen} onClose={() => setShareOpen(false)} />
    </>
  );
}
