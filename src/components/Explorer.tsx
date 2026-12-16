import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, RotateCcw, Search, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { ALL_TAGS, CATEGORIES, ENTRIES, isUpdatedRecently, randomGem, sortEntries, type SortMode } from "../lib/data";
import { searchEntries } from "../lib/search";
import type { PricingTier } from "../types/atlas";
import { EntryCard } from "./EntryCard";

const PRICING_OPTIONS: { value: PricingTier; label: string }[] = [
  { value: "free", label: "Free" },
  { value: "freemium", label: "Freemium" },
  { value: "paid", label: "Paid" },
  { value: "open_source", label: "Open source" },
];

const SORTS: { value: SortMode; label: string }[] = [
  { value: "curated", label: "Editorial order" },
  { value: "stars", label: "Most starred" },
  { value: "recent", label: "Recently updated" },
  { value: "az", label: "A–Z" },
];

export function Explorer({ id = "explorer" }: { id?: string }) {
  const [params, setParams] = useSearchParams();
  const [limit, setLimit] = useState(12);

  const query = params.get("q") ?? "";
  const category = params.get("category") ?? "";
  const pricing = (params.get("pricing") ?? "") as PricingTier | "";
  const tag = params.get("tag") ?? "";
  const openOnly = params.get("open") === "1";
  const recentOnly = params.get("recent") === "1";
  const sort = (params.get("sort") ?? "curated") as SortMode;

  const hasFilters = Boolean(query || category || pricing || tag || openOnly || recentOnly || sort !== "curated");

  useEffect(() => setLimit(12), [query, category, pricing, tag, openOnly, recentOnly, sort]);

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params);
    if (!value || value === "0") next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  }

  function reset() {
    setParams(new URLSearchParams(), { replace: true });
  }

  const results = useMemo(() => {
    let list = query
      ? searchEntries(ENTRIES, query, 100).map((result) => result.entry)
      : [...ENTRIES];

    if (category) list = list.filter((entry) => entry.category === category);
    if (pricing) list = list.filter((entry) => entry.pricing === pricing);
    if (tag) list = list.filter((entry) => entry.tags.includes(tag));
    if (openOnly) list = list.filter((entry) => entry.is_open_source);
    if (recentOnly) list = list.filter((entry) => isUpdatedRecently(entry));

    if (sort !== "curated" || !query) list = sortEntries(list, sort);
    return list;
  }, [query, category, pricing, tag, openOnly, recentOnly, sort]);

  const visible = results.slice(0, limit);
  const activeCategory = CATEGORIES.find((item) => item.id === category);
  const activeTag = ALL_TAGS.find((item) => item.tag === tag);

  return (
    <section className="explorer section" id={id} aria-labelledby="explorer-title">
      <div className="container">
        <div className="explorer-heading">
          <div>
            <p className="eyebrow">03 / The full index</p>
            <h2 className="section-title" id="explorer-title">
              Browse the <em>whole atlas.</em>
            </h2>
          </div>
          <p className="explorer-heading-note">
            {activeCategory?.description ??
              "Sixteen categories, one standard. Filter by what matters, then read the entry before you commit a weekend to it."}
          </p>
        </div>

        <div className="explorer-toolbar">
          <div className="explorer-search">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setParam("q", event.target.value)}
              placeholder="Filter by name, job, tag, or one-liner…"
              aria-label="Filter the atlas"
            />
            {query ? (
              <button type="button" onClick={() => setParam("q", null)} aria-label="Clear search">
                <X size={15} aria-hidden="true" />
              </button>
            ) : (
              <span className="explorer-search-hint mono">typos welcome</span>
            )}
          </div>

          <div className="filter-row">
            <span className="filter-label">
              <SlidersHorizontal size={13} aria-hidden="true" /> Refine
            </span>

            <label className="select-wrap">
              <span className="sr-only">Category</span>
              <select value={category} onChange={(event) => setParam("category", event.target.value)}>
                <option value="">All categories</option>
                {CATEGORIES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="select-wrap">
              <span className="sr-only">Pricing</span>
              <select value={pricing} onChange={(event) => setParam("pricing", event.target.value)}>
                <option value="">Any pricing</option>
                {PRICING_OPTIONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="select-wrap">
              <span className="sr-only">Tag</span>
              <select value={tag} onChange={(event) => setParam("tag", event.target.value)}>
                <option value="">Any tag</option>
                {ALL_TAGS.slice(0, 44).map((item) => (
                  <option key={item.tag} value={item.tag}>
                    {item.tag} ({item.count})
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              className={`toggle-chip${openOnly ? " is-active" : ""}`}
              aria-pressed={openOnly}
              onClick={() => setParam("open", openOnly ? null : "1")}
            >
              Open source
            </button>
            <button
              type="button"
              className={`toggle-chip${recentOnly ? " is-active" : ""}`}
              aria-pressed={recentOnly}
              onClick={() => setParam("recent", recentOnly ? null : "1")}
            >
              Updated recently
            </button>

            <label className="select-wrap select-sort">
              <span className="sr-only">Sort results</span>
              <select value={sort} onChange={(event) => setParam("sort", event.target.value)}>
                {SORTS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            {hasFilters ? (
              <button type="button" className="reset-button" onClick={reset}>
                <RotateCcw size={13} aria-hidden="true" /> Reset
              </button>
            ) : null}
          </div>
        </div>

        <div className="results-meta">
          <p className="mono" aria-live="polite">
            {results.length} {results.length === 1 ? "ENTRY" : "ENTRIES"}
            {query ? ` FOR “${query.toUpperCase()}”` : ""}
            {activeTag ? ` · #${activeTag.tag}` : ""}
          </p>
          <div className="results-chips">
            {activeCategory ? (
              <button type="button" className="active-filter" onClick={() => setParam("category", null)}>
                {activeCategory.shortName} <X size={12} aria-hidden="true" />
              </button>
            ) : null}
            {pricing ? (
              <button type="button" className="active-filter" onClick={() => setParam("pricing", null)}>
                {PRICING_OPTIONS.find((item) => item.value === pricing)?.label}{" "}
                <X size={12} aria-hidden="true" />
              </button>
            ) : null}
            {activeTag ? (
              <button type="button" className="active-filter" onClick={() => setParam("tag", null)}>
                #{activeTag.tag} <X size={12} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {visible.length ? (
          <>
            <div className="entry-grid">
              {visible.map((entry, index) => (
                <EntryCard key={entry.id} entry={entry} index={index} />
              ))}
            </div>

            <div className="load-more-row">
              {visible.length < results.length ? (
                <button type="button" className="button button-outline" onClick={() => setLimit((value) => value + 12)}>
                  Show 12 more <span className="mono muted">({results.length - visible.length} left)</span>
                </button>
              ) : (
                <span className="mono muted">END OF INDEX · {results.length} ENTRIES</span>
              )}
            </div>
          </>
        ) : (
          <div className="empty-state">
            <p className="eyebrow">Nothing at this coordinate</p>
            <h3>No tool matches that exact combination.</h3>
            <p className="muted">
              Try a broader phrase, drop a filter, or let the atlas choose something unexpected.
            </p>
            <div className="empty-actions">
              <button type="button" className="button button-outline" onClick={reset}>
                Clear all filters
              </button>
              <Link to={`/tool/${randomGem().id}`} className="button button-signal">
                <Sparkles size={15} aria-hidden="true" /> Surprise me
              </Link>
            </div>
          </div>
        )}

        <div className="explorer-footer-note">
          <span className="mono muted">SORTED BY {sort.toUpperCase()}</span>
          <Link to="/submit" className="text-link">
            Know a tool we missed? <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
