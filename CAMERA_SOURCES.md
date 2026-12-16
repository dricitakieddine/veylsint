# VEYLSINT Camera Sources & Investigation Methodology

## Overview
VEYLSINT provides a curated public camera intelligence system focused on North Africa (Algeria, Tunisia, Morocco) and international reference feeds. 

## Strict Honesty & Verification Policy
VEYLSINT adheres to a strict honesty model for camera intelligence:
1. **No Synthetic Feeds:** No camera markers are fabricated, and no coordinates are invented for locations without verified public feeds.
2. **Explicit Verification Status:** Every camera entry carries verification metadata:
   - `verified_live`: Confirmed reachable via live HTTP check.
   - `verified_snapshot`: Snapshot URL confirmed reachable.
   - `unavailable`: Feed observed offline or unreachable.
   - `unverified`: Registry lead or unverified discovery source.
3. **No Private CCTV / Leaked Feeds:** Only publicly accessible, non-private webcams are included. No private surveillance cameras, no traffic cameras requiring restricted authorization, and no feeds behind paywalls or login walls.

---

## Regional Camera Inventories

### 1. Algeria
- **Status:** No verified public live camera feeds currently available.
- **Discovery Leads:** City-level registry entries exist for Algiers (Port, Kasbah), Oran, Constantine, Annaba, Tlemcen, and Ghardaia. These serve as spatial coordinates and metadata placeholders only (`stream_url=None`, `available=False`).
- **Source:** Curated public registry (discovery leads).

### 2. Tunisia
- **Status:** No verified public live camera feeds currently available.
- **Discovery Leads:** City-level registry entries exist for Tunis, Sfax, Sousse, Bizerte, and Gabès (`stream_url=None`, `available=False`).
- **Source:** Curated public registry (discovery leads).

### 3. Morocco
- **Status:** Public sources identified, currently offline.
- **Identified Sources:** 
  - **Imsouane Beach** (SkylineWebcams) — observed offline/unavailable.
  - **Tangier Bay** (SkylineWebcams) — observed offline/unavailable.
- **Records:** Recorded with `stream_url=None`, `available=False`, pending re-verification when feeds return online.

### 4. International Reference
- **NASA ISS Earth View:** Low Earth Orbit live stream URL (`https://www.nasa.gov/mission_pages/station/main/earth.html`), subject to downlink availability.

---

## API & Testing Support
- **Endpoints:**
  - `GET /api/cameras/registry`: List all camera entries with filters (`country`, `city`, `available`).
  - `POST /api/cameras/verify`: Test reachability of any public camera URL.
  - `GET /api/cameras/cities`: List distinct cities with camera counts.
  - `GET /api/cameras/countries`: List distinct countries with camera counts.
  - `GET /api/cameras/duplicates`: Detect entries sharing the same city/country pair.
  - `GET /api/map/cameras`: Return camera registry as a GeoJSON FeatureCollection.
- **Test Coverage:** Comprehensive pytest suite (`api/tests/test_cameras.py`) covering schema validation, filtering, duplicate detection, verification mocking, SSRF protection, and graceful degradation.
