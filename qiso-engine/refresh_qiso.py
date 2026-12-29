"""Refresh an ESPN-team-ID history and fixture cache for scheduled QISO research."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path
import os
import tempfile

import pandas as pd

from qiso.feeds import LEAGUES, fetch_scoreboards


def refresh(sport, first, as_of, output, days):
    end = as_of + timedelta(days=days - 1)
    target = output / f'{sport}.csv'
    coverage = output / f'{sport}.coverage'
    covered = set(coverage.read_text().splitlines()) if coverage.exists() and target.exists() else set()
    dates = [first + timedelta(days=offset) for offset in range((end-first).days + 1)]
    needed = [day for day in dates if str(day) not in covered or day >= as_of - timedelta(days=7)]
    prior = pd.read_csv(target, dtype={'event_id': str, 'home_team': str, 'away_team': str}) if covered else None
    if prior is not None:
        if prior.event_id.isna().any() or prior.event_id.duplicated().any():
            raise ValueError('Invalid cached event identity')
        # Fixtures are reloaded in every run to remove postponed or canceled games.
        prior = prior.dropna(subset=['home_score', 'away_score'])
    with ThreadPoolExecutor(max_workers=4) as pool:
        for offset in range(0, len(needed), 14):
            batch = needed[offset:offset + 14]
            downloads = list(pool.map(lambda day: fetch_scoreboards(sport, day, day), batch))
            fresh = pd.concat(downloads, ignore_index=True)
            if not fresh.source.eq('espn').all() or not fresh.sport.eq(sport).all():
                raise ValueError('Unexpected source or sport')
            if fresh.event_id.isna().any():
                raise ValueError('Missing event IDs')
            if fresh.home_team.eq(fresh.away_team).any():
                raise ValueError('Invalid team identity')
            scores = fresh[['home_score','away_score']]
            if scores.isna().any(axis=1).ne(scores.isna().all(axis=1)).any():
                raise ValueError('Partial score')
            if not scores.stack().between(0,250).all():
                raise ValueError('Invalid score range')
            # Identical overlaps can arise from provider date boundaries.
            fields = ['event_id','home_team','away_team','home_score','away_score','start_utc']
            fresh = fresh.drop_duplicates(fields)
            if fresh.event_id.duplicated().any():
                raise ValueError('Conflicting event IDs in batch')
            if prior is not None:
                overlap = prior.merge(fresh, on='event_id', suffixes=('_old','_new'))
                finals = overlap.loc[overlap.home_score_old.notna() & overlap.away_score_old.notna()]
                for field in ('home_team','away_team','home_score','away_score'):
                    if finals[field+'_old'].ne(finals[field+'_new']).any():
                        raise ValueError('Conflict or downgrade of cached final: '+field)
                # Never erase a known final merely because a response omits it.
                final_ids = prior.loc[prior.home_score.notna() & prior.away_score.notna(),'event_id']
                fresh = fresh.loc[~fresh.event_id.isin(final_ids)]
                prior = prior.loc[~prior.event_id.isin(fresh.event_id)]
            prior = pd.concat([prior, fresh], ignore_index=True)
            prior = prior.sort_values(['date', 'event_id'])
            covered.update(str(day) for day in batch)
    if prior is None or prior.empty:
        raise ValueError('No usable league data')
    # Stage the complete refresh before replacing the cache.
    with tempfile.TemporaryDirectory(dir=output) as stage:
        staged = Path(stage) / target.name
        staged_coverage = Path(stage) / coverage.name
        prior.to_csv(staged, index=False)
        staged_coverage.write_text('\n'.join(sorted(covered)) + '\n')
        os.replace(staged, target)
        os.replace(staged_coverage, coverage)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--as-of', required=True, type=date.fromisoformat)
    parser.add_argument('--history-days', type=int, default=430)
    parser.add_argument('--days', type=int, default=7, choices=range(1, 15))
    parser.add_argument('--sport', choices=LEAGUES, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    if args.history_days < 1:
        parser.error('--history-days must be positive')
    args.output.mkdir(parents=True, exist_ok=True)
    refresh(args.sport, args.as_of - timedelta(days=args.history_days), args.as_of, args.output, args.days)


if __name__ == '__main__':
    main()
