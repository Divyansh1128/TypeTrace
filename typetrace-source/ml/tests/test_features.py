import sys
import unittest
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from feature_extraction import build_feature_table, timing_vectors


class FeatureTests(unittest.TestCase):
    def test_timing_vectors(self):
        vectors = timing_vectors(np.array([0, 140, 300]), np.array([90, 220, 390]))
        np.testing.assert_allclose(vectors["hold"], [90, 80, 90])
        np.testing.assert_allclose(vectors["pp"], [140, 160])
        np.testing.assert_allclose(vectors["rp"], [50, 80])

    def test_wide_input_produces_39_features(self):
        frame = pd.DataFrame(
            [{"user": "u1", "press-0": 0, "release-0": 90, "press-1": 140, "release-1": 220, "press-2": 300, "release-2": 390}]
        )
        table = build_feature_table(frame)
        self.assertEqual(table.shape, (1, 42))
        self.assertAlmostEqual(float(table.filter(regex="^hold_bin").sum(axis=1).iloc[0]), 1.0)


if __name__ == "__main__":
    unittest.main()

