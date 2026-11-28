import React from 'react';
import { niceTicks } from '../lib/odds.js';

const fmtMoney = (v) => `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString()}`;

/** Monte Carlo 100-bet trajectory (p10 / p50 / p90). */
export function MonteCarloChart({ simulation, startingBankroll }) {
  const { p10, p50, p90 } = simulation;
  const width = 640, height = 240, padLeft = 58, padRight = 18, padTop = 18, padBottom = 30;
  const last = Math.max(1, p50.length - 1);

  const allVals = [...p10, ...p50, ...p90, startingBankroll];
  const lo = Math.min(...allVals);
  const hi = Math.max(...allVals);
  const minVal = Math.max(0, lo - (hi - lo) * 0.05 - (hi === lo ? 1 : 0));
  const maxVal = hi + (hi - lo) * 0.05 + (hi === lo ? 1 : 0);
  const range = Math.max(1, maxVal - minVal);

  const getX = (idx) => padLeft + (idx / last) * (width - padLeft - padRight);
  const getY = (val) => height - padBottom - ((val - minVal) / range) * (height - padTop - padBottom);
  const toPath = (arr) => arr.map((v, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(v).toFixed(1)}`).join(' ');
  const areaPath = `${toPath(p90)} ${[...p10].reverse().map((v, i) => `L ${getX(p10.length - 1 - i).toFixed(1)} ${getY(v).toFixed(1)}`).join(' ')} Z`;
  const yTicks = [minVal, (minVal + maxVal) / 2, maxVal];

  return (
    <div className="w-full overflow-hidden" data-testid="mc-chart">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto block" role="img" aria-label="Monte Carlo bankroll trajectory">
        {yTicks.map((tick, idx) => (
          <g key={idx}>
            <line x1={padLeft} y1={getY(tick)} x2={width - padRight} y2={getY(tick)} stroke="#1E293B" strokeDasharray="3 3" />
            <text x={padLeft - 8} y={getY(tick) + 4} textAnchor="end" fill="#64748B" fontSize="10" fontFamily="monospace">{fmtMoney(tick)}</text>
          </g>
        ))}
        <line x1={padLeft} y1={getY(startingBankroll)} x2={width - padRight} y2={getY(startingBankroll)} stroke="#475569" strokeWidth="1" strokeDasharray="4 4" />
        <path d={areaPath} fill="#06B6D4" fillOpacity="0.08" />
        <path d={toPath(p90)} fill="none" stroke="#10B981" strokeWidth="2" />
        <path d={toPath(p50)} fill="none" stroke="#06B6D4" strokeWidth="2.5" />
        <path d={toPath(p10)} fill="none" stroke="#F59E0B" strokeWidth="1.75" />
        {[0, 25, 50, 75, 100].filter((n) => n <= last).map((betNum) => (
          <text key={betNum} x={getX(betNum)} y={height - 8} textAnchor="middle" fill="#64748B" fontSize="10" fontFamily="monospace">Bet {betNum}</text>
        ))}
      </svg>
      <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-[#1E293B] text-xs font-mono">
        <div>
          <span className="text-slate-500 block text-[10px]">10TH PCT (DOWNSIDE)</span>
          <span className="text-amber-400 font-bold">{fmtMoney(p10[p10.length - 1])}</span>
        </div>
        <div className="text-center">
          <span className="text-slate-500 block text-[10px]">MEDIAN OUTCOME</span>
          <span className="text-cyan-400 font-bold">{fmtMoney(p50[p50.length - 1])}</span>
        </div>
        <div className="text-right">
          <span className="text-slate-500 block text-[10px]">90TH PCT (UPSIDE)</span>
          <span className="text-emerald-400 font-bold">{fmtMoney(p90[p90.length - 1])}</span>
        </div>
      </div>
    </div>
  );
}

/** Reliability curve: predicted probability vs observed frequency. */
export function CalibrationCurveChart({ bins, hoveredBin, setHoveredBin }) {
  const width = 500, height = 280, padLeft = 48, padRight = 24, padTop = 20, padBottom = 36;
  const getX = (prob) => padLeft + prob * (width - padLeft - padRight);
  const getY = (prob) => height - padBottom - prob * (height - padTop - padBottom);

  if (!bins.length) {
    return <div className="text-xs text-slate-500 font-mono py-16 text-center">No calibration bins available.</div>;
  }
  const sorted = [...bins].sort((a, b) => a.predicted - b.predicted);
  const observedPath = sorted.map((b, i) => `${i === 0 ? 'M' : 'L'} ${getX(b.predicted).toFixed(1)} ${getY(b.observed).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto block" role="img" aria-label="Calibration curve">
      {[0, 0.25, 0.5, 0.75, 1.0].map((v) => (
        <g key={v}>
          <line x1={padLeft} y1={getY(v)} x2={width - padRight} y2={getY(v)} stroke="#1E293B" strokeDasharray="3 3" />
          <line x1={getX(v)} y1={padTop} x2={getX(v)} y2={height - padBottom} stroke="#1E293B" strokeDasharray="3 3" />
          <text x={padLeft - 8} y={getY(v) + 3} textAnchor="end" fill="#64748B" fontSize="10" fontFamily="monospace">{Math.round(v * 100)}%</text>
          <text x={getX(v)} y={height - 16} textAnchor="middle" fill="#64748B" fontSize="10" fontFamily="monospace">{Math.round(v * 100)}%</text>
        </g>
      ))}
      <line x1={getX(0)} y1={getY(0)} x2={getX(1)} y2={getY(1)} stroke="#475569" strokeWidth="1.5" strokeDasharray="5 5" />
      <path d={observedPath} fill="none" stroke="#06B6D4" strokeWidth="2.5" />
      {sorted.map((b) => {
        const isHovered = hoveredBin && hoveredBin.bin === b.bin;
        return (
          <g key={b.bin} onMouseEnter={() => setHoveredBin(b)} onMouseLeave={() => setHoveredBin(null)}
             onFocus={() => setHoveredBin(b)} onBlur={() => setHoveredBin(null)} tabIndex={0} className="cursor-pointer outline-none">
            <circle cx={getX(b.predicted)} cy={getY(b.observed)} r={isHovered ? 7 : 4.5} fill={isHovered ? '#10B981' : '#06B6D4'} stroke="#0B0F17" strokeWidth="2" />
            <title>{`${b.bin}: predicted ${(b.predicted * 100).toFixed(1)}%, observed ${(b.observed * 100).toFixed(1)}%${b.sampleSize ? `, n=${b.sampleSize}` : ''}`}</title>
          </g>
        );
      })}
      <text x={(padLeft + width - padRight) / 2} y={height - 2} textAnchor="middle" fill="#94A3B8" fontSize="10" fontFamily="monospace">
        QISO Predicted Probability
      </text>
    </svg>
  );
}

/** Cumulative value line (units or dollars). Supports negative values and any scale. */
export function CumulativeChart({ points, unit = 'u', emptyText }) {
  const width = 500, height = 280, padLeft = 54, padRight = 20, padTop = 20, padBottom = 36;
  if (!points || points.length === 0) {
    return (
      <div className="flex items-center justify-center text-center text-xs text-slate-400 font-mono leading-relaxed px-6" style={{ minHeight: 240 }}>
        {emptyText || 'No data yet.'}
      </div>
    );
  }
  const vals = points.map((d) => d.value);
  const ticks = niceTicks(Math.min(0, ...vals), Math.max(0, ...vals), 4);
  const minV = ticks[0];
  const maxV = ticks[ticks.length - 1];
  const span = Math.max(1e-9, maxV - minV);
  const last = Math.max(1, points.length - 1);
  const getX = (idx) => (points.length === 1 ? (padLeft + width - padRight) / 2 : padLeft + (idx / last) * (width - padLeft - padRight));
  const getY = (val) => height - padBottom - ((val - minV) / span) * (height - padTop - padBottom);
  const label = (t) => (unit === '$' ? `${t < 0 ? '-' : ''}$${Math.abs(t)}` : `${t > 0 ? '+' : ''}${t}${unit}`);

  const linePath = points.map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(d.value).toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${getX(points.length - 1).toFixed(1)} ${getY(0).toFixed(1)} L ${getX(0).toFixed(1)} ${getY(0).toFixed(1)} Z`;
  const step = Math.ceil(points.length / 12);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto block" role="img" aria-label="Cumulative performance">
      <defs>
        <linearGradient id="unitsGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((tick) => (
        <g key={tick}>
          <line x1={padLeft} y1={getY(tick)} x2={width - padRight} y2={getY(tick)} stroke={tick === 0 ? '#475569' : '#1E293B'} strokeDasharray="3 3" />
          <text x={padLeft - 8} y={getY(tick) + 3} textAnchor="end" fill="#64748B" fontSize="10" fontFamily="monospace">{label(tick)}</text>
        </g>
      ))}
      {points.length > 1 && <path d={areaPath} fill="url(#unitsGrad)" />}
      {points.length > 1 && <path d={linePath} fill="none" stroke="#10B981" strokeWidth="2.5" />}
      {points.map((d, i) => (
        <g key={`${d.label}-${i}`}>
          <circle cx={getX(i)} cy={getY(d.value)} r="3.5" fill="#10B981" stroke="#0B0F17" strokeWidth="1.5"><title>{`${d.label}: ${label(d.value)}`}</title></circle>
          {i % step === 0 && (
            <text x={getX(i)} y={height - 14} textAnchor="middle" fill="#64748B" fontSize="10" fontFamily="monospace">{d.label}</text>
          )}
        </g>
      ))}
    </svg>
  );
}

/** Market implied probability history vs the QISO fair probability. Handles 1+ points. */
export function LineMovementChart({ history, qisoProbPct }) {
  const width = 520, height = 130, padLeft = 40, padRight = 20, padTop = 16, padBottom = 24;
  const pts = (history || []).filter((h) => Number.isFinite(h.prob));
  const vals = [...pts.map((h) => h.prob), qisoProbPct];
  const minVal = Math.min(...vals) - 2;
  const maxVal = Math.max(...vals) + 2;
  const range = Math.max(1, maxVal - minVal);
  const last = Math.max(1, pts.length - 1);
  const getX = (idx) => (pts.length <= 1 ? (padLeft + width - padRight) / 2 : padLeft + (idx / last) * (width - padLeft - padRight));
  const getY = (val) => height - padBottom - ((val - minVal) / range) * (height - padTop - padBottom);
  const linePath = pts.map((h, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(h.prob).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto block" role="img" aria-label="Line movement">
      <line x1={padLeft} y1={getY(qisoProbPct)} x2={width - padRight} y2={getY(qisoProbPct)} stroke="#10B981" strokeWidth="1.5" strokeDasharray="4 4" />
      <text x={width - padRight} y={getY(qisoProbPct) - 5} textAnchor="end" fill="#10B981" fontSize="10" fontFamily="monospace">
        QISO Model: {qisoProbPct.toFixed(1)}%
      </text>
      {pts.length > 1 && <path d={linePath} fill="none" stroke="#06B6D4" strokeWidth="2.5" />}
      {pts.map((h, i) => (
        <g key={`${h.time}-${i}`}>
          <circle cx={getX(i)} cy={getY(h.prob)} r="3.5" fill="#06B6D4" />
          <text x={getX(i)} y={getY(h.prob) + (getY(h.prob) > getY(qisoProbPct) ? -8 : 14)} textAnchor="middle" fill="#94A3B8" fontSize="9" fontFamily="monospace">{h.prob.toFixed(1)}%</text>
          <text x={getX(i)} y={height - 6} textAnchor="middle" fill="#64748B" fontSize="10" fontFamily="monospace">{h.time}</text>
        </g>
      ))}
      {pts.length === 0 && (
        <text x={width / 2} y={height / 2} textAnchor="middle" fill="#64748B" fontSize="11" fontFamily="monospace">No market history</text>
      )}
    </svg>
  );
}
