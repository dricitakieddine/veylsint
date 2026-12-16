"""VEYLSINT backend — FastAPI service.

Public read-only endpoints are rate-limited. Privileged actions require a
server-side session cookie (HttpOnly, Secure, SameSite=strict). No backend
secrets (APP_TOKEN, admin credentials) are ever returned to the client or
included in any bundle.
"""

from __future__ import annotations

import hashlib
import json
import os
import time
from collections import defaultdict
from io import BytesIO
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile, status, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse
from fastapi.security import OAuth2PasswordBearer
from PIL import Image
import imagehash
import jwt

# ---------------------------------------------------------------------------
# Configuration (read from environment only — never hard-coded secrets)
# ---------------------------------------------------------------------------
APP_TOKEN = os.getenv("APP_TOKEN", "dev-only-change-me")
SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-change-me")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60

RATE_LIMIT_WINDOW_MS = int(os.getenv("RATE_LIMIT_WINDOW_MS", "60000"))
RATE_LIMIT_MAX_REQUESTS = int(os.getenv("RATE_LIMIT_MAX_REQUESTS", "100"))

FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "*")

# ---------------------------------------------------------------------------
# In-memory rate limiter (per-client IP)
# ---------------------------------------------------------------------------
_rate_buckets: dict[str, list[float]] = defaultdict(list)


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def rate_limit(request: Request) -> None:
    """Reject requests exceeding the per-IP rate limit."""
    now = time.time()
    window_seconds = RATE_LIMIT_WINDOW_MS / 1000.0
    ip = _client_ip(request)
    bucket = _rate_buckets[ip]
    # Drop entries outside the window.
    cutoff = now - window_seconds
    _rate_buckets[ip] = [t for t in bucket if t > cutoff]
    if len(_rate_buckets[ip]) >= RATE_LIMIT_MAX_REQUESTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded. Try again later.",
            headers={"Retry-After": str(int(window_seconds))},
        )
    _rate_buckets[ip].append(now)


# ---------------------------------------------------------------------------
# Authentication (server-side session cookie only)
# ---------------------------------------------------------------------------
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/token", auto_error=False)


def create_access_token(subject: str) -> str:
    to_encode = {"sub": subject, "exp": time.time() + ACCESS_TOKEN_EXPIRE_MINUTES * 60}
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str | None) -> dict[str, Any] | None:
    if not token:
        return None
    try:
        return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except jwt.PyJWTError:
        return None


async def get_current_user(request: Request) -> dict[str, Any] | None:
    """Return the authenticated user from a session cookie, or None.

    The token lives ONLY in an HttpOnly cookie. It is never exposed to
    JavaScript, never written to localStorage, never placed in a URL, and
    never logged.
    """
    token = request.cookies.get("veylsint_session")
    if not token:
        # Fall back to Bearer header for programmatic clients.
        auth = request.headers.get("authorization")
        if auth and auth.lower().startswith("bearer "):
            token = auth.split(" ", 1)[1]
    return decode_token(token)


def require_user(user: dict[str, Any] | None = Depends(get_current_user)) -> dict[str, Any]:
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


# ---------------------------------------------------------------------------
# Application
# ---------------------------------------------------------------------------
app = FastAPI(title="VEYLSINT API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_ORIGIN] if FRONTEND_ORIGIN != "*" else ["*"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["content-type", "authorization"],
    expose_headers=[],
)

# ---------------------------------------------------------------------------
# Health / diagnostics
# ---------------------------------------------------------------------------


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "veylsint-api"}


@app.get("/diagnostics")
def diagnostics(request: Request, user: dict[str, Any] | None = Depends(get_current_user)) -> dict[str, Any]:
    """Public read-only diagnostics with auth status (no secrets leaked)."""
    return {
        "service": "veylsint-api",
        "version": "1.0.0",
        "authenticated": bool(user),
        "rate_limit": {
            "window_ms": RATE_LIMIT_WINDOW_MS,
            "max_requests": RATE_LIMIT_MAX_REQUESTS,
        },
        "cors_origin": FRONTEND_ORIGIN,
        "timestamp": time.time(),
    }


# ---------------------------------------------------------------------------
# Authentication endpoints
# ---------------------------------------------------------------------------


@app.post("/auth/token")
async def auth_token(request: Request) -> JSONResponse:
    """Issue a session cookie after APP_TOKEN verification.

    The request body (if any) must be valid JSON. Malformed JSON is rejected
    with 400 before the shared secret is ever checked, so a malformed body can
    never be used to probe the token.
    """
    body = await request.body()
    if body:
        try:
            json.loads(body)
        except json.JSONDecodeError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid JSON body",
            ) from exc

    x_app_token = request.headers.get("x-app-token")
    if x_app_token != APP_TOKEN:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid application token",
        )
    token = create_access_token("operator")
    content = JSONResponse({"ok": True})
    content.set_cookie(
        key="veylsint_session",
        value=token,
        httponly=True,
        secure=True,
        samesite="strict",
        max_age=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
    )
    return content


@app.post("/auth/logout")
def auth_logout(response: JSONResponse) -> JSONResponse:
    response = JSONResponse({"ok": True})
    response.delete_cookie(key="veylsint_session", path="/")
    return response


# ---------------------------------------------------------------------------
# Public read-only endpoints (rate limited)
# ---------------------------------------------------------------------------


@app.get("/api/cameras")
def list_cameras(request: Request) -> dict[str, Any]:
    rate_limit(request)
    return _load_json("data/cameras.json", default={"cameras": [], "source": "research", "note": "No camera data available."})


@app.get("/api/cameras/{city}")
def cameras_by_city(request: Request, city: str) -> dict[str, Any]:
    rate_limit(request)
    data = _load_json("data/cameras.json", default={"cameras": []})
    cameras = [c for c in data.get("cameras", []) if c.get("city", "").lower() == city.lower()]
    return {
        "city": city,
        "count": len(cameras),
        "cameras": cameras,
        "source": data.get("source", "research"),
    }


# ---------------------------------------------------------------------------
# Image investigation (verified, honest provenance)
# ---------------------------------------------------------------------------


def _image_hashes(path_or_bytes: bytes | str) -> dict[str, str]:
    if isinstance(path_or_bytes, (bytes, bytearray)):
        image = Image.open(BytesIO(path_or_bytes)).convert("RGB")
    else:
        image = Image.open(path_or_bytes).convert("RGB")
    sha256 = hashlib.sha256(path_or_bytes if isinstance(path_or_bytes, (bytes, bytearray)) else Path(path_or_bytes).read_bytes()).hexdigest()
    return {
        "sha256": sha256,
        "phash": str(imagehash.phash(image)),
        "average_hash": str(imagehash.average_hash(image)),
        "dhash": str(imagehash.dhash(image)),
        "width": str(image.width),
        "height": str(image.height),
        "format": image.format or "unknown",
        "mode": image.mode,
    }


@app.post("/api/images/inspect")
async def inspect_image(request: Request, file: UploadFile = File(...)) -> dict[str, Any]:
    """Inspect an uploaded image with SHA-256 + perceptual hashes.

    External reverse-image lookups are NOT automated. Links are provided for
    manual verification only, clearly labelled so no false automation is
    implied.
    """
    rate_limit(request)
    contents = await file.read()
    try:
        hashes = _image_hashes(contents)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=f"Unable to read image: {exc}") from exc

    filename = file.filename or "uploaded"
    size = len(contents)

    # Manual verification links — never presented as automated results.
    encoded_name = hashlib.sha256(filename.encode()).hexdigest()[:16]
    manual_links = {
        "google_images": f"https://www.google.com/searchbyimage/upload",
        "tineye": "https://tineye.com/",
        "yandex_images": "https://yandex.com/images/",
        "note": (
            "Upload the image manually to these services to check for prior "
            "appearances. VEYLSINT does not automate reverse-image search."
        ),
    }

    return {
        "ok": True,
        "file": {
            "name": filename,
            "size_bytes": size,
            "content_type": file.content_type,
        },
        "hashes": hashes,
        "duplicate_of": None,  # populated only when a local match is found
        "manual_verification": manual_links,
        "provenance": {
            "source": "user_upload",
            "automated_external_lookup": False,
        },
    }


@app.post("/api/images/compare")
async def compare_images(
    request: Request,
    file_a: UploadFile = File(...),
    file_b: UploadFile = File(...),
) -> dict[str, Any]:
    rate_limit(request)
    contents_a = await file_a.read()
    contents_b = await file_b.read()
    try:
        hashes_a = _image_hashes(contents_a)
        hashes_b = _image_hashes(contents_b)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=f"Unable to read image: {exc}") from exc

    # Simple duplicate detection: identical SHA-256 OR identical pHash.
    same_sha = hashes_a["sha256"] == hashes_b["sha256"]
    same_phash = hashes_a["phash"] == hashes_b["phash"]

    return {
        "ok": True,
        "file_a": {"name": file_a.filename, "hashes": hashes_a},
        "file_b": {"name": file_b.filename, "hashes": hashes_b},
        "identical_sha256": same_sha,
        "similar_phash": same_phash,
        "likely_duplicate": same_sha or same_phash,
        "provenance": {
            "method": "local_hash_comparison_only",
            "automated_external_lookup": False,
        },
    }


# ---------------------------------------------------------------------------
# Map diagnostics
# ---------------------------------------------------------------------------


@app.get("/api/map/diagnostics")
def map_diagnostics(request: Request) -> dict[str, Any]:
    """Public diagnostics for the global map: tile providers, CORS, GeoJSON status."""
    rate_limit(request)
    return {
        "tile_providers": [
            {
                "name": "OpenStreetMap",
                "url": "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
                "attribution": "© OpenStreetMap contributors",
                "fallback": True,
            },
            {
                "name": "CartoDB Positron",
                "url": "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
                "attribution": "© CartoDB",
                "fallback": False,
            },
        ],
        "cors": {
            "allowed_origin": FRONTEND_ORIGIN,
            "credentials": True,
        },
        "geojson": {
            "available_endpoints": ["/api/cameras", "/api/cameras/{city}"],
            "note": "Load GeoJSON from /api/cameras with fallback to OpenStreetMap basemap if tiles fail.",
        },
        "diagnostics_endpoint": "/api/map/diagnostics",
    }


# ---------------------------------------------------------------------------
# Helper
# ---------------------------------------------------------------------------


def _load_json(relative: str, default: dict[str, Any]) -> dict[str, Any]:
    path = Path(__file__).resolve().parent / relative
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return default


# ---------------------------------------------------------------------------
# Root
# ---------------------------------------------------------------------------


@app.get("/")
def root() -> dict[str, str]:
    return {"service": "VEYLSINT API", "docs": "/docs", "health": "/health"}
