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


SIMULATOR_STATUS_TOPIC = "aquasentinel/simulator/status"
COMMANDS_TOPIC = "aquasentinel/+/+/+/commands"


class MqttSink:
    """Publication MQTT avancée :
    - QoS 1 (au moins une fois) pour toutes les publications
    - statuts publiés en `retain` : un nouvel abonné connaît tout de suite l'état des stations
    - Last Will : si le simulateur disparaît, le broker publie `offline` à sa place
    - abonnement aux commandes à distance (aquasentinel/{zone}/{gw}/{station}/commands)
    """

    def __init__(self, host: str, port: int, username: str | None = None,
                 password: str | None = None, client_id: str = "aquasentinel-simulator"):
        import queue

        import paho.mqtt.client as mqtt

        self.commands: queue.Queue = queue.Queue()
        self.client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=client_id)
        if username:
            self.client.username_pw_set(username, password)
        self.client.will_set(SIMULATOR_STATUS_TOPIC, json.dumps(
            {"component": "simulator", "status": "offline", "reason": "connexion perdue"}),
            qos=1, retain=True)
        self.client.on_connect = self._on_connect
        self.client.on_message = self._on_message
        self.client.reconnect_delay_set(min_delay=1, max_delay=30)
        self.client.connect_async(host, port, keepalive=30)
        self.client.loop_start()

    def _on_connect(self, client, userdata, flags, reason_code, properties):
        if reason_code.is_failure:
            print(f"Connexion MQTT refusée : {reason_code}")
            return
        print("MQTT connecté")
        client.publish(SIMULATOR_STATUS_TOPIC, json.dumps(
            {"component": "simulator", "status": "online", "reason": "démarrage"}),
            qos=1, retain=True)
        client.subscribe(COMMANDS_TOPIC, qos=1)

    def _on_message(self, client, userdata, msg):
        try:
            cmd = json.loads(msg.payload)
            cmd["station_id"] = msg.topic.split("/")[3]
            self.commands.put(cmd)
        except (ValueError, IndexError):
            print(f"Commande illisible ignorée : {msg.topic}")

    def publish(self, topic: str, payload: dict) -> bool:
        if not self.client.is_connected():
            return False                    # la passerelle garde le message en tampon
        retain = topic.endswith("/status")
        info = self.client.publish(topic, json.dumps(payload, ensure_ascii=False), qos=1,
                                   retain=retain)
        return info.rc == 0

    def close(self) -> None:
        self.client.publish(SIMULATOR_STATUS_TOPIC, json.dumps(
            {"component": "simulator", "status": "offline", "reason": "arrêt normal"}),
            qos=1, retain=True).wait_for_publish(3)
        self.client.loop_stop()
        self.client.disconnect()
