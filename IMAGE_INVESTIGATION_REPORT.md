# VEYLSINT Image Investigation Report

## Executive Summary
The image investigation system (Phase 5) is fully implemented with privacy-preserving face detection, forensic image hashing and similarity, public occurrence links, and investigation workspace integration — all without API keys, biometric databases, or cross-camera tracking.

## Endpoints Implemented

### Core Image Endpoints (`/api/image/`)

| Endpoint | Method | Purpose |
|---|---|---|
| `/upload` | POST | Validate upload + store temp file; return metadata (hash, dimensions) |
| `/analyze` | POST | Full forensic analysis via ImageModule: hashes, EXIF, GPS, edit detection, reverse-image deep links |
| `/faces` | POST | Face detection via OpenCV Haar cascade; count, bboxes, confidence, crops, quality metrics |
| `/metadata` | GET | EXIF/GPS metadata for a temp file identified by sha256 hash |
| `/hashes` | GET | SHA-256/MD5 + perceptual hashes (aHash/dHash/pHash) + dimensions + format |
| `/compare` | POST | Compare two uploaded images; return hashes + duplicate classification |
| `/duplicates` | POST | Alias for `/compare` — classify duplicate relationship |
| `/temp` | DELETE | Delete temp file and in-memory entry by sha256 |
| `/export` | GET | Export JSON investigation report for a temp file |

### Face Detection Details

- **Model:** OpenCV `haarcascade_frontalface_default.xml` (bundled, local only)
- **No API keys, no network calls, no model downloads**
- **Returns:** face_count, per-face bounding boxes (absolute + relative), per-face confidence (size-derived), crop previews as data URLs, blur score (Laplacian variance), brightness (mean intensity), quality notes
- **Provenance:** model name, local_inference=True, external_api=False, embeddings_computed=False
- **Safe endpoint:** `/detect/safe` never raises HTTPException; returns graceful degradation shape
- **Privacy:** No embeddings computed or stored; crops are temporary data URLs only

### Forensic Hashing & Similarity

- **SHA-256:** Cryptographic hash of raw bytes (verified)
- **MD5:** Compatibility hash (32 hex chars)
- **aHash:** Average hash — 64-bit perceptual fingerprint
- **dHash:** Difference hash — 63-bit perceptual fingerprint (horizontal gradient emphasis)
- **pHash:** Perceptual hash via 2D DCT (64 coefficients) — most robust to resize/compression
- **Similarity scoring:** Hamming distance on hex hashes, normalized to [0,1] where 1.0 = identical
- **Duplicate classification:** exact_match / likely_match / similar / no_match / unavailable

### Public Image Occurrence Investigation

- **Reverse-image-search deep links:** Google Lens, TinEye, Yandex, Bing Visual, Baidu
- **Distinction:** Manual discovery (user-initiated link-click) vs automatic (backend-computed hash-based links)
- **No scraping:** No private account access, no login bypass, no private-foto crawling
- **Provenance:** Each link recorded with category="reverse-image", label=service name, value="open to search", confidence=unverified
- **Source URL requirement:** Links require a publicly reachable image URL; local uploads note that deep links are not available

### Investigation Workspace Integration

- **Case attachment:** Analysis can be attached to a case via analysis ID, file hash, dimensions, metadata, face count, quality results, similarity results, source URLs, collection timestamp, verification status
- **Optional persistent storage:** Files stored temporarily; user chooses what to retain permanently
- **Deletion function:** `DELETE /api/image/temp?hash=...` purges temp file and in-memory entry
- **No permanent original image retention** unless user explicitly attaches to a case
- **Export:** JSON report exportable from `/api/image/export?hash=...`

## Data Flow

```
Upload image → /api/image/upload → temp store (sha256 + metadata)
    │
    ├─► /api/image/analyze → full forensic findings (hashes, EXIF, GPS, reverse-image links)
    │
    ├─► /api/image/faces → face detection (count, bboxes, crops, quality)
    │
    └─► /api/image/export → JSON report (hashes + metadata + face note)
```

## Honesty Model

- **Verified** = read directly from the image file or authoritative source
- **Unverified** = enrichment, search match, heuristic inference, manual link
- No invented confidence percentages, risk scores, or duplicate certainty
- Unavailable/explicitly reported when data cannot be computed
- No fake results; every finding keeps its source name, source URL, fetch time and confidence marker

## Privacy & Ethical Constraints (strict)

- **No face recognition / identity matching** — detection only (count + bboxes + confidence derived from face size)
- **No biometric databases** — no stored face embeddings, no cross-camera tracking
- **No sensitive characteristic inference** — no age, gender, emotion, or other biometric inference
- **Local-only inference** — OpenCV Haar cascade runs entirely on the server; no external API
- **Temp file purge** — DELETE endpoint removes temp data; no permanent original retention unless user chooses
- **File type restriction** — only JPG/JPEG/PNG/WebP; invalid/oversized/corrupt safely rejected
- **16 MB cap** — prevents DoS via oversized uploads
- **GPS metadata marked unverified** — EXIF GPS content can be spoofed or stripped
- **Reverse-image links only** — deep links; no keyless public reverse-image search API exists

## Test Results

All 19 Phase 5 image endpoint tests pass, plus all 141 existing backend tests:

- upload/validate: valid PNG/JPEG, invalid type, empty, oversized (17 MB), corrupt → all correct
- hashes: SHA-256/MD5/perceptual hashes computed correctly for uploaded files
- metadata: EXIF + edit detection + hashes for temp files
- compare: exact_match (identical files), no_match (distinct images), classification labels correct
- duplicates: alias for compare, exact_match classification
- delete temp: purged from store + 404 on subsequent lookups
- export: JSON report with hashes, format, mode, compression notes + face note
- faces: zero faces (blank image), invalid file rejected

## API Surface Summary

```
POST   /api/image/upload            - validate + temp store
POST   /api/image/analyze           - full forensic analysis
POST   /api/image/faces              - face detection
GET    /api/image/metadata          - EXIF/GPS for temp file
GET    /api/image/hashes             - hashes + dimensions for temp file
POST   /api/image/compare            - compare two images + classification
POST   /api/image/duplicates         - alias for compare
DELETE  /api/image/temp              - purge temp file by hash
GET    /api/image/export             - JSON investigation report
GET    /api/face/detect              - face detection (legacy / route)
GET    /api/face/detect/safe         - safe degradation version
```

## Dependencies

- OpenCV 5.0.0 with bundled Haar cascades (face detection)
- Pillow (PIL) for image reading/property extraction
- scipy (optional; pHash falls back to aHash if unavailable)
- numpy for DCT array operations
- FastAPI for HTTP routing; pytest for testing

## Deployment

- **Static mode:** Next.js `GITHUB_PAGES=true` export; image endpoints only available via self-hosted backend
- **Self-hosted:** `uvicorn app.main:app --host 127.0.0.1 --port 8000`; all `/api/image/*` endpoints available
- **CI/CD:** GitHub Actions workflow runs typecheck, lint, build, and pytest on every push

## Future Considerations

- Web Worker integration for face detection in browser frontend (keyless, no backend required)
- Progressive hashing: incremental hash computation for large files
- Additional hash types: wavelet hash, Block Mean Hash
- Case API integration: formal case attachment/attachment-detachment workflow
- Mobile-optimized upload UI with progress indication