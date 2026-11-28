import { describe, it, expect } from 'vitest';
import { teamLabel, matchupKey, mapForecastRow, mapSportMetrics, mergeExportForecasts, forecastId } from './forecastExport.js';

describe('teamLabel', () => {
  it('prefers a team name over a numeric id', () => {
    expect(teamLabel('Los Angeles Rams', '14')).toBe('Los Angeles Rams');
  });
  it('shows a numeric id as-is when the name is missing', () => {
    expect(teamLabel('', '14')).toBe('14');
    expect(teamLabel(null, 22)).toBe('22');
    expect(teamLabel('   ', '124292')).toBe('124292');
  });
  it('falls back to Unknown when both are empty', () => {
    expect(teamLabel('', '')).toBe('Unknown');
    expect(teamLabel(null, null)).toBe('Unknown');
  });
});

describe('mapForecastRow', () => {
  const row = mapForecastRow({
    sport: 'nhl',
    event_id: '401892794',
    start_utc: '2026-11-26T02:40:00+00:00',
    home_team: '124292',
    away_team: '4',
    home_name: 'Seattle Kraken',
    away_name: 'Chicago Blackhawks',
    p_home: 0.3908,
    p_draw: 0,
    p_away: 0.6092,
    home_score: 3.07,
    away_score: 3.2,
    home_spread: 0.13,
    total: 6.27,
    margin_80pct_interval: [-3, 3],
    total_80pct_interval: [3, 10]
  });
  it('maps names, sport, and probabilities', () => {
    expect(row.id).toBe('nhl-401892794');
    expect(row.sport).toBe('NHL');
    expect(row.home).toBe('Seattle Kraken');
    expect(row.away).toBe('Chicago Blackhawks');
    expect(row.homeId).toBe('124292');
    expect(row.pAway).toBe(0.6092);
    expect(row.source).toBe('export');
  });
  it('uses the raw id when a name is absent', () => {
    const bare = mapForecastRow({ sport: 'nba', event_id: '1', home_team: '22', away_team: '24', p_home: 0.5, p_away: 0.5 });
    expect(bare.home).toBe('22');
    expect(bare.away).toBe('24');
  });
});

describe('mapSportMetrics', () => {
  it('includes accuracy, brier, log loss and the test window', () => {
    const m = mapSportMetrics('soccer', {
      status: 'validated',
      accuracy: 0.3888888888888889,
      brier_3way: 0.6739,
      log_loss: 1.1156,
      test_games: 54,
      test_first_date: '2026-10-11',
      test_last_date: '2026-11-23'
    });
    expect(m.sport).toBe('SOCCER');
    expect(m.accuracy).toBe(0.3889);
    expect(m.brier).toBe(0.6739);
    expect(m.logLoss).toBe(1.1156);
    expect(m.testWindow).toBe('2026-10-11 → 2026-11-23');
  });
});

describe('mergeExportForecasts', () => {
  const exportFile = {
    as_of: '2026-11-25',
    generated_at_utc: '2026-11-26T00:51:41.842851+00:00',
    sports: { nfl: { status: 'validated', accuracy: 0.69, test_games: 68, test_first_date: '2026-10-25', test_last_date: '2026-11-22' } },
    forecasts: [
      { sport: 'nfl', event_id: 'AAA', home_name: 'Home A', away_name: 'Away A', home_team: '1', away_team: '2', start_utc: '2026-11-25T01:00:00Z', p_home: 0.6, p_away: 0.4 },
      { sport: 'nba', event_id: 'BBB', home_name: 'Milwaukee Bucks', away_name: 'Oklahoma City Thunder', home_team: '15', away_team: '25', start_utc: '2026-11-28T01:00:00Z', p_home: 0.55, p_away: 0.45 },
      { sport: 'cbb', event_id: 'CCC', home_name: 'Already There', away_name: 'Visitor', home_team: '3', away_team: '4', start_utc: '2026-11-26T01:00:00Z', p_home: 0.7, p_away: 0.3 }
    ]
  };
  it('adds new games and skips quoted or existing model-only matchups', () => {
    const { modelOnly, forecastExport } = mergeExportForecasts({
      modelOnly: [{ id: 'cbb-CCC', sport: 'CBB', away: 'Visitor', home: 'Already There', startUtc: '2026-11-26T01:00:00Z' }],
      matchups: [{ id: 'KX-NBA', sport: 'NBA', away: 'Oklahoma City Thunder', home: 'Milwaukee Bucks' }],
      exportFile
    });
    expect(forecastExport.asOf).toBe('2026-11-25');
    expect(forecastExport.forecastCount).toBe(3);
    expect(forecastExport.added).toBe(1);
    expect(forecastExport.sports[0].sport).toBe('NFL');
    expect(modelOnly.map((m) => m.id)).toEqual(['nfl-AAA', 'cbb-CCC']);
  });
  it('is a no-op without an export file', () => {
    const existing = [{ id: 'x' }];
    const { modelOnly, forecastExport } = mergeExportForecasts({ modelOnly: existing });
    expect(modelOnly).toBe(existing);
    expect(forecastExport.added).toBe(0);
  });
  it('builds a stable id', () => {
    expect(forecastId({ sport: 'SOCCER', event_id: '9' })).toBe('soccer-9');
    expect(matchupKey('nhl', 'Hawks', 'Kraken')).toBe('NHL|hawks|kraken');
  });
});
