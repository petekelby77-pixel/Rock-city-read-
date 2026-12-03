// Build-time data extraction: reads the real QISO artifacts on this box and writes
// src/data/real.json. Retains a qualifying saved snapshot when a refresh has no quotes.
//
//   node scripts/build-data.mjs
//   env overrides: QISO_DAILY_DIR, QISO_LEDGER, QISO_PARLAY_CSV, QISO_V12_RESULTS, QISO_FORECASTS
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeExportForecasts, mapSportMetrics } from '../src/data/forecastExport.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, '..', 'src', 'data', 'real.json');
const DAILY = process.env.QISO_DAILY_DIR || '/workspace/qiso-daily';
const LEDGER = process.env.QISO_LEDGER || '/workspace/QISO-/ledger/paper_ledger.jsonl';
const PARLAY = process.env.QISO_PARLAY_CSV || '/workspace/qiso-parlay-2026-11-28-29-teased-revised.csv';
const V12 = process.env.QISO_V12_RESULTS || '/workspace/QISO-improve/RESULTS.md';
const FORECASTS = process.env.QISO_FORECASTS || path.join(here, '..', 'src', 'data', 'forecasts-2026-11-25.json');


const warnings = [];
const safe = (label, fn, fallback) => {
  try { return fn(); } catch (e) { warnings.push(`${label}: ${e.message}`); return fallback; }
};

const PT = 'America/Los_Angeles';
const fmtPT = (iso) => {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const date = new Intl.DateTimeFormat('en-US', { timeZone: PT, weekday: 'short', month: 'short', day: 'numeric' }).format(d).replace(',', '');
  const time = new Intl.DateTimeFormat('en-US', { timeZone: PT, hour: 'numeric', minute: '2-digit' }).format(d);
  return `${date} ${time} PT`;
};
const hhmmPT = (iso) => new Intl.DateTimeFormat('en-GB', { timeZone: PT, hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const r = (x, n = 4) => (typeof x === 'number' && isFinite(x) ? Number(x.toFixed(n)) : null);

// ---- minimal RFC-4180 CSV parser -------------------------------------------------
function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((x) => x.length > 1);
  return body.map((b) => Object.fromEntries(head.map((h, i) => [h, b[i] ?? ''])));
}

// ---- latest daily report ---------------------------------------------------------
const report = safe('daily report', () => {
  const dir = path.join(DAILY, 'reports', 'current_run');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  const file = files[files.length - 1];
  return { file: path.join(dir, file), ...{ data: JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) } };
}, null);

// ---- paper ledger ----------------------------------------------------------------
const events = safe('ledger', () =>
  fs.readFileSync(LEDGER, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)), []);
const quotes = events.filter((e) => e.type === 'forecast_quote');
const closes = Object.fromEntries(events.filter((e) => e.type === 'close_quote').map((e) => [e.event_ticker, e]));
const settles = Object.fromEntries(events.filter((e) => e.type === 'settlement').map((e) => [e.event_ticker, e]));

const matchups = quotes.map((g) => {
  const d = g.decision || {};
  const pick = d.action === 'paper_buy_yes' ? d : d.best || null;
  const side = pick?.side || (g.p_home >= g.p_away ? 'home' : 'away');
  const team = side === 'home' ? g.home_team : g.away_team;
  const pModel = side === 'home' ? g.p_home : g.p_away;
  const noVigHome = g.market_no_vig_p_home;
  const noVig = typeof noVigHome === 'number' ? (side === 'home' ? noVigHome : 1 - noVigHome) : null;
  const q = g.quotes?.[side] || {};
  const effPrice = pick && pick.contracts ? pick.cost / pick.contracts : q.yes_ask ?? null; // cost includes fee
  const st = settles[g.event_ticker];
  const cl = closes[g.event_ticker];
  const hist = [{ time: hhmmPT(g.forecast_created_utc), prob: r(noVig * 100, 1) }];
  if (cl?.quotes?.[side]?.yes_ask != null) {
    const ca = cl.quotes[side].yes_ask; const co = cl.quotes[side === 'home' ? 'away' : 'home']?.yes_ask;
    if (co != null) hist.push({ time: hhmmPT(cl.observed_utc || cl.forecast_created_utc || g.start_utc), prob: r((ca / (ca + co)) * 100, 1) });
  }
  const edgePP = pick?.edge_pp ?? null;
  const traded = d.action === 'paper_buy_yes';
  return {
    id: g.event_ticker,
    ticker: pick?.ticker || q.ticker || null,
    sport: String(g.sport || 'nba').toUpperCase(),
    time: fmtPT(g.start_utc),
    startUtc: g.start_utc,
    away: g.away_team,
    home: g.home_team,
    pickSide: `${team} ML (Kalshi YES)`,
    americanOdds: effPrice ? Math.round(effPrice >= 0.5 ? (-100 * effPrice) / (1 - effPrice) : (100 * (1 - effPrice)) / effPrice) : null,
    askPrice: q.yes_ask ?? null,
    effectivePrice: r(effPrice, 4),
    feePerContract: pick?.fee != null && pick?.contracts ? r(pick.fee / pick.contracts, 4) : null,
    marketNoVigProb: r(noVig, 4),
    qisoWinProb: r(pModel, 4),
    confidence: null,
    traded,
    edgePP,
    contracts: pick?.contracts ?? null,
    alertType: traded ? 'value' : 'warning',
    alertText: traded
      ? `Paper trade: BUY ${pick.contracts} YES @ $${pick.price.toFixed(2)} (fee $${pick.fee.toFixed(2)}); edge ${edgePP >= 0 ? '+' : ''}${edgePP.toFixed(1)}pp after fee. Paper only.`
      : `No trade: best side has ${edgePP != null ? (edgePP >= 0 ? '+' : '') + edgePP.toFixed(1) + 'pp' : 'no'} edge after fee. Pass.`,
    projectedScore: {
      away: r(g.proj_away_score, 1), home: r(g.proj_home_score, 1), total: r(g.proj_away_score + g.proj_home_score, 1)
    },
    lineHistory: hist.filter((h) => h.prob != null),
    drivers: null,
    inputNote: 'QISO v11 uses scores, Elo, form and rest only. Injuries and lineups are not modelled.',
    settlement: st ? { homeWon: st.home_won, pnl: st.paper_pnl, settledPT: st.settled_observed_pt } : null,
    quotedPT: g.forecast_created_pt
  };
});

// ---- paper P&L curve --------------------------------------------------------------
const settledTrades = Object.values(settles)
  .filter((s) => typeof s.paper_pnl === 'number')
  .sort((a, b) => String(a.settled_observed_utc).localeCompare(String(b.settled_observed_utc)));
let cum = 0;
const pnlCurve = settledTrades.map((s, i) => {
  cum += s.paper_pnl;
  return { label: `#${i + 1}`, value: r(cum, 2), count: i + 1 };
});
const paper = {
  gamesRecorded: quotes.length,
  trades: quotes.filter((g) => g.decision?.action === 'paper_buy_yes').length,
  noTrades: quotes.filter((g) => g.decision?.action !== 'paper_buy_yes').length,
  settledGames: Object.keys(settles).length,
  settledTrades: settledTrades.length,
  openTrades: quotes.filter((g) => g.decision?.action === 'paper_buy_yes' && !settles[g.event_ticker]).length,
  pnl: r(cum, 2),
  openCost: r(quotes.filter((g) => g.decision?.action === 'paper_buy_yes' && !settles[g.event_ticker]).reduce((a, g) => a + g.decision.cost, 0), 2),
  curve: pnlCurve
};

// ---- model-only forecasts (no market quote) & calibration -------------------------
let modelOnly = []; let calibration = null; let perSport = []; let asOf = null;
if (report) {
  const d = report.data; asOf = d.as_of;
  const quotedIds = new Set(quotes.map((g) => String(g.espn_event_id)));
  modelOnly = d.forecasts
    .filter((f) => !quotedIds.has(String(f.event_id)))
    .map((f) => ({
      id: `${f.sport}-${f.event_id}`, sport: f.sport.toUpperCase(), time: fmtPT(f.start_utc), startUtc: f.start_utc,
      away: f.away_name || f.away_team, home: f.home_name || f.home_team,
      pHome: r(f.p_home, 4), pAway: r(f.p_away, 4), pDraw: r(f.p_draw, 4),
      awayScore: r(f.away_score, 1), homeScore: r(f.home_score, 1), spread: r(f.home_spread, 1), total: r(f.total, 1),
      verified: !!f.pregame_verified, note: f.input_status
    }))
    .sort((a, b) => a.startUtc.localeCompare(b.startUtc));

  perSport = Object.entries(d.sports).map(([k, s]) => mapSportMetrics(k, s));

  // Pool home-win calibration bins across in-season sports (last_history within 60 days of as_of).
  const asOfMs = Date.parse(d.as_of);
  const active = Object.entries(d.sports).filter(([, s]) => (asOfMs - Date.parse(s.last_history_date)) / 864e5 <= 60);
  const buckets = Array.from({ length: 10 }, () => ({ n: 0, p: 0, o: 0 }));
  for (const [, s] of active) for (const b of s.home_win_calibration || []) {
    const i = Math.min(9, Math.max(0, Math.floor(b.mean_probability * 10)));
    buckets[i].n += b.count; buckets[i].p += b.mean_probability * b.count; buckets[i].o += b.observed_frequency * b.count;
  }
  const bins = buckets.map((b, i) => b.n ? ({
    bin: `${i * 10}-${i * 10 + 10}%`, predicted: r(b.p / b.n), observed: r(b.o / b.n), sampleSize: b.n
  }) : null).filter(Boolean);
  const pooled = (key) => {
    const w = active.reduce((a, [, s]) => a + s.test_games, 0);
    return active.reduce((a, [, s]) => a + s[key] * s.test_games, 0) / (w || 1);
  };
  calibration = {
    bins,
    pooledSports: active.map(([k]) => k.toUpperCase()),
    excludedSports: Object.keys(d.sports).filter((k) => !active.find(([a]) => a === k)).map((k) => k.toUpperCase()),
    testGames: active.reduce((a, [, s]) => a + s.test_games, 0),
    brier: r(pooled('brier_3way')), logLoss: r(pooled('log_loss')), baselineLogLoss: r(pooled('baseline_log_loss')),
    accuracy: r(pooled('accuracy')), baselineAccuracy: r(pooled('baseline_accuracy'))
  };
}

// ---- dated forecast export (in-repo JSON) ----------------------------------------
const forecastFile = safe('forecast export', () => JSON.parse(fs.readFileSync(FORECASTS, 'utf8')), null);
const merged = mergeExportForecasts({ modelOnly, matchups, exportFile: forecastFile });
modelOnly = merged.modelOnly;
const forecastExport = merged.forecastExport;

// ---- v12 holdout table (parsed from RESULTS.md) ----------------------------------
const v12 = safe('v12 results', () => {
  const md = fs.readFileSync(V12, 'utf8');
  const sec = md.split('## Holdout results')[1].split('\n\n').find((b) => b.includes('| League |'));
  const cell = (c) => { const m = c.match(/([\d.]+) \/ ([\d.]+)% \/ ([\d.]+)/); return m ? { logLoss: +m[1], accuracy: +m[2] / 100, brier: +m[3] } : null; };
  return sec.split('\n').slice(2).map((l) => l.split('|').map((x) => x.trim().replace(/\*/g, '')).filter((x, i, a) => i > 0 && i < a.length)).filter((c) => c.length >= 5).map((c) => ({
    league: c[0], games: +c[1], baseline: cell(c[2]), v11: cell(c[3]), v12: cell(c[4]), delta: c[5]
  }));
}, null);

// ---- parlay card -----------------------------------------------------------------
const parlay = safe('parlay csv', () => {
  const rows = parseCsv(fs.readFileSync(PARLAY, 'utf8'));
  const num = (x) => { const n = parseFloat(String(x).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : null; };
  return {
    file: path.basename(PARLAY),
    pulled: rows[0]?.pull_time_pt || null,
    legs: rows.map((x) => ({
      leg: +x.leg, sport: x.sport, game: x.game, time: x.date_time_pt, pick: x.pick_line,
      betType: x.bet_type.replace(/\s*\(.*\)$/, ''), american: x.american_odds, decimal: num(x.decimal_odds),
      estimated: x.odds_kind !== 'listed_kalshi' && /est/i.test(x.american_odds),
      oddsKind: x.odds_kind, ticker: x.kalshi_ticker,
      modelProb: num(x.model_probability_v12), marketProb: num(x.market_implied_probability), pushProb: num(x.model_push_probability_v12),
      change: x.change_from_original_teased
    }))
  };
}, null);

const out = {
  available: matchups.length > 0 || !!report,
  generatedAt: new Date().toISOString(),
  asOf, model: 'qiso_v11',
  sources: { dailyReport: report?.file || null, ledger: events.length ? LEDGER : null, parlay: parlay ? PARLAY : null, v12: v12 ? V12 : null, forecasts: forecastFile ? FORECASTS : null },
  warnings, matchups, modelOnly, forecastExport, calibration, perSport, v12Holdout: v12, paper, parlay,
  counts: { forecasts: report?.data.forecasts.length ?? 0, forecastExport: forecastExport?.forecastCount ?? 0, ledgerEvents: events.length }
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
// Render may not have the local report or ledger directories. Do not let an
// empty refresh erase a valid snapshot or relabel its original timestamps.
let saved = null;
if (!out.matchups.length && fs.existsSync(OUT)) {
  try {
    const previous = JSON.parse(fs.readFileSync(OUT, 'utf8'));
    if (previous?.available === true && Array.isArray(previous.matchups) &&
        previous.matchups.length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(previous.asOf ?? '') &&
        Number.isFinite(Date.parse(previous.generatedAt))) {
      saved = {
        ...previous,
        refreshStatus: 'saved_snapshot',
        refreshReason: 'The build did not produce market quotes.'
      };
    }
  } catch {
    // An unreadable snapshot is not a fallback. Continue with the new output.
  }
}
fs.writeFileSync(OUT, JSON.stringify(saved ?? out, null, 1));
if (saved) console.log(`real.json: retained saved snapshot dated ${saved.asOf} (${saved.matchups.length} quoted games)`);
console.log(`real.json: ${matchups.length} quoted games, ${modelOnly.length} model-only forecasts` +
  (forecastExport?.added ? ` (${forecastExport.added} from ${forecastExport.asOf} export)` : '') +
  `, ${calibration?.bins.length ?? 0} calibration bins, ${parlay?.legs.length ?? 0} parlay legs, ${paper.settledTrades} settled paper trades` +
  (warnings.length ? `\nWARNINGS: ${warnings.join('; ')}` : ''));
