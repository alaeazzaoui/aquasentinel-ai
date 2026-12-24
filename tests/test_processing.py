from datetime import datetime, timezone

import pytest
from pydantic import ValidationError

from ingestion.processing import AnomalyDetector, MeasurementMessage, build_alerts, clean
from simulator.station import Station


def msg_from(station: Station) -> MeasurementMessage:
    return MeasurementMessage.model_validate(station.read())


def station(type_, scenario="normal", sid="ST-001"):
    return Station(id=sid, name="T", type=type_, gateway="GW-T", zone="t", lat=0, lon=0,
                   sampling_interval_s=1, firmware="1", scenario=scenario)


def test_simulator_messages_pass_validation():
    for t in ("quality", "leak", "level"):
        assert msg_from(station(t)).station_type == t


def test_invalid_message_rejected():
    with pytest.raises(ValidationError):
        MeasurementMessage.model_validate({"station_id": "X", "measurements": {}})


def test_clean_sets_out_of_range_to_none():
    m = MeasurementMessage(station_id="ST-001", station_type="quality", zone="z",
                           gateway_id="g", timestamp=datetime.now(timezone.utc),
                           measurements={"ph": 25.0, "Turbidity": 3.0})
    values, flags = clean(m)
    assert values["ph"] is None and values["Turbidity"] == 3.0
    assert "out_of_range:ph" in flags and "missing:Sulfate" in flags


def run_detector(type_, scenario, n_normal=40, n_scenario=15, sid="ST-004"):
    st = station(type_, sid=sid)
    det = AnomalyDetector()
    for _ in range(n_normal):
        values, _ = clean(msg_from(st))
        det.score(st.id, type_, values)
    st.set_scenario(scenario)
    results = []
    for _ in range(n_scenario):
        values, _ = clean(msg_from(st))
        results.append(det.score(st.id, type_, values))
    return results


def test_detector_quiet_on_normal_data():
    assert not any(anom for _, anom, _ in run_detector("quality", "normal"))


def test_detector_flags_spike_and_drift():
    assert any(anom for _, anom, _ in run_detector("quality", "spike"))
    assert any(anom for _, anom, _ in run_detector("quality", "gradual_drift", n_scenario=40))


def test_leak_alert_on_moisture():
    alerts = build_alerts("leak", {"pressure_bar": 2.1, "flow_l_min": 160,
                                   "moisture_detected": 1}, [], (0, False, {}), None)
    assert alerts[0].category == "leak" and alerts[0].severity == "high"


def test_level_alerts():
    hi = build_alerts("level", {"level_pct": 99}, [], (0, False, {}), None)
    lo = build_alerts("level", {"level_pct": 3}, [], (0, False, {}), None)
    assert hi[0].title == "Risque de débordement" and lo[0].severity == "high"


def test_sensor_failure_is_technical_not_quality():
    flags = [f"out_of_range:{k}" for k in ("ph", "Hardness", "Solids", "Sulfate", "Turbidity")]
    alerts = build_alerts("quality", {}, flags, (9.0, True, {"ph": 9.0}), None)
    assert [a.category for a in alerts] == ["technical"]


def test_low_potability_is_low_severity_signal():
    alerts = build_alerts("quality", {}, [], (0, False, {}), 0.12)
    assert alerts[0].severity == "low" and "pas un diagnostic" in alerts[0].message
