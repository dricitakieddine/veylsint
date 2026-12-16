import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

/* ------------------------------------------------------------------ */
/* Theme                                                              */
/* ------------------------------------------------------------------ */

type Theme = "dark" | "light";

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "dark" ? "#0c0d0c" : "#f4f1e8");
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    if (typeof document === "undefined") return "dark";
    return document.documentElement.dataset.theme === "light" ? "light" : "dark";
  });

  useEffect(() => {
    applyTheme(theme);
    try {
      localStorage.setItem("atlas-theme", theme);
    } catch {
      // Private browsing can reject storage writes.
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((current) => (current === "dark" ? "light" : "dark"));
  }, []);

  const value = useMemo(() => ({ theme, toggleTheme }), [theme, toggleTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider");
  return context;
}

/* ------------------------------------------------------------------ */
/* Persistent id sets (favorites, compare)                            */
/* ------------------------------------------------------------------ */

const memory = new Map<string, string[]>();

function readIds(key: string): string[] {
  if (memory.has(key)) return memory.get(key) ?? [];
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    const ids = Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
    memory.set(key, ids);
    return ids;
  } catch {
    return [];
  }
}

function writeIds(key: string, ids: string[]) {
  memory.set(key, ids);
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // Keep the in-memory copy for the current session.
  }
  window.dispatchEvent(new CustomEvent(`atlas:id-change:${key}`, { detail: ids }));
}

export interface IdSet {
  ids: string[];
  has: (id: string) => boolean;
  toggle: (id: string) => { added: boolean; full: boolean };
  remove: (id: string) => void;
  clear: () => void;
  isFull: boolean;
}

export function usePersistentIds(key: string, max?: number): IdSet {
  const [ids, setIds] = useState<string[]>(() => readIds(key));

  useEffect(() => {
    const sync = () => setIds(readIds(key));
    const onCustom = () => sync();
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) sync();
    };
    window.addEventListener(`atlas:id-change:${key}`, onCustom);
    window.addEventListener("storage", onStorage);
    sync();
    return () => {
      window.removeEventListener(`atlas:id-change:${key}`, onCustom);
      window.removeEventListener("storage", onStorage);
    };
  }, [key]);

  const has = useCallback((id: string) => ids.includes(id), [ids]);

  const toggle = useCallback(
    (id: string) => {
      const current = readIds(key);
      if (current.includes(id)) {
        writeIds(key, current.filter((item) => item !== id));
        return { added: false, full: false };
      }
      if (max && current.length >= max) {
        return { added: false, full: true };
      }
      writeIds(key, [...current, id].slice(0, max ?? undefined));
      return { added: true, full: false };
    },
    [key, max]
  );

  const remove = useCallback(
    (id: string) => {
      writeIds(
        key,
        readIds(key).filter((item) => item !== id)
      );
    },
    [key]
  );

  const clear = useCallback(() => writeIds(key, []), [key]);

  return {
    ids,
    has,
    toggle,
    remove,
    clear,
    isFull: Boolean(max && ids.length >= max),
  };
}

/* ------------------------------------------------------------------ */
/* Toast                                                              */
/* ------------------------------------------------------------------ */

interface ToastContextValue {
  toast: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const toast = useCallback((next: string) => {
    setMessage(next);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(null), 2800);
  }, []);

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    []
  );

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {message ? <div className="toast">{message}</div> : null}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider");
  return context;
}

/* ------------------------------------------------------------------ */
/* Utilities                                                          */
/* ------------------------------------------------------------------ */

export async function copyText(value: string, successMessage = "Copied to clipboard"): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = value;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      return true;
    } catch {
      return false;
    }
  }
}

export function usePageMeta(title: string, description?: string) {
  useEffect(() => {
    document.title = title;
    if (!description) return;
    let meta = document.querySelector('meta[name="description"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "description");
      document.head.appendChild(meta);
    }
    meta.setAttribute("content", description);
  }, [title, description]);
}

export function useReveal<T extends Element>(options?: IntersectionObserverInit) {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      node.classList.add("is-visible");
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px", ...options }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [options]);
  return ref;
}
