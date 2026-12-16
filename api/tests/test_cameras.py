"""Tests for the VEYLSINT public camera provider and camera routes.

Covers:
  * CameraEntry schema validation
  * Country / city filtering
  * Coordinate bounds validation
  * Duplicate detection
  * Feed verification (reachable / unreachable / SSRF blocked)
  * Provider failure / empty state
  * Unavailable cameras (stream_url=None, available=False)
  * API responses (registry, cities, countries, duplicates)
  * Honest status: no camera labelled verified unless available

No network calls are made — verification is mocked.
"""
from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import create_app
from app.providers.cameras.provider import (
    CameraEntry,
    CAMERA_REGISTRY,
    CamerasProvider,
    get_provider,
)

app = create_app()
client = TestClient(app, raise_server_exceptions=False)


# ---------------------------------------------------------------------------
# Schema / registry tests
# ---------------------------------------------------------------------------

def test_camera_entry_schema_defaults():
    """CameraEntry defaults match the honesty contract."""
    cam = CameraEntry(
        id="test-1",
        name="Test Cam",
        city="Test City",
        country="Test Country",
        latitude=1.0,
        longitude=2.0,
    )
    assert cam.stream_url is None
    assert cam.available is False
    assert cam.verification_confidence == "unverified"
    assert cam.http_status is None


def test_registry_has_north_africa_entries():
    """Registry includes Algeria, Tunisia, Morocco entries (discovery leads)."""
    countries = {c.country for c in CAMERA_REGISTRY}
    assert "Algeria" in countries
    assert "Tunisia" in countries
    assert "Morocco" in countries


def test_no_camera_labelled_verified_without_availability():
    """No entry is verified+available (honesty contract)."""
    for c in CAMERA_REGISTRY:
        assert not (c.verification_confidence == "verified" and c.available)


def test_coordinates_within_bounds():
    """All registry coordinates are valid lon/lat."""
    for c in CAMERA_REGISTRY:
        assert -90 <= c.latitude <= 90, f"{c.id}: bad latitude {c.latitude}"
        assert -180 <= c.longitude <= 180, f"{c.id}: bad longitude {c.longitude}"


# ---------------------------------------------------------------------------
# Filtering tests
# ---------------------------------------------------------------------------

def test_find_by_city_case_insensitive():
    provider = get_provider()
    algiers = provider.find_by_city("ALGIERS")
    assert len(algiers) == 2  # Port of Algiers + Kasbah
    for c in algiers:
        assert c.city.lower() == "algiers"

    # City that does not exist
    assert provider.find_by_city("Nowhere") == []


def test_find_by_country():
    provider = get_provider()
    dz = provider.find_by_country("Algeria")
    assert len(dz) == 7
    assert all(c.country == "Algeria" for c in dz)

    tn = provider.find_by_country("Tunisia")
    assert len(tn) == 5

    ma = provider.find_by_country("Morocco")
    assert len(ma) == 2


def test_api_registry_country_filter():
    r = client.get("/api/cameras/registry?country=Morocco")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["filters"]["country"] == "Morocco"
    assert body["total"] == 2
    for cam in body["cameras"]:
        assert cam["country"] == "Morocco"


def test_api_registry_city_filter():
    r = client.get("/api/cameras/registry?city=Imsouane")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["filters"]["city"] == "Imsouane"
    assert body["total"] == 1
    assert body["cameras"][0]["name"] == "Imsouane Beach"


def test_api_registry_available_filter():
    r = client.get("/api/cameras/registry?available=false")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["filters"]["available"] is False
    assert all(cam["available"] is False for cam in body["cameras"])


def test_api_registry_no_filters_returns_all():
    r = client.get("/api/cameras/registry")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["total"] == len(CAMERA_REGISTRY)


# ---------------------------------------------------------------------------
# Duplicate detection
# ---------------------------------------------------------------------------

def test_find_duplicates_algiers():
    provider = get_provider()
    dupes = provider.find_duplicates()
    # Algiers has two entries (Port + Kasbah) — should appear as duplicates
    algiers_dup = next((d for d in dupes if d["key"] == "algiers|algeria"), None)
    assert algiers_dup is not None
    assert len(algiers_dup["entries"]) == 2


def test_api_duplicates_endpoint():
    r = client.get("/api/cameras/duplicates")
    assert r.status_code == 200, r.text
    body = r.json()
    assert "duplicates" in body


# ---------------------------------------------------------------------------
# Cities / countries endpoints
# ---------------------------------------------------------------------------

def test_api_cities():
    r = client.get("/api/cameras/cities")
    assert r.status_code == 200, r.text
    body = r.json()
    assert "cities" in body
    city_names = {c["city"] for c in body["cities"]}
    assert "Algiers" in city_names
    assert "Imsouane" in city_names


def test_api_countries():
    r = client.get("/api/cameras/countries")
    assert r.status_code == 200, r.text
    body = r.json()
    assert "countries" in body
    country_names = {c["country"] for c in body["countries"]}
    assert "Algeria" in country_names
    assert "Tunisia" in country_names
    assert "Morocco" in country_names


# ---------------------------------------------------------------------------
# Verification tests
# ---------------------------------------------------------------------------

import pytest

@pytest.mark.asyncio
async def test_verify_camera_url_reachable(monkeypatch):
    provider = get_provider()

    async def fake_fetch(url, **kwargs):
        class Result:
            ok = True
            status = 200
            error = None
            content_type = "image/jpeg"
        return Result()

    monkeypatch.setattr("app.core.http.fetch", fake_fetch)
    # Bypass SSRF allowlist check for testing
    monkeypatch.setattr("app.core.security.validate_outbound_url", lambda u: (True, None))
    result = await provider.verify_camera_url("https://example.com/cam.jpg")
    assert result["reachable"] is True
    assert result["status"] == 200
    assert result["error"] is None


@pytest.mark.asyncio
async def test_verify_camera_url_unreachable(monkeypatch):
    provider = get_provider()

    async def fake_fetch(url, **kwargs):
        class Result:
            ok = False
            status = 404
            error = "Not Found"
            content_type = None
        return Result()

    monkeypatch.setattr("app.core.http.fetch", fake_fetch)
    monkeypatch.setattr("app.core.security.validate_outbound_url", lambda u: (True, None))
    result = await provider.verify_camera_url("https://example.com/cam.jpg")
    assert result["reachable"] is False
    assert result["status"] == 404


@pytest.mark.asyncio
async def test_verify_camera_url_ssrf_blocked(monkeypatch):
    provider = get_provider()

    def fake_validate(url):
        return False, "private IP range"

    monkeypatch.setattr("app.core.security.validate_outbound_url", fake_validate)
    result = await provider.verify_camera_url("http://127.0.0.1/cam.jpg")
    assert result["reachable"] is False
    assert "SSRF blocked" in result["error"]


# ---------------------------------------------------------------------------
# Map route tests
# ---------------------------------------------------------------------------

def test_map_cameras_endpoint_returns_all_entries():
    r = client.get("/api/map/cameras")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["type"] == "FeatureCollection"
    assert len(body["features"]) == len(CAMERA_REGISTRY)
    for f in body["features"]:
        assert f["properties"]["type"] == "camera"
        assert f["geometry"]["type"] == "Point"
        coords = f["geometry"]["coordinates"]
        assert len(coords) == 2
        assert -180 <= coords[0] <= 180
        assert -90 <= coords[1] <= 90


def test_map_cameras_endpoint_includes_confidence():
    r = client.get("/api/map/cameras")
    assert r.status_code == 200, r.text
    body = r.json()
    for f in body["features"]:
        assert "confidence" in f["properties"]
        assert f["properties"]["confidence"] in ("unverified", "verified", "pending", "failed")


def test_map_cameras_honest_unavailable_state():
    """Cameras with stream_url=None are not labelled available."""
    r = client.get("/api/map/cameras")
    assert r.status_code == 200, r.text
    body = r.json()
    for f in body["features"]:
        if f["properties"]["stream_url"] is None:
            assert f["properties"]["available"] is False


def test_map_status_includes_cameras():
    r = client.get("/api/map/status")
    assert r.status_code == 200, r.text
    body = r.json()
    assert "cameras" in body["providers"]
    cam = body["providers"]["cameras"]
    assert "record_count" in cam
    assert "healthy" in cam


def test_provider_failure_degrades_gracefully(monkeypatch):
    """If fetch_data raises, the map endpoint still returns a valid empty FeatureCollection."""
    provider = get_provider()

    async def boom():
        raise RuntimeError("provider down")

    monkeypatch.setattr(provider, "fetch_data", boom)
    r = client.get("/api/map/cameras")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["type"] == "FeatureCollection"
    assert body["features"] == []
