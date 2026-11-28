import { describe, it, expect } from 'vitest';
import {
  americanToDecimal, decimalToAmerican, americanToImpliedProb, formatAmerican, formatSigned,
  noVigTwoWay, evAndKelly, kalshiFee, combineLegs, runMonteCarloSimulation, niceTicks, isValidAmerican
} from './odds.js';

describe('odds conversion', () => {
  it('american -> decimal', () => {
    expect(americanToDecimal(100)).toBeCloseTo(2.0, 6);
    expect(americanToDecimal(150)).toBeCloseTo(2.5, 6);
    expect(americanToDecimal(-110)).toBeCloseTo(1.90909, 4);
    expect(americanToDecimal('-200')).toBeCloseTo(1.5, 6);
  });
  it('invalid american falls back instead of returning NaN', () => {
    for (const bad of [0, 50, -50, NaN, '', 'abc', null, undefined, Infinity]) {
      const d = americanToDecimal(bad);
      expect(Number.isFinite(d)).toBe(true);
      expect(d).toBeCloseTo(1.91, 6);
      expect(isValidAmerican(bad)).toBe(false);
    }
  });
  it('decimal -> american round trips', () => {
    for (const a of [-1000, -250, -110, 100, 118, 250, 900]) {
      expect(decimalToAmerican(americanToDecimal(a))).toBe(a);
    }
    expect(decimalToAmerican(1)).toBe(-110);
    expect(decimalToAmerican(NaN)).toBe(-110);
  });
  it('implied probability', () => {
    expect(americanToImpliedProb(100)).toBeCloseTo(0.5, 6);
    expect(americanToImpliedProb(-200)).toBeCloseTo(2 / 3, 6);
    expect(americanToImpliedProb(300)).toBeCloseTo(0.25, 6);
    expect(americanToImpliedProb(0)).toBe(0.5);
  });
  it('formatting', () => {
    expect(formatAmerican(118)).toBe('+118');
    expect(formatAmerican(-108)).toBe('-108');
    expect(formatAmerican(NaN)).toBe('—');
    expect(formatAmerican(null)).toBe('—');
    expect(formatSigned(3.14159)).toBe('+3.1%');
    expect(formatSigned(-0.04)).toBe('-0.0%');
    expect(formatSigned(undefined)).toBe('—');
  });
  it('no-vig removes the hold', () => {
    const [a, b] = noVigTwoWay(-110, -110);
    expect(a).toBeCloseTo(0.5, 6);
    expect(a + b).toBeCloseTo(1, 9);
    const [c, d] = noVigTwoWay(-150, 130);
    expect(c + d).toBeCloseTo(1, 9);
    expect(c).toBeGreaterThan(0.5);
  });
});

describe('EV and Kelly', () => {
  it('coin flip at +100 with 55% true prob', () => {
    const r = evAndKelly({ p: 0.55, dec: 2, bankroll: 1000, fraction: 1 });
    expect(r.edge).toBeCloseTo(0.05, 9);
    expect(r.ev).toBeCloseTo(0.1, 9);
    expect(r.fullKelly).toBeCloseTo(0.1, 9);
    expect(r.stake).toBeCloseTo(100, 6);
    expect(r.expectedProfit).toBeCloseTo(10, 6);
  });
  it('fractional kelly scales stake', () => {
    const full = evAndKelly({ p: 0.6, dec: 2, bankroll: 1000, fraction: 1 });
    const quarter = evAndKelly({ p: 0.6, dec: 2, bankroll: 1000, fraction: 0.25 });
    expect(quarter.stake).toBeCloseTo(full.stake / 4, 6);
  });
  it('negative EV stakes nothing', () => {
    const r = evAndKelly({ p: 0.4, dec: 2, bankroll: 1000, fraction: 1 });
    expect(r.ev).toBeLessThan(0);
    expect(r.stake).toBe(0);
    expect(r.fullKelly).toBe(0);
  });
  it('caps stake at 25% of bankroll and flags it', () => {
    const r = evAndKelly({ p: 0.95, dec: 3, bankroll: 1000, fraction: 1 });
    expect(r.stakePct).toBe(0.25);
    expect(r.capped).toBe(true);
  });
  it('is NaN-safe on bad inputs', () => {
    const r = evAndKelly({ p: NaN, dec: NaN, bankroll: NaN, fraction: 0.25 });
    for (const v of Object.values(r)) if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
    expect(r.stake).toBe(0);
  });
});

describe('Kalshi fee and parlay', () => {
  it('matches the ledger fee: 10 contracts @ 0.19 = $0.11', () => {
    expect(kalshiFee(10, 0.19)).toBe(0.11);
    expect(kalshiFee(10, 0.62)).toBe(0.17);
    expect(kalshiFee(10, 0)).toBe(0);
    expect(kalshiFee(10, 1)).toBe(0);
  });
  it('combines independent legs', () => {
    const r = combineLegs([{ prob: 0.5, dec: 2 }, { prob: 0.5, dec: 2 }, { prob: NaN, dec: 3 }]);
    expect(r.count).toBe(2);
    expect(r.jointProb).toBeCloseTo(0.25, 9);
    expect(r.decimal).toBeCloseTo(4, 9);
  });
});

describe('Monte Carlo', () => {
  it('runs (regression: undefined aVal comparator) and returns ordered, deterministic bands', () => {
    const a = runMonteCarloSimulation(10000, 0.55, 2.0, 0.25, 100, 250);
    const b = runMonteCarloSimulation(10000, 0.55, 2.0, 0.25, 100, 250);
    expect(a).toEqual(b);
    expect(a.p50).toHaveLength(101);
    for (let i = 0; i <= 100; i++) {
      expect(a.p10[i]).toBeLessThanOrEqual(a.p50[i]);
      expect(a.p50[i]).toBeLessThanOrEqual(a.p90[i]);
      expect(Number.isFinite(a.p50[i])).toBe(true);
    }
    expect(a.p50[0]).toBe(10000);
    expect(a.p50[100]).toBeGreaterThan(10000); // +EV grows
  });
  it('negative EV stays flat (no stake) and zero bankroll is safe', () => {
    const n = runMonteCarloSimulation(5000, 0.3, 2.0, 0.5);
    expect(n.betFraction).toBe(0);
    expect(n.p50[100]).toBe(5000);
    const z = runMonteCarloSimulation(0, 0.6, 2, 0.5);
    expect(z.p90[100]).toBe(0);
  });
});

describe('niceTicks', () => {
  it('covers range', () => {
    const t = niceTicks(-3, 47);
    expect(t[0]).toBeLessThanOrEqual(-3);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(47);
    expect(niceTicks(5, 5)).toHaveLength(3);
  });
});
