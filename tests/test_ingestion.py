import json

from ingestion import config
from ingestion.mqtt_kafka_bridge import build_record, route
from simulator.gateway import Gateway
from simulator.station import Station


def test_route_by_topic_suffix():
    assert route("aquasentinel/nord/GW-N/ST-001/measurements") == config.TOPIC_RAW
    assert route("aquasentinel/nord/GW-N/ST-001/status") == config.TOPIC_STATUS
    assert route("aquasentinel/nord/GW-N/heartbeat") == config.TOPIC_HEARTBEAT
    assert route("aquasentinel/nord/GW-N/ST-001/commands") is None


def test_valid_measurement_goes_to_raw_with_station_key():
    payload = {"station_id": "ST-001", "measurements": {"ph": 7.1}}
    topic, key, value = build_record("aquasentinel/nord/GW-N/ST-001/measurements",
                                     json.dumps(payload).encode())
    data = json.loads(value)
    assert topic == config.TOPIC_RAW and key == "ST-001"
    assert data["mqtt_topic"].endswith("/measurements") and "bridge_received_at" in data


def test_invalid_json_goes_to_dlq():
    topic, _, value = build_record("aquasentinel/nord/GW-N/ST-001/measurements", b"{oops")
    assert topic == config.TOPIC_DLQ
    assert json.loads(value)["raw"] == "{oops"


def test_measurement_without_station_id_goes_to_dlq():
    topic, _, _ = build_record("aquasentinel/nord/GW-N/ST-001/measurements", b'{"ph": 7}')
    assert topic == config.TOPIC_DLQ


class MemorySink:
    def __init__(self):
        self.messages = []

    def publish(self, topic, payload):
        self.messages.append((topic, payload))
        return True


def test_gateway_applies_remote_commands():
    st = Station(id="ST-002", name="T", type="leak", gateway="GW-T", zone="t", lat=0, lon=0,
                 sampling_interval_s=1, firmware="1")
    sink = MemorySink()
    gw = Gateway("GW-T", "t", "T", [st], sink, heartbeat_interval_s=100, offline_after_missed=3)

    assert gw.apply_command({"station_id": "ST-002", "action": "set_scenario", "scenario": "leak"})
    assert st.scenario == "leak"
    assert gw.apply_command({"station_id": "ST-002", "action": "deactivate"})
    assert st.active is False
    gw.apply_command({"station_id": "ST-002", "action": "set_scenario", "scenario": "overflow"})
    assert sink.messages[-1][1]["status"] == "command_rejected"   # overflow invalide pour leak
    assert not gw.apply_command({"station_id": "ST-999", "action": "activate"})
