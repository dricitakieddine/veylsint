import { useState } from "react";
import { Upload, Image, Link, AlertCircle, CheckCircle } from "lucide-react";
import {
  inspectImage,
  compareImages,
  type ImageHashes,
  type ImageInspectResult,
  type ImageCompareResult,
} from "../../lib/api";

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export function ImageInvestigation() {
  const [fileA, setFileA] = useState<File | null>(null);
  const [fileB, setFileB] = useState<File | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [inspectResult, setInspectResult] = useState<ImageInspectResult | null>(null);
  const [compareResult, setCompareResult] = useState<ImageCompareResult | null>(null);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [compareError, setCompareError] = useState<string | null>(null);

  function handleFile(input: HTMLInputElement, slot: "a" | "b") {
    const file = input.files?.[0] ?? null;
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) {
      slot === "a" ? setInspectError("Unsupported file type.") : setCompareError("Unsupported file type.");
      return;
    }
    if (slot === "a") {
      setFileA(file);
      setInspectResult(null);
      setInspectError(null);
    } else {
      setFileB(file);
      setCompareResult(null);
      setCompareError(null);
    }
  }

  async function handleInspect() {
    if (!fileA) return;
    setInspecting(true);
    setInspectError(null);
    try {
      const result = await inspectImage(fileA);
      setInspectResult(result);
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : "Inspection failed.");
    } finally {
      setInspecting(false);
    }
  }

  async function handleCompare() {
    if (!fileA || !fileB) return;
    setComparing(true);
    setCompareError(null);
    try {
      const result = await compareImages(fileA, fileB);
      setCompareResult(result);
    } catch (err) {
      setCompareError(err instanceof Error ? err.message : "Comparison failed.");
    } finally {
      setComparing(false);
    }
  }

  function clearSlot(slot: "a" | "b") {
    if (slot === "a") {
      setFileA(null);
      setInspectResult(null);
      setInspectError(null);
    } else {
      setFileB(null);
      setCompareResult(null);
      setCompareError(null);
    }
  }

  return (
    <section className="image-investigation section">
      <div className="container">
        <div className="image-investigation-heading">
          <p className="eyebrow">04 / Image investigation</p>
          <h2 className="section-title">Verify an image <em>honestly.</em></h2>
          <p className="image-investigation-note">
            Upload an image to compute its SHA-256 fingerprint and perceptual
            hashes. Results are local-hash only. VEYLSINT does <strong>not</strong>
            automate reverse-image search — external services are linked for your
            <em>manual</em> verification.
          </p>
        </div>

        <div className="image-investigation-grid">
          <div className="image-upload-card">
            <h3>Single image</h3>
            <label className="image-dropzone" aria-label="Drop or select an image">
              <Upload size={24} aria-hidden="true" />
              <p>Drop an image or click to select</p>
              <span className="mono muted">JPEG · PNG · WebP · GIF</span>
              <input type="file" accept={ACCEPTED_TYPES.join(",")} onChange={(e) => handleFile(e.currentTarget, "a")} aria-hidden="true" />
            </label>
            {fileA && (
              <div className="image-selected">
                <span className="mono muted">{fileA.name}</span>
                <span className="mono muted">({(fileA.size / 1024).toFixed(1)} KB)</span>
                <button type="button" onClick={() => clearSlot("a")} className="button button-outline">Remove</button>
              </div>
            )}
            <button type="button" disabled={!fileA || inspecting} onClick={handleInspect} className="button">
              {inspecting ? "Inspecting…" : "Inspect image"}
            </button>
            {inspectError && <div className="image-error"><AlertCircle size={16} aria-hidden="true" /> {inspectError}</div>}
            {inspectResult && (
              <InspectResultCard result={inspectResult} />
            )}
          </div>

          <div className="image-duplicate-card">
            <h3>Compare two images</h3>
            <p className="mono muted small">Checks whether two files are byte-identical (SHA-256) or visually similar (perceptual hash).</p>
            <div className="image-pair">
              <div className="image-slot">
                <label className="image-dropzone small" aria-label="Drop or select image A">
                  <Upload size={20} aria-hidden="true" />
                  <p>Image A</p>
                  <input type="file" accept={ACCEPTED_TYPES.join(",")} onChange={(e) => handleFile(e.currentTarget, "a")} aria-hidden="true" />
                </label>
                {fileA && (
                  <div className="image-selected">
                    <span className="mono muted">{fileA.name}</span>
                    <button type="button" onClick={() => clearSlot("a")} className="button button-outline ghost">×</button>
                  </div>
                )}
              </div>
              <div className="image-slot">
                <label className="image-dropzone small" aria-label="Drop or select image B">
                  <Upload size={20} aria-hidden="true" />
                  <p>Image B</p>
                  <input type="file" accept={ACCEPTED_TYPES.join(",")} onChange={(e) => handleFile(e.currentTarget, "b")} aria-hidden="true" />
                </label>
                {fileB && (
                  <div className="image-selected">
                    <span className="mono muted">{fileB.name}</span>
                    <button type="button" onClick={() => clearSlot("b")} className="button button-outline ghost">×</button>
                  </div>
                )}
              </div>
            </div>
            <button type="button" disabled={!fileA || !fileB || comparing} onClick={handleCompare} className="button">
              {comparing ? "Comparing…" : "Compare images"}
            </button>
            {compareError && <div className="image-error"><AlertCircle size={16} aria-hidden="true" /> {compareError}</div>}
            {compareResult && <CompareResultCard result={compareResult} />}
          </div>
        </div>

        <aside className="image-provenance">
          <h4>How to verify externally</h4>
          <p className="mono muted">
            Open one of these services and upload the image yourself. VEYLSINT
            never contacts them automatically — that would be dishonest.
          </p>
          <ul className="image-links">
            <li><a href="https://www.google.com/searchbyimage/upload" target="_blank" rel="noopener noreferrer">Google Images (search by image)</a></li>
            <li><a href="https://tineye.com/" target="_blank" rel="noopener noreferrer">TinEye reverse image search</a></li>
            <li><a href="https://yandex.com/images/" target="_blank" rel="noopener noreferrer">Yandex Images</a></li>
          </ul>
        </aside>
      </div>
    </section>
  );
}

function InspectResultCard({ result }: { result: ImageInspectResult }) {
  const h = result.hashes;
  return (
    <div className="image-result-card">
      <div className="result-header"><CheckCircle size={16} aria-hidden="true" /> Inspection complete</div>
      <dl className="image-hashes">
        <dt>SHA-256</dt>
        <dd className="mono break-all">{h.sha256}</dd>
        <dt>Perceptual hash (pHash)</dt>
        <dd className="mono break-all">{h.phash}</dd>
        <dt>Average hash</dt>
        <dd className="mono break-all">{h.average_hash}</dd>
        <dt>Difference hash</dt>
        <dd className="mono break-all">{h.dhash}</dd>
        <dt>Dimensions</dt>
        <dd className="mono">{h.width} × {h.height}</dd>
        <dt>Format</dt>
        <dd className="mono">{h.format}</dd>
      </dl>
      <p className="mono muted small">
        Duplicate of: <strong>{result.duplicate_of ?? "none found locally"}</strong>
      </p>
      <div className="image-provenance-label">
        <strong>Provenance:</strong> user upload · local hashing only ·
        automated external lookup:{" "}
        <span className="mono muted">{String(result.provenance.automated_external_lookup)}</span>
      </div>
    </div>
  );
}

function CompareResultCard({ result }: { result: ImageCompareResult }) {
  return (
    <div className="image-result-card">
      <div className="result-header"><CheckCircle size={16} aria-hidden="true" /> Comparison complete</div>
      <dl className="image-hashes">
        <dt>Identical SHA-256</dt>
        <dd className="mono">{String(result.identical_sha256)}</dd>
        <dt>Similar pHash</dt>
        <dd className="mono">{String(result.similar_phash)}</dd>
        <dt>Likely duplicate</dt>
        <dd className="mono">{String(result.likely_duplicate)}</dd>
      </dl>
      <div className="image-provenance-label">
        <strong>Method:</strong> local hash comparison only · automated external lookup:{" "}
        <span className="mono muted">{String(result.provenance.automated_external_lookup)}</span>
      </div>
    </div>
  );
}
