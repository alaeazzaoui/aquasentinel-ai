"""Envoie une commande à distance à une station via MQTT.

    python -m simulator.command ST-005 set_scenario leak
    python -m simulator.command ST-005 set_scenario normal
    python -m simulator.command ST-002 deactivate
    python -m simulator.command ST-002 activate
"""
import argparse
import json
import os
from pathlib import Path

import paho.mqtt.client as mqtt
import yaml
from dotenv import load_dotenv

load_dotenv()
CONFIG = Path(__file__).parent / "config" / "network.yaml"
# Stations de l'ESP32 Wokwi (hors du fichier de configuration Python)
EXTERNAL = {"ST-010": ("est", "GW-E"), "ST-011": ("est", "GW-E"), "ST-012": ("est", "GW-E")}


def station_route(station_id: str) -> tuple[str, str]:
    if station_id in EXTERNAL:
        return EXTERNAL[station_id]
    cfg = yaml.safe_load(CONFIG.read_text(encoding="utf-8"))
    zones = {g["id"]: g["zone"] for g in cfg["gateways"]}
    for s in cfg["stations"]:
        if s["id"] == station_id:
            return zones[s["gateway"]], s["gateway"]
    raise SystemExit(f"Station inconnue : {station_id}")


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("station_id")
    p.add_argument("action", choices=["set_scenario", "activate", "deactivate"])
    p.add_argument("scenario", nargs="?")
    args = p.parse_args()
    if args.action == "set_scenario" and not args.scenario:
        p.error("set_scenario demande un nom de scénario")

    zone, gw = station_route(args.station_id)
    topic = f"aquasentinel/{zone}/{gw}/{args.station_id}/commands"
    payload = {"action": args.action}
    if args.scenario:
        payload["scenario"] = args.scenario

    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="aqs-command-cli")
    if os.getenv("MQTT_USER"):
        client.username_pw_set(os.getenv("MQTT_USER"), os.getenv("MQTT_PASSWORD"))
    client.connect(os.getenv("MQTT_HOST", "localhost"), int(os.getenv("MQTT_PORT", "1883")))
    client.loop_start()
    client.publish(topic, json.dumps(payload), qos=1).wait_for_publish(5)
    client.loop_stop()
    client.disconnect()
    print(f"Commande envoyée sur {topic} : {payload}")


if __name__ == "__main__":
    main()
