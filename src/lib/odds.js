// Odds, probability, Kelly and Monte Carlo utilities.
// Pure functions, no React - covered by src/lib/odds.test.js.

export const DEFAULT_DECIMAL = 1.91; // fallback for unusable input (~ -110)
export const KELLY_CAP = 0.25; // never stake more than 25% of bankroll

const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** True when `american` is a valid American price: finite and |x| >= 100. */
export const isValidAmerican = (american) => {
  if (american === '' || american === null || american === undefined) return false;
  const n = Number(american);
  return isNum(n) && Math.abs(n) >= 100;
};

/** Convert American odds to decimal odds. Invalid input falls back to 1.91. */
export const americanToDecimal = (american) => {
  if (!isValidAmerican(american)) return DEFAULT_DECIMAL;
  const n = Number(american);
  return n > 0 ? 1 + n / 100 : 1 + 100 / Math.abs(n);
};

/** Convert decimal odds to American odds. Invalid input (<= 1) falls back to -110. */
export const decimalToAmerican = (decimal) => {
  const d = Number(decimal);
  if (!isNum(d) || d <= 1) return -110;
  if (d >= 2) return Math.round((d - 1) * 100);
  return Math.round(-100 / (d - 1));
};

/** Raw implied probability (0..1) of American odds. Invalid input -> 0.5. */
export const americanToImpliedProb = (american) => {
  if (!isValidAmerican(american)) return 0.5;
  const n = Number(american);
  return n > 0 ? 100 / (n + 100) : Math.abs(n) / (Math.abs(n) + 100);
};

/** Format American odds with an explicit '+'; non-numbers render as an em dash. */
export const formatAmerican = (odds) => {
  if (odds === null || odds === undefined || odds === '') return '—';
  const n = Number(odds);
  if (!isNum(n)) return '—';
  return n > 0 ? `+${Math.round(n)}` : `${Math.round(n)}`;
};

/** Signed percent string, e.g. 3.14159 -> "+3.1%". Non-finite -> "—". */
export const formatSigned = (x, digits = 1, suffix = '%') => {
  if (!isNum(x)) return '—';
  return `${x >= 0 ? '+' : '-'}${Math.abs(x).toFixed(digits)}${suffix}`;
};

/** Remove the vig from a two-way market (proportional method). Returns [pA, pB]. */
export const noVigTwoWay = (americanA, americanB) => {
  const a = americanToImpliedProb(americanA);
  const b = americanToImpliedProb(americanB);
  const total = a + b;
  return total > 0 ? [a / total, b / total] : [0.5, 0.5];
};

/** Edge, EV and Kelly maths for one bet. p = true win prob (0..1), dec = decimal odds. */
export const evAndKelly = ({ p, dec, bankroll = 0, fraction = 0.25, cap = KELLY_CAP }) => {
  const pp = clamp(isNum(p) ? p : 0.5, 0.0001, 0.9999);
  const d = isNum(dec) && dec > 1 ? dec : DEFAULT_DECIMAL;
  const b = d - 1;
  const q = 1 - pp;
  const impliedProb = 1 / d;
  const edge = pp - impliedProb; // fractional
  const ev = pp * b - q; // per $1 staked
  const fullKelly = b > 0 ? Math.max(0, (b * pp - q) / b) : 0;
  const uncapped = fullKelly * fraction;
  const stakePct = Math.min(cap, uncapped);
  const bk = isNum(bankroll) && bankroll > 0 ? bankroll : 0;
  const stake = bk * stakePct;
  return {
    p: pp,
    dec: d,
    impliedProb,
    edge,
    ev,
    fullKelly,
    stakePct,
    capped: uncapped > cap,
    stake,
    expectedProfit: stake * ev
  };
};

/** Kalshi taker fee for C contracts at price P (0..1): ceil_to_cent(0.07*C*P*(1-P)). */
export const kalshiFee = (contracts, price) => {
  if (!isNum(contracts) || !isNum(price) || contracts <= 0 || price <= 0 || price >= 1) return 0;
  const raw = 0.07 * contracts * price * (1 - price);
  return Math.ceil(Math.round(raw * 1e6) / 1e4) / 100; // guard float noise before ceil
};

/** Combine independent legs: joint probability and decimal odds (correlation ignored). */
export const combineLegs = (legs) => {
  const valid = legs.filter((l) => isNum(l.prob) && isNum(l.dec) && l.dec > 1);
  return {
    count: valid.length,
    jointProb: valid.reduce((a, l) => a * l.prob, 1),
    decimal: valid.reduce((a, l) => a * l.dec, 1)
  };
};

/** Small, fast seeded PRNG (mulberry32): returns a () => [0,1) generator. */
export const mulberry32 = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Value at quantile `q` (0..1) of an ascending-sorted array. Index is always in range. */
export const quantileSorted = (sorted, q) => {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * q)))];
};

/**
 * Seeded Monte Carlo of a bankroll under fractional Kelly. Deterministic per parameter set.
 * Returns p10/p50/p90 trajectories (length numBets+1) plus the bet fraction used.
 */
export const runMonteCarloSimulation = (
  bankroll,
  trueProb,
  decimalOdds,
  kellyFraction,
  numBets = 100,
  trials = 250
) => {
  const { stakePct, p, dec } = evAndKelly({ p: trueProb, dec: decimalOdds, bankroll, fraction: kellyFraction });
  const b = dec - 1;
  const start = isNum(bankroll) && bankroll > 0 ? bankroll : 0;
  const rand = mulberry32(Math.round(p * 1e4) * 7919 + Math.round(dec * 100) * 104729 + Math.round(kellyFraction * 1000));

  const steps = Array.from({ length: numBets + 1 }, () => []);
  for (let t = 0; t < trials; t++) {
    let cur = start;
    steps[0].push(cur);
    for (let i = 1; i <= numBets; i++) {
      const stake = cur * stakePct;
      cur += rand() < p ? stake * b : -stake;
      steps[i].push(Math.max(0, cur));
    }
  }

  const p10 = [];
  const p50 = [];
  const p90 = [];
  for (let i = 0; i <= numBets; i++) {
    const sorted = [...steps[i]].sort((x, y) => x - y); // fixed: original used undefined `aVal`
    p10.push(quantileSorted(sorted, 0.1));
    p50.push(quantileSorted(sorted, 0.5));
    p90.push(quantileSorted(sorted, 0.9));
  }
  return { p10, p50, p90, betFraction: stakePct };
};

/** "Nice" axis ticks covering [min, max] (about `count` ticks). */
export const niceTicks = (min, max, count = 4) => {
  if (!isNum(min) || !isNum(max)) return [0, 1];
  if (min === max) return [min - 1, min, min + 1];
  const span = max - min;
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  const start = Math.floor(min / step) * step;
  const out = [];
  for (let v = start; ; v += step) {
    out.push(Math.round(v / step) * step);
    if (v >= max - 1e-9 * step) break;
  }
  return out;
};
