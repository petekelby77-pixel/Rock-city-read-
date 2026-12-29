import fs from 'node:fs';
import path from 'node:path';
const classes=['home','away','draw'];
function metrics(rows){
 let correct=0,decided=0,brier=0,loss=0;
 const bins=Array.from({length:10},(_,i)=>({lower:i/10,upper:(i+1)/10,n:0,prob:0,observed:0}));
 for(const r of rows){
  const p=classes.map(k=>r.probabilities[k]);
  if(!classes.includes(r.actual)||p.some(v=>!Number.isFinite(v)||v<0||v>1)||Math.abs(p.reduce((a,b)=>a+b,0)-1)>0.002) throw Error('Invalid settlement probabilities');
  const actual=classes.indexOf(r.actual);
  brier+=p.reduce((s,v,i)=>s+(v-Number(i===actual))**2,0);
  loss-=Math.log(Math.max(p[actual],1e-15));
  if(r.predicted!==null){
   if(!classes.includes(r.predicted)||r.correct!==(r.predicted===r.actual)) throw Error('Invalid decision');
   decided++;correct+=Number(r.correct);
   const confidence=r.probabilities[r.predicted], bin=bins[Math.min(9,Math.floor(confidence*10))];
   bin.n++;bin.prob+=confidence;bin.observed+=Number(r.correct);
  }
 }
 const n=rows.length;
 return {settled:n,decided,correct,accuracy:decided?correct/decided:null,brier_multiclass:n?brier/n:null,log_loss:n?loss/n:null,calibration:bins.map(({n,prob,observed,...b})=>({...b,n,mean_probability:n?prob/n:null,observed_rate:n?observed/n:null}))};
}
const test=metrics([{actual:'home',predicted:'home',correct:true,probabilities:{home:.8,away:.2,draw:0}}]);
if(test.accuracy!==1||Math.abs(test.brier_multiclass-.08)>1e-10||Math.abs(test.log_loss+Math.log(.8))>1e-10||metrics([]).accuracy!==null||metrics([]).log_loss!==null) throw Error('Metric self-test failed');
const dir='qiso-inputs/settlement-evidence';
const file=fs.readdirSync(dir).filter(n=>n.endsWith('.json')).sort().at(-1);
if(!file) throw Error('Missing settlement evidence');
const data=JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'));
if(data.research_only!==true||!Array.isArray(data.settled)||!Array.isArray(data.pending)) throw Error('Invalid settlement report');
const ids=new Set(), sports=new Map();
for(const r of [...data.settled,...data.pending]){
 if(typeof r.key!=='string'||ids.has(r.key)) throw Error('Duplicate or missing event key');
 ids.add(r.key);
}
if(ids.size!==data.unique_forecasts) throw Error('Forecast coverage mismatch');
for(const r of data.settled){
 const sport=r.key.split(':')[0];
 if(!sports.has(sport)) sports.set(sport,[]);
 sports.get(sport).push(r);
}
const out='qiso-inputs/accuracy-evidence';fs.mkdirSync(out,{recursive:true});
const stamp=new Date().toISOString();
const report={research_only:true,generated_at_utc:stamp,settlement_file:file,unique_forecasts:ids.size,pending:data.pending.length,overall:metrics(data.settled),by_sport:Object.fromEntries([...sports].map(([s,rows])=>[s,metrics(rows)])),definitions:{brier:'sum of squared errors across three outcome classes, averaged over games',log_loss:'natural log, probability clipped at 1e-15',accuracy:'correct unique top-probability predictions divided by decided predictions; ties excluded',calibration:'top-class confidence bins; no settled games means null metrics'}};
fs.writeFileSync(path.join(out,stamp.replace(/[:.]/g,'-')+'.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({settled:report.overall.settled,pending:report.pending,accuracy:report.overall.accuracy,brier:report.overall.brier_multiclass,log_loss:report.overall.log_loss}));
