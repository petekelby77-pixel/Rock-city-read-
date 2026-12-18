import React,{useState,useEffect} from 'react';
export default function IntuitionPanel({snapshot}){
 const [id,setId]=useState(''),[home,setHome]=useState(''),[away,setAway]=useState(''),[draw,setDraw]=useState(''),[entry,setEntry]=useState(null);
 const rows=snapshot?.rows||[],game=rows.find(r=>r.id===id);
 const storageKey='rcr-intuition-ledger-v1';
 const [ledger,setLedger]=useState(()=>{try{const v=JSON.parse(localStorage.getItem(storageKey)||'[]');return Array.isArray(v)?v:[];}catch{return [];}});
 const [saved,setSaved]=useState('');
 const [results,setResults]=useState({}),[resultStatus,setResultStatus]=useState('Checking verified results…');
 useEffect(()=>{
  if(!ledger.length){setResultStatus('No recorded predictions yet.');return;}
  let active=true;const controller=new AbortController();
  const base='https://raw.githubusercontent.com/petekelby77-pixel/Rock-city-read-/backup/qiso-snapshots/settlements/';
  const timeout=setTimeout(()=>controller.abort(),30000);
  const read=async path=>{const r=await fetch(base+path,{signal:controller.signal,cache:'no-store'});if(!r.ok)throw Error('Unavailable');return r.json();};
  (async()=>{
   const index=await read('index.json');
   if(!Array.isArray(index.cohorts))throw Error('Invalid index');
   const groups=index.cohorts.filter(x=>typeof x.archive==='string'&&/^\d{4}-\d{2}-\d{2}T\d{6}(\.\d+)?Z\.json$/.test(x.archive)&&x.settled_count>0&&ledger.some(l=>Date.parse(l.generatedAt)===Date.parse(x.generated_at_utc)));
   const reports=await Promise.allSettled(groups.map(x=>read('cohorts/'+x.archive)));
   const found={};
   for(const l of ledger){
    if(!(Date.parse(l.generatedAt)<=Date.parse(l.recordedAt)&&Date.parse(l.recordedAt)<Date.parse(l.startUtc)))continue;
    const matches=reports.filter(x=>x.status==='fulfilled'&&Date.parse(x.value.generated_at_utc)===Date.parse(l.generatedAt)).flatMap(x=>Array.isArray(x.value.settled)?x.value.settled:[]).filter(x=>x.key===l.id.replace('-',':')&&x.source==='espn'&&Date.parse(x.start_utc)===Date.parse(l.startUtc)&&Number.isInteger(x.home_score)&&x.home_score>=0&&Number.isInteger(x.away_score)&&x.away_score>=0&&x.p_home===l.model[0]&&x.p_away===l.model[1]&&x.p_draw===l.model[2]);
    if(matches.length&&matches.every(x=>x.home_score===matches[0].home_score&&x.away_score===matches[0].away_score)){const x=matches[0];found[l.id]={outcome:x.home_score>x.away_score?0:x.away_score>x.home_score?1:2,home:x.home_score,away:x.away_score};}
   }
   if(active){setResults(found);setResultStatus(reports.some(x=>x.status==='rejected')?'Some evidence unavailable; unmatched games remain pending.':'Verified score matching complete.');}
  })().catch(()=>{if(active)setResultStatus('Score evidence unavailable; no new results claimed.');}).finally(()=>clearTimeout(timeout));
  return()=>{active=false;clearTimeout(timeout);controller.abort();};
 },[ledger]);
 const measured=ledger.filter(l=>results[l.id]&&['model','q','hybrid'].every(k=>Array.isArray(l[k])&&l[k].length===3&&l[k].every(x=>Number.isFinite(x)&&x>=0&&x<=1)&&Math.abs(l[k].reduce((a,b)=>a+b,0)-1)<1e-6));
 const metrics=k=>{const unique=measured.filter(l=>l[k].filter(x=>x===Math.max(...l[k])).length===1);const correct=unique.filter(l=>l[k].indexOf(Math.max(...l[k]))===results[l.id].outcome).length;return {accuracy:unique.length?(100*correct/unique.length).toFixed(1)+'% ('+correct+'/'+unique.length+')':'Not measured',brier:measured.length?(measured.reduce((s,l)=>s+l[k].reduce((a,p,i)=>a+(p-(i===results[l.id].outcome?1:0))**2,0),0)/measured.length).toFixed(3):'Not measured'};};

 function record(){if(!valid||Date.parse(game.startUtc)<=Date.now())return;const p=[game.pHome,game.pAway,game.pDraw], h=q.map(v=>v/100), key=game.id; if(ledger.some(x=>x.id===key)){setSaved('Original entry already recorded; it will not be overwritten.');return;} const row={id:key,sport:game.sport,home:game.home,away:game.away,startUtc:game.startUtc,generatedAt:snapshot.generatedAt,recordedAt:new Date().toISOString(),q:h,model:p,hybrid:p.map((v,i)=>.9*v+.1*h[i]),result:null};const next=[...ledger,row];try{localStorage.setItem(storageKey,JSON.stringify(next));setLedger(next);setEntry(row);setSaved('Saved on this device.');}catch{setSaved('Storage unavailable; entry not saved.');}}
 function exportLedger(){const a=document.createElement('a');const url=URL.createObjectURL(new Blob([JSON.stringify(ledger,null,2)],{type:'application/json'}));a.href=url;a.download='rock-city-intuition-ledger.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 const values=[home,away,draw],q=values.map(Number);
 const valid=game&&Date.parse(game.startUtc)>Date.now()&&values.every(v=>v.trim()!== '')&&q.every(v=>Number.isFinite(v)&&v>=0&&v<=100)&&Math.abs(q.reduce((a,b)=>a+b,0)-100)<1e-8;
 const active=entry&&game&&entry.id===game.id&&entry.generatedAt===snapshot.generatedAt&&Date.parse(game.startUtc)>Date.now();
 return <section className="rounded-lg border border-[#665333] p-4 space-y-3"><h3 className="rcr-gold font-bold">Rock City Intuition — QISO Hybrid</h3><p>Experimental paper research: 90% QISO, 10% manually entered intuition. No proven predictive improvement. Original pregame entries are stored on this browser only; export for backup. Final scores are matched against published QISO evidence. No server audit yet.</p>{!rows.length?<p>Fresh engine forecasts unavailable.</p>:<><label>Upcoming matchup <select className="bg-[#121826] w-full p-2" value={id} onChange={e=>{setId(e.target.value);setEntry(null);}}><option value="">Choose matchup</option>{rows.map(r=><option key={r.id} value={r.id}>{r.sport}: {r.away} @ {r.home}</option>)}</select></label>{game&&<><p>Enter independent probabilities totaling 100%.</p>{[['Home',home,setHome],['Away',away,setAway],['Draw',draw,setDraw]].map(([label,v,set])=><label key={label} className="block">{label} % <input className="bg-[#121826] p-2" type="number" min="0" max="100" value={v} onChange={e=>{set(e.target.value);setEntry(null);}}/></label>)}<button className="rcr-refresh" disabled={!valid} onClick={record}>Record intuition and compare</button>{active&&<><p>Recorded entry: {entry.recordedAt}</p><table className="w-full text-sm"><thead><tr><th>Outcome</th><th>QISO</th><th>Intuition</th><th>Hybrid</th></tr></thead><tbody>{['Home','Away','Draw'].map((k,i)=>{const p=[game.pHome,game.pAway,game.pDraw][i],h=entry.q[i];return <tr key={k}><td>{k}</td><td>{(100*p).toFixed(1)}%</td><td>{(100*h).toFixed(1)}%</td><td>{(100*(.9*p+.1*h)).toFixed(1)}%</td></tr>})}</tbody></table></>}</>}</>}<p role="status">{saved}</p><div className="rounded-lg border border-slate-700 p-3"><h4 className="rcr-gold font-semibold">Verified comparison</h4><p className="text-xs text-slate-400">{measured.length} matched games on this device. {resultStatus} Small samples do not establish predictive improvement.</p><table className="w-full text-sm"><thead><tr><th>Method</th><th>Accuracy</th><th>Brier ↓</th></tr></thead><tbody>{[['QISO','model'],['Intuition','q'],['Hybrid','hybrid']].map(([label,k])=>{const m=metrics(k);return <tr key={k}><td>{label}</td><td>{m.accuracy}</td><td>{m.brier}</td></tr>})}</tbody></table></div><h4 className="font-semibold">Intuition research ledger ({ledger.length})</h4><button className="rcr-refresh" disabled={!ledger.length} onClick={exportLedger}>Export original records</button>{ledger.length>0&&<ul className="text-sm">{ledger.slice(-10).reverse().map(r=><li key={r.id}>{r.sport}: {r.away} @ {r.home} · {r.recordedAt} · {results[r.id]?'Final '+results[r.id].away+'–'+results[r.id].home:'pending verified outcome'}</li>)}</ul>}</section>
}
