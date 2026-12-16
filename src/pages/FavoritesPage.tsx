import { Link } from "react-router-dom";
import { ArrowRight, Bookmark, Trash2 } from "lucide-react";
import { ENTRY_BY_ID } from "../lib/data";
import { usePageMeta, usePersistentIds } from "../lib/hooks";
import { EntryCard } from "../components/EntryCard";

export function FavoritesPage() {
  const favorites = usePersistentIds("atlas:favorites");
  usePageMeta("Saved tools — Awesome Atlas", "Your locally saved tools. No account, no tracking, no server.");
  const entries = favorites.ids
    .map((id) => ENTRY_BY_ID.get(id))
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

  return (
    <div className="page">
      <header className="page-hero container">
        <p className="eyebrow">Your atlas / local only</p>
        <h1 className="page-title">
          Saved for a
          <br />
          <em>future project.</em>
        </h1>
        <p className="page-deck">
          These live in your browser’s local storage. No account, no sync service, no telemetry. Clear your browser and
          they are gone — which is the point.
        </p>
      </header>

      <section className="container favorites-body">
        {entries.length ? (
          <>
            <div className="favorites-toolbar">
              <span className="mono">{entries.length} SAVED</span>
              <button type="button" className="text-button danger" onClick={favorites.clear}>
                <Trash2 size={14} aria-hidden="true" /> Clear all
              </button>
            </div>
            <div className="entry-grid">
              {entries.map((entry, index) => (
                <EntryCard key={entry.id} entry={entry} index={index} />
              ))}
            </div>
          </>
        ) : (
          <div className="empty-state favorites-empty">
            <Bookmark size={28} aria-hidden="true" />
            <p className="eyebrow">Nothing saved yet</p>
            <h2>Your future shortlist starts here.</h2>
            <p className="muted">
              Press the bookmark on any tool. When a project comes up, you will know exactly where to look.
            </p>
            <Link to="/" className="button button-signal">
              Find something good <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
