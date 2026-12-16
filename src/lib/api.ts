/** VEYLSINT API client.

All calls go to the same-origin backend (Render) so no secrets travel in the
browser bundle, localStorage, URLs, or logs. Session cookies are HttpOnly and
managed entirely by the browser; the client never reads or writes them.
*/

const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

async function request(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(input, {
      ...init,
      signal: controller.signal,
      credentials: "include", // send HttpOnly session cookies cross-origin
      headers: {
        "Accept": "application/json",
        ...init.headers,
      },
    });
    return res;
  } finally {
    clearTimeout(timeout);
  }
}

export interface Camera {
  id: string;
  name: string;
  city: string;
  country: string;
  lat: number;
  lon: number;
  source: string;
  publisher: string;
  public_status: string;
  verified_at: string | null;
  note: string;
}

export interface CamerasResponse {
  city: string;
  count: number;
  cameras: Camera[];
  source: string;
}

export interface CameraListResponse {
  cameras: Camera[];
  source: string;
  note: string;
}

export interface ImageHashes {
  sha256: string;
  phash: string;
  average_hash: string;
  dhash: string;
  width: string;
  height: string;
  format: string;
  mode: string;
}

export interface ImageInspectResult {
  ok: boolean;
  file: { name: string; size_bytes: number; content_type: string | null };
  hashes: ImageHashes;
  duplicate_of: string | null;
  manual_verification: Record<string, string>;
  provenance: { source: string; automated_external_lookup: boolean };
}

export interface ImageCompareResult {
  ok: boolean;
  file_a: { name: string | null; hashes: ImageHashes };
  file_b: { name: string | null; hashes: ImageHashes };
  identical_sha256: boolean;
  similar_phash: boolean;
  likely_duplicate: boolean;
  provenance: { method: string; automated_external_lookup: boolean };
}

export interface Health {
  status: string;
  service: string;
}

export interface Diagnostics {
  service: string;
  version: string;
  authenticated: boolean;
  rate_limit: { window_ms: number; max_requests: number };
  cors_origin: string;
  timestamp: number;
}

export interface MapDiagnostics {
  tile_providers: Array<{
    name: string;
    url: string;
    attribution: string;
    fallback: boolean;
  }>;
  cors: { allowed_origin: string; credentials: boolean };
  geojson: { available_endpoints: string[]; note: string };
  diagnostics_endpoint: string;
}

export interface AuthResult {
  ok: boolean;
}

export async function getHealth(): Promise<Health> {
  const res = await request(`${API_BASE}/health`);
  if (!res.ok) throw new Error(`Health check failed: ${res.status}`);
  return res.json();
}

export async function getDiagnostics(): Promise<Diagnostics> {
  const res = await request(`${API_BASE}/diagnostics`);
  if (!res.ok) throw new Error(`Diagnostics failed: ${res.status}`);
  return res.json();
}

export async function getMapDiagnostics(): Promise<MapDiagnostics> {
  const res = await request(`${API_BASE}/api/map/diagnostics`);
  if (!res.ok) throw new Error(`Map diagnostics failed: ${res.status}`);
  return res.json();
}

export async function listCameras(): Promise<CameraListResponse> {
  const res = await request(`${API_BASE}/api/cameras`);
  if (!res.ok) throw new Error(`Failed to load cameras: ${res.status}`);
  return res.json();
}

export async function getCamerasByCity(city: string): Promise<CamerasResponse> {
  const res = await request(`${API_BASE}/api/cameras/${encodeURIComponent(city)}`);
  if (!res.ok) throw new Error(`Failed to load cameras for ${city}: ${res.status}`);
  return res.json();
}

export async function inspectImage(file: File): Promise<ImageInspectResult> {
  const form = new FormData();
  form.append("file", file);
  const res = await request(`${API_BASE}/api/images/inspect`, { method: "POST", body: form });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Image inspection failed: ${res.status} ${detail}`);
  }
  return res.json();
}

export async function compareImages(fileA: File, fileB: File): Promise<ImageCompareResult> {
  const form = new FormData();
  form.append("file_a", fileA);
  form.append("file_b", fileB);
  const res = await request(`${API_BASE}/api/images/compare`, { method: "POST", body: form });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Image comparison failed: ${res.status} ${detail}`);
  }
  return res.json();
}

export async function loginWithAppToken(appToken: string): Promise<AuthResult> {
  const res = await request(`${API_BASE}/auth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-app-token": appToken },
  });
  if (!res.ok) throw new Error(`Authentication failed: ${res.status}`);
  return res.json();
}

export async function logout(): Promise<AuthResult> {
  const res = await request(`${API_BASE}/auth/logout`, { method: "POST" });
  if (!res.ok) throw new Error(`Logout failed: ${res.status}`);
  return res.json();
}

export async function getAuthenticated(): Promise<boolean> {
  const res = await request(`${API_BASE}/diagnostics`);
  if (!res.ok) return false;
  const data: Diagnostics = await res.json();
  return Boolean(data.authenticated);
}
