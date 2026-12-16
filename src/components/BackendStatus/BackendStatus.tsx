import { useEffect, useState } from "react";
import { Wifi, WifiOff, ShieldCheck, Clock } from "lucide-react";
import { getHealth, getDiagnostics, type Health, type Diagnostics } from "../../lib/api";

export function BackendStatus() {
  const [health, setHealth] = useState<Health | null>(null);
  const [diagnostics, setDiagnostics] = useState<Diagnostics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pollTimer, setPollTimer] = useState<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [h, d] = await Promise.all([getHealth(), getDiagnostics()]);
        if (!cancelled) {
          setHealth(h);
          setDiagnostics(d);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Backend unreachable.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();

    // Poll every 15 seconds so the dashboard reflects backend health live.
    const timer = setInterval(load, 15_000);
    setPollTimer(timer);
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, []);

  return (
    <aside className="backend-status">
      <div className="backend-status-inner">
        <div className="backend-status-header">
          <h4>Backend status</h4>
          <div className="backend-status-indicator">
            {loading ? (
              <>
                <Clock size={16} aria-hidden="true" />
                <span className="mono muted small">checking…</span>
              </>
            ) : error ? (
              <>
                <WifiOff size={16} aria-hidden="true" />
                <span className="mono muted small">unreachable</span>
              </>
            ) : health?.status === "ok" ? (
              <>
                <Wifi size={16} aria-hidden="true" />
                <span className="mono muted small">online</span>
              </>
            ) : (
              <>
                <ShieldCheck size={16} aria-hidden="true" />
                <span className="mono muted small">degraded</span>
              </>
            )}
          </div>
        </div>

        {error && (
          <div className="backend-error">
            <AlertCircleIcon /> {error}
          </div>
        )}

        {!loading && health && diagnostics && (
          <dl className="backend-details">
            <dt>Service</dt>
            <dd className="mono">{health.service}</dd>
            <dt>Diagnostics</dt>
            <dd className="mono">
              Authenticated: <span className="mono">{String(diagnostics.authenticated)}</span> ·{" "}
              rate limit: {diagnostics.rate_limit.max_requests}/{" "}
              {diagnostics.rate_limit.window_ms} ms
            </dd>
            <dt>CORS origin</dt>
            <dd className="mono">{diagnostics.cors_origin}</dd>
          </dl>
        )}
      </div>
    </aside>
  );
}

function AlertCircleIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}
