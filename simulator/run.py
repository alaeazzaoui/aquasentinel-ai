"""Lance le réseau IoT virtuel.

Exemples :
  python -m simulator.run                                   # console, temps réel
  python -m simulator.run --speed 10 --duration 60          # 10x plus vite, 60 s
  python -m simulator.run --scenario ST-005=leak --scenario ST-001=spike
  python -m simulator.run --sink file --out data/stream/messages.jsonl
  python -m simulator.run --sink mqtt --mqtt-host localhost
  python -m simulator.run --list                            # stations et scénarios
"""
from __future__ import annotations

import argparse
import os
import queue
import time

from dotenv import load_dotenv

from simulator.network import DEFAULT_CONFIG, load_network
from simulator.scenarios import SCENARIOS
from simulator.sinks import ConsoleSink, FileSink, MqttSink

load_dotenv()  # MQTT_HOST, MQTT_USER, MQTT_PASSWORD depuis .env


def parse_args():
    p = argparse.ArgumentParser(description="Simulateur du réseau IoT AquaSentinel")
    p.add_argument("--config", default=str(DEFAULT_CONFIG))
    p.add_argument("--sink", choices=["console", "file", "mqtt"], default="console")
    p.add_argument("--out", default="data/stream/messages.jsonl", help="fichier pour --sink file")
    p.add_argument("--mqtt-host", default=os.getenv("MQTT_HOST", "localhost"))
    p.add_argument("--mqtt-port", type=int, default=int(os.getenv("MQTT_PORT", "1883")))
    p.add_argument("--mqtt-user", default=os.getenv("MQTT_USER"))
    p.add_argument("--mqtt-password", default=os.getenv("MQTT_PASSWORD"))
    p.add_argument("--speed", type=float, default=1.0, help="accélération du temps")
    p.add_argument("--duration", type=float, default=0, help="durée en secondes (0 = infini)")
    p.add_argument("--scenario", action="append", default=[], metavar="ST-XXX=scenario")
    p.add_argument("--list", action="store_true", help="affiche le réseau et quitte")
    return p.parse_args()


def process_commands(sink, gateways) -> None:
    """Applique les commandes MQTT reçues (set_scenario / activate / deactivate)."""
    commands = getattr(sink, "commands", None)
    while commands is not None:
        try:
            cmd = commands.get_nowait()
        except queue.Empty:
            return
        if not any(gw.apply_command(cmd) for gw in gateways):
            print(f"Commande pour une station inconnue ignorée : {cmd}")
        else:
            print(f"Commande appliquée : {cmd}")


def main() -> None:
    args = parse_args()
    scenarios = dict(s.split("=", 1) for s in args.scenario)

    if args.sink == "console":
        sink = ConsoleSink()
    elif args.sink == "file":
        sink = FileSink(args.out)
    else:
        sink = MqttSink(args.mqtt_host, args.mqtt_port, args.mqtt_user, args.mqtt_password)

    gateways = load_network(sink, args.config, scenarios)

    if args.list:
        for gw in gateways:
            print(f"{gw.id} ({gw.zone})")
            for st in gw.stations.values():
                print(f"  {st.id} {st.type:<8} {st.name:<22} scénario={st.scenario}")
        print("\nScénarios :", {k: v for k, v in SCENARIOS.items()})
        return

    n = sum(len(g.stations) for g in gateways)
    print(f"Réseau démarré : {len(gateways)} passerelles, {n} stations, sink={args.sink}, "
          f"vitesse x{args.speed}. Ctrl+C pour arrêter.")
    start = time.monotonic()
    try:
        while True:
            now = time.monotonic()
            process_commands(sink, gateways)
            for gw in gateways:
                gw.tick(now, args.speed)
            if args.duration and now - start >= args.duration:
                break
            time.sleep(0.05)
    except KeyboardInterrupt:
        pass
    finally:
        for gw in gateways:
            gw.flush()
            print(f"{gw.id} : {gw.stats}")
        if hasattr(sink, "close"):
            sink.close()


if __name__ == "__main__":
    main()
