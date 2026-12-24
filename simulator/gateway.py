"""Passerelle de zone (edge) : collecte les stations, contrôle, met en tampon, publie.

Rôle edge :
- contrôle des valeurs (plages techniques) et marquage `quality_flags`
- détection des stations silencieuses -> message de statut `offline`
- tampon local (deque) si le broker est injoignable, renvoyé à la reconnexion
- heartbeat périodique de la passerelle
"""
from __future__ import annotations

from collections import deque
from datetime import datetime, timezone

from simulator.generators import QUALITY_LIMITS
from simulator.station import Station

TECH_LIMITS = {
    **QUALITY_LIMITS,
    "pressure_bar": (0, 10),
    "flow_l_min": (0, 1000),
    "moisture_detected": (0, 1),
    "level_pct": (0, 100),
    "volume_m3": (0, 10000),
    "inflow_m3_h": (0, 500),
    "outflow_m3_h": (0, 500),
}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def topic(zone: str, gateway: str, station: str | None, kind: str) -> str:
    if station is None:
        return f"aquasentinel/{zone}/{gateway}/{kind}"
    return f"aquasentinel/{zone}/{gateway}/{station}/{kind}"


class Gateway:
    def __init__(self, gw_id: str, zone: str, name: str, stations: list[Station], sink,
                 heartbeat_interval_s: float, offline_after_missed: int, buffer_size: int = 5000):
        self.id, self.zone, self.name = gw_id, zone, name
        self.stations = {s.id: s for s in stations}
        self.sink = sink
        self.heartbeat_interval_s = heartbeat_interval_s
        self.offline_after_missed = offline_after_missed
        self.buffer: deque = deque(maxlen=buffer_size)
        self.next_due = {s.id: 0.0 for s in stations}
        self.last_seen: dict[str, float | None] = {s.id: None for s in stations}
        self.online = {s.id: True for s in stations}
        self.next_heartbeat = 0.0
        self.stats = {"received": 0, "published": 0, "flagged": 0, "buffered": 0}

    # ------------------------------------------------------------------ contrôle edge
    @staticmethod
    def check(measurements: dict) -> list[str]:
        flags = []
        for k, v in measurements.items():
            if v is None:
                flags.append(f"missing:{k}")
            elif k in TECH_LIMITS and not (TECH_LIMITS[k][0] <= v <= TECH_LIMITS[k][1]):
                flags.append(f"out_of_range:{k}")
        return flags

    # ------------------------------------------------------------------ publication
    def _send(self, t: str, payload: dict) -> None:
        self.buffer.append((t, payload))
        self.flush()

    def flush(self) -> None:
        while self.buffer:
            t, payload = self.buffer[0]
            if not self.sink.publish(t, payload):
                self.stats["buffered"] = len(self.buffer)
                return                      # broker injoignable : on garde le tampon
            self.buffer.popleft()
            self.stats["published"] += 1
        self.stats["buffered"] = 0

    def _status(self, st: Station, status: str, reason: str) -> None:
        self._send(
            topic(self.zone, self.id, st.id, "status"),
            {"station_id": st.id, "gateway_id": self.id, "zone": self.zone,
             "status": status, "reason": reason, "timestamp": now_iso()},
        )

    # ------------------------------------------------------------------ commandes
    def apply_command(self, cmd: dict) -> bool:
        """Applique une commande reçue à distance. Renvoie False si la station n'est pas ici.

        Commandes : {"action": "set_scenario", "scenario": "leak"} | {"action": "activate"}
                    | {"action": "deactivate"}
        """
        st = self.stations.get(cmd.get("station_id"))
        if st is None:
            return False
        action = cmd.get("action")
        try:
            if action == "set_scenario":
                st.set_scenario(cmd["scenario"])
                status, reason = "online" if st.active else "offline", f"scénario -> {st.scenario}"
            elif action == "activate":
                st.active = True
                status, reason = "online", "station activée à distance"
            elif action == "deactivate":
                st.active = False
                status, reason = "offline", "station désactivée à distance"
            else:
                raise ValueError(f"action inconnue : {action}")
        except (KeyError, ValueError) as exc:
            status, reason = "command_rejected", str(exc)
        self._status(st, status, reason)
        if status != "command_rejected":
            self.online[st.id] = st.active
        return True

    # ------------------------------------------------------------------ boucle
    def tick(self, now: float, speed: float) -> None:
        for sid, st in self.stations.items():
            if self.last_seen[sid] is None:
                self.last_seen[sid] = now          # point de départ du suivi
            if now >= self.next_due[sid]:
                self.next_due[sid] = now + st.sampling_interval_s / speed
                msg = st.read()
                if msg is not None:
                    self.stats["received"] += 1
                    self.last_seen[sid] = now
                    msg["quality_flags"] = self.check(msg["measurements"])
                    msg["gateway_received_at"] = now_iso()
                    if msg["quality_flags"]:
                        self.stats["flagged"] += 1
                    if not self.online[sid]:
                        self.online[sid] = True
                        self._status(st, "online", "messages reçus à nouveau")
                    self._send(topic(self.zone, self.id, sid, "measurements"), msg)

            # station silencieuse trop longtemps -> hors ligne
            silent = now - self.last_seen[sid]
            limit = self.offline_after_missed * st.sampling_interval_s / speed
            if self.online[sid] and silent > limit:
                self.online[sid] = False
                reason = "station désactivée" if not st.active else "aucun message reçu"
                self._status(st, "offline", reason)

        if now >= self.next_heartbeat:
            self.next_heartbeat = now + self.heartbeat_interval_s / speed
            self._send(
                topic(self.zone, self.id, None, "heartbeat"),
                {"gateway_id": self.id, "zone": self.zone, "timestamp": now_iso(),
                 "stations_online": sum(self.online.values()),
                 "stations_total": len(self.stations), **self.stats},
            )
