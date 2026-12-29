"""Public scoreboards and reproducible local history inputs."""
import json
import logging
from datetime import timedelta
from time import sleep
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

import pandas as pd

LEAGUES = {
    'nfl': 'football/nfl', 'nba': 'basketball/nba', 'nhl': 'hockey/nhl',
    'cbb': 'basketball/mens-college-basketball', 'cfb': 'football/college-football',
    'soccer': 'soccer/eng.1',
}
COLUMNS = ['event_id', 'date', 'start_utc', 'sport', 'home_team', 'away_team',
           'home_score', 'away_score', 'neutral_site', 'home_name', 'away_name']


def get_json(url):
    request = Request(url, headers={'User-Agent': 'QISO research/11'})
    for attempt in range(3):
        try:
            with urlopen(request, timeout=12) as response:
                return json.load(response)
        except HTTPError as exc:
            if attempt == 2 or exc.code not in {429, 500, 502, 503, 504}:
                raise
            retry_after = exc.headers.get('Retry-After', '')
            delay = min(int(retry_after), 30) if retry_after.isdigit() else 2 ** attempt
        except (TimeoutError, URLError):
            if attempt == 2:
                raise
            delay = 2 ** attempt
        sleep(delay)


def scoreboard(payload, sport):
    games = []
    for event in payload['events']:
        competitions = event.get('competitions')
        if not isinstance(competitions, list) or len(competitions) != 1:
            # Only explicitly non-playable events may be excluded. Unknown or
            # playable records remain a hard error, with actionable diagnostics.
            state = (event.get('status') or {}).get('type') or {}
            name = state.get('name')
            if name in {'STATUS_CANCELED', 'STATUS_CANCELLED', 'STATUS_POSTPONED'}:
                logging.warning('Excluded non-playable %s event %s: %s', sport, event.get('id'), name)
                continue
            raise ValueError(f'{sport} event {event.get("id")} has missing/invalid competitions; status={name!r}')
        competition = competitions[0]
        status = competition.get('status', event.get('status', {}))['type']
        is_final = status.get('name') in {'STATUS_FINAL', 'STATUS_FULL_TIME', 'STATUS_FINAL_OT',
                                         'STATUS_FINAL_SO', 'STATUS_FINAL_AET'}
        if not is_final and status.get('name') != 'STATUS_SCHEDULED':
            continue
        teams = {team['homeAway']: team for team in competition['competitors']}
        home, away = teams['home'], teams['away']
        if any(not str(side['team'].get('id', '')).isdigit()
               or side['team'].get('displayName') == 'TBD' for side in (home, away)):
            continue
        start = pd.Timestamp(competition['date'])
        games.append((
            str(event['id']), start.tz_convert('America/Los_Angeles').date().isoformat(),
            start.isoformat(), sport, str(home['team']['id']), str(away['team']['id']),
            int(home['score']) if is_final else None, int(away['score']) if is_final else None,
            bool(competition.get('neutralSite', False)),
            home['team'].get('displayName'), away['team'].get('displayName'),
        ))
    return pd.DataFrame(games, columns=COLUMNS)


def fetch_scoreboards(sport, start, end):
    records = []
    for offset in range((end - start).days + 1):
        day = start + timedelta(days=offset)
        query = {'dates': day.strftime('%Y%m%d'), 'limit': 500}
        if sport in {'cbb', 'cfb'}:
            query['groups'] = 50 if sport == 'cbb' else 90
        url = f'https://site.api.espn.com/apis/site/v2/sports/{LEAGUES[sport]}/scoreboard'
        payload = get_json(f'{url}?{urlencode(query)}')
        if len(payload['events']) >= query['limit']:
            raise ValueError(f'{sport} scoreboard reached its event limit on {day}')
        for attempt in range(3):
            try:
                records.append(scoreboard(payload, sport))
                break
            except (KeyError, ValueError, TypeError) as exc:
                if attempt == 2:
                    raise ValueError(f'{sport} scoreboard {day} failed validation: {exc}') from exc
                logging.warning('Retrying malformed %s scoreboard %s: %s', sport, day, exc)
                sleep(2 ** attempt)
                payload = get_json(f'{url}?{urlencode(query)}')
                if len(payload['events']) >= query['limit']:
                    raise ValueError(f'{sport} scoreboard reached its event limit on {day}')
    data = pd.concat(records, ignore_index=True).drop_duplicates('event_id', keep='last')
    data['source'] = 'espn'
    return data
