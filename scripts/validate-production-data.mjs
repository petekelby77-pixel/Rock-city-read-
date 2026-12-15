import fs from 'node:fs';
const mode = process.argv[2] ?? '--full';
if (!['--full','--model-only','--ledger-only'].includes(mode)) throw new Error('Unknown validation mode: ' + mode);
const d = mode === '--model-only' ? null : JSON.parse(fs.readFileSync(new URL('../src/data/real.json', import.meta.url), 'utf8'));
const failures = [];
const timestamp = value => typeof value === 'string' && /(?:Z|[+-][0-9]{2}:[0-9]{2})$/.test(value) ? Date.parse(value) : NaN;
const fresh = (value, now) => {
  const t = timestamp(value);
  return Number.isFinite(t) && t <= now && now - t <= 86400000;
};
// Deterministic boundary tests, executed on every validation run.
const testNow = Date.parse('2026-01-02T00:00:00Z');
for (const [value, expected] of [
  ['2026-01-02T00:00:00Z', true],
  ['2026-01-01T00:00:00Z', true],
  ['2025-12-31T23:59:59Z', false],
  ['2026-01-02T00:00:01Z', false],
  ['2026-01-02T00:00:00', false],
  [null, false], ['invalid', false]
]) {
  if (fresh(value, testNow) !== expected) throw new Error('Freshness boundary self-test failed');
}
console.log('Freshness boundary self-tests passed (7 cases)');
// Validate the deployed model directly; historical market/ledger data remains separate.
if (mode !== '--ledger-only') try {
  const response = await fetch('https://rock-city-read-model-only.onrender.com/api/forecasts', {
    signal: AbortSignal.timeout(120000), redirect: 'error', cache: 'no-store'
  });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const live = await response.json();
  const checkedAt = Date.now();
  if (!fresh(live.generated_at_utc, checkedAt))
    throw new Error('Missing, future-dated or stale snapshot');
  if (!Array.isArray(live.forecasts) || !live.forecasts.length) throw new Error('No upcoming forecasts');
  for (const [i, f] of live.forecasts.entries()) {
    const start = timestamp(f.start_utc);
    const p = [f.p_away, f.p_draw, f.p_home];
    if (f.pregame_verified !== true || !Number.isFinite(start) || start <= checkedAt ||
        p.some(v => !Number.isFinite(v) || v < 0 || v > 1) ||
        Math.abs(p.reduce((a,b)=>a+b,0)-1) > 0.002 ||
        ![f.away_score,f.home_score].every(v=>Number.isFinite(v)&&v>=0))
      throw new Error('Invalid pregame forecast at row ' + i);
  }
  console.log('Live forecast validation passed: ' + live.forecasts.length + ' upcoming forecasts; generated ' + live.generated_at_utc);
} catch (error) {
  failures.push('Live forecast validation failed: ' + error.message);
}
if (mode !== '--model-only') {
if (!(d.counts?.ledgerEvents > 0) || !d.sources?.ledger) failures.push('No paper ledger evidence');
if (!(d.paper?.settledGames > 0)) failures.push('No settled games to validate accuracy');
if (!(d.calibration?.testGames > 0)) failures.push('No historical calibration sample');
for (const w of d.warnings ?? []) failures.push('Source warning: ' + w);
for (const m of d.matchups ?? []) {
  if (!Number.isFinite(m.qisoWinProb) || m.qisoWinProb < 0 || m.qisoWinProb > 1) failures.push('Invalid probability: ' + m.id);
}
}
if (failures.length) { console.error(failures.join('\n')); process.exitCode = 1; }
else console.log(mode === '--model-only' ? 'MODEL ONLY: live forecasts passed; ledger and accuracy NOT certified.' : mode === '--ledger-only' ? 'Minimum ledger coverage passed; predictive accuracy not certified.' : 'Source freshness and minimum ledger coverage passed; not a certification of predictive accuracy.');
