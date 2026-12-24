from __future__ import annotations

import json
import os
from datetime import datetime

import paho.mqtt.client as mqtt
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.engine import Connection

from api.deps import get_conn
from api.schemas import Command, CommandResult, Gateway, Measurement, Station
from simulator.scenarios import SCENARIOS

router = APIRouter(prefix="/api/v1", tags=["Stations IoT"])

STATION_SQL = """
    SELECT s.*, COALESCE(a.n, 0) AS open_alerts
    FROM stations s
    LEFT JOIN (SELECT station_id, count(*) n FROM alerts WHERE status <> 'resolved'
               GROUP BY station_id) a USING (station_id)
"""


@router.get("/stations", response_model=list[Station], summary="Liste et état des stations")
def list_stations(zone: str | None = None, station_type: str | None = None,
                  status: str | None = None, conn: Connection = Depends(get_conn)):
    rows = conn.execute(text(STATION_SQL + """
        WHERE (CAST(:zone AS TEXT) IS NULL OR s.zone = :zone)
          AND (CAST(:type AS TEXT) IS NULL OR s.station_type = :type)
          AND (CAST(:status AS TEXT) IS NULL OR s.status = :status)
        ORDER BY s.station_id
    """), {"zone": zone, "type": station_type, "status": status}).mappings()
    return [dict(r) for r in rows]


@router.get("/stations/{station_id}", response_model=Station, summary="Détail d'une station")
def get_station(station_id: str, conn: Connection = Depends(get_conn)):
    row = conn.execute(text(STATION_SQL + " WHERE s.station_id = :sid"),
                       {"sid": station_id}).mappings().first()
    if row is None:
        raise HTTPException(404, f"Station {station_id} introuvable")
    return dict(row)


@router.get("/stations/{station_id}/measurements", response_model=list[Measurement],
            summary="Historique des mesures (filtres temporels)")
def station_measurements(station_id: str, start: datetime | None = None,
                         end: datetime | None = None,
                         limit: int = Query(200, ge=1, le=5000),
                         conn: Connection = Depends(get_conn)):
    get_station(station_id, conn)
    rows = conn.execute(text("""
        SELECT m.id, m.station_id, m.ts, m.scenario, m.values, m.quality_flags,
               p.potability_proba, p.anomaly_score, p.is_anomaly AS is_anomaly_detected
        FROM measurements m LEFT JOIN predictions p ON p.measurement_id = m.id
        WHERE m.station_id = :sid
          AND (CAST(:start AS TIMESTAMPTZ) IS NULL OR m.ts >= :start)
          AND (CAST(:end AS TIMESTAMPTZ) IS NULL OR m.ts <= :end)
        ORDER BY m.ts DESC LIMIT :limit
    """), {"sid": station_id, "start": start, "end": end, "limit": limit}).mappings()
    return list(reversed([dict(r) for r in rows]))       # ordre chronologique pour les courbes


@router.post("/stations/{station_id}/commands", response_model=CommandResult,
             summary="Envoyer une commande à une station (scénario, activation)")
def send_command(station_id: str, cmd: Command, conn: Connection = Depends(get_conn)):
    st = get_station(station_id, conn)
    if cmd.action == "set_scenario":
        allowed = SCENARIOS[st["station_type"]]
        if cmd.scenario not in allowed:
            raise HTTPException(422, f"Scénario invalide pour une station {st['station_type']} "
                                     f": choisir parmi {allowed}")
    topic = f"aquasentinel/{st['zone']}/{st['gateway_id']}/{station_id}/commands"
    payload = cmd.model_dump(exclude_none=True)
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    if os.getenv("MQTT_USER"):
        client.username_pw_set(os.getenv("MQTT_USER"), os.getenv("MQTT_PASSWORD"))
    try:
        client.connect(os.getenv("MQTT_HOST", "localhost"), int(os.getenv("MQTT_PORT", "1883")),
                       keepalive=10)
        client.loop_start()
        client.publish(topic, json.dumps(payload), qos=1).wait_for_publish(5)
    except OSError as exc:
        raise HTTPException(503, f"Broker MQTT injoignable : {exc}") from exc
    finally:
        client.loop_stop()
        client.disconnect()
    return {"station_id": station_id, "topic": topic, "payload": payload}


@router.get("/gateways", response_model=list[Gateway], summary="Passerelles et heartbeats")
def list_gateways(conn: Connection = Depends(get_conn)):
    return [dict(r) for r in conn.execute(
        text("SELECT * FROM gateways ORDER BY gateway_id")).mappings()]


@router.get("/scenarios", summary="Scénarios disponibles par type de station")
def scenarios():
    return SCENARIOS
