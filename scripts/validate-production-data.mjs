import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync(new URL('../src/data/real.json', import.meta.url), 'utf8'));
const failures = [];
const now = Date.now();
const fresh = (value) => { const t = Date.parse(value); return Number.isFinite(t) && t <= now + 300000 && now - t <= 86400000; };
// Validate the deployed model directly; historical market/ledger data remains separate.
try {
  const response = await fetch('https://rock-city-read-model-only.onrender.com/api/forecasts', {
    signal: AbortSignal.timeout(120000), redirect: 'error', cache: 'no-store'
  });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const live = await response.json();
  const checkedAt = Date.now();
  const generated = Date.parse(live.generated_at_utc);
  if (!Number.isFinite(generated) || generated > checkedAt || checkedAt - generated > 86400000)
    throw new Error('Missing, future-dated or stale snapshot');
  if (!Array.isArray(live.forecasts) || !live.forecasts.length) throw new Error('No upcoming forecasts');
  for (const [i, f] of live.forecasts.entries()) {
    const start = Date.parse(f.start_utc);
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
if (!(d.counts?.ledgerEvents > 0) || !d.sources?.ledger) failures.push('No paper ledger evidence');
if (!(d.paper?.settledGames > 0)) failures.push('No settled games to validate accuracy');
if (!(d.calibration?.testGames > 0)) failures.push('No historical calibration sample');
for (const w of d.warnings ?? []) failures.push('Source warning: ' + w);
for (const m of d.matchups ?? []) {
  if (!Number.isFinite(m.qisoWinProb) || m.qisoWinProb < 0 || m.qisoWinProb > 1) failures.push('Invalid probability: ' + m.id);
}
if (failures.length) { console.error(failures.join('\n')); process.exitCode = 1; }
else console.log('Source freshness and minimum ledger coverage passed; not a certification of predictive accuracy.');
