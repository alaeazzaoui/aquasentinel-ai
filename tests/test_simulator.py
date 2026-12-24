import pytest

from simulator.gateway import Gateway
from simulator.network import load_network
from simulator.scenarios import SCENARIOS
from simulator.station import Station


class MemorySink:
    def __init__(self, up=True):
        self.up = up
        self.messages = []

    def publish(self, topic, payload):
        if not self.up:
            return False
        self.messages.append((topic, payload))
        return True


def make_station(type_="quality", scenario="normal", sid="ST-001"):
    return Station(id=sid, name="Test", type=type_, gateway="GW-T", zone="test",
                   lat=0, lon=0, sampling_interval_s=1, firmware="1.0.0", scenario=scenario)


def test_network_has_3_gateways_and_9_stations():
    gateways = load_network(MemorySink())
    assert len(gateways) == 3
    assert sum(len(g.stations) for g in gateways) == 9
    types = {s.type for g in gateways for s in g.stations.values()}
    assert types == {"quality", "leak", "level"}


def test_quality_message_uses_dataset_features():
    msg = make_station().read()
    assert set(msg["measurements"]) == {
        "ph", "Hardness", "Solids", "Chloramines", "Sulfate", "Conductivity",
        "Organic_carbon", "Trihalomethanes", "Turbidity",
    }
    assert msg["is_anomaly"] is False
    assert 0 <= msg["measurements"]["ph"] <= 14


def test_leak_scenario_drops_pressure_and_sets_moisture():
    normal = make_station("leak")
    leak = make_station("leak", "leak")
    for _ in range(25):
        n, lk = normal.read(), leak.read()
    assert lk["measurements"]["pressure_bar"] < n["measurements"]["pressure_bar"] - 1
    assert lk["measurements"]["moisture_detected"] == 1
    assert lk["is_anomaly"] is True


def test_overflow_fills_tank():
    st = make_station("level", "overflow", sid="ST-003")
    for _ in range(200):
        msg = st.read()
    assert msg["measurements"]["level_pct"] > 95


def test_invalid_scenario_rejected():
    with pytest.raises(ValueError):
        make_station("quality", "leak")
    assert "leak" in SCENARIOS["leak"]


def test_gateway_flags_missing_and_out_of_range():
    flags = Gateway.check({"ph": None, "Turbidity": -999.0, "Sulfate": 300})
    assert "missing:ph" in flags and "out_of_range:Turbidity" in flags
    assert not any("Sulfate" in f for f in flags)


def test_gateway_buffers_when_broker_down_then_flushes():
    sink = MemorySink(up=False)
    gw = Gateway("GW-T", "test", "T", [make_station()], sink,
                 heartbeat_interval_s=100, offline_after_missed=3)
    gw.tick(0.0, speed=1)
    assert len(gw.buffer) > 0 and not sink.messages
    sink.up = True
    gw.flush()
    assert not gw.buffer and sink.messages


def test_inactive_station_goes_offline():
    sink = MemorySink()
    st = make_station()
    st.active = False
    gw = Gateway("GW-T", "test", "T", [st], sink, heartbeat_interval_s=100,
                 offline_after_missed=3)
    for t in range(6):
        gw.tick(float(t), speed=1)
    statuses = [p for topic, p in sink.messages if topic.endswith("/status")]
    assert statuses and statuses[0]["status"] == "offline"
