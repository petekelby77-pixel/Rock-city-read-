import React, { useState, useCallback, useEffect } from 'react';
import headerEmblem from './assets/rock-city-read-microchip.webp?inline';
import { TrendingUp, Calculator, Target, Cpu, Ticket, FlaskConical } from 'lucide-react';
import IntelligenceGraphics, { CrownMark } from './components/IntelligenceGraphics.jsx';
import IntuitionPanel from './components/IntuitionPanel.jsx';
import CommandCenter from './components/CommandCenter.jsx';
import { useEngineSnapshot } from './data/engineSnapshot.js';
import SlateTab from './components/SlateTab.jsx';
import CalculatorTab from './components/CalculatorTab.jsx';
import CalibrationTab from './components/CalibrationTab.jsx';
import ArchitectureTab from './components/ArchitectureTab.jsx';
import ParlayTab from './components/ParlayTab.jsx';
import ResearchTab from './components/ResearchTab.jsx';
import ArchiveTab from './components/ArchiveTab.jsx';
import SettlementPanel from './components/SettlementPanel.jsx';
import MatchupModal from './components/MatchupModal.jsx';
import { DATASETS, DEFAULT_SOURCE, REAL_AVAILABLE, REAL_META } from './data/datasets.js';
import { americanToDecimal, decimalToAmerican } from './lib/odds.js';

const TABS = [
  { id: 'home', label: 'Home', icon: Cpu },
  { id: 'slate', label: 'Live Predictions', icon: TrendingUp },
  { id: 'intuition', label: 'Intuition Lab', icon: Target },
  { id: 'calculator', label: 'Calculator', icon: Calculator },
  { id: 'calibration', label: 'Accuracy & Results', icon: Target },
  { id: 'research', label: 'Research', icon: FlaskConical },
  { id: 'archive', label: 'Forecast Archive', icon: Target },
  { id: 'parlay', label: 'Paper Cards', icon: Ticket },
  { id: 'architecture', label: 'System & Data', icon: Cpu }
];

const DEPARTMENTS = [
  {id:'home',label:'Home',icon:Cpu,tabs:['home']},
  {id:'slate',label:'Predictions',icon:TrendingUp,tabs:['slate','calculator','parlay']},
  {id:'calibration',label:'Performance',icon:Target,tabs:['calibration','archive']},
  {id:'intuition',label:'Intuition Lab',icon:Target,tabs:['intuition']},
  {id:'research',label:'Research',icon:FlaskConical,tabs:['research','architecture','tools','graphics']}
];
TABS.push({id:'tools',label:'Command Center',icon:Cpu},{id:'graphics',label:'Intelligence Graphics',icon:TrendingUp});
const initialSource = () => {
  const h = typeof window !== 'undefined' ? window.location.hash.replace('#', '') : '';
  const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('tab') : null;
  const path = typeof window !== 'undefined' ? window.location.pathname.replace(/\/+$/, '') : '';
  const route = path === '/intuition' ? 'intuition' : null;
  const tab = route || (TABS.some(t => t.id === q) ? q : TABS.some(t => t.id === h) ? h : 'home');
  return { source: h === 'mock' ? 'mock' : 'real', tab };
};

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

  const engine = useEngineSnapshot(source === 'real');
  const base = DATASETS[source] ?? DATASETS.real;
  const snap = source === 'real' && engine.status === 'connected' ? engine.snapshot : null;
  const directEngine = snap?.source === 'Render engine';
  const feedLabel = snap ? (directEngine ? 'Engine endpoint reachable' : 'Published feed reachable') : engine.status === 'loading' ? 'Checking forecast sources' : 'Forecasts unavailable or stale';
  const generatedLabel = snap ? new Date(snap.generatedAt).toLocaleString('en-US',{timeZone:'America/Los_Angeles',timeZoneName:'short'}) : 'Unavailable';
  const data = snap ? {...base, modelOnly:snap.rows, banner:feedLabel+' · Source: '+snap.source+' · Forecasts generated '+generatedLabel+' · Upcoming model-only forecasts; market prices and advanced inputs unverified. Historical research remains separate.', header:{engine:'QISO · '+feedLabel,cal:'HISTORICAL METRICS ONLY'}} : source === 'real' ? {...base,matchups:[],modelOnly:[],header:{engine:'QISO · '+feedLabel,cal:'HISTORICAL METRICS ONLY'},banner:(engine.status==='loading'?'Connecting to QISO engine. ':'Engine unavailable. ')+'Historical archive only; no live forecasts or quotes.'} : base;

  useEffect(() => {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${source}`);
  }, [source]);

  const switchSource = (next) => {
    if (next === source || !DATASETS[next]) return;
    setSource(next);
    setSelectedSport('ALL');
    setSelectedMatchup(null);
  };

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.pathname.replace(/\/+$/, '') === '/intuition') url.pathname = '/';
    url.searchParams.set('tab', activeTab);
    if (activeTab === 'intuition' && source === 'real') url.hash = 'intuition';
    else url.hash = source;
    window.history.replaceState(null, '', url);
  }, [activeTab, source]);

  const navigateTab = (tab) => {
    setActiveTab(tab);
    setSelectedMatchup(null);
    requestAnimationFrame(() => window.scrollTo({top:0,behavior:'auto'}));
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
  const outage = isReal && engine.status !== 'connected';
  const department = DEPARTMENTS.find(d=>d.tabs.includes(activeTab)) || DEPARTMENTS[0];
  const historicalAccuracy = data.kpis.find(k=>/accuracy/i.test(k.label));

  return (
    <div className="rcr-shell min-h-screen bg-[#0B0F17] text-slate-100 font-sans selection:bg-cyan-500/30 selection:text-cyan-200 flex flex-col">
      <style>{` .rcr-mobile-nav{display:none}.rcr-home-hero{padding:12px 0 18px}.rcr-home-hero h2{font-size:clamp(24px,4vw,38px);font-weight:700;color:#f9edce}.rcr-home-hero p{font-size:12px;color:#c5bca8}.rcr-home .rcr-overview{grid-template-columns:repeat(3,minmax(0,1fr))}.rcr-subnav button{border:1px solid #8d7040;border-radius:9px;background:#15130f;color:#f1d8a0;padding:10px;min-height:48px;cursor:pointer}.rcr-section-picker{display:none}.rcr-subnav{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 20px}.rcr-subnav button[aria-current=page]{background:#4a3719;border-color:#f0cf83}.rcr-active-heading{margin-bottom:10px}.rcr-active-heading h2{font-size:21px;font-weight:700}.rcr-active-heading p{font-size:12px;color:#bdb5a6}.rcr-home .rcr-kpi strong{overflow-wrap:anywhere;font-size:clamp(17px,3vw,28px)}@media(max-width:900px){.rcr-sidebar{display:none!important}.rcr-shell .rcr-subnav,.rcr-shell .rcr-sport-strip{display:none}.rcr-section-picker{display:grid;gap:4px;margin:8px 0 16px;color:#f1d8a0;font-size:12px}.rcr-chip-control{position:relative;display:block;margin:0 6px}
.rcr-chip-control::before,.rcr-chip-control::after{content:"";position:absolute;top:9px;bottom:9px;width:7px;pointer-events:none;background:repeating-linear-gradient(to bottom,transparent 0 3px,#58bdff 3px 5px,transparent 5px 8px);filter:drop-shadow(0 0 2px #2e8dd9)}
.rcr-chip-control::before{left:-6px}.rcr-chip-control::after{right:-6px}
.rcr-chip-control select{display:block;width:100%;min-height:44px;border:1px solid #c08b55;border-radius:6px;background:linear-gradient(145deg,#25201a,#0c0d10 55%,#1d1712);color:#ffe2b3;padding:8px 12px;font-size:16px;box-shadow:inset 0 0 0 2px #0b0c0e,inset 0 0 0 3px #614326;color-scheme:dark}
.rcr-chip-control select:focus-visible{outline:2px solid #74c8ff;outline-offset:3px}
.rcr-shell .rcr-mobile-nav button[aria-current="page"]{border:1px solid #be8855;border-radius:6px;background:linear-gradient(150deg,#342619,#131215 65%);box-shadow:inset 0 0 0 2px #121013,inset 0 0 0 3px #624224}
.rcr-shell .rcr-mobile-nav button[aria-current="page"] svg{color:#83d0ff}.rcr-shell{padding-bottom:calc(76px + env(safe-area-inset-bottom))}.rcr-mobile-nav{position:fixed;z-index:35;bottom:0;left:0;right:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));background:#0c0d0e;border-top:1px solid #b29352;padding:5px 4px calc(5px + env(safe-area-inset-bottom));box-shadow:0 -4px 18px #0008}.rcr-mobile-nav button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:52px;color:#bbb7ad;font-size:10px;line-height:1.1;text-align:center;border-radius:7px}.rcr-mobile-nav button[aria-current=page]{color:#f9d78b;background:#302617}.rcr-home .rcr-overview{grid-template-columns:repeat(2,minmax(0,1fr))}.rcr-home .rcr-overview>div:last-child{grid-column:1/-1}.rcr-header .rcr-logo-frame{min-width:0;min-height:0}.rcr-header>div{padding-top:8px;padding-bottom:8px}}`}</style>
      <header className="rcr-header border-b border-[#1E293B] bg-[#0D131F]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="rcr-logo-frame rounded-lg p-[1px]" style={{width:'clamp(108px,34vw,208px)',height:'auto',aspectRatio:'640 / 374',flexShrink:0,overflow:'hidden'}}>
                <div className="w-full h-full bg-[#0B0F17] rounded-[7px] flex items-center justify-center">
                  <img
                    src={headerEmblem}
                    alt="Rock City Read emblem with a gold microchip and blue circuits"
                    width="640"
                    height="374"
                    className="block h-full w-full object-contain"
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="rcr-brand-wordmark" style={{fontFamily:'"Arial Black",Arial,sans-serif',fontSize:'clamp(16px,4.2vw,30px)',fontWeight:900,fontStyle:'italic',letterSpacing:'.055em',lineHeight:1.15,color:'#f5b27e',backgroundImage:'linear-gradient(175deg,#fff1d7 0%,#f6bd8c 25%,#ca794a 49%,#884322 51%,#eaa36c 76%,#ffd6ae 100%)',WebkitBackgroundClip:'text',backgroundClip:'text',WebkitTextFillColor:'transparent',filter:'drop-shadow(0 0 3px #e9bd4866)'}}>ROCK CITY READ<sup style={{fontSize:'.45em'}}>™</sup></h1>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-semibold uppercase tracking-widest" style={{color:'#69d7ff',background:'linear-gradient(180deg,#101b2d,#080b12)',border:'1px solid #da925f',borderTopColor:'#ff4958',borderBottomColor:'#36ee98',boxShadow:'0 -2px 7px #ff334455,0 2px 7px #20df8055,inset 0 0 8px #d78b5322'}}>
                    <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true" style={{flexShrink:0,filter:'drop-shadow(0 0 3px #00aaff)'}}><g stroke="#36c9ff" strokeWidth="1.5" strokeLinecap="round">{[8,16,24].map(n=><g key={n}><path d={`M${n} 2v5 M${n} 25v5 M2 ${n}h5 M25 ${n}h5`}/></g>)}</g><rect x="7" y="7" width="18" height="18" rx="3" fill="#06234c" stroke="#53d9ff" strokeWidth="1.6"/><rect x="12" y="12" width="8" height="8" rx="1.2" fill="#ffc94d" stroke="#fff2ad" strokeWidth=".9" style={{filter:'drop-shadow(0 0 2px #ffcc33)'}}/><path d="M13.5 14h5M14 13.5v5" stroke="#fff9d7" strokeWidth=".8"/></svg>
                    <span style={{fontFamily:'"Arial Black",Arial,sans-serif',fontWeight:900,fontStyle:'italic',letterSpacing:'.10em',color:'#60d9ff',backgroundImage:'linear-gradient(180deg,#e3faff 0%,#84eaff 28%,#22baff 48%,#0874d9 52%,#42cfff 78%,#b8f4ff 100%)',WebkitBackgroundClip:'text',backgroundClip:'text',WebkitTextFillColor:'transparent',filter:'drop-shadow(0 0 3px #00aaff88)'}}>POWERED BY QISO</span>
                  </span>
                </div>
                <p className="rcr-brand-tagline" style={{marginTop:6,marginBottom:2,fontFamily:'"Arial Black", "Arial", sans-serif',fontSize:'clamp(11px, 2.9vw, 20px)',fontWeight:900,fontStyle:'italic',letterSpacing:'0.085em',lineHeight:1.25,color:'#f6ad78',backgroundImage:'linear-gradient(178deg,#fff9ce 0%,#ffe479 24%,#d7a52c 49%,#986211 51%,#f2c34d 76%,#fff1a2 100%)',WebkitBackgroundClip:'text',backgroundClip:'text',WebkitTextFillColor:'transparent',filter:'drop-shadow(0 0 3px #d78b5366)',overflowWrap:'normal'}}>THE FUTURE OF PREDICTIVE INTELLIGENCE</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
              <div className="flex rounded-lg bg-[#0B0F17] p-0.5 border border-[#1E293B] text-[11px] font-mono" role="group" aria-label="Data source">
                {['real', 'mock'].map((s) => (
                  <button
                    key={s === 'real' ? 'Live' : 'Demo'}
                    onClick={() => switchSource(s)}
                    disabled={!DATASETS[s]}
                    aria-pressed={source === s}
                    title={DATASETS[s] ? '' : 'Real data not available in this build'}
                    className={`px-2.5 py-1 rounded-md uppercase tracking-wider transition-all ${
                      source === s ? (s === 'real' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300') : 'text-slate-400 hover:text-slate-200'
                    } ${DATASETS[s] ? 'cursor-pointer' : 'opacity-40 cursor-not-allowed'}`}
                  >
                    {s}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-[#121826] border border-[#1E293B] text-xs font-mono" data-testid="engine-status">
                <span className="relative flex h-2 w-2">
                  
                  <span className={`relative inline-flex rounded-full h-2 w-2 ${isReal && engine.status==='connected' ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
                </span>
                <span className={`${isReal ? 'text-emerald-400' : 'text-amber-400'} font-semibold`}>{data.header.engine}</span>
                <span className="text-slate-600">|</span>
                <span className="text-cyan-400">{data.header.cal}</span>
              </div>
            </div>
          </div>


        </div>
      </header>

      <div className={`border-b text-xs font-mono ${isReal ? 'bg-emerald-500/5 border-emerald-500/20 text-emerald-200' : 'bg-amber-500/10 border-amber-500/30 text-amber-200'}`} data-testid="source-banner">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-start gap-2">
          <span className={`shrink-0 px-1.5 py-0.5 rounded font-bold ${isReal ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
            {isReal ? 'REAL DATA' : 'MOCK DATA'}
          </span>
          <span className="leading-relaxed">
            {data.banner}
            {isReal && REAL_META.generatedAt ? ` Built ${new Date(REAL_META.generatedAt).toLocaleString()}.` : ''}
            {isReal && <div className="mt-2"><button className="rcr-refresh" disabled={engine.status==='loading'} onClick={engine.refresh}>{engine.status==='loading'?'Connecting…':'Refresh predictions'}</button> <span role="status">{engine.status==='connected'?feedLabel+' · '+snap.rows.length+' upcoming forecasts':engine.status==='unavailable'?'Forecasts unavailable or stale · archived fallback':'Checking forecast sources'}</span></div>}
          </span>
        </div>
      </div>

      <div className="rcr-workspace" style={{backgroundImage: "radial-gradient(ellipse at 85% 0%, rgba(184,155,89,.09), transparent 45%)"}}>
        <aside className="rcr-sidebar">
          <div className="rcr-sidebar-title">COMMAND CENTER</div>
          <nav aria-label="QISO navigation" className="rcr-nav flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {DEPARTMENTS.map((tab) => {
              const Icon = tab.icon;
              const isActive = department.id === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => navigateTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-all cursor-pointer ${
                    isActive
                      ? 'bg-amber-400/10 text-amber-200 border border-amber-400/40 shadow-sm shadow-amber-400/10'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-[#121826] border border-transparent'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-amber-300' : 'text-slate-500'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
          
        </aside>
      <main className="rcr-main flex-1 w-full px-4 sm:px-6 lg:px-8 py-6">
        <div id="rcr-active-content" className="rcr-active-heading"><h2>{TABS.find(t=>t.id===activeTab)?.label}</h2></div>
        {department.tabs.length > 1 && (
          <>
            <nav aria-label="Department tools" className="rcr-subnav">{department.tabs.map(id=><button key={id} type="button" aria-current={activeTab===id?'page':undefined} onClick={()=>navigateTab(id)}>{TABS.find(t=>t.id===id)?.label}</button>)}</nav>
            <label className="rcr-section-picker">
              {department.label} pages
              <span className="rcr-chip-control">
                <select value={activeTab} onChange={event => navigateTab(event.target.value)}>
                  {department.tabs.map(id => (
                    <option key={id} value={id}>{TABS.find(tab => tab.id === id)?.label}</option>
                  ))}
                </select>
              </span>
            </label>
          </>
        )}
        {activeTab==='home' && <section aria-label="Home overview" className="rcr-home"><div className="rcr-home-hero"><p className="rcr-gold">QISO • RESEARCH DASHBOARD</p><h2>Today at a glance</h2><p>Pacific time · {new Date().toLocaleDateString('en-US',{timeZone:'America/Los_Angeles'})} · {isReal?'Real data':'Illustrative demo'}</p></div><div className="rcr-overview"><div className="rcr-kpi"><span>UPCOMING FORECASTS</span><strong>{outage?'—':data.modelOnly.length+data.matchups.length}</strong><small>{outage?'Live feed unavailable':'All upcoming games, not only today'}</small></div><div className="rcr-kpi"><span>HISTORICAL ACCURACY</span><strong>{historicalAccuracy?.value??'—'}</strong><small>{historicalAccuracy?.note??'See performance report'}</small></div><div className="rcr-kpi"><span>FORECAST SOURCE STATUS</span><strong>{!isReal?'Demo':feedLabel}</strong><small>{snap?'Generated: '+generatedLabel+' · '+snap.source:'No current forecast confirmed'}</small></div></div></section>}
        {activeTab === 'tools' && <CommandCenter data={data} meta={{...REAL_META,engineStatus:engine.status,engineGeneratedAt:snap?.generatedAt}} onTab={setActiveTab} onSport={sport=>{setSelectedSport(sport);setActiveTab('slate');}} onInspect={setSelectedMatchup}/>}
        {activeTab === 'slate' && !outage && (
          <section className="rcr-overview" aria-label="Dataset overview">
            <div className="rcr-kpi"><span>QUOTED MATCHUPS</span><strong>{data.matchups.length}</strong><small>Market quotes in selected dataset</small></div>
            <div className="rcr-kpi"><span>MODEL-ONLY FORECASTS</span><strong>{data.modelOnly.length}</strong><small>No matched market price</small></div>
            <div className="rcr-kpi"><span>SPORTS COVERED</span><strong>{new Set([...data.matchups, ...data.modelOnly].map(m => m.sport)).size}</strong><small>In selected dataset</small></div>
            <div className="rcr-kpi"><span>DATA SOURCE</span><strong className={isReal ? 'text-emerald-400' : 'text-amber-400'}>{isReal ? 'REAL' : 'MOCK'}</strong><small>{isReal ? (snap ? snap.source : 'Historical archive') : 'Illustrative demo'}</small></div>
          </section>
        )}
        {activeTab === 'graphics' && !outage && <IntelligenceGraphics data={data} onInspect={setSelectedMatchup} />}
        {activeTab === 'slate' && (
          <SlateTab data={data} selectedSport={selectedSport} setSelectedSport={setSelectedSport}
                    onInspect={setSelectedMatchup} onSend={handleSendToSimulator} />
        )}
        {(activeTab === 'slate' || activeTab === 'graphics') && outage && <section aria-label="Outage protection" className="my-4"><p className="text-amber-300 mb-3">Live forecasts withheld. Historical backup only — not current predictions.</p><ArchiveTab /></section>}
        {activeTab === 'intuition' && <IntuitionPanel snapshot={snap}/>}
        {activeTab === 'calculator' && <CalculatorTab calc={calc} />}
        {activeTab === 'calibration' && <>{isReal && <SettlementPanel />}<CalibrationTab data={data} /></>}
        {activeTab === 'research' && <ResearchTab data={data} />}
        {activeTab === 'archive' && <ArchiveTab />}
        {activeTab === 'parlay' && <ParlayTab data={data} />}
        {activeTab === 'architecture' && <ArchitectureTab data={data} />}
      </main>
      </div>

      <MatchupModal matchup={selectedMatchup} onClose={closeModal} onSend={handleSendToSimulator} />

      <nav className="rcr-mobile-nav" aria-label="Mobile departments">{DEPARTMENTS.map(d=><button type="button" key={d.id} aria-current={department.id===d.id?'page':undefined} onClick={()=>navigateTab(d.id)}><d.icon size={21}/><span>{d.label}</span></button>)}</nav>
      <footer className="rcr-footer border-t border-[#1E293B] bg-[#0B0F17] py-4 px-4 sm:px-6 lg:px-8 mt-10">
        {activeTab==='slate' && <div className="rcr-sport-strip"><span className="rcr-gold">{isReal ? "FORECASTS" : "DEMO"}</span>{["NFL","NBA","NHL","CBB","CFB","SOCCER"].map(sport => { const available = [...data.matchups, ...data.modelOnly].some(m => m.sport === sport); return <button key={sport} aria-label={'Filter '+sport+' from footer'} type="button" disabled={!available} aria-pressed={activeTab === "slate" && selectedSport === sport} onClick={() => { setSelectedSport(sport); setActiveTab("slate"); window.scrollTo({top:0, behavior:"smooth"}); }} className="rcr-sport-button">{sport}</button>; })}<button type="button" onClick={() => { setActiveTab("calculator"); window.scrollTo({top:0, behavior:"smooth"}); }} className="rcr-simulator">QISO Simulator →</button></div>}
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 font-mono">
          <div>ROCK CITY READ — POWERED BY QISO • QUANTITATIVE SPORTS INTELLIGENCE</div>
          <div>EVIDENCE OVER EMOTION • PAPER RESEARCH ONLY, NOT BETTING ADVICE</div>
        </div>
      </footer>
    </div>
  );
}
