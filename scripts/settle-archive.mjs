import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {scoreArchive} from './score-archive.mjs';
const leagues={nfl:'football/nfl',nba:'basketball/nba',nhl:'hockey/nhl',cbb:'basketball/mens-college-basketball',cfb:'football/college-football',soccer:'soccer/eng.1'};
export function extractFinals(payload,sport,source,observed){
 if(!Array.isArray(payload?.events))throw Error('Invalid scoreboard');
 const out=[];
 for(const e of payload.events){
  const c=e.competitions?.[0], st=c?.status?.type;
  if(!e.id||!st||!(st.name==='STATUS_CANCELED'||(st.completed&&st.state==='post'&&st.name==='STATUS_FINAL'))||!Array.isArray(c.competitors)||c.competitors.length!==2)continue;
  const h=c.competitors.find(x=>x.homeAway==='home'),a=c.competitors.find(x=>x.homeAway==='away');
  if(!h?.team?.id||!a?.team?.id)continue;
  if(st.name==='STATUS_CANCELED'){out.push({sport,event_id:String(e.id),home_team:String(h.team.id),away_team:String(a.team.id),source:'espn',source_ref:source,observed_at:observed,void_verified:true,status:st.name});continue;}
  if(!/^\d+$/.test(String(h.score))||!/^\d+$/.test(String(a.score)))continue;
  out.push({sport,event_id:String(e.id),home_team:String(h.team.id),away_team:String(a.team.id),home_score:Number(h.score),away_score:Number(a.score),source:'espn',source_ref:source,observed_at:observed,final_verified:true});
 }
 return out;
}
export async function collect(snapshot,now=Date.now(),fetcher=fetch){
 const buckets=new Set();
 for(const f of snapshot.forecasts){
  if(!leagues[f.sport]||!(Date.parse(f.start_utc)<=now))continue;
  for(const day of [f.date,new Date(f.start_utc).toISOString().slice(0,10)])if(/^\d{4}-\d{2}-\d{2}$/.test(day||''))buckets.add(f.sport+':'+day);
 }
 if(buckets.size>100)throw Error('Too many date buckets; split archive');
 const outcomes=[],errors=[];
 for(const bucket of buckets){
  const [sport,day]=bucket.split(':');
  const url='https://site.api.espn.com/apis/site/v2/sports/'+leagues[sport]+'/scoreboard?dates='+day.replaceAll('-','')+'&limit=1000'+(sport==='cbb'?'&groups=50':'');
  try{
   const res=await fetcher(url,{signal:AbortSignal.timeout(15000)});
   if(!res.ok)throw Error('HTTP '+res.status);
   outcomes.push(...extractFinals(await res.json(),sport,url,new Date(now).toISOString()));
  }catch(e){errors.push({bucket,error:String(e.message)});}
 }
 return {outcomes,errors,requested:buckets.size};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const snapshot=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
 const now=Date.now(), result=await collect(snapshot,now);
 const keys=new Set(snapshot.forecasts.map(f=>f.sport+':'+f.event_id));
 const observations=result.outcomes.filter(o=>keys.has(o.sport+':'+o.event_id));
 const report={...scoreArchive(snapshot,observations,now),observed_at:new Date(now).toISOString(),source_errors:result.errors,requests:result.requested,observations};
 fs.writeFileSync(process.argv[3],JSON.stringify(report,null,2));
 console.log(JSON.stringify({forecast_count:report.forecast_count,settled_count:report.settled_count,pending_count:report.pending_count,void_count:report.void_count,accuracy:report.accuracy,brier:report.brier_3way,log_loss:report.log_loss,source_errors:result.errors,requests:result.requested}));
}
