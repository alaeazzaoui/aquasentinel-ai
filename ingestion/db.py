"""Accès PostgreSQL du consommateur (SQLAlchemy Core)."""
from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import yaml
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Connection, Engine

from ingestion import config

ROOT = Path(__file__).resolve().parents[1]

# Passerelle et stations de l'ESP32 Wokwi (hors configuration du simulateur Python)
WOKWI_GATEWAY = {"gateway_id": "GW-E", "zone": "est", "name": "Passerelle ESP32 (Wokwi)"}
WOKWI_STATIONS = [
    ("ST-010", "Station ESP32 qualité", "quality", 34.0281, -4.9811),
    ("ST-011", "Réservoir ESP32", "level", 34.0302, -4.9792),
    ("ST-012", "Conduite ESP32", "leak", 34.0265, -4.9835),
]


def get_engine() -> Engine:
    return create_engine(config.DATABASE_URL, pool_pre_ping=True, future=True)


def seed_registry(engine: Engine) -> None:
    """Inscrit passerelles et stations connues (simulateur + ESP32) dans le registre."""
    cfg = yaml.safe_load((ROOT / "simulator" / "config" / "network.yaml")
                         .read_text(encoding="utf-8"))
    gateways = [{"gateway_id": g["id"], "zone": g["zone"], "name": g["name"], "source": "python"}
                for g in cfg["gateways"]]
    gateways.append({**WOKWI_GATEWAY, "source": "wokwi-esp32"})
    zones = {g["gateway_id"]: g["zone"] for g in gateways}
    stations = [
        {"station_id": s["id"], "station_name": s["name"], "station_type": s["type"],
         "zone": zones[s["gateway"]], "gateway_id": s["gateway"], "lat": s["lat"],
         "lon": s["lon"], "source": "python"}
        for s in cfg["stations"]
    ] + [
        {"station_id": sid, "station_name": n, "station_type": t, "zone": "est",
         "gateway_id": "GW-E", "lat": lat, "lon": lon, "source": "wokwi-esp32"}
        for sid, n, t, lat, lon in WOKWI_STATIONS
    ]
    with engine.begin() as c:
        for g in gateways:
            c.execute(text("""
                INSERT INTO gateways (gateway_id, zone, name, source)
                VALUES (:gateway_id, :zone, :name, :source)
                ON CONFLICT (gateway_id) DO UPDATE SET zone = EXCLUDED.zone, name = EXCLUDED.name
            """), g)
        for s in stations:
            c.execute(text("""
                INSERT INTO stations (station_id, station_name, station_type, zone, gateway_id,
                                      lat, lon, source)
                VALUES (:station_id, :station_name, :station_type, :zone, :gateway_id,
                        :lat, :lon, :source)
                ON CONFLICT (station_id) DO UPDATE SET station_name = EXCLUDED.station_name,
                    station_type = EXCLUDED.station_type, zone = EXCLUDED.zone,
                    gateway_id = EXCLUDED.gateway_id, lat = EXCLUDED.lat, lon = EXCLUDED.lon
            """), s)


def station_exists(c: Connection, station_id: str) -> bool:
    return c.execute(text("SELECT 1 FROM stations WHERE station_id = :s"),
                     {"s": station_id}).first() is not None


def insert_measurement(c: Connection, msg, values: dict, flags: list[str], raw: dict,
                       partition: int, offset: int) -> int | None:
    """Insère la mesure ; None si déjà présente (message Kafka rejoué)."""
    row = c.execute(text("""
        INSERT INTO measurements (station_id, ts, seq, scenario, is_anomaly, values,
                                  quality_flags, raw, kafka_partition, kafka_offset)
        VALUES (:sid, :ts, :seq, :scenario, :is_anomaly, CAST(:values AS JSONB), :flags,
                CAST(:raw AS JSONB), :p, :o)
        ON CONFLICT (kafka_partition, kafka_offset) DO NOTHING
        RETURNING id
    """), {"sid": msg.station_id, "ts": msg.timestamp, "seq": msg.seq, "scenario": msg.scenario,
           "is_anomaly": msg.is_anomaly, "values": json.dumps(values), "flags": flags,
           "raw": json.dumps(raw), "p": partition, "o": offset}).first()
    if row is None:
        return None
    c.execute(text("""
        UPDATE stations SET last_seen = :ts, status = 'online', scenario = :scenario,
               battery_pct = :bat, rssi_dbm = :rssi, firmware = :fw
        WHERE station_id = :sid
    """), {"ts": msg.timestamp, "scenario": msg.scenario, "bat": msg.device.battery_pct,
           "rssi": msg.device.rssi_dbm, "fw": msg.device.firmware, "sid": msg.station_id})
    return row[0]


def insert_prediction(c: Connection, measurement_id: int, msg, potability: float | None,
                      model_name: str | None, model_version: str | None,
                      anomaly: tuple, threshold: float = 0.5) -> None:
    score, anomalous, top = anomaly
    c.execute(text("""
        INSERT INTO predictions (measurement_id, station_id, ts, potability_proba, potable,
                                 model_name, model_version, anomaly_score, is_anomaly,
                                 top_features)
        VALUES (:mid, :sid, :ts, :proba, :potable, :mn, :mv, :score, :anom,
                CAST(:top AS JSONB))
    """), {"mid": measurement_id, "sid": msg.station_id, "ts": msg.timestamp,
           "proba": potability, "potable": None if potability is None else potability >= threshold,
           "mn": model_name if potability is not None else None,
           "mv": model_version if potability is not None else None,
           "score": score, "anom": anomalous, "top": json.dumps(top)})


def upsert_alert(c: Connection, station_id: str, spec, ts: datetime,
                 measurement_id: int | None, model_name: str | None,
                 model_version: str | None) -> tuple[int, bool]:
    """Crée l'alerte, ou incrémente une alerte identique encore ouverte (anti-doublon).

    Renvoie (id, nouvelle_alerte).
    """
    since = ts - timedelta(seconds=config.ALERT_COOLDOWN_S)
    existing = c.execute(text("""
        SELECT id FROM alerts
        WHERE station_id = :sid AND category = :cat AND title = :title
          AND status <> 'resolved' AND last_seen >= :since
        ORDER BY last_seen DESC LIMIT 1
    """), {"sid": station_id, "cat": spec.category, "title": spec.title, "since": since}).first()
    if existing:
        c.execute(text("""
            UPDATE alerts SET last_seen = :ts, occurrences = occurrences + 1,
                   score = COALESCE(:score, score), message = :msg,
                   severity = CASE WHEN :sev = 'high' THEN 'high' ELSE severity END,
                   updated_at = now()
            WHERE id = :id
        """), {"ts": ts, "score": spec.score, "msg": spec.message, "sev": spec.severity,
               "id": existing[0]})
        return existing[0], False
    row = c.execute(text("""
        INSERT INTO alerts (station_id, category, severity, title, message, parameters, score,
                            model_name, model_version, measurement_id, first_seen, last_seen)
        VALUES (:sid, :cat, :sev, :title, :msg, CAST(:params AS JSONB), :score, :mn, :mv, :mid,
                :ts, :ts)
        RETURNING id
    """), {"sid": station_id, "cat": spec.category, "sev": spec.severity, "title": spec.title,
           "msg": spec.message, "params": json.dumps(spec.parameters, default=str),
           "score": spec.score, "mn": model_name, "mv": model_version, "mid": measurement_id,
           "ts": ts}).first()
    return row[0], True


def record_status(c: Connection, payload: dict) -> bool:
    """Statut station (online/offline/...) ; False si la station est inconnue."""
    sid = payload.get("station_id")
    if not sid or not station_exists(c, sid):
        return False
    ts = payload.get("timestamp") or datetime.now(timezone.utc).isoformat()
    c.execute(text("""
        INSERT INTO station_status_events (station_id, ts, status, reason)
        VALUES (:sid, :ts, :status, :reason)
    """), {"sid": sid, "ts": ts, "status": payload["status"], "reason": payload.get("reason")})
    if payload["status"] in ("online", "offline"):
        c.execute(text("UPDATE stations SET status = :st, status_reason = :r "
                       "WHERE station_id = :sid"),
                  {"st": payload["status"], "r": payload.get("reason"), "sid": sid})
    return True


def record_heartbeat(c: Connection, payload: dict) -> None:
    c.execute(text("""
        UPDATE gateways SET last_heartbeat = :ts, stations_online = :on, stations_total = :tot
        WHERE gateway_id = :gid
    """), {"ts": payload.get("timestamp"), "on": payload.get("stations_online"),
           "tot": payload.get("stations_total"), "gid": payload.get("gateway_id")})
