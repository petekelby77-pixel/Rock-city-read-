import React, { useEffect } from 'react';
import { X, Calculator } from 'lucide-react';
import { formatAmerican } from '../lib/odds.js';
import { LineMovementChart } from './charts.jsx';

export default function MatchupModal({ matchup, onClose, onSend }) {
  // Close on Escape and lock background scroll while open.
  const isOpen = Boolean(matchup);
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [isOpen, onClose]);

  if (!matchup) return null;
  const m = matchup;
  const ps = m.projectedScore;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose} role="dialog" aria-modal="true">
      <div className="rcr-modal-scroll bg-[#121826] border border-[#1E293B] rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#1E293B]">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">{m.sport} QISO DEEP DIVE</span>
              <span className="text-xs font-mono text-slate-400">{m.time}</span>
            </div>
            <h3 className="text-xl font-bold text-white mt-1.5">{m.away} @ {m.home}</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Recommended Position:{' '}
              <span className="text-cyan-300 font-mono font-semibold">{m.pickSide} ({formatAmerican(m.americanOdds)})</span>
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg bg-[#0B0F17] text-slate-400 hover:text-white border border-[#1E293B] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {ps && (
          <div className="mt-5">
            <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400 mb-2.5">QISO Mean Score Projection</h4>
            <div className="grid grid-cols-3 gap-3 bg-[#0B0F17] border border-[#1E293B] rounded-xl p-4 text-center">
              <div>
                <div className="text-xs text-slate-400">{m.away}</div>
                <div className="text-2xl font-mono font-bold text-white mt-1">{ps.away}</div>
              </div>
              <div className="border-x border-[#1E293B]">
                <div className="text-xs text-cyan-400">Projected Total</div>
                <div className="text-2xl font-mono font-bold text-cyan-300 mt-1">{ps.total}</div>
              </div>
              <div>
                <div className="text-xs text-slate-400">{m.home}</div>
                <div className="text-2xl font-mono font-bold text-white mt-1">{ps.home}</div>
              </div>
            </div>
          </div>
        )}

        <div className="mt-5">
          {m.drivers ? (
            <>
              <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400 mb-2.5">QISO Key Statistical Drivers (Probability Attribution)</h4>
              <div className="space-y-2">
                {m.drivers.map((drv) => (
                  <div key={drv.label} className="flex items-center justify-between bg-[#0B0F17] border border-[#1E293B] rounded-lg px-3.5 py-2.5 text-xs">
                    <span className="text-slate-200">{drv.label}</span>
                    <span className={`font-mono font-bold ${drv.positive ? 'text-emerald-400' : 'text-rose-400'}`}>{drv.impact}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400 mb-2.5">Kalshi Contract &amp; Paper Decision</h4>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 bg-[#0B0F17] border border-[#1E293B] rounded-xl p-4 text-xs font-mono">
                {[
                  ['Ticker', m.ticker || '—'],
                  ['YES ask', m.askPrice != null ? `$${m.askPrice.toFixed(2)}` : '—'],
                  ['Fee / contract', m.feePerContract != null ? `$${m.feePerContract.toFixed(3)}` : '—'],
                  ['All-in cost / contract', m.effectivePrice != null ? `$${m.effectivePrice.toFixed(3)}` : '—'],
                  ['Paper contracts', m.contracts ?? '—'],
                  ['After-fee edge', m.edgePP != null ? `${m.edgePP >= 0 ? '+' : ''}${m.edgePP.toFixed(1)}pp` : '—'],
                  ['Decision', m.traded ? 'PAPER BUY (open)' : 'NO TRADE'],
                  ['Settlement', m.settlement ? `home ${m.settlement.homeWon ? 'won' : 'lost'}${m.settlement.pnl != null ? `, P&L $${m.settlement.pnl.toFixed(2)}` : ''}` : 'pending']
                ].map(([k, v]) => (
                  <div key={k} className="min-w-0">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="text-slate-200 break-words">{v}</dd>
                  </div>
                ))}
              </dl>
              {m.inputNote && <p className="text-[11px] text-amber-300/80 mt-2">{m.inputNote} Per-feature attribution is not exported by QISO v11.</p>}
            </>
          )}
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400">Market Implied Probability Movement vs. QISO Fair Line</h4>
            <span className="text-xs font-mono text-cyan-400">QISO Fair: {(m.qisoWinProb * 100).toFixed(1)}%</span>
          </div>
          <div className="bg-[#0B0F17] border border-[#1E293B] rounded-xl p-4">
            <LineMovementChart history={m.lineHistory} qisoProbPct={m.qisoWinProb * 100} />
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-[#1E293B] flex items-center justify-end gap-3">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer">Close</button>
          <button onClick={(e) => onSend(m, e)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-mono font-bold bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition-all cursor-pointer">
            <Calculator className="w-4 h-4" />
            <span>Load into QISO EV &amp; Kelly Simulator</span>
          </button>
        </div>
      </div>
    </div>
  );
}
