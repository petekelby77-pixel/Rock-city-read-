// Headless smoke test of the built single-file app. Usage: node scripts/smoke.mjs [url]
import { chromium } from 'playwright-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const url = process.argv[2] || `file://${root}/qiso-terminal.html`;
const shotDir = process.env.SHOT_DIR || path.join(root, "shots");
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const problems = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`console.${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => problems.push(`requestfailed: ${r.url()}`));

const shot = async (opts) => { await page.waitForTimeout(500); return page.screenshot(opts); };
const must = async (cond, msg) => { if (!cond) problems.push(`ASSERT: ${msg}`); };
await page.goto(url);
await page.waitForSelector('[data-testid="source-banner"]');
const text = async () => page.locator('body').innerText();

// Slate (real)
const realBanner = await page.locator('[data-testid="source-banner"]').innerText();
await must(/REAL DATA|SAVED DATA/.test(realBanner), 'banner identifies real or saved data');
if (realBanner.includes('SAVED DATA')) {
  await must(realBanner.includes('not live prices'), 'saved data is not presented as live');
}
await must((await page.getByText('Milwaukee Bucks ML').count()) > 0, 'real NBA card rendered');
await must((await page.locator('[data-testid="model-only-table"] tbody tr').count()) === 20, 'model-only table shows 20 rows');
await must((await page.getByRole('button', { name: 'NHL', exact: true }).count()) > 0, 'real slate has NHL filter');
await must((await page.getByRole('button', { name: 'SOCCER', exact: true }).count()) > 0, 'real slate has SOCCER filter');
await page.getByRole('button', { name: 'SOCCER', exact: true }).click();
await must((await page.getByText('Nottingham Forest').count()) > 0, 'soccer export forecast rendered');
await page.getByRole('button', { name: 'ALL', exact: true }).click();
await shot({ path: `${root}/screenshot.png`, fullPage: false });
await shot({ path: `${shotDir}/screenshot-slate-full.png`, fullPage: true });

// Modal open / Escape close
await page.getByText('Inspect QISO Breakdown').first().click();
await must((await page.getByText('QISO DEEP DIVE').count()) === 1, 'modal opens');
await shot({ path: `${shotDir}/screenshot-modal.png` });
await page.keyboard.press('Escape');
await must((await page.getByText('QISO DEEP DIVE').count()) === 0, 'Escape closes modal');

// Send to simulator
await page.getByText('Send to EV Simulator').first().click();
await page.waitForSelector('[data-testid="mc-chart"]');
await must((await text()).includes('Active Model Target'), 'calculator tab opened');
await shot({ path: `${shotDir}/screenshot-calculator.png`, fullPage: true });
// edge cases: invalid odds, empty bankroll, negative EV
await page.locator('#odds').fill('50');
await must((await text()).includes('must be −100 or lower'), 'invalid odds warning');
await page.locator('#odds').fill('-110');
await page.locator('#bankroll').fill('');
await must((await text()).includes('Enter a bankroll'), 'empty bankroll message');
await page.locator('#bankroll').fill('10000');
await page.locator('#trueProb').fill('30');
await must((await text()).includes('Negative expected value'), 'negative EV notice');
await must(!(await text()).includes('NaN'), 'no NaN on calculator');

// Remaining tabs
for (const [label, probe] of [['Model Calibration & Performance', 'Reliability'], ['Parlay Card', 'COMBINED ODDS'], ['QISO Architecture Pipeline', 'STAGE 02 SPECIFICATION']]) {
  await page.getByRole('button', { name: label }).click();
  await must((await text()).includes(probe), `${label} renders (${probe})`);
  await must(!(await text()).includes('NaN') && !(await text()).includes('undefined'), `${label} has no NaN/undefined`);
  await shot({ path: `${shotDir}/screenshot-${label.split(' ')[1].toLowerCase().replace(/\W/g, '')}.png`, fullPage: true });
}
await page.getByRole('button', { name: /Inspect|Click to inspect/ }).first().click().catch(() => {});

await page.getByRole('button', { name: 'Model Calibration & Performance' }).click();
await must((await page.locator('[data-testid="forecast-export-table"]').count()) === 1, 'forecast export table present');
await must((await text()).includes('2026-11-25'), 'export as-of date shown');
await must((await page.locator('[data-testid="forecast-export-table"]').innerText()).includes('SOCCER'), 'export table lists soccer');

// Research tab (real)
await page.getByRole('button', { name: 'Research', exact: true }).click();
await page.waitForSelector('[data-testid="research-tab"]');
const resText = await page.locator('[data-testid="research-tab"]').innerText();
await must(resText.includes('QISO · OFFLINE RESEARCH APPLICATION') && resText.includes('COMPLETED GAMES · NOT LIVE'), 'research header + pill');
await must(resText.includes('Sports prediction research'), 'research title');
await must(/Historical walk-forward evaluation · dataset: .* · [\d,]+ games/.test(await page.locator('[data-testid="research-subtitle"]').innerText()), 'research subtitle');
await must((await page.locator('[data-testid="research-disclaimer"]').innerText()).includes('Research only'), 'research disclaimer');
await must(resText.includes('Full-sample prequential scores') && resText.includes('Final 25% chronological holdout') && resText.includes('Most recent historical games'), 'research sections');
await must((await page.locator('[data-testid="research-final25-table"] tbody tr').count()) >= 24, 'final-25% table has sport groups + model rows');
await must((await page.locator('[data-testid="research-holdout-table"] tbody tr').count()) === 6, 'hold-out table has 6 leagues');
await must((await page.locator('[data-testid="research-recent-table"] tbody tr').count()) === 48, 'recent games table shows 48 rows');
await must((await page.locator('[data-testid="research-scorecard-table"] tbody tr').count()) === 9, 'scorecard table shows 9 rows');
await must(!resText.includes('NaN') && !resText.includes('undefined'), 'research has no NaN/undefined');
await shot({ path: `${shotDir}/research.png`, fullPage: true });
await page.getByRole('button', { name: 'NFL', exact: true }).click();
await must((await page.locator('[data-testid="research-recent-table"] tbody tr').count()) === 8, 'sport filter narrows recent games to 8');
await must((await page.locator('[data-testid="research-holdout-table"] tbody tr').count()) === 1, 'sport filter narrows hold-out table');
await page.getByRole('button', { name: 'ALL', exact: true }).click();

// Mock source
await page.getByRole('button', { name: 'mock', exact: true }).click();
await page.getByRole('button', { name: 'Live Slate & Edge Finder' }).click();
await must((await page.locator('[data-testid="source-banner"]').innerText()).includes('MOCK DATA'), 'mock banner');
await must((await page.getByText('Boston Celtics ML').count()) > 0, 'mock card rendered');
await page.getByRole('button', { name: 'NHL', exact: true }).click();
await must((await page.getByText('Edmonton Oilers ML').count()) > 0, 'mock NHL filter');
await page.getByRole('button', { name: 'Research', exact: true }).click();
await must((await page.locator('[data-testid="research-placeholder"]').count()) === 1, 'mock research placeholder');
await page.getByRole('button', { name: 'Model Calibration & Performance' }).click();
await must((await text()).includes('4,280'), 'mock KPIs');
await must(!(await text()).includes('NaN'), 'mock has no NaN');
await shot({ path: `${shotDir}/screenshot-mock-calibration.png`, fullPage: true });

await browser.close();
console.log(problems.length ? `PROBLEMS (${problems.length}):\n${problems.join('\n')}` : 'SMOKE OK: no console errors, all assertions passed');
process.exit(problems.length ? 1 : 0);
