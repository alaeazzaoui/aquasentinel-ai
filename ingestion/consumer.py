"""Consommateur Kafka : validation -> PostgreSQL -> prédiction -> alertes.

- lit water.measurements.raw, water.station.status et water.gateway.heartbeat
- valide (pydantic) ; message invalide -> water.measurements.dlq
- nettoie, stocke la mesure (avec le brut), calcule potabilité (stations qualité)
  et score d'anomalie (toutes stations), crée / met à jour les alertes
- republie : mesures validées -> water.measurements.validated, alertes -> water.alerts.events
- commit Kafka seulement après l'écriture en base (au moins une fois) ; l'index unique
  (partition, offset) évite les doublons en cas de rejeu

    python -m ingestion.consumer
"""
from __future__ import annotations

import json
import logging
import signal
import time
from datetime import datetime, timezone

from confluent_kafka import Consumer, Producer
from pydantic import ValidationError
from sqlalchemy.exc import OperationalError

from ingestion import config, db
from ingestion.inference import PotabilityModel
from ingestion.mqtt_kafka_bridge import ensure_topics
from ingestion.processing import (
    AlertSpec,
    AnomalyDetector,
    MeasurementMessage,
    build_alerts,
    clean,
)

log = logging.getLogger("consumer")


class Processor:
    def __init__(self):
        self.engine = db.get_engine()
        db.seed_registry(self.engine)
        self.model = PotabilityModel()
        self.detector = AnomalyDetector()
        self.producer = Producer({"bootstrap.servers": config.KAFKA_BOOTSTRAP,
                                  "client.id": "aqs-processor", "linger.ms": 20})
        self.stats = {"measurements": 0, "duplicates": 0, "invalid": 0, "predictions": 0,
                      "alerts_new": 0, "alerts_updated": 0, "status": 0, "heartbeats": 0}

    def _publish(self, topic: str, key: str, payload: dict) -> None:
        self.producer.produce(topic, key=key, value=json.dumps(payload, default=str).encode())
        self.producer.poll(0)

    def _dlq(self, raw: bytes, error: str, topic: str) -> None:
        self.stats["invalid"] += 1
        self._publish(config.TOPIC_DLQ, topic, {"error": error, "source_topic": topic,
                                                "raw": raw.decode("utf-8", "replace")[:2000]})

    # ------------------------------------------------------------------ mesures
    def handle_measurement(self, kmsg) -> None:
        raw = kmsg.value()
        try:
            data = json.loads(raw)
            msg = MeasurementMessage.model_validate(data)
        except (ValueError, ValidationError) as exc:
            log.warning("Mesure invalide -> DLQ : %s", str(exc).splitlines()[0])
            self._dlq(raw, str(exc)[:500], kmsg.topic())
            return

        values, flags = clean(msg)
        with self.engine.begin() as c:
            if not db.station_exists(c, msg.station_id):
                self._dlq(raw, f"station inconnue : {msg.station_id}", kmsg.topic())
                return
            mid = db.insert_measurement(c, msg, values, flags, data, kmsg.partition(),
                                        kmsg.offset())
            if mid is None:
                self.stats["duplicates"] += 1
                return
            self.stats["measurements"] += 1

            potability = self.model.predict(values) if msg.station_type == "quality" else None
            anomaly = self.detector.score(msg.station_id, msg.station_type, values)
            db.insert_prediction(c, mid, msg, potability, self.model.name, self.model.version,
                                 anomaly, threshold=self.model.threshold)
            self.stats["predictions"] += 1

            for spec in build_alerts(msg.station_type, values, flags, anomaly, potability):
                aid, new = db.upsert_alert(c, msg.station_id, spec, msg.timestamp, mid,
                                           self.model.name, self.model.version)
                self.stats["alerts_new" if new else "alerts_updated"] += 1
                if new:
                    log.info("ALERTE %s [%s/%s] %s : %s", msg.station_id, spec.category,
                             spec.severity, spec.title, spec.message)
                    self._publish(config.TOPIC_ALERTS, msg.station_id, {
                        "alert_id": aid, "station_id": msg.station_id, "ts": msg.timestamp,
                        **spec.__dict__})

        self._publish(config.TOPIC_VALIDATED, msg.station_id, {
            "measurement_id": mid, "station_id": msg.station_id,
            "station_type": msg.station_type, "ts": msg.timestamp, "values": values,
            "quality_flags": flags, "potability_proba": potability,
            "anomaly_score": anomaly[0], "is_anomaly_detected": anomaly[1],
            "model_version": self.model.version})

    # ------------------------------------------------------------------ statuts
    def handle_status(self, kmsg) -> None:
        payload = json.loads(kmsg.value())
        if "status" not in payload:
            return
        with self.engine.begin() as c:
            if db.record_status(c, payload):
                self.stats["status"] += 1
                if payload["status"] == "offline":
                    spec = AlertSpec("technical", "medium", "Station hors ligne",
                                     f"Raison : {payload.get('reason', 'inconnue')}.",
                                     {"status": "offline"})
                    ts = payload.get("timestamp") or datetime.now(timezone.utc).isoformat()
                    _, new = db.upsert_alert(c, payload["station_id"], spec,
                                             datetime.fromisoformat(ts), None, None, None)
                    self.stats["alerts_new" if new else "alerts_updated"] += 1

    def handle_heartbeat(self, kmsg) -> None:
        with self.engine.begin() as c:
            db.record_heartbeat(c, json.loads(kmsg.value()))
        self.stats["heartbeats"] += 1

    # ------------------------------------------------------------------ boucle
    def run(self) -> None:
        ensure_topics(config.KAFKA_BOOTSTRAP)
        consumer = Consumer({
            "bootstrap.servers": config.KAFKA_BOOTSTRAP,
            "group.id": config.CONSUMER_GROUP,
            "auto.offset.reset": "earliest",
            "enable.auto.commit": False,
        })
        handlers = {config.TOPIC_RAW: self.handle_measurement,
                    config.TOPIC_STATUS: self.handle_status,
                    config.TOPIC_HEARTBEAT: self.handle_heartbeat}
        consumer.subscribe(list(handlers))
        running = True

        def stop(*_):
            nonlocal running
            running = False

        signal.signal(signal.SIGINT, stop)
        signal.signal(signal.SIGTERM, stop)
        log.info("Consommateur démarré (groupe %s), modèle %s v%s", config.CONSUMER_GROUP,
                 self.model.name, self.model.version)
        last = time.monotonic()
        try:
            while running:
                kmsg = consumer.poll(1.0)
                if kmsg is not None and not kmsg.error():
                    while True:
                        try:
                            handlers[kmsg.topic()](kmsg)
                            break
                        except OperationalError as exc:      # base indisponible : on réessaie
                            log.error("PostgreSQL indisponible (%s), nouvel essai dans 5 s",
                                      str(exc).splitlines()[0])
                            time.sleep(5)
                        except Exception:                    # message toxique : DLQ, on avance
                            log.exception("Erreur de traitement -> DLQ")
                            self._dlq(kmsg.value(), "erreur de traitement", kmsg.topic())
                            break
                    consumer.commit(message=kmsg, asynchronous=False)
                if time.monotonic() - last >= 30:
                    last = time.monotonic()
                    log.info("Stats : %s", self.stats)
        finally:
            consumer.close()
            self.producer.flush(10)
            log.info("Arrêt. Stats finales : %s", self.stats)


def main() -> None:
    logging.basicConfig(level=logging.INFO,
                        format="%(asctime)s %(levelname)s %(name)s %(message)s")
    Processor().run()


if __name__ == "__main__":
    main()
