"""Identify a sample or verify a claimed user with a saved TypeTrace model."""

from __future__ import annotations

import argparse
import json

import joblib
import numpy as np

from feature_extraction import build_feature_table


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", required=True, help="Path to model.joblib")
    parser.add_argument("--input", required=True, help="CSV containing one or more samples")
    parser.add_argument("--claimed-user", help="If set, perform verification against this enrolled identity")
    parser.add_argument("--limit", type=int, help="Optionally limit the number of extracted samples reported")
    args = parser.parse_args()

    bundle = joblib.load(args.model)
    table = build_feature_table(args.input)
    if args.limit is not None:
        table = table.head(args.limit)
    features = table.reindex(columns=bundle["feature_names"]).to_numpy(dtype=np.float32)
    probabilities = bundle["model"].predict_proba(features)
    encoder = bundle["label_encoder"]
    threshold = float(bundle["verification_threshold"])
    records = []

    for row_index, (_, row) in enumerate(table.iterrows()):
        order = np.argsort(probabilities[row_index])[::-1]
        top = [
            {"subject_id": str(encoder.inverse_transform([int(index)])[0]), "score": float(probabilities[row_index, index])}
            for index in order[:3]
        ]
        result = {"sample_id": str(row["sample_id"]), "top_matches": top}
        if args.claimed_user:
            if args.claimed_user not in set(encoder.classes_):
                raise SystemExit(f"Claimed user {args.claimed_user!r} is not enrolled")
            class_index = int(encoder.transform([args.claimed_user])[0])
            score = float(probabilities[row_index, class_index])
            result["verification"] = {
                "claimed_user": args.claimed_user,
                "score": score,
                "threshold": threshold,
                "accepted": score >= threshold,
            }
        records.append(result)
    print(json.dumps(records, indent=2))


if __name__ == "__main__":
    main()
