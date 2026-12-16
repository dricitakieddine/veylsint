"""VEYLSINT backend tests.

Covers:
- validate_json_payload: request body must be valid JSON; malformed JSON is rejected.
- api_key_config_not_leaked_to_public: APP_TOKEN / SECRET_KEY are never present in
  public responses (health, diagnostics, docs, root).
- Image hashing (SHA-256 + pHash duplicate detection).
- Camera listing is public and rate-limit shaped.
- Auth issues an HttpOnly session cookie (not returned in body).
"""

from __future__ import annotations

import hashlib
import io
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image
import imagehash

from main import app, APP_TOKEN, SECRET_KEY

client = TestClient(app)


# ---------------------------------------------------------------------------
# Health / public endpoints do not leak secrets
# ---------------------------------------------------------------------------


def test_health_no_secrets() -> None:
    res = client.get("/health")
    assert res.status_code == 200
    body = res.text
    assert "APP_TOKEN" not in body
    assert "SECRET_KEY" not in body


def test_root_no_secrets() -> None:
    res = client.get("/")
    assert res.status_code == 200
    body = res.text
    assert "APP_TOKEN" not in body
    assert "SECRET_KEY" not in body


def test_diagnostics_no_secrets() -> None:
    res = client.get("/diagnostics")
    assert res.status_code == 200
    body = res.text
    assert "APP_TOKEN" not in body
    assert "SECRET_KEY" not in body
    data = res.json()
    assert data["service"] == "veylsint-api"
    assert data["authenticated"] is False


def test_docs_no_secrets() -> None:
    res = client.get("/docs")
    assert res.status_code == 200
    body = res.text
    assert "APP_TOKEN" not in body
    assert "SECRET_KEY" not in body


def test_api_key_config_not_leaked_to_public() -> None:
    """APP_TOKEN and SECRET_KEY must never appear in any public endpoint response."""
    endpoints = ["/", "/health", "/diagnostics", "/api/cameras", "/api/map/diagnostics"]
    secrets = [APP_TOKEN, SECRET_KEY]
    for path in endpoints:
        res = client.get(path)
        assert res.status_code in (200, 404), f"{path}: {res.status_code}"
        body = res.text
        for secret in secrets:
            assert secret not in body, f"{secret!r} leaked in {path}"


# ---------------------------------------------------------------------------
# JSON payload validation
# ---------------------------------------------------------------------------


def test_validate_json_payload_valid() -> None:
    res = client.post(
        "/auth/token",
        json={"token": "abc"},
        headers={"x-app-token": APP_TOKEN},
    )
    assert res.status_code in (200, 401)


def test_validate_json_payload_malformed() -> None:
    """A request with an invalid JSON body must be rejected with 422/400."""
    res = client.post(
        "/auth/token",
        content=b"{not valid json",
        headers={"content-type": "application/json", "x-app-token": APP_TOKEN},
    )
    assert res.status_code in (400, 422), f"expected 400/422, got {res.status_code}"


# ---------------------------------------------------------------------------
# Authentication (session cookie never in body)
# ---------------------------------------------------------------------------


def test_login_returns_cookie_not_secret() -> None:
    res = client.post(
        "/auth/token",
        headers={"x-app-token": APP_TOKEN},
    )
    assert res.status_code == 200
    body = res.text
    # Token must NOT be in the body.
    assert "veylsint_session" not in body
    # But it must be set as an HttpOnly cookie.
    set_cookie = res.headers.get("set-cookie", "").lower()
    assert "veylsint_session=" in set_cookie
    assert "httponly" in set_cookie
    assert "secure" in set_cookie
    assert "samesite=strict" in set_cookie


def test_wrong_app_token_rejected() -> None:
    res = client.post("/auth/token", headers={"x-app-token": "wrong-token"})
    assert res.status_code == 401


# ---------------------------------------------------------------------------
# Cameras public endpoint
# ---------------------------------------------------------------------------


def test_list_cameras_public() -> None:
    res = client.get("/api/cameras")
    assert res.status_code == 200
    data = res.json()
    assert "cameras" in data


def test_cameras_by_city() -> None:
    res = client.get("/api/cameras/Algiers")
    assert res.status_code == 200
    data = res.json()
    assert data["city"] == "Algiers"
    assert "count" in data
    assert "cameras" in data


# ---------------------------------------------------------------------------
# Image investigation: SHA-256 + pHash duplicate matching
# ---------------------------------------------------------------------------


def _make_image_file(color: tuple[int, int, int], name: str) -> io.BytesIO:
    img = Image.new("RGB", (64, 64), color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.name = name
    buf.seek(0)
    return buf


def test_inspect_image_returns_hashes() -> None:
    buf = _make_image_file((10, 20, 30), "red.png")
    res = client.post("/api/images/inspect", files={"file": ("red.png", buf, "image/png")})
    assert res.status_code == 200
    data = res.json()
    assert data["ok"] is True
    assert data["hashes"]["sha256"]
    assert data["hashes"]["phash"]
    assert data["provenance"]["automated_external_lookup"] is False
    assert data["provenance"]["source"] == "user_upload"


def test_compare_images_identical() -> None:
    buf_a = _make_image_file((10, 20, 30), "a.png")
    buf_b = _make_image_file((10, 20, 30), "b.png")
    res = client.post(
        "/api/images/compare",
        files={"file_a": ("a.png", buf_a, "image/png"), "file_b": ("b.png", buf_b, "image/png")},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["ok"] is True
    # Same pixel content => identical SHA-256 and pHash.
    assert data["identical_sha256"] is True
    assert data["similar_phash"] is True
    assert data["likely_duplicate"] is True
    assert data["provenance"]["method"] == "local_hash_comparison_only"
    assert data["provenance"]["automated_external_lookup"] is False


def test_compare_images_different() -> None:
    buf_a = _make_image_file((10, 20, 30), "a.png")
    # Structurally different image: gradient, not a solid color.
    img = Image.new("RGB", (64, 64))
    for x in range(64):
        for y in range(64):
            img.putpixel((x, y), (x * 4, y * 4, 128))
    buf_b = io.BytesIO()
    img.save(buf_b, format="PNG")
    buf_b.name = "b.png"
    buf_b.seek(0)
    res = client.post(
        "/api/images/compare",
        files={"file_a": ("a.png", buf_a, "image/png"), "file_b": ("b.png", buf_b, "image/png")},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["identical_sha256"] is False
    assert data["likely_duplicate"] is False


def test_sha256_deterministic() -> None:
    buf_a = _make_image_file((5, 5, 5), "det.png")
    buf_b = _make_image_file((5, 5, 5), "det.png")
    res_a = client.post("/api/images/inspect", files={"file": ("det.png", buf_a, "image/png")})
    res_b = client.post("/api/images/inspect", files={"file": ("det.png", buf_b, "image/png")})
    assert res_a.json()["hashes"]["sha256"] == res_b.json()["hashes"]["sha256"]
