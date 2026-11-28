import { describe, it, expect } from 'vitest';
import {
  fmtPct, fmtNum, fmtInt, fmtDelta, ciInfo, bestModelId, modelById, beatsBaseline,
  predictionStatus, filterBySport, datasetSubtitle, marketVerdict
} from './research.js';
import research from '../data/research.json';

describe('formatters', () => {
  it('show — for missing values and never NaN', () => {
    for (const bad of [null, undefined, NaN, Infinity, 'x']) {
      expect(fmtPct(bad)).toBe('—');
      expect(fmtNum(bad)).toBe('—');
      expect(fmtInt(bad)).toBe('—');
      expect(fmtDelta(bad)).toBe('—');
    }
  });
  it('format numbers', () => {
    expect(fmtPct(0.66516)).toBe('66.5%');
    expect(fmtNum(0.60564, 4)).toBe('0.6056');
    expect(fmtInt(51207)).toBe('51,207');
    expect(fmtDelta(-0.0091)).toBe('−0.0091');
    expect(fmtDelta(0.0301)).toBe('+0.0301');
    expect(fmtDelta(0)).toBe('0.0000');
  });
});

describe('ciInfo', () => {
  it('flags intervals that exclude zero', () => {
    expect(ciInfo([-0.0091, -0.0157, -0.0029])).toEqual({ text: '−0.0091 (−0.0157 to −0.0029)', clear: true });
    expect(ciInfo([-0.0057, -0.0309, 0.0197]).clear).toBe(false);
    expect(ciInfo([0.03, 0.02, 0.04]).clear).toBe(true);
  });
  it('handles missing / malformed', () => {
    expect(ciInfo(null)).toEqual({ text: '—', clear: null });
    expect(ciInfo([1, 2])).toEqual({ text: '—', clear: null });
    expect(ciInfo([1, NaN, 3]).clear).toBeNull();
  });
});

describe('model helpers', () => {
  const models = [
    { id: 'baseline', subset: 'all', logLoss: 0.69 },
    { id: 'v11', subset: 'all', logLoss: 0.61 },
    { id: 'v12', subset: 'all', logLoss: 0.6 },
    { id: 'market', subset: 'market', logLoss: 0.55 }
  ];
  it('best model ignores market-subset rows', () => {
    expect(bestModelId(models)).toBe('v12');
    expect(bestModelId([])).toBeNull();
    expect(bestModelId(undefined)).toBeNull();
    expect(bestModelId([{ id: 'a', subset: 'all', logLoss: null }])).toBeNull();
  });
  it('lookup and baseline comparison', () => {
    expect(modelById(models, 'v11').logLoss).toBe(0.61);
    expect(modelById(models, 'zzz')).toBeNull();
    expect(beatsBaseline(models[2], models[0])).toBe(true);
    expect(beatsBaseline(models[0], models[2])).toBe(false);
    expect(beatsBaseline(null, models[0])).toBe(false);
  });
});

describe('predictionStatus', () => {
  it('compares P(home) > 0.5 with the result', () => {
    expect(predictionStatus({ pV12: 0.7, homeWon: true })).toEqual({ correct: true, pick: 'home' });
    expect(predictionStatus({ pV12: 0.7, homeWon: false })).toEqual({ correct: false, pick: 'home' });
    expect(predictionStatus({ pV12: 0.3, homeWon: false })).toEqual({ correct: true, pick: 'away' });
  });
  it('is null without a prediction', () => {
    expect(predictionStatus({ pV12: null, homeWon: true })).toBeNull();
    expect(predictionStatus(null)).toBeNull();
  });
});

describe('filterBySport / subtitle / verdict', () => {
  const items = [{ sport: 'NBA' }, { sport: 'NFL' }, { sport: 'NBA' }];
  it('filters', () => {
    expect(filterBySport(items, 'NBA')).toHaveLength(2);
    expect(filterBySport(items, 'ALL')).toHaveLength(3);
    expect(filterBySport(undefined, 'NBA')).toEqual([]);
  });
  it('subtitle', () => {
    expect(datasetSubtitle({ datasetFrom: '2021-08-28', datasetTo: '2026-11-26', datasetGames: 51207 })).toBe(
      'Historical walk-forward evaluation · dataset: ESPN scoreboard results 2021-08-28 → 2026-11-26 · 51,207 games'
    );
    expect(datasetSubtitle(null)).toBe('');
  });
  it('market verdict only says "worse in every sport" when every CI is above zero', () => {
    const s = (ci) => ({ holdoutSeasons: { recorded: { v12MinusMarket: ci } } });
    expect(marketVerdict([s([0.03, 0.02, 0.04]), s([0.05, 0.04, 0.06])])).toEqual({ allWorse: true, count: 2 });
    expect(marketVerdict([s([0.03, 0.02, 0.04]), s([0.0, -0.01, 0.01])]).allWorse).toBe(false);
    expect(marketVerdict([]).allWorse).toBe(false);
  });
});

describe('research.json (real data file)', () => {
  it('has the four sports with consistent game counts', () => {
    expect(research.available).toBe(true);
    expect(research.sports.map((s) => s.sport)).toEqual(['NBA', 'NCAAB', 'NFL', 'NCAAF']);
    for (const s of research.sports) {
      expect(s.final25.games).toBe(s.full.games - Math.floor(s.full.games * 0.75));
      expect(s.holdoutSeasons.games).toBeLessThanOrEqual(s.full.games);
      expect(s.final25.games).toBeLessThanOrEqual(s.holdoutSeasons.games); // last 25% sits inside the untouched holdout
      const v12 = modelById(s.full.models, 'v12');
      const base = modelById(s.full.models, 'baseline');
      expect(beatsBaseline(v12, base)).toBe(true);
      for (const m of s.full.models) for (const k of ['accuracy', 'brier', 'logLoss']) expect(Number.isFinite(m[k])).toBe(true);
    }
  });
  it('the recent-games list is newest first and every row has a score', () => {
    const dates = research.recent.map((g) => g.date);
    expect([...dates].sort().reverse()).toEqual(dates);
    for (const g of research.recent) {
      expect(Number.isInteger(g.homeScore) && Number.isInteger(g.awayScore)).toBe(true);
      expect(g.homeWon).toBe(g.homeScore > g.awayScore);
    }
  });
});
