"""Nœud capteur virtuel : identité, état de l'appareil et production des messages."""
from __future__ import annotations

import random
from dataclasses import dataclass, field
from datetime import datetime, timezone

from simulator.generators import Generator
from simulator.scenarios import validate


@dataclass
class Station:
    id: str
    name: str
    type: str
    gateway: str
    zone: str
    lat: float
    lon: float
    sampling_interval_s: float
    firmware: str
    active: bool = True
    scenario: str = "normal"
    battery_pct: float = field(default_factory=lambda: random.uniform(70, 100))
    seq: int = 0

    def __post_init__(self):
        seed = int(self.id.split("-")[1])
        self._gen = Generator(self.type, seed=seed)
        self._rng = random.Random(seed * 7)
        self.set_scenario(self.scenario)

    def set_scenario(self, scenario: str) -> None:
        validate(self.type, scenario)
        self.scenario = scenario
        self._gen.set_scenario(scenario)

    def read(self) -> dict | None:
        """Une lecture capteur. None = aucun message émis (station inactive ou silencieuse)."""
        if not self.active:
            return None
        values = self._gen.next()
        if values is None:
            return None
        self.seq += 1
        self.battery_pct = max(self.battery_pct - self._rng.uniform(0.001, 0.01), 0)
        return {
            "station_id": self.id,
            "station_type": self.type,
            "zone": self.zone,
            "gateway_id": self.gateway,
            "timestamp": datetime.now(timezone.utc).isoformat(timespec="milliseconds"),
            "seq": self.seq,
            "measurements": values,
            "device": {
                "battery_pct": round(self.battery_pct, 2),
                "rssi_dbm": round(self._rng.gauss(-67, 4)),
                "firmware": self.firmware,
            },
            # étiquettes de simulation (vérité terrain pour l'évaluation des modèles)
            "scenario": self.scenario,
            "is_anomaly": self.scenario != "normal",
        }

    def info(self) -> dict:
        return {
            "station_id": self.id,
            "station_name": self.name,
            "station_type": self.type,
            "zone": self.zone,
            "gateway_id": self.gateway,
            "lat": self.lat,
            "lon": self.lon,
            "sampling_interval_s": self.sampling_interval_s,
            "firmware": self.firmware,
            "active": self.active,
            "scenario": self.scenario,
        }
