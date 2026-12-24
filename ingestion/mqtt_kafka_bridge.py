"""Bridge MQTT -> Kafka.

Composant explicite (Kafka ne lit pas MQTT directement) :
- s'abonne à aquasentinel/# sur Mosquitto (QoS 1, session persistante)
- route chaque message vers le bon topic Kafka selon le suffixe du topic MQTT
- clé Kafka = station_id (ou gateway_id) : l'ordre des messages d'une station est conservé
- message illisible -> topic de rejet water.measurements.dlq (rien n'est perdu en silence)
- producteur idempotent, acks=all ; vidage propre du tampon à l'arrêt

    python -m ingestion.mqtt_kafka_bridge
"""
from __future__ import annotations

import json
import logging
import signal
import threading
import time
from datetime import datetime, timezone

import paho.mqtt.client as mqtt
from confluent_kafka import KafkaException, Producer
from confluent_kafka.admin import AdminClient, NewTopic

from ingestion import config

log = logging.getLogger("bridge")


def route(mqtt_topic: str) -> str | None:
    """Topic Kafka correspondant à un topic MQTT (None = ignoré)."""
    kind = mqtt_topic.rsplit("/", 1)[-1]
    return {
        "measurements": config.TOPIC_RAW,
        "status": config.TOPIC_STATUS,
        "heartbeat": config.TOPIC_HEARTBEAT,
    }.get(kind)   # les "commands" ne vont pas dans Kafka


def build_record(mqtt_topic: str, raw: bytes) -> tuple[str, str, bytes]:
    """Transforme un message MQTT en (topic Kafka, clé, valeur)."""
    received = datetime.now(timezone.utc).isoformat(timespec="milliseconds")
    target = route(mqtt_topic)
    try:
        payload = json.loads(raw)
        if not isinstance(payload, dict):
            raise ValueError("le message n'est pas un objet JSON")
        if target == config.TOPIC_RAW and "station_id" not in payload:
            raise ValueError("station_id manquant")
    except ValueError as exc:
        dlq = {
            "error": str(exc),
            "mqtt_topic": mqtt_topic,
            "raw": raw.decode("utf-8", errors="replace")[:2000],
            "bridge_received_at": received,
        }
        return config.TOPIC_DLQ, mqtt_topic, json.dumps(dlq).encode()

    payload["mqtt_topic"] = mqtt_topic
    payload["bridge_received_at"] = received
    key = payload.get("station_id") or payload.get("gateway_id") or mqtt_topic
    return target, key, json.dumps(payload, ensure_ascii=False).encode()


def ensure_topics(bootstrap: str) -> None:
    admin = AdminClient({"bootstrap.servers": bootstrap})
    existing = set(admin.list_topics(timeout=10).topics)
    new = [NewTopic(t, num_partitions=p, replication_factor=1)
           for t, p in config.TOPICS.items() if t not in existing]
    for topic, fut in admin.create_topics(new).items() if new else []:
        try:
            fut.result()
            log.info("Topic Kafka créé : %s", topic)
        except KafkaException as exc:
            log.warning("Topic %s : %s", topic, exc)


class Bridge:
    def __init__(self):
        self.stats = {"mqtt_received": 0, "kafka_sent": 0, "kafka_failed": 0, "dlq": 0,
                      "ignored": 0}
        self.lock = threading.Lock()
        self.producer = Producer({
            "bootstrap.servers": config.KAFKA_BOOTSTRAP,
            "client.id": "aqs-mqtt-kafka-bridge",
            "acks": "all",
            "enable.idempotence": True,
            "linger.ms": 20,
            "compression.type": "lz4",
        })
        self.mqtt = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2,
                                client_id="aqs-mqtt-kafka-bridge", clean_session=False)
        if config.MQTT_USER:
            self.mqtt.username_pw_set(config.MQTT_USER, config.MQTT_PASSWORD)
        self.mqtt.on_connect = self.on_connect
        self.mqtt.on_disconnect = self.on_disconnect
        self.mqtt.on_message = self.on_message
        self.mqtt.reconnect_delay_set(1, 30)

    def _count(self, key: str) -> None:
        with self.lock:
            self.stats[key] += 1

    def on_connect(self, client, userdata, flags, reason_code, properties):
        if reason_code.is_failure:
            log.error("Connexion MQTT refusée : %s", reason_code)
            return
        client.subscribe(config.MQTT_TOPIC, qos=1)
        log.info("MQTT connecté, abonné à %s", config.MQTT_TOPIC)

    def on_disconnect(self, client, userdata, flags, reason_code, properties):
        log.warning("MQTT déconnecté (%s), reconnexion automatique...", reason_code)

    def on_delivery(self, err, msg):
        self._count("kafka_failed" if err else "kafka_sent")
        if err:
            log.error("Échec Kafka %s : %s", msg.topic(), err)

    def on_message(self, client, userdata, msg):
        self._count("mqtt_received")
        topic, key, value = build_record(msg.topic, msg.payload)
        if topic is None:
            self._count("ignored")
            return
        if topic == config.TOPIC_DLQ:
            self._count("dlq")
            log.warning("Message invalide -> DLQ (%s)", msg.topic)
        while True:
            try:
                self.producer.produce(topic, key=key, value=value, on_delivery=self.on_delivery)
                break
            except BufferError:            # tampon local plein : on laisse Kafka respirer
                self.producer.poll(0.5)
        self.producer.poll(0)

    def run(self) -> None:
        ensure_topics(config.KAFKA_BOOTSTRAP)
        self.mqtt.connect_async(config.MQTT_HOST, config.MQTT_PORT, keepalive=30)
        self.mqtt.loop_start()
        stop = threading.Event()
        signal.signal(signal.SIGINT, lambda *_: stop.set())
        signal.signal(signal.SIGTERM, lambda *_: stop.set())
        last = time.monotonic()
        try:
            while not stop.is_set():
                self.producer.poll(0.5)
                if time.monotonic() - last >= 30:
                    last = time.monotonic()
                    log.info("Stats : %s", self.stats)
        finally:
            self.mqtt.loop_stop()
            self.mqtt.disconnect()
            remaining = self.producer.flush(10)
            log.info("Arrêt. Stats finales : %s (non envoyés : %d)", self.stats, remaining)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    Bridge().run()


if __name__ == "__main__":
    main()
