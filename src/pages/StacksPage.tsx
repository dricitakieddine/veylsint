import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleDollarSign,
  Clock,
  Copy,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { ENTRY_BY_ID, STACKS, getStack } from "../lib/data";
import { formatStars, PRICING_LABEL } from "../lib/format";
import { copyText, usePageMeta, useToast } from "../lib/hooks";
import type { StackBlueprint } from "../types/atlas";

export function StacksPage() {
  usePageMeta(
    "Stack builder — Awesome Atlas",
    "Pick a goal and assemble a complete, production-ready stack from the atlas: launch a SaaS, automate a business, build an AI agent, self-host your digital life, and more."
  );

  return (
    <div className="page">
      <header className="page-hero container">
        <p className="eyebrow">Stack builder / 06 blueprints</p>
        <h1 className="page-title">
          Start with the goal.
          <br />
          <em>Leave with a stack.</em>
        </h1>
        <p className="page-deck">
          Tools do not ship alone. Choose a goal and the atlas assembles every layer — framework, database, auth,
          analytics, hosting — with a primary pick and two credible swaps at each step.
        </p>
      </header>

      <section className="container stack-index">
        {STACKS.map((stack, index) => (
          <Link to={`/stack/${stack.id}`} className="stack-index-card" key={stack.id}>
            <div className="stack-index-top">
              <span className="mono">BLUEPRINT {String(index + 1).padStart(2, "0")}</span>
              <span className="mono muted">{stack.layers.length} LAYERS</span>
            </div>
            <h2>{stack.title}</h2>
            <p>{stack.goal}</p>
            <div className="stack-index-layers">
              {stack.layers.slice(0, 3).map((layer) => (
                <span className="mono" key={layer.layer_name}>
                  {layer.layer_name}
                </span>
              ))}
              <span className="mono muted">+{stack.layers.length - 3} more</span>
            </div>
            <div className="stack-index-foot">
              <span className="mono">
                <CircleDollarSign size={12} aria-hidden="true" /> {stack.estimated_cost}
              </span>
              <span className="mono">
                <Clock size={12} aria-hidden="true" /> {stack.time_to_launch}
              </span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </div>
          </Link>
        ))}
      </section>

      <section className="container stack-how">
        <div>
          <p className="eyebrow">How the builder works</p>
          <h2 className="section-title">
            Each layer has one job.
            <br />
            <em>And one backup plan.</em>
          </h2>
        </div>
        <ol>
          <li>
            <span className="mono">01</span>
            <div>
              <strong>Pick the primary.</strong>
              <p>The default choice is the best fit for most teams: proven, documented, and reasonably priced.</p>
            </div>
          </li>
          <li>
            <span className="mono">02</span>
            <div>
              <strong>Swap deliberately.</strong>
              <p>Every layer includes two alternatives with different trade-offs — self-hosting, simplicity, or scale.</p>
            </div>
          </li>
          <li>
            <span className="mono">03</span>
            <div>
              <strong>Keep the seams visible.</strong>
              <p>Connection notes explain how the pieces talk, so you can see where the integration work really lives.</p>
            </div>
          </li>
        </ol>
      </section>
    </div>
  );
}

function StackBuilder({ stack }: { stack: StackBlueprint }) {
  const [selections, setSelections] = useState<Record<string, string>>(() =>
    Object.fromEntries(stack.layers.map((layer) => [layer.layer_name, layer.primary_id]))
  );
  const { toast } = useToast();

  useEffect(() => {
    setSelections(Object.fromEntries(stack.layers.map((layer) => [layer.layer_name, layer.primary_id])));
  }, [stack]);

  const chosen = useMemo(
    () =>
      stack.layers
        .map((layer) => ({
          layer,
          entry: ENTRY_BY_ID.get(selections[layer.layer_name] ?? layer.primary_id),
        }))
        .filter((item): item is { layer: StackBlueprint["layers"][number]; entry: NonNullable<ReturnType<typeof ENTRY_BY_ID.get>> } =>
          Boolean(item.entry)
        ),
    [selections, stack]
  );

  const customCount = stack.layers.filter((layer) => selections[layer.layer_name] !== layer.primary_id).length;
  const openSourceCount = chosen.filter((item) => item.entry.is_open_source).length;

  function reset() {
    setSelections(Object.fromEntries(stack.layers.map((layer) => [layer.layer_name, layer.primary_id])));
    toast("Blueprint reset to the primary picks");
  }

  async function copyStack() {
    const lines = [
      `# ${stack.title}`,
      "",
      stack.goal,
      "",
      ...chosen.map(
        ({ layer, entry }, index) =>
          `${index + 1}. **${layer.layer_name}** — [${entry.name}](${entry.url})\n   ${layer.connection_note}`
      ),
      "",
      `Cost: ${stack.estimated_cost} · Time to launch: ${stack.time_to_launch}`,
      "",
      "Assembled with Awesome Atlas.",
    ];
    const ok = await copyText(lines.join("\n"));
    if (ok) toast("Stack copied as Markdown");
  }

  return (
    <>
      <section className="container stack-builder-head">
        <nav className="breadcrumb mono" aria-label="Breadcrumb">
          <Link to="/stacks">
            <ArrowLeft size={13} aria-hidden="true" /> Stack builder
          </Link>
          <span>/</span>
          <span className="muted">{stack.title}</span>
        </nav>
        <div className="stack-builder-title">
          <div>
            <p className="eyebrow">Blueprint · {stack.layers.length} layers</p>
            <h1 className="page-title">{stack.title}</h1>
          </div>
          <div className="stack-builder-meta">
            <span className="mono">
              <CircleDollarSign size={13} aria-hidden="true" /> {stack.estimated_cost}
            </span>
            <span className="mono">
              <Clock size={13} aria-hidden="true" /> {stack.time_to_launch}
            </span>
          </div>
        </div>
        <p className="page-deck">{stack.summary}</p>
        <div className="stack-status">
          <span className="mono">
            <Check size={13} aria-hidden="true" /> {chosen.length}/{stack.layers.length} layers filled
          </span>
          <span className="mono">{openSourceCount} open source</span>
          <span className="mono">{customCount ? `${customCount} custom swap${customCount === 1 ? "" : "s"}` : "Primary picks"}</span>
          <div className="stack-status-actions">
            <button type="button" className="button button-ghost button-small" onClick={reset}>
              <RotateCcw size={13} aria-hidden="true" /> Reset
            </button>
            <button type="button" className="button button-outline button-small" onClick={copyStack}>
              <Copy size={13} aria-hidden="true" /> Copy stack
            </button>
          </div>
        </div>
      </section>

      <section className="container stack-layers">
        {stack.layers.map((layer, index) => {
          const primary = ENTRY_BY_ID.get(layer.primary_id);
          const choices = [layer.primary_id, ...layer.alternative_ids]
            .map((entryId) => ENTRY_BY_ID.get(entryId))
            .filter(Boolean);
          const selected = ENTRY_BY_ID.get(selections[layer.layer_name]);
          return (
            <div className="stack-layer" key={layer.layer_name}>
              <div className="stack-layer-side">
                <span className="mono">{String(index + 1).padStart(2, "0")}</span>
                <span className="stack-layer-line" aria-hidden="true" />
              </div>
              <div className="stack-layer-body">
                <div className="stack-layer-head">
                  <div>
                    <p className="eyebrow">{layer.layer_name}</p>
                    <p className="stack-layer-role">{layer.role}</p>
                  </div>
                  <span className="mono muted">CHOOSE ONE</span>
                </div>

                <div className="stack-choice-row">
                  {choices.map((entry) =>
                    entry ? (
                      <button
                        type="button"
                        key={entry.id}
                        className={`stack-choice${selected?.id === entry.id ? " is-selected" : ""}`}
                        onClick={() =>
                          setSelections((current) => ({ ...current, [layer.layer_name]: entry.id }))
                        }
                        aria-pressed={selected?.id === entry.id}
                      >
                        <span className="stack-choice-name">{entry.name}</span>
                        <span className="mono">{PRICING_LABEL[entry.pricing]}</span>
                        {entry.id === layer.primary_id ? <span className="stack-primary-flag">PRIMARY</span> : null}
                      </button>
                    ) : null
                  )}
                </div>

                {selected ? (
                  <div className="stack-selected">
                    <div className="stack-selected-copy">
                      <p>{selected.one_liner}</p>
                      <p className="mono muted">
                        {formatStars(selected.github_stars)} stars · {selected.license ?? "license n/a"} ·{" "}
                        {layer.connection_note}
                      </p>
                    </div>
                    <Link to={`/tool/${selected.id}`} className="button button-outline button-small">
                      Read entry <ArrowUpRight size={13} aria-hidden="true" />
                    </Link>
                  </div>
                ) : primary ? (
                  <p className="muted">Primary: {primary.name}</p>
                ) : null}
              </div>
            </div>
          );
        })}
      </section>

      <section className="container stack-outro section">
        <Sparkles size={20} aria-hidden="true" />
        <h2>
          The seams are the product.
          <br />
          <em>Everything else is a shopping list.</em>
        </h2>
        <p>
          This blueprint is a starting point, not a religion. Swap layers, drop what you do not need, and read the
          entry for anything unfamiliar before wiring it into production.
        </p>
        <div className="stack-outro-actions">
          <Link to="/stacks" className="button button-outline">
            Try another goal <ArrowRight size={15} aria-hidden="true" />
          </Link>
          <Link to="/collections" className="button button-ghost">
            Browse collections
          </Link>
        </div>
      </section>
    </>
  );
}

export function StackPage() {
  const { id } = useParams();
  const stack = getStack(id);
  usePageMeta(
    stack ? `${stack.title} — a complete stack — Awesome Atlas` : "Stack not found — Awesome Atlas",
    stack?.goal
  );

  if (!stack) {
    return (
      <div className="container not-found">
        <p className="eyebrow">404 / No blueprint</p>
        <h1>That stack is not in the atlas.</h1>
        <Link to="/stacks" className="button button-signal">
          Browse blueprints <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
    );
  }

  return (
    <div className="page">
      <StackBuilder stack={stack} />
    </div>
  );
}
