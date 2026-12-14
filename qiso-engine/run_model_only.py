"""Integration adapter for the recovered score/form/Elo/rest engine. No market quotes or settlements."""
import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo
import pandas as pd
from qiso.feeds import LEAGUES
from qiso.score_model import evaluate

def main():
    p = argparse.ArgumentParser()
    p.add_argument('--history', type=Path, required=True)
    p.add_argument('--output', type=Path, required=True)
    a = p.parse_args()
    moment = datetime.now(timezone.utc)
    day = moment.astimezone(ZoneInfo('America/Los_Angeles')).date()
    cutoff = pd.Timestamp(day)
    report = {'as_of': str(day), 'generated_at_utc': moment.isoformat(),
              'sports': {}, 'forecasts': [], 'markets': []}
    for sport in LEAGUES:
        try:
            data = pd.read_csv(a.history / f'{sport}.csv', dtype={'event_id': str, 'home_team': str, 'away_team': str})
            if not data.source.eq('espn').all() or not data.sport.eq(sport).all():
                raise ValueError('Unexpected source or sport')
            if data.event_id.isna().any() or data.event_id.duplicated().any():
                raise ValueError('Invalid event identity')
            data['date'] = pd.to_datetime(data.date, format='%Y-%m-%d', errors='raise')
            if data[['date','home_team','away_team']].isna().any().any() or data.duplicated(['date','home_team','away_team']).any():
                raise ValueError('Missing or duplicate matchup identity')
            if data.home_team.eq(data.away_team).any():
                raise ValueError('Identical teams')
            for c in ['home_score','away_score']:
                data[c] = pd.to_numeric(data[c], errors='raise')
                if not data[c].dropna().between(0,250).all():
                    raise ValueError('Invalid score')
            data['neutral_site'] = data.neutral_site.fillna(False).astype(bool)
            starts = data.start_utc.astype('string').str.strip()
            has_offset = starts.str.contains(r'(?:Z|[+-][0-9]{2}:?[0-9]{2})$', na=False)
            kickoff = pd.to_datetime(starts.where(has_offset), format='ISO8601', utc=True, errors='coerce')
            upcoming = data.loc[data.home_score.isna() & data.away_score.isna() & data.date.ge(cutoff) & kickoff.gt(moment)]
            train = data.loc[data.date.lt(cutoff)].dropna(subset=['home_score','away_score'])
            metrics, forecasts = evaluate(train, upcoming)
            report['sports'][sport] = {'status':'validated','last_history_date':str(train.date.max().date()),'forecast_count':len(forecasts), **metrics}
            meta = {(x['date'],x['home_team'],x['away_team']):x for x in upcoming.assign(date=upcoming.date.dt.strftime('%Y-%m-%d')).to_dict('records')}
            for f in forecasts:
                record = meta[(f['date'],f['home_team'],f['away_team'])]
                f.pop('samples')
                f.update(sport=sport, pregame_verified=True, advanced_inputs_verified=False,
                         fixture_status='fresh ESPN refresh in same workflow',
                         input_status='Score/form/Elo/rest only; market and advanced inputs not verified')
                for c in ['event_id','start_utc','home_name','away_name']:
                    if pd.notna(record.get(c)):
                        f[c] = record[c]
                assert abs(sum(f[k] for k in ['p_home','p_away','p_draw'])-1)<1e-8
                report['forecasts'].append(f)
            print(sport, 'validated',len(train),'history games',len(forecasts),'forecasts')
        except (OSError, ValueError, KeyError) as e:
            report['sports'][sport] = {'status':'unavailable','reason':str(e)}
            print(sport, 'unavailable',e)
    a.output.mkdir(parents=True, exist_ok=True)
    (a.output / (str(day)+'-model-only.json')).write_text(json.dumps(report,indent=2,allow_nan=False)+'\n')
    if not report['forecasts']:
        raise SystemExit('No verified pregame forecasts')
if __name__ == '__main__':
    main()
