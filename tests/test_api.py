"""Tests de l'API. Les tests qui lisent la base sont ignorés si PostgreSQL n'est pas joignable."""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from api.deps import get_engine, get_model
from api.main import app

client = TestClient(app)


def db_available() -> bool:
    try:
        with get_engine().connect() as c:
            c.execute(text("SELECT 1 FROM stations LIMIT 1"))
        return True
    except Exception:
        return False


needs_db = pytest.mark.skipif(not db_available(), reason="PostgreSQL indisponible")
# en CI le modèle (suivi par DVC, remote local) n'est pas disponible
needs_model = pytest.mark.skipif(get_model().model is None, reason="aucun modèle disponible")


def test_health_responds():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] in ("ok", "degraded")


@needs_model
def test_predict_returns_probability_and_disclaimer():
    r = client.post("/api/v1/predict", json={
        "ph": 7.1, "Hardness": 196, "Solids": 22000, "Chloramines": 7.1, "Sulfate": 333,
        "Conductivity": 426, "Organic_carbon": 14.3, "Trihalomethanes": 66, "Turbidity": 3.9})
    assert r.status_code == 200
    body = r.json()
    assert 0 <= body["potability_proba"] <= 1
    assert "diagnostic" in body["disclaimer"]


def test_predict_rejects_invalid_ph():
    assert client.post("/api/v1/predict", json={"ph": 20}).status_code == 422


def test_predict_needs_enough_features():
    assert client.post("/api/v1/predict", json={"ph": 7}).status_code == 422


def test_openapi_lists_required_endpoints():
    paths = client.get("/openapi.json").json()["paths"]
    for p in ["/health", "/api/v1/dashboard/summary", "/api/v1/stations",
              "/api/v1/stations/{station_id}", "/api/v1/stations/{station_id}/measurements",
              "/api/v1/alerts", "/api/v1/alerts/{alert_id}", "/api/v1/predictions/latest",
              "/api/v1/mlops/status"]:
        assert p in paths


def test_mlops_status_without_failing():
    r = client.get("/api/v1/mlops/status")
    assert r.status_code == 200 and r.json()["model_name"] == "water-potability"


@needs_db
def test_stations_and_detail():
    stations = client.get("/api/v1/stations").json()
    assert len(stations) >= 9
    sid = stations[0]["station_id"]
    assert client.get(f"/api/v1/stations/{sid}").json()["station_id"] == sid
    assert client.get("/api/v1/stations/ST-999").status_code == 404


@needs_db
def test_measurements_and_summary():
    r = client.get("/api/v1/stations/ST-001/measurements", params={"limit": 5})
    assert r.status_code == 200 and len(r.json()) <= 5
    s = client.get("/api/v1/dashboard/summary").json()
    assert s["stations_total"] >= 9


@needs_db
def test_alert_update_flow():
    alerts = client.get("/api/v1/alerts").json()
    if not alerts:
        pytest.skip("aucune alerte en base")
    aid = alerts[0]["id"]
    r = client.patch(f"/api/v1/alerts/{aid}", json={"comment": "vérifié par test"})
    assert r.status_code == 200 and r.json()["comment"] == "vérifié par test"
    assert client.patch(f"/api/v1/alerts/{aid}", json={}).status_code == 422
    assert client.patch(f"/api/v1/alerts/{aid}", json={"status": "bad"}).status_code == 422


@needs_db
def test_invalid_scenario_command_rejected():
    r = client.post("/api/v1/stations/ST-001/commands",
                    json={"action": "set_scenario", "scenario": "leak"})
    assert r.status_code == 422


def _preflight(origin):
    headers = {"Origin": origin, "Access-Control-Request-Method": "GET"}
    return client.options("/health", headers=headers)


def test_cors_accepts_local_origins_on_any_port():
    for origin in ("http://localhost:5173", "http://localhost:8082", "http://127.0.0.1:19006"):
        assert _preflight(origin).headers.get("access-control-allow-origin") == origin


def test_cors_rejects_foreign_origin():
    assert "access-control-allow-origin" not in _preflight("http://evil.example").headers


def test_drift_endpoint_without_failing():
    r = client.get("/api/v1/mlops/drift")
    assert r.status_code == 200
    body = r.json()
    assert "retrain_history" in body
    if body["available"]:
        assert set(body["live"]["features"]) >= {"ph", "Turbidity"}


def test_drift_endpoint_validates_window():
    assert client.get("/api/v1/mlops/drift", params={"window": 5}).status_code == 422
