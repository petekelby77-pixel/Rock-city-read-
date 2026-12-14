import React, { useState, useCallback, useEffect } from 'react';
import { Activity, TrendingUp, Calculator, Target, Cpu, Ticket, FlaskConical } from 'lucide-react';
import SlateTab from './components/SlateTab.jsx';
import CalculatorTab from './components/CalculatorTab.jsx';
import CalibrationTab from './components/CalibrationTab.jsx';
import ArchitectureTab from './components/ArchitectureTab.jsx';
import ParlayTab from './components/ParlayTab.jsx';
import ResearchTab from './components/ResearchTab.jsx';
import MatchupModal from './components/MatchupModal.jsx';
import { DATASETS, DEFAULT_SOURCE, REAL_AVAILABLE, REAL_META } from './data/datasets.js';
import { americanToDecimal, decimalToAmerican } from './lib/odds.js';

const TABS = [
  { id: 'slate', label: 'Live Slate & Edge Finder', icon: TrendingUp },
  { id: 'calculator', label: 'QISO EV & Kelly Calculator', icon: Calculator },
  { id: 'calibration', label: 'Model Calibration & Performance', icon: Target },
  { id: 'research', label: 'Research', icon: FlaskConical },
  { id: 'parlay', label: 'Parlay Card', icon: Ticket },
  { id: 'architecture', label: 'QISO Architecture Pipeline', icon: Cpu }
];

const isRealSource = source => source === 'real' ? 'archive' : source === 'live' ? 'real' : source;
const initialSource = () => {
  const h = typeof window !== 'undefined' ? window.location.hash.replace('#', '') : '';
  const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('tab') : null;
  return { source: h === 'mock' ? 'mock' : h === 'archive' && REAL_AVAILABLE ? 'real' : 'live', tab: TABS.some((t) => t.id === q) ? q : 'slate' };
};

function LiveForecasts() {
 const [payload,setPayload]=useState(null),[status,setStatus]=useState('Loading saved QISO forecast snapshot…');
 useEffect(()=>{let active=true;let controller;async function refresh(){controller?.abort();controller=new AbortController();try{const response=await fetch('/qiso/latest.json',{cache:'no-store',signal:controller.signal});if(!response.ok)throw Error('HTTP '+response.status);const p=await response.json();const age=Date.now()-Date.parse(p.generated_at_utc);if(!Array.isArray(p.forecasts)||!Number.isFinite(age)||age<0)throw Error('Invalid model data');if(active){setPayload(p);setStatus((age>86400000?'STALE — historical snapshot only; refresh overdue. ':'Saved model report • ')+new Date(p.generated_at_utc).toLocaleString());}}catch(e){if(active&&e.name!=='AbortError'){setStatus('Saved forecast refresh unavailable: '+e.message+'; any displayed snapshot is previously loaded, not live.');}}}refresh();const timer=setInterval(refresh,60000);return()=>{active=false;clearInterval(timer);controller?.abort();};},[]);
 return <section className="mb-4 rounded-lg border border-[#1E293B] bg-[#121826] p-4"><h2 className="font-semibold text-white">QISO saved forecasts</h2><p role="status" className="text-sm text-slate-300">{status}</p><p className="text-xs text-slate-400">Model only • historical accuracy and market prices unverified.</p>{payload&&<div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th>Game</th><th>Projected score</th><th>Away / Draw / Home</th></tr></thead><tbody>{payload.forecasts.filter(f=>Date.now()-Date.parse(payload.generated_at_utc)<=86400000&&Date.parse(f.start_utc)>Date.now()&&f.pregame_verified).map((f,i)=><tr key={i}><td>{f.sport} • {f.away_name||f.away_team} @ {f.home_name||f.home_team}</td><td>{Number(f.away_score).toFixed(1)} – {Number(f.home_score).toFixed(1)}</td><td>{[f.p_away,f.p_draw,f.p_home].map(p=>Number.isFinite(p)?(p*100).toFixed(1)+'%':'—').join(' / ')}</td></tr>)}</tbody></table></div>}<a className="text-cyan-300 underline" href="https://rock-city-read-model-only.onrender.com/interactive">Open model dashboard directly</a></section>;
}

function ExternalForecasts() {
 const [league,setLeague]=useState('nba'),[state,setState]=useState({status:'Connecting…',rows:[]});
 useEffect(()=>{let active=true,controller;async function refresh(){controller?.abort();controller=new AbortController();try{const response=await fetch('https://betbetter.world/'+league+'/picks?format=json&free=1',{signal:controller.signal,cache:'no-store'});if(!response.ok)throw Error('HTTP '+response.status);const p=await response.json();if(p.error||!Array.isArray(p.picks))throw Error('Invalid provider response');const time=Date.parse(p.updatedUtc),age=Date.now()-time;const fresh=Number.isFinite(age)&&age>=0&&age<=86400000;const rows=p.picks.filter(x=>!x.locked&&Number.isFinite(x.modelProbabilityPct)&&x.modelProbabilityPct>=0&&x.modelProbabilityPct<=100);if(active)setState({status:(fresh?'Updated':'Stale or unverified')+' • '+(Number.isFinite(time)?new Date(time).toLocaleString():'Timestamp unavailable'),rows,fresh});}catch(e){if(active&&e.name!=='AbortError')setState({status:'Feed unavailable: '+e.message,rows:[],fresh:false});}}setState({status:'Connecting…',rows:[]});refresh();const timer=setInterval(refresh,900000);return()=>{active=false;clearInterval(timer);controller?.abort();};},[league]);
 return <section className="mb-4 rounded-lg border border-[#1E293B] bg-[#121826] p-4"><h2 className="font-semibold text-white">External forecast feed — Bet Better</h2><p className="text-xs text-slate-400">Independent research comparison, not QISO predictions. Free published selections only. Stale records are not live forecasts.</p><select aria-label="External forecast league" className="bg-[#0B0F17] text-white p-2" value={league} onChange={e=>setLeague(e.target.value)}>{['nba','nfl','nhl','ncaab','ncaaf','mlb','wnba','soccer/epl'].map(s=><option key={s} value={s}>{s.toUpperCase()}</option>)}</select><p role="status" className="text-sm text-slate-300">{state.status}</p>{state.rows.length===0&&<p>No usable published estimates returned.</p>}<div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th>Game / start</th><th>Market / selection</th><th>Model probability</th></tr></thead><tbody>{(state.fresh ? state.rows.filter(x=>Date.parse(x.gameTimeUtc)>Date.now()) : []).map((x,i)=><tr key={i}><td>{x.game} • {x.gameTimeUtc} {Date.parse(x.gameTimeUtc)<=Date.now()?'(started)':''}</td><td>{x.market} • {x.selection} {x.line??''}</td><td>{x.modelProbabilityPct}%</td></tr>)}</tbody></table></div><a href="https://betbetter.world/api/" className="text-cyan-300 underline">Source: Bet Better — CC BY 4.0</a></section>;
}

export default function App() {
  const init = initialSource();
  const [source, setSource] = useState(init.source);
  const [activeTab, setActiveTab] = useState(init.tab);
  const [selectedSport, setSelectedSport] = useState('ALL');
  const [selectedMatchup, setSelectedMatchup] = useState(null);

  // EV & Kelly calculator state (lives here so the slate can load a matchup into it)
  const [bankroll, setBankroll] = useState(10000);
  const [trueProbPct, setTrueProbPct] = useState(51.4);
  const [oddsFormat, setOddsFormat] = useState('american');
  const [americanOddsInput, setAmericanOddsInput] = useState(118);
  const [decimalOddsInput, setDecimalOddsInput] = useState(2.18);
  const [kellyFraction, setKellyFraction] = useState(0.25);
  const [simMatchupLabel, setSimMatchupLabel] = useState('Custom inputs (defaults)');

  const data = DATASETS[source === 'live' ? DEFAULT_SOURCE : source];

  useEffect(() => {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${isRealSource(source)}`);
  }, [source]);

  const switchSource = (next) => {
    if (next === source || (next !== 'live' && !DATASETS[next])) return;
    setSource(next);
    setSelectedSport('ALL');
    setSelectedMatchup(null);
  };

  const closeModal = useCallback(() => setSelectedMatchup(null), []);

  // Slate -> calculator
  const handleSendToSimulator = (matchup, e) => {
    if (e) e.stopPropagation();
    const dec = matchup.dec || americanToDecimal(matchup.americanOdds);
    const american = Number.isFinite(Number(matchup.americanOdds)) && matchup.americanOdds !== null ? matchup.americanOdds : decimalToAmerican(dec);
    setTrueProbPct(Number((matchup.qisoWinProb * 100).toFixed(1)));
    setAmericanOddsInput(american);
    setDecimalOddsInput(Number(dec.toFixed(2)));
    setSimMatchupLabel(`${matchup.pickSide} (${matchup.away} @ ${matchup.home})`);
    setSelectedMatchup(null);
    setActiveTab('calculator');
  };

  const calc = {
    bankroll, setBankroll, trueProbPct, setTrueProbPct, oddsFormat, setOddsFormat,
    americanOddsInput, setAmericanOddsInput, decimalOddsInput, setDecimalOddsInput,
    kellyFraction, setKellyFraction, simMatchupLabel
  };

  const isReal = source === 'real';
  const isLive = source === 'live';

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 font-sans selection:bg-cyan-500/30 selection:text-cyan-200 flex flex-col">
      <header className="border-b border-[#1E293B] bg-[#0D131F]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-cyan-500 to-emerald-500 p-[1px] shadow-lg shadow-cyan-500/10">
                <div className="w-full h-full bg-[#0B0F17] rounded-[7px] flex items-center justify-center">
                  <Activity className="w-5 h-5 text-cyan-400" />
                </div>
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-lg sm:text-xl font-bold tracking-wider text-white">ROCK CITY READ</h1>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-semibold uppercase tracking-widest bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">
                    <Cpu className="w-3 h-3" />
                    POWERED BY QISO
                  </span>
                </div>
                <p className="text-xs text-slate-400 tracking-wide mt-0.5">Read the Data. Understand the Market. Decode the Game.</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
              <div className="flex rounded-lg bg-[#0B0F17] p-0.5 border border-[#1E293B] text-[11px] font-mono" role="group" aria-label="Data source">
                {['live', 'real', 'mock'].map((s) => (
                  <button
                    key={s}
                    onClick={() => switchSource(s)}
                    disabled={s !== 'live' && !DATASETS[s]}
                    aria-pressed={source === s}
                    title={DATASETS[s] ? '' : 'Real data not available in this build'}
                    className={`px-2.5 py-1 rounded-md uppercase tracking-wider transition-all ${
                      source === s ? (s === 'real' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300') : 'text-slate-400 hover:text-slate-200'
                    } ${DATASETS[s] ? 'cursor-pointer' : 'opacity-40 cursor-not-allowed'}`}
                  >
                    {s === 'real' ? 'Archive' : s}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-[#121826] border border-[#1E293B] text-xs font-mono" data-testid="engine-status">
                <span className="relative flex h-2 w-2">
                  {isReal && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>}
                  <span className={`relative inline-flex rounded-full h-2 w-2 ${isReal ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
                </span>
                <span className={`${isReal ? 'text-emerald-400' : 'text-amber-400'} font-semibold`}>{isLive ? 'QISO live feed' : 'Historical / demo'}</span>
                <span className="text-slate-600">|</span>
                <span className="text-cyan-400">{isLive ? 'See feed status below' : 'Not current'}</span>
              </div>
            </div>
          </div>

          <nav className="flex items-center gap-1.5 mt-4 overflow-x-auto pb-1 no-scrollbar">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-all cursor-pointer ${
                    isActive
                      ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40 shadow-sm shadow-cyan-500/10'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-[#121826] border border-transparent'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-cyan-400' : 'text-slate-500'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <div className={`border-b text-xs font-mono ${isReal ? 'bg-emerald-500/5 border-emerald-500/20 text-emerald-200' : 'bg-amber-500/10 border-amber-500/30 text-amber-200'}`} data-testid="source-banner">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-start gap-2">
          <span className={`shrink-0 px-1.5 py-0.5 rounded font-bold ${isReal ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
            {isLive ? 'LIVE FEED' : isReal ? 'ARCHIVE' : 'MOCK DATA'}
          </span>
          <span className="leading-relaxed">
            {isLive ? 'Current forecasts only. Historical and demo data are separate.' : data.banner}
            {isReal && REAL_META.generatedAt ? ` Built ${new Date(REAL_META.generatedAt).toLocaleString()}.` : ''}
          </span>
        </div>
      </div>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <section aria-label="External scores source" className="mb-4 rounded-lg border border-[#1E293B] bg-[#121826] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-white">SharpDataOS — College Basketball Scores</h2>
              <p className="text-xs text-slate-400 mt-1">External website • automated data feed not verified</p>
            </div>
            <a href="https://www.sharpdataos.com/cbb/scores" target="_blank" rel="noopener noreferrer" className="inline-flex items-center rounded-lg border border-cyan-500/40 px-4 py-3 text-sm font-medium text-cyan-300">Open SharpDataOS Scores</a>
          </div>
          {!isLive && <a href="https://www.sharpdataos.com/cbb/scores?date=2026-12-03&amp;season=2026" target="_blank" rel="noopener noreferrer" className="inline-block mt-2 text-xs text-slate-300 underline">December 3, 2026 scorecard</a>}
        </section>
        {activeTab === 'slate' && isLive && <LiveForecasts />}
        {activeTab === 'slate' && isLive && <ExternalForecasts />}
        {activeTab === 'slate' && !isLive && (
          <SlateTab data={data} selectedSport={selectedSport} setSelectedSport={setSelectedSport}
                    onInspect={setSelectedMatchup} onSend={handleSendToSimulator} />
        )}
        {activeTab === 'calculator' && <CalculatorTab calc={calc} />}
        {isLive && ['calibration','research','parlay','architecture'].includes(activeTab) && <p className="mb-4 text-amber-300">Historical snapshot tools — not current forecasts. Select Archive to inspect these records.</p>}
        {activeTab === 'calibration' && !isLive && <CalibrationTab data={data} />}
        {activeTab === 'research' && !isLive && <ResearchTab data={data} />}
        {activeTab === 'parlay' && !isLive && <ParlayTab data={data} />}
        {activeTab === 'architecture' && !isLive && <ArchitectureTab data={data} />}
      </main>

      <MatchupModal matchup={selectedMatchup} onClose={closeModal} onSend={handleSendToSimulator} />

      <footer className="border-t border-[#1E293B] bg-[#0B0F17] py-4 px-4 sm:px-6 lg:px-8 mt-10">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 font-mono">
          <div>ROCK CITY READ — POWERED BY QISO • QUANTITATIVE SPORTS INTELLIGENCE</div>
          <div>EVIDENCE OVER EMOTION • PAPER RESEARCH ONLY, NOT BETTING ADVICE</div>
        </div>
      </footer>
    </div>
  );
}
