import { useMemo, useState, type FormEvent } from "react";
import { ArrowUpRight, Check, Copy, Github, Send } from "lucide-react";
import { CATEGORIES } from "../lib/data";
import { copyText, usePageMeta, useToast } from "../lib/hooks";

const REPO = (import.meta.env.VITE_GITHUB_REPO as string | undefined) || "awesome-atlas/awesome-atlas";

interface FormState {
  name: string;
  url: string;
  category: string;
  pricing: string;
  oneLiner: string;
  why: string;
  source: string;
}

const EMPTY: FormState = {
  name: "",
  url: "",
  category: "",
  pricing: "open_source",
  oneLiner: "",
  why: "",
  source: "",
};

export function SubmitPage() {
  const [form, setForm] = useState<FormState>(EMPTY);
  const [touched, setTouched] = useState(false);
  const { toast } = useToast();
  usePageMeta(
    "Submit a tool — Awesome Atlas",
    "Suggest a tool for the atlas. Every submission is reviewed against the same inclusion bar and opens as a pre-filled GitHub issue."
  );

  const errors = useMemo(() => {
    const next: Partial<Record<keyof FormState, string>> = {};
    if (form.name.trim().length < 2) next.name = "Give the tool its real name.";
    try {
      const url = new URL(form.url);
      if (!["http:", "https:"].includes(url.protocol)) next.url = "Use an http or https URL.";
    } catch {
      next.url = "A working official URL is required.";
    }
    if (!form.category) next.category = "Choose the closest category.";
    if (form.oneLiner.trim().length < 20) next.oneLiner = "At least 20 characters, in plain English.";
    if (form.why.trim().length < 30) next.why = "Tell us what makes it genuinely different (30+ characters).";
    return next;
  }, [form]);

  const valid = Object.keys(errors).length === 0;

  function issueBody(): string {
    return [
      "## Tool submission",
      "",
      `**Name:** ${form.name || "—"}`,
      `**Official URL:** ${form.url || "—"}`,
      `**Category:** ${form.category || "—"}`,
      `**Pricing:** ${form.pricing}`,
      `**Source:** ${form.source || "—"}`,
      "",
      "### One-liner",
      form.oneLiner || "—",
      "",
      "### Why it deserves a coordinate",
      form.why || "—",
      "",
      "---",
      "",
      "- [ ] I have checked that this is the official URL and that the tool is currently available.",
      "- [ ] I have read the [inclusion bar](https://github.com/awesome-atlas/awesome-atlas#inclusion-bar).",
      "- [ ] I am not the maintainer, or I have disclosed that I am below.",
      "",
      "_Submitted through Awesome Atlas._",
    ].join("\n");
  }

  function issueUrl(): string {
    const title = `[Tool] ${form.name || "New submission"}`;
    const params = new URLSearchParams({ title, body: issueBody(), labels: "tool-submission" });
    return `https://github.com/${REPO}/issues/new?${params.toString()}`;
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (!valid) return;
    window.open(issueUrl(), "_blank", "noopener,noreferrer");
    toast("Opening a pre-filled GitHub issue");
  }

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const fieldError = (key: keyof FormState) => (touched ? errors[key] : undefined);

  return (
    <div className="page">
      <header className="page-hero container submit-hero">
        <p className="eyebrow">Contribute / one good tool</p>
        <h1 className="page-title">
          Send us something
          <br />
          <em>worth mapping.</em>
        </h1>
        <p className="page-deck">
          The atlas gets better through specific, opinionated recommendations. Not “this is cool” — tell us who it is
          for and what it replaces. Every submission is reviewed by a human.
        </p>
      </header>

      <div className="container submit-layout">
        <form className="submit-form" onSubmit={submit} noValidate>
          <div className="form-section-head">
            <span className="mono">01</span>
            <div>
              <h2>The essentials</h2>
              <p>Official links only. No affiliate redirects, no landing-page clones.</p>
            </div>
          </div>

          <div className="form-grid">
            <label className={`field${fieldError("name") ? " has-error" : ""}`}>
              <span>Tool name</span>
              <input
                type="text"
                value={form.name}
                onChange={(event) => set("name", event.target.value)}
                placeholder="e.g. Obsidian"
                autoComplete="off"
              />
              {fieldError("name") ? <small>{fieldError("name")}</small> : null}
            </label>

            <label className={`field${fieldError("url") ? " has-error" : ""}`}>
              <span>Official URL</span>
              <input
                type="url"
                value={form.url}
                onChange={(event) => set("url", event.target.value)}
                placeholder="https://…"
                autoComplete="url"
              />
              {fieldError("url") ? <small>{fieldError("url")}</small> : null}
            </label>

            <label className={`field${fieldError("category") ? " has-error" : ""}`}>
              <span>Closest category</span>
              <select value={form.category} onChange={(event) => set("category", event.target.value)}>
                <option value="">Choose a category</option>
                {CATEGORIES.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
              {fieldError("category") ? <small>{fieldError("category")}</small> : null}
            </label>

            <label className="field">
              <span>Pricing model</span>
              <select value={form.pricing} onChange={(event) => set("pricing", event.target.value)}>
                <option value="open_source">Open source</option>
                <option value="free">Free</option>
                <option value="freemium">Freemium</option>
                <option value="paid">Paid</option>
              </select>
            </label>
          </div>

          <div className="form-section-head">
            <span className="mono">02</span>
            <div>
              <h2>The 30-second test</h2>
              <p>If you cannot explain it plainly, it is not ready for the atlas.</p>
            </div>
          </div>

          <label className={`field field-wide${fieldError("oneLiner") ? " has-error" : ""}`}>
            <span>
              One-liner <em>{form.oneLiner.trim().length}/20 minimum</em>
            </span>
            <input
              type="text"
              value={form.oneLiner}
              onChange={(event) => set("oneLiner", event.target.value)}
              placeholder="What is it, in one sentence a smart friend would understand?"
            />
            {fieldError("oneLiner") ? <small>{fieldError("oneLiner")}</small> : null}
          </label>

          <label className={`field field-wide${fieldError("why") ? " has-error" : ""}`}>
            <span>
              Why it deserves a coordinate <em>{form.why.trim().length}/30 minimum</em>
            </span>
            <textarea
              value={form.why}
              onChange={(event) => set("why", event.target.value)}
              rows={5}
              placeholder="What does it do better than the obvious alternative? Who is it wrong for? Be specific."
            />
            {fieldError("why") ? <small>{fieldError("why")}</small> : null}
          </label>

          <label className="field field-wide">
            <span>Where did you find it? <em>optional</em></span>
            <input
              type="text"
              value={form.source}
              onChange={(event) => set("source", event.target.value)}
              placeholder="A blog post, a friend, r/selfhosted, a very late night…"
            />
          </label>

          <div className="form-submit">
            <button type="submit" className="button button-signal" disabled={!valid && touched}>
              <Github size={16} aria-hidden="true" /> Open pre-filled issue <ArrowUpRight size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="button button-outline"
              onClick={async () => {
                const ok = await copyText(issueBody());
                if (ok) toast("Submission copied as Markdown");
              }}
            >
              <Copy size={15} aria-hidden="true" /> Copy as Markdown
            </button>
            {!valid && touched ? <p className="form-error">Fix the highlighted fields before submitting.</p> : null}
          </div>

          <details className="issue-preview">
            <summary className="mono">
              <Send size={13} aria-hidden="true" /> Preview the GitHub issue
            </summary>
            <pre>{issueBody()}</pre>
          </details>

          <p className="form-config mono">
            Submissions go to <code>{REPO}</code>. Maintainers can point this at their own repository with{" "}
            <code>VITE_GITHUB_REPO</code>.
          </p>
        </form>

        <aside className="submit-aside">
          <div className="submit-aside-card">
            <p className="eyebrow">The inclusion bar</p>
            <ul className="check-list">
              {[
                "The official URL resolves and the product is available.",
                "It is meaningfully distinct from what is already listed.",
                "Its purpose is explainable without jargon.",
                "Pricing and open-source status are clear.",
                "There is evidence real people use it.",
              ].map((item) => (
                <li key={item}>
                  <Check size={14} aria-hidden="true" /> {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="submit-aside-card">
            <p className="eyebrow">What happens next</p>
            <p>
              Your issue is reviewed against the same bar as every entry. Strong submissions get an entry page,
              alternatives, and a verification pass. Weak ones get a kind no.
            </p>
            <p className="mono muted">Typical review: 5–10 days.</p>
          </div>
          <div className="submit-aside-card submit-aside-warning">
            <p className="eyebrow">Disclose yourself</p>
            <p>
              Built it? Say so in the submission. Self-promotion is not disqualifying; pretending it is not is.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
