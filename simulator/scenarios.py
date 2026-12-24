"""Scénarios de simulation disponibles par type de station."""

COMMON = ["normal", "spike", "gradual_drift", "noisy", "missing_values", "sensor_failure"]

SCENARIOS = {
    "quality": COMMON,
    "leak": COMMON + ["leak"],
    "level": COMMON + ["overflow", "dry"],
}

# Scénarios qui produisent une alerte *technique* (station) et non une alerte qualité/réseau
TECHNICAL = {"missing_values", "sensor_failure"}


def validate(station_type: str, scenario: str) -> None:
    allowed = SCENARIOS[station_type]
    if scenario not in allowed:
        raise ValueError(
            f"Scénario '{scenario}' invalide pour une station '{station_type}'. "
            f"Choix possibles : {', '.join(allowed)}"
        )
