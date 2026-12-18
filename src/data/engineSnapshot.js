import {useEffect,useState} from 'react';
const endpoint='https://rock-city-read-model-only.onrender.com/api/forecasts';
const validProb=p=>typeof p==='number'&&Number.isFinite(p)&&p>=0&&p<=1;
export function normalizeSnapshot(payload,now=Date.now()){
 const generated=Date.parse(payload?.generated_at_utc);
 if(!Number.isFinite(generated)||generated>now||now-generated>86400000||!Array.isArray(payload.forecasts))throw Error('Snapshot stale or invalid');
 const seen=new Set(), rows=[];
 for(const f of payload.forecasts){
  if(!f||!f.pregame_verified||!['nfl','nba','nhl','cbb','cfb','soccer'].includes(f.sport)||!f.event_id||!f.start_utc)continue;
  const start=Date.parse(f.start_utc), id=f.sport+'-'+f.event_id;
  if(!Number.isFinite(start)||start<=now||seen.has(id)||![f.p_home,f.p_away,f.p_draw].every(validProb)||Math.abs(f.p_home+f.p_away+f.p_draw-1)>0.002||![f.away_score,f.home_score].every(Number.isFinite)||!(f.away_name||f.away_team)||!(f.home_name||f.home_team))continue;
  seen.add(id);rows.push({id,sport:f.sport.toUpperCase(),startUtc:f.start_utc,time:new Date(start).toLocaleString('en-US',{timeZone:'America/Los_Angeles'})+' PT',away:f.away_name||f.away_team,home:f.home_name||f.home_team,pAway:f.p_away,pHome:f.p_home,pDraw:f.p_draw,awayScore:f.away_score,homeScore:f.home_score,spread:Number.isFinite(f.home_spread)?f.home_spread:null,total:f.away_score+f.home_score,verified:true,note:'Score/form/Elo/rest only; advanced inputs not verified',source:'engine'});
 }
 if(payload.forecasts.length&&!rows.length)throw Error('No valid upcoming rows');
 return {generatedAt:payload.generated_at_utc,rows:rows.sort((a,b)=>Date.parse(a.startUtc)-Date.parse(b.startUtc))};
}
export function useEngineSnapshot(enabled){
 const [state,setState]=useState({status:'loading',snapshot:null});
 const [revision,setRevision]=useState(0);
 const [clock,setClock]=useState(Date.now());
 useEffect(()=>{if(!enabled)return;const id=setInterval(()=>setClock(Date.now()),60000);return()=>clearInterval(id);},[enabled]);
 useEffect(()=>{if(!enabled)return;let cancelled=false,controller=new AbortController();setState({status:'loading',snapshot:null});
 const timer=setTimeout(()=>controller.abort(),140000);
 (async()=>{
  const independent='https://raw.githubusercontent.com/petekelby77-pixel/Rock-city-read-/refs/heads/backup/qiso-snapshots/qiso-public/independent-latest.json';
  const endpoints=[independent,endpoint,'https://raw.githubusercontent.com/petekelby77-pixel/Rock-city-read-/main/qiso-public/latest.json'];
  for(const url of endpoints){
   if(controller.signal.aborted)throw Error('Cancelled');
   const attempt=new AbortController();
   const abort=()=>attempt.abort();
   controller.signal.addEventListener('abort',abort,{once:true});
   const deadline=setTimeout(abort,url===endpoint?120000:10000);
   try{
    const r=await fetch(url,{signal:attempt.signal,cache:'no-store'});
    if(!r.ok)throw Error('Feed HTTP '+r.status);
    const p=await r.json();
    if(url!==endpoint&&(p.research_only!==true||!p.sports))throw Error('Unvalidated publication');
    const snap=normalizeSnapshot(p);
    if(!snap.rows.length)throw Error('No upcoming predictions');
    if(url===independent&&Date.now()-Date.parse(snap.generatedAt)>4*60*60*1000)throw Error('Independent refresh overdue; checking fallback');
    return {...snap,source:url===independent?'GitHub independent three-hour feed':url===endpoint?'Render engine':'GitHub validated daily feed'};
   }catch(e){if(controller.signal.aborted)throw e;}
   finally{clearTimeout(deadline);controller.signal.removeEventListener('abort',abort);}
  }
  throw Error('All forecast sources unavailable');
 })().then(snapshot=>{if(!cancelled)setState({status:'connected',snapshot})}).catch(()=>{if(!cancelled)setState({status:'unavailable',snapshot:null})}).finally(()=>clearTimeout(timer));
 return()=>{cancelled=true;clearTimeout(timer);controller.abort()};
 },[enabled,revision]);
 useEffect(()=>{if(!enabled||state.status==='loading')return;
 const retryDelay=state.status==='unavailable'?120000:900000;
 const retry=()=>{if(document.visibilityState==='visible'&&navigator.onLine!==false){setClock(Date.now());setRevision(v=>v+1);}};
 const id=setTimeout(retry,retryDelay);
 window.addEventListener('online',retry);document.addEventListener('visibilitychange',retry);
 return()=>{clearTimeout(id);window.removeEventListener('online',retry);document.removeEventListener('visibilitychange',retry);};
 },[enabled,state.status,revision]);
 const stale=state.snapshot&&clock-Date.parse(state.snapshot.generatedAt)>(state.snapshot.source==='GitHub independent three-hour feed'?4*60*60*1000:86400000);
 return {...state,...(stale?{status:'unavailable',snapshot:null}:state.snapshot?{snapshot:{...state.snapshot,rows:state.snapshot.rows.filter(f=>Date.parse(f.startUtc)>clock)}}:{}),refresh:()=>{setClock(Date.now());setRevision(v=>v+1);}};
}
