// Helpers for the dated QISO forecast export (src/data/forecasts-2026-11-25.json).
// Used by the UI (datasets.js) and by scripts/build-data.mjs.

const PT = 'America/Los_Angeles';

export const fmtPT = (iso) => {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const date = new Intl.DateTimeFormat('en-US', { timeZone: PT, weekday: 'short', month: 'short', day: 'numeric' }).format(d).replace(',', '');
  const time = new Intl.DateTimeFormat('en-US', { timeZone: PT, hour: 'numeric', minute: '2-digit' }).format(d);
  return `${date} ${time} PT`;
};

const r = (x, n = 4) => (typeof x === 'number' && isFinite(x) ? Number(x.toFixed(n)) : null);

/** Prefer a team name; if missing, show the raw id (numeric ids included as-is). */
export function teamLabel(name, id) {
  const n = name == null ? '' : String(name).trim();
  if (n) return n;
  if (id == null) return 'Unknown';
  const s = String(id).trim();
  return s || 'Unknown';
}

export function forecastId(f) {
  return `${String(f.sport || 'unk').toLowerCase()}-${f.event_id}`;
}

export function matchupKey(sport, away, home) {
  return `${String(sport || '').toUpperCase()}|${String(away || '').trim().toLowerCase()}|${String(home || '').trim().toLowerCase()}`;
}

export function mapForecastRow(f, source = 'export') {
  return {
    id: forecastId(f),
    sport: String(f.sport || '').toUpperCase(),
    time: fmtPT(f.start_utc),
    startUtc: f.start_utc,
    away: teamLabel(f.away_name, f.away_team),
    home: teamLabel(f.home_name, f.home_team),
    awayId: f.away_team == null ? null : String(f.away_team),
    homeId: f.home_team == null ? null : String(f.home_team),
    pHome: r(f.p_home, 4),
    pAway: r(f.p_away, 4),
    pDraw: r(f.p_draw, 4),
    awayScore: r(f.away_score, 1),
    homeScore: r(f.home_score, 1),
    spread: r(f.home_spread, 1),
    total: r(f.total, 1),
    margin80: Array.isArray(f.margin_80pct_interval) ? f.margin_80pct_interval.map((x) => r(x, 1)) : null,
    total80: Array.isArray(f.total_80pct_interval) ? f.total_80pct_interval.map((x) => r(x, 1)) : null,
    verified: !!f.pregame_verified,
    note: f.input_status || (source === 'export' ? 'From QISO forecast export as of 2026-11-25 (model only; no market quote in this file).' : undefined),
    source
  };
}

export function mapSportMetrics(sportKey, s = {}) {
  const testFirst = s.test_first_date || s.testFirst || null;
  const testLast = s.test_last_date || s.testLast || null;
  return {
    sport: String(sportKey).toUpperCase(),
    status: s.status || null,
    lastHistory: s.last_history_date || s.lastHistory || null,
    forecasts: s.forecast_count ?? s.forecasts ?? 0,
    testGames: s.test_games ?? s.testGames ?? 0,
    trainGames: s.training_games ?? s.trainGames ?? 0,
    testFirst,
    testLast,
    testWindow: testFirst && testLast ? `${testFirst} → ${testLast}` : (testFirst || testLast || s.last_history_date || '—'),
    accuracy: r(s.accuracy),
    baselineAccuracy: r(s.baseline_accuracy ?? s.baselineAccuracy),
    brier: r(s.brier_3way ?? s.brier),
    logLoss: r(s.log_loss ?? s.logLoss),
    baselineLogLoss: r(s.baseline_log_loss ?? s.baselineLogLoss),
    spreadMae: r(s.spread_mae ?? s.spreadMae, 2),
    totalMae: r(s.total_mae ?? s.totalMae, 2)
  };
}

/**
 * Merge export forecasts into the model-only list, skipping games already
 * present as quoted matchups or as daily-report model-only rows.
 */
export function mergeExportForecasts({ modelOnly = [], matchups = [], exportFile } = {}) {
  const emptyMeta = { asOf: null, generatedAt: null, forecastCount: 0, added: 0, sports: [] };
  if (!exportFile || !Array.isArray(exportFile.forecasts)) {
    return { modelOnly, forecastExport: emptyMeta };
  }
  const knownIds = new Set(modelOnly.map((m) => String(m.id)));
  const knownNames = new Set([
    ...modelOnly.map((m) => matchupKey(m.sport, m.away, m.home)),
    ...matchups.map((m) => matchupKey(m.sport, m.away, m.home))
  ]);
  const extras = [];
  for (const f of exportFile.forecasts) {
    const row = mapForecastRow(f, 'export');
    if (knownIds.has(row.id)) continue;
    if (knownNames.has(matchupKey(row.sport, row.away, row.home))) continue;
    knownIds.add(row.id);
    knownNames.add(matchupKey(row.sport, row.away, row.home));
    extras.push(row);
  }
  const merged = [...modelOnly, ...extras].sort((a, b) => String(a.startUtc || '').localeCompare(String(b.startUtc || '')));
  const sports = Object.entries(exportFile.sports || {}).map(([k, s]) => mapSportMetrics(k, s));
  return {
    modelOnly: merged,
    forecastExport: {
      asOf: exportFile.as_of || null,
      generatedAt: exportFile.generated_at_utc || null,
      forecastCount: exportFile.forecasts.length,
      added: extras.length,
      sports
    }
  };
}
