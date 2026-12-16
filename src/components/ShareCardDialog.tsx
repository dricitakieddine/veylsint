import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Share2, X } from "lucide-react";
import type { AtlasEntry } from "../types/atlas";
import { formatStars, PRICING_LABEL } from "../lib/format";
import { copyText, useToast } from "../lib/hooks";

function wrapText(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 2
): number {
  const words = text.split(" ");
  let line = "";
  let lines = 0;
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (context.measureText(next).width > maxWidth && line) {
      context.fillText(line, x, y + lines * lineHeight);
      line = word;
      lines++;
      if (lines >= maxLines - 1) break;
    } else {
      line = next;
    }
  }
  if (lines < maxLines) context.fillText(line, x, y + lines * lineHeight);
  return y + lines * lineHeight;
}

function drawCard(canvas: HTMLCanvasElement, entry: AtlasEntry) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const width = 1200;
  const height = 630;
  canvas.width = width;
  canvas.height = height;

  context.fillStyle = "#0c0d0c";
  context.fillRect(0, 0, width, height);

  // Fine map grid.
  context.strokeStyle = "rgba(244,241,232,0.06)";
  context.lineWidth = 1;
  for (let x = 80; x < width; x += 80) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, height);
    context.stroke();
  }
  for (let y = 70; y < height; y += 70) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }

  // Top rule and wordmark.
  context.strokeStyle = "rgba(244,241,232,0.24)";
  context.beginPath();
  context.moveTo(64, 94);
  context.lineTo(1136, 94);
  context.stroke();

  context.fillStyle = "#f4f1e8";
  context.font = '500 20px "JetBrains Mono Variable", monospace';
  context.fillText("AWESOME ATLAS", 64, 66);
  context.fillStyle = "#ff5a36";
  context.fillText("●", 1110, 66);
  context.fillStyle = "rgba(244,241,232,0.55)";
  context.font = '400 16px "JetBrains Mono Variable", monospace';
  context.fillText(entry.category.toUpperCase(), 64, 136);

  // Name.
  context.fillStyle = "#f4f1e8";
  context.font = '400 62px "Newsreader Variable", Georgia, serif';
  let name = entry.name;
  for (let size = 62; size > 38; size -= 2) {
    context.font = `400 ${size}px "Newsreader Variable", Georgia, serif`;
    if (context.measureText(name).width < 1000) break;
  }
  context.fillText(name, 64, 224);

  // One-liner.
  context.fillStyle = "rgba(244,241,232,0.78)";
  context.font = '400 28px "Inter Variable", sans-serif';
  wrapText(context, entry.one_liner, 64, 292, 980, 42, 3);

  // Bottom facts.
  context.strokeStyle = "rgba(244,241,232,0.2)";
  context.beginPath();
  context.moveTo(64, 480);
  context.lineTo(1136, 480);
  context.stroke();

  context.fillStyle = "#f4f1e8";
  context.font = '500 17px "JetBrains Mono Variable", monospace';
  context.fillText(PRICING_LABEL[entry.pricing].toUpperCase(), 64, 526);
  context.fillText(`${formatStars(entry.github_stars).toUpperCase()} STARS`, 260, 526);
  context.fillText(entry.is_open_source ? "OPEN SOURCE" : "PROPRIETARY", 470, 526);
  context.fillStyle = "rgba(244,241,232,0.45)";
  context.font = '400 15px "JetBrains Mono Variable", monospace';
  context.fillText(new URL(entry.url).hostname.replace(/^www\./, ""), 64, 574);
  context.fillStyle = "#ff5a36";
  context.fillText("awesomeatlas.dev", 1010, 574);
}

export function ShareCardDialog({
  entry,
  open,
  onClose,
}: {
  entry: AtlasEntry;
  open: boolean;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dataUrl, setDataUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (cancelled || !canvasRef.current) return;
      drawCard(canvasRef.current, entry);
      setDataUrl(canvasRef.current.toDataURL("image/png"));
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelled = true;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, entry, onClose]);

  if (!open) return null;
  const shareUrl = typeof window !== "undefined" ? window.location.href : entry.url;

  async function download() {
    if (!dataUrl) return;
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `awesome-atlas-${entry.id}.png`;
    link.click();
    toast("Share card downloaded");
  }

  async function shareCard() {
    try {
      if (dataUrl && navigator.share) {
        const blob = await (await fetch(dataUrl)).blob();
        const file = new File([blob], `awesome-atlas-${entry.id}.png`, { type: "image/png" });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ title: `${entry.name} — Awesome Atlas`, text: entry.one_liner, files: [file] });
          return;
        }
        await navigator.share({ title: `${entry.name} — Awesome Atlas`, text: entry.one_liner, url: shareUrl });
        return;
      }
      const ok = await copyText(shareUrl);
      if (ok) {
        setCopied(true);
        toast("Link copied — share it anywhere");
        window.setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      // The native share sheet can be dismissed; that is not an error worth surfacing.
    }
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
      role="presentation"
    >
      <div className="share-dialog" role="dialog" aria-modal="true" aria-labelledby="share-title">
        <div className="share-dialog-head">
          <div>
            <p className="eyebrow">Shareable card</p>
            <h2 id="share-title">{entry.name}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close share dialog">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="share-preview">
          {dataUrl ? <img src={dataUrl} alt={`Shareable card for ${entry.name}: ${entry.one_liner}`} width={1200} height={630} /> : null}
          <canvas ref={canvasRef} aria-hidden="true" style={{ display: "none" }} />
        </div>

        <div className="share-actions">
          <button type="button" className="button button-signal" onClick={shareCard}>
            <Share2 size={15} aria-hidden="true" /> Share
          </button>
          <button type="button" className="button button-outline" onClick={download} disabled={!dataUrl}>
            <Download size={15} aria-hidden="true" /> Download PNG
          </button>
          <button
            type="button"
            className="button button-ghost"
            onClick={async () => {
              const ok = await copyText(shareUrl);
              if (ok) {
                setCopied(true);
                toast("Link copied");
                window.setTimeout(() => setCopied(false), 1800);
              }
            }}
          >
            {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />} Copy link
          </button>
        </div>
        <p className="share-hint mono">1200 × 630 · PNG · generated in your browser</p>
      </div>
    </div>
  );
}
