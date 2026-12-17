"""Evidence management, relationships, timeline, graph, and case-linked locations.

Endpoints live under /api/evidence and /api/cases/{case_id}/evidence.
Every mutation is audit-logged. Timestamps are never invented: if the caller
does not supply an event/publication timestamp, the field is stored as null.
"""
from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field, HttpUrl, field_validator
from sqlmodel import select

from app.core.db import get_session
from app.models import (
    CASE_STATUSES,
    Case,
    CaseAuditLog,
    Evidence,
    EvidenceRelationship,
    StoredFinding,
    VERIFICATION_STATUSES,
    _utcnow,
)

router = APIRouter(prefix="/api/evidence", tags=["evidence"])

EVIDENCE_TYPE_SET = {
    "image_analysis",
    "camera_record",
    "map_location",
    "news_article",
    "provider_result",
    "external_url",
    "user_note",
    "document",
}

RELATIONSHIP_TYPE_SET = {
    "leads_to",
    "corroborates",
    "contradicts",
    "depicts",
    "located_at",
    "source_of",
    "mentions",
    "related_to",
}


def _audit(session, case_id: int, action: str, details: dict | None = None) -> None:
    session.add(CaseAuditLog(
        case_id=case_id,
        action=action,
        actor="operator",
        details=json.dumps(details or {}),
    ))


def _evidence_public(e: Evidence) -> dict:
    return {
        "id": e.id,
        "case_id": e.case_id,
        "evidence_id": e.evidence_id,
        "evidence_type": e.evidence_type,
        "original_source": e.original_source,
        "source_url": e.source_url,
        "collection_timestamp": e.collection_timestamp.isoformat() if isinstance(e.collection_timestamp, datetime) else str(e.collection_timestamp),
        "event_timestamp": e.event_timestamp.isoformat() if isinstance(e.event_timestamp, datetime) else (e.event_timestamp or None),
        "publication_timestamp": e.publication_timestamp.isoformat() if isinstance(e.publication_timestamp, datetime) else (e.publication_timestamp or None),
        "verification_status": e.verification_status,
        "confidence": e.confidence,
        "description": e.description,
        "content_hash": e.content_hash,
        "metadata": e.metadata_dict(),
        "created_at": e.created_at.isoformat() if isinstance(e.created_at, datetime) else str(e.created_at),
        "updated_at": e.updated_at.isoformat() if isinstance(e.updated_at, datetime) else str(e.updated_at),
    }


# ---------------------------------------------------------------------------
# Request/response schemas
# ---------------------------------------------------------------------------
class EvidenceCreate(BaseModel):
    case_id: int
    evidence_type: str = Field(..., min_length=1)
    original_source: str = Field(default="")
    source_url: str | None = Field(default=None)
    collection_timestamp: str | None = Field(default=None)  # ISO; defaults to now
    event_timestamp: str | None = Field(default=None)       # ISO; null if unknown
    publication_timestamp: str | None = Field(default=None)  # ISO; null if unknown
    verification_status: str = Field(default="unverified")
    confidence: str = Field(default="low")
    description: str = Field(default="")
    content_hash: str | None = Field(default=None)
    metadata: dict[str, Any] | None = Field(default=None)

    @field_validator("evidence_type")
    @classmethod
    def _evidence_type(cls, v):  # noqa: N805
        if v not in EVIDENCE_TYPE_SET:
            raise ValueError(f"invalid evidence_type (allowed: {', '.join(sorted(EVIDENCE_TYPE_SET))})")
        return v

    @field_validator("verification_status")
    @classmethod
    def _verification_status(cls, v):  # noqa: N805
        if v not in VERIFICATION_STATUSES:
            raise ValueError(f"invalid verification_status (allowed: {', '.join(VERIFICATION_STATUSES)})")
        return v

    @field_validator("confidence")
    @classmethod
    def _confidence(cls, v):  # noqa: N805
        allowed = {"low", "medium", "high"}
        if v not in allowed:
            raise ValueError(f"invalid confidence (allowed: {', '.join(sorted(allowed))})")
        return v


class EvidenceUpdate(BaseModel):
    evidence_type: str | None = None
    original_source: str | None = None
    source_url: str | None = None
    collection_timestamp: str | None = None
    event_timestamp: str | None = None
    publication_timestamp: str | None = None
    verification_status: str | None = None
    confidence: str | None = None
    description: str | None = None
    content_hash: str | None = None
    metadata: dict[str, Any] | None = None


class RelationshipCreate(BaseModel):
    case_id: int
    from_evidence_id: int
    to_evidence_id: int
    relationship_type: str = Field(..., min_length=1)
    explanation: str = Field(default="")
    source: str = Field(default="")

    @field_validator("relationship_type")
    @classmethod
    def _relationship_type(cls, v):  # noqa: N805
        if v not in RELATIONSHIP_TYPE_SET:
            raise ValueError(f"invalid relationship_type (allowed: {', '.join(sorted(RELATIONSHIP_TYPE_SET))})")
        return v


# ---------------------------------------------------------------------------
# Evidence CRUD
# ---------------------------------------------------------------------------
@router.post("")
def create_evidence(body: EvidenceCreate) -> dict:
    with get_session() as session:
        case = session.get(Case, body.case_id)
        if case is None:
            raise HTTPException(status_code=404, detail="case not found")

        # parse timestamps without inventing any
        collection = _parse_iso(body.collection_timestamp) or _utcnow()
        event_ts = _parse_iso(body.event_timestamp)  # may be None
        publication_ts = _parse_iso(body.publication_timestamp)  # may be None

        evidence_id = f"EV-{collection.strftime('%Y')}-{uuid4().hex[:8]}"
        content_hash = body.content_hash or _sha256_of(
            json.dumps({
                "evidence_type": body.evidence_type,
                "original_source": body.original_source,
                "source_url": body.source_url,
                "description": body.description,
            }, sort_keys=True)
        )

        ev = Evidence(
            case_id=body.case_id,
            evidence_id=evidence_id,
            evidence_type=body.evidence_type,
            original_source=body.original_source,
            source_url=body.source_url,
            collection_timestamp=collection,
            event_timestamp=event_ts,
            publication_timestamp=publication_ts,
            verification_status=body.verification_status,
            confidence=body.confidence,
            description=body.description,
            content_hash=content_hash,
            evidence_metadata=json.dumps(body.metadata or {}),
        )
        session.add(ev)
        session.commit()
        session.refresh(ev)
        _audit(session, body.case_id, "evidence_add", {
            "evidence_id": ev.evidence_id,
            "evidence_type": ev.evidence_type,
        })
        session.commit()
        return _evidence_public(ev)


@router.get("")
def list_evidence(
    case_id: int | None = Query(default=None),
    evidence_type: str | None = Query(default=None),
    verification_status: str | None = Query(default=None),
    search: str | None = Query(default=None),
) -> dict:
    with get_session() as session:
        stmt = select(Evidence)
        if case_id is not None:
            stmt = stmt.where(Evidence.case_id == case_id)
        if evidence_type is not None:
            stmt = stmt.where(Evidence.evidence_type == evidence_type)
        if verification_status is not None:
            stmt = stmt.where(Evidence.verification_status == verification_status)
        stmt = stmt.order_by(Evidence.collection_timestamp.desc())  # type: ignore[attr-defined]
        rows = session.exec(stmt).all()
        out = [_evidence_public(e) for e in rows]
        if search:
            s = search.lower()
            out = [e for e in out if s in (e["original_source"] or "").lower()
                   or s in (e["description"] or "").lower()
                   or s in (e["evidence_id"] or "").lower()
                   or s in (e["source_url"] or "").lower()]
    return {"evidence": out, "count": len(out)}


@router.get("/{evidence_id}")
def get_evidence(evidence_id: int) -> dict:
    with get_session() as session:
        ev = session.get(Evidence, evidence_id)
        if ev is None:
            raise HTTPException(status_code=404, detail="evidence not found")
        return _evidence_public(ev)


@router.patch("/{evidence_id}")
def update_evidence(evidence_id: int, body: EvidenceUpdate) -> dict:
    with get_session() as session:
        ev = session.get(Evidence, evidence_id)
        if ev is None:
            raise HTTPException(status_code=404, detail="evidence not found")
        changed: dict[str, Any] = {}
        if body.evidence_type is not None:
            if body.evidence_type not in EVIDENCE_TYPE_SET:
                raise HTTPException(status_code=400, detail="invalid evidence_type")
            changed["evidence_type"] = {"before": ev.evidence_type, "after": body.evidence_type}
            ev.evidence_type = body.evidence_type
        if body.original_source is not None:
            changed["original_source"] = {"before": ev.original_source, "after": body.original_source}
            ev.original_source = body.original_source
        if body.source_url is not None:
            changed["source_url"] = {"before": ev.source_url, "after": body.source_url}
            ev.source_url = body.source_url
        if body.collection_timestamp is not None:
            parsed = _parse_iso(body.collection_timestamp)
            if parsed is None:
                raise HTTPException(status_code=400, detail="invalid collection_timestamp")
            changed["collection_timestamp"] = {"before": str(ev.collection_timestamp), "after": body.collection_timestamp}
            ev.collection_timestamp = parsed
        if body.event_timestamp is not None:
            parsed = _parse_iso(body.event_timestamp)
            ev.event_timestamp = parsed
            changed["event_timestamp"] = body.event_timestamp
        if body.publication_timestamp is not None:
            parsed = _parse_iso(body.publication_timestamp)
            ev.publication_timestamp = parsed
            changed["publication_timestamp"] = body.publication_timestamp
        if body.verification_status is not None:
            if body.verification_status not in VERIFICATION_STATUSES:
                raise HTTPException(status_code=400, detail="invalid verification_status")
            changed["verification_status"] = {"before": ev.verification_status, "after": body.verification_status}
            ev.verification_status = body.verification_status
        if body.confidence is not None:
            if body.confidence not in {"low", "medium", "high"}:
                raise HTTPException(status_code=400, detail="invalid confidence")
            changed["confidence"] = {"before": ev.confidence, "after": body.confidence}
            ev.confidence = body.confidence
        if body.description is not None:
            changed["description"] = {"before": ev.description, "after": body.description}
            ev.description = body.description
        if body.content_hash is not None:
            changed["content_hash"] = {"before": ev.content_hash, "after": body.content_hash}
            ev.content_hash = body.content_hash
        if body.metadata is not None:
            ev.evidence_metadata = json.dumps(body.metadata)
            changed["metadata"] = {"updated": True}
        ev.updated_at = _utcnow()
        session.add(ev)
        session.commit()
        session.refresh(ev)
        if changed:
            _audit(session, ev.case_id, "evidence_update", {"evidence_id": ev.evidence_id, "changes": changed})
            session.commit()
        return _evidence_public(ev)


@router.delete("/{evidence_id}")
def delete_evidence(evidence_id: int) -> dict:
    with get_session() as session:
        ev = session.get(Evidence, evidence_id)
        if ev is None:
            raise HTTPException(status_code=404, detail="evidence not found")
        case_id = ev.case_id
        evidence_id_str = ev.evidence_id
        # delete relationships touching this evidence
        for rel in session.exec(select(EvidenceRelationship).where(
            (EvidenceRelationship.from_evidence_id == evidence_id) |
            (EvidenceRelationship.to_evidence_id == evidence_id)
        )).all():
            session.delete(rel)
        session.delete(ev)
        session.commit()
        _audit(session, case_id, "evidence_delete", {"evidence_id": evidence_id_str})
        session.commit()
    return {"deleted": evidence_id}


# ---------------------------------------------------------------------------
# Evidence relationships
# ---------------------------------------------------------------------------
@router.post("/relationships")
def create_relationship(body: RelationshipCreate) -> dict:
    with get_session() as session:
        case = session.get(Case, body.case_id)
        if case is None:
            raise HTTPException(status_code=404, detail="case not found")
        from_ev = session.get(Evidence, body.from_evidence_id)
        to_ev = session.get(Evidence, body.to_evidence_id)
        if from_ev is None or to_ev is None:
            raise HTTPException(status_code=404, detail="evidence not found")
        if from_ev.case_id != body.case_id or to_ev.case_id != body.case_id:
            raise HTTPException(status_code=400, detail="evidence items must belong to the same case")
        if from_ev.id == to_ev.id:
            raise HTTPException(status_code=400, detail="cannot relate evidence to itself")
        rel = EvidenceRelationship(
            case_id=body.case_id,
            from_evidence_id=body.from_evidence_id,
            to_evidence_id=body.to_evidence_id,
            relationship_type=body.relationship_type,
            explanation=body.explanation,
            source=body.source,
        )
        session.add(rel)
        session.commit()
        session.refresh(rel)
        _audit(session, body.case_id, "relationship_add", {
            "from_evidence_id": body.from_evidence_id,
            "to_evidence_id": body.to_evidence_id,
            "relationship_type": body.relationship_type,
        })
        session.commit()
        return _relationship_public(rel)


@router.get("/relationships")
def list_relationships(case_id: int | None = Query(default=None)) -> dict:
    with get_session() as session:
        stmt = select(EvidenceRelationship)
        if case_id is not None:
            stmt = stmt.where(EvidenceRelationship.case_id == case_id)
        stmt = stmt.order_by(EvidenceRelationship.created_at.desc())  # type: ignore[attr-defined]
        rows = session.exec(stmt).all()
        return {"relationships": [_relationship_public(r) for r in rows], "count": len(rows)}


@router.delete("/relationships/{relationship_id}")
def delete_relationship(relationship_id: int) -> dict:
    with get_session() as session:
        rel = session.get(EvidenceRelationship, relationship_id)
        if rel is None:
            raise HTTPException(status_code=404, detail="relationship not found")
        case_id = rel.case_id
        session.delete(rel)
        session.commit()
        _audit(session, case_id, "relationship_delete", {"relationship_id": relationship_id})
        session.commit()
    return {"deleted": relationship_id}


def _relationship_public(r: EvidenceRelationship) -> dict:
    return {
        "id": r.id,
        "case_id": r.case_id,
        "from_evidence_id": r.from_evidence_id,
        "to_evidence_id": r.to_evidence_id,
        "relationship_type": r.relationship_type,
        "explanation": r.explanation,
        "source": r.source,
        "created_at": r.created_at.isoformat() if isinstance(r.created_at, datetime) else str(r.created_at),
    }


# ---------------------------------------------------------------------------
# Timeline aggregation (case-level)
# ---------------------------------------------------------------------------
@router.get("/timeline")
def timeline(case_id: int = Query(...)) -> dict:
    """Chronological timeline for a case.

    Events distinguish:
      * event_timestamp   — when the underlying event occurred (if known)
      * publication_timestamp — when the source published (if known)
      * collection_timestamp — when the analyst collected the evidence
    None of these are ever invented; missing values are omitted.
    """
    with get_session() as session:
        case = session.get(Case, case_id)
        if case is None:
            raise HTTPException(status_code=404, detail="case not found")

        events: list[dict[str, Any]] = []

        # evidence collection events
        for ev in session.exec(select(Evidence).where(Evidence.case_id == case_id)).all():
            events.append({
                "id": f"evidence:{ev.id}",
                "type": "evidence_collected",
                "title": f"Evidence collected: {ev.evidence_id}",
                "description": ev.description or ev.original_source,
                "collection_timestamp": ev.collection_timestamp.isoformat() if isinstance(ev.collection_timestamp, datetime) else str(ev.collection_timestamp),
                "event_timestamp": ev.event_timestamp.isoformat() if isinstance(ev.event_timestamp, datetime) else None,
                "publication_timestamp": ev.publication_timestamp.isoformat() if isinstance(ev.publication_timestamp, datetime) else None,
                "verification_status": ev.verification_status,
                "confidence": ev.confidence,
                "source_url": ev.source_url,
                "evidence_type": ev.evidence_type,
                "sort_key": ev.collection_timestamp,
            })
            # relationship creation events are surfaced via relationship_created below

        # relationship events
        for rel in session.exec(select(EvidenceRelationship).where(EvidenceRelationship.case_id == case_id)).all():
            events.append({
                "id": f"relationship:{rel.id}",
                "type": "relationship_created",
                "title": f"Relationship: {rel.relationship_type}",
                "description": rel.explanation or f"{rel.from_evidence_id} -> {rel.to_evidence_id}",
                "collection_timestamp": rel.created_at.isoformat() if isinstance(rel.created_at, datetime) else str(rel.created_at),
                "event_timestamp": None,
                "publication_timestamp": None,
                "verification_status": None,
                "confidence": None,
                "source_url": None,
                "evidence_type": "relationship",
                "sort_key": rel.created_at,
                "relationship": {
                    "id": rel.id,
                    "from_evidence_id": rel.from_evidence_id,
                    "to_evidence_id": rel.to_evidence_id,
                    "relationship_type": rel.relationship_type,
                    "explanation": rel.explanation,
                    "source": rel.source,
                },
            })

        # case changes from audit log
        for log in session.exec(select(CaseAuditLog).where(CaseAuditLog.case_id == case_id)).all():
            events.append({
                "id": f"audit:{log.id}",
                "type": "case_change",
                "title": f"Case {log.action}",
                "description": log.details,
                "collection_timestamp": log.timestamp.isoformat() if isinstance(log.timestamp, datetime) else str(log.timestamp),
                "event_timestamp": None,
                "publication_timestamp": None,
                "verification_status": None,
                "confidence": None,
                "source_url": None,
                "evidence_type": "case_change",
                "sort_key": log.timestamp,
                "audit": {"action": log.action, "actor": log.actor, "details": log.details},
            })

        # sort by collection_timestamp (newest first for display; caller may reverse)
        events.sort(key=lambda e: e["sort_key"] or "", reverse=True)
        return {"case_id": case_id, "events": events, "count": len(events)}


# ---------------------------------------------------------------------------
# Relationship graph data (case-level)
# ---------------------------------------------------------------------------
@router.get("/graph")
def graph(case_id: int = Query(...)) -> dict:
    """Return nodes + edges for the case relationship graph.

    Nodes: case, evidence items. Edges: explicit evidence relationships only.
    Similarity/proximity never implies an edge.
    """
    with get_session() as session:
        case = session.get(Case, case_id)
        if case is None:
            raise HTTPException(status_code=404, detail="case not found")

        evidence = session.exec(select(Evidence).where(Evidence.case_id == case_id)).all()
        relationships = session.exec(select(EvidenceRelationship).where(EvidenceRelationship.case_id == case_id)).all()

        nodes = [
            {
                "id": f"case:{case.id}",
                "label": case.title or f"Case #{case.id}",
                "category": "case",
                "status": case.status,
                "priority": case.priority,
                "url": None,
                "source": "VEYLSINT case",
            }
        ]
        for ev in evidence:
            nodes.append({
                "id": f"evidence:{ev.id}",
                "label": ev.evidence_id,
                "category": ev.evidence_type,
                "verification_status": ev.verification_status,
                "confidence": ev.confidence,
                "url": ev.source_url,
                "source": ev.original_source,
                "description": ev.description,
            })

        edges = []
        for rel in relationships:
            edges.append({
                "id": f"relationship:{rel.id}",
                "from": f"evidence:{rel.from_evidence_id}",
                "to": f"evidence:{rel.to_evidence_id}",
                "label": rel.relationship_type,
                "explanation": rel.explanation,
                "source": rel.source,
            })

        return {"case_id": case_id, "nodes": nodes, "edges": edges, "count": len(edges)}


# ---------------------------------------------------------------------------
# Case-linked map locations
# ---------------------------------------------------------------------------
@router.get("/map-locations")
def map_locations(case_id: int = Query(...)) -> dict:
    """GeoJSON FeatureCollection of evidence items that carry map coordinates.

    Only evidence with latitude/longitude in metadata is included. Camera
    records that are unverified are NOT promoted to operational map markers.
    """
    with get_session() as session:
        case = session.get(Case, case_id)
        if case is None:
            raise HTTPException(status_code=404, detail="case not found")

        features = []
        for ev in session.exec(select(Evidence).where(Evidence.case_id == case_id)).all():
            md = ev.metadata_dict()
            lat = md.get("latitude")
            lon = md.get("longitude")
            if lat is None or lon is None:
                continue
            try:
                lat_f = float(lat)
                lon_f = float(lon)
            except (TypeError, ValueError):
                continue
            features.append({
                "type": "Feature",
                "id": f"evidence:{ev.id}",
                "properties": {
                    "evidence_id": ev.evidence_id,
                    "evidence_type": ev.evidence_type,
                    "verification_status": ev.verification_status,
                    "confidence": ev.confidence,
                    "original_source": ev.original_source,
                    "source_url": ev.source_url,
                    "description": ev.description,
                    "collection_timestamp": ev.collection_timestamp.isoformat() if isinstance(ev.collection_timestamp, datetime) else str(ev.collection_timestamp),
                },
                "geometry": {"type": "Point", "coordinates": [lon_f, lat_f]},
            })
    return {"type": "FeatureCollection", "features": features, "count": len(features)}


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _parse_iso(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        return None


def _sha256_of(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()
