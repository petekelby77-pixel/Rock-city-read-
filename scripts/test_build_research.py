"""Unit tests for the pure helpers in build_research.py:  python3 -m unittest discover -s scripts"""
import math
import sys
import unittest
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_research as br  # noqa: E402


class Metrics(unittest.TestCase):
    def test_known_values(self):
        m = br.metrics([0.8, 0.2, 0.6, 0.4], [1, 0, 0, 1])
        self.assertEqual(m['n'], 4)
        self.assertAlmostEqual(m['accuracy'], 0.5)
        self.assertAlmostEqual(m['brier'], np.mean([0.04, 0.04, 0.36, 0.36]))
        self.assertAlmostEqual(m['logLoss'], -np.mean(np.log([0.8, 0.8, 0.4, 0.4])))

    def test_perfect_and_clipped(self):
        m = br.metrics([1.0, 0.0], [1, 0])
        self.assertEqual(m['accuracy'], 1.0)
        self.assertTrue(math.isfinite(m['logLoss']) and m['logLoss'] < 1e-5)

    def test_empty_is_none_not_nan(self):
        m = br.metrics([], [])
        self.assertEqual(m, {'n': 0, 'accuracy': None, 'brier': None, 'logLoss': None})

    def test_rnd_handles_nan_and_none(self):
        self.assertIsNone(br.rnd(float('nan')))
        self.assertIsNone(br.rnd(None))
        self.assertEqual(br.rnd(0.123456), 0.1235)


class Chronology(unittest.TestCase):
    def test_final_quarter_positions(self):
        self.assertEqual(list(br.final_fraction_positions(8)), [6, 7])
        self.assertEqual(len(br.final_fraction_positions(4232)), 1058)
        self.assertEqual(len(br.final_fraction_positions(1020)), 255)
        self.assertEqual(br.final_fraction_positions(0).size, 0)

    def test_align_takes_first_sorted_rows(self):
        g = pd.DataFrame({'date': pd.date_range('2026-01-01', periods=5), 'x': range(5)})
        a = br.align_to_predictions(g, 3)
        self.assertEqual(list(a.x), [0, 1, 2])
        with self.assertRaises(ValueError):
            br.align_to_predictions(g, 9)


class ModelRows(unittest.TestCase):
    def setUp(self):
        self.y = np.array([1, 0, 1, 1, 0, 1])
        self.models = [{'id': 'baseline', 'label': 'b', 'p': np.full(6, 0.55)},
                       {'id': 'v12', 'label': 'v', 'p': np.array([.9, .2, .8, .7, .3, .6])}]

    def test_market_subset_scored_on_its_own_games(self):
        market = np.array([.8, np.nan, .7, np.nan, .4, .6])
        rows = {r['id']: r for r in br.model_rows(self.models, self.y, np.arange(6), market)}
        self.assertEqual(rows['v12']['n'], 6)
        self.assertEqual(rows['market']['n'], 4)
        self.assertEqual(rows['v12_on_market']['n'], 4)
        self.assertEqual(rows['market']['subset'], 'market')

    def test_no_duplicate_row_when_market_covers_everything(self):
        market = np.array([.8, .3, .7, .6, .4, .6])
        ids = [r['id'] for r in br.model_rows(self.models, self.y, np.arange(6), market)]
        self.assertNotIn('v12_on_market', ids)
        self.assertIn('market', ids)

    def test_no_market_rows_without_market(self):
        ids = [r['id'] for r in br.model_rows(self.models, self.y, np.arange(6), None)]
        self.assertEqual(ids, ['baseline', 'v12'])


class ThreeWay(unittest.TestCase):
    def test_metrics3_known_values(self):
        P = np.array([[0.5, 0.3, 0.2], [0.2, 0.3, 0.5], [0.4, 0.4, 0.2]])
        y = [0, 2, 1]
        m = br.metrics3(P, y)
        self.assertEqual(m['n'], 3)
        self.assertAlmostEqual(m['accuracy'], 2 / 3)   # third row: argmax is a tie between home/draw -> index 0 (home)
        self.assertAlmostEqual(m['logLoss'], -np.mean(np.log([0.5, 0.5, 0.4])))
        brier = [0.25 + 0.09 + 0.04, 0.04 + 0.09 + 0.25, 0.36 + 0.16 + 0.04]
        self.assertAlmostEqual(m['brier'], np.mean(brier))

    def test_metrics3_perfect_uniform_and_empty(self):
        self.assertEqual(br.metrics3(np.eye(3)[[0, 1, 2]], [0, 1, 2])['accuracy'], 1.0)
        self.assertAlmostEqual(br.metrics3(np.full((5, 3), 1 / 3), [0, 1, 2, 0, 1])['logLoss'], math.log(3))
        self.assertEqual(br.metrics3(np.zeros((0, 3)), [])['n'], 0)

    def test_model_rows3_market_subset(self):
        y = np.array([0, 1, 2, 0])
        models = [{'id': 'baseline', 'label': 'b', 'p': np.full((4, 3), 1 / 3)},
                  {'id': 'v12', 'label': 'v', 'p': np.array([[.6, .2, .2], [.3, .4, .3], [.2, .2, .6], [.5, .3, .2]])}]
        market = np.array([[.5, .3, .2], [np.nan] * 3, [.2, .3, .5], [np.nan] * 3])
        rows = {r['id']: r for r in br.model_rows3(models, y, np.arange(4), market)}
        self.assertEqual(rows['v12']['n'], 4)
        self.assertEqual(rows['market']['n'], 2)
        self.assertEqual(rows['v12_on_market']['n'], 2)
        self.assertIsNone(rows.get('baseline_on_market'))

    def test_epl_is_registered_three_way_and_has_season_split(self):
        self.assertIn('soccer', br.THREE_WAY)
        self.assertIn('nhl', br.SEASONS)
        tune, hold = br.SEASONS['soccer'][1], br.SEASONS['soccer'][2]
        self.assertFalse(set(tune) & set(hold))


class Names(unittest.TestCase):
    def test_team_falls_back_to_id(self):
        self.assertEqual(br.team('Boston Celtics', '2'), 'Boston Celtics')
        self.assertEqual(br.team(float('nan'), '2'), '2')
        self.assertEqual(br.team('  ', 7), '7')


if __name__ == '__main__':
    unittest.main()
