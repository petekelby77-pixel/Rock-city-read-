import React, { useMemo, useState } from 'react';
import { combineLegs, decimalToAmerican, formatAmerican, formatSigned } from '../lib/odds.js';
import { Badge, EmptyState } from './ui.jsx';

const money = (x) => `$${x.toLocaleString(undefined, { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;

export default function ParlayTab({ data }) {
  const [stake, setStake] = useState(25);
  const parlay = data.parlay;

  const s = useMemo(() => {
    if (!parlay) return null;
    const legs = parlay.legs.map((l) => ({
      ...l,
      edgePP: l.modelProb != null && l.decimal > 1 ? l.modelProb - 100 / l.decimal : null
    }));
    const c = combineLegs(legs.map((l) => ({ prob: (l.modelProb ?? NaN) / 100, dec: l.decimal })));
    const st = Number(stake) > 0 ? Number(stake) : 0;
    const payout = st * c.decimal;
    return {
      legs, count: c.count, jointProb: c.jointProb, decimal: c.decimal, american: decimalToAmerican(c.decimal),
      st, payout, profit: payout - st, ev: c.jointProb * c.decimal - 1,
      impliedJoint: c.decimal > 0 ? 1 / c.decimal : 0,
      weakest: legs.filter((l) => l.edgePP != null).sort((a, b) => a.edgePP - b.edgePP).slice(0, 3).map((l) => l.leg)
    };
  }, [parlay, stake]);

  if (!parlay || !s) {
    return (
      <EmptyState>
        No parlay card in this dataset. Switch the source to <span className="text-cyan-300">REAL</span> to load the 16-leg card from the QISO workspace.
      </EmptyState>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-[#121826] border border-[#1E293B] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <span className="text-xs font-mono uppercase tracking-wider text-emerald-400">Weekend Parlay · Kalshi prices · QISO v12 probabilities</span>
          <h2 className="text-lg font-semibold text-white mt-0.5">{s.count}-Leg Card Calculator</h2>
          <p className="text-xs text-slate-400 mt-1">Source file {parlay.file}{parlay.pulled ? ` · prices pulled ${parlay.pulled}` : ''}. Research only; this app never places bets.</p>
        </div>
        <label className="flex items-center gap-2 text-xs font-mono text-slate-400">
          STAKE $
          <input type="number" min="1" step="5" value={stake} onChange={(e) => setStake(e.target.value === '' ? '' : Number(e.target.value))}
                 className="w-24 bg-[#0B0F17] border border-[#1E293B] focus:border-cyan-500 rounded px-2 py-1.5 text-right text-sm text-white outline-none" />
        </label>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3" data-testid="parlay-summary">
        {[
          { l: 'COMBINED ODDS', v: formatAmerican(s.american), n: `${s.decimal.toFixed(2)}x decimal` },
          { l: 'PAYOUT IF ALL HIT', v: money(s.payout), n: `profit ${money(s.profit)}`, tone: 'text-emerald-400' },
          { l: 'PRICE-IMPLIED HIT %', v: `${(s.impliedJoint * 100).toFixed(2)}%`, n: 'from the odds (≈ 1 / decimal)' },
          { l: 'QISO JOINT HIT %', v: `${(s.jointProb * 100).toFixed(2)}%`, n: 'product of leg probs; assumes independence', tone: 'text-cyan-300' },
          { l: 'EXPECTED VALUE', v: formatSigned(s.ev * 100, 1), n: `${s.ev * s.st >= 0 ? '+' : '-'}${money(Math.abs(s.ev * s.st))} on ${money(s.st)}`, tone: s.ev >= 0 ? 'text-emerald-400' : 'text-rose-400' }
        ].map((k) => (
          <div key={k.l} className="bg-[#121826] border border-[#1E293B] rounded-xl p-3.5">
            <div className="text-[11px] font-mono text-slate-400">{k.l}</div>
            <div className={`text-lg sm:text-xl font-mono font-bold mt-1 ${k.tone || 'text-white'}`}>{k.v}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">{k.n}</div>
          </div>
        ))}
      </div>

      <div className="text-xs text-amber-200/90 bg-amber-500/5 border border-amber-500/20 rounded-lg px-3 py-2 leading-relaxed">
        Caveats: the joint probability multiplies leg probabilities, which ignores correlation between legs and teaser pushes (push chance is shown per leg).
        Legs marked <b>EST</b> are interpolated between listed Kalshi lines, not a contract you can buy as-is. QISO inputs are scores/Elo/form/rest only. A large positive EV here mostly means QISO is more bullish than Kalshi on every leg; in the v12 hold-out, QISO still trailed the closing market on log loss (e.g. NCAAB 0.5618 vs 0.5140 on the market subset), so treat the EV as an upper bound, not a proven edge.
      </div>

      <div className="bg-[#121826] border border-[#1E293B] rounded-xl p-4 overflow-x-auto">
        <table className="w-full text-xs font-mono" data-testid="parlay-table">
          <thead>
            <tr className="text-left text-slate-500 border-b border-[#1E293B]">
              {['#', 'WHEN', 'SPORT', 'PICK', 'GAME', 'ODDS', 'DEC', 'QISO %', 'PRICE %', 'EDGE', 'PUSH %'].map((h) => (
                <th key={h} className="py-2 pr-3 font-normal whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.legs.map((l) => (
              <tr key={l.leg} className="border-b border-[#1E293B]/60 text-slate-300 align-top">
                <td className="py-1.5 pr-3 text-slate-500">{l.leg}</td>
                <td className="py-1.5 pr-3 whitespace-nowrap text-slate-400">{l.time}</td>
                <td className="py-1.5 pr-3 text-cyan-400">{l.sport}</td>
                <td className="py-1.5 pr-3 text-white font-semibold">
                  {l.pick}
                  <div className="text-[10px] text-slate-500 font-normal">{l.betType}</div>
                </td>
                <td className="py-1.5 pr-3 text-slate-400">{l.game}</td>
                <td className="py-1.5 pr-3 whitespace-nowrap">
                  {l.american.replace(/^est\.\s*/, '')} {l.estimated && <Badge tone="amber">EST</Badge>}
                </td>
                <td className="py-1.5 pr-3">{l.decimal?.toFixed(3)}</td>
                <td className="py-1.5 pr-3 text-cyan-300">{l.modelProb?.toFixed(1) ?? '—'}</td>
                <td className="py-1.5 pr-3">{l.marketProb?.toFixed(1) ?? '—'}</td>
                <td className={`py-1.5 pr-3 ${l.edgePP == null ? '' : l.edgePP >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {l.edgePP == null ? '—' : formatSigned(l.edgePP, 1, 'pp')}
                  {s.weakest.includes(l.leg) && <span className="ml-1 text-[9px] text-amber-400">WEAK</span>}
                </td>
                <td className="py-1.5">{l.pushProb?.toFixed(1) ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[11px] text-slate-500 mt-3">EDGE = QISO % minus the break-even % implied by the leg's decimal odds. WEAK flags the three lowest edges.</p>
      </div>
    </div>
  );
}
