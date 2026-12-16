import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, CornerDownLeft, Search, Sparkles, X } from "lucide-react";
import { ENTRIES, WEEKLY_PICKS, randomGem } from "../lib/data";
import { searchEntries } from "../lib/search";
import { formatStars } from "../lib/format";
import type { AtlasEntry } from "../types/atlas";

type Scope = "all" | "open" | "free";
const SCOPES: { id: Scope; label: string }[] = [
  { id: "all", label: "Everything" },
  { id: "open", label: "Open source" },
  { id: "free", label: "Free" },
];

function inScope(entry: AtlasEntry, scope: Scope): boolean {
  if (scope === "open") return entry.is_open_source;
  if (scope === "free") return entry.pricing === "free" || entry.pricing === "open_source";
  return true;
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<Scope>("all");
  const [active, setActive] = useState(0);
  const deferredQuery = useDeferredValue(query);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const results = useMemo(() => {
    if (!deferredQuery.trim()) {
      return WEEKLY_PICKS.filter((entry) => inScope(entry, scope)).slice(0, 6);
    }
    return searchEntries(ENTRIES, deferredQuery, 30)
      .map((result) => result.entry)
      .filter((entry) => inScope(entry, scope))
      .slice(0, 8);
  }, [deferredQuery, scope]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setScope("all");
    setActive(0);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  useEffect(() => setActive(0), [deferredQuery, scope]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'input, button, [href], [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function select(entry: AtlasEntry) {
    onClose();
    navigate(`/tool/${entry.id}`);
  }

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => (results.length ? (index + 1) % results.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => (results.length ? (index - 1 + results.length) % results.length : 0));
    } else if (event.key === "Enter" && results[active]) {
      event.preventDefault();
      select(results[active]);
    }
  }

  const isSearching = Boolean(deferredQuery.trim());

  return (
    <div className="palette-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label="Search the atlas"
        ref={dialogRef}
      >
        <div className="palette-search">
          <Search size={20} className="palette-search-icon" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Search a tool, a job, or a vague idea…"
            aria-label="Search tools"
            aria-controls="palette-results"
            aria-activedescendant={results[active] ? `palette-result-${results[active].id}` : undefined}
            autoComplete="off"
            spellCheck={false}
          />
          <button type="button" className="palette-close" onClick={onClose} aria-label="Close search">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="palette-scopes" role="group" aria-label="Filter search results">
          {SCOPES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`scope-chip${scope === item.id ? " is-active" : ""}`}
              aria-pressed={scope === item.id}
              onClick={() => setScope(item.id)}
            >
              {item.label}
            </button>
          ))}
          <span className="palette-count mono">
            {isSearching ? `${results.length} matches` : "Editor’s picks"}
          </span>
        </div>

        <div className="palette-results" id="palette-results" role="listbox" aria-label="Search results">
          {results.length ? (
            results.map((entry, index) => (
              <button
                key={entry.id}
                type="button"
                id={`palette-result-${entry.id}`}
                role="option"
                aria-selected={index === active}
                className={`palette-result${index === active ? " is-active" : ""}`}
                onMouseEnter={() => setActive(index)}
                onClick={() => select(entry)}
              >
                <span className="palette-result-index mono">{String(index + 1).padStart(2, "0")}</span>
                <span className="palette-result-body">
                  <span className="palette-result-name">
                    {entry.name}
                    {entry.is_open_source ? <span className="tiny-dot" title="Open source" /> : null}
                  </span>
                  <span className="palette-result-line">{entry.one_liner}</span>
                </span>
                <span className="palette-result-meta">
                  <span className="mono">{entry.category}</span>
                  <span className="mono muted">{formatStars(entry.github_stars)} ★</span>
                </span>
                <ArrowRight size={15} className="palette-result-arrow" aria-hidden="true" />
              </button>
            ))
          ) : (
            <div className="palette-empty">
              <p>No tool for “{query}” yet.</p>
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  const gem = randomGem();
                  onClose();
                  navigate(`/tool/${gem.id}`);
                }}
              >
                <Sparkles size={15} aria-hidden="true" /> Try a random gem instead
              </button>
              <p className="palette-empty-hint">
                Try a job to be done: “scrape a website”, “self-host photos”, “run a model locally”.
              </p>
            </div>
          )}
        </div>

        <div className="palette-footer">
          <span>
            <kbd className="kbd">↑</kbd>
            <kbd className="kbd">↓</kbd> to move
          </span>
          <span>
            <kbd className="kbd">
              <CornerDownLeft size={11} aria-hidden="true" />
            </kbd>{" "}
            to open
          </span>
          <span>
            <kbd className="kbd">esc</kbd> to close
          </span>
          <span className="palette-footer-brand mono">ATLAS / {ENTRIES.length}</span>
        </div>
      </div>
    </div>
  );
}
