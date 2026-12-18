import React, { useMemo, useState } from 'react';
import { ArrowUpRight, ArrowDownRight, ChevronRight, Calculator, Filter, Zap } from 'lucide-react';
import { evAndKelly, formatAmerican, formatSigned } from '../lib/odds.js';
import { Badge, EmptyState } from './ui.jsx';

const SORTS = [
  { id: 'time', label: 'Start time' },
  { id: 'ev', label: 'Expected value' },
  { id: 'edge', label: 'Prob edge' }
];

const ALERT_STYLE = {
  warning: ['bg-rose-500/5 border-rose-500/20 text-rose-300', 'text-rose-400'],
  injury: ['bg-amber-500/5 border-amber-500/20 text-amber-300', 'text-amber-400'],
  weather: ['bg-amber-500/5 border-amber-500/20 text-amber-300', 'text-amber-400'],
  steam: ['bg-emerald-500/5 border-emerald-500/20 text-emerald-200', 'text-emerald-400'],
  value: ['bg-cyan-500/5 border-cyan-500/20 text-slate-300', 'text-cyan-400']
};

const metricsFor = (m) => {
  const k = evAndKelly({ p: m.qisoWinProb, dec: m.dec });
  return { evPct: k.ev * 100, rawEdge: (m.qisoWinProb - m.marketNoVigProb) * 100, dec: k.dec };
};

const dayKey = value => { const d = new Date(value); if (!value || !Number.isFinite(d.getTime())) return null; return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(d); };
const dateLabel = key => new Date(key+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'America/Los_Angeles',weekday:'short',month:'short',day:'numeric'});

export default function SlateTab({ data, selectedSport, setSelectedSport, onInspect, onSend }) {
  const [selectedDate,setSelectedDate]=useState('ALL');
  const today=dayKey(Date.now());
  const tomorrow=dayKey(Date.now()+86400000);
  const dateRows=[...data.matchups,...data.modelOnly].filter(m=>selectedSport==='ALL'||m.sport===selectedSport);
  const dates=[...new Set([today,tomorrow,...dateRows.map(m=>dayKey(m.startUtc)).filter(Boolean)])].sort();
  const dateMatches=m=>selectedDate==='ALL'||dayKey(m.startUtc)===selectedDate;
  React.useEffect(()=>{setSelectedDate('ALL');setLimit(20);},[selectedSport]);
  const [sortBy, setSortBy] = useState('time');
  const [onlyPositive, setOnlyPositive] = useState(false);
  const [limit, setLimit] = useState(20);
  const [query,setQuery]=useState('');
  const [detailId,setDetailId]=useState(null);
  const [watchOnly,setWatchOnly]=useState(false);
  const [watch,setWatch]=useState(()=>{try{const v=JSON.parse(localStorage.getItem('rcr-watch-v1')||'[]');return Array.isArray(v)?v.filter(x=>typeof x==='string'):[];}catch{return [];}});
  const toggleWatch=id=>setWatch(old=>{const next=old.includes(id)?old.filter(x=>x!==id):[...old,id];try{localStorage.setItem('rcr-watch-v1',JSON.stringify(next));}catch{}return next;});
  const [modelSort,setModelSort]=useState('time');
  const matches = m => `${m.away} ${m.home} ${m.pickSide||''}`.toLowerCase().includes(query.trim().toLowerCase());

  const sports = useMemo(
    () => ['ALL', ...Array.from(new Set([...data.matchups.map((m) => m.sport), ...data.modelOnly.map((m) => m.sport)])).sort()],
    [data]
  );

  const cards = useMemo(() => {
    let list = data.matchups.filter((m) => (selectedSport === 'ALL' || m.sport === selectedSport) && dateMatches(m) && matches(m)).map((m) => ({ m, x: metricsFor(m) }));
    if (onlyPositive) list = list.filter(({ x }) => x.evPct > 0);
    if (sortBy === 'ev') list.sort((a, b) => b.x.evPct - a.x.evPct);
    if (sortBy === 'edge') list.sort((a, b) => b.x.rawEdge - a.x.rawEdge);
    return list;
  }, [data, selectedSport, selectedDate, sortBy, onlyPositive, query]);

  const modelOnly = useMemo(
    () => data.modelOnly.filter(m => (selectedSport === 'ALL' || m.sport === selectedSport) && dateMatches(m) && matches(m) && (!watchOnly||watch.includes(m.id))).sort((a,b)=>modelSort==='prob'?Math.max(b.pAway,b.pHome,b.pDraw||0)-Math.max(a.pAway,a.pHome,a.pDraw||0):Date.parse(a.startUtc)-Date.parse(b.startUtc)),
    [data, selectedSport, selectedDate, query, modelSort, watchOnly, watch]
  );
  const shownModelOnly = modelOnly.slice(0,limit);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#121826] border border-[#1E293B] rounded-xl p-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-mono uppercase tracking-wider text-cyan-400">Predictive Analytics + Market Intelligence</span>
            <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">EVIDENCE OVER EMOTION</span>
          </div>
          <h2 className="text-lg font-semibold text-white mt-1">QISO Forecasts &amp; Market Comparisons</h2>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <Filter className="w-4 h-4 text-slate-500 mr-1 hidden sm:inline" />
          {sports.map((sport) => (
            <button
              key={sport}
              onClick={() => {setSelectedSport(sport);setLimit(20);}}
              aria-pressed={selectedSport===sport}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all cursor-pointer ${
                selectedSport === sport
                  ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                  : 'bg-[#0B0F17] text-slate-400 border border-[#1E293B] hover:border-slate-600 hover:text-slate-200'
              }`}
            >
              {sport}
            </button>
          ))}
        </div>
      </div>

      <nav aria-label="Game dates (Pacific time)" className="flex flex-wrap gap-2" >
        {['ALL',...dates].map(day=><button type="button" key={day} aria-pressed={selectedDate===day} onClick={()=>{setSelectedDate(day);setLimit(20);setDetailId(null);}} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${selectedDate===day?'border-amber-400/60 bg-amber-400/10 text-amber-200':'border-slate-700 text-slate-300'}`}>{day==='ALL'?'All dates':day===today?'Today · '+dateLabel(day):day===tomorrow?'Tomorrow · '+dateLabel(day):dateLabel(day)}{day!=='ALL'?' ('+dateRows.filter(m=>dayKey(m.startUtc)===day).length+')':''}</button>)}
      </nav>
      <p className="text-xs text-slate-400">Game dates in Pacific time. Only available forecasts are shown; started games may be excluded.</p>
      <div className="rcr-forecast-filter"><label>Find a team<input type="search" value={query} onChange={e=>{setQuery(e.target.value);setLimit(20);}} placeholder="Search Raiders, Lakers..." /></label><label>Model forecast order<select value={modelSort} onChange={e=>{setModelSort(e.target.value);setLimit(20);}}><option value="time">Start time</option><option value="prob">Highest model probability</option></select></label><button type="button" onClick={()=>{setQuery("");setSelectedDate("ALL");setSelectedSport("ALL");setLimit(20);setOnlyPositive(false);setModelSort("time");setSortBy("time");setWatchOnly(false);}}>Reset filters</button></div>
      <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-400">
        <label className="flex items-center gap-2">
          <span>SORT</span>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}
                  className="bg-[#0B0F17] border border-[#1E293B] rounded-lg px-2 py-1.5 text-slate-200 outline-none focus:border-cyan-500">
            {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input type="checkbox" checked={onlyPositive} onChange={(e) => setOnlyPositive(e.target.checked)} className="accent-cyan-400" />
          <span>+EV only</span>
        </label>
        <span className="ml-auto text-slate-500">{cards.length} quoted · {modelOnly.length} model-only</span>
      </div>

      {cards.length === 0 ? (
        <EmptyState>No quoted games match this filter.</EmptyState>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {cards.map(({ m, x }) => {
            const isPositiveEV = x.evPct > 0;
            const [alertBox, alertIcon] = ALERT_STYLE[m.alertType] || ALERT_STYLE.value;
            return (
              <div
                key={m.id}
                onClick={() => onInspect(m)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onInspect(m); } }}
                className="group bg-[#121826] hover:bg-[#151D2E] border border-[#1E293B] hover:border-cyan-500/40 rounded-xl p-5 transition-all cursor-pointer flex flex-col justify-between shadow-lg shadow-black/20"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-slate-800 text-cyan-400 border border-slate-700">{m.sport}</span>
                      <span className="text-xs font-mono text-slate-400">{m.time}</span>
                    </div>
                    {m.confidence != null ? (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono text-slate-400">CONFIDENCE</span>
                        <div className="flex items-center gap-1.5">
                          <div className="w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${m.confidence >= 85 ? 'bg-emerald-400' : m.confidence >= 75 ? 'bg-cyan-400' : 'bg-amber-400'}`}
                              style={{ width: `${Math.max(0, Math.min(100, m.confidence))}%` }}
                            />
                          </div>
                          <span className="text-xs font-mono font-bold text-slate-200">{m.confidence}</span>
                        </div>
                      </div>
                    ) : m.settlement ? (
                      <Badge tone={m.settlement.pnl > 0 ? 'emerald' : m.settlement.pnl < 0 ? 'rose' : 'slate'}>
                        SETTLED {m.settlement.pnl != null ? `${m.settlement.pnl >= 0 ? '+' : '-'}$${Math.abs(m.settlement.pnl).toFixed(2)}` : ''}
                      </Badge>
                    ) : m.traded ? (
                      <Badge tone="cyan">PAPER BUY · OPEN</Badge>
                    ) : (
                      <Badge tone="slate">NO TRADE</Badge>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#1E293B]">
                    <div>
                      <div className="text-sm text-slate-400">{m.away} <span className="text-slate-600">@</span> {m.home}</div>
                      <div className="text-base sm:text-lg font-bold text-white mt-0.5 flex items-center gap-2 flex-wrap">
                        <span>{m.pickSide}</span>
                        <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#0B0F17] border border-[#1E293B] text-cyan-300">
                          {formatAmerican(m.americanOdds)} ({x.dec.toFixed(2)})
                        </span>
                      </div>
                    </div>
                    <div className={`self-start sm:self-center px-3 py-1.5 rounded-lg border font-mono text-right ${
                      isPositiveEV ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                    }`}>
                      <div className="text-[10px] uppercase tracking-wider opacity-80">Expected Value</div>
                      <div className="text-sm font-bold flex items-center justify-end gap-0.5">
                        {isPositiveEV ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
                        {formatSigned(x.evPct, 1)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 my-3.5 bg-[#0B0F17] p-3 rounded-lg border border-[#1E293B]">
                    <div>
                      <div className="text-[11px] text-slate-400">Market No-Vig</div>
                      <div className="text-sm sm:text-base font-mono font-semibold text-slate-200 mt-0.5">{(m.marketNoVigProb * 100).toFixed(1)}%</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-cyan-400">QISO True Prob</div>
                      <div className="text-sm sm:text-base font-mono font-bold text-cyan-300 mt-0.5">{(m.qisoWinProb * 100).toFixed(1)}%</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Prob Edge</div>
                      <div className={`text-sm sm:text-base font-mono font-bold mt-0.5 ${x.rawEdge >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {formatSigned(x.rawEdge, 1)}
                      </div>
                    </div>
                  </div>

                  <div className={`flex items-start gap-2 p-2.5 rounded-lg text-xs border mb-4 ${alertBox}`}>
                    <Zap className={`w-4 h-4 shrink-0 mt-0.5 ${alertIcon}`} />
                    <span>{m.alertText}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1E293B]/70">
                  <span className="text-xs text-slate-400 group-hover:text-cyan-400 transition-colors flex items-center gap-1">
                    <span>Inspect QISO Breakdown</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                  <button
                    onClick={(e) => onSend(m, e)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold bg-cyan-500/15 hover:bg-cyan-500 hover:text-slate-950 text-cyan-300 border border-cyan-500/30 transition-all cursor-pointer"
                  >
                    <Calculator className="w-3.5 h-3.5" />
                    <span>Send to EV Simulator</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selectedDate!=='ALL' && !cards.length && !modelOnly.length && <EmptyState>No available forecasts for this date and sport.</EmptyState>}
      {(modelOnly.length > 0 || watchOnly) && (
        <div className="bg-[#121826] border border-[#1E293B] rounded-xl p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-semibold text-white">Model-Only Forecasts (no Kalshi quote matched)</h3>
              <p className="text-xs text-slate-400">QISO win probabilities and projections without a market price, so no EV is computed. Inputs are unverified (no injuries/lineups). {data.modelOnly.some(f=>f.source==='engine') ? 'Upcoming fixtures from the timestamped engine snapshot.' : 'Stored historical forecast export; not a current slate.'}</p>
            </div>
            <span className="text-xs font-mono text-slate-500">{modelOnly.length} games</span>
          </div>
          <div className="rcr-watch-controls"><button type="button" aria-pressed={watchOnly} onClick={()=>{setWatchOnly(v=>!v);setLimit(20);}}>{watchOnly?"Show all forecasts":"Show watchlist"} · {watch.length} saved</button><span>Saved on this device · research only</span></div>
          {!modelOnly.length&&<p>No saved games match the selected filters.</p>}
          <div className="rcr-mobile-forecasts">{shownModelOnly.map(f=><article key={f.id}><div className="rcr-forecast-meta">{f.sport} · {f.time}</div><div className="rcr-forecast-team"><span>{f.away}</span><strong>{Number.isFinite(f.pAway)?(f.pAway*100).toFixed(1)+"%":"—"}</strong><b>{f.awayScore??"—"}</b></div><div className="rcr-forecast-team"><span>{f.home}</span><strong>{Number.isFinite(f.pHome)?(f.pHome*100).toFixed(1)+"%":"—"}</strong><b>{f.homeScore??"—"}</b></div><div className="rcr-forecast-meta">Projected scores · Total {f.total??"—"}{f.pDraw>0?" · Draw "+(f.pDraw*100).toFixed(1)+"%":""} · No matched price</div><div className="rcr-watch-controls"><button type="button" aria-expanded={detailId===f.id} onClick={()=>setDetailId(detailId===f.id?null:f.id)}> {detailId===f.id?"Hide details":"View details"}</button><button type="button" aria-pressed={watch.includes(f.id)} onClick={()=>toggleWatch(f.id)}>{watch.includes(f.id)?"★ Saved":"☆ Save game"}</button></div>{detailId===f.id&&<ForecastDetails f={f}/>}</article>)}</div>
          <div className="overflow-x-auto rcr-desktop-forecasts">
            <table className="w-full text-xs font-mono" data-testid="model-only-table">
              <thead>
                <tr className="text-left text-slate-500 border-b border-[#1E293B]">
                  <th className="py-2 pr-3 font-normal">WHEN</th>
                  <th className="py-2 pr-3 font-normal">SPORT</th>
                  <th className="py-2 pr-3 font-normal">MATCHUP</th>
                  <th className="py-2 pr-3 font-normal text-right">P(AWAY)</th>
                  <th className="py-2 pr-3 font-normal text-right">P(HOME)</th>
                  <th className="py-2 pr-3 font-normal text-right">P(DRAW)</th>
                  <th className="py-2 pr-3 font-normal text-right">PROJ</th>
                  <th className="py-2 pr-3 font-normal text-right">HOME LINE</th>
                  <th className="py-2 font-normal text-right">TOTAL</th>
                </tr>
              </thead>
              <tbody>
                {shownModelOnly.map((f) => {
                  const tip = [
                    f.margin80 ? `80% margin [${f.margin80.join(', ')}]` : null,
                    f.total80 ? `80% total [${f.total80.join(', ')}]` : null,
                    f.homeId || f.awayId ? `ids ${f.awayId || '—'} @ ${f.homeId || '—'}` : null
                  ].filter(Boolean).join(' · ');
                  const favAway = f.pAway > f.pHome && f.pAway >= (f.pDraw || 0);
                  const favHome = f.pHome >= f.pAway && f.pHome >= (f.pDraw || 0);
                  return (
                  <tr key={f.id} className="border-b border-[#1E293B]/60 text-slate-300" title={tip}>
                    <td className="py-1.5 pr-3 whitespace-nowrap text-slate-400">{f.time}</td>
                    <td className="py-1.5 pr-3 text-cyan-400">{f.sport}{f.source === 'export' ? <span className="ml-1 text-[10px] text-slate-500">EXP</span> : null}</td>
                    <td className="py-1.5 pr-3"><button className="rcr-detail-link" aria-expanded={detailId===f.id} onClick={()=>setDetailId(detailId===f.id?null:f.id)}>{f.away} @ {f.home}</button><button className="rcr-detail-link" aria-label={watch.includes(f.id)?"Remove saved game":"Save game"} aria-pressed={watch.includes(f.id)} onClick={()=>toggleWatch(f.id)}>{watch.includes(f.id)?"★":"☆"}</button>{detailId===f.id&&<ForecastDetails f={f}/>}</td>
                    <td className={`py-1.5 pr-3 text-right ${favAway ? 'text-emerald-400 font-bold' : ''}`}>{(f.pAway * 100).toFixed(1)}%</td>
                    <td className={`py-1.5 pr-3 text-right ${favHome ? 'text-emerald-400 font-bold' : ''}`}>{(f.pHome * 100).toFixed(1)}%</td>
                    <td className={`py-1.5 pr-3 text-right ${(f.pDraw || 0) > 0 && (f.pDraw || 0) >= f.pHome && (f.pDraw || 0) >= f.pAway ? 'text-emerald-400 font-bold' : 'text-slate-400'}`}>{((f.pDraw ?? 0) * 100).toFixed(1)}%</td>
                    <td className="py-1.5 pr-3 text-right whitespace-nowrap">{f.awayScore}–{f.homeScore}</td>
                    <td className="py-1.5 pr-3 text-right">{f.spread != null ? (f.spread > 0 ? `+${f.spread}` : f.spread) : '—'}</td>
                    <td className="py-1.5 text-right">{f.total ?? '—'}</td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {modelOnly.length > limit && (
            <button onClick={() => setLimit(v => v+20)}
                    className="mt-3 px-3 py-1.5 rounded-lg text-xs font-mono bg-[#0B0F17] border border-[#1E293B] text-slate-300 hover:border-cyan-500/50 cursor-pointer">
              {`Load 20 more (${shownModelOnly.length} of ${modelOnly.length})`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function ForecastDetails({f}){const pct=v=>Number.isFinite(v)?(v*100).toFixed(1)+'%':'Unavailable';return <div className="rcr-forecast-detail"><p>Model probabilities, not confidence guarantees.</p>{[[f.away,f.pAway],[f.home,f.pHome],['Draw',f.pDraw]].filter(([k,v])=>k!=='Draw'||v>0).map(([k,v])=><div key={k}><div className="rcr-detail-label"><span>{k}</span><strong>{pct(v)}</strong></div><div className="rcr-detail-track"><i style={{width:Number.isFinite(v)?Math.max(0,Math.min(100,v*100))+'%':'0%'}}/></div></div>)}<p>Projected total: {f.total??'Unavailable'} · Home spread: {f.spread??'Unavailable'}</p><p>{f.source==='engine'?'Timestamped engine snapshot':'Historical forecast export'} · {f.note||'Advanced inputs not verified.'}</p><p>No matched market price. Expected value unavailable.</p></div>}
