import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { AtlasMark } from "./Logo";
import { ENTRIES, LAST_VERIFIED } from "../lib/data";
import { formatDate } from "../lib/format";

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-top">
          <div className="footer-statement">
            <AtlasMark className="footer-mark" />
            <p>
              The internet is not short on tools. It is short on <em>taste</em>, context, and a good map.
            </p>
          </div>
          <div className="footer-links">
            <div>
              <p className="eyebrow">The atlas</p>
              <Link to="/">Explore all</Link>
              <Link to="/collections">Collections</Link>
              <Link to="/stacks">Stack builder</Link>
              <Link to="/favorites">Saved tools</Link>
            </div>
            <div>
              <p className="eyebrow">Good to know</p>
              <Link to="/about">Method & sources</Link>
              <Link to="/submit">Submit a tool</Link>
              <a href="https://github.com/topics/awesome" target="_blank" rel="noreferrer">
                Awesome ecosystem <ArrowUpRight size={12} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <span className="mono">© {new Date().getFullYear()} AWESOME ATLAS</span>
          <span className="mono">
            {ENTRIES.length} ENTRIES · VERIFIED {formatDate(LAST_VERIFIED).toUpperCase()}
          </span>
          <span className="mono">MADE FOR CURIOUS PEOPLE</span>
        </div>
      </div>
    </footer>
  );
}
