"""Face detection API endpoints using OpenCV Haar cascades.

Local-only inference — no external API keys, no network calls, no model
downloads, no identity matching. Faces are detected and bounding boxes /
crops returned; no embeddings are ever computed or stored.
"""

from __future__ import annotations

import base64
import io
import os
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from fastapi import APIRouter, File, HTTPException, UploadFile

router = APIRouter(prefix="/api/face", tags=["face"])

MAX_IMAGE_BYTES = 16 * 1024 * 1024  # 16 MB cap
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}

_lazy_cascade: cv2.CascadeClassifier | None = None


def _get_cascade() -> cv2.CascadeClassifier:
    """Lazy-load the OpenCV frontal-face Haar cascade (bundled, local only)."""
    global _lazy_cascade
    if _lazy_cascade is not None:
        return _lazy_cascade
    cascade_path = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
    cascade = cv2.CascadeClassifier(cascade_path)
    if cascade.empty():
        raise HTTPException(
            status_code=503,
            detail="face detection model unavailable",
        )
    _lazy_cascade = cascade
    return cascade


def _validate_upload(file: UploadFile) -> None:
    if not file.filename:
        raise HTTPException(status_code=400, detail="no filename provided")
    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"unsupported file type '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )


@router.post("/detect")
async def detect_faces(file: UploadFile = File(...)) -> dict[str, Any]:
    """Detect faces in an uploaded image.

    Returns face count, bounding boxes, per-face confidence, and temporary
    crop preview data URLs. Does not compute embeddings or perform any
    identity matching.
    """
    _validate_upload(file)
    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="empty upload")
    if len(contents) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="file too large")

    try:
        nparr = np.frombuffer(contents, np.uint8)
        image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if image is None:
            raise ValueError("could not decode image")
        h, w = image.shape[:2]
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"invalid image: {exc}") from exc

    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    # Equalize histogram for more stable detection across lighting.
    gray = cv2.equalizeHist(gray)

    cascade = _get_cascade()
    rects = cascade.detectMultiScale(
        gray,
        scaleFactor=1.1,
        minNeighbors=5,
        minSize=(30, 30),
        flags=cv2.CASCADE_SCALE_IMAGE,
    )

    faces: list[dict[str, Any]] = []
    for (x, y, xw, yh) in rects:
        xmin = int(x)
        ymin = int(y)
        xmax = min(w, int(x + xw))
        ymax = min(h, int(y + yh))
        # Haar cascades do not emit per-box confidence; report a heuristic
        # derived from face size relative to frame (larger = more confident).
        face_area = (xmax - xmin) * (ymax - ymin)
        frame_area = w * h
        confidence = min(0.99, max(0.5, face_area / frame_area * 5.0))
        faces.append({
            "confidence": round(float(confidence), 4),
            "bbox": [xmin, ymin, xmax, ymax],
            "bbox_relative": [
                round(xmin / w, 4),
                round(ymin / h, 4),
                round(xmax / w, 4),
                round(ymax / h, 4),
            ],
            "keypoints": [],
        })

    # Generate temporary crop previews (base64 data URLs) for each face
    crops: list[dict[str, Any]] = []
    for i, face in enumerate(faces):
        xmin, ymin, xmax, ymax = face["bbox"]
        pad = max(1, int((xmax - xmin) * 0.25))  # 25% padding around face
        cx = max(0, xmin - pad)
        cy = max(0, ymin - pad)
        cw = min(w, xmax + pad) - cx
        ch = min(h, ymax + pad) - cy
        crop = image[cy : cy + ch, cx : cx + cw]
        ok, buf = cv2.imencode(".jpg", crop, [int(cv2.IMWRITE_JPEG_QUALITY), 85])
        if ok:
            data_url = "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("ascii")
            crops.append({
                "face_index": i,
                "bbox": face["bbox"],
                "size": [cw, ch],
                "preview_data_url": data_url,
            })

    # Quality metrics (blur via Laplacian variance, brightness via mean intensity)
    blur_score = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    brightness = float(gray.mean())
    quality_notes: list[str] = []
    if blur_score < 50:
        quality_notes.append("image may be blurry")
    if brightness < 40:
        quality_notes.append("low lighting detected")
    elif brightness > 210:
        quality_notes.append("overexposed / bright lighting detected")

    return {
        "ok": True,
        "file": {
            "name": file.filename,
            "size_bytes": len(contents),
            "width": w,
            "height": h,
        },
        "face_count": len(faces),
        "faces": faces,
        "crops": crops,
        "quality": {
            "blur_score": round(blur_score, 2),
            "brightness": round(brightness, 2),
            "notes": quality_notes or ["acceptable quality"],
        },
        "provenance": {
            "model": "opencv_haarcascade_frontalface_default",
            "local_inference": True,
            "external_api": False,
            "embeddings_computed": False,
        },
    }


@router.post("/detect/safe")
async def detect_faces_safe(file: UploadFile = File(...)) -> dict[str, Any]:
    """Same as /detect but never raises HTTPException — returns a safe shape
    even for invalid input. Useful for frontend graceful degradation."""
    try:
        return await detect_faces(file)
    except HTTPException as exc:
        return {
            "ok": False,
            "error": exc.detail,
            "face_count": 0,
            "faces": [],
            "crops": [],
            "quality": {"blur_score": 0, "brightness": 0, "notes": ["analysis unavailable"]},
            "provenance": {
                "model": "opencv_haarcascade_frontalface_default",
                "local_inference": True,
                "external_api": False,
                "embeddings_computed": False,
            },
        }
