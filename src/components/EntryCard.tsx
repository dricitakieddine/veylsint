import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Bookmark, Check, Plus, Star } from "lucide-react";
import type { AtlasEntry } from "../types/atlas";
import { formatStars, PRICING_LABEL, relativeDate } from "../lib/format";
import { usePersistentIds, useToast } from "../lib/hooks";

export function SaveButton({ entry, className = "" }: { entry: AtlasEntry; className?: string }) {
  const favorites = usePersistentIds("atlas:favorites");
  const { toast } = useToast();
  const saved = favorites.has(entry.id);
  return (
    <button
      type="button"
      className={`card-action${saved ? " is-saved" : ""} ${className}`.trim()}
      aria-label={saved ? `Remove ${entry.name} from saved tools` : `Save ${entry.name}`}
      aria-pressed={saved}
      onClick={() => {
        favorites.toggle(entry.id);
        toast(saved ? `Removed ${entry.name} from saved` : `Saved ${entry.name}`);
      }}
    >
      <Bookmark size={15} fill={saved ? "currentColor" : "none"} aria-hidden="true" />
    </button>
  );
}

export function CompareButton({ entry, className = "" }: { entry: AtlasEntry; className?: string }) {
  const compare = usePersistentIds("atlas:compare", 3);
  const { toast } = useToast();
  const selected = compare.has(entry.id);
  return (
    <button
      type="button"
      className={`card-action${selected ? " is-compared" : ""} ${className}`.trim()}
      aria-label={selected ? `Remove ${entry.name} from comparison` : `Add ${entry.name} to comparison`}
      aria-pressed={selected}
      onClick={() => {
        const result = compare.toggle(entry.id);
        if (result.full) toast("Compare holds 3 tools. Remove one first.");
        else if (result.added) toast(`${entry.name} added to compare`);
      }}
    >
      {selected ? <Check size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
    </button>
  );
}

export function EntryCard({ entry, index }: { entry: AtlasEntry; index?: number }) {
  return (
    <article className="entry-card">
      <div className="entry-card-top">
        <span className="entry-card-kicker">
          {typeof index === "number" ? <span className="mono card-index">{String(index + 1).padStart(2, "0")}</span> : null}
          <span className="mono">{entry.category}</span>
          {entry.weekly_pick ? <span className="pick-label">Pick</span> : null}
        </span>
        <span className="entry-card-actions">
          <CompareButton entry={entry} />
          <SaveButton entry={entry} />
        </span>
      </div>

      <Link to={`/tool/${entry.id}`} className="entry-card-main">
        <h3 className="entry-card-name">
          {entry.name}
          <ArrowUpRight size={17} className="entry-card-arrow" aria-hidden="true" />
        </h3>
        <p className="entry-card-line">{entry.one_liner}</p>
      </Link>

      <div className="entry-card-tags">
        {entry.tags.slice(0, 3).map((tag) => (
          <span className="tag" key={tag}>
            {tag}
          </span>
        ))}
      </div>

      <div className="entry-card-foot">
        <span className="mono">{PRICING_LABEL[entry.pricing]}</span>
        <span className="mono muted">
          {typeof entry.github_stars === "number" ? (
            <>
              <Star size={11} aria-hidden="true" /> {formatStars(entry.github_stars)}
            </>
          ) : (
            relativeDate(entry.last_updated)
          )}
        </span>
      </div>
    </article>
  );
}

export function EntryRow({
  entry,
  rank,
  metric,
}: {
  entry: AtlasEntry;
  rank: number;
  metric?: "stars" | "growth" | "category";
}) {
  return (
    <Link to={`/tool/${entry.id}`} className="entry-row">
      <span className="entry-row-rank mono">{String(rank).padStart(2, "0")}</span>
      <span className="entry-row-body">
        <span className="entry-row-name">
          {entry.name}
          <span className="entry-row-category mono">{entry.category}</span>
        </span>
        <span className="entry-row-line">{entry.one_liner}</span>
      </span>
      <span className="entry-row-meta">
        {metric === "growth" ? (
          <span className="growth">
            +{formatStars(entry.stars_delta_7d)} <span className="mono muted">7d</span>
          </span>
        ) : metric === "category" ? (
          <span className="mono muted">{PRICING_LABEL[entry.pricing]}</span>
        ) : (
          <span className="mono">
            <Star size={11} aria-hidden="true" /> {formatStars(entry.github_stars)}
          </span>
        )}
        <span className="mono muted entry-row-updated">{relativeDate(entry.last_updated)}</span>
      </span>
      <ArrowRight size={17} className="entry-row-arrow" aria-hidden="true" />
    </Link>
  );
}
