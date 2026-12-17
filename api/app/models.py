"""SQLModel tables for cases, findings, evidence, relationships, audit, raw fetches, module state, settings."""
from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any, Optional

from sqlmodel import Field, SQLModel


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _jloads(s: str | None, default: Any) -> Any:
    if not s:
        return default
    try:
        return json.loads(s)
    except (ValueError, TypeError):
        return default


# Case statuses and priorities (single source of truth for the investigation system)
CASE_STATUSES = ["Open", "In progress", "Under review", "Closed", "Archived"]
CASE_PRIORITIES = ["low", "medium", "high", "critical"]
EVIDENCE_TYPES = [
    "image_analysis",
    "camera_record",
    "map_location",
    "news_article",
    "provider_result",
    "external_url",
    "user_note",
    "document",
]
VERIFICATION_STATUSES = ["unverified", "verified", "disputed"]
CONFIDENCE_LEVELS = ["low", "medium", "high"]


class Case(SQLModel, table=True):
    __tablename__ = "cases"
    id: int | None = Field(default=None, primary_key=True)
    title: str = Field(default="Untitled case", index=True)
    query: str = Field(default="")
    selector_type: str = Field(default="username", index=True)
    notes: str = Field(default="")
    archived: bool = Field(default=False, index=True)
    modules_used: str = Field(default="[]")        # JSON list[str]
    # Phase 6 investigation fields
    reference: str = Field(default="", index=True)   # case reference number, e.g. VEYL-2024-0001
    status: str = Field(default="Open", index=True)  # Open | In progress | Under review | Closed | Archived
    priority: str = Field(default="medium", index=True)  # low | medium | high | critical
    tags: str = Field(default="[]")                  # JSON list[str]
    created_at: datetime = Field(default_factory=_utcnow, index=True)
    updated_at: datetime = Field(default_factory=_utcnow)

    def modules_used_list(self) -> list[str]:
        return _jloads(self.modules_used, [])

    def tags_list(self) -> list[str]:
        return _jloads(self.tags, [])


class StoredFinding(SQLModel, table=True):
    __tablename__ = "stored_finding"
    id: int | None = Field(default=None, primary_key=True)
    case_id: int = Field(foreign_key="cases.id", index=True)
    source: str = Field(default="", index=True)
    category: str = Field(default="misc", index=True)
    label: str = Field(default="")
    value: str = Field(default="")
    url: str | None = Field(default=None)
    confidence: str = Field(default="unverified")
    fetched_at: str = Field(default="")
    raw_ref: str | None = Field(default=None)
    # analyst annotations
    note: str = Field(default="")
    starred: bool = Field(default=False, index=True)
    tags: str = Field(default="[]")                # JSON list[str]
    added_at: datetime = Field(default_factory=_utcnow, index=True)

    def tags_list(self) -> list[str]:
        return _jloads(self.tags, [])

    def to_public(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "case_id": self.case_id,
            "source": self.source,
            "category": self.category,
            "label": self.label,
            "value": self.value,
            "url": self.url,
            "confidence": self.confidence,
            "fetched_at": self.fetched_at,
            "raw_ref": self.raw_ref,
            "note": self.note,
            "starred": self.starred,
            "tags": self.tags_list(),
            "added_at": self.added_at.isoformat() if isinstance(self.added_at, datetime) else str(self.added_at),
        }


class Evidence(SQLModel, table=True):
    """An evidence item attached to a case. Preserves original source attribution.

    evidence_type: image_analysis | camera_record | map_location | news_article |
                   provider_result | external_url | user_note | document
    verification_status: unverified | verified | disputed
    """
    __tablename__ = "evidence"
    id: int | None = Field(default=None, primary_key=True)
    case_id: int = Field(foreign_key="cases.id", index=True)
    evidence_id: str = Field(index=True)            # e.g. EV-2024-0001
    evidence_type: str = Field(index=True)          # one of EVIDENCE_TYPES
    original_source: str = Field(default="")        # human-readable source name
    source_url: str | None = Field(default=None)    # original source URL (preserved attribution)
    collection_timestamp: datetime = Field(default_factory=_utcnow, index=True)  # when analyst collected it
    event_timestamp: datetime | None = Field(default=None, index=True)            # when the event occurred (if known)
    publication_timestamp: datetime | None = Field(default=None, index=True)      # when source published (if known)
    verification_status: str = Field(default="unverified", index=True)
    confidence: str = Field(default="low")          # low | medium | high
    description: str = Field(default="")
    content_hash: str | None = Field(default=None, index=True)   # SHA-256 of content where applicable
    evidence_metadata: str = Field(default="{}")                 # JSON extra fields (image analysis results, coords, etc.)
    created_at: datetime = Field(default_factory=_utcnow)
    updated_at: datetime = Field(default_factory=_utcnow)

    def metadata_dict(self) -> dict[str, Any]:
        return _jloads(self.evidence_metadata, {})


class EvidenceRelationship(SQLModel, table=True):
    """An explicit relationship between two evidence items (or case-level nodes).

    All relationships must carry an explicit source or user-defined explanation.
    Similarity or proximity alone never implies a relationship.
    """
    __tablename__ = "evidence_relationship"
    id: int | None = Field(default=None, primary_key=True)
    case_id: int = Field(foreign_key="cases.id", index=True)
    from_evidence_id: int = Field(foreign_key="evidence.id", index=True)
    to_evidence_id: int = Field(foreign_key="evidence.id", index=True)
    relationship_type: str = Field(index=True)      # e.g. "leads_to", "corroborates", "depicts", "located_at"
    explanation: str = Field(default="")            # user-defined or source-attributed reason
    source: str = Field(default="")                 # who/what established this link
    created_at: datetime = Field(default_factory=_utcnow)


class CaseAuditLog(SQLModel, table=True):
    """Immutable audit trail of case-level actions for the single-operator model."""
    __tablename__ = "case_audit_log"
    id: int | None = Field(default=None, primary_key=True)
    case_id: int = Field(foreign_key="cases.id", index=True)
    action: str = Field(index=True)                 # create | update | archive | restore | delete | evidence_add | evidence_delete | relationship_add | relationship_delete | export
    actor: str = Field(default="operator")          # single-operator identity placeholder
    timestamp: datetime = Field(default_factory=_utcnow, index=True)
    details: str = Field(default="{}")              # JSON extra context


class RawFetch(SQLModel, table=True):
    __tablename__ = "raw_fetch"
    id: int | None = Field(default=None, primary_key=True)
    module: str = Field(default="", index=True)
    url: str = Field(default="")
    final_url: str = Field(default="")
    status: int = Field(default=0)
    headers: str = Field(default="{}")            # JSON
    body: str = Field(default="")                 # truncated to 64 KB
    encoding: str = Field(default="text")         # text | base64
    truncated: bool = Field(default=False)
    content_type: str = Field(default="")
    fetched_at: datetime = Field(default_factory=_utcnow, index=True)
    error: str | None = Field(default=None)

    def to_public(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "module": self.module,
            "url": self.url,
            "final_url": self.final_url,
            "status": self.status,
            "headers": _jloads(self.headers, {}),
            "body": self.body,
            "encoding": self.encoding,
            "truncated": self.truncated,
            "content_type": self.content_type,
            "fetched_at": self.fetched_at.isoformat() if isinstance(self.fetched_at, datetime) else str(self.fetched_at),
            "error": self.error,
            "raw_ref": f"raw:{self.id}",
        }


class ModuleState(SQLModel, table=True):
    __tablename__ = "module_state"
    key: str = Field(primary_key=True)
    enabled: bool = Field(default=True)
    note: str = Field(default="")


class AppSetting(SQLModel, table=True):
    __tablename__ = "app_setting"
    key: str = Field(primary_key=True)
    value: str = Field(default="")
