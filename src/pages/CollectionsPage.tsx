import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, ArrowUpRight, Copy, Download, ExternalLink } from "lucide-react";
import { COLLECTIONS, entriesForCollection, getCollection } from "../lib/data";
import { copyText, usePageMeta, useToast } from "../lib/hooks";
import { EntryCard } from "../components/EntryCard";

export function CollectionsPage() {
  usePageMeta(
    "Curated collections — Awesome Atlas",
    "Six opinionated routes through the atlas: free AI tools, creator essentials, self-hosted apps, zero-budget SaaS, terminal upgrades, and essential awesome lists."
  );

  return (
    <div className="page">
      <header className="page-hero container">
        <p className="eyebrow">Curated routes / 06</p>
        <h1 className="page-title">
          A route beats
          <br />
          <em>a raw list.</em>
        </h1>
        <p className="page-deck">
          Collections are not categories. They are opinions about what works together — a sequence of tools for a
          specific job, with the connective tissue made explicit.
        </p>
      </header>

      <section className="container collection-index">
        {COLLECTIONS.map((collection, index) => {
          const entries = entriesForCollection(collection);
          return (
            <Link
              to={`/collection/${collection.id}`}
              className={`collection-row accent-${collection.accent}`}
              key={collection.id}
            >
              <span className="mono collection-row-index">{String(index + 1).padStart(2, "0")}</span>
              <div className="collection-row-main">
                <h2>{collection.title}</h2>
                <p>{collection.subtitle}</p>
              </div>
              <div className="collection-row-meta">
                <span className="mono">{entries.length} TOOLS</span>
                <span className="mono muted">{entries.slice(0, 3).map((entry) => entry.name).join(" · ")}</span>
              </div>
              <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
          );
        })}
      </section>
    </div>
  );
}

export function CollectionPage() {
  const { id } = useParams();
  const collection = getCollection(id);
  const { toast } = useToast();

  usePageMeta(
    collection ? `${collection.title} — Awesome Atlas collection` : "Collection not found — Awesome Atlas",
    collection?.description
  );

  if (!collection) {
    return (
      <div className="container not-found">
        <p className="eyebrow">404 / No such route</p>
        <h1>This collection is not on the map.</h1>
        <Link to="/collections" className="button button-signal">
          Browse collections <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
    );
  }

  const entries = entriesForCollection(collection);

  function markdown(): string {
    return [
      `# ${collection!.title}`,
      "",
      collection!.subtitle,
      "",
      collection!.description,
      "",
      `> ${collection!.curator_note}`,
      "",
      ...entries.map((entry) => `- [${entry.name}](${entry.url}) — ${entry.one_liner}`),
      "",
      "Curated with Awesome Atlas.",
    ].join("\n");
  }

  function downloadMarkdown() {
    const blob = new Blob([markdown()], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `awesome-atlas-${collection!.id}.md`;
    link.click();
    URL.revokeObjectURL(url);
    toast("Collection downloaded as Markdown");
  }

  return (
    <div className="page">
      <div className={`collection-hero accent-${collection.accent}`}>
        <div className="container">
          <nav className="breadcrumb mono" aria-label="Breadcrumb">
            <Link to="/collections">
              <ArrowLeft size={13} aria-hidden="true" /> Collections
            </Link>
            <span>/</span>
            <span className="muted">{collection.title}</span>
          </nav>
          <div className="collection-hero-grid">
            <div>
              <p className="eyebrow">Curated collection · {entries.length} tools</p>
              <h1 className="page-title">{collection.title}</h1>
              <p className="page-deck">{collection.description}</p>
            </div>
            <aside className="curator-note">
              <span className="mono">CURATOR’S NOTE</span>
              <p>{collection.curator_note}</p>
              <div className="curator-actions">
                <button
                  type="button"
                  className="button button-outline button-small"
                  onClick={async () => {
                    const ok = await copyText(window.location.href);
                    if (ok) toast("Collection link copied");
                  }}
                >
                  <Copy size={14} aria-hidden="true" /> Copy link
                </button>
                <button type="button" className="button button-ghost button-small" onClick={downloadMarkdown}>
                  <Download size={14} aria-hidden="true" /> Markdown
                </button>
              </div>
            </aside>
          </div>
        </div>
      </div>

      <section className="container collection-entries">
        <div className="collection-entry-head mono">
          <span>ROUTE</span>
          <span>{collection.title.toUpperCase()}</span>
          <span>OPEN ORIGINAL <ExternalLink size={11} aria-hidden="true" /></span>
        </div>
        {entries.map((entry, index) => (
          <EntryCard key={entry.id} entry={entry} index={index} />
        ))}
      </section>

      <div className="container section">
        <div className="section-tail">
          <Link to="/collections" className="button button-outline">
            <ArrowLeft size={15} aria-hidden="true" /> All collections
          </Link>
        </div>
      </div>
    </div>
  );
}
