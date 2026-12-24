import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline

from ml.train import tune_threshold


def test_tuned_threshold_favours_minority_class():
    rng = np.random.default_rng(0)
    X = pd.DataFrame(rng.normal(size=(600, 3)), columns=["a", "b", "c"])
    # classe minoritaire (~30 %), signal faible : le F1 est meilleur sous 0,5
    y = ((X["a"] + rng.normal(scale=1.5, size=600)) > 1.0).astype(int)
    model = Pipeline([("imputer", SimpleImputer()),
                      ("model", RandomForestClassifier(n_estimators=50, random_state=0))])
    model.fit(X, y)
    thr, f1 = tune_threshold(model, X, y, seed=0)
    assert 0.2 <= thr < 0.5
    assert 0 < f1 <= 1
