import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, GitCompare, Plus, Search, Share2, Star, X } from "lucide-react";
import { ENTRIES, ENTRY_BY_ID, getEntry } from "../lib/data";
import { copyText, usePageMeta, usePersistentIds, useToast } from "../lib/hooks";
import { formatDate, formatStarsExact, PRICING_LABEL, relativeDate } from "../lib/format";
import { searchEntries } from "../lib/search";
import type { AtlasEntry } from "../types/atlas";

interface Row {
  label: string;
  render: (entry: AtlasEntry) => React.ReactNode;
}

const ROWS: Row[] = [
  { label: "Category", render: (entry) => entry.category },
  { label: "Pricing", render: (entry) => PRICING_LABEL[entry.pricing] },
  { label: "Open source", render: (entry) => (entry.is_open_source ? "Yes" : "No") },
  {
    label: "GitHub stars",
    render: (entry) =>
      typeof entry.github_stars === "number" ? (
        <span className="compare-stars">
          <Star size={12} aria-hidden="true" /> {formatStarsExact(entry.github_stars)}
        </span>
      ) : (
        "Not tracked"
      ),
  },
  { label: "Last push", render: (entry) => `${relativeDate(entry.last_updated)} (${formatDate(entry.last_updated)})` },
  { label: "License", render: (entry) => entry.license ?? "See project" },
  { label: "Best for", render: (entry) => entry.best_for },
  { label: "How it works", render: (entry) => entry.how_it_works.summary },
  {
    label: "Main technology",
    render: (entry) => (
      <span className="compare-tech">
        {entry.how_it_works.tech_stack.map((tech) => (
          <span key={tech} className="tech-chip mono">
            {tech}
          </span>
        ))}
      </span>
    ),
  },
  { label: "Why it stands out", render: (entry) => entry.why_awesome },
  { label: "Alternatives", render: (entry) => entry.alternatives.join(" · ") },
];

function ComparePicker({ onAdd, selectedIds }: { onAdd: (entry: AtlasEntry) => void; selectedIds: string[] }) {
  const [query, setQuery] = useState("");
  const results = useMemo(() => {
    if (!query.trim()) return [];
    return searchEntries(ENTRIES, query, 18)
      .map((result) => result.entry)
      .filter((entry) => !selectedIds.includes(entry.id))
      .slice(0, 6);
  }, [query, selectedIds]);

  return (
    <div className="compare-picker">
      <label className="compare-picker-search">
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Add a third tool by name, tag, or job…"
          aria-label="Search tools to compare"
        />
      </label>
      {results.length ? (
        <div className="compare-picker-results">
          {results.map((entry) => (
            <button
              type="button"
              key={entry.id}
              onClick={() => {
                onAdd(entry);
                setQuery("");
              }}
            >
              <span>
                <strong>{entry.name}</strong>
                <small>{entry.one_liner}</small>
              </span>
              <Plus size={15} aria-hidden="true" />
            </button>
          ))}
        </div>
      ) : query ? (
        <p className="mono muted compare-picker-empty">No match. Try a broader phrase.</p>
      ) : null}
    </div>
  );
}

export function ComparePage() {
  const [params, setParams] = useSearchParams();
  const compare = usePersistentIds("atlas:compare", 3);
  const { toast } = useToast();
  const initialParam = useRef(params.get("ids") ?? "");
  const [synced] = useState(initialParam.current);
  usePageMeta(
    "Compare tools side by side — Awesome Atlas",
    "Put two or three tools next to each other and compare pricing, licenses, project health, best fit, and technology."
  );

  // A shared compare link seeds the local tray exactly once.
  useEffect(() => {
    if (!synced) return;
    const ids = synced.split(",").filter(Boolean).slice(0, 3);
    if (!ids.length) return;
    const current = compare.ids;
    if (ids.join(",") === current.join(",")) return;
    compare.clear();
    for (const id of ids) {
      if (ENTRY_BY_ID.has(id)) compare.toggle(id);
    }
    // The store is intentionally seeded once from the incoming URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [synced]);

  useEffect(() => {
    if (!compare.ids.length) return;
    const next = new URLSearchParams(params);
    const value = compare.ids.join(",");
    if (next.get("ids") === value) return;
    next.set("ids", value);
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compare.ids]);

  const entries = compare.ids.map((id) => getEntry(id)).filter((entry): entry is AtlasEntry => Boolean(entry));

  function add(entry: AtlasEntry) {
    const result = compare.toggle(entry.id);
    if (result.full) toast("Compare holds 3 tools. Remove one first.");
  }

  if (!entries.length) {
    return (
      <div className="page">
        <header className="page-hero container">
          <p className="eyebrow">Compare / side by side</p>
          <h1 className="page-title">
            Compare the trade-offs,
            <br />
            <em>not the landing pages.</em>
          </h1>
          <p className="page-deck">
            Add two or three tools from anywhere in the atlas. This view lines up pricing, licenses, project health,
            fit, and the way each product actually works.
          </p>
        </header>
        <div className="container compare-empty-state">
          <GitCompare size={30} aria-hidden="true" />
          <h2>Your comparison is empty.</h2>
          <p>Open any entry and press Compare, or start with a curated matchup below.</p>
          <div className="compare-preset-row">
            {[
              ["ollama", "lm-studio", "vllm"],
              ["nextjs", "astro", "sveltekit"],
              ["supabase", "pocketbase", "appwrite"],
            ].map((ids) =>
              ids.every((id) => ENTRY_BY_ID.has(id)) ? (
                <Link
                  key={ids.join("-")}
                  to={`/compare?ids=${ids.join(",")}`}
                  className="compare-preset"
                >
                  {ids.map((id) => ENTRY_BY_ID.get(id)?.name).join(" vs ")} <ArrowUpRight size={13} aria-hidden="true" />
                </Link>
              ) : null
            )}
          </div>
          <Link to="/" className="button button-signal">
            Explore the atlas
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="container compare-head">
        <nav className="breadcrumb mono" aria-label="Breadcrumb">
          <Link to="/">
            <ArrowLeft size={13} aria-hidden="true" /> Atlas
          </Link>
          <span>/</span>
          <span className="muted">Compare</span>
        </nav>
        <div className="compare-head-row">
          <div>
            <p className="eyebrow">Compare / {entries.length} tools</p>
            <h1 className="page-title">
              The honest <em>side-by-side.</em>
            </h1>
          </div>
          <div className="compare-head-actions">
            <button
              type="button"
              className="button button-outline button-small"
              onClick={async () => {
                const ok = await copyText(window.location.href);
                if (ok) toast("Comparison link copied");
              }}
            >
              <Share2 size={14} aria-hidden="true" /> Share comparison
            </button>
            <button type="button" className="button button-ghost button-small" onClick={compare.clear}>
              Clear all
            </button>
          </div>
        </div>
      </header>

      <div className="container compare-wrap">
        <div className="compare-table-wrap">
          <table className="compare-table">
            <caption className="sr-only">Side-by-side comparison of selected tools</caption>
            <thead>
              <tr>
                <th scope="col" className="compare-label">
                  <span className="mono">SPEC</span>
                </th>
                {entries.map((entry) => (
                  <th scope="col" key={entry.id}>
                    <div className="compare-tool-head">
                      <button
                        type="button"
                        className="compare-remove"
                        onClick={() => compare.remove(entry.id)}
                        aria-label={`Remove ${entry.name}`}
                      >
                        <X size={13} aria-hidden="true" />
                      </button>
                      <span className="mono muted">{entry.category}</span>
                      <Link to={`/tool/${entry.id}`} className="compare-tool-name">
                        {entry.name}
                        <ArrowUpRight size={14} aria-hidden="true" />
                      </Link>
                      <p>{entry.one_liner}</p>
                      <a href={entry.url} target="_blank" rel="noreferrer" className="text-link">
                        Visit site
                      </a>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.label}>
                  <th scope="row" className="compare-label">
                    {row.label}
                  </th>
                  {entries.map((entry) => (
                    <td key={entry.id}>{row.render(entry)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {entries.length < 3 ? (
          <ComparePicker onAdd={add} selectedIds={entries.map((entry) => entry.id)} />
        ) : (
          <p className="compare-limit mono">MAXIMUM 3 TOOLS · REMOVE ONE TO SWAP</p>
        )}
      </div>
    </div>
  );
}
