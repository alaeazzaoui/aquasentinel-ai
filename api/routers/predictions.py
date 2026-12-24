from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.engine import Connection

from api.deps import get_conn, get_model
from api.schemas import PredictInput, Prediction, PredictOutput

router = APIRouter(prefix="/api/v1", tags=["Prédictions IA"])


@router.get("/predictions/latest", response_model=list[Prediction],
            summary="Dernières prédictions et version du modèle")
def latest_predictions(station_id: str | None = None, anomalies_only: bool = False,
                       limit: int = Query(50, ge=1, le=1000),
                       conn: Connection = Depends(get_conn)):
    rows = conn.execute(text("""
        SELECT p.*, s.station_type, m.scenario
        FROM predictions p
        JOIN stations s USING (station_id)
        JOIN measurements m ON m.id = p.measurement_id
        WHERE (CAST(:sid AS TEXT) IS NULL OR p.station_id = :sid)
          AND (NOT :anom OR p.is_anomaly)
        ORDER BY p.ts DESC LIMIT :limit
    """), {"sid": station_id, "anom": anomalies_only, "limit": limit}).mappings()
    return [dict(r) for r in rows]


@router.post("/predict", response_model=PredictOutput,
             summary="Prédiction manuelle de potabilité (modèle en production)")
def predict(body: PredictInput):
    model = get_model()
    proba = model.predict(body.model_dump())
    if proba is None:
        raise HTTPException(422, "Au moins 5 des 9 paramètres sont nécessaires")
    return {"potability_proba": round(proba, 4), "potable": model.is_potable(proba),
            "threshold": model.threshold,
            "model_name": model.name, "model_version": model.version}
