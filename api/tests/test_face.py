"""Face detection API tests.

Covers:
- valid upload with zero faces (synthetic blank image)
- invalid / unsupported file type rejection
- empty upload rejection
- oversized file rejection (>16 MB)
- corrupt image rejection
- /detect/safe graceful degradation for invalid input
- provenance: local inference, no embeddings computed
"""

from __future__ import annotations

import io

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

# ---------------------------------------------------------------------------
# Helpers: build synthetic test images
# ---------------------------------------------------------------------------


def _make_png(width: int = 400, height: int = 300) -> bytes:
    """Return a valid blank PNG image (no faces)."""
    img = np.full((height, width, 3), 128, dtype=np.uint8)
    ok, buf = cv2.imencode(".png", img)
    assert ok
    return buf.tobytes()


def _upload_bytes(contents: bytes, filename: str = "image.png") -> dict:
    return client.post(
        "/api/face/detect",
        files={"file": (filename, io.BytesIO(contents), "image/png")},
    )


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------


def test_face_detect_blank_image_zero_faces() -> None:
    """A synthetic blank image contains no faces -> face_count 0, ok True."""
    res = _upload_bytes(_make_png(), "blank.png")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["ok"] is True
    assert body["face_count"] == 0
    assert body["faces"] == []
    assert body["crops"] == []
    # provenance confirms local-only inference, no embeddings, no external API
    prov = body["provenance"]
    assert prov["local_inference"] is True
    assert prov["external_api"] is False
    assert prov["embeddings_computed"] is False
    assert prov["model"] == "opencv_haarcascade_frontalface_default"
    assert body["file"]["width"] == 400
    assert body["file"]["height"] == 300
    assert isinstance(body["quality"]["notes"], list)
    assert len(body["quality"]["notes"]) >= 1


def test_face_detect_invalid_file_type_rejected() -> None:
    """Non-image extension should be rejected with 400."""
    res = client.post(
        "/api/face/detect",
        files={"file": ("doc.txt", io.BytesIO(b"hello world"), "text/plain")},
    )
    assert res.status_code == 400, res.text
    assert "unsupported" in res.json()["detail"].lower()


def test_face_detect_empty_upload_rejected() -> None:
    """Empty file body should be rejected with 400."""
    res = client.post(
        "/api/face/detect",
        files={"file": ("empty.png", io.BytesIO(b""), "image/png")},
    )
    assert res.status_code == 400, res.text


def test_face_detect_oversized_rejected() -> None:
    """Files larger than 16 MB should be rejected with 413."""
    big = b"\x00" * (17 * 1024 * 1024)
    res = client.post(
        "/api/face/detect",
        files={"file": ("big.png", io.BytesIO(big), "image/png")},
    )
    assert res.status_code == 413, res.text


def test_face_detect_corrupt_image_rejected() -> None:
    """A corrupt file (valid extension, garbage bytes) should be rejected with 400."""
    res = client.post(
        "/api/face/detect",
        files={"file": ("corrupt.png", io.BytesIO(b"not an image at all"), "image/png")},
    )
    assert res.status_code == 400, res.text


def test_face_detect_safe_endpoint_invalid_input() -> None:
    """/detect/safe never raises HTTPException; returns ok False for invalid input."""
    res = client.post(
        "/api/face/detect/safe",
        files={"file": ("corrupt.png", io.BytesIO(b"not an image at all"), "image/png")},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["ok"] is False
    assert body["face_count"] == 0
    assert body["faces"] == []
    assert body["provenance"]["local_inference"] is True


def test_face_detect_no_filename_rejected() -> None:
    """Upload with empty filename is rejected by FastAPI validation (422)."""
    res = client.post(
        "/api/face/detect",
        files={"file": ("", io.BytesIO(b"x"), "image/png")},
    )
    assert res.status_code == 422, res.text
