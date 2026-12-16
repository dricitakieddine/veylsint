import { useEffect, useRef, useState, type CSSProperties } from "react";
import { MapContainer, TileLayer, Marker, Popup, GeoJSON } from "react-leaflet";
import { GeoJSON as LeafletGeoJSON } from "leaflet";
import L from "leaflet";
import { Camera, getMapDiagnostics, listCameras } from "../../lib/api";

// Prevent default Leaflet marker icon images from 404ing in the bundled app.
const DEFAULT_ICON = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  shadowSize: [41, 41],
});
L.Marker.prototype.options.icon = DEFAULT_ICON;

const ALGERIA_CENTER: [number, number] = [28.0339, 1.6596];
const DEFAULT_ZOOM = 5;

interface GlobalMapProps {
  className?: string;
  style?: CSSProperties;
  height?: string;
}

/**
 * Camera marker rendered on the map.
 */
function CameraMarker({ camera }: { camera: Camera }) {
  const position: [number, number] = [camera.lat, camera.lon];
  return (
    <Marker position={position} icon={DEFAULT_ICON}>
      <Popup>
        <div className="camera-popup">
          <h4>{camera.name}</h4>
          <p className="mono muted">{camera.city}</p>
          <p className="mono muted">{camera.source}</p>
        </div>
      </Popup>
    </Marker>
  );
}

/**
 * GeoJSON camera layer loaded from the public /api/cameras endpoint.
 * Falls back gracefully when no camera data exists (unverified research).
 */
function CameraLayer() {
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [error, setError] = useState<string | null>(null);
  const geoJsonRef = useRef<LeafletGeoJSON | null>(null);

  useEffect(() => {
    let cancelled = false;
    listCameras()
      .then((data) => {
        if (!cancelled) setCameras(data.cameras ?? []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) return null;

  const data = {
    type: "FeatureCollection" as const,
    features: cameras.map((camera) => ({
      type: "Feature" as const,
      properties: camera,
      geometry: {
        type: "Point" as const,
        coordinates: [camera.lon, camera.lat],
      },
    })),
  };

  return (
    <GeoJSON
      data={data}
      onEachFeature={(feature, layer) => {
        const c = (feature.properties as unknown) as Camera;
        layer.bindPopup(
          `<div class="camera-popup"><h4>${c.name}</h4><p class="mono muted">${c.city}</p><p class="mono muted">${c.source}</p></div>`,
        );
      }}
      pointToLayer={(_feature, latlng) => L.marker([latlng.lat, latlng.lng], { icon: DEFAULT_ICON })}
    />
  );
}

/**
 * Tile layer with automatic basemap fallback. If the primary OpenStreetMap
 * tile URL fails to load, CartoDB Positron is used instead.
 */
function BasemapWithFallback() {
  const [primaryFailed, setPrimaryFailed] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // The TileLayer component does not expose onTileError, so we manage the
  // fallback at the MapContainer level by attempting to load a primary tile
  // image and switching on failure.
  useEffect(() => {
    const img = new Image();
    img.onload = () => setPrimaryFailed(false);
    img.onerror = () => setPrimaryFailed(true);
    img.src = "https://tile.openstreetmap.org/5/16/12.png";
  }, []);

  if (!primaryFailed) {
    return (
      <TileLayer
        attribution="© OpenStreetMap contributors"
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
    );
  }
  return (
    <TileLayer
      attribution="© CartoDB"
      url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
      maxZoom={19}
    />
  );
}

/**
 * Diagnostic panel showing map diagnostics from /api/map/diagnostics.
 * Collapsed by default; expandable for debugging tile/CORS/GeoJSON issues.
 */
function MapDiagnostics() {
  const [data, setData] = useState<Awaited<ReturnType<typeof getMapDiagnostics>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const toggleOpen = () => setOpen((o) => !o);

  useEffect(() => {
    let cancelled = false;
    getMapDiagnostics()
      .then((d) => {
        if (!cancelled) {
          setData(d);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return null;
  if (error) {
    return (
      <button
        type="button"
        onClick={toggleOpen}
        className="button button-outline map-diagnostics-toggle"
        aria-label="Map diagnostics unavailable"
      >
        Map diagnostics unavailable
      </button>
    );
  }
  if (!data) return null;

  return (
    <section className={`map-diagnostics ${open ? "is-open" : ""}`}>
      <button
        type="button"
        onClick={toggleOpen}
        className="map-diagnostics-toggle"
        aria-expanded={open}
        aria-label="Toggle map diagnostics"
      >
        {open ? "Hide diagnostics" : "Map diagnostics"}
        <span className="mono muted">· {data.tile_providers.length} tile provider(s)</span>
      </button>
      {open && (
        <div className="map-diagnostics-body">
          <h5>Tile providers</h5>
          <ul>
            {data.tile_providers.map((p, i) => (
              <li key={i}>
                {p.name}{p.fallback ? " (fallback)" : ""}
                <br />
                <span className="mono muted">{p.url}</span>
              </li>
            ))}
          </ul>
          <h5>CORS</h5>
          <p className="mono muted">
            Allowed origin: {data.cors.allowed_origin} · credentials:
            {String(data.cors.credentials)}
          </p>
          <h5>GeoJSON</h5>
          <p className="mono muted">{data.geojson.note}</p>
          <p className="mono muted">Endpoint: {data.diagnostics_endpoint}</p>
        </div>
      )}
    </section>
  );
}

export function GlobalMap({ className, style, height = "500px" }: GlobalMapProps) {
  return (
    <div className="global-map-wrapper" style={{ height, ...style }}>
      <MapContainer
        center={ALGERIA_CENTER}
        zoom={DEFAULT_ZOOM}
        zoomControl={true}
        attributionControl={true}
        className="leaflet-map"
      >
        <BasemapWithFallback />
        <CameraLayer />
        <MapDiagnostics />
      </MapContainer>
    </div>
  );
}

export default GlobalMap;
