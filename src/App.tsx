import { useCallback, useEffect, useState } from "react";
import { HashRouter, Route, Routes, useLocation } from "react-router-dom";
import { Header } from "./components/Header";
import { Footer } from "./components/Footer";
import { CommandPalette } from "./components/CommandPalette";
import { CompareTray } from "./components/CompareTray";
import { ThemeProvider, ToastProvider, usePersistentIds } from "./lib/hooks";
import { HomePage } from "./pages/HomePage";
import { EntryPage } from "./pages/EntryPage";
import { CollectionsPage, CollectionPage } from "./pages/CollectionsPage";
import { StacksPage, StackPage } from "./pages/StacksPage";
import { ComparePage } from "./pages/ComparePage";
import { FavoritesPage } from "./pages/FavoritesPage";
import { SubmitPage } from "./pages/SubmitPage";
import { AboutPage } from "./pages/AboutPage";
import { NotFoundPage } from "./pages/NotFoundPage";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [pathname]);
  return null;
}

function AtlasApp() {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const favorites = usePersistentIds("atlas:favorites");

  const openSearch = useCallback(() => setPaletteOpen(true), []);
  const closeSearch = useCallback(() => setPaletteOpen(false), []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.isContentEditable;

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      } else if (event.key === "/" && !isTyping) {
        event.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <ScrollToTop />
      <Header onOpenSearch={openSearch} favoriteCount={favorites.ids.length} />
      <main id="main">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/tool/:id" element={<EntryPage />} />
          <Route path="/collections" element={<CollectionsPage />} />
          <Route path="/collection/:id" element={<CollectionPage />} />
          <Route path="/stacks" element={<StacksPage />} />
          <Route path="/stack/:id" element={<StackPage />} />
          <Route path="/compare" element={<ComparePage />} />
          <Route path="/favorites" element={<FavoritesPage />} />
          <Route path="/submit" element={<SubmitPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <Footer />
      <CompareTray />
      <CommandPalette open={paletteOpen} onClose={closeSearch} />
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <HashRouter>
          <AtlasApp />
        </HashRouter>
      </ToastProvider>
    </ThemeProvider>
  );
}
