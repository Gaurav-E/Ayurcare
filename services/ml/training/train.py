"""Train and evaluate the Prakriti models.

Two models are trained on the synthetic dataset:
  1. a classifier that names the Prakriti type (7 classes, single/dual/tridoshic);
  2. a regressor that estimates the Vata/Pitta/Kapha percentages.

Several classifiers are compared with stratified 5-fold cross-validation on the
training split. The best by accuracy is refit and scored once on a held-out
test split. (Class-weighted models get a better macro-F1 but skew the
probabilities that the app shows users as confidence.) Artifacts are written to models/.

Usage: python -m training.train [--data data/prakriti_synthetic.csv]
"""

from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
)
from sklearn.model_selection import StratifiedKFold, cross_validate, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, OrdinalEncoder

from app.questionnaire import FEATURES, OPTION_VALUES

MODEL_VERSION = "prakriti-2.0.0"


def one_hot() -> ColumnTransformer:
    cats = [OPTION_VALUES[f] for f in FEATURES]
    return ColumnTransformer([("onehot", OneHotEncoder(categories=cats), FEATURES)])


def ordinal() -> ColumnTransformer:
    # Options are stored in Vata, Pitta, Kapha order, so 0/1/2 is meaningful.
    cats = [OPTION_VALUES[f] for f in FEATURES]
    return ColumnTransformer([("ordinal", OrdinalEncoder(categories=cats), FEATURES)])


def candidates() -> dict[str, Pipeline]:
    return {
        "logistic_regression": Pipeline([
            ("encode", one_hot()),
            ("model", LogisticRegression(C=1.0, max_iter=2000)),
        ]),
        "logistic_regression_balanced": Pipeline([
            ("encode", one_hot()),
            ("model", LogisticRegression(C=1.0, max_iter=2000, class_weight="balanced")),
        ]),
        "random_forest": Pipeline([
            ("encode", one_hot()),
            ("model", RandomForestClassifier(n_estimators=400, min_samples_leaf=2, random_state=42, n_jobs=-1)),
        ]),
        "hist_gradient_boosting": Pipeline([
            ("encode", ordinal()),
            ("model", HistGradientBoostingClassifier(
                categorical_features=None, learning_rate=0.06, max_iter=300, random_state=42)),
        ]),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--data", type=Path, default=Path("data/prakriti_synthetic.csv"))
    parser.add_argument("--out", type=Path, default=Path("models"))
    args = parser.parse_args()

    df = pd.read_csv(args.data)
    X, y = df[FEATURES], df["prakriti"]
    mix = df[["vata", "pitta", "kapha"]].to_numpy()

    X_tr, X_te, y_tr, y_te, m_tr, m_te = train_test_split(
        X, y, mix, test_size=0.2, stratify=y, random_state=42)

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    comparison: dict[str, dict[str, float]] = {}
    for name, pipe in candidates().items():
        scores = cross_validate(pipe, X_tr, y_tr, cv=cv, scoring=["accuracy", "f1_macro"], n_jobs=1)
        comparison[name] = {
            "cv_accuracy": round(float(scores["test_accuracy"].mean()), 4),
            "cv_f1_macro": round(float(scores["test_f1_macro"].mean()), 4),
            "cv_f1_macro_std": round(float(scores["test_f1_macro"].std()), 4),
        }
        print(f"{name:<24} acc={comparison[name]['cv_accuracy']:.3f} "
              f"f1={comparison[name]['cv_f1_macro']:.3f}±{comparison[name]['cv_f1_macro_std']:.3f}")

    best_name = max(comparison, key=lambda n: comparison[n]["cv_accuracy"])
    classifier = candidates()[best_name].fit(X_tr, y_tr)
    pred = classifier.predict(X_te)
    labels = list(classifier.classes_)

    # Single-dosha "dominant" accuracy: does the top dosha of the predicted type
    # match the top dosha of the true type? Useful because dual-type boundaries are fuzzy.
    dominant_hit = np.mean([p.split("-")[0] in t.split("-") for p, t in zip(pred, y_te)])

    regressor = Pipeline([("encode", one_hot()), ("model", Ridge(alpha=1.0))]).fit(X_tr, m_tr)
    m_pred = np.clip(regressor.predict(X_te), 0.01, None)
    m_pred /= m_pred.sum(axis=1, keepdims=True)
    mae_pct = mean_absolute_error(m_te, m_pred) * 100

    metrics = {
        "model_version": MODEL_VERSION,
        "trained_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "sklearn_version": sklearn.__version__,
        "dataset": {"rows": len(df), "train": len(X_tr), "test": len(X_te),
                    "class_counts": y.value_counts().to_dict()},
        "selected_model": best_name,
        "cv_comparison": comparison,
        "test": {
            "accuracy": round(accuracy_score(y_te, pred), 4),
            "f1_macro": round(f1_score(y_te, pred, average="macro"), 4),
            "dominant_dosha_overlap": round(float(dominant_hit), 4),
            "percentages_mae": round(float(mae_pct), 2),
            "labels": labels,
            "confusion_matrix": confusion_matrix(y_te, pred, labels=labels).tolist(),
            "report": classification_report(y_te, pred, output_dict=True, zero_division=0),
        },
    }

    args.out.mkdir(parents=True, exist_ok=True)
    joblib.dump({"classifier": classifier, "regressor": regressor, "version": MODEL_VERSION,
                 "features": FEATURES}, args.out / "prakriti_model.joblib", compress=3)
    (args.out / "metrics.json").write_text(json.dumps(metrics, indent=2))

    print(f"\nSelected: {best_name}")
    print(f"Test accuracy {metrics['test']['accuracy']:.3f}, macro-F1 {metrics['test']['f1_macro']:.3f}, "
          f"dominant-dosha overlap {dominant_hit:.3f}, percentage MAE {mae_pct:.1f} pts")
    print(classification_report(y_te, pred, zero_division=0))


if __name__ == "__main__":
    main()
