import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const leagues={nfl:'football/nfl',nba:'basketball/nba',nhl:'hockey/nhl',cbb:'basketball/mens-college-basketball',cfb:'football/college-football',soccer:'soccer/eng.1'};
const finals=new Set(['STATUS_FINAL','STATUS_FULL_TIME','STATUS_FINAL_OT','STATUS_FINAL_SO','STATUS_FINAL_AET']);
const root='qiso-inputs/forecast-archive';
const now=Date.now(), events=new Map(), groups=new Map();
for(const name of fs.readdirSync(root).filter(n=>n.endsWith('.json')).sort()){
 const {sha256,...payload}=JSON.parse(fs.readFileSync(path.join(root,name),'utf8'));
 if(crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex')!==sha256) throw Error('Archive digest mismatch '+name);
 for(const f of payload.forecasts){
  const start=Date.parse(f.start_utc), captured=Date.parse(payload.captured_at_utc);
  if(!Number.isFinite(start)||!Number.isFinite(captured)||captured>=start||f.pregame_verified!==true||!leagues[f.sport]) throw Error('Invalid archive forecast');
  if(start>=now) continue;
  const key=f.sport+':'+f.event_id;
  if(!events.has(key)) events.set(key,f);
 }
}
const dayfmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'});
for(const [key,f] of events){
 const day=dayfmt.format(new Date(f.start_utc)).replaceAll('-','');
 const group=f.sport+':'+day;
 if(!groups.has(group)) groups.set(group,[]);
 groups.get(group).push([key,f]);
}
const verified=[], unresolved=[];
function verify(event,f){
 const c=event?.competitions?.[0], status=c?.status?.type??event?.status?.type;
 if(!finals.has(status?.name)||status.completed!==true) return null;
 const h=c.competitors?.find(x=>x.homeAway==='home'), a=c.competitors?.find(x=>x.homeAway==='away');
 if(String(h?.team?.id)!==String(f.home_team)||String(a?.team?.id)!==String(f.away_team)) throw Error('Team identity mismatch');
 if(!/^\d+$/.test(String(h.score))||!/^\d+$/.test(String(a.score))) throw Error('Invalid final scores');
 return {sport:f.sport,event_id:String(f.event_id),home_team:String(f.home_team),away_team:String(f.away_team),home_score:Number(h.score),away_score:Number(a.score),status:status.name};
}
// Synthetic cases test rejection; never included in results.
const fixture={home_team:'1',away_team:'2',sport:'nba',event_id:'test'};
const example={competitions:[{status:{type:{name:'STATUS_FINAL',completed:true}},competitors:[{homeAway:'home',team:{id:'1'},score:'100'},{homeAway:'away',team:{id:'2'},score:'90'}]}]};
if(verify(example,fixture)?.home_score!==100) throw Error('Final parser self-test failed');
example.competitions[0].status.type.completed=false;
if(verify(example,fixture)!==null) throw Error('Incomplete game self-test failed');
for(const [group,rows] of groups){
 const [sport,day]=group.split(':');
 const url='https://site.api.espn.com/apis/site/v2/sports/'+leagues[sport]+'/scoreboard?dates='+day+'&limit=500'+(sport==='cbb'?'&groups=50':sport==='cfb'?'&groups=90':'');
 try{
  const res=await fetch(url,{signal:AbortSignal.timeout(20000),redirect:'error'});
  if(!res.ok) throw Error('HTTP '+res.status);
  const data=await res.json();
  if(!Array.isArray(data.events)||data.events.length>=500) throw Error('Invalid or truncated scoreboard');
  for(const [key,f] of rows){
   try{
    const event=data.events.find(e=>String(e.id)===String(f.event_id));
    const result=verify(event,f);
    if(result) verified.push({...result,source:url,verified_at_utc:new Date().toISOString()});
    else unresolved.push({key,reason:'Not confirmed final or absent'});
   }catch(e){unresolved.push({key,reason:e.message});}
  }
 }catch(e){for(const [key] of rows) unresolved.push({key,reason:e.message});}
}
const out='qiso-inputs/final-score-evidence';
fs.mkdirSync(out,{recursive:true});
const stamp=new Date().toISOString();
fs.writeFileSync(path.join(out,stamp.replace(/[:.]/g,'-')+'.json'),JSON.stringify({checked_at_utc:stamp,eligible:events.size,verified,unresolved},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({eligible:events.size,verified:verified.length,unresolved:unresolved.length}));
if(!verified.length) console.log('NO FINAL SCORE EVIDENCE YET; settlement not certified');
