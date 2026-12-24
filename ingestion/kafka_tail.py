"""Affiche en direct les messages d'un topic Kafka (outil de démonstration / vérification).

    python -m ingestion.kafka_tail                       # water.measurements.raw
    python -m ingestion.kafka_tail water.station.status --from-beginning
"""
import argparse
import json
import uuid

from confluent_kafka import Consumer

from ingestion import config


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("topic", nargs="?", default=config.TOPIC_RAW)
    p.add_argument("--from-beginning", action="store_true")
    p.add_argument("--max", type=int, default=0, help="arrêt après N messages (0 = infini)")
    args = p.parse_args()

    consumer = Consumer({
        "bootstrap.servers": config.KAFKA_BOOTSTRAP,
        "group.id": f"aqs-tail-{uuid.uuid4().hex[:6]}",
        "auto.offset.reset": "earliest" if args.from_beginning else "latest",
        "enable.auto.commit": False,
    })
    consumer.subscribe([args.topic])
    print(f"Lecture de {args.topic} (Ctrl+C pour arrêter)")
    n = 0
    try:
        while not args.max or n < args.max:
            msg = consumer.poll(1.0)
            if msg is None or msg.error():
                continue
            n += 1
            data = json.loads(msg.value())
            m = data.get("measurements")
            if m:
                body = ", ".join(f"{k}={v}" for k, v in list(m.items())[:3])
            else:
                keys = ("status", "reason", "stations_online")
                body = {k: data[k] for k in keys if k in data}
            print(f"[p{msg.partition()}|{msg.key().decode()}] {data.get('scenario', '')} {body}")
    except KeyboardInterrupt:
        pass
    finally:
        consumer.close()


if __name__ == "__main__":
    main()
