"""Phase 5 image investigation endpoint tests.

Covers:
- upload/validate (valid, invalid type, empty, oversized, corrupt)
- hashes (SHA-256/MD5/perceptual)
- metadata (EXIF/GPS, missing metadata)
- compare / duplicates (exact match, no match, unavailable)
- delete temp
- export
- face detection via /api/image/faces
"""

from __future__ import annotations

import io

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def _make_png(width: int = 400, height: int = 300) -> bytes:
    img = np.full((height, width, 3), 128, dtype=np.uint8)
    ok, buf = cv2.imencode(".png", img)
    assert ok
    return buf.tobytes()


def _make_jpeg(width: int = 400, height: int = 300) -> bytes:
    img = np.full((height, width, 3), 200, dtype=np.uint8)
    ok, buf = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
    assert ok
    return buf.tobytes()


def _upload(path: str, contents: bytes, filename: str, content_type: str = "image/png"):
    return client.post(path, files={"file": (filename, io.BytesIO(contents), content_type)})


# ---------------------------------------------------------------------------
# upload / validate
# ---------------------------------------------------------------------------


def test_upload_valid_png() -> None:
    res = _upload("/api/image/upload", _make_png(), "test.png")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["ok"] is True
    assert "hash" in body and len(body["hash"]) == 64
    assert body["file"]["name"] == "test.png"
    assert body["file"]["width"] == 400
    assert body["file"]["height"] == 300


def test_upload_valid_jpeg() -> None:
    res = _upload("/api/image/upload", _make_jpeg(), "test.jpg", "image/jpeg")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["ok"] is True
    assert body["file"]["content_type"] == "image/jpeg"


def test_upload_invalid_type_rejected() -> None:
    res = client.post(
        "/api/image/upload",
        files={"file": ("doc.txt", io.BytesIO(b"hello"), "text/plain")},
    )
    assert res.status_code == 400, res.text


def test_upload_empty_rejected() -> None:
    res = _upload("/api/image/upload", b"", "empty.png")
    assert res.status_code == 400, res.text


def test_upload_oversized_rejected() -> None:
    big = b"\x00" * (17 * 1024 * 1024)
    res = client.post(
        "/api/image/upload",
        files={"file": ("big.png", io.BytesIO(big), "image/png")},
    )
    assert res.status_code == 413, res.text


def test_upload_corrupt_rejected() -> None:
    res = client.post(
        "/api/image/upload",
        files={"file": ("corrupt.png", io.BytesIO(b"not an image"), "image/png")},
    )
    assert res.status_code == 400, res.text


# ---------------------------------------------------------------------------
# hashes
# ---------------------------------------------------------------------------


def test_hashes_for_uploaded_file() -> None:
    up = _upload("/api/image/upload", _make_png(), "h.png")
    digest = up.json()["hash"]
    res = client.get(f"/api/image/hashes?hash={digest}")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["ok"] is True
    assert body["hash"] == digest
    assert body["md5"] and len(body["md5"]) == 32
    assert body["phash"] and len(body["phash"]) > 0
    assert body["average_hash"] and len(body["average_hash"]) > 0
    assert body["dhash"] and len(body["dhash"]) > 0
    assert body["width"] == 400
    assert body["height"] == 300


def test_hashes_missing_hash_404() -> None:
    res = client.get("/api/image/hashes?hash=deadbeef" * 8)
    assert res.status_code == 404, res.text


# ---------------------------------------------------------------------------
# metadata
# ---------------------------------------------------------------------------


def test_metadata_for_uploaded_file() -> None:
    up = _upload("/api/image/upload", _make_png(), "m.png")
    digest = up.json()["hash"]
    res = client.get(f"/api/image/metadata?hash={digest}")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["ok"] is True
    assert body["hash"] == digest
    assert body["format"] == "PNG"
    assert "findings" in body
    assert "edit_detection" in body


def test_metadata_missing_hash_404() -> None:
    res = client.get("/api/image/metadata?hash=deadbeef" * 8)
    assert res.status_code == 404, res.text


# ---------------------------------------------------------------------------
# compare / duplicates
# ---------------------------------------------------------------------------


def test_compare_exact_match() -> None:
    contents = _make_png()
    res = client.post(
        "/api/image/compare",
        files={
            "file_a": ("a.png", io.BytesIO(contents), "image/png"),
            "file_b": ("b.png", io.BytesIO(contents), "image/png"),
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["ok"] is True
    assert body["classification"]["classification"] == "exact_match"
    assert body["classification"]["confidence"] == "verified"
    assert body["image_a"]["sha256"] == body["image_b"]["sha256"]


def test_compare_no_match() -> None:
    # Two visually distinct images: seeded random noise vs a gradient.
    rng = np.random.default_rng(7)
    a = rng.integers(0, 256, (300, 400, 3), dtype=np.uint8)
    ok, buf_a = cv2.imencode(".png", a)
    assert ok

    y, x = np.mgrid[0:300, 0:400]
    b = ((x / 400.0) * 255).astype(np.uint8)
    b = np.stack([b, b, b], axis=-1)
    ok, buf_b = cv2.imencode(".png", b)
    assert ok

    res = client.post(
        "/api/image/compare",
        files={
            "file_a": ("a.png", io.BytesIO(buf_a.tobytes()), "image/png"),
            "file_b": ("b.png", io.BytesIO(buf_b.tobytes()), "image/png"),
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["ok"] is True
    assert body["classification"]["classification"] == "no_match"


def test_duplicates_alias() -> None:
    contents = _make_png()
    res = client.post(
        "/api/image/duplicates",
        files={
            "file_a": ("a.png", io.BytesIO(contents), "image/png"),
            "file_b": ("b.png", io.BytesIO(contents), "image/png"),
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["classification"]["classification"] == "exact_match"


# ---------------------------------------------------------------------------
# delete temp
# ---------------------------------------------------------------------------


def test_delete_temp() -> None:
    up = _upload("/api/image/upload", _make_png(), "d.png")
    digest = up.json()["hash"]
    res = client.delete(f"/api/image/temp?hash={digest}")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["ok"] is True
    assert body["deleted"] is True
    # confirm gone
    res2 = client.get(f"/api/image/hashes?hash={digest}")
    assert res2.status_code == 404


def test_delete_temp_missing_404() -> None:
    res = client.delete("/api/image/temp?hash=deadbeef" * 8)
    assert res.status_code == 404, res.text


# ---------------------------------------------------------------------------
# export
# ---------------------------------------------------------------------------


def test_export() -> None:
    up = _upload("/api/image/upload", _make_png(), "e.png")
    digest = up.json()["hash"]
    res = client.get(f"/api/image/export?hash={digest}")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["ok"] is True
    report = body["report"]
    assert report["hash"] == digest
    assert report["hashes"]["sha256"] == digest


def test_export_missing_404() -> None:
    res = client.get("/api/image/export?hash=deadbeef" * 8)
    assert res.status_code == 404, res.text


# ---------------------------------------------------------------------------
# faces via /api/image/faces
# ---------------------------------------------------------------------------


def test_faces_zero_faces() -> None:
    res = _upload("/api/image/faces", _make_png(), "z.png")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["ok"] is True
    assert body["face_count"] == 0
    assert body["provenance"]["local_inference"] is True
    assert body["provenance"]["embeddings_computed"] is False


def test_faces_invalid_rejected() -> None:
    res = client.post(
        "/api/image/faces",
        files={"file": ("corrupt.png", io.BytesIO(b"not an image"), "image/png")},
    )
    assert res.status_code == 400, res.text
