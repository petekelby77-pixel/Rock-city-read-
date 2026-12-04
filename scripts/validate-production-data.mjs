import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync(new URL('../src/data/real.json', import.meta.url), 'utf8'));
const failures = [];
const now = Date.now();
const fresh = (value) => { const t = Date.parse(value); return Number.isFinite(t) && t <= now + 300000 && now - t <= 86400000; };
if (!d.available || !d.sources?.dailyReport) failures.push('No actual daily report');
if (!fresh(d.asOf)) failures.push('Daily source is missing, future dated or older than 24 hours');
if (!(d.counts?.forecasts > 0)) failures.push('No daily forecasts');
if (!(d.counts?.ledgerEvents > 0) || !d.sources?.ledger) failures.push('No paper ledger evidence');
if (!(d.paper?.settledGames > 0)) failures.push('No settled games to validate accuracy');
if (!(d.calibration?.testGames > 0)) failures.push('No historical calibration sample');
for (const w of d.warnings ?? []) failures.push('Source warning: ' + w);
for (const m of d.matchups ?? []) {
  if (!Number.isFinite(m.qisoWinProb) || m.qisoWinProb < 0 || m.qisoWinProb > 1) failures.push('Invalid probability: ' + m.id);
}
if (failures.length) { console.error(failures.join('\n')); process.exitCode = 1; }
else console.log('Source freshness and minimum ledger coverage passed; not a certification of predictive accuracy.');
