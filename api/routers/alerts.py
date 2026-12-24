from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.engine import Connection

from api.deps import get_conn, get_engine
from api.schemas import Alert, AlertUpdate

router = APIRouter(prefix="/api/v1/alerts", tags=["Alertes"])

ALERT_SQL = """
    SELECT a.*, s.station_name, s.zone FROM alerts a JOIN stations s USING (station_id)
"""


@router.get("", response_model=list[Alert], summary="Liste des alertes (filtres)")
def list_alerts(status: str | None = Query(None, description="open | acknowledged | resolved"),
                severity: str | None = None, category: str | None = None,
                station_id: str | None = None, limit: int = Query(100, ge=1, le=1000),
                conn: Connection = Depends(get_conn)):
    rows = conn.execute(text(ALERT_SQL + """
        WHERE (CAST(:status AS TEXT) IS NULL OR a.status = :status)
          AND (CAST(:sev AS TEXT) IS NULL OR a.severity = :sev)
          AND (CAST(:cat AS TEXT) IS NULL OR a.category = :cat)
          AND (CAST(:sid AS TEXT) IS NULL OR a.station_id = :sid)
        ORDER BY (a.status = 'resolved'),
                 CASE a.severity WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END,
                 a.last_seen DESC
        LIMIT :limit
    """), {"status": status, "sev": severity, "cat": category, "sid": station_id,
           "limit": limit}).mappings()
    return [dict(r) for r in rows]


@router.get("/{alert_id}", response_model=Alert, summary="Détail d'une alerte")
def get_alert(alert_id: int, conn: Connection = Depends(get_conn)):
    row = conn.execute(text(ALERT_SQL + " WHERE a.id = :id"), {"id": alert_id}).mappings().first()
    if row is None:
        raise HTTPException(404, f"Alerte {alert_id} introuvable")
    return dict(row)


@router.patch("/{alert_id}", response_model=Alert,
              summary="Acquitter / résoudre une alerte ou ajouter un commentaire")
def update_alert(alert_id: int, body: AlertUpdate):
    if body.status is None and body.comment is None:
        raise HTTPException(422, "Rien à modifier : fournir status et/ou comment")
    with get_engine().begin() as conn:
        updated = conn.execute(text("""
            UPDATE alerts SET status = COALESCE(:status, status),
                   comment = COALESCE(:comment, comment), updated_at = now()
            WHERE id = :id RETURNING id
        """), {"status": body.status, "comment": body.comment, "id": alert_id}).first()
        if updated is None:
            raise HTTPException(404, f"Alerte {alert_id} introuvable")
        return get_alert(alert_id, conn)
