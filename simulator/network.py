"""Construction du réseau (stations + passerelles) à partir du fichier de configuration."""
from __future__ import annotations

from pathlib import Path

import yaml

from simulator.gateway import Gateway
from simulator.station import Station

DEFAULT_CONFIG = Path(__file__).parent / "config" / "network.yaml"


def load_network(sink, config_path: str | Path = DEFAULT_CONFIG,
                 scenarios: dict[str, str] | None = None) -> list[Gateway]:
    with open(config_path, encoding="utf-8") as f:
        cfg = yaml.safe_load(f)
    d = cfg["defaults"]
    zones = {g["id"]: g["zone"] for g in cfg["gateways"]}
    scenarios = scenarios or {}

    stations = []
    for s in cfg["stations"]:
        st = Station(
            id=s["id"], name=s["name"], type=s["type"], gateway=s["gateway"],
            zone=zones[s["gateway"]], lat=s["lat"], lon=s["lon"],
            sampling_interval_s=s.get("sampling_interval_s", d["sampling_interval_s"]),
            firmware=s.get("firmware", d["firmware"]),
            active=s.get("active", True),
        )
        if st.id in scenarios:
            st.set_scenario(scenarios[st.id])
        stations.append(st)

    unknown = set(scenarios) - {s.id for s in stations}
    if unknown:
        raise ValueError(f"Stations inconnues : {', '.join(sorted(unknown))}")

    return [
        Gateway(
            g["id"], g["zone"], g["name"],
            [s for s in stations if s.gateway == g["id"]],
            sink,
            heartbeat_interval_s=d["heartbeat_interval_s"],
            offline_after_missed=d["offline_after_missed"],
        )
        for g in cfg["gateways"]
    ]
