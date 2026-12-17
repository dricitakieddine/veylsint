export interface WorkspaceStats {
  investigations: number;
  findings: number;
  cases: number;
  archived: number;
  last7Days: Array<{ day: string; count: number }>;
  uniqueSelectors: number;
  sourcesUsed: number;
}

export type Confidence = "verified" | "unverified";

export type SelectorType =
  | "username"
  | "email"
  | "domain"
  | "ip"
  | "phone"
  | "image"
  | "url"
  | "name"
  | "query";

export interface Finding {
  source: string;
  category: string;
  label: string;
  value: string;
  url: string | null;
  confidence: Confidence;
  fetched_at: string;
  raw_ref: string | null;
  note?: string;
}

export interface StoredFinding extends Finding {
  id: number;
  case_id: number;
  note: string;
  starred: boolean;
  tags: string[];
  added_at: string;
}

/** Backend module descriptor (kept for the self-hosted FastAPI mode). */
export interface ModuleInfo {
  key: string;
  name: string;
  description: string;
  version: string;
  selector_types: SelectorType[];
  accepts: SelectorType[];
  timeout: number;
  concurrency: number;
  internal_concurrency: number;
  cache_ttl: number;
  rate_limit_per_host: number;
  source_url: string | null;
  stub_fixture: string | null;
  enabled: boolean;
}

export interface CaseInfo {
  id: number;
  title: string;
  query: string;
  selector_type: string;
  notes: string;
  archived: boolean;
  modules_used: string[];
  created_at: string;
  updated_at: string;
  finding_count: number;
  findings?: StoredFinding[];
  // Phase 6 investigation fields
  reference?: string;
  status?: string;
  priority?: string;
  tags?: string[];
}

/** Phase 6: Evidence management */
export type EvidenceType =
  | "image_analysis"
  | "camera_record"
  | "map_location"
  | "news_article"
  | "provider_result"
  | "external_url"
  | "user_note"
  | "document";

export type VerificationStatus = "unverified" | "verified" | "disputed";
export type ConfidenceLevel = "low" | "medium" | "high";

export interface Evidence {
  id: number;
  case_id: number;
  evidence_id: string;
  evidence_type: EvidenceType;
  original_source: string;
  source_url: string | null;
  collection_timestamp: string;
  event_timestamp: string | null;
  publication_timestamp: string | null;
  verification_status: VerificationStatus;
  confidence: ConfidenceLevel;
  description: string;
  content_hash: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface EvidenceCreate {
  case_id: number;
  evidence_type: EvidenceType;
  original_source: string;
  source_url?: string;
  collection_timestamp?: string; // ISO, defaults to now
  event_timestamp?: string;      // ISO, null if unknown
  publication_timestamp?: string; // ISO, null if unknown
  verification_status?: VerificationStatus;
  confidence?: ConfidenceLevel;
  description?: string;
  content_hash?: string;
  metadata?: Record<string, unknown>;
}

export interface EvidenceUpdate {
  evidence_type?: EvidenceType;
  original_source?: string;
  source_url?: string;
  collection_timestamp?: string;
  event_timestamp?: string;
  publication_timestamp?: string;
  verification_status?: VerificationStatus;
  confidence?: ConfidenceLevel;
  description?: string;
  content_hash?: string;
  metadata?: Record<string, unknown>;
}

export type RelationshipType =
  | "leads_to"
  | "corroborates"
  | "contradicts"
  | "depicts"
  | "located_at"
  | "source_of"
  | "mentions"
  | "related_to";

export interface EvidenceRelationship {
  id: number;
  case_id: number;
  from_evidence_id: number;
  to_evidence_id: number;
  relationship_type: RelationshipType;
  explanation: string;
  source: string;
  created_at: string;
}

export interface RelationshipCreate {
  case_id: number;
  from_evidence_id: number;
  to_evidence_id: number;
  relationship_type: RelationshipType;
  explanation: string;
  source: string;
}

/** Timeline event */
export interface TimelineEvent {
  id: string;
  type: "evidence_collected" | "relationship_created" | "case_change";
  title: string;
  description: string;
  collection_timestamp: string;
  event_timestamp: string | null;
  publication_timestamp: string | null;
  verification_status: VerificationStatus | null;
  confidence: ConfidenceLevel | null;
  source_url: string | null;
  evidence_type: string;
  sort_key: string;
  evidence_id?: number;
  relationship?: {
    id: number;
    from_evidence_id: number;
    to_evidence_id: number;
    relationship_type: string;
    explanation: string;
    source: string;
  };
  audit?: {
    action: string;
    actor: string;
    details: string;
  };
}

/** Graph data for relationship visualization */
export interface GraphNode {
  id: string;
  label: string;
  category: string;
  status?: string;
  priority?: string;
  verification_status?: VerificationStatus;
  confidence?: ConfidenceLevel;
  url?: string | null;
  source?: string;
  description?: string;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  explanation: string;
  source: string;
}

export interface GraphData {
  case_id: number;
  nodes: GraphNode[];
  edges: GraphEdge[];
  count: number;
}

/** Map location GeoJSON */
export interface MapLocationFeature {
  type: "Feature";
  id: string;
  properties: {
    evidence_id: string;
    evidence_type: string;
    verification_status: VerificationStatus;
    confidence: ConfidenceLevel;
    original_source: string;
    source_url: string | null;
    description: string;
    collection_timestamp: string;
  };
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
}

export interface MapLocationsResponse {
  type: "FeatureCollection";
  features: MapLocationFeature[];
  count: number;
}

/** Audit log entry */
export interface AuditEntry {
  id: number;
  action: string;
  actor: string;
  timestamp: string;
  details: string;
}

export interface CaseAuditResponse {
  case_id: number;
  audit: AuditEntry[];
}

export type ModuleStatus = "ok" | "timeout" | "error" | "killed" | "disabled" | "unsupported";

/** Browser-engine source descriptor. */
export interface SourceInfo {
  key: string;
  name: string;
  description: string;
  category: string;
  provider: string;
  homepage: string;
  types: SelectorType[];
  /** Public/keyless source. */
  keyless: boolean;
  /** Runs directly in the browser (CORS-friendly). */
  browser: boolean;
  /** Mirrored by the self-hosted FastAPI backend. */
  backend: boolean;
  /** Requires an optional external credential for full results. */
  optionalKey?: boolean;
  notes?: string;
}

export type SourceStatus = "idle" | "running" | "ok" | "error" | "stopped" | "skipped";

export interface SourceState {
  key: string;
  name: string;
  status: SourceStatus;
  count: number;
  error?: string;
  startedAt?: string;
  finishedAt?: string;
  durationMs?: number;
}

export interface Investigation {
  id: string;
  query: string;
  type: SelectorType;
  createdAt: string;
  finishedAt?: string;
  durationMs?: number;
  findings: Finding[];
  sources: string[];
  sourceRuns: SourceState[];
  notes: string;
  status: "running" | "complete" | "error" | "stopped";
  mode: "browser" | "backend";
}

export interface Prefs {
  theme: "dark" | "light";
  reduceMotion: boolean;
  exportFormat: "json" | "csv" | "html";
  exportIncludeRaw: boolean;
  exportRedact: boolean;
  defaultSources: string[];
}

export interface PasswordCheck {
  prefix: string;
  count: number;
  checkedAt: string;
}
