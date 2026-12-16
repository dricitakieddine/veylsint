import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Bookmark, Menu, Moon, Search, Sun, X } from "lucide-react";
import { Logo } from "./Logo";
import { useTheme } from "../lib/hooks";
import { ENTRIES } from "../lib/data";

const NAV = [
  { to: "/", label: "Explore", end: true },
  { to: "/collections", label: "Collections" },
  { to: "/stacks", label: "Stacks" },
  { to: "/compare", label: "Compare" },
  { to: "/about", label: "Method" },
];

export function Header({
  onOpenSearch,
  favoriteCount,
}: {
  onOpenSearch: () => void;
  favoriteCount: number;
}) {
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setMenuOpen(false), [location.pathname, location.search]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Logo />

        <nav className="desktop-nav" aria-label="Primary navigation">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav-link${isActive ? " is-active" : ""}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="header-actions">
          <button type="button" className="search-trigger" onClick={onOpenSearch} aria-label="Search all tools">
            <Search size={15} aria-hidden="true" />
            <span className="search-trigger-label">Search the atlas</span>
            <kbd className="kbd">
              <span className="kbd-mod">⌘</span>K
            </kbd>
          </button>

          <button
            type="button"
            className="icon-button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
          >
            {theme === "dark" ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
          </button>

          <Link to="/favorites" className="icon-button favorites-link" aria-label={`Saved tools (${favoriteCount})`}>
            <Bookmark size={17} aria-hidden="true" />
            {favoriteCount > 0 ? <span className="favorites-count">{favoriteCount}</span> : null}
          </Link>

          <button
            type="button"
            className="icon-button menu-button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={19} aria-hidden="true" /> : <Menu size={19} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {menuOpen ? (
        <div className="mobile-menu" id="mobile-menu">
          <nav aria-label="Mobile navigation">
            {NAV.map((item, index) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `mobile-nav-link${isActive ? " is-active" : ""}`}
              >
                <span className="mono muted">{String(index + 1).padStart(2, "0")}</span>
                {item.label}
              </NavLink>
            ))}
          </nav>
          <button type="button" className="mobile-search" onClick={onOpenSearch}>
            <Search size={18} aria-hidden="true" /> Search {ENTRIES.length} tools
          </button>
          <p className="mono muted mobile-menu-note">Independent · No tracking · Refreshed weekly</p>
        </div>
      ) : null}
    </header>
  );
}
