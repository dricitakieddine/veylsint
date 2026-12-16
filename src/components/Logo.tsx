import { Link } from "react-router-dom";

export function AtlasMark({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 48 48"
      role="img"
      aria-label="Awesome Atlas mark: a compass rose"
      fill="none"
    >
      <circle cx="24" cy="24" r="17.5" stroke="currentColor" strokeWidth="1" opacity="0.5" />
      <path d="M24 4v10M24 34v10M4 24h10M34 24h10" stroke="currentColor" strokeWidth="0.8" opacity="0.55" />
      <path
        d="M24 12.5l3.9 7.6 7.6 3.9-7.6 3.9-3.9 7.6-3.9-7.6-7.6-3.9 7.6-3.9 3.9-7.6z"
        fill="currentColor"
        className="brand-star"
      />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="brand" aria-label="Awesome Atlas — home">
      <AtlasMark className="brand-mark" />
      {!compact ? (
        <span className="brand-name">
          <span>AWESOME</span>
          <span className="brand-name-row">
            ATLAS <span className="brand-edition">№ 01</span>
          </span>
        </span>
      ) : null}
    </Link>
  );
}
