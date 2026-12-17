"""Per-case exports: JSON, CSV, printable HTML report (browser print -> PDF),
and server-generated PDF (reportlab).

Report includes query, timestamp, module list, evidence, timeline, and a
methodology footer. No secrets, internal paths, or unnecessary sensitive
metadata are ever included.
"""
from __future__ import annotations

import csv
import html
import io
import json
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException
from fastapi.responses import HTMLResponse, JSONResponse, PlainTextResponse, Response
from sqlmodel import select

from app.core.db import get_session
from app.models import Case, Evidence, EvidenceRelationship, StoredFinding

router = APIRouter(prefix="/api/cases", tags=["exports"])

METHODOLOGY = (
    "VEYLSINT aggregates facts from free, keyless public sources. Each finding "
    "records its source URL, fetch time, confidence (verified = read directly from an "
    "authoritative source; unverified = inferred/heuristic or single-source and NOT "
    "corroborated), and a raw_ref pointing to a stored copy of the raw response "
    "(truncated to 64 KB per fetch). No inference is presented as fact; anything not "
    "directly verified is marked unverified. Absence of a finding does not prove "
    "absence of a fact. Timeouts, rate-limits, captchas, and empty results are "
    "recorded, not hidden. This report is generated locally; no paid APIs are used. "
    "OSINT output may be incomplete, outdated, or wrong; verify independently before "
    "acting. Use only on targets you are authorized to investigate; respect privacy "
    "and applicable law."
)


def _load_case(session, case_id: int) -> tuple[Case, list[StoredFinding], list[Evidence], list[EvidenceRelationship]]:
    case = session.get(Case, case_id)
    if case is None:
        raise HTTPException(status_code=404, detail="case not found")
    findings = session.exec(
        select(StoredFinding).where(StoredFinding.case_id == case_id).order_by(StoredFinding.added_at)  # type: ignore[attr-defined]
    ).all()
    evidence = session.exec(
        select(Evidence).where(Evidence.case_id == case_id).order_by(Evidence.collection_timestamp)  # type: ignore[attr-defined]
    ).all()
    relationships = session.exec(
        select(EvidenceRelationship).where(EvidenceRelationship.case_id == case_id).order_by(EvidenceRelationship.created_at)  # type: ignore[attr-defined]
    ).all()
    return case, list(findings), list(evidence), list(relationships)


def _module_list(case: Case, findings: list[StoredFinding]) -> list[str]:
    mods = set(case.modules_used_list())
    mods.update(f.source for f in findings if f.source)
    return sorted(mods)


def _iso(dt: datetime | str | None) -> str | None:
    if dt is None:
        return None
    if isinstance(dt, datetime):
        return dt.isoformat()
    return str(dt)


def _case_payload(case: Case, findings: list[StoredFinding], evidence: list[Evidence], relationships: list[EvidenceRelationship]) -> dict:
    return {
        "query": case.query,
        "selector_type": case.selector_type,
        "title": case.title,
        "reference": case.reference,
        "status": case.status,
        "priority": case.priority,
        "tags": case.tags_list(),
        "notes": case.notes,
        "archived": case.archived,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "case_created_at": _iso(case.created_at),
        "case_updated_at": _iso(case.updated_at),
        "module_list": _module_list(case, findings),
        "finding_count": len(findings),
        "findings": [f.to_public() for f in findings],
        "evidence_count": len(evidence),
        "evidence": [_evidence_export(e) for e in evidence],
        "relationship_count": len(relationships),
        "relationships": [_relationship_export(r) for r in relationships],
        "methodology": METHODOLOGY,
        "generator": "VEYLSINT",
    }


def _evidence_export(e: Evidence) -> dict:
    return {
        "evidence_id": e.evidence_id,
        "evidence_type": e.evidence_type,
        "original_source": e.original_source,
        "source_url": e.source_url,
        "collection_timestamp": _iso(e.collection_timestamp),
        "event_timestamp": _iso(e.event_timestamp),
        "publication_timestamp": _iso(e.publication_timestamp),
        "verification_status": e.verification_status,
        "confidence": e.confidence,
        "description": e.description,
        "content_hash": e.content_hash,
        "metadata": e.metadata_dict(),
    }


def _relationship_export(r: EvidenceRelationship) -> dict:
    return {
        "relationship_type": r.relationship_type,
        "explanation": r.explanation,
        "source": r.source,
        "from_evidence_id": r.from_evidence_id,
        "to_evidence_id": r.to_evidence_id,
    }


@router.get("/{case_id}/export.json")
def export_json(case_id: int) -> JSONResponse:
    with get_session() as session:
        case, findings, evidence, relationships = _load_case(session, case_id)
        payload = _case_payload(case, findings, evidence, relationships)
    return JSONResponse(
        payload,
        headers={"Content-Disposition": f'attachment; filename="veylsint-case-{case_id}.json"'},
    )


@router.get("/{case_id}/export.csv")
def export_csv(case_id: int) -> PlainTextResponse:
    with get_session() as session:
        case, findings, evidence, relationships = _load_case(session, case_id)
        rows = [f.to_public() for f in findings]
        query = case.query
        ts = datetime.now(timezone.utc).isoformat()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["query", "timestamp", "source", "category", "label", "value", "url",
                     "confidence", "fetched_at", "raw_ref", "note", "starred", "tags"])
    for r in rows:
        writer.writerow([
            query, ts, r["source"], r["category"], r["label"], r["value"], r.get("url") or "",
            r["confidence"], r["fetched_at"], r.get("raw_ref") or "", r.get("note", ""),
            "true" if r.get("starred") else "false", "|".join(r.get("tags", [])),
        ])
    return PlainTextResponse(
        buf.getvalue(), media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="veylsint-case-{case_id}.csv"'},
    )


def _render_html(case: Case, findings: list[StoredFinding], evidence: list[Evidence], relationships: list[EvidenceRelationship]) -> str:
    payload = _case_payload(case, findings, evidence, relationships)
    e = html.escape
    rows = []
    for f in payload["findings"]:
        conf = "verified" if f["confidence"] == "verified" else "unverified"
        url = f.get("url") or ""
        url_html = f'<a href="{e(url)}">{e(url)}</a>' if url else ""
        rows.append(
            "<tr>"
            f"<td class='conf {conf}'><span class='dot'></span>{conf}</td>"
            f"<td class='mono'>{e(f['source'])}</td>"
            f"<td class='mono'>{e(f['category'])}</td>"
            f"<td>{e(f['label'])}</td>"
            f"<td class='mono'>{e(f['value'])}</td>"
            f"<td class='src'>{url_html}<br><span class='muted'>fetched {e(f['fetched_at'])}</span></td>"
            f"<td class='mono muted'>{e(f.get('raw_ref') or '')}</td>"
            f"<td>{e(f.get('note',''))}{(' ' + '#' + ' #'.join(map(e,f.get('tags',[])))) if f.get('tags') else ''}</td>"
            "</tr>"
        )
    rows_html = "\n".join(rows) or "<tr><td colspan='8' class='muted'>No findings.</td></tr>"
    notes = f"<section class='notes'><h2>Analyst notes</h2><pre>{e(case.notes)}</pre></section>" if case.notes else ""
    modules = ", ".join(map(e, payload["module_list"])) or "(none)"
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>VEYLSINT — {e(case.title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  :root {{ color-scheme: light; }}
  body {{ font: 13px/1.5 ui-sans-serif, system-ui, sans-serif; margin: 2rem; color:#111; }}
  .mono {{ font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }}
  h1 {{ font-size: 1.5rem; margin: 0 0 .25rem; }}
  h2 {{ font-size: 1.1rem; margin: 1.5rem 0 .5rem; }}
  .muted {{ color:#666; }} .meta {{ color:#444; margin:.25rem 0 1rem; }}
  table {{ border-collapse: collapse; width: 100%; }}
  th, td {{ border: 1px solid #ddd; padding: 4px 6px; text-align: left; vertical-align: top; }}
  th {{ background:#f4f4f4; font-weight:600; }}
  td.src {{ font-size: 11px; word-break: break-all; }}
  .dot {{ display:inline-block; width:8px; height:8px; border-radius:50%; margin-right:5px; }}
  .conf.verified .dot {{ background:#1a7f37; }} .conf.unverified .dot {{ background:#9a6700; }}
  .notes pre {{ white-space: pre-wrap; background:#f7f7f7; padding:.5rem; border:1px solid #eee; }}
  footer {{ margin-top:2rem; padding-top:1rem; border-top:1px solid #ccc; color:#555; font-size:12px; }}
  @media print {{ body {{ margin:0; }} a {{ color:inherit; text-decoration:none; }} }}
</style></head>
<body>
  <header>
    <h1>{e(case.title)}</h1>
    <p class="meta mono">query: {e(case.query)} &middot; type: {e(case.selector_type)}</p>
    <p class="meta">generated {e(payload['timestamp'])} &middot; case created {e(payload['case_created_at'])}</p>
    <p class="meta">modules: {modules}</p>
    <p class="meta">{payload['finding_count']} findings</p>
  </header>
  {notes}
  <section>
    <h2>Findings</h2>
    <table>
      <thead><tr><th>confidence</th><th>source</th><th>category</th><th>label</th><th>value</th><th>source URL / fetched</th><th>raw_ref</th><th>notes / tags</th></tr></thead>
      <tbody>{rows_html}</tbody>
    </table>
  </section>
  <footer>
    <h2>Methodology</h2>
    <p>{e(METHODOLOGY)}</p>
    <p class="muted">VEYLSINT — The World of Open Intelligence. Print to PDF with your browser (Ctrl/Cmd+P).</p>
  </footer>
</body></html>"""


@router.get("/{case_id}/export.html")
def export_html(case_id: int) -> HTMLResponse:
    with get_session() as session:
        case, findings, evidence, relationships = _load_case(session, case_id)
        doc = _render_html(case, findings, evidence, relationships)
    return HTMLResponse(
        doc,
        headers={"Content-Disposition": f'inline; filename="veylsint-case-{case_id}.html"'},
    )


@router.get("/{case_id}/export.pdf")
def export_pdf(case_id: int) -> Response:
    """Server-generated, printable PDF report for a case.

    Clean professional design. Excludes secrets, internal server paths, and
    unnecessary sensitive image metadata.
    """
    with get_session() as session:
        case, findings, evidence, relationships = _load_case(session, case_id)
        payload = _case_payload(case, findings, evidence, relationships)

    buf = io.BytesIO()
    from reportlab.lib.pagesizes import A4  # noqa: PLC0415
    from reportlab.lib import colors  # noqa: PLC0415
    from reportlab.lib.styles import getSampleStyleSheet  # noqa: PLC0415
    from reportlab.lib.units import mm  # noqa: PLC0415
    from reportlab.platypus import (  # noqa: PLC0415
        Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether,
    )

    styles = getSampleStyleSheet()
    title_st = styles["Title"]
    h2 = styles["Heading2"]
    h3 = styles["Heading3"]
    body = styles["BodyText"]
    small = styles["Small"]
    mono = styles["Code"]

    doc_width, doc_height = A4

    def _footer(canvas, doc_obj):  # noqa: ANN001
        canvas.saveState()
        canvas.setFont("Helvetica", 7.5)
        canvas.setFillColor(colors.HexColor("#666666"))
        canvas.drawString(15 * mm, 10 * mm, "VEYLSINT — The World of Open Intelligence")
        canvas.drawRightString(doc_width - 15 * mm, 10 * mm,
                               f"Case #{case.id}  •  Page {doc_obj.page}")
        canvas.restoreState()

    doc = SimpleDocTemplate(
        buf, pagesize=A4,
        leftMargin=15 * mm, rightMargin=15 * mm,
        topMargin=15 * mm, bottomMargin=15 * mm,
        title=f"VEYLSINT Case {case.id} — {case.title}",
        author="VEYLSINT operator",
        subject="Investigation case report",
        creator="VEYLSINT",
    )

    story: list = []
    e = html.escape

    story.append(Paragraph("VEYLSINT — Investigation Case Report", title_st))
    story.append(Spacer(1, 6))
    story.append(Paragraph(f"Case #{case.id} — {e(case.title or 'Untitled case')}", h2))
    story.append(Spacer(1, 4))
    meta_rows = [
        [Paragraph("Reference", mono), Paragraph(e(case.reference or "—"), body)],
        [Paragraph("Status", mono), Paragraph(e(case.status), body)],
        [Paragraph("Priority", mono), Paragraph(e(case.priority), body)],
        [Paragraph("Query / type", mono), Paragraph(f"{e(case.query)} / {e(case.selector_type)}", body)],
        [Paragraph("Archived", mono), Paragraph("Yes" if case.archived else "No", body)],
        [Paragraph("Created", mono), Paragraph(e(_iso(case.created_at)), body)],
        [Paragraph("Last updated", mono), Paragraph(e(_iso(case.updated_at)), body)],
        [Paragraph("Generated", mono), Paragraph(e(datetime.now(timezone.utc).isoformat()), body)],
    ]
    meta_tbl = Table(meta_rows, colWidths=[32 * mm, doc_width - 47 * mm])
    meta_tbl.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cccccc")),
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f2f2f2")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ("TOPPADDING", (0, 0), (-1, -1), 2),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
    ]))
    story.append(meta_tbl)
    story.append(Spacer(1, 8))

    if case.tags_list():
        story.append(Paragraph("Tags", h3))
        story.append(Paragraph("  ".join(f"#{e(t)}" for t in case.tags_list()), body))
        story.append(Spacer(1, 6))

    if case.notes:
        story.append(Paragraph("Analyst notes", h3))
        story.append(Paragraph(e(case.notes), body))
        story.append(Spacer(1, 6))

    # Findings section
    story.append(Paragraph(f"Findings ({len(findings)})", h2))
    story.append(Spacer(1, 4))
    f_rows = [[
        Paragraph("Confidence", mono), Paragraph("Source", mono), Paragraph("Category", mono),
        Paragraph("Label", mono), Paragraph("Value", mono), Paragraph("Source URL / fetched", mono),
    ]]
    for fnd in payload["findings"]:
        conf = "verified" if fnd["confidence"] == "verified" else "unverified"
        url = fnd.get("url") or ""
        url_html = f'<a href="{e(url)}">{e(url)}</a>' if url else ""
        fetched = fnd.get("fetched_at") or ""
        f_rows.append([
            Paragraph(f"<font color='#1a7f37'><b>{conf}</b></font>" if conf == "verified"
                      else f"<font color='#9a6700'><b>{conf}</b></font>", body),
            Paragraph(e(fnd["source"]), body),
            Paragraph(e(fnd["category"]), body),
            Paragraph(e(fnd["label"]), body),
            Paragraph(e(fnd["value"]), body),
            Paragraph(f"{url_html}<br><font size=7 color='#666'>fetched {e(fetched)}</font>", body),
        ])
    f_tbl = Table(f_rows, colWidths=[20 * mm, 24 * mm, 18 * mm, 26 * mm, 42 * mm, doc_width - 130 * mm], repeatRows=1)
    f_tbl.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cccccc")),
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f2f2f2")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 3),
        ("RIGHTPADDING", (0, 0), (-1, -1), 3),
        ("TOPPADDING", (0, 0), (-1, -1), 2),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
    ]))
    story.append(f_tbl if len(f_rows) > 1 else Paragraph("No findings.", body))
    story.append(Spacer(1, 8))

    # Evidence section
    story.append(Paragraph(f"Evidence inventory ({len(evidence)})", h2))
    story.append(Spacer(1, 4))
    ev_rows = [[
        Paragraph("Evidence ID", mono), Paragraph("Type", mono), Paragraph("Original source", mono),
        Paragraph("Collection", mono), Paragraph("Event", mono), Paragraph("Verification", mono),
        Paragraph("Confidence", mono), Paragraph("Content hash", mono),
    ]]
    for ev_item in payload["evidence"]:
        ev_rows.append([
            Paragraph(e(ev_item["evidence_id"]), body),
            Paragraph(e(ev_item["evidence_type"]), body),
            Paragraph(e(ev_item["original_source"]), body),
            Paragraph(e(_iso(ev_item["collection_timestamp"]) or "—"), body),
            Paragraph(e(_iso(ev_item["event_timestamp"]) or "—"), body),
            Paragraph(e(ev_item["verification_status"]), body),
            Paragraph(e(ev_item["confidence"]), body),
            Paragraph(e(ev_item["content_hash"] or "—"), body),
        ])
    ev_tbl = Table(ev_rows, colWidths=[22 * mm, 20 * mm, 30 * mm, 20 * mm, 20 * mm, 20 * mm, 18 * mm, doc_width - 150 * mm], repeatRows=1)
    ev_tbl.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cccccc")),
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f2f2f2")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 3),
        ("RIGHTPADDING", (0, 0), (-1, -1), 3),
        ("TOPPADDING", (0, 0), (-1, -1), 2),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
    ]))
    story.append(ev_tbl if len(ev_rows) > 1 else Paragraph("No evidence items.", body))
    story.append(Spacer(1, 8))

    # Relationships section
    story.append(Paragraph(f"Evidence relationships ({len(relationships)})", h2))
    story.append(Spacer(1, 4))
    rel_rows = [[
        Paragraph("From", mono), Paragraph("To", mono), Paragraph("Type", mono),
        Paragraph("Explanation / source", mono),
    ]]
    for rel in payload["relationships"]:
        rel_rows.append([
            Paragraph(f"evidence #{rel['from_evidence_id']}", body),
            Paragraph(f"evidence #{rel['to_evidence_id']}", body),
            Paragraph(e(rel["relationship_type"]), body),
            Paragraph(f"{e(rel['explanation'])} <font size=7 color='#666'>({e(rel['source']) or '—'})</font>", body),
        ])
    rel_tbl = Table(rel_rows, colWidths=[20 * mm, 20 * mm, 28 * mm, doc_width - 68 * mm], repeatRows=1)
    rel_tbl.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cccccc")),
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f2f2f2")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 3),
        ("RIGHTPADDING", (0, 0), (-1, -1), 3),
        ("TOPPADDING", (0, 0), (-1, -1), 2),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
    ]))
    story.append(rel_tbl if len(rel_rows) > 1 else Paragraph("No relationships recorded.", body))
    story.append(Spacer(1, 10))

    story.append(PageBreak())
    story.append(Paragraph("Methodology", h2))
    story.append(Paragraph(e(METHODOLOGY), body))
    story.append(Spacer(1, 8))
    story.append(Paragraph(
        "Known limitations: APP_TOKEN is a shared-secret gate only and does not "
        "establish user identity; cases are single-operator records. Timestamps "
        "are never invented — blank values mean unknown. This report contains no "
        "passwords, secrets, internal server paths, or unnecessary sensitive "
        "image metadata.", small,
    ))

    doc.build(story, onFirstPage=_footer, onLaterPages=_footer)
    pdf_bytes = buf.getvalue()
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="veylsint-case-{case_id}.pdf"'},
    )
