import React from 'react';

export const TONE = {
  emerald: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30',
  cyan: 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/30',
  amber: 'bg-amber-500/10 text-amber-400 border border-amber-500/30',
  rose: 'bg-rose-500/10 text-rose-400 border border-rose-500/30',
  slate: 'bg-slate-800 text-slate-300 border border-slate-700'
};
export const VALUE_TONE = { emerald: 'text-emerald-400', rose: 'text-rose-400', cyan: 'text-cyan-400', amber: 'text-amber-400' };
export const ACCENT_TEXT = { cyan: 'text-cyan-400', emerald: 'text-emerald-400', amber: 'text-amber-400' };

export function Badge({ tone = 'slate', children, className = '' }) {
  return (
    <span className={`px-2 py-0.5 rounded text-[10px] font-mono ${TONE[tone] || TONE.slate} ${className}`}>{children}</span>
  );
}

export function Panel({ children, className = '' }) {
  return <div className={`bg-[#121826] border border-[#1E293B] rounded-xl ${className}`}>{children}</div>;
}

export function EmptyState({ children }) {
  return (
    <div className="border border-dashed border-[#1E293B] rounded-xl p-8 text-center text-sm text-slate-400 font-mono">{children}</div>
  );
}
