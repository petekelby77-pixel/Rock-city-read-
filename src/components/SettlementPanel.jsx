import React,{useEffect,useState} from 'react';
const base='https://raw.githubusercontent.com/petekelby77-pixel/Rock-city-read-/backup/qiso-snapshots/settlements/';
const validName=n=>typeof n==='string'&&/^\d{4}-\d{2}-\d{2}T\d{6}(\.\d+)?Z\.json$/.test(n);
export default function SettlementPanel(){
 const [report,setReport]=useState(null),[status,setStatus]=useState('loading'),[cohorts,setCohorts]=useState([]),[choice,setChoice]=useState('');
 useEffect(()=>{const c=new AbortController(),timer=setTimeout(()=>c.abort(),15000);
 fetch(base+'index.json',{signal:c.signal,cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Index unavailable');return r.json()}).then(p=>{
 if(!Array.isArray(p.cohorts)||p.cohorts.length!==p.archive_count||!p.cohorts.length||!p.cohorts.every(x=>validName(x.archive)&&Number.isFinite(Date.parse(x.generated_at_utc)))||new Set(p.cohorts.map(x=>x.archive)).size!==p.cohorts.length)throw Error('Invalid index');
 const rows=[...p.cohorts].sort((a,b)=>Date.parse(b.generated_at_utc)-Date.parse(a.generated_at_utc));if(!c.signal.aborted){setCohorts(rows);setChoice((rows.find(x=>Number.isInteger(x.settled_count)&&x.settled_count>0)||rows[0]).archive)}
 }).catch(()=>{if(!c.signal.aborted||c.signal.reason?.name==='TimeoutError')setChoice('legacy');else setChoice('legacy')}).finally(()=>clearTimeout(timer));return()=>{clearTimeout(timer);c.abort()}},[]);
 const url=base+(choice==='legacy'?'latest.json':'cohorts/'+choice);
 useEffect(()=>{if(!choice)return;let active=true;setStatus('loading');setReport(null);const c=new AbortController(),timer=setTimeout(()=>c.abort(),15000);
 fetch(url,{signal:c.signal,cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Unavailable');return r.json()}).then(p=>{
 const n=p.settled_count,total=p.forecast_count,sample=p.accuracy_sample,time=Date.parse(p.observed_at),v=p.void_count??0;
 if(!Number.isInteger(total)||total<1||!Number.isInteger(n)||n<0||!Number.isInteger(v)||v<0||n+v>total||p.pending_count!==total-n-v||!Number.isInteger(sample)||sample<0||sample>n||!Number.isFinite(time)||time>Date.now()||!Array.isArray(p.source_errors)||!Array.isArray(p.settled)||p.settled.length!==n||!Number.isFinite(Date.parse(p.generated_at_utc))|| (sample===0?p.accuracy!==null:!Number.isFinite(p.accuracy)||p.accuracy<0||p.accuracy>1)|| (n===0?(p.brier_3way!==null||p.log_loss!==null):(!Number.isFinite(p.brier_3way)||p.brier_3way<0||p.brier_3way>2||!Number.isFinite(p.log_loss)||p.log_loss<0)))throw Error('Invalid evidence');
 if(active){setReport(p);setStatus('ready')}
 }).catch(()=>{if(active)setStatus('unavailable')}).finally(()=>clearTimeout(timer));return()=>{active=false;clearTimeout(timer);c.abort()}},[choice,url]);
 const fmt=x=>x===null?'Not measured':x.toFixed(3);
 return <section aria-label="Prospective settlement evidence" className="bg-[#121826] border border-[#65532f] rounded-xl p-4 mb-4">
 <h2 className="text-lg font-semibold rcr-gold">Verified prospective performance</h2>
 <p className="text-sm text-slate-400">One forecast cohort at a time; repeated games across cohorts are not pooled. Separate from historical backtests and paper trading. Opens on the newest group with verified results when available.</p>
 {cohorts.length>0&&<label className="block my-2">Forecast group <select className="bg-slate-900 border border-slate-600 rounded p-2 max-w-full" value={choice} onChange={e=>setChoice(e.target.value)}>{cohorts.map(c=><option key={c.archive} value={c.archive}>{new Date(c.generated_at_utc).toLocaleString('en-US',{timeZone:'America/Los_Angeles'})} PT · {c.settled_count??0} settled / {c.forecast_count??'—'}</option>)}</select></label>}
 {cohorts.length>0&&<div className="flex flex-wrap gap-2 my-3"><button type="button" className="rounded border border-amber-400/40 px-3 py-2 text-sm text-amber-200" onClick={()=>setChoice((cohorts.find(x=>x.settled_count>0)||cohorts[0]).archive)}>Latest measured results</button><button type="button" className="rounded border border-slate-600 px-3 py-2 text-sm" onClick={()=>setChoice(cohorts[0].archive)}>Newest forecast group</button></div>}
 {choice==='legacy'&&<p className="text-amber-300 text-xs">Archive index unavailable; displaying original cohort only.</p>}
 {status==='ready'?<><p className="text-xs my-2">Forecast generated {report.generated_at_utc} · Results checked {report.observed_at} · {report.source_errors.length} source errors {Date.now()-Date.parse(report.observed_at)>172800000?'· Report older than 48 hours':''}</p><div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{[['Archived',report.forecast_count],['Settled',report.settled_count],['Pending',report.pending_count],['Void',report.void_count??0],['Accuracy',report.accuracy===null?'Not measured':(report.accuracy*100).toFixed(1)+'% (n='+report.accuracy_sample+')'],['Brier (3-way)',fmt(report.brier_3way)],['Log loss',fmt(report.log_loss)]].map(([label,value])=><div key={label} className="border border-slate-700 rounded p-3"><small>{label}</small><p className="font-semibold">{value}</p></div>)}</div>{report.settled_count===0&&<p className="text-amber-300 text-sm mt-2">No matched verified final scores yet.</p>}<a href={url} target="_blank" rel="noreferrer" className="underline text-sm">View settlement evidence</a></>:<p role="status">{status==='loading'?'Checking settlement evidence…':'Settlement evidence unavailable; no performance claim.'}</p>}
 </section>
}
