#!/usr/bin/env python3
"""Build src/data/research.json for the Research tab from QISO's real walk-forward backtest.

Reads (read-only):
  <QISO_IMPROVE_DIR>/research/data/<sport>_games.csv        real ESPN results
  <QISO_IMPROVE_DIR>/research/results/<sport>_probs.npy      per-game v11 / home-baseline / closing-market probs
  <QISO_IMPROVE_DIR>/research/results/<sport>_v12_<variant>.npy   per-game v12 probs
  <QISO_IMPROVE_DIR>/research/results/summary.json           recorded hold-out metrics + bootstrap CIs
  <QISO_IMPROVE_DIR>/scorecard.csv                           recorded daily grading

Nothing is invented: every number is computed from those per-game predictions (strict pregame,
walk-forward) or copied from the recorded files. If the sources are missing the script leaves the
existing research.json untouched and exits 0, so `npm run build` still works on a fresh clone.

    python3 scripts/build_research.py          env: QISO_IMPROVE_DIR (default /workspace/QISO-improve)
"""
import csv
import json
import math
import os
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path



try:
    import numpy as np
    import pandas as pd
except ModuleNotFoundError:
    np = pd = None

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'src' / 'data' / 'research.json'
ROOT = Path(os.environ.get('QISO_IMPROVE_DIR', '/workspace/QISO-improve'))

# (key, display name, deployed v12 variant)  -- variants mirror research/make_results.py CHOSEN
SPORTS = [('nba', 'NBA', 'elo@1100'), ('cbb', 'NCAAB', 'layer_pts@1100'),
          ('nfl', 'NFL', 'elo@1100'), ('cfb', 'NCAAF', 'layer_pts@1100'),
          ('nhl', 'NHL', 'elo@1100'), ('soccer', 'EPL', 'elo3@all')]
# Leagues scored 3-way (home / draw / away): per-game probabilities are (n, 3) arrays, ties are real outcomes.
THREE_WAY = {'soccer'}
# ESPN season-year splits mirror research/backtest.py SEASONS: (burn-in, tune, holdout)
SEASONS = {'nba': ([2022, 2023], [2024, 2025], [2026, 2027]), 'cbb': ([2022, 2023], [2024, 2025], [2026, 2027]),
           'nfl': ([2021, 2022], [2023, 2024], [2025, 2026]), 'cfb': ([2021, 2022], [2023, 2024], [2025, 2026]),
           'nhl': ([2022, 2023], [2024, 2025], [2026, 2027]),
           # EPL season label = start year (2023 = 2023-24); research/soccer.py SPLIT
           'soccer': ([2016, 2017], [2018, 2019, 2020, 2021, 2022], [2023, 2024, 2025, 2026])}
FINAL_FRACTION = 0.25
RECENT_PER_SPORT = 8


# ---------------------------------------------------------------- pure helpers (unit-tested)
def metrics(p, y):
    """accuracy / 2-way Brier / log loss of home-win probabilities p against outcomes y (1 = home won)."""
    p = np.clip(np.asarray(p, float), 1e-6, 1 - 1e-6)
    y = np.asarray(y, float)
    if len(p) == 0:
        return {'n': 0, 'accuracy': None, 'brier': None, 'logLoss': None}
    return {
        'n': int(len(p)),
        'accuracy': float(np.mean((p > 0.5) == (y == 1))),
        'brier': float(np.mean((p - y) ** 2)),
        'logLoss': float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))),
    }


def final_fraction_positions(n, fraction=FINAL_FRACTION):
    """Positions (into a chronologically sorted list of n games) of the final `fraction`."""
    cut = int(math.floor(n * (1 - fraction)))
    return np.arange(cut, n)


def align_to_predictions(games, n_pred):
    """The games CSV can be refreshed after a backtest run (extra, later games). The saved prediction
    arrays are in the sorted order of the original file, so take the first n_pred sorted games."""
    if len(games) < n_pred:
        raise ValueError(f'games ({len(games)}) fewer than predictions ({n_pred})')
    return games.iloc[:n_pred].reset_index(drop=True)


def rnd(x, n=4):
    return None if x is None or (isinstance(x, float) and not math.isfinite(x)) else round(float(x), n)


def clean(m):
    return {'n': m['n'], 'accuracy': rnd(m['accuracy']), 'brier': rnd(m['brier']), 'logLoss': rnd(m['logLoss'])}


def model_rows(models, y, idx, market=None):
    """Score each {id,label,p} on positions idx. The closing market only exists for some games, so it is
    scored on that subset, with v12 on the same games alongside (when the subset is smaller than idx)."""
    rows = [{'id': m['id'], 'label': m['label'], 'subset': 'all', **clean(metrics(m['p'][idx], y[idx]))} for m in models]
    if market is not None:
        sel = idx[~np.isnan(market[idx])]
        if len(sel) and len(sel) < len(idx):
            rows.append({'id': 'v12_on_market', 'label': 'QISO v12 · same games as market', 'subset': 'market',
                         **clean(metrics(models_by_id(models)['v12']['p'][sel], y[sel]))})
        if len(sel):
            rows.append({'id': 'market', 'label': 'Closing market (de-vigged)', 'subset': 'market',
                         **clean(metrics(market[sel], y[sel]))})
    return rows


def models_by_id(models):
    return {m['id']: m for m in models}


def metrics3(P, y):
    """3-way (home/draw/away) accuracy (argmax), multi-class Brier (sum of squared errors over the 3 outcomes) and log loss.
    y: 0 = home win, 1 = draw, 2 = away win."""
    P = np.clip(np.asarray(P, float), 1e-6, 1)
    y = np.asarray(y, int)
    if len(P) == 0:
        return {'n': 0, 'accuracy': None, 'brier': None, 'logLoss': None}
    P = P / P.sum(axis=1, keepdims=True)
    oh = np.eye(3)[y]
    return {'n': int(len(y)), 'accuracy': float(np.mean(P.argmax(axis=1) == y)),
            'brier': float(np.mean(np.sum((P - oh) ** 2, axis=1))),
            'logLoss': float(-np.mean(np.log(P[np.arange(len(y)), y])))}


def model_rows3(models, y, idx, market=None):
    """3-way twin of model_rows: `market` and every model p are (n, 3) arrays."""
    rows = [{'id': m['id'], 'label': m['label'], 'subset': 'all', **clean(metrics3(m['p'][idx], y[idx]))} for m in models]
    if market is not None:
        sel = idx[~np.isnan(market[idx, 0])]
        if len(sel) and len(sel) < len(idx):
            rows.append({'id': 'v12_on_market', 'label': 'QISO v12 · same games as market', 'subset': 'market',
                         **clean(metrics3(models_by_id(models)['v12']['p'][sel], y[sel]))})
        if len(sel):
            rows.append({'id': 'market', 'label': 'Closing market (de-vigged)', 'subset': 'market',
                         **clean(metrics3(market[sel], y[sel]))})
    return rows


# ---------------------------------------------------------------- loading
def load_games(sport):
    g = pd.read_csv(ROOT / 'research' / 'data' / f'{sport}_games.csv', dtype={'event_id': str, 'home_team': str, 'away_team': str})
    g['date'] = pd.to_datetime(g.date)
    g = g.sort_values(['date', 'start_utc', 'event_id']).reset_index(drop=True)
    g['home_win'] = (g.home_score > g.away_score).astype(int)
    g['tie'] = g.home_score.eq(g.away_score)
    g['competitive'] = g.season_type.isin([2, 3, 5])
    return g


def season_mask(g, sport, which):
    seasons = SEASONS[sport][{'tune': 1, 'holdout': 2}[which]]
    return (g.season.isin(seasons) & g.competitive & ~g.tie).to_numpy()


def season_mask3(g, sport, which):
    """3-way leagues keep drawn games."""
    return g.season.isin(SEASONS[sport][{'tune': 1, 'holdout': 2}[which]]).to_numpy()


def team(name, ident):
    n = '' if name is None or (isinstance(name, float) and math.isnan(name)) else str(name).strip()
    return n or str(ident)


def build_sport(sport, label, variant, summary, warnings):
    res = ROOT / 'research' / 'results'
    stored = np.load(res / f'{sport}_probs.npy', allow_pickle=True).item()
    p12 = np.load(res / f'{sport}_v12_{variant}.npy')
    g_all = load_games(sport)
    g = align_to_predictions(g_all, len(p12))
    y = g.home_win.to_numpy()
    p11, base, market = stored['v11'], stored['home_baseline'], stored['market']

    models = [{'id': 'baseline', 'label': 'Home-win baseline', 'p': base},
              {'id': 'v11', 'label': 'QISO v11 (deployed)', 'p': p11}]
    elo = None
    if variant != 'elo@1100':
        elo = np.load(res / f'{sport}_v12_elo@1100.npy')
        models.append({'id': 'v12_elo', 'label': 'QISO v12 Elo core', 'p': elo})
    models.append({'id': 'v12', 'label': 'QISO v12 (deployed)' + (' · Elo + logistic layer' if elo is not None else ' · Elo'), 'p': p12})

    valid = ~np.isnan(p12) & ~np.isnan(p11)
    if elo is not None:
        valid &= ~np.isnan(elo)
    tune, hold = season_mask(g, sport, 'tune') & valid, season_mask(g, sport, 'holdout') & valid
    evalm = tune | hold
    idx_all = np.flatnonzero(evalm)

    # self-check against the recorded hold-out numbers: proves the arrays line up with the games
    rec = summary[sport]['holdout']
    chk = metrics(p12[hold], y[hold])
    chk11 = metrics(p11[hold], y[hold])
    if chk['n'] != rec['v12']['n'] or abs(chk['logLoss'] - rec['v12']['log_loss']) > 1e-9 \
            or abs(chk11['logLoss'] - rec['v11']['log_loss']) > 1e-9:
        warnings.append(f'{label}: per-game arrays do not reproduce recorded hold-out metrics; skipped')
        return None

    cut = final_fraction_positions(len(idx_all))
    idx_final = idx_all[cut]
    idx_hold = np.flatnonzero(hold)

    def window(idx):
        return {'from': g.date.iloc[idx].min().strftime('%Y-%m-%d'), 'to': g.date.iloc[idx].max().strftime('%Y-%m-%d')}

    recent_pos = np.flatnonzero(evalm)[-RECENT_PER_SPORT:][::-1]
    recent = [{
        'date': g.date.iloc[i].strftime('%Y-%m-%d'), 'sport': label,
        'away': team(g.away_name.iloc[i], g.away_team.iloc[i]), 'home': team(g.home_name.iloc[i], g.home_team.iloc[i]),
        'awayScore': int(g.away_score.iloc[i]), 'homeScore': int(g.home_score.iloc[i]),
        'neutral': bool(g.neutral_site.iloc[i]),
        'pV12': rnd(p12[i]), 'pV11': rnd(p11[i]), 'pMarket': None if np.isnan(market[i]) else rnd(market[i]),
        'homeWon': bool(y[i]),
    } for i in recent_pos]

    s_rec = summary[sport]['holdout']
    return {
        'sport': label, 'key': sport, 'variant': variant,
        'datasetGames': int(len(g)), 'datasetFrom': g.date.min().strftime('%Y-%m-%d'), 'datasetTo': g.date.max().strftime('%Y-%m-%d'),
        'tieGamesExcluded': int(g.tie.sum()),
        'seasons': {'warmup': SEASONS[sport][0], 'tune': SEASONS[sport][1], 'holdout': SEASONS[sport][2]},
        'full': {'games': int(len(idx_all)), **window(idx_all), 'models': model_rows(models, y, idx_all, market)},
        'final25': {'games': int(len(idx_final)), **window(idx_final), 'models': model_rows(models, y, idx_final, market)},
        'holdoutSeasons': {
            'games': int(len(idx_hold)), **window(idx_hold), 'models': model_rows(models, y, idx_hold, market),
            'recorded': {
                'v12MinusV11': [rnd(x, 4) for x in s_rec['v12_minus_v11']],
                'v12MinusMarket': [rnd(x, 4) for x in s_rec['v12_minus_market']],
                'marketSubsetGames': s_rec['market_subset']['n'],
                'blend': clean({'n': s_rec['market_subset']['n'], 'accuracy': s_rec['market_subset']['blend']['accuracy'],
                                'brier': s_rec['market_subset']['blend']['brier'], 'logLoss': s_rec['market_subset']['blend']['log_loss']}),
            },
        },
        'recent': recent,
    }


def build_sport3(sport, label, variant, summary, warnings):
    """3-way league (EPL): same structure as build_sport; probabilities are (n, 3) arrays [home, draw, away]."""
    res = ROOT / 'research' / 'results'
    stored = np.load(res / f'{sport}_probs.npy', allow_pickle=True).item()
    p12 = np.load(res / f'{sport}_v12_{variant}.npy')
    g_all = load_games(sport)
    g = align_to_predictions(g_all, len(p12))
    y = np.where(g.home_score > g.away_score, 0, np.where(g.home_score == g.away_score, 1, 2))
    p11, base, market = stored['v11'], stored['home_baseline'], stored['market']
    models = [{'id': 'baseline', 'label': 'Base rate (H/D/A frequency)', 'p': base},
              {'id': 'v11', 'label': 'QISO v11 (deployed score model)', 'p': p11},
              {'id': 'v12', 'label': 'QISO v12 · Elo + 3-way head', 'p': p12}]
    valid = ~np.isnan(p12[:, 0]) & ~np.isnan(p11[:, 0])
    comp = g.competitive.to_numpy()
    tune, hold = season_mask3(g, sport, 'tune') & valid & comp, season_mask3(g, sport, 'holdout') & valid & comp
    evalm = tune | hold
    idx_all = np.flatnonzero(evalm)
    rec = summary[sport]['holdout']
    chk = metrics3(p12[hold], y[hold])
    if chk['n'] != rec['v12']['n'] or abs(chk['logLoss'] - rec['v12']['log_loss']) > 1e-9 \
            or abs(metrics3(p11[hold], y[hold])['logLoss'] - rec['v11']['log_loss']) > 1e-9:
        warnings.append(f'{label}: per-game arrays do not reproduce recorded hold-out metrics; skipped')
        return None
    cut = final_fraction_positions(len(idx_all))
    idx_final = idx_all[cut]
    idx_hold = np.flatnonzero(hold)

    def window(idx):
        return {'from': g.date.iloc[idx].min().strftime('%Y-%m-%d'), 'to': g.date.iloc[idx].max().strftime('%Y-%m-%d')}

    recent_pos = np.flatnonzero(evalm)[-RECENT_PER_SPORT:][::-1]
    recent = [{
        'date': g.date.iloc[i].strftime('%Y-%m-%d'), 'sport': label,
        'away': team(g.away_name.iloc[i], g.away_team.iloc[i]), 'home': team(g.home_name.iloc[i], g.home_team.iloc[i]),
        'awayScore': int(g.away_score.iloc[i]), 'homeScore': int(g.home_score.iloc[i]), 'neutral': False,
        'pV12': rnd(p12[i, 0]), 'pV12Draw': rnd(p12[i, 1]), 'pV12Away': rnd(p12[i, 2]),
        'pV11': rnd(p11[i, 0]), 'pV11Draw': rnd(p11[i, 1]),
        'pMarket': None if np.isnan(market[i, 0]) else rnd(market[i, 0]),
        'pMarketDraw': None if np.isnan(market[i, 0]) else rnd(market[i, 1]),
        'result': 'HDA'[int(y[i])], 'homeWon': bool(y[i] == 0),
    } for i in recent_pos]
    ms = rec['market_subset']
    return {
        'sport': label, 'key': sport, 'variant': variant, 'threeWay': True,
        'datasetGames': int(len(g)), 'datasetFrom': g.date.min().strftime('%Y-%m-%d'), 'datasetTo': g.date.max().strftime('%Y-%m-%d'),
        'tieGamesExcluded': 0,
        'seasons': {'warmup': SEASONS[sport][0], 'tune': SEASONS[sport][1], 'holdout': SEASONS[sport][2]},
        'full': {'games': int(len(idx_all)), **window(idx_all), 'models': model_rows3(models, y, idx_all, market)},
        'final25': {'games': int(len(idx_final)), **window(idx_final), 'models': model_rows3(models, y, idx_final, market)},
        'holdoutSeasons': {
            'games': int(len(idx_hold)), **window(idx_hold), 'models': model_rows3(models, y, idx_hold, market),
            'recorded': {
                'v12MinusV11': [rnd(x, 4) for x in rec['v12_minus_v11']],
                'v12MinusMarket': [rnd(x, 4) for x in rec['v12_minus_market']],
                'marketSubsetGames': ms['n'],
                'blend': None,
            },
        },
        'recent': recent,
    }


def read_scorecard():
    path = ROOT / 'scorecard.csv'
    if not path.exists():
        return []
    out = []
    num = lambda x: (None if x in ('', None) else float(x))
    for r in csv.DictReader(path.open()):
        out.append({'date': r['date'], 'league': r['league'], 'model': r['model'], 'games': int(r['games']),
                    'accuracy': num(r['accuracy']), 'logLoss': num(r['log_loss']), 'brier': num(r['brier']),
                    'marketGames': int(r['market_games']) if r.get('market_games') else None,
                    'marketLogLoss': num(r.get('market_log_loss')), 'modelLogLossOnMarket': num(r.get('model_log_loss_on_market_games')),
                    'marketSource': r.get('market_source') or None})
    return out


def build_notes():
    """Plain-language caveats copied from recorded result files (never typed numbers)."""
    notes = []
    p = ROOT / 'research' / 'results' / 'nfl_nflverse_eval.json'
    if p.exists():
        r = json.loads(p.read_text())
        ci = r.get('holdout_paired_bootstrap_candidate_minus_shipped')
        notes.append({
            'sport': 'NFL', 'id': 'nfl-nflverse',
            'text': f"NFL row = the recorded v12 run. A later candidate using the 1999-2021 nflverse history (1,825-day window, regression 0.2) scored hold-out log loss "
                    f"{r['shipped_espn_only_elo@1100']['holdout']['log_loss']:.4f} → {r['chosen_on_tune']['holdout']['log_loss']:.4f}"
                    + (f" (paired 95% interval {ci[1]:+.4f} to {ci[2]:+.4f}, {'excludes' if ci[1] > 0 or ci[2] < 0 else 'includes'} zero)" if ci else '')
                    + '; it is on branch model-improve and is not shown in the table.'})
    return notes


def git_head():
    try:
        sha = subprocess.run(['git', '-C', str(ROOT), 'rev-parse', '--short', 'HEAD'], capture_output=True, text=True, timeout=10).stdout.strip()
        br = subprocess.run(['git', '-C', str(ROOT), 'branch', '--show-current'], capture_output=True, text=True, timeout=10).stdout.strip()
        return {'commit': sha or None, 'branch': br or None}
    except Exception:
        return {'commit': None, 'branch': None}


def main():
    summary_path = ROOT / 'research' / 'results' / 'summary.json'
    if not summary_path.exists():
        print(f'research.json: source {ROOT} not found; leaving {OUT.name} unchanged')
        return 0
    if np is None or pd is None:
        print('research.json: missing numpy or pandas; install requirements-research.txt; leaving committed copy unchanged', file=sys.stderr)
        return 1
    warnings = []
    summary = json.loads(summary_path.read_text())
    sports = []
    for key, label, variant in SPORTS:
        try:
            s = (build_sport3 if key in THREE_WAY else build_sport)(key, label, variant, summary, warnings)
        except Exception as e:  # keep the other sports
            warnings.append(f'{label}: {type(e).__name__}: {e}')
            s = None
        if s:
            sports.append(s)
    if not sports:
        print('research.json: no sports built; leaving file unchanged; ' + '; '.join(warnings))
        return 0
    recent = sorted([r for s in sports for r in s['recent']], key=lambda r: (r['date'], r['sport']), reverse=True)
    out = {
        'available': True,
        'generatedAt': datetime.now(timezone.utc).isoformat(),
        'source': {'repo': 'QISO-improve', **git_head(), 'files': ['research/results/*_probs.npy', 'research/results/*_v12_*.npy',
                   'research/results/summary.json', 'research/data/*_games.csv', 'research/results/nfl_nflverse_eval.json', 'scorecard.csv']},
        'datasetGames': sum(s['datasetGames'] for s in sports),
        'datasetFrom': min(s['datasetFrom'] for s in sports), 'datasetTo': max(s['datasetTo'] for s in sports),
        'finalFraction': FINAL_FRACTION,
        'sports': sports, 'recent': recent, 'scorecard': read_scorecard(), 'notes': build_notes(), 'warnings': warnings,
    }
    OUT.write_text(json.dumps(out, indent=1))
    n_full = sum(s['full']['games'] for s in sports)
    n_fin = sum(s['final25']['games'] for s in sports)
    print(f'research.json: {len(sports)} sports, {out["datasetGames"]:,} dataset games, {n_full:,} walk-forward games, '
          f'{n_fin:,} in final-25% holdout, {len(recent)} recent games, {len(out["scorecard"])} scorecard rows'
          + (f'\nWARNINGS: {"; ".join(warnings)}' if warnings else ''))
    return 0


if __name__ == '__main__':
    sys.exit(main())
