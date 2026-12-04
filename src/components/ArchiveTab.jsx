import React,{useEffect,useState} from 'react';
const base='https://raw.githubusercontent.com/petekelby77-pixel/Rock-city-read-/backup/qiso-snapshots/backups/qiso/';
const first='2026-12-03T230025.247848Z.json';
const indexUrl='https://api.github.com/repos/petekelby77-pixel/Rock-city-read-/contents/backups/qiso?ref=backup%2Fqiso-snapshots';
const validFile=n=>typeof n==='string'&&/^\d{4}-\d{2}-\d{2}T\d{6}(?:\.\d{1,6})?Z\.json$/.test(n);
export default function ArchiveTab(){
 const [rows,setRows]=useState([]),[generated,setGenerated]=useState(''),[status,setStatus]=useState('loading'),[sport,setSport]=useState('ALL'),[search,setSearch]=useState(''),[page,setPage]=useState(0);
 const [files,setFiles]=useState([first]),[selected,setSelected]=useState(first),[indexStatus,setIndexStatus]=useState('checking');
 useEffect(()=>{const c=new AbortController();const timer=setTimeout(()=>c.abort(),10000);fetch(indexUrl,{signal:c.signal}).then(r=>{if(!r.ok)throw Error('Index unavailable');return r.json()}).then(list=>{if(!Array.isArray(list))throw Error('Invalid index');const names=[...new Set([first,...list.filter(x=>x.type==='file'&&validFile(x.name)).map(x=>x.name)])].sort().reverse();setFiles(names);setIndexStatus('ready')}).catch(()=>setIndexStatus('fallback')).finally(()=>clearTimeout(timer));return()=>{clearTimeout(timer);c.abort()}},[]);
 useEffect(()=>{const controller=new AbortController();setRows([]);setGenerated('');setStatus('loading');setPage(0);fetch(base+selected,{signal:controller.signal,cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Archive unavailable');return r.json()}).then(p=>{
 const t=Date.parse(p.generated_at_utc), seen=new Set();
 if(!Number.isFinite(t)||!Array.isArray(p.forecasts)||!p.forecasts.length||(selected===first&&p.forecasts.length!==452))throw Error('Archive invalid');
 for(const f of p.forecasts){const id=f.sport+':'+f.event_id;if(!['nfl','nba','nhl','cbb','cfb','soccer'].includes(f.sport)||![f.home_score,f.away_score].every(Number.isFinite)||!f.pregame_verified||!f.event_id||seen.has(id)||!(Date.parse(f.start_utc)>t)||![f.p_home,f.p_away,f.p_draw].every(v=>typeof v==='number'&&v>=0&&v<=1)||Math.abs(f.p_home+f.p_away+f.p_draw-1)>.001)throw Error('Archive invalid');seen.add(id)}
 setRows(p.forecasts);setGenerated(p.generated_at_utc);setStatus('ready');
 }).catch(()=>{if(!controller.signal.aborted)setStatus('unavailable')});return()=>controller.abort()},[selected]);
 const filtered=rows.filter(f=>(sport==='ALL'||f.sport===sport)&&((f.home_name||f.home_team||'')+' '+(f.away_name||f.away_team||'')).toLowerCase().includes(search.toLowerCase()));
 return <section className="rounded-xl border border-[#65532f] p-4 bg-[#111722]" aria-label="Historical forecast archive">
 <h2 className="rcr-gold text-lg font-bold">Historical Forecast Archive</h2>
 <p className="text-sm text-slate-300 my-2">Read-only database backup • Original pregame forecasts, not current predictions or settled results. Market data and outcomes are not included.</p>
 <p role="status" className="text-sm my-2">{status==='ready'?rows.length+' archived forecasts · Generated '+generated:status==='loading'?'Loading verified historical snapshot…':'Historical archive unavailable'}</p>
 <a className="rcr-gold underline text-sm" href={base+selected} target="_blank" rel="noreferrer">Open original archived JSON</a>
 <div className="my-3"><label className="text-sm">Archive snapshot <select aria-label="Select historical snapshot" className="border rounded bg-[#0B0F17] p-2" value={selected} onChange={e=>setSelected(e.target.value)}>{files.map(n=><option key={n} value={n}>{n.replace('.json','')}</option>)}</select></label><p className="text-xs text-slate-400">{indexStatus==='ready'?'Backup index checked':indexStatus==='fallback'?'Index unavailable; showing known backup only':'Checking backup index…'}</p></div>
 <div className="flex flex-wrap gap-2 my-4"><input aria-label="Search archived teams" className="border rounded bg-[#0B0F17] p-2" placeholder="Search teams" value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}}/><select aria-label="Filter archived sports" className="border rounded bg-[#0B0F17] p-2" value={sport} onChange={e=>{setSport(e.target.value);setPage(0)}}>{['ALL','nfl','nba','nhl','cbb','cfb','soccer'].map(s=><option key={s} value={s}>{s.toUpperCase()}</option>)}</select></div>
 <div className="grid gap-2">{filtered.slice(page*20,page*20+20).map(f=><article key={f.sport+':'+f.event_id} className="border border-[#374151] rounded p-3"><small>{f.sport.toUpperCase()} · {f.start_utc}</small><p className="font-semibold">{f.away_name||f.away_team} @ {f.home_name||f.home_team}</p><p className="text-sm">Away {(100*f.p_away).toFixed(1)}% · Home {(100*f.p_home).toFixed(1)}% · Draw {(100*f.p_draw).toFixed(1)}%</p><small>Original projection: {f.away_score} – {f.home_score} · Outcome unverified</small></article>)}</div>
 <div className="flex gap-3 items-center my-3"><button disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous</button><span>{filtered.length?Math.min(page*20+1,filtered.length):0}–{Math.min(page*20+20,filtered.length)} of {filtered.length}</span><button disabled={(page+1)*20>=filtered.length} onClick={()=>setPage(p=>p+1)}>Next</button></div>
 </section>
}
