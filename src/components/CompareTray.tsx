import { Link, useLocation } from "react-router-dom";
import { ArrowRight, GitCompare, X } from "lucide-react";
import { ENTRY_BY_ID } from "../lib/data";
import { usePersistentIds } from "../lib/hooks";

export function CompareTray() {
  const compare = usePersistentIds("atlas:compare", 3);
  const location = useLocation();
  if (!compare.ids.length || location.pathname.startsWith("/compare")) return null;
  const entries = compare.ids.map((id) => ENTRY_BY_ID.get(id)).filter(Boolean);

  return (
    <div className="compare-tray" role="region" aria-label="Comparison tray">
      <div className="compare-tray-inner">
        <span className="compare-tray-label mono">
          <GitCompare size={14} aria-hidden="true" /> Compare
        </span>
        <div className="compare-tray-items">
          {entries.map((entry) =>
            entry ? (
              <span className="compare-pill" key={entry.id}>
                {entry.name}
                <button
                  type="button"
                  aria-label={`Remove ${entry.name} from comparison`}
                  onClick={() => compare.remove(entry.id)}
                >
                  <X size={12} aria-hidden="true" />
                </button>
              </span>
            ) : null
          )}
        </div>
        <span className="compare-tray-hint mono muted">{compare.ids.length}/3 selected</span>
        <Link
          to={`/compare?ids=${compare.ids.join(",")}`}
          className={`button button-small button-signal${compare.ids.length < 2 ? " is-disabled" : ""}`}
          aria-disabled={compare.ids.length < 2}
          onClick={(event) => {
            if (compare.ids.length < 2) event.preventDefault();
          }}
        >
          Compare <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
