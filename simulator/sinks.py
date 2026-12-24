"""Destinations des messages publiés par les passerelles.

- console : affiche un résumé de chaque message (démo / débogage)
- file    : écrit chaque message en JSON Lines (rejeu, jeux de données)
- mqtt    : publie sur le broker Mosquitto (branchement complet à l'étape 6c)
"""
from __future__ import annotations

import json
from pathlib import Path


class ConsoleSink:
    def publish(self, topic: str, payload: dict) -> bool:
        if topic.endswith("/measurements"):
            m = payload["measurements"]
            short = ", ".join(f"{k}={v}" for k, v in list(m.items())[:3])
            f = payload["quality_flags"]
            flags = f" ⚠ {len(f)} anomalie(s) technique(s) : {f[0]}…" if f else ""
            print(f"[{payload['station_id']}|{payload['scenario']:<14}] {short}{flags}")
        elif topic.endswith("/status"):
            print(f"[{payload['station_id']}] STATUT {payload['status']} ({payload['reason']})")
        else:
            print(f"[{payload['gateway_id']}] heartbeat {payload['stations_online']}/"
                  f"{payload['stations_total']} stations en ligne")
        return True


class FileSink:
    def __init__(self, path: str):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._f = open(self.path, "a", encoding="utf-8", newline="\n")

    def publish(self, topic: str, payload: dict) -> bool:
        self._f.write(json.dumps({"topic": topic, "payload": payload}, ensure_ascii=False) + "\n")
        self._f.flush()
        return True


class MqttSink:
    def __init__(self, host: str, port: int, username: str | None = None,
                 password: str | None = None, client_id: str = "aquasentinel-simulator"):
        import paho.mqtt.client as mqtt

        self.client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=client_id)
        if username:
            self.client.username_pw_set(username, password)
        self.client.reconnect_delay_set(min_delay=1, max_delay=30)
        self.client.connect_async(host, port, keepalive=30)
        self.client.loop_start()

    def publish(self, topic: str, payload: dict) -> bool:
        if not self.client.is_connected():
            return False                    # la passerelle garde le message en tampon
        info = self.client.publish(topic, json.dumps(payload, ensure_ascii=False), qos=1)
        return info.rc == 0
