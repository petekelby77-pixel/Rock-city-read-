import React,{useState,useEffect,useRef} from 'react';
import {Cpu,Activity,Target,Mic,Database,TrendingUp} from 'lucide-react';
export default function CommandCenter({data,meta,onTab,onSport,onInspect}){
 const [query,setQuery]=useState(''),[message,setMessage]=useState(''),[listening,setListening]=useState(false);
 const speech=useRef(null);
 useEffect(()=>()=>{if(speech.current){speech.current.onend=null;speech.current.onresult=null;speech.current.onerror=null;speech.current.abort();}},[]);
 const real=data.id==='real';
 const rows=data.matchups.filter(m=>Number.isFinite(m.qisoWinProb)&&Number.isFinite(m.marketNoVigProb));
 const ranked=[...rows].sort((a,b)=>Math.abs(b.qisoWinProb-b.marketNoVigProb)-Math.abs(a.qisoWinProb-a.marketNoVigProb));
 const sports=[...new Set([...data.matchups,...data.modelOnly].map(m=>m.sport))];
 const run=(raw)=>{const q=raw.trim().toLowerCase();if(!q)return;
 if(/raiders/.test(q)){onTab('research');setMessage('Opened research; Raiders-specific analysis is not guaranteed in this dataset.');return;}
 if(/simulator|calculator|run qiso/.test(q)){onTab('calculator');setMessage('Opened local simulator; no new server forecast was requested.');return;}
 if(/performance|calibration|accuracy/.test(q)){onTab('calibration');return;}
 if(/research|insight/.test(q)){onTab('research');return;}
 if(/architecture|pipeline/.test(q)){onTab('architecture');return;}
 if(/parlay/.test(q)){onTab('parlay');return;}
 const sport=sports.find(s=>q.includes(s.toLowerCase()));if(sport){onSport(sport);return;}
 if(/dashboard|slate|prediction/.test(q)){onSport('ALL');return;}
 const match=rows.find(m=>q.includes(String(m.pickSide).toLowerCase())||String(m.pickSide).toLowerCase().includes(q));if(match){onInspect(match);return;}
 setMessage('Try NFL, research, simulator, calibration, or a quoted team name.');};
 const voice=()=>{const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;if(!Recognition){setMessage('Voice recognition is unavailable in this browser. Type a command instead.');return;}if(listening)return;
 try{const rec=new Recognition();speech.current=rec;rec.lang='en-US';rec.interimResults=false;rec.onresult=e=>{const t=e.results[0][0].transcript;setQuery(t);run(t);};rec.onerror=()=>{setListening(false);setMessage('Microphone unavailable or permission denied. Type a command instead.');};rec.onend=()=>setListening(false);rec.start();setListening(true);}catch{setListening(false);setMessage('Voice recognition could not start.');}};
 return <section className="rcr-command" aria-label="QISO command center">
 <article className="rcr-visual rcr-command-search"><h2><Cpu/> QISO COMMAND CENTER</h2><p>Navigate using voice or text. Commands open existing research tools, not a server-side AI agent.</p><form onSubmit={e=>{e.preventDefault();run(query);}}><input aria-label="QISO command" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Show NFL predictions"/><button type="submit">Open</button><button type="button" onClick={voice} disabled={listening} aria-label="Voice command"><Mic size={17}/>{listening?'Listening':'Voice'}</button></form><p role="status">{message}</p></article>
 <article className="rcr-visual"><h2><Database/> DATA VERIFICATION</h2><p>{real?(meta.engineStatus==='connected'?'Engine snapshot received; market feed not verified.':meta.engineStatus==='loading'?'Connecting to prediction engine.':'Engine unavailable; stored historical data only.'):'Illustrative demo; not real forecasts.'}</p><dl className="rcr-facts"><dt>Engine generated</dt><dd>{real&&meta.engineGeneratedAt?new Date(meta.engineGeneratedAt).toLocaleString():'Unavailable'}</dd><dt>Build timestamp</dt><dd>{real&&meta.generatedAt?new Date(meta.generatedAt).toLocaleString():'Unavailable'}</dd><dt>Quoted matchups</dt><dd>{data.matchups.length}</dd><dt>Unquoted forecasts</dt><dd>{data.modelOnly.length}</dd><dt>Injuries / lineups</dt><dd>Not verified</dd></dl>{real&&Array.isArray(meta.warnings)&&meta.warnings.slice(0,3).map((w,i)=><p key={i}>{typeof w==='string'?w:JSON.stringify(w)}</p>)}<button onClick={()=>onTab('architecture')}>Inspect pipeline</button></article>
 <article className="rcr-visual"><h2><TrendingUp/> QISO SIGNAL REVIEW</h2><p>Largest absolute model–market probability gaps, not validated predictive advantages.</p>{ranked.slice(0,4).map((m,i)=><button className="rcr-signal-row" key={m.id||i} onClick={()=>onInspect(m)}><span>{m.pickSide}</span><strong className={m.qisoWinProb>=m.marketNoVigProb?'text-emerald-400':'text-rose-400'}>{((m.qisoWinProb-m.marketNoVigProb)*100).toFixed(1)} pp</strong></button>)}{!ranked.length&&<p>No matched quotes available.</p>}</article>
 <article className="rcr-visual"><h2><Target/> MIR · HUMAN VS AI</h2><p>Measure Intuition Mathematically</p><div className="rcr-metrics"><div><span>HUMAN</span><strong>1–0</strong></div><div><span>AI</span><strong>0–1</strong></div></div><p>Test #001 · Raiders vs Browns · user-reported result, not independently verified. One test is insufficient to establish accuracy.</p></article>
 <article className="rcr-visual"><h2><Activity/> PERFORMANCE TRACKER</h2><div className="rcr-metrics">{data.kpis.slice(0,4).map(k=><div key={k.label}><span>{k.label}</span><strong>{k.value}</strong></div>)}</div><p>{real?'Stored evaluation and paper-only ledger results.':'Demo metrics only.'}</p><button onClick={()=>onTab('calibration')}>Full calibration report</button></article>
 </section>
}