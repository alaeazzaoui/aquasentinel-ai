"""Schémas d'entrée / sortie de l'API (documentés automatiquement dans Swagger)."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

DISCLAIMER = ("Signal de surveillance à vérifier : ce résultat n'est ni un diagnostic de "
              "potabilité ni une preuve de contamination (données simulées).")


class Station(BaseModel):
    station_id: str
    station_name: str
    station_type: Literal["quality", "leak", "level"]
    zone: str
    gateway_id: str
    lat: float | None
    lon: float | None
    source: str
    status: str
    status_reason: str | None
    scenario: str | None
    last_seen: datetime | None
    battery_pct: float | None
    rssi_dbm: float | None
    firmware: str | None
    open_alerts: int = 0


class Gateway(BaseModel):
    gateway_id: str
    zone: str
    name: str | None
    source: str
    last_heartbeat: datetime | None
    stations_online: int | None
    stations_total: int | None


class Measurement(BaseModel):
    id: int
    station_id: str
    ts: datetime
    scenario: str | None
    values: dict[str, float | None]
    quality_flags: list[str]
    potability_proba: float | None = None
    anomaly_score: float | None = None
    is_anomaly_detected: bool | None = None


class Prediction(BaseModel):
    id: int
    measurement_id: int
    station_id: str
    station_type: str
    ts: datetime
    potability_proba: float | None
    potable: bool | None
    model_name: str | None
    model_version: str | None
    anomaly_score: float | None
    is_anomaly: bool
    top_features: dict[str, float] | None
    scenario: str | None


class Alert(BaseModel):
    id: int
    station_id: str
    station_name: str
    zone: str
    category: Literal["quality", "leak", "level", "technical"]
    severity: Literal["low", "medium", "high"]
    title: str
    message: str
    parameters: dict[str, Any] | None
    score: float | None
    model_name: str | None
    model_version: str | None
    first_seen: datetime
    last_seen: datetime
    occurrences: int
    status: Literal["open", "acknowledged", "resolved"]
    comment: str | None
    updated_at: datetime


class AlertUpdate(BaseModel):
    status: Literal["open", "acknowledged", "resolved"] | None = None
    comment: str | None = Field(default=None, max_length=1000)


class Command(BaseModel):
    action: Literal["set_scenario", "activate", "deactivate"]
    scenario: str | None = None


class CommandResult(BaseModel):
    station_id: str
    topic: str
    payload: dict


class PredictInput(BaseModel):
    """Mesures pour une prédiction manuelle (valeurs manquantes autorisées : imputées)."""
    ph: float | None = Field(default=None, ge=0, le=14, examples=[7.1])
    Hardness: float | None = Field(default=None, ge=0, examples=[196.4])
    Solids: float | None = Field(default=None, ge=0, examples=[22014])
    Chloramines: float | None = Field(default=None, ge=0, examples=[7.1])
    Sulfate: float | None = Field(default=None, ge=0, examples=[333.8])
    Conductivity: float | None = Field(default=None, ge=0, examples=[426.2])
    Organic_carbon: float | None = Field(default=None, ge=0, examples=[14.3])
    Trihalomethanes: float | None = Field(default=None, ge=0, examples=[66.4])
    Turbidity: float | None = Field(default=None, ge=0, examples=[3.9])


class PredictOutput(BaseModel):
    potability_proba: float
    potable: bool
    threshold: float = 0.5          # seuil de décision du modèle (réglé à l'entraînement)
    model_name: str
    model_version: str | None
    disclaimer: str = DISCLAIMER


class Summary(BaseModel):
    stations_total: int
    stations_online: int
    stations_offline: int
    gateways_total: int
    measurements_last_hour: int
    open_alerts: int
    open_alerts_by_severity: dict[str, int]
    open_alerts_by_category: dict[str, int]
    latest_measurement_at: datetime | None
    avg_potability_last_hour: float | None
    anomaly_rate_last_hour: float | None
    disclaimer: str = DISCLAIMER
