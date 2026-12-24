import numpy as np
import pandas as pd
import pytest

from ingestion.drift import build_profile, compute_drift, psi

FEATURES = ["ph", "Turbidity"]


@pytest.fixture(scope="module")
def profile():
    rng = np.random.default_rng(0)
    ref = pd.DataFrame({"ph": rng.normal(7, 1.5, 3000), "Turbidity": rng.normal(4, 0.8, 3000)})
    return build_profile(ref, FEATURES)


def _sample(n=500, ph=7.0, turb=4.0, seed=1):
    rng = np.random.default_rng(seed)
    return pd.DataFrame({"ph": rng.normal(ph, 1.5, n), "Turbidity": rng.normal(turb, 0.8, n)})


def test_psi_is_zero_for_identical_distributions():
    p = np.array([0.25, 0.25, 0.5])
    assert psi(p, p) == pytest.approx(0.0)


def test_same_distribution_is_stable(profile):
    r = compute_drift(profile, _sample())
    assert not r["drift_detected"]
    assert all(v["status"] in ("stable", "moderate") for v in r["features"].values())


def test_mean_shift_is_detected(profile):
    r = compute_drift(profile, _sample(ph=9.5))      # +1,7 écart-type sur le pH
    assert r["drift_detected"]
    assert r["drifted"] == ["ph"]
    assert r["features"]["ph"]["mean_shift_std"] > 1


def test_out_of_domain_values_are_detected(profile):
    cur = _sample()
    cur.loc[:99, "Turbidity"] = 9.5                  # 20 % de valeurs hors [p1, p99]
    r = compute_drift(profile, cur)
    assert r["features"]["Turbidity"]["ood_share"] >= 0.2
    assert "Turbidity" in r["drifted"]


def test_not_enough_data_never_triggers(profile):
    r = compute_drift(profile, _sample(n=20, ph=12))
    assert not r["enough_data"] and not r["drift_detected"]


def test_missing_feature_reported_as_no_data(profile):
    r = compute_drift(profile, _sample()[["ph"]])
    assert r["features"]["Turbidity"]["status"] == "no_data"
    assert r["evaluated_features"] == 1
