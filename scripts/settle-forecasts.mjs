import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const read=dir=>fs.readdirSync(dir).filter(n=>n.endsWith('.json')).sort().map(n=>({file:n,data:JSON.parse(fs.readFileSync(path.join(dir,n),'utf8'))}));
const forecasts=new Map(), results=new Map(), conflicts=new Set();
const key=f=>f.sport+':'+f.event_id;
for(const {file,data} of read('qiso-inputs/forecast-archive')){
 const {sha256,...payload}=data;
 if(crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex')!==sha256) throw Error('Archive digest mismatch');
 for(const f of payload.forecasts){
  const captured=Date.parse(payload.captured_at_utc), generated=Date.parse(payload.generated_at_utc), start=Date.parse(f.start_utc);
  const p=[f.p_home,f.p_away,f.p_draw];
  if(!f.event_id||!f.sport||!Number.isFinite(captured)||!Number.isFinite(generated)||!Number.isFinite(start)||generated>captured||captured>=start||f.pregame_verified!==true||p.some(v=>!Number.isFinite(v)||v<0||v>1)||Math.abs(p.reduce((a,b)=>a+b,0)-1)>0.002) throw Error('Invalid archived forecast');
  if(!forecasts.has(key(f))) forecasts.set(key(f),{f,file,sha256,captured_at_utc:payload.captured_at_utc,generated_at_utc:payload.generated_at_utc});
 }
}
const finals=new Set(['STATUS_FINAL','STATUS_FULL_TIME','STATUS_FINAL_OT','STATUS_FINAL_SO','STATUS_FINAL_AET']);
for(const {file,data} of read('qiso-inputs/final-score-evidence')){
 for(const r of data.verified){
  if(!finals.has(r.status)||![r.home_score,r.away_score].every(v=>Number.isSafeInteger(v)&&v>=0)||!r.source?.startsWith('https://site.api.espn.com/apis/site/v2/sports/')) throw Error('Invalid result evidence');
  const k=key(r), old=results.get(k)?.r;
  if(old&&(old.home_score!==r.home_score||old.away_score!==r.away_score||old.home_team!==r.home_team||old.away_team!==r.away_team)) conflicts.add(k);
  if(!old) results.set(k,{r,file});
 }
}
function outcome(home,away){return home>away?'home':away>home?'away':'draw';}
function prediction(f){
 const p={home:f.p_home,away:f.p_away,draw:f.p_draw};
 const best=Math.max(...Object.values(p));
 const top=Object.keys(p).filter(k=>p[k]===best);
 return top.length===1?top[0]:null;
}
if(outcome(3,2)!=='home'||outcome(2,3)!=='away'||outcome(2,2)!=='draw'||prediction({p_home:.5,p_away:.5,p_draw:0})!==null) throw Error('Settlement self-test failed');
const settled=[],pending=[],now=Date.now();
for(const [k,a] of forecasts){
 const evidence=results.get(k), f=a.f,r=evidence?.r;
 if(!r||conflicts.has(k)||String(r.home_team)!==String(f.home_team)||String(r.away_team)!==String(f.away_team)||!(Date.parse(r.verified_at_utc)>Date.parse(f.start_utc))||Date.parse(r.verified_at_utc)>now){
  pending.push({key:k,reason:conflicts.has(k)?'conflicting finals':r?'identity or timestamp mismatch':'no verified final'});continue;
 }
 const actual=outcome(r.home_score,r.away_score), predicted=prediction(f);
 settled.push({key:k,forecast_file:a.file,forecast_sha256:a.sha256,captured_at_utc:a.captured_at_utc,generated_at_utc:a.generated_at_utc,result_file:evidence.file,verified_at_utc:r.verified_at_utc,source:r.source,probabilities:{home:f.p_home,away:f.p_away,draw:f.p_draw},predicted,actual,correct:predicted===null?null:predicted===actual,home_score:r.home_score,away_score:r.away_score});
}
const dir='qiso-inputs/settlement-evidence';fs.mkdirSync(dir,{recursive:true});
const stamp=new Date().toISOString();
fs.writeFileSync(path.join(dir,stamp.replace(/[:.]/g,'-')+'.json'),JSON.stringify({research_only:true,settled_at_utc:stamp,unique_forecasts:forecasts.size,settled,pending},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({unique_forecasts:forecasts.size,settled:settled.length,pending:pending.length}));
if(!settled.length) console.log('No real settlements available; accuracy not certified');
