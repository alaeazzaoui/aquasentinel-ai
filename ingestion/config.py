"""Configuration partagée des services d'ingestion (lue depuis l'environnement / .env)."""
import os

from dotenv import load_dotenv

load_dotenv()

MQTT_HOST = os.getenv("MQTT_HOST", "localhost")
MQTT_PORT = int(os.getenv("MQTT_PORT", "1883"))
MQTT_USER = os.getenv("MQTT_USER")
MQTT_PASSWORD = os.getenv("MQTT_PASSWORD")
MQTT_TOPIC = "aquasentinel/#"

KAFKA_BOOTSTRAP = os.getenv("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092")

# Topics Kafka (cahier des charges §6.3) : nom -> nombre de partitions
TOPIC_RAW = "water.measurements.raw"
TOPIC_VALIDATED = "water.measurements.validated"
TOPIC_ALERTS = "water.alerts.events"
TOPIC_STATUS = "water.station.status"
TOPIC_HEARTBEAT = "water.gateway.heartbeat"
TOPIC_DLQ = "water.measurements.dlq"   # messages invalides (dead letter queue)

TOPICS = {
    TOPIC_RAW: 3,
    TOPIC_VALIDATED: 3,
    TOPIC_ALERTS: 1,
    TOPIC_STATUS: 1,
    TOPIC_HEARTBEAT: 1,
    TOPIC_DLQ: 1,
}
