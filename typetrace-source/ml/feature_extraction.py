"""Feature extraction for fixed-text keystroke dynamics datasets.

Supports:
1. Wide Challenge-1-style rows with press-0..N and release-0..N columns.
2. Tidy rows with one key per row and press_ms/release_ms timestamps.

The default representation follows the idea used in the reference Kaggle
notebook: timing distributions are converted into 13-bin histograms for hold,
press-press and release-press durations (39 features total).
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Iterable

import numpy as np
import pandas as pd


HOLD_BINS = np.array([-np.inf, 30, 45, 60, 75, 90, 110, 135, 165, 205, 260, 340, 500, np.inf])
PP_BINS = np.array([-np.inf, 55, 75, 95, 115, 140, 170, 205, 250, 310, 390, 500, 700, np.inf])
RP_BINS = np.array([-np.inf, -80, -40, -15, 0, 20, 40, 65, 95, 135, 190, 275, 450, np.inf])

METADATA_COLUMNS = ["subject_id", "sample_id", "collection_id"]


def _first_present(columns: Iterable[str], candidates: Iterable[str]) -> str | None:
    lookup = {str(column).lower(): str(column) for column in columns}
    for candidate in candidates:
        if candidate.lower() in lookup:
            return lookup[candidate.lower()]
    return None


def _ordered_columns(columns: Iterable[str], prefix: str) -> list[str]:
    pattern = re.compile(rf"^{re.escape(prefix)}[-_ ]?(\d+)$", re.IGNORECASE)
    matched: list[tuple[int, str]] = []
    for column in columns:
        result = pattern.match(str(column))
        if result:
            matched.append((int(result.group(1)), str(column)))
    return [column for _, column in sorted(matched)]


def _to_milliseconds(press: np.ndarray, release: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Infer seconds vs milliseconds from consecutive press intervals."""
    diffs = np.diff(press)
    positive = diffs[np.isfinite(diffs) & (diffs > 0)]
    if positive.size and float(np.median(positive)) < 10:
        return press * 1000.0, release * 1000.0
    return press, release


def timing_vectors(press: np.ndarray, release: np.ndarray) -> dict[str, np.ndarray]:
    valid = np.isfinite(press) & np.isfinite(release)
    press = press[valid].astype(float)
    release = release[valid].astype(float)
    if len(press) < 2:
        raise ValueError("A sample needs at least two complete press/release pairs")
    press, release = _to_milliseconds(press, release)
    hold = release - press
    press_press = np.diff(press)
    release_press = press[1:] - release[:-1]
    return {
        "hold": hold[(hold > 0) & (hold < 5000)],
        "pp": press_press[(press_press > 0) & (press_press < 10000)],
        "rp": release_press[(release_press > -5000) & (release_press < 10000)],
    }


def _histogram(values: np.ndarray, bins: np.ndarray, prefix: str) -> dict[str, float]:
    counts, _ = np.histogram(values, bins=bins)
    total = counts.sum()
    normalized = counts / total if total else counts.astype(float)
    return {f"{prefix}_bin_{index:02d}": float(value) for index, value in enumerate(normalized)}


def vector_features(vectors: dict[str, np.ndarray]) -> dict[str, float]:
    features: dict[str, float] = {}
    features.update(_histogram(vectors["hold"], HOLD_BINS, "hold"))
    features.update(_histogram(vectors["pp"], PP_BINS, "pp"))
    features.update(_histogram(vectors["rp"], RP_BINS, "rp"))
    return features


def _wide_table(frame: pd.DataFrame) -> pd.DataFrame:
    press_columns = _ordered_columns(frame.columns, "press")
    release_columns = _ordered_columns(frame.columns, "release")
    if not press_columns or not release_columns:
        raise ValueError("No press-N / release-N timestamp columns were found")

    pair_count = min(len(press_columns), len(release_columns))
    press_columns, release_columns = press_columns[:pair_count], release_columns[:pair_count]
    subject_column = _first_present(frame.columns, ["subject_id", "user", "subject", "participant", "label"])
    sample_column = _first_present(frame.columns, ["sample_id", "attempt", "sample", "trial"])
    collection_column = _first_present(frame.columns, ["collection_id", "session_id", "session", "day"])
    if subject_column is None:
        raise ValueError("Add a subject column named subject_id, user, subject, participant, or label")

    records: list[dict[str, object]] = []
    for row_index, row in frame.iterrows():
        press = pd.to_numeric(row[press_columns], errors="coerce").to_numpy(dtype=float)
        release = pd.to_numeric(row[release_columns], errors="coerce").to_numpy(dtype=float)
        try:
            features = vector_features(timing_vectors(press, release))
        except ValueError:
            continue
        record: dict[str, object] = {
            "subject_id": str(row[subject_column]),
            "sample_id": str(row[sample_column]) if sample_column else str(row_index),
            "collection_id": str(row[collection_column]) if collection_column else "",
        }
        record.update(features)
        records.append(record)
    return pd.DataFrame.from_records(records)


def _tidy_table(frame: pd.DataFrame) -> pd.DataFrame:
    subject_column = _first_present(frame.columns, ["subject_id", "user", "subject", "participant", "label"])
    sample_column = _first_present(frame.columns, ["sample_id", "attempt", "sample", "trial"])
    collection_column = _first_present(frame.columns, ["collection_id", "session_id", "session", "day"])
    press_column = _first_present(frame.columns, ["press_ms", "keydown_ms", "press_time", "keydown"])
    release_column = _first_present(frame.columns, ["release_ms", "keyup_ms", "release_time", "keyup"])
    if not all([subject_column, sample_column, press_column, release_column]):
        raise ValueError(
            "Tidy input requires subject_id, sample_id, press_ms, and release_ms columns "
            "(documented aliases are also accepted)"
        )

    group_columns = [subject_column, sample_column]
    if collection_column:
        group_columns.append(collection_column)
    records: list[dict[str, object]] = []
    for keys, sample in frame.groupby(group_columns, sort=False, dropna=False):
        keys = keys if isinstance(keys, tuple) else (keys,)
        sample = sample.sort_values(press_column)
        press = pd.to_numeric(sample[press_column], errors="coerce").to_numpy(dtype=float)
        release = pd.to_numeric(sample[release_column], errors="coerce").to_numpy(dtype=float)
        try:
            features = vector_features(timing_vectors(press, release))
        except ValueError:
            continue
        record: dict[str, object] = {
            "subject_id": str(keys[0]),
            "sample_id": str(keys[1]),
            "collection_id": str(keys[2]) if collection_column else "",
        }
        record.update(features)
        records.append(record)
    return pd.DataFrame.from_records(records)


def build_feature_table(source: str | Path | pd.DataFrame) -> pd.DataFrame:
    frame = pd.read_csv(source) if not isinstance(source, pd.DataFrame) else source.copy()
    if frame.empty:
        raise ValueError("The input CSV is empty")
    table = _wide_table(frame) if _ordered_columns(frame.columns, "press") else _tidy_table(frame)
    if table.empty:
        raise ValueError("No valid samples could be extracted")
    feature_columns = [column for column in table.columns if column not in METADATA_COLUMNS]
    if len(feature_columns) != 39:
        raise RuntimeError(f"Expected 39 timing-histogram features, found {len(feature_columns)}")
    return table


def feature_columns() -> list[str]:
    empty = {
        "hold": np.array([], dtype=float),
        "pp": np.array([], dtype=float),
        "rp": np.array([], dtype=float),
    }
    return list(vector_features(empty).keys())

