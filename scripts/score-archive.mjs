import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const sports=new Set(['nfl','nba','nhl','cbb','cfb','soccer']);
const key=f=>f.sport+':'+f.event_id;
export function scoreArchive(snapshot, outcomes, now=Date.now()){
 const generated=Date.parse(snapshot.generated_at_utc);
 if(!Number.isFinite(generated)||generated>now||!Array.isArray(snapshot.forecasts)||!Array.isArray(outcomes))throw Error('Invalid input');
 const index=new Map(),conflicts=new Set();
 for(const o of outcomes){
  if(!o||!sports.has(o.sport)||!o.event_id||o.source!=='espn'||!(o.final_verified===true||o.void_verified===true)||!o.source_ref||!o.home_team||!o.away_team||(o.void_verified===true ? o.final_verified===true||o.status!=='STATUS_CANCELED' : !Number.isInteger(o.home_score)||!Number.isInteger(o.away_score)||o.home_score<0||o.away_score<0)||!Number.isFinite(Date.parse(o.observed_at))||Date.parse(o.observed_at)>now)continue;
  const k=key(o),prior=index.get(k);
  if(prior&&['home_score','away_score','home_team','away_team','void_verified','final_verified'].some(x=>String(prior[x])!==String(o[x])))conflicts.add(k);
  else if(!prior||Date.parse(o.observed_at)>Date.parse(prior.observed_at))index.set(k,o);
 }
 const ids=new Set(), settled=[],pending=[],voided=[];
 for(const f of snapshot.forecasts){
  const k=key(f),start=Date.parse(f.start_utc),p=[f.p_home,f.p_away,f.p_draw];
  if(!sports.has(f.sport)||!f.event_id||ids.has(k)||f.pregame_verified!==true||!Number.isFinite(start)||start<=generated||!p.every(x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1)||Math.abs(p.reduce((a,b)=>a+b,0)-1)>.001)throw Error('Invalid original forecast: '+k);
  ids.add(k);
  const o=index.get(k);
  if(!o||conflicts.has(k)||(o.void_verified!==true&&(start>now||Date.parse(o.observed_at)<start))||Date.parse(o.observed_at)<generated||String(o.home_team)!==String(f.home_team)||String(o.away_team)!==String(f.away_team)){pending.push({key:k,reason:conflicts.has(k)?'conflicting finals':'awaiting matched verified final'});continue;}
  if(o.void_verified===true){voided.push({key:k,reason:'verified cancellation',source_ref:o.source_ref,outcome_observed_at:o.observed_at});continue;}
  const actual=o.home_score>o.away_score?0:o.home_score<o.away_score?1:2;
  const winners=p.map((x,i)=>x===Math.max(...p)?i:-1).filter(i=>i!==-1);
  settled.push({key:k,generated_at_utc:snapshot.generated_at_utc,outcome_observed_at:o.observed_at,source_ref:o.source_ref,actual:['home','away','draw'][actual],correct:winners.length===1?Number(winners[0]===actual):null,brier:p.reduce((s,x,i)=>s+(x-Number(i===actual))**2,0),log_loss:-Math.log(Math.max(1e-15,p[actual]))});
 }
 const n=settled.length,decided=settled.filter(x=>x.correct!==null);
 const mean=(rows,k)=>rows.length?rows.reduce((s,x)=>s+x[k],0)/rows.length:null;
 return {generated_at_utc:snapshot.generated_at_utc,forecast_count:ids.size,settled_count:n,pending_count:pending.length,void_count:voided.length,voided,accuracy_sample:decided.length,accuracy:mean(decided,'correct'),brier_3way:mean(settled,'brier'),log_loss:mean(settled,'log_loss'),settled,pending};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [, , snapshotFile,outcomeFile]=process.argv;
 if(!snapshotFile||!outcomeFile)throw Error('Usage: node scripts/score-archive.mjs snapshot.json outcomes.json');
 console.log(JSON.stringify(scoreArchive(JSON.parse(fs.readFileSync(snapshotFile,'utf8')),JSON.parse(fs.readFileSync(outcomeFile,'utf8'))),null,2));
}
