from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.engine import Connection

from api.deps import get_conn
from api.schemas import Summary

router = APIRouter(prefix="/api/v1/dashboard", tags=["Tableau de bord"])


@router.get("/summary", response_model=Summary, summary="Résumé des stations, mesures et alertes")
def summary(conn: Connection = Depends(get_conn)):
    st = conn.execute(text("""
        SELECT count(*) total,
               count(*) FILTER (WHERE status = 'online') online,
               count(*) FILTER (WHERE status = 'offline') offline
        FROM stations
    """)).mappings().one()
    gw = conn.execute(text("SELECT count(*) FROM gateways")).scalar_one()
    meas = conn.execute(text("""
        SELECT count(*) n, max(ts) latest FROM measurements
        WHERE ts >= now() - interval '1 hour'
    """)).mappings().one()
    latest = meas["latest"] or conn.execute(text("SELECT max(ts) FROM measurements")).scalar()
    pred = conn.execute(text("""
        SELECT avg(potability_proba) proba, avg(is_anomaly::int) anomaly_rate FROM predictions
        WHERE ts >= now() - interval '1 hour'
    """)).mappings().one()
    sev = dict(conn.execute(text(
        "SELECT severity, count(*) FROM alerts WHERE status <> 'resolved' GROUP BY 1")).all())
    cat = dict(conn.execute(text(
        "SELECT category, count(*) FROM alerts WHERE status <> 'resolved' GROUP BY 1")).all())
    return {
        "stations_total": st["total"], "stations_online": st["online"],
        "stations_offline": st["offline"], "gateways_total": gw,
        "measurements_last_hour": meas["n"], "open_alerts": sum(sev.values()),
        "open_alerts_by_severity": sev, "open_alerts_by_category": cat,
        "latest_measurement_at": latest,
        "avg_potability_last_hour": None if pred["proba"] is None else round(pred["proba"], 3),
        "anomaly_rate_last_hour": None if pred["anomaly_rate"] is None
        else round(float(pred["anomaly_rate"]), 4),
    }
