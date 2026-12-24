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
CONSUMER_GROUP = os.getenv("KAFKA_CONSUMER_GROUP", "aqs-processor")

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql+psycopg2://{u}:{p}@{h}:{port}/{db}".format(
        u=os.getenv("POSTGRES_USER", "aquasentinel"),
        p=os.getenv("POSTGRES_PASSWORD", ""),
        h=os.getenv("POSTGRES_HOST", "localhost"),
        port=os.getenv("POSTGRES_PORT", "5432"),
        db=os.getenv("POSTGRES_DB", "aquasentinel"),
    ),
)

MLFLOW_TRACKING_URI = os.getenv("MLFLOW_TRACKING_URI", "sqlite:///mlflow.db")
MODEL_NAME = os.getenv("MODEL_NAME", "water-potability")
MODEL_ALIAS = os.getenv("MODEL_ALIAS", "production")
# registry : registre MLflow (développement) | bundle : paquet models/serving (conteneurs)
MODEL_SOURCE = os.getenv("MODEL_SOURCE", "registry")

# Règles d'alerte (hypothèses de démonstration, pas des normes réglementaires)
POTABILITY_ALERT_BELOW = 0.30      # probabilité de potabilité sous laquelle on signale
ANOMALY_Z = 4.0                    # écart (en écarts-types) au comportement habituel
ANOMALY_WARMUP = 20                # messages nécessaires avant de juger une station
PRESSURE_LOW_BAR = 2.5
LEVEL_HIGH_PCT = 95.0
LEVEL_LOW_PCT = 10.0
ALERT_COOLDOWN_S = 300             # même alerte ouverte -> on incrémente au lieu de recréer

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
