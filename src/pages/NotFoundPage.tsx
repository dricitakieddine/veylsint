import { Link } from "react-router-dom";
import { ArrowRight, Compass } from "lucide-react";
import { usePageMeta } from "../lib/hooks";

export function NotFoundPage() {
  usePageMeta("404 — off the map — Awesome Atlas");
  return (
    <div className="container not-found">
      <Compass size={32} aria-hidden="true" />
      <p className="eyebrow">404 / Off the map</p>
      <h1>This coordinate does not exist.</h1>
      <p>The URL may be mistyped, or the page may have moved. The rest of the atlas is still here.</p>
      <div className="not-found-actions">
        <Link to="/" className="button button-signal">
          Back to the atlas <ArrowRight size={15} aria-hidden="true" />
        </Link>
        <Link to="/collections" className="button button-ghost">
          Browse collections
        </Link>
      </div>
    </div>
  );
}
