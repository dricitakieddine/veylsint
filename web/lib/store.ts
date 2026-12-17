/**
 * Local workspace persistence.
 *
 * The public static build is a single-operator workstation: investigations,
 * cases, notes and preferences live in this browser. Nothing is uploaded.
 */
import type { CaseInfo, Finding, Investigation, Prefs, StoredFinding, TimelineEvent, GraphData, MapLocationsResponse, CaseAuditResponse } from "./types";

const INV_KEY = "veylsint.investigations.v1";
const CASE_KEY = "veylsint.cases.v1";
const PREFS_KEY = "veylsint.prefs.v1";

const MAX_INVESTIGATIONS = 80;

export const DEFAULT_PREFS: Prefs = {
  theme: "dark",
  reduceMotion: false,
  exportFormat: "html",
  exportIncludeRaw: false,
  exportRedact: false,
  defaultSources: [],
};

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota or private mode: keep the in-memory UI usable */
  }
}

export function uid(): number {
  return Date.now() + Math.floor(Math.random() * 1000);
}

/* ------------------------------- preferences ------------------------------ */

export function loadPrefs(): Prefs {
  return { ...DEFAULT_PREFS, ...read<Partial<Prefs>>(PREFS_KEY, {}) };
}

export function savePrefs(prefs: Prefs): void {
  write(PREFS_KEY, prefs);
}

/* ------------------------------ investigations ---------------------------- */

export function loadInvestigations(): Investigation[] {
  const list = read<Investigation[]>(INV_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function saveInvestigation(investigation: Investigation): Investigation[] {
  const list = loadInvestigations().filter((item) => item.id !== investigation.id);
  list.unshift(investigation);
  const capped = list.slice(0, MAX_INVESTIGATIONS);
  write(INV_KEY, capped);
  return capped;
}

export function getInvestigation(id: string): Investigation | undefined {
  return loadInvestigations().find((item) => item.id === id);
}

export function deleteInvestigation(id: string): Investigation[] {
  const list = loadInvestigations().filter((item) => item.id !== id);
  write(INV_KEY, list);
  return list;
}

export function clearInvestigations(): void {
  write(INV_KEY, []);
}

/* ---------------------------------- cases --------------------------------- */

export function loadCases(): CaseInfo[] {
  const list = read<CaseInfo[]>(CASE_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function saveCases(cases: CaseInfo[]): void {
  write(CASE_KEY, cases);
}

export function getCase(id: number): CaseInfo | undefined {
  return loadCases().find((item) => item.id === id);
}

export function createCaseFromInvestigation(investigation: Investigation, title?: string): CaseInfo {
  const id = uid();
  const createdAt = new Date().toISOString();
  const findings: StoredFinding[] = investigation.findings.map((finding, index) => ({
    ...finding,
    id: id + index + 1,
    case_id: id,
    note: finding.note || "",
    starred: false,
    tags: [],
    added_at: createdAt,
  }));
  const caseInfo: CaseInfo = {
    id,
    title: title?.trim() || `${investigation.type}: ${investigation.query}`,
    query: investigation.query,
    selector_type: investigation.type,
    notes: investigation.notes || "",
    archived: false,
    modules_used: investigation.sources,
    created_at: createdAt,
    updated_at: createdAt,
    finding_count: findings.length,
    findings,
  };
  const cases = loadCases();
  cases.unshift(caseInfo);
  saveCases(cases);
  return caseInfo;
}

export function addFindingsToCase(caseId: number, findings: Finding[]): CaseInfo | undefined {
  const cases = loadCases();
  const target = cases.find((item) => item.id === caseId);
  if (!target) return undefined;
  const existing = target.findings || [];
  const base = uid();
  const added: StoredFinding[] = findings.map((finding, index) => ({
    ...finding,
    id: base + index + 1,
    case_id: caseId,
    note: finding.note || "",
    starred: false,
    tags: [],
    added_at: new Date().toISOString(),
  }));
  target.findings = [...existing, ...added];
  target.finding_count = target.findings.length;
  target.updated_at = new Date().toISOString();
  saveCases(cases);
  return target;
}

export function updateCase(caseId: number, patch: Partial<Pick<CaseInfo, "title" | "notes" | "archived">>): CaseInfo | undefined {
  const cases = loadCases();
  const target = cases.find((item) => item.id === caseId);
  if (!target) return undefined;
  Object.assign(target, patch);
  target.updated_at = new Date().toISOString();
  saveCases(cases);
  return target;
}

export function updateStoredFinding(
  caseId: number,
  findingId: number,
  patch: Partial<Pick<StoredFinding, "note" | "starred" | "tags">>
): CaseInfo | undefined {
  const cases = loadCases();
  const target = cases.find((item) => item.id === caseId);
  if (!target) return undefined;
  const finding = target.findings?.find((item) => item.id === findingId);
  if (!finding) return target;
  Object.assign(finding, patch);
  target.updated_at = new Date().toISOString();
  saveCases(cases);
  return target;
}

export function deleteStoredFinding(caseId: number, findingId: number): CaseInfo | undefined {
  const cases = loadCases();
  const target = cases.find((item) => item.id === caseId);
  if (!target) return undefined;
  target.findings = (target.findings || []).filter((item) => item.id !== findingId);
  target.finding_count = target.findings.length;
  target.updated_at = new Date().toISOString();
  saveCases(cases);
  return target;
}

export function deleteCase(caseId: number): CaseInfo[] {
  const cases = loadCases().filter((item) => item.id !== caseId);
  saveCases(cases);
  return cases;
}

export function clearAllLocalData(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(INV_KEY);
  window.localStorage.removeItem(CASE_KEY);
  window.localStorage.removeItem(PREFS_KEY);
}

/* --------------------------------- stats ---------------------------------- */

export interface WorkspaceStats {
  investigations: number;
  findings: number;
  cases: number;
  archived: number;
  last7Days: Array<{ day: string; count: number }>;
  uniqueSelectors: number;
  sourcesUsed: number;
}

export function loadStats(): WorkspaceStats {
  const investigations = loadInvestigations();
  const cases = loadCases();
  const days: Array<{ day: string; count: number }> = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const day = new Date(now);
    day.setDate(now.getDate() - i);
    const key = day.toISOString().slice(0, 10);
    days.push({
      day: key,
      count: investigations.filter((item) => item.createdAt.slice(0, 10) === key).length,
    });
  }
  return {
    investigations: investigations.length,
    findings: investigations.reduce((sum, item) => sum + item.findings.length, 0),
    cases: cases.length,
    archived: cases.filter((item) => item.archived).length,
    last7Days: days,
    uniqueSelectors: new Set(investigations.map((item) => `${item.type}:${item.query}`)).size,
    sourcesUsed: new Set(investigations.flatMap((item) => item.sources)).size,
  };
}

/* ---------------------------- backend API client --------------------------- */

const API_BASE = (typeof window !== "undefined"
  ? (window as any).__VITE_API_BASE_URL__
  : "") || "http://127.0.0.1:8002";

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`API ${res.status}: ${txt}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

/** ---- Cases (backend as authoritative source) ---- */
export async function fetchCases(params?: {
  search?: string;
  archived?: boolean;
  status?: string;
  priority?: string;
  from_date?: string;
  to_date?: string;
}): Promise<{ cases: CaseInfo[]; count: number }> {
  const usp = new URLSearchParams();
  if (params?.search) usp.set("search", params.search);
  if (params?.archived !== undefined) usp.set("archived", String(params.archived));
  if (params?.status) usp.set("status", params.status);
  if (params?.priority) usp.set("priority", params.priority);
  if (params?.from_date) usp.set("from_date", params.from_date);
  if (params?.to_date) usp.set("to_date", params.to_date);
  return api(`/api/cases?${usp.toString()}`);
}

export async function fetchCase(caseId: number): Promise<CaseInfo> {
  return api(`/api/cases/${caseId}`);
}

export async function createCaseApi(body: {
  title?: string;
  query?: string;
  selector_type?: string;
  notes?: string;
  modules_used?: string[];
  reference?: string;
  status?: string;
  priority?: string;
  tags?: string[];
}): Promise<CaseInfo> {
  return api("/api/cases", { method: "POST", body: JSON.stringify(body) });
}

export async function updateCaseApi(caseId: number, body: {
  title?: string;
  query?: string;
  selector_type?: string;
  notes?: string;
  archived?: boolean;
  modules_used?: string[];
  reference?: string;
  status?: string;
  priority?: string;
  tags?: string[];
}): Promise<CaseInfo> {
  return api(`/api/cases/${caseId}`, { method: "PATCH", body: JSON.stringify(body) });
}

export async function archiveCaseApi(caseId: number): Promise<CaseInfo> {
  return api(`/api/cases/${caseId}/archive`, { method: "PATCH" });
}

export async function restoreCaseApi(caseId: number): Promise<CaseInfo> {
  return api(`/api/cases/${caseId}/restore`, { method: "PATCH" });
}

export async function deleteCaseApi(caseId: number): Promise<{ deleted: number }> {
  return api(`/api/cases/${caseId}?confirm=true`, { method: "DELETE" });
}

export async function fetchCaseAudit(caseId: number): Promise<CaseAuditResponse> {
  return api(`/api/cases/${caseId}/audit`);
}

/** ---- Findings ---- */
export async function addFindingApi(caseId: number, finding: {
  source: string;
  category: string;
  label: string;
  value: string;
  url?: string;
  confidence?: string;
  fetched_at?: string;
  raw_ref?: string;
  note?: string;
  starred?: boolean;
  tags?: string[];
}): Promise<StoredFinding> {
  return api(`/api/cases/${caseId}/findings`, { method: "POST", body: JSON.stringify(finding) });
}

export async function updateFindingApi(
  caseId: number,
  findingId: number,
  patch: { note?: string; starred?: boolean; tags?: string[]; label?: string; value?: string }
): Promise<StoredFinding> {
  return api(`/api/cases/${caseId}/findings/${findingId}`, { method: "PATCH", body: JSON.stringify(patch) });
}

export async function deleteFindingApi(caseId: number, findingId: number): Promise<{ deleted: number }> {
  return api(`/api/cases/${caseId}/findings/${findingId}`, { method: "DELETE" });
}

/** ---- Evidence ---- */
export async function fetchEvidence(params: {
  case_id?: number;
  evidence_type?: string;
  verification_status?: string;
  search?: string;
}): Promise<{ evidence: any[]; count: number }> {
  const usp = new URLSearchParams();
  if (params.case_id !== undefined) usp.set("case_id", String(params.case_id));
  if (params.evidence_type) usp.set("evidence_type", params.evidence_type);
  if (params.verification_status) usp.set("verification_status", params.verification_status);
  if (params.search) usp.set("search", params.search);
  return api(`/api/evidence?${usp.toString()}`);
}

export async function fetchEvidenceItem(evidenceId: number): Promise<any> {
  return api(`/api/evidence/${evidenceId}`);
}

export async function createEvidenceApi(body: any): Promise<any> {
  return api("/api/evidence", { method: "POST", body: JSON.stringify(body) });
}

export async function updateEvidenceApi(evidenceId: number, body: any): Promise<any> {
  return api(`/api/evidence/${evidenceId}`, { method: "PATCH", body: JSON.stringify(body) });
}

export async function deleteEvidenceApi(evidenceId: number): Promise<{ deleted: number }> {
  return api(`/api/evidence/${evidenceId}`, { method: "DELETE" });
}

/** ---- Relationships ---- */
export async function fetchRelationships(caseId: number): Promise<{ relationships: any[]; count: number }> {
  return api(`/api/evidence/relationships?case_id=${caseId}`);
}

export async function createRelationshipApi(body: any): Promise<any> {
  return api("/api/evidence/relationships", { method: "POST", body: JSON.stringify(body) });
}

export async function deleteRelationshipApi(relationshipId: number): Promise<{ deleted: number }> {
  return api(`/api/evidence/relationships/${relationshipId}`, { method: "DELETE" });
}

/** ---- Timeline ---- */
export async function fetchTimeline(caseId: number): Promise<{ case_id: number; events: TimelineEvent[]; count: number }> {
  return api(`/api/evidence/timeline?case_id=${caseId}`);
}

/** ---- Graph ---- */
export async function fetchGraph(caseId: number): Promise<GraphData> {
  return api(`/api/evidence/graph?case_id=${caseId}`);
}

/** ---- Map locations ---- */
export async function fetchMapLocations(caseId: number): Promise<MapLocationsResponse> {
  return api(`/api/evidence/map-locations?case_id=${caseId}`);
}

/** ---- Exports ---- */
export async function exportCaseJson(caseId: number): Promise<Blob> {
  const res = await fetch(`${API_BASE}/api/cases/${caseId}/export.json`);
  if (!res.ok) throw new Error(`Export failed: ${res.status}`);
  return res.blob();
}

export async function exportCaseCsv(caseId: number): Promise<Blob> {
  const res = await fetch(`${API_BASE}/api/cases/${caseId}/export.csv`);
  if (!res.ok) throw new Error(`Export failed: ${res.status}`);
  return res.blob();
}

export async function exportCaseHtml(caseId: number): Promise<Blob> {
  const res = await fetch(`${API_BASE}/api/cases/${caseId}/export.html`);
  if (!res.ok) throw new Error(`Export failed: ${res.status}`);
  return res.blob();
}

export async function exportCasePdf(caseId: number): Promise<Blob> {
  const res = await fetch(`${API_BASE}/api/cases/${caseId}/export.pdf`);
  if (!res.ok) throw new Error(`Export failed: ${res.status}`);
  return res.blob();
}
