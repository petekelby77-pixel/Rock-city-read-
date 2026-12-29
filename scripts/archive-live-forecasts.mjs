import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const source='https://rock-city-read-model-only.onrender.com/api/forecasts';
const root=path.resolve('qiso-inputs/forecast-archive');
const res=await fetch(source,{signal:AbortSignal.timeout(120000),redirect:'error',cache:'no-store'});
if(!res.ok) throw Error('Forecast API HTTP '+res.status);
const data=await res.json();
const captured=new Date();
const generated=Date.parse(data.generated_at_utc);
if(!Number.isFinite(generated)||generated>+captured||+captured-generated>86400000) throw Error('Stale or invalid snapshot');
if(!Array.isArray(data.forecasts)||!data.forecasts.length) throw Error('No forecasts');
const seen=new Set();
for(const f of data.forecasts){
 const id=f.sport+':'+f.event_id;
 const start=Date.parse(f.start_utc);
 const p=[f.p_home,f.p_away,f.p_draw];
 if(!f.sport||!f.event_id||seen.has(id)||f.pregame_verified!==true||!Number.isFinite(start)||start<=+captured||p.some(v=>!Number.isFinite(v)||v<0||v>1)||Math.abs(p.reduce((a,b)=>a+b,0)-1)>0.002||![f.home_score,f.away_score].every(v=>Number.isFinite(v)&&v>=0)) throw Error('Invalid forecast '+id);
 seen.add(id);
}
const payload={source,captured_at_utc:captured.toISOString(),generated_at_utc:data.generated_at_utc,forecasts:data.forecasts};
const digest=crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
fs.mkdirSync(root,{recursive:true});
const filename=path.join(root,captured.toISOString().replace(/[:.]/g,'-')+'-'+digest+'.json');
fs.writeFileSync(filename,JSON.stringify({...payload,sha256:digest},null,2)+'\n',{flag:'wx'});
console.log('Archived '+data.forecasts.length+' pregame forecasts: '+filename);
