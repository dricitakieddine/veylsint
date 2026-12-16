"""Image investigation endpoints (Phase 5).

Endpoints:
  POST /api/image/upload        - validate + store temp upload, return metadata
  POST /api/image/analyze       - full forensic analysis via image module
  POST /api/image/faces         - face detection (OpenCV Haar cascade, local only)
  GET  /api/image/metadata      - EXIF/GPS metadata for a temp file
  GET  /api/image/hashes        - SHA-256/MD5 + perceptual hashes for a temp file
  POST /api/image/compare       - compare two uploaded images
  POST /api/image/duplicates    - classify relationship between two image analyses
  DELETE /api/image/temp        - delete temp data for a file hash
  GET  /api/image/export        - export investigation report (JSON)

Local-only face detection: no API keys, no network calls, no embeddings,
no biometric identity matching.
"""
from __future__ import annotations

import hashlib
import io
import json
import os
import tempfile
from pathlib import Path
from typing import Any

from datetime import datetime, timezone

from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi import Query
from PIL import Image
import cv2
import numpy as np

from app.core.module import Selector
from app.core.runner import get_runner
from app.core import state

router = APIRouter(prefix="/api/image", tags=["image"])

MAX_IMAGE_BYTES = 16 * 1024 * 1024  # 16 MB cap
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}

# In-memory temp store: sha256 -> {path, filename, size, content_type}
# Temp files are cleaned up on DELETE /api/image/temp and never retained
# permanently unless the user explicitly attaches them to a case.
_temp_store: dict[str, dict[str, Any]] = {}


def _validate_upload(file: UploadFile) -> None:
    if not file.filename:
        raise HTTPException(status_code=400, detail="no filename provided")
    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"unsupported file type '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )


def _store_temp(path: str, filename: str, size: int, content_type: str | None) -> str:
    data = Path(path).read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    _temp_store[digest] = {
        "path": path,
        "filename": filename,
        "size": size,
        "content_type": content_type,
        "sha256": digest,
    }
    return digest


@router.post("/upload")
async def upload_validate(file: UploadFile = File(...)) -> dict[str, Any]:
    """Validate an upload and store it temporarily. Returns file metadata + sha256.

    The file is kept in a temp location; call DELETE /api/image/temp?hash=...
    to remove it. Nothing is retained permanently unless attached to a case.
    """
    _validate_upload(file)
    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="empty upload")
    if len(contents) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="file too large")

    suffix = Path(file.filename or "upload").suffix or ".bin"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        tmp.write(contents)
        tmp_path = tmp.name

    digest = _store_temp(tmp_path, file.filename, len(contents), file.content_type)

    # Decode for dimensions; reject undecodable/corrupt images.
    try:
        nparr = np.frombuffer(contents, np.uint8)
        image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if image is None:
            raise ValueError("could not decode image")
        h, w = image.shape[:2]
    except Exception:
        # cleanup temp file before rejecting
        try:
            Path(tmp_path).unlink(missing_ok=True)
        except OSError:
            pass
        _temp_store.pop(digest, None)
        raise HTTPException(status_code=400, detail="invalid or corrupt image") from None

    return {
        "ok": True,
        "hash": digest,
        "file": {
            "name": file.filename,
            "size_bytes": len(contents),
            "content_type": file.content_type,
            "width": w,
            "height": h,
        },
        "note": (
            "Stored temporarily. Use DELETE /api/image/temp?hash=<hash> to "
            "remove. Nothing is retained permanently unless attached to a case."
        ),
    }


@router.post("/analyze")
async def analyze_upload(file: UploadFile = File(...)) -> dict:
    """Full forensic analysis of an uploaded image via the image module.

    Returns SHA-256/MD5, aHash/dHash/pHash, dimensions, format, EXIF, GPS,
    edit-detection heuristic, and reverse-image deep links.
    """
    module = state.registry.get("image")
    if module is None:
        raise HTTPException(status_code=500, detail="image module unavailable")

    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="empty upload")
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="file too large")

    suffix = Path(file.filename or "upload").suffix or ".bin"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        tmp.write(data)
        tmp_path = tmp.name

    try:
        selector = Selector(type="image", value=tmp_path)
        result = await get_runner().run_module(module, selector)
        return {
            "filename": file.filename,
            "findings": [f.to_dict() for f in result.findings],
            "status": result.status,
            "count": len(result.findings),
        }
    finally:
        try:
            Path(tmp_path).unlink(missing_ok=True)
        except OSError:
            pass


@router.post("/faces")
async def faces_upload(file: UploadFile = File(...)) -> dict[str, Any]:
    """Detect faces in an uploaded image (local OpenCV Haar cascade).

    Returns face count, bounding boxes, per-face confidence, crop previews,
    quality metrics, and provenance. No embeddings are computed or stored.
    """
    from app.routes.face import detect_faces  # local import to avoid circularity
    return await detect_faces(file)


@router.get("/metadata")
async def metadata(hash: str = Query(...)) -> dict[str, Any]:
    """EXIF/GPS metadata for a previously uploaded temp file (identified by sha256)."""
    entry = _temp_store.get(hash)
    if not entry:
        raise HTTPException(status_code=404, detail="temp file not found or expired")
    path = entry["path"]
    try:
        img = Image.open(path)
        img.load()
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"unable to read image: {exc}") from exc

    from app.modules.image import (
        ImageModule,
        _average_hash,
        _difference_hash,
        _looks_recompressed,
        _perceptual_hash,
        compression_info,
    )
    from app.core.module import Module

    # Build a throwaway module instance solely to reuse the `finding` helper
    # and the `_exif` EXIF extraction method.
    tmp = ImageModule()
    findings = tmp._exif(img, None)

    edit = _looks_recompressed(img)
    comp = compression_info(img)
    return {
        "ok": True,
        "hash": hash,
        "file": entry,
        "format": comp["format"],
        "mode": comp["mode"],
        "size": comp["size"],
        "compression_notes": comp.get("notes", []),
        "hashes": {
            "sha256": hashlib.sha256(Path(path).read_bytes()).hexdigest(),
            "md5": hashlib.md5(Path(path).read_bytes()).hexdigest(),
            "phash": _perceptual_hash(img),
            "average_hash": _average_hash(img),
            "dhash": _difference_hash(img),
        },
        "findings": [f.to_dict() for f in findings],
        "edit_detection": {
            "suspected": edit["suspected"],
            "notes": edit["notes"],
        },
    }


@router.get("/hashes")
async def hashes(hash: str = Query(...)) -> dict[str, Any]:
    """SHA-256/MD5 + perceptual hashes for a previously uploaded temp file."""
    entry = _temp_store.get(hash)
    if not entry:
        raise HTTPException(status_code=404, detail="temp file not found or expired")
    path = entry["path"]
    data = Path(path).read_bytes()
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"unable to read image: {exc}") from exc

    from app.modules.image import _average_hash, _difference_hash, _perceptual_hash

    md5 = hashlib.md5(data).hexdigest()
    sha256 = hashlib.sha256(data).hexdigest()
    return {
        "ok": True,
        "hash": sha256,
        "md5": md5,
        "size_bytes": len(data),
        "phash": _perceptual_hash(img),
        "average_hash": _average_hash(img),
        "dhash": _difference_hash(img),
        "width": img.size[0],
        "height": img.size[1],
        "format": img.format or "unknown",
        "mode": img.mode,
    }


@router.post("/compare")
async def compare_images(file_a: UploadFile = File(...), file_b: UploadFile = File(...)) -> dict[str, Any]:
    """Compare two uploaded images. Returns hashes for both + duplicate classification."""
    results = []
    for file in (file_a, file_b):
        _validate_upload(file)
        contents = await file.read()
        if not contents:
            raise HTTPException(status_code=400, detail=f"empty upload: {file.filename}")
        if len(contents) > MAX_IMAGE_BYTES:
            raise HTTPException(status_code=413, detail=f"file too large: {file.filename}")
        try:
            img = Image.open(io.BytesIO(contents))
            img.load()
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"unable to read {file.filename}: {exc}") from exc

        from app.modules.image import _average_hash, _difference_hash, _perceptual_hash
        results.append({
            "filename": file.filename,
            "size_bytes": len(contents),
            "sha256": hashlib.sha256(contents).hexdigest(),
            "md5": hashlib.md5(contents).hexdigest(),
            "phash": _perceptual_hash(img),
            "average_hash": _average_hash(img),
            "dhash": _difference_hash(img),
            "width": img.size[0],
            "height": img.size[1],
            "format": img.format or "unknown",
        })

    from app.modules.image import classify_duplicate
    classification = classify_duplicate(
        sha256_a=results[0]["sha256"], sha256_b=results[1]["sha256"],
        phash_a=results[0]["phash"], phash_b=results[1]["phash"],
        ahash_a=results[0]["average_hash"], ahash_b=results[1]["average_hash"],
    )

    return {
        "ok": True,
        "image_a": results[0],
        "image_b": results[1],
        "classification": classification,
    }


@router.post("/duplicates")
async def duplicates(file_a: UploadFile = File(...), file_b: UploadFile = File(...)) -> dict[str, Any]:
    """Classify the duplicate relationship between two images (alias for compare)."""
    return await compare_images(file_a, file_b)


@router.delete("/temp")
async def delete_temp(hash: str = Query(...)) -> dict[str, Any]:
    """Delete a temp file and its in-memory entry (identified by sha256)."""
    entry = _temp_store.pop(hash, None)
    if not entry:
        raise HTTPException(status_code=404, detail="temp file not found")
    path = entry.get("path")
    if path:
        try:
            Path(path).unlink(missing_ok=True)
        except OSError:
            pass
    return {"ok": True, "hash": hash, "deleted": True}


@router.get("/export")
async def export(hash: str = Query(...)) -> dict[str, Any]:
    """Export a JSON investigation report for a temp file (hashes + metadata + faces)."""
    entry = _temp_store.get(hash)
    if not entry:
        raise HTTPException(status_code=404, detail="temp file not found or expired")
    path = entry["path"]
    data = Path(path).read_bytes()

    report: dict[str, Any] = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "tool": "VEYLSINT Image Investigation",
        "hash": hash,
        "file": entry,
    }

    # hashes
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
        from app.modules.image import _average_hash, _difference_hash, _perceptual_hash, compression_info
        report["hashes"] = {
            "sha256": hashlib.sha256(data).hexdigest(),
            "md5": hashlib.md5(data).hexdigest(),
            "phash": _perceptual_hash(img),
            "average_hash": _average_hash(img),
            "dhash": _difference_hash(img),
            "width": img.size[0],
            "height": img.size[1],
            "format": img.format or "unknown",
            "mode": img.mode,
        }
        report["compression"] = compression_info(img)
    except Exception as exc:  # noqa: BLE001
        report["hashes"] = {"error": f"unable to compute hashes: {exc}"}

    # faces (note: run face detection directly via POST /api/image/faces;
    # this export references the same hash so the client can re-submit)
    report["faces"] = {
        "note": "Run POST /api/image/faces with the same uploaded file to obtain face detection results.",
        "hash": hash,
    }

    return {"ok": True, "report": report}
