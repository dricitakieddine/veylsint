"""Case workspace: CRUD, findings, notes, tags, stars, timeline.

Phase 6 extensions: case reference, status, priority, tags, search/filter by
status and date, archive/restore with audit logging, evidence ownership.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from sqlmodel import select

from app.core.db import get_session
from app.models import (
    CASE_PRIORITIES,
    CASE_STATUSES,
    Case,
    CaseAuditLog,
    StoredFinding,
)

router = APIRouter(prefix="/api/cases", tags=["cases"])


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _audit(session, case_id: int, action: str, details: dict | None = None) -> None:
    session.add(CaseAuditLog(
        case_id=case_id,
        action=action,
        actor="operator",
        details=json.dumps(details or {}),
    ))


def _case_public(c: Case, finding_count: int = 0) -> dict:
    return {
        "id": c.id,
        "title": c.title,
        "query": c.query,
        "selector_type": c.selector_type,
        "notes": c.notes,
        "archived": c.archived,
        "reference": c.reference,
        "status": c.status,
        "priority": c.priority,
        "tags": c.tags_list(),
        "modules_used": c.modules_used_list(),
        "created_at": c.created_at.isoformat() if isinstance(c.created_at, datetime) else str(c.created_at),
        "updated_at": c.updated_at.isoformat() if isinstance(c.updated_at, datetime) else str(c.updated_at),
        "finding_count": finding_count,
    }


def _validate_status(value: str) -> str:
    if value not in CASE_STATUSES:
        raise HTTPException(status_code=400, detail=f"invalid status (allowed: {', '.join(CASE_STATUSES)})")
    return value


def _validate_priority(value: str) -> str:
    if value not in CASE_PRIORITIES:
        raise HTTPException(status_code=400, detail=f"invalid priority (allowed: {', '.join(CASE_PRIORITIES)})")
    return value


class CaseCreate(BaseModel):
    title: str = "Untitled case"
    query: str = ""
    selector_type: str = "username"
    notes: str = ""
    modules_used: list[str] = []
    reference: str = ""
    status: str = "Open"
    priority: str = "medium"
    tags: list[str] = []

    @field_validator("status")
    @classmethod
    def _status(cls, v):  # noqa: N805
        return _validate_status(v)

    @field_validator("priority")
    @classmethod
    def _priority(cls, v):  # noqa: N805
        return _validate_priority(v)


class CaseUpdate(BaseModel):
    title: str | None = None
    query: str | None = None
    selector_type: str | None = None
    notes: str | None = None
    archived: bool | None = None
    modules_used: list[str] | None = None
    reference: str | None = None
    status: str | None = None
    priority: str | None = None
    tags: list[str] | None = None

    @field_validator("status")
    @classmethod
    def _status(cls, v):  # noqa: N805
        if v is None:
            return v
        return _validate_status(v)

    @field_validator("priority")
    @classmethod
    def _priority(cls, v):  # noqa: N805
        if v is None:
            return v
        return _validate_priority(v)


@router.get("")
def list_cases(
    search: str | None = Query(default=None),
    archived: bool | None = Query(default=None),
    status: str | None = Query(default=None),
    priority: str | None = Query(default=None),
    from_date: str | None = Query(default=None),
    to_date: str | None = Query(default=None),
) -> dict:
    with get_session() as session:
        stmt = select(Case)
        if archived is not None:
            stmt = stmt.where(Case.archived == archived)
        if status is not None:
            stmt = stmt.where(Case.status == status)
        if priority is not None:
            stmt = stmt.where(Case.priority == priority)
        if from_date is not None:
            stmt = stmt.where(Case.created_at >= from_date)  # type: ignore[attr-defined]
        if to_date is not None:
            stmt = stmt.where(Case.created_at <= to_date)  # type: ignore[attr-defined]
        stmt = stmt.order_by(Case.updated_at.desc())  # type: ignore[attr-defined]
        cases = session.exec(stmt).all()
        out = []
        for c in cases:
            if search:
                s = search.lower()
                hay = " ".join([
                    c.title or "", c.query or "", c.notes or "",
                    c.reference or "", " ".join(c.tags_list()),
                ]).lower()
                if s not in hay:
                    continue
            count = len(session.exec(select(StoredFinding).where(StoredFinding.case_id == c.id)).all())
            out.append(_case_public(c, count))
    return {"cases": out, "count": len(out)}


@router.post("")
def create_case(body: CaseCreate) -> dict:
    reference = body.reference or f"VEYL-{_utcnow().strftime('%Y')}-{_utcnow().microsecond % 10000:04d}"
    with get_session() as session:
        case = Case(
            title=body.title or "Untitled case",
            query=body.query,
            selector_type=body.selector_type,
            notes=body.notes,
            modules_used=json.dumps(body.modules_used),
            reference=reference,
            status=body.status,
            priority=body.priority,
            tags=json.dumps(body.tags),
        )
        session.add(case)
        session.commit()
        session.refresh(case)
        _audit(session, case.id, "create", {"title": case.title, "reference": case.reference})
        session.commit()
        return _case_public(case)


@router.get("/{case_id}")
def get_case(case_id: int) -> dict:
    with get_session() as session:
        case = session.get(Case, case_id)
        if case is None:
            raise HTTPException(status_code=404, detail="case not found")
        findings = session.exec(
            select(StoredFinding).where(StoredFinding.case_id == case_id).order_by(StoredFinding.added_at.desc())  # type: ignore[attr-defined]
        ).all()
        data = _case_public(case, len(findings))
        data["findings"] = [f.to_public() for f in findings]
        return data


@router.patch("/{case_id}")
def update_case(case_id: int, body: CaseUpdate) -> dict:
    with get_session() as session:
        case = session.get(Case, case_id)
        if case is None:
            raise HTTPException(status_code=404, detail="case not found")
        changed: dict[str, Any] = {}
        if body.title is not None:
            changed["title"] = {"before": case.title, "after": body.title}
            case.title = body.title
        if body.query is not None:
            changed["query"] = {"before": case.query, "after": body.query}
            case.query = body.query
        if body.selector_type is not None:
            changed["selector_type"] = {"before": case.selector_type, "after": body.selector_type}
            case.selector_type = body.selector_type
        if body.notes is not None:
            changed["notes"] = {"before": case.notes, "after": body.notes}
            case.notes = body.notes
        if body.archived is not None:
            changed["archived"] = {"before": case.archived, "after": body.archived}
            case.archived = body.archived
        if body.modules_used is not None:
            changed["modules_used"] = {"before": case.modules_used, "after": json.dumps(body.modules_used)}
            case.modules_used = json.dumps(body.modules_used)
        if body.reference is not None:
            changed["reference"] = {"before": case.reference, "after": body.reference}
            case.reference = body.reference
        if body.status is not None:
            changed["status"] = {"before": case.status, "after": body.status}
            case.status = body.status
        if body.priority is not None:
            changed["priority"] = {"before": case.priority, "after": body.priority}
            case.priority = body.priority
        if body.tags is not None:
            changed["tags"] = {"before": case.tags, "after": json.dumps(body.tags)}
            case.tags = json.dumps(body.tags)
        case.updated_at = _utcnow()
        session.add(case)
        session.commit()
        session.refresh(case)
        if changed:
            _audit(session, case.id, "update", {"changes": changed})
            session.commit()
        return _case_public(case)


@router.patch("/{case_id}/archive")
def archive_case(case_id: int) -> dict:
    with get_session() as session:
        case = session.get(Case, case_id)
        if case is None:
            raise HTTPException(status_code=404, detail="case not found")
        case.archived = True
        case.status = "Archived"
        case.updated_at = _utcnow()
        session.add(case)
        session.commit()
        session.refresh(case)
        _audit(session, case.id, "archive", {"status": case.status})
        session.commit()
        return _case_public(case)


@router.patch("/{case_id}/restore")
def restore_case(case_id: int) -> dict:
    with get_session() as session:
        case = session.get(Case, case_id)
        if case is None:
            raise HTTPException(status_code=404, detail="case not found")
        case.archived = False
        case.status = "Open"
        case.updated_at = _utcnow()
        session.add(case)
        session.commit()
        session.refresh(case)
        _audit(session, case.id, "restore", {"status": case.status})
        session.commit()
        return _case_public(case)


@router.delete("/{case_id}")
def delete_case(case_id: int, confirm: bool = Query(default=False)) -> dict:
    """Secure deletion of a case and all its evidence/findings.

    Requires ``confirm=true`` to prevent accidental deletion. Audit-logged
    before removal so the operator has a record of what was deleted.
    """
    if not confirm:
        raise HTTPException(
            status_code=400,
            detail="case deletion requires confirm=true",
        )
    with get_session() as session:
        case = session.get(Case, case_id)
        if case is None:
            raise HTTPException(status_code=404, detail="case not found")
        # audit before deletion (case row will be gone)
        _audit(session, case_id, "delete", {"title": case.title, "reference": case.reference})
        # delete dependent evidence relationships and evidence
        from app.models import Evidence, EvidenceRelationship  # noqa: F401
        for rel in session.exec(select(EvidenceRelationship).where(EvidenceRelationship.case_id == case_id)).all():
            session.delete(rel)
        for ev in session.exec(select(Evidence).where(Evidence.case_id == case_id)).all():
            session.delete(ev)
        for f in session.exec(select(StoredFinding).where(StoredFinding.case_id == case_id)).all():
            session.delete(f)
        session.delete(case)
        session.commit()
    return {"deleted": case_id}


# ---- audit history --------------------------------------------------------
@router.get("/{case_id}/audit")
def case_audit(case_id: int) -> dict:
    with get_session() as session:
        case = session.get(Case, case_id)
        if case is None:
            raise HTTPException(status_code=404, detail="case not found")
        rows = session.exec(
            select(CaseAuditLog).where(CaseAuditLog.case_id == case_id).order_by(CaseAuditLog.timestamp.desc())  # type: ignore[attr-defined]
        ).all()
        return {
            "case_id": case_id,
            "audit": [
                {
                    "id": r.id,
                    "action": r.action,
                    "actor": r.actor,
                    "timestamp": r.timestamp.isoformat() if isinstance(r.timestamp, datetime) else str(r.timestamp),
                    "details": r.details,
                }
                for r in rows
            ],
        }


# ---- findings -------------------------------------------------------------
class FindingIn(BaseModel):
    source: str = ""
    category: str = "misc"
    label: str = ""
    value: str = ""
    url: str | None = None
    confidence: str = "unverified"
    fetched_at: str = ""
    raw_ref: str | None = None
    note: str = ""
    starred: bool = False
    tags: list[str] = []


class FindingUpdate(BaseModel):
    note: str | None = None
    starred: bool | None = None
    tags: list[str] | None = None
    label: str | None = None
    value: str | None = None


@router.post("/{case_id}/findings")
def add_finding(case_id: int, body: FindingIn) -> dict:
    with get_session() as session:
        case = session.get(Case, case_id)
        if case is None:
            raise HTTPException(status_code=404, detail="case not found")
        f = StoredFinding(
            case_id=case_id,
            source=body.source, category=body.category, label=body.label, value=body.value,
            url=body.url, confidence=body.confidence, fetched_at=body.fetched_at,
            raw_ref=body.raw_ref, note=body.note, starred=body.starred, tags=json.dumps(body.tags),
        )
        session.add(f)
        case.updated_at = _utcnow()
        session.add(case)
        session.commit()
        session.refresh(f)
        _audit(session, case_id, "evidence_add", {"finding_id": f.id, "source": body.source})
        session.commit()
        return f.to_public()


@router.post("/{case_id}/findings/bulk")
def add_findings_bulk(case_id: int, findings: list[FindingIn]) -> dict:
    added = 0
    with get_session() as session:
        case = session.get(Case, case_id)
        if case is None:
            raise HTTPException(status_code=404, detail="case not found")
        for body in findings:
            session.add(StoredFinding(
                case_id=case_id, source=body.source, category=body.category, label=body.label, value=body.value,
                url=body.url, confidence=body.confidence, fetched_at=body.fetched_at, raw_ref=body.raw_ref,
                note=body.note, starred=body.starred, tags=json.dumps(body.tags),
            ))
            added += 1
        case.updated_at = _utcnow()
        session.add(case)
        session.commit()
        if added:
            _audit(session, case_id, "evidence_add", {"findings_added": added})
            session.commit()
    return {"added": added}


@router.patch("/{case_id}/findings/{finding_id}")
def update_finding(case_id: int, finding_id: int, body: FindingUpdate) -> dict:
    with get_session() as session:
        f = session.get(StoredFinding, finding_id)
        if f is None or f.case_id != case_id:
            raise HTTPException(status_code=404, detail="finding not found")
        if body.note is not None:
            f.note = body.note
        if body.starred is not None:
            f.starred = body.starred
        if body.tags is not None:
            f.tags = json.dumps(body.tags)
        if body.label is not None:
            f.label = body.label
        if body.value is not None:
            f.value = body.value
        session.add(f)
        session.commit()
        session.refresh(f)
        return f.to_public()


@router.delete("/{case_id}/findings/{finding_id}")
def delete_finding(case_id: int, finding_id: int) -> dict:
    with get_session() as session:
        f = session.get(StoredFinding, finding_id)
        if f is None or f.case_id != case_id:
            raise HTTPException(status_code=404, detail="finding not found")
        session.delete(f)
        session.commit()
    return {"deleted": finding_id}


@router.get("/{case_id}/notes")
def get_notes(case_id: int) -> dict:
    with get_session() as session:
        case = session.get(Case, case_id)
        if case is None:
            raise HTTPException(status_code=404, detail="case not found")
        return {"notes": case.notes}


@router.patch("/{case_id}/notes")
def set_notes(case_id: int, body: dict) -> dict:
    with get_session() as session:
        case = session.get(Case, case_id)
        if case is None:
            raise HTTPException(status_code=404, detail="case not found")
        case.notes = str(body.get("notes", ""))
        case.updated_at = _utcnow()
        session.add(case)
        session.commit()
        return {"notes": case.notes}
