import React, { useState } from 'react';
import { CalibrationCurveChart, CumulativeChart } from './charts.jsx';
import { Badge, VALUE_TONE } from './ui.jsx';

const f3 = (x) => (typeof x === 'number' ? x.toFixed(3) : '—');
const f4 = (x) => (typeof x === 'number' ? x.toFixed(4) : '—');
const pc = (x) => (typeof x === 'number' ? `${(x * 100).toFixed(1)}%` : '—');

export default function CalibrationTab({ data }) {
  const [hoveredBin, setHoveredBin] = useState(null);
  const { kpis, chart, calibration, perSport, v12Holdout, forecastExport } = data;

  return (
    <div className="space-y-6">
      <div className="bg-[#121826] border border-[#1E293B] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <span className="text-xs font-mono uppercase tracking-wider text-cyan-400">Proper Scoring Rules &amp; Verification Ledger</span>
          <h2 className="text-lg font-semibold text-white mt-0.5">QISO Probability Calibration &amp; Out-of-Sample Performance</h2>
        </div>
        <p className="text-xs text-slate-400 max-w-md">
          Win percentage alone masks tail risk. QISO is scored on <span className="text-cyan-300 font-mono">Brier Score</span> and{' '}
          <span className="text-cyan-300 font-mono">Log Loss</span> against a naive baseline.
        </p>
      </div>

      {kpis.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {kpis.map((k) => (
            <div key={k.label} className="bg-[#121826] border border-[#1E293B] rounded-xl p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-slate-400">{k.label}</span>
                <Badge tone={k.tone}>{k.badge}</Badge>
              </div>
              <div className={`text-2xl font-mono font-bold mt-2 ${VALUE_TONE[k.valueTone] || 'text-white'}`}>{k.value}</div>
              <p className="text-xs text-slate-500 mt-1">{k.note}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#121826] border border-[#1E293B] rounded-xl p-5">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-white">QISO Reliability / Calibration Curve</h3>
              <p className="text-xs text-slate-400">Predicted Probability Bins vs. Actual Observed Win Rate</p>
            </div>
            {hoveredBin ? (
              <div className="text-right font-mono text-xs bg-[#0B0F17] px-2.5 py-1 rounded border border-cyan-500/40">
                <span className="text-cyan-400">Pred: {(hoveredBin.predicted * 100).toFixed(1)}%</span>{' '}
                <span className="text-slate-500">|</span>{' '}
                <span className="text-emerald-400">Actual: {(hoveredBin.observed * 100).toFixed(1)}%</span>
                {hoveredBin.sampleSize ? <span className="text-slate-400"> · n={hoveredBin.sampleSize}</span> : null}
              </div>
            ) : (
              <span className="text-[11px] font-mono text-slate-500">Hover nodes to inspect</span>
            )}
          </div>
          <CalibrationCurveChart bins={calibration.bins} hoveredBin={hoveredBin} setHoveredBin={setHoveredBin} />
          <p className="text-[11px] text-slate-500 mt-2">{calibration.note}</p>
        </div>

        <div className="bg-[#121826] border border-[#1E293B] rounded-xl p-5">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-white">{chart.title}</h3>
              <p className="text-xs text-slate-400">{chart.subtitle}</p>
            </div>
            <Badge tone={chart.points.length ? 'emerald' : 'amber'} className="!text-xs font-bold whitespace-nowrap">{chart.badge}</Badge>
          </div>
          <CumulativeChart points={chart.points} unit={chart.unit} emptyText={chart.emptyText} />
        </div>
      </div>

      {perSport.length > 0 && (
        <div className="bg-[#121826] border border-[#1E293B] rounded-xl p-4">
          <h3 className="text-sm font-semibold text-white">Validation by League (latest daily run)</h3>
          <p className="text-xs text-slate-400 mb-3">Chronological hold-out test windows; baseline = home-win rate. Log loss lower is better.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono" data-testid="per-sport-table">
              <thead>
                <tr className="text-left text-slate-500 border-b border-[#1E293B]">
                  {['LEAGUE', 'TEST GAMES', 'TEST WINDOW', 'ACCURACY', 'BASELINE', 'LOG LOSS', 'BASELINE LL', 'BRIER (3-WAY)', 'SPREAD MAE', 'TOTAL MAE', 'LAST DATA'].map((h) => (
                    <th key={h} className="py-2 pr-3 font-normal whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {perSport.map((s) => (
                  <tr key={s.sport} className="border-b border-[#1E293B]/60 text-slate-300">
                    <td className="py-1.5 pr-3 text-cyan-400 font-bold">{s.sport}</td>
                    <td className="py-1.5 pr-3">{s.testGames}</td>
                    <td className="py-1.5 pr-3 text-slate-400 whitespace-nowrap">{s.testWindow || '—'}</td>
                    <td className="py-1.5 pr-3">{pc(s.accuracy)}</td>
                    <td className="py-1.5 pr-3 text-slate-500">{pc(s.baselineAccuracy)}</td>
                    <td className={`py-1.5 pr-3 ${s.logLoss < s.baselineLogLoss ? 'text-emerald-400' : 'text-rose-400'}`}>{f3(s.logLoss)}</td>
                    <td className="py-1.5 pr-3 text-slate-500">{f3(s.baselineLogLoss)}</td>
                    <td className="py-1.5 pr-3">{f3(s.brier)}</td>
                    <td className="py-1.5 pr-3">{s.spreadMae}</td>
                    <td className="py-1.5 pr-3">{s.totalMae}</td>
                    <td className="py-1.5 text-slate-500">{s.lastHistory}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {forecastExport?.sports?.length > 0 && (
        <div className="bg-[#121826] border border-[#1E293B] rounded-xl p-4">
          <h3 className="text-sm font-semibold text-white">Forecast Export Validation by Sport</h3>
          <p className="text-xs text-slate-400 mb-3">
            QISO forecast export as of <span className="text-cyan-300 font-mono">{forecastExport.asOf}</span>
            {forecastExport.generatedAt ? ` (generated ${new Date(forecastExport.generatedAt).toLocaleString()})` : ''}:
            {' '}{forecastExport.forecastCount} forecasts. Metrics are from that export’s hold-out window (accuracy, Brier, log loss). Lower Brier and log loss are better.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono" data-testid="forecast-export-table">
              <thead>
                <tr className="text-left text-slate-500 border-b border-[#1E293B]">
                  {['SPORT', 'STATUS', 'FORECASTS', 'TEST GAMES', 'TEST WINDOW', 'ACCURACY', 'BASELINE', 'LOG LOSS', 'BASELINE LL', 'BRIER (3-WAY)'].map((h) => (
                    <th key={h} className="py-2 pr-3 font-normal whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {forecastExport.sports.map((s) => (
                  <tr key={s.sport} className="border-b border-[#1E293B]/60 text-slate-300">
                    <td className="py-1.5 pr-3 text-cyan-400 font-bold">{s.sport}</td>
                    <td className="py-1.5 pr-3 text-slate-400">{s.status || '—'}</td>
                    <td className="py-1.5 pr-3">{s.forecasts}</td>
                    <td className="py-1.5 pr-3">{s.testGames}</td>
                    <td className="py-1.5 pr-3 text-slate-400 whitespace-nowrap">{s.testWindow}</td>
                    <td className="py-1.5 pr-3">{pc(s.accuracy)}</td>
                    <td className="py-1.5 pr-3 text-slate-500">{pc(s.baselineAccuracy)}</td>
                    <td className={`py-1.5 pr-3 ${s.logLoss < s.baselineLogLoss ? 'text-emerald-400' : 'text-rose-400'}`}>{f3(s.logLoss)}</td>
                    <td className="py-1.5 pr-3 text-slate-500">{f3(s.baselineLogLoss)}</td>
                    <td className="py-1.5">{f3(s.brier)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {v12Holdout && v12Holdout.length > 0 && (
        <div className="bg-[#121826] border border-[#1E293B] rounded-xl p-4">
          <h3 className="text-sm font-semibold text-white">QISO v12 vs v11 on Untouched Hold-Out Seasons</h3>
          <p className="text-xs text-slate-400 mb-3">
            From RESULTS.md on branch <span className="text-cyan-300">model-improve</span> (walk-forward, real ESPN results). v12 is not the deployed model yet.
            Cells: log loss / accuracy / Brier.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono" data-testid="v12-table">
              <thead>
                <tr className="text-left text-slate-500 border-b border-[#1E293B]">
                  {['LEAGUE', 'GAMES', 'HOME BASELINE', 'V11', 'V12', 'V12 − V11 LL (95% CI)'].map((h) => <th key={h} className="py-2 pr-3 font-normal whitespace-nowrap">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {v12Holdout.map((r) => {
                  const c = (x) => (x ? `${x.logLoss.toFixed(4)} / ${(x.accuracy * 100).toFixed(1)}% / ${x.brier.toFixed(4)}` : '—');
                  return (
                    <tr key={r.league} className="border-b border-[#1E293B]/60 text-slate-300">
                      <td className="py-1.5 pr-3 text-cyan-400 font-bold">{r.league}</td>
                      <td className="py-1.5 pr-3">{r.games}</td>
                      <td className="py-1.5 pr-3 text-slate-500 whitespace-nowrap">{c(r.baseline)}</td>
                      <td className="py-1.5 pr-3 whitespace-nowrap">{c(r.v11)}</td>
                      <td className="py-1.5 pr-3 text-emerald-300 whitespace-nowrap">{c(r.v12)}</td>
                      <td className="py-1.5 whitespace-nowrap">{r.delta}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
