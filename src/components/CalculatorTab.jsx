import React, { useMemo } from 'react';
import { Sliders } from 'lucide-react';
import {
  americanToDecimal, decimalToAmerican, isValidAmerican, evAndKelly, clamp, runMonteCarloSimulation, formatSigned, KELLY_CAP
} from '../lib/odds.js';
import { MonteCarloChart } from './charts.jsx';

const KELLY_OPTIONS = [
  { label: 'Quarter Kelly', sub: '0.25x (Conservative)', val: 0.25 },
  { label: 'Half Kelly', sub: '0.50x (Balanced)', val: 0.5 },
  { label: 'Full Kelly', sub: '1.00x (Aggressive)', val: 1.0 }
];

export default function CalculatorTab({ calc }) {
  const {
    bankroll, setBankroll, trueProbPct, setTrueProbPct, oddsFormat, setOddsFormat,
    americanOddsInput, setAmericanOddsInput, decimalOddsInput, setDecimalOddsInput,
    kellyFraction, setKellyFraction, simMatchupLabel
  } = calc;

  // Keep the two odds inputs in sync (only when the typed value is a usable price).
  const handleAmericanChange = (val) => {
    setAmericanOddsInput(val);
    if (isValidAmerican(val)) setDecimalOddsInput(Number(americanToDecimal(Number(val)).toFixed(2)));
  };
  const handleDecimalChange = (val) => {
    setDecimalOddsInput(val);
    const n = Number(val);
    if (val !== '' && Number.isFinite(n) && n > 1) setAmericanOddsInput(decimalToAmerican(n));
  };

  const m = useMemo(() => {
    const oddsOk = oddsFormat === 'american' ? isValidAmerican(americanOddsInput) : Number(decimalOddsInput) > 1;
    const dec = oddsFormat === 'american' ? americanToDecimal(americanOddsInput) : (Number(decimalOddsInput) > 1 ? Number(decimalOddsInput) : 1.91);
    const probRaw = Number(trueProbPct);
    const probOk = trueProbPct !== '' && Number.isFinite(probRaw);
    const p = clamp(probOk ? probRaw / 100 : 0.5, 0.01, 0.99);
    const bk = Number(bankroll);
    const bankrollOk = Number.isFinite(bk) && bk > 0;

    const k = evAndKelly({ p, dec, bankroll: bankrollOk ? bk : 0, fraction: kellyFraction });
    const simulation = bankrollOk ? runMonteCarloSimulation(bk, p, dec, kellyFraction, 100, 250) : null;
    return { ...k, oddsOk, probOk, bankrollOk, simulation, bk: bankrollOk ? bk : 0 };
  }, [bankroll, trueProbPct, oddsFormat, americanOddsInput, decimalOddsInput, kellyFraction]);

  const edgePct = m.edge * 100;
  const evPct = m.ev * 100;

  return (
    <div className="space-y-6">
      <div className="bg-[#121826] border border-[#1E293B] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-xs font-mono uppercase tracking-wider text-emerald-400">Probability Modeling &amp; Risk Assessment</span>
          <h2 className="text-lg font-semibold text-white mt-0.5">QISO Expected Value &amp; Fractional Kelly Position Sizer</h2>
        </div>
        <div className="px-3 py-1.5 rounded-lg bg-[#0B0F17] border border-[#1E293B] text-xs font-mono text-slate-300">
          Active Model Target: <span className="text-cyan-400">{simMatchupLabel}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-[#121826] border border-[#1E293B] rounded-xl p-5 space-y-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white border-b border-[#1E293B] pb-3">
            <Sliders className="w-4 h-4 text-cyan-400" />
            <span>Simulation Parameters</span>
          </div>

          <div>
            <label htmlFor="bankroll" className="block text-xs font-mono uppercase text-slate-400 mb-1.5">Total Bankroll ($)</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 font-mono">$</span>
              <input id="bankroll" type="number" min="1" step="100" value={bankroll}
                     onChange={(e) => setBankroll(e.target.value === '' ? '' : Number(e.target.value))}
                     className="w-full bg-[#0B0F17] border border-[#1E293B] focus:border-cyan-500 rounded-lg pl-7 pr-3 py-2.5 text-sm font-mono text-white outline-none" />
            </div>
            {!m.bankrollOk && <p className="text-[11px] font-mono text-amber-400 mt-1.5">Enter a bankroll above $0 to size a stake and run the simulation.</p>}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="trueProb" className="text-xs font-mono uppercase text-cyan-400">QISO True Win Probability (%)</label>
              <div className="flex items-center gap-1">
                <input id="trueProb" type="number" min="1" max="99" step="0.1" value={trueProbPct}
                       onChange={(e) => setTrueProbPct(e.target.value === '' ? '' : Number(e.target.value))}
                       className="w-20 bg-[#0B0F17] border border-[#1E293B] focus:border-cyan-500 rounded px-2 py-1 text-right text-sm font-mono text-cyan-300 outline-none" />
                <span className="text-xs font-mono text-slate-400">%</span>
              </div>
            </div>
            <input type="range" min="1" max="99" step="0.5" value={clamp(Number(trueProbPct) || 50, 1, 99)}
                   onChange={(e) => setTrueProbPct(Number(e.target.value))} aria-label="True win probability"
                   className="w-full accent-cyan-400 cursor-pointer" />
            <div className="flex justify-between text-[10px] font-mono text-slate-500 mt-1">
              <span>1% (Longshot)</span><span>50% (Coinflip)</span><span>99% (Heavy Fav)</span>
            </div>
            {!m.probOk && <p className="text-[11px] font-mono text-amber-400 mt-1.5">Enter a probability; using 50% meanwhile.</p>}
            {m.probOk && (Number(trueProbPct) < 1 || Number(trueProbPct) > 99) && (
              <p className="text-[11px] font-mono text-amber-400 mt-1.5">Probability is clamped to 1–99% for the maths.</p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="odds" className="text-xs font-mono uppercase text-slate-400">Market Offered Odds</label>
              <div className="flex rounded-md bg-[#0B0F17] p-0.5 border border-[#1E293B]">
                {['american', 'decimal'].map((f) => (
                  <button key={f} type="button" onClick={() => setOddsFormat(f)}
                          className={`px-2 py-0.5 text-[11px] font-mono rounded cursor-pointer capitalize ${oddsFormat === f ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400'}`}>
                    {f}
                  </button>
                ))}
              </div>
            </div>
            {oddsFormat === 'american' ? (
              <input id="odds" type="number" step="1" value={americanOddsInput} onChange={(e) => handleAmericanChange(e.target.value)}
                     placeholder="e.g. -110 or +145"
                     className="w-full bg-[#0B0F17] border border-[#1E293B] focus:border-cyan-500 rounded-lg px-3 py-2.5 text-sm font-mono text-white outline-none" />
            ) : (
              <input id="odds" type="number" step="0.01" min="1.01" value={decimalOddsInput} onChange={(e) => handleDecimalChange(e.target.value)}
                     placeholder="e.g. 1.91 or 2.45"
                     className="w-full bg-[#0B0F17] border border-[#1E293B] focus:border-cyan-500 rounded-lg px-3 py-2.5 text-sm font-mono text-white outline-none" />
            )}
            {!m.oddsOk && (
              <p className="text-[11px] font-mono text-amber-400 mt-1.5">
                {oddsFormat === 'american' ? 'American odds must be −100 or lower, or +100 or higher.' : 'Decimal odds must be above 1.00.'} Using 1.91 meanwhile.
              </p>
            )}
            <div className="text-[11px] font-mono text-slate-500 mt-1.5 flex justify-between">
              <span>Implied Break-Even: {(m.impliedProb * 100).toFixed(2)}%</span>
              <span>Decimal Equiv: {m.dec.toFixed(2)}x</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-mono uppercase text-slate-400 mb-1.5">Kelly Criterion Risk Multiplier</label>
            <div className="grid grid-cols-3 gap-2">
              {KELLY_OPTIONS.map((opt) => (
                <button key={opt.val} type="button" onClick={() => setKellyFraction(opt.val)}
                        className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                          kellyFraction === opt.val ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-[#0B0F17] border-[#1E293B] text-slate-400 hover:border-slate-600'
                        }`}>
                  <div className="text-xs font-semibold">{opt.label}</div>
                  <div className="text-[10px] font-mono opacity-75 mt-0.5">{opt.sub}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-[#121826] border border-[#1E293B] rounded-xl p-3.5">
              <div className="text-[11px] font-mono text-slate-400">MARKET IMPLIED</div>
              <div className="text-lg sm:text-xl font-mono font-bold text-slate-200 mt-1">{(m.impliedProb * 100).toFixed(1)}%</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Break-even prob</div>
            </div>
            <div className="bg-[#121826] border border-[#1E293B] rounded-xl p-3.5">
              <div className="text-[11px] font-mono text-slate-400">PROBABILITY EDGE</div>
              <div className={`text-lg sm:text-xl font-mono font-bold mt-1 ${edgePct >= 0 ? 'text-cyan-400' : 'text-rose-400'}`}>{formatSigned(edgePct, 2)}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">QISO vs Market</div>
            </div>
            <div className="bg-[#121826] border border-[#1E293B] rounded-xl p-3.5">
              <div className="text-[11px] font-mono text-slate-400">EXPECTED VALUE</div>
              <div className={`text-lg sm:text-xl font-mono font-bold mt-1 ${evPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{formatSigned(evPct, 2)}</div>
              <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                {m.expectedProfit >= 0 ? '+' : '-'}${Math.abs(m.expectedProfit).toFixed(2)} / bet
              </div>
            </div>
            <div className="bg-[#121826] border border-[#1E293B] rounded-xl p-3.5">
              <div className="text-[11px] font-mono text-slate-400">KELLY WAGER</div>
              <div className="text-lg sm:text-xl font-mono font-bold text-white mt-1">${m.stake.toFixed(0)}</div>
              <div className="text-[11px] font-mono text-emerald-400 mt-0.5">
                {(m.stakePct * 100).toFixed(2)}% of roll{m.capped ? ` (capped ${KELLY_CAP * 100}%)` : ''}
              </div>
            </div>
          </div>

          {m.ev <= 0 && (
            <div className="text-xs font-mono text-rose-300 bg-rose-500/5 border border-rose-500/20 rounded-lg px-3 py-2">
              Negative expected value at these inputs: Kelly says stake $0. The simulation below therefore stays flat.
            </div>
          )}

          <div className="bg-[#121826] border border-[#1E293B] rounded-xl p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-semibold text-white">QISO 100-Bet Monte Carlo Bankroll Trajectory (250 Trials)</h3>
                <p className="text-xs text-slate-400">Projected bankroll growth &amp; variance bands under selected Kelly fraction (assumes QISO probability is exactly right)</p>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-mono">
                <span className="flex items-center gap-1 text-emerald-400"><span className="w-2.5 h-0.5 bg-emerald-400 inline-block"></span> 90th Pct</span>
                <span className="flex items-center gap-1 text-cyan-400"><span className="w-2.5 h-0.5 bg-cyan-400 inline-block"></span> Median</span>
                <span className="flex items-center gap-1 text-amber-400"><span className="w-2.5 h-0.5 bg-amber-400 inline-block"></span> 10th Pct</span>
              </div>
            </div>
            {m.simulation ? (
              <MonteCarloChart simulation={m.simulation} startingBankroll={m.bk} />
            ) : (
              <div className="text-xs font-mono text-slate-500 text-center py-16">Enter a bankroll to run the simulation.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
