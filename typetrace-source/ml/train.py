"""Train and evaluate a closed-set keystroke identification model."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import accuracy_score, balanced_accuracy_score, confusion_matrix, f1_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder

from feature_extraction import METADATA_COLUMNS, build_feature_table


def split_samples(table: pd.DataFrame, test_size: float, seed: int) -> tuple[np.ndarray, np.ndarray, str]:
    """Prefer a cross-session holdout when each user has multiple collections."""
    usable_collections = table["collection_id"].astype(str).str.len().gt(0)
    if usable_collections.all() and table.groupby("subject_id")["collection_id"].nunique().min() >= 2:
        test_indices: list[int] = []
        for _, group in table.groupby("subject_id"):
            ordered = sorted(group["collection_id"].astype(str).unique())
            held_out = ordered[-1]
            test_indices.extend(group.index[group["collection_id"].astype(str) == held_out].tolist())
        test_mask = table.index.isin(test_indices)
        return table.index[~test_mask].to_numpy(), table.index[test_mask].to_numpy(), "last collection per subject"

    labels = table["subject_id"].astype(str)
    if labels.value_counts().min() < 2:
        raise ValueError("Every subject needs at least two samples; 8–12 is strongly recommended")
    train_index, test_index = train_test_split(
        table.index.to_numpy(), test_size=test_size, random_state=seed, stratify=labels
    )
    return train_index, test_index, "stratified sample holdout"


def build_model(kind: str, class_count: int, seed: int, jobs: int):
    if kind == "histgb":
        return HistGradientBoostingClassifier(
            learning_rate=0.08,
            max_iter=220,
            max_leaf_nodes=15,
            min_samples_leaf=2,
            l2_regularization=0.2,
            random_state=seed,
        )
    try:
        from xgboost import XGBClassifier
    except ImportError as exc:
        raise SystemExit(
            "xgboost is not installed. Run `pip install -r ml/requirements.txt` "
            "or use `--model histgb` for the scikit-learn smoke test."
        ) from exc
    return XGBClassifier(
        objective="multi:softprob",
        num_class=class_count,
        n_estimators=420,
        max_depth=4,
        learning_rate=0.045,
        subsample=0.85,
        colsample_bytree=0.9,
        min_child_weight=2,
        reg_lambda=1.25,
        reg_alpha=0.05,
        eval_metric="mlogloss",
        random_state=seed,
        n_jobs=jobs,
        tree_method="hist",
    )


def verification_threshold(probabilities: np.ndarray, truth: np.ndarray) -> dict[str, float]:
    genuine = probabilities[np.arange(len(truth)), truth]
    impostor_mask = np.ones_like(probabilities, dtype=bool)
    impostor_mask[np.arange(len(truth)), truth] = False
    impostor = probabilities[impostor_mask]
    thresholds = np.linspace(0, 1, 2001)
    far = np.array([(impostor >= threshold).mean() for threshold in thresholds])
    frr = np.array([(genuine < threshold).mean() for threshold in thresholds])
    index = int(np.argmin(np.abs(far - frr)))
    return {
        "threshold": float(thresholds[index]),
        "far": float(far[index]),
        "frr": float(frr[index]),
        "eer_estimate": float((far[index] + frr[index]) / 2),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, help="Wide or tidy keystroke CSV")
    parser.add_argument("--output", default="artifacts/typetrace", help="Artifact directory")
    parser.add_argument("--model", choices=["xgb", "histgb"], default="xgb")
    parser.add_argument("--test-size", type=float, default=0.25)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--jobs", type=int, default=-1)
    args = parser.parse_args()

    output = Path(args.output)
    output.mkdir(parents=True, exist_ok=True)
    table = build_feature_table(args.input).reset_index(drop=True)
    counts = table["subject_id"].value_counts()
    if counts.min() < 4:
        raise ValueError("Every subject needs at least four samples for this training command")

    feature_names = [column for column in table.columns if column not in METADATA_COLUMNS]
    encoder = LabelEncoder()
    encoded = encoder.fit_transform(table["subject_id"].astype(str))
    train_index, test_index, split_strategy = split_samples(table, args.test_size, args.seed)
    x_train = table.loc[train_index, feature_names].to_numpy(dtype=np.float32)
    x_test = table.loc[test_index, feature_names].to_numpy(dtype=np.float32)
    y_train, y_test = encoded[train_index], encoded[test_index]

    missing = sorted(set(range(len(encoder.classes_))) - set(np.unique(y_train)))
    if missing:
        raise ValueError(f"Training split lost classes: {missing}. Add more sessions per subject.")

    model = build_model(args.model, len(encoder.classes_), args.seed, args.jobs)
    model.fit(x_train, y_train)
    predictions = model.predict(x_test).astype(int)
    probabilities = model.predict_proba(x_test)
    threshold = verification_threshold(probabilities, y_test)
    matrix = confusion_matrix(y_test, predictions, labels=np.arange(len(encoder.classes_)))

    metrics: dict[str, Any] = {
        "model": args.model,
        "samples": int(len(table)),
        "subjects": int(len(encoder.classes_)),
        "features": len(feature_names),
        "train_samples": int(len(train_index)),
        "test_samples": int(len(test_index)),
        "split_strategy": split_strategy,
        "accuracy": float(accuracy_score(y_test, predictions)),
        "balanced_accuracy": float(balanced_accuracy_score(y_test, predictions)),
        "macro_f1": float(f1_score(y_test, predictions, average="macro", zero_division=0)),
        "verification": threshold,
    }

    bundle = {
        "format_version": 1,
        "model": model,
        "model_kind": args.model,
        "label_encoder": encoder,
        "feature_names": feature_names,
        "verification_threshold": threshold["threshold"],
    }
    joblib.dump(bundle, output / "model.joblib")
    pd.DataFrame(matrix, index=encoder.classes_, columns=encoder.classes_).to_csv(output / "confusion_matrix.csv")
    (output / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    (output / "manifest.json").write_text(
        json.dumps(
            {
                "format_version": 1,
                "input": str(Path(args.input)),
                "labels": encoder.classes_.tolist(),
                "feature_names": feature_names,
                "warning": "Closed-set research baseline. Revalidate threshold for every new population and device mix.",
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
