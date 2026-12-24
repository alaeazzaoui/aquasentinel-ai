"""Écoute les messages de l'ESP32 Wokwi sur le broker public (test de l'étape 6b).

    python wokwi/listen.py
"""
import json

import paho.mqtt.client as mqtt

HOST, PORT = "broker.hivemq.com", 1883
TOPIC = "aqs-k7m2q9/aquasentinel/#"


def on_connect(client, userdata, flags, reason_code, properties):
    print(f"Connecté à {HOST} ({reason_code}) — écoute de {TOPIC}")
    client.subscribe(TOPIC, qos=1)


def on_message(client, userdata, msg):
    try:
        data = json.loads(msg.payload)
    except ValueError:
        print(msg.topic, msg.payload[:200])
        return
    if "measurements" in data:
        m = ", ".join(f"{k}={v:.2f}" if isinstance(v, float) else f"{k}={v}"
                      for k, v in list(data["measurements"].items())[:3])
        print(f"[{data['station_id']}] {m}")
    else:
        print(f"[{msg.topic.split('/')[-1]}] {data}")


client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
client.on_connect = on_connect
client.on_message = on_message
client.connect(HOST, PORT, keepalive=30)
client.loop_forever()
