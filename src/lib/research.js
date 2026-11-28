// Pure helpers for the Research tab (formatting + small derivations over src/data/research.json).

export const fmtPct = (x, d = 1) => (typeof x === 'number' && isFinite(x) ? `${(x * 100).toFixed(d)}%` : '—');
export const fmtNum = (x, d = 3) => (typeof x === 'number' && isFinite(x) ? x.toFixed(d) : '—');
export const fmtInt = (x) => (typeof x === 'number' && isFinite(x) ? x.toLocaleString('en-US') : '—');
/** Signed difference with a true minus sign, e.g. −0.0091 / +0.0301. */
export const fmtDelta = (x, d = 4) => {
  if (typeof x !== 'number' || !isFinite(x)) return '—';
  const s = Math.abs(x).toFixed(d);
  return x < 0 ? `−${s}` : x > 0 ? `+${s}` : s;
};

/** [mean, lo, hi] -> text + whether the 95% interval excludes zero. */
export function ciInfo(ci) {
  if (!Array.isArray(ci) || ci.length !== 3 || ci.some((v) => typeof v !== 'number' || !isFinite(v))) {
    return { text: '—', clear: null };
  }
  const [m, lo, hi] = ci;
  return { text: `${fmtDelta(m)} (${fmtDelta(lo)} to ${fmtDelta(hi)})`, clear: lo > 0 || hi < 0 };
}

/** id of the model with the lowest log loss among the all-games models (ignores market-subset rows). */
export function bestModelId(models) {
  let best = null;
  for (const m of models || []) {
    if (m.subset !== 'all' || typeof m.logLoss !== 'number') continue;
    if (!best || m.logLoss < best.logLoss) best = m;
  }
  return best ? best.id : null;
}

export const modelById = (models, id) => (models || []).find((m) => m.id === id) || null;

/** True when a model beats the home-win baseline on log loss. */
export function beatsBaseline(model, baseline) {
  return !!model && !!baseline && typeof model.logLoss === 'number' && typeof baseline.logLoss === 'number' && model.logLoss < baseline.logLoss;
}

/** Called the winner? Uses P(home) > 0.5 against the final score. null when there is no prediction. */
export function predictionStatus(g) {
  if (!g || typeof g.pV12 !== 'number' || typeof g.homeWon !== 'boolean') return null;
  if (typeof g.pV12Draw === 'number' && typeof g.pV12Away === 'number' && typeof g.result === 'string') {
    // 3-way league (EPL): the pick is the most likely of home / draw / away
    const opts = [['home', g.pV12, 'H'], ['draw', g.pV12Draw, 'D'], ['away', g.pV12Away, 'A']];
    const top = opts.reduce((a, b) => (b[1] > a[1] ? b : a));
    return { correct: top[2] === g.result, pick: top[0] };
  }
  const predictedHome = g.pV12 > 0.5;
  return { correct: predictedHome === g.homeWon, pick: predictedHome ? 'home' : 'away' };
}

export const hasThreeWay = (sports) => (sports || []).some((s) => s.threeWay);

export const filterBySport = (items, sport) => (!sport || sport === 'ALL' ? items || [] : (items || []).filter((x) => x.sport === sport));

export function datasetSubtitle(r) {
  if (!r) return '';
  const src = hasThreeWay(r.sports) ? 'ESPN scoreboard results + football-data.co.uk (EPL)' : 'ESPN scoreboard results';
  return `Historical walk-forward evaluation · dataset: ${src} ${r.datasetFrom} → ${r.datasetTo} · ${fmtInt(r.datasetGames)} games`;
}

/** Does QISO v12 trail the closing market in every sport? Judged on the recorded hold-out CI (lo > 0). */
export function marketVerdict(sports) {
  const cis = (sports || []).map((s) => s.holdoutSeasons?.recorded?.v12MinusMarket).filter((c) => Array.isArray(c) && c.length === 3);
  if (!cis.length) return { allWorse: false, count: 0 };
  return { allWorse: cis.every((c) => c[1] > 0), count: cis.length };
}
