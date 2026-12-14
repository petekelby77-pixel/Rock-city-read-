// Assembles the two selectable datasets (REAL from build-time JSON, MOCK from the draft)
// into one common shape consumed by the UI.
import real from './real.json';
import forecastFile from './forecasts-2026-11-25.json';
import researchFile from './research.json';
import {
  MOCK_MATCHUPS, MOCK_CALIBRATION_BINS, MOCK_ROI_HISTORY, MOCK_ARCHITECTURE_NODES
} from './mock.js';
import { mergeExportForecasts } from './forecastExport.js';
import { americanToDecimal } from '../lib/odds.js';

const pct = (x, d = 1) => (typeof x === 'number' ? `${(x * 100).toFixed(d)}%` : '—');
const num = (x, d = 3) => (typeof x === 'number' ? x.toFixed(d) : '—');

// ------------------------------------------------------------------ MOCK
const mockDataset = {
  id: 'mock',
  label: 'MOCK DEMO DATA',
  banner:
    'MOCK demo data from the original draft: matchups, calibration, ROI and architecture numbers are illustrative and are NOT real QISO output.',
  header: { engine: 'QISO ENGINE: DEMO', cal: 'CALIBRATION: MOCK' },
  matchups: MOCK_MATCHUPS.map((m) => ({ ...m, dec: americanToDecimal(m.americanOdds), traded: null })),
  modelOnly: [],
  forecastExport: null,
  research: null,
  perSport: [],
  v12Holdout: null,
  parlay: null,
  calibration: {
    bins: MOCK_CALIBRATION_BINS,
    note: 'Mock reliability curve (illustrative). Switch to REAL for pooled hold-out calibration from the QISO daily report.'
  },
  kpis: [
    { label: 'BRIER SCORE', badge: 'EXCELLENT', tone: 'emerald', value: '0.184', note: 'Benchmark market closing: 0.196 (Lower is better)' },
    { label: 'LOG LOSS', badge: 'MOCK', tone: 'cyan', value: '0.542', note: 'Penalizes overconfident misses heavily' },
    { label: 'HISTORICAL ROI', badge: '+171.2 UNITS', tone: 'emerald', value: '+8.4%', valueTone: 'emerald', note: 'Flat-stake verified yield across +EV signals' },
    { label: 'VERIFIED PREDICTIONS', badge: 'MOCK', tone: 'slate', value: '4,280', note: '68.4% beat closing market line (CLV+)' }
  ],
  chart: {
    title: 'Cumulative Net Units Won (Mock Ledger)',
    subtitle: 'Illustrative 11-month performance across 4,280 positions',
    badge: '+171.2u Net',
    unit: 'u',
    points: MOCK_ROI_HISTORY.map((d) => ({ label: d.month, value: d.units, count: d.bets })),
    emptyText: ''
  },
  architecture: MOCK_ARCHITECTURE_NODES,
  architectureNote: 'Mock architecture copy from the original draft (illustrative; several figures are placeholders).'
};

// ------------------------------------------------------------------ REAL
const sample = real.matchups?.[0];
const realArchitecture = () => {
  const cal = real.calibration;
  const v12 = Object.fromEntries((real.v12Holdout || []).map((r) => [r.league, r]));
  const dLL = (k) => (v12[k] ? (v12[k].v12.logLoss - v12[k].v11.logLoss).toFixed(4) : '—');
  return [
    {
      id: 'input', step: '01', title: 'DATA INPUT', subtitle: 'ESPN scoreboard + Kalshi public quotes', accent: 'cyan', icon: 'Database',
      summary: "QISO ingests ESPN's public scoreboard (results and upcoming fixtures, cached locally) and Kalshi's public market API for pre-game quotes. No injuries, lineups or sportsbook feeds are used.",
      submodules: [
        { name: 'ESPN public scoreboard', detail: 'Free, unauthenticated results and fixtures; v11 keeps a 430-day window, v12 a 1,100-day window.' },
        { name: 'Kalshi public API', detail: 'Best bid/ask for both winner markets (KXNBAGAME etc.). No account, no orders.' },
        { name: 'Fixture matching', detail: 'Eastern game date + away/home team codes map an ESPN event to its Kalshi tickers.' },
        { name: 'Known gap', detail: 'advanced_inputs_verified is false: scores, Elo, form and rest only.' }
      ],
      schemaSnippet: sample ? JSON.stringify({
        event_ticker: sample.id, start_pt: sample.time, quote_source: 'api.elections.kalshi.com/trade-api/v2',
        yes_ask: sample.askPrice, market_no_vig_p: sample.marketNoVigProb, advanced_inputs_verified: false
      }, null, 2) : '{}',
      metrics: [
        { label: 'Forecasts in report', value: String(real.counts?.forecasts ?? '—') },
        { label: 'Quoted games', value: String(real.matchups?.length ?? 0) },
        { label: 'Ledger events', value: String(real.counts?.ledgerEvents ?? 0) }
      ]
    },
    {
      id: 'qiso', step: '02', title: 'QISO CORE', subtitle: 'Elo + form + rest score model', accent: 'emerald', icon: 'Cpu',
      summary: 'v11 (deployed): chronological Elo, last-five scoring form and rest feed a ridge score model with calibrated residuals. v12 (branch model-improve, not deployed) adds margin-of-victory Elo, per-league parameters and a logistic layer for college sports.',
      submodules: [
        { name: 'Elo ratings', detail: 'Chronological ratings per team; v12 uses margin-of-victory Elo with autocorrelation correction.' },
        { name: 'Score model', detail: 'Ridge regression on Elo, form and rest; residual bootstrap gives margin and total intervals.' },
        { name: 'Logistic layer (v12)', detail: 'Elo + form + schedule strength + rest + margin rating. Kept for NCAAB and NCAAF only.' },
        { name: 'Walk-forward validation', detail: 'Every metric is computed on later games than the training window; v12 tuned on 2 seasons, scored on 2 untouched hold-out seasons.' }
      ],
      schemaSnippet: JSON.stringify({
        model: real.model, as_of: real.asOf,
        pooled_test_games: cal?.testGames, pooled_log_loss: cal?.logLoss, baseline_log_loss: cal?.baselineLogLoss,
        v12_minus_v11_log_loss: { NBA: dLL('NBA'), NCAAB: dLL('NCAAB'), NFL: dLL('NFL'), NCAAF: dLL('NCAAF') }
      }, null, 2),
      metrics: [
        { label: 'Pooled log loss', value: num(cal?.logLoss) },
        { label: 'Baseline log loss', value: num(cal?.baselineLogLoss) },
        { label: 'v12 vs v11 (NCAAB)', value: dLL('NCAAB') }
      ]
    },
    {
      id: 'output', step: '03', title: 'REPORT & PAPER TRADES', subtitle: 'Daily report, dashboard, ledger decisions', accent: 'cyan', icon: 'Layers',
      summary: 'The daily run writes a JSON + HTML report with timestamped forecasts. For NBA games with both Kalshi markets quoted, milestone_rule_v0 records a paper decision: buy 10 YES at the ask on the side with the larger after-fee edge, else no trade.',
      submodules: [
        { name: 'Daily report', detail: 'Forecasts with win probabilities, projected scores, spread/total and 80% intervals.' },
        { name: 'Paper rule v0', detail: 'edge = p_model − ask − fee/contract; trade only if edge > 0. Fills assumed at displayed best ask.' },
        { name: 'Parlay card', detail: 'Teaser and moneyline legs priced from live Kalshi quotes (see Parlay Card tab).' },
        { name: 'Paper only', detail: 'No orders are placed and no Kalshi credentials are used.' }
      ],
      schemaSnippet: JSON.stringify({
        action: sample?.traded ? 'paper_buy_yes' : 'no_trade', ticker: sample?.ticker, contracts: sample?.contracts,
        price: sample?.askPrice, fee_per_contract: sample?.feePerContract, edge_pp: sample?.edgePP, p_model: sample?.qisoWinProb
      }, null, 2),
      metrics: [
        { label: 'Paper trades', value: String(real.paper?.trades ?? 0) },
        { label: 'No-trade games', value: String(real.paper?.noTrades ?? 0) },
        { label: 'Open cost', value: `$${(real.paper?.openCost ?? 0).toFixed(2)}` }
      ]
    },
    {
      id: 'feedback', step: '04', title: 'SETTLEMENT & FEEDBACK', subtitle: 'Kalshi result, ESPN cross-check, ledger', accent: 'amber', icon: 'RefreshCw',
      summary: 'After a game, the runner reads the Kalshi market result, cross-checks the ESPN final, and appends a settlement event with paper P&L = payout − cost − fee. QISO log loss is then compared with the Kalshi no-vig mid on settled games.',
      submodules: [
        { name: 'Settlement', detail: 'Finalized Kalshi result (yes/no) cross-checked against the ESPN final score.' },
        { name: 'Append-only ledger', detail: 'forecast_quote, close_quote and settlement events in paper_ledger.jsonl.' },
        { name: 'Market baseline', detail: 'QISO log loss vs Kalshi no-vig mid on settled games.' },
        { name: 'Sample size', detail: 'Small samples prove nothing; no edge is claimed.' }
      ],
      schemaSnippet: JSON.stringify({
        games_recorded: real.paper?.gamesRecorded, games_settled: real.paper?.settledGames,
        trades_open: real.paper?.openTrades, trades_settled: real.paper?.settledTrades, paper_pnl_total: real.paper?.pnl
      }, null, 2),
      metrics: [
        { label: 'Games settled', value: String(real.paper?.settledGames ?? 0) },
        { label: 'Trades open', value: String(real.paper?.openTrades ?? 0) },
        { label: 'Paper P&L', value: `${(real.paper?.pnl ?? 0) >= 0 ? '+' : '-'}$${Math.abs(real.paper?.pnl ?? 0).toFixed(2)}` }
      ]
    }
  ];
};

const buildReal = () => {
  const cal = real.calibration;
  const p = real.paper || {};
  const beats = cal && cal.logLoss < cal.baselineLogLoss;
  const dataDate = real.asOf || forecastFile?.as_of || real.forecastExport?.asOf;
  const asOfLabel = dataDate ? ` as of ${dataDate}` : '';
  const snapshotDay = Date.parse(`${dataDate || ''}T00:00:00Z`);
  const todayPT = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const todayDay = Date.parse(`${todayPT}T00:00:00Z`);
  const ageDays = Math.floor((todayDay - snapshotDay) / 86400000);
  const freshness = !Number.isFinite(ageDays) || ageDays < 0 ? 'DATA FRESHNESS UNKNOWN' : ageDays > 0 ? `STALE SNAPSHOT (${ageDays} calendar days old)` : 'DATED SNAPSHOT (live refresh not verified)';
  const merged = mergeExportForecasts({
    modelOnly: (real.modelOnly || []).map((m) => ({ ...m, source: m.source || 'daily' })),
    matchups: real.matchups || [],
    exportFile: forecastFile
  });
  const modelOnly = merged.modelOnly;
  const forecastExport = {
    ...merged.forecastExport,
    added: merged.modelOnly.filter((m) => m.source === 'export').length
  };
  const architecture = realArchitecture();
  if (forecastExport.forecastCount) {
    architecture[0].metrics = [
      ...architecture[0].metrics,
      { label: 'Forecast export', value: String(forecastExport.forecastCount) }
    ];
    architecture[0].submodules = [
      ...architecture[0].submodules,
      {
        name: `Forecast export (${forecastExport.asOf})`,
        detail: `${forecastExport.forecastCount} QISO forecasts across ${forecastExport.sports.map((s) => s.sport).join(', ')} (as of ${forecastExport.asOf}). ${forecastExport.added} games not already on the daily slate are listed as model-only. Validation metrics for each sport are on the Calibration tab.`
      }
    ];
  }
  return {
    id: 'real',
    label: `REAL · QISO ${String(real.model || 'v11').replace('qiso_', '')}${asOfLabel}`,
    banner: [
      `${freshness}. REAL QISO data${asOfLabel}. ${modelOnly.length} stored model-only forecasts.`,
      (real.matchups || []).length
        ? `${real.matchups.length} games with historical Kalshi quotes; live prices not verified.`
        : 'Live market quotes unavailable.',
      'Paper tracking only.'
    ].join(' '),
    header: { engine: `QISO ${String(real.model || 'v11').replace('qiso_', '').toUpperCase()} · ${dataDate || 'n/a'}`, cal: cal ? (beats ? 'BEATS BASELINE' : 'BELOW BASELINE') : 'NO DATA' },
    matchups: (real.matchups || []).map((m) => ({
      ...m,
      dec: m.effectivePrice ? 1 / m.effectivePrice : americanToDecimal(m.americanOdds)
    })),
    modelOnly,
    forecastExport,
    research: researchFile && researchFile.available ? researchFile : null,
    perSport: real.perSport,
    v12Holdout: real.v12Holdout,
    parlay: real.parlay,
    calibration: {
      bins: cal?.bins || [],
      note: cal
        ? `Pooled home-win calibration over ${cal.testGames.toLocaleString()} hold-out games (${cal.pooledSports.join(', ')}${cal.excludedSports.length ? `; ${cal.excludedSports.join(', ')} excluded: off-season` : ''}). Bins are 10% wide; hover a dot for its sample size.`
        : 'No calibration data in the daily report.'
    },
    kpis: cal ? [
      { label: 'BRIER (3-WAY)', badge: 'HOLD-OUT', tone: 'slate', value: num(cal.brier), note: `Pooled over ${cal.testGames.toLocaleString()} test games (lower is better)` },
      { label: 'LOG LOSS', badge: beats ? 'BEATS BASELINE' : 'BELOW BASELINE', tone: beats ? 'emerald' : 'rose', value: num(cal.logLoss), note: `Baseline (home-rate) ${num(cal.baselineLogLoss)}` },
      { label: 'ACCURACY', badge: 'HOLD-OUT', tone: 'cyan', value: pct(cal.accuracy), valueTone: 'emerald', note: `Baseline ${pct(cal.baselineAccuracy)}` },
      { label: 'PAPER TRADES', badge: `${p.settledTrades || 0} SETTLED`, tone: p.settledTrades ? 'emerald' : 'amber',
        value: p.settledTrades ? `${p.pnl >= 0 ? '+' : '-'}$${Math.abs(p.pnl).toFixed(2)}` : `${p.openTrades || 0} open`,
        valueTone: p.settledTrades ? (p.pnl >= 0 ? 'emerald' : 'rose') : undefined,
        note: p.settledTrades ? `${p.openTrades} still open` : `$${(p.openCost || 0).toFixed(2)} at risk (paper); none settled yet` }
    ] : [],
    chart: {
      title: 'Cumulative Paper P&L (Kalshi-settled)',
      subtitle: `10-contract paper positions · ${p.settledTrades || 0} settled, ${p.openTrades || 0} open`,
      badge: p.settledTrades ? `${p.pnl >= 0 ? '+' : '-'}$${Math.abs(p.pnl).toFixed(2)}` : 'AWAITING SETTLEMENT',
      unit: '$',
      points: p.curve || [],
      emptyText: `No paper trades have settled yet. ${p.openTrades || 0} trades are open; the settlement run appends results to the ledger and this chart fills in on the next rebuild.`
    },
    architecture,
    architectureNote: 'Architecture described from the QISO repo README/RESULTS; metrics and payloads are generated from real data.'
  };
};

// Live engine availability is independent of build-time archive coverage.
export const REAL_AVAILABLE = true;
export const DATASETS = { mock: mockDataset, ...(REAL_AVAILABLE ? { real: buildReal() } : {}) };
export const DEFAULT_SOURCE = REAL_AVAILABLE ? 'real' : 'mock';
export const REAL_META = { generatedAt: real.generatedAt, warnings: real.warnings || [], sources: real.sources || {} };
