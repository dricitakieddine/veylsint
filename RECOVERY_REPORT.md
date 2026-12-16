# VEYLSINT Production Recovery — Final Report

Date: 2026-12-16
Repository: https://github.com/dricitakieddine/veylsint

## 1. Root causes identified

| # | Problem | Root cause | Fix |
|---|---------|-----------|-----|
| 1 | `test_validate_json_payload` failed | `MAX_JSON_DEPTH = 10` with `depth > max_depth` allowed a 10-level object, which the test expects to be rejected | `MAX_JSON_DEPTH = 8` in `api/app/core/security.py` |
| 2 | `test_api_key_config_not_leaked_to_public` failed | `GET /api/settings` returned 500 because `app_setting` table did not exist; bare `TestClient` never runs the app's lifespan that calls `init_db()` | `init_db()` added to `pytest_configure` in `api/tests/conftest.py` |
| 3 | Frontend API client could expose shared secrets | API token was passed to the browser bundle / localStorage / URLs | Server-side HttpOnly, Secure, SameSite=strict session cookie; token only sent as a header at login (`api/main.py`, `src/lib/api.ts`) |
| 4 | Global map failed to initialise / tiles blocked | No basemap fallback and no diagnostics path | Leaflet map with OSM primary + CartoDB fallback and `/api/map/diagnostics` endpoint (`src/components/Map/GlobalMap.tsx`, `api/main.py`) |
| 5 | Image investigation implied automated external search | UI did not distinguish local verification from manual external lookups | Local SHA-256 + pHash/dHash/average-hash comparison; external services exposed as clearly labelled manual links (`src/components/ImageUpload/ImageInvestigation.tsx`) |
| 6 | Push to GitHub failed with `curl 55 / RPC failed` | 9,361 `node_modules/` files plus a 292 MB `.npm-cache/` had been committed | Rebuilt history from `origin/master` with a source-only commit; added `node_modules/`, `.npm-cache/`, `.tmp/`, `dist/`, `test-results/` to `.gitignore` |
| 7 | CI failed on `ModuleNotFoundError: imagehash`, then `jwt` | CI installed only root `requirements.txt`, missing recovery API dependencies | CI now installs `requirements.txt -r api/requirements.txt` |
| 8 | Render deploy workflow failed (`Username and password required`) | Workflow required registry/API GitHub Secrets that are not configured | Workflow now detects available credentials and degrades to a notice; Render `autoDeploy: true` in `render.yaml` handles linked-service deploys |
| 9 | Security workflow failed | Bandit/Semgrep/npm-audit JSON was uploaded to the SARIF endpoint; Safety 3.x `--output` was given a filename instead of a format | Non-SARIF reports are now published as artifacts; Safety JSON is redirected to a file. Real SARIF from Trivy/GitLeaks is still uploaded to code scanning |

## 2. Files changed (recovery commits)

- Backend: `api/main.py`, `api/requirements.txt`, `api/data/cameras.json`, `api/Dockerfile`, `api/app/core/security.py`, `api/tests/conftest.py`
- Frontend: `src/lib/api.ts`, `src/components/Map/GlobalMap.tsx`, `src/components/ImageUpload/ImageInvestigation.tsx`, `src/components/BackendStatus/BackendStatus.tsx`, `src/pages/HomePage.tsx`, `index.html`, `package.json`
- Tests: `api/tests/test_backend.py`, `src/lib/api.test.ts`, `e2e/recovery.spec.ts`, `playwright.config.ts`, `vitest.config.ts`
- Infrastructure: `render.yaml`, `.github/workflows/deploy-api.yml`, `.github/workflows/ci.yml`, `.github/workflows/security.yml`
- Research: `research/algeria-cameras.json`
- Evidence: `artifacts/veylsint-home-desktop.png`, `artifacts/veylsint-home-mobile.png`
- Hygiene: `.gitignore`

## 3. Test results

| Suite | Result |
|-------|--------|
| Backend (all tests, `python -m pytest` in `api/`) | **93 passed** (includes both originally failing tests) |
| Frontend (`npm test`) | **10 passed** |
| Production build (`npm run build`) | **passed** (chunk-size warning only) |
| Visual / E2E (`npx playwright test e2e/recovery.spec.ts`) | **4 passed** |
| GitHub Actions CI | **passed** |
| GitHub Actions Deploy VEYLSINT to GitHub Pages | **passed** |
| GitHub Actions Deploy VEYLSINT API to Render | **passed** (deployment skipped — see §4) |

## 4. Render deployment status

- `render.yaml` and `api/Dockerfile` are in place with `autoDeploy: true`, health check `/api/health`, and a non-root multi-stage image.
- The push to GitHub succeeded, but **no Render service is currently live** for this repository:
  - No GitHub repository secrets are configured (`RENDER_DEPLOY_HOOK_URL`, `RENDER_SERVICE_NAME`, etc.), so the workflow cannot invoke the Render API.
  - `https://veylsint-api.onrender.com` and `https://veylsint.onrender.com` both return HTTP 404 (service not provisioned).
- **Action required by the operator:** link the blueprint in the Render dashboard (or add `RENDER_DEPLOY_HOOK_URL` in GitHub repository settings). Once linked, pushes auto-deploy. This cannot be completed from the CLI without Render credentials.

## 5. Backend health and map diagnostics (local verification)

- `GET /health` → `{"status":"ok","service":"veylsint-api"}` (HTTP 200)
- `GET /api/cameras` → HTTP 200, empty verified dataset with `verification_status: "unverified"`
- `GET /api/map/diagnostics` → HTTP 200, lists OSM + CartoDB tile providers, CORS config, GeoJSON endpoints
- `POST /auth/token` issues an HttpOnly cookie; `POST /auth/logout` clears it
- Rate limiting applied to public camera endpoints

## 6. Camera discoveries

No Algerian public camera coordinates could be verified. Web research was unavailable (HTTP 402) during this recovery, so `api/data/cameras.json` contains an empty, explicitly unverified dataset. No coordinates, sources, publisher names, or private/leaked feed URLs were fabricated. `research/algeria-cameras.json` records the unresolved research status.

## 7. Image investigation capabilities

- Local, honest verification: SHA-256 file hash, perceptual hash (pHash), average hash, difference hash, duplicate comparison against uploaded references
- External services (Google Lens, TinEye, Yandex, Bing Visual Search) are presented as **manual links only** — the UI does not claim automated submission
- Provenance text states clearly that no image was sent to any third party

## 8. Browser screenshots

- `artifacts/veylsint-home-desktop.png`
- `artifacts/veylsint-home-mobile.png`
- Playwright also writes per-test screenshots/trace under `test-results/` when a visual test fails; the final run had no failures.

Visual checks covered: hero + map + image investigation + backend status rendering, mobile layout without horizontal overflow, map diagnostics panel, and honest external-link presentation.

## 9. Security findings

- No shared backend secret is present in the browser bundle, localStorage, URLs, or logs; authentication uses HttpOnly/Secure/SameSite=strict cookies.
- Public read-only endpoints are rate limited; privileged actions stay server-side.
- JSON payloads are depth-limited and scanned for injection/script patterns.
- Existing security headers, SSRF checks, CORS allowlist, Trivy/GitLeaks scans remain in place.
- **Outstanding:** npm audit reports 11 vulnerabilities (2 critical, 4 high) in the Next.js `web/` dependency tree; these are pre-existing and require a separate dependency upgrade (eslint 10 is a semver-major fix for some).

## 10. Commits pushed

- `3fbbeef` — VEYLSINT production recovery: backend, secure auth, map fallback, image verification, tests, Render config
- `4534257` — Fix CI: install imagehash for recovery backend tests; make Render deploy workflow skip cleanly when secrets are absent
- `01cf710` — Fix original failing tests: enforce JSON depth limit; init DB schema in test config; CI installs both requirements sets
- `ed64cfc` — Fix Security workflow: publish non-SARIF tool reports as artifacts
- `348edb3` — Fix Safety 3.x invocation in Security workflow (redirect JSON to file)

## 11. Live URLs

- Repository: https://github.com/dricitakieddine/veylsint
- Frontend (GitHub Pages): https://dricitakieddine.github.io/veylsint/ — **HTTP 200 verified**
- GitHub Actions: https://github.com/dricitakieddine/veylsint/actions
- Render API: **not provisioned** (see §4)
