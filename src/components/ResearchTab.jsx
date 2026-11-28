import React, { useMemo, useState } from 'react';
import { FlaskConical, ShieldAlert } from 'lucide-react';
import { Badge, EmptyState } from './ui.jsx';
import {
  fmtPct, fmtNum, fmtInt, ciInfo, bestModelId, modelById, beatsBaseline, predictionStatus,
  filterBySport, datasetSubtitle, marketVerdict, hasThreeWay
} from '../lib/research.js';

const th = 'py-2 pr-3 font-normal whitespace-nowrap';

function Section({ title, note, children, testId }) {
  return (
    <section className="bg-[#121826] border border-[#1E293B] rounded-xl p-4" data-testid={testId}>
      <h3 className="text-sm font-semibold text-white">{title}</h3>
      {note && <p className="text-xs text-slate-400 mt-0.5 mb-3 max-w-4xl leading-relaxed">{note}</p>}
      {children}
    </section>
  );
}

function ModelCard({ model, baseline, best }) {
  const isMarket = model.subset === 'market';
  const good = beatsBaseline(model, baseline);
  return (
    <div className={`rounded-lg border p-3.5 bg-[#0B0F17] ${best ? 'border-cyan-500/60 shadow-md shadow-cyan-500/10' : 'border-[#1E293B]'}`}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs text-slate-300 leading-snug">{model.label}</span>
        {best && <Badge tone="cyan">BEST QISO</Badge>}
        {isMarket && !best && <Badge tone="slate">LINE GAMES ONLY</Badge>}
      </div>
      <div className={`text-3xl font-mono font-bold mt-2 ${model.id === 'baseline' ? 'text-slate-400' : good || isMarket ? 'text-emerald-400' : 'text-rose-400'}`}>
        {fmtPct(model.accuracy)}
      </div>
      <div className="text-[11px] font-mono text-slate-500">accuracy · {fmtInt(model.n)} games</div>
      <dl className="grid grid-cols-2 gap-x-3 mt-2.5 text-[11px] font-mono">
        <div><dt className="text-slate-500">BRIER</dt><dd className="text-slate-200">{fmtNum(model.brier)}</dd></div>
        <div><dt className="text-slate-500">LOG LOSS</dt><dd className="text-slate-200">{fmtNum(model.logLoss)}</dd></div>
      </dl>
    </div>
  );
}

function ScoreTable({ sports, pick, testId }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs font-mono" data-testid={testId}>
        <thead>
          <tr className="text-left text-slate-500 border-b border-[#1E293B]">
            {['SPORT', 'MODEL', 'GAMES', 'ACCURACY', 'BRIER', 'LOG LOSS'].map((h) => <th key={h} className={th}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {sports.map((s) => {
            const block = pick(s);
            const base = modelById(block.models, 'baseline');
            return (
              <React.Fragment key={s.sport}>
                <tr className="bg-[#0B0F17]/60">
                  <td colSpan={6} className="py-1.5 pr-3 text-cyan-300 font-bold">
                    {s.sport} <span className="text-slate-500 font-normal">· {fmtInt(block.games)} games · {block.from} → {block.to}{s.threeWay ? ' · 3-way H/D/A' : ''}</span>
                  </td>
                </tr>
                {block.models.map((m) => (
                  <tr key={m.id} className="border-b border-[#1E293B]/60 text-slate-300">
                    <td className="py-1.5 pr-3 text-slate-600">{s.sport}</td>
                    <td className={`py-1.5 pr-3 ${m.id === 'v12' ? 'text-emerald-300' : m.subset === 'market' ? 'text-amber-300' : ''}`}>{m.label}</td>
                    <td className="py-1.5 pr-3">{fmtInt(m.n)}</td>
                    <td className="py-1.5 pr-3">{fmtPct(m.accuracy)}</td>
                    <td className="py-1.5 pr-3">{fmtNum(m.brier)}</td>
                    <td className={`py-1.5 pr-3 ${m.subset === 'all' && m.id !== 'baseline' ? (beatsBaseline(m, base) ? 'text-emerald-400' : 'text-rose-400') : 'text-slate-300'}`}>{fmtNum(m.logLoss)}</td>
                  </tr>
                ))}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function ResearchTab({ data }) {
  const r = data.research;
  const [sport, setSport] = useState('ALL');
  const sports = useMemo(() => (r ? r.sports : []), [r]);
  const shown = useMemo(() => filterBySport(sports, sport), [sports, sport]);
  const recent = useMemo(() => filterBySport(r?.recent, sport), [r, sport]);
  const verdict = useMemo(() => marketVerdict(sports), [sports]);

  if (!r) {
    return (
      <div className="space-y-4" data-testid="research-placeholder">
        <EmptyState>
          Research results are built from QISO&apos;s real walk-forward backtest, so they are only available on REAL data.
          The MOCK dataset has no research numbers. Switch to REAL in the header.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="research-tab">
      <div className="bg-[#121826] border border-[#1E293B] rounded-xl p-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-widest text-cyan-400">
            <FlaskConical className="w-4 h-4" /> QISO · OFFLINE RESEARCH APPLICATION
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold tracking-widest bg-amber-500/10 text-amber-300 border border-amber-500/30">
            COMPLETED GAMES · NOT LIVE
          </span>
        </div>
        <h2 className="text-2xl font-bold text-white mt-3">Sports prediction research</h2>
        <p className="text-sm text-slate-400 mt-1" data-testid="research-subtitle">{datasetSubtitle(r)}</p>
        <p className="text-[11px] font-mono text-slate-500 mt-1">
          Source: {r.source.repo}{r.source.branch ? ` · ${r.source.branch}` : ''}{r.source.commit ? ` @ ${r.source.commit}` : ''} · built {new Date(r.generatedAt).toLocaleString()}
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-amber-100" data-testid="research-disclaimer">
        <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1.5 leading-relaxed">
          <div className="font-semibold text-amber-300">Research only</div>
          <p className="text-xs text-amber-100/90">
            Every number here is a strict pregame, walk-forward score on <strong>completed</strong> games. It is not a live forecast, not betting advice, and says nothing certain about
            future results or profitability. Past accuracy does not guarantee profit.{' '}
            {verdict.allWorse
              ? `On the untouched hold-out seasons QISO v12 is still worse than the closing betting market in all ${verdict.count} leagues (log-loss gap's 95% interval is above zero in each).`
              : 'Compare every QISO row with the closing-market rows before reading anything into the accuracy figures.'}{' '}
            The v12 hyper-parameters were chosen on the <em>tune</em> seasons, so full-sample v12 scores are optimistic; the final-25% and hold-out tables are the honest read.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {['ALL', ...sports.map((s) => s.sport)].map((s) => (
          <button key={s} onClick={() => setSport(s)} aria-pressed={sport === s}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all cursor-pointer ${
                    sport === s ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20' : 'bg-[#0B0F17] text-slate-400 border border-[#1E293B] hover:border-slate-600 hover:text-slate-200'}`}>
            {s}
          </button>
        ))}
      </div>

      <Section
        title="Full-sample prequential scores"
        note="Each game is scored with a forecast made only from earlier results (walk-forward), pooled over the tune + hold-out seasons after two warm-up seasons. Brier is the 2-way home-win Brier score; lower Brier and log loss are better. Ties are excluded. Closing-market cards use only games that had an ESPN closing line. EPL (soccer) is scored 3-way (home / draw / away): draws are kept, accuracy is the most likely outcome, Brier is the multi-class sum and its closing line is the de-vigged 1X2 odds from football-data.co.uk, so EPL numbers are not comparable with the 2-way leagues."
        testId="research-cards"
      >
        <div className="space-y-5">
          {shown.map((s) => {
            const best = bestModelId(s.full.models);
            const base = modelById(s.full.models, 'baseline');
            return (
              <div key={s.sport}>
                <div className="text-xs font-mono mb-2">
                  <span className="text-cyan-300 font-bold">{s.sport}</span>
                  <span className="text-slate-500"> · {fmtInt(s.full.games)} games · {s.full.from} → {s.full.to} · v12 variant {s.variant}</span>
                  {s.threeWay && <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-widest bg-violet-500/10 text-violet-300 border border-violet-500/30">3-WAY · H/D/A</span>}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3">
                  {s.full.models.map((m) => <ModelCard key={m.id} model={m} baseline={base} best={m.id === best} />)}
                </div>
              </div>
            );
          })}
        </div>
      </Section>

      <Section
        title="Final 25% chronological holdout"
        note={`The most recent ${Math.round(r.finalFraction * 100)}% of each sport's walk-forward games, in date order. This slice sits inside the untouched hold-out seasons, so none of it was used to choose v12's settings.`}
        testId="research-final25"
      >
        <ScoreTable sports={shown} pick={(s) => s.final25} testId="research-final25-table" />
      </Section>

      <Section
        title="Untouched hold-out seasons: v11 vs v12 vs closing market (recorded)"
        note="Full hold-out seasons (never used for tuning). Log-loss differences and their 95% paired-bootstrap intervals are copied from research/results/summary.json; negative v12 − v11 means v12 is better, positive v12 − market means the market is better. 'Clear' means the interval excludes zero. The blend column needs a live market price, so it can't be produced pregame without one."
        testId="research-holdout"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs font-mono" data-testid="research-holdout-table">
            <thead>
              <tr className="text-left text-slate-500 border-b border-[#1E293B]">
                {['SPORT', 'GAMES', 'V11 LL', 'V12 LL', 'V12 − V11 (95% CI)', 'MKT GAMES', 'MARKET LL', 'V12 − MARKET (95% CI)', 'BLEND LL'].map((h) => <th key={h} className={th}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => {
                const h = s.holdoutSeasons;
                const v11 = modelById(h.models, 'v11'); const v12 = modelById(h.models, 'v12'); const mk = modelById(h.models, 'market');
                const a = ciInfo(h.recorded?.v12MinusV11); const b = ciInfo(h.recorded?.v12MinusMarket);
                return (
                  <tr key={s.sport} className="border-b border-[#1E293B]/60 text-slate-300">
                    <td className="py-1.5 pr-3 whitespace-nowrap">
                      <div className="text-cyan-400 font-bold">{s.sport}</div>
                      <div className="text-[10px] text-slate-500">{h.from} → {h.to}</div>
                    </td>
                    <td className="py-1.5 pr-3">{fmtInt(h.games)}</td>
                    <td className="py-1.5 pr-3">{fmtNum(v11?.logLoss, 4)}</td>
                    <td className="py-1.5 pr-3 text-emerald-300">{fmtNum(v12?.logLoss, 4)}</td>
                    <td className="py-1.5 pr-3 whitespace-nowrap">{a.text} <span className={a.clear ? 'text-emerald-400' : 'text-amber-400'}>{a.clear === null ? '' : a.clear ? 'clear' : 'directional'}</span></td>
                    <td className="py-1.5 pr-3">{fmtInt(h.recorded?.marketSubsetGames)}</td>
                    <td className="py-1.5 pr-3 text-amber-300">{fmtNum(mk?.logLoss, 4)}</td>
                    <td className="py-1.5 pr-3 whitespace-nowrap">{b.text} <span className={b.clear ? 'text-rose-400' : 'text-amber-400'}>{b.clear === null ? '' : b.clear ? 'market better' : 'unclear'}</span></td>
                    <td className="py-1.5">{fmtNum(h.recorded?.blend?.logLoss, 4)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>

      {r.scorecard?.length > 0 && (
        <Section
          title="Daily grading scorecard (recorded)"
          note="Rows written by research/daily_grade.py to scorecard.csv: forecasts made before the games, graded on that day's completed results. Tiny samples; read the games column before the accuracy column. Blank cells are shown as —."
          testId="research-scorecard"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono" data-testid="research-scorecard-table">
              <thead>
                <tr className="text-left text-slate-500 border-b border-[#1E293B]">
                  {['DATE', 'LEAGUE', 'MODEL', 'GAMES', 'ACCURACY', 'LOG LOSS', 'BRIER', 'MKT GAMES', 'MARKET LL', 'MODEL LL (SAME GAMES)'].map((h) => <th key={h} className={th}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {filterBySport(r.scorecard.map((x) => ({ ...x, sport: x.league })), sport).map((x) => (
                  <tr key={`${x.date}-${x.league}-${x.model}`} className="border-b border-[#1E293B]/60 text-slate-300">
                    <td className="py-1.5 pr-3 text-slate-400">{x.date}</td>
                    <td className="py-1.5 pr-3 text-cyan-400">{x.league}</td>
                    <td className="py-1.5 pr-3">{x.model}</td>
                    <td className="py-1.5 pr-3">{fmtInt(x.games)}</td>
                    <td className="py-1.5 pr-3">{fmtPct(x.accuracy)}</td>
                    <td className="py-1.5 pr-3">{fmtNum(x.logLoss, 4)}</td>
                    <td className="py-1.5 pr-3">{fmtNum(x.brier, 4)}</td>
                    <td className="py-1.5 pr-3">{fmtInt(x.marketGames)}</td>
                    <td className="py-1.5 pr-3 text-amber-300">{fmtNum(x.marketLogLoss, 4)}</td>
                    <td className="py-1.5">{fmtNum(x.modelLogLossOnMarket, 4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      <Section
        title="Most recent historical games"
        note="The latest completed games in the walk-forward sample with real final scores. Each probability is that model's pregame P(home win), computed only from earlier results. Status = whether v12's P(home) > 50% matched the result (EPL: whether its most likely of home / draw / away did; draw and away shares are shown beside P(home)). Market is the de-vigged closing line where one exists."
        testId="research-recent"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs font-mono" data-testid="research-recent-table">
            <thead>
              <tr className="text-left text-slate-500 border-b border-[#1E293B]">
                {['DATE', 'SPORT', 'MATCHUP', 'FINAL', 'V12 P(HOME)', 'V11 P(HOME)', 'MARKET P(HOME)', 'MODEL STATUS'].map((h) => <th key={h} className={th}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {recent.map((g) => {
                const st = predictionStatus(g);
                return (
                  <tr key={`${g.date}-${g.sport}-${g.home}`} className="border-b border-[#1E293B]/60 text-slate-300">
                    <td className="py-1.5 pr-3 text-slate-400 whitespace-nowrap">{g.date}</td>
                    <td className="py-1.5 pr-3 text-cyan-400">{g.sport}</td>
                    <td className="py-1.5 pr-3">{g.away} <span className="text-slate-600">@</span> {g.home}{g.neutral ? <span className="text-slate-500"> (neutral)</span> : null}</td>
                    <td className="py-1.5 pr-3 whitespace-nowrap">{g.awayScore}–{g.homeScore}</td>
                    <td className="py-1.5 pr-3 whitespace-nowrap">{fmtPct(g.pV12)}{typeof g.pV12Draw === 'number' && <span className="text-slate-500"> · D {fmtPct(g.pV12Draw, 0)} · A {fmtPct(g.pV12Away, 0)}</span>}</td>
                    <td className="py-1.5 pr-3 text-slate-400 whitespace-nowrap">{fmtPct(g.pV11)}{typeof g.pV11Draw === 'number' && <span className="text-slate-600"> · D {fmtPct(g.pV11Draw, 0)}</span>}</td>
                    <td className="py-1.5 pr-3 text-amber-300 whitespace-nowrap">{fmtPct(g.pMarket)}{typeof g.pMarketDraw === 'number' && <span className="text-amber-500/70"> · D {fmtPct(g.pMarketDraw, 0)}</span>}</td>
                    <td className="py-1.5">
                      {st ? <span className={st.correct ? 'text-emerald-400' : 'text-rose-400'}>{st.correct ? '✓ called it' : '✗ missed'} · picked {st.pick}</span> : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>

      <p className="text-[11px] font-mono text-slate-500 leading-relaxed">
        Method: real results {r.datasetFrom} → {r.datasetTo} (ESPN scoreboards{hasThreeWay(sports) ? '; EPL from football-data.co.uk' : ''}); warm-up seasons, then tune seasons, then never-tuned hold-out seasons per league (2 / 2 / 2 for NBA, NCAAB, NFL, NCAAF and NHL; 2 / 5 / 4 for the EPL; the latest season is partial).
        v11 is a replay of the deployed model; v12 is on branch model-improve and is not the deployed default. The 1,314-game pool on the Calibration tab is a different sample
        (the daily report's in-season hold-out). Closing-market rows exist only for games with a line. No injuries or lineups are modelled.
      </p>
      {r.notes?.length > 0 && (
        <ul className="text-[11px] font-mono text-slate-500 leading-relaxed list-disc pl-5 space-y-1" data-testid="research-notes">
          {r.notes.map((n) => <li key={n.id}><span className="text-cyan-400">{n.sport}</span> · {n.text}</li>)}
        </ul>
      )}
    </div>
  );
}
