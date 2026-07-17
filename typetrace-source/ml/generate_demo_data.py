"""Generate a deterministic synthetic dataset for installation smoke tests."""

from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
import pandas as pd


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", default="data/demo_keystrokes.csv")
    parser.add_argument("--subjects", type=int, default=8)
    parser.add_argument("--sessions", type=int, default=4)
    parser.add_argument("--samples-per-session", type=int, default=3)
    parser.add_argument("--keys", type=int, default=64)
    parser.add_argument("--seed", type=int, default=7)
    args = parser.parse_args()

    random = np.random.default_rng(args.seed)
    records = []
    for subject in range(args.subjects):
        base_dwell = 64 + subject * 8.5
        base_gap = 38 + (subject % 4) * 22
        variability = 7 + (subject % 3) * 3
        for collection in range(args.sessions):
            session_shift = random.normal(0, 4)
            for attempt in range(args.samples_per_session):
                clock = 0.0
                sample_id = f"u{subject:02d}-s{collection:02d}-a{attempt:02d}"
                for key_index in range(args.keys):
                    gap = max(-25, random.normal(base_gap + session_shift, variability))
                    clock += gap
                    dwell = max(25, random.normal(base_dwell + session_shift * 0.4, variability * 0.7))
                    records.append(
                        {
                            "subject_id": f"user-{subject:02d}",
                            "sample_id": sample_id,
                            "collection_id": f"session-{collection:02d}",
                            "key_index": key_index,
                            "key_code": f"Key{chr(65 + (key_index * 7 + subject) % 26)}",
                            "press_ms": round(clock, 3),
                            "release_ms": round(clock + dwell, 3),
                        }
                    )
                    clock += dwell

    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    pd.DataFrame.from_records(records).to_csv(output, index=False)
    print(f"Wrote {len(records):,} key rows to {output}")


if __name__ == "__main__":
    main()

