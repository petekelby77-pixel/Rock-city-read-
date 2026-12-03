import React from 'react';
import { Globe, Cpu, Activity, BarChart3, Target } from 'lucide-react';
export function CrownMark({id='rcr'}) {return <svg viewBox="0 0 120 110" aria-hidden="true" className="rcr-crown"><defs><linearGradient id={id} x2="1" y2="1"><stop stopColor="#fff2b4"/><stop offset=".45" stopColor="#edb93f"/><stop offset=".75" stopColor="#9c651b"/><stop offset="1" stopColor="#ffe69b"/></linearGradient></defs><g fill={'url(#'+id+')'}><path d="M38 26 33 9 48 17 60 3 72 17 87 9 82 26Z"/><path d="M38 29H82V33H38Z"/><path d="M18 48Q60 25 94 43Q111 59 67 68L101 95Q75 97 49 73L25 105 7 105 54 44Q35 43 18 48ZM62 44 48 63Q91 61 85 49Q81 43 62 44Z"/></g></svg>}
const percent = v => Number.isFinite(v) ? (v*100).toFixed(1)+'%' : '—';
export default function IntelligenceGraphics({data}) {
 const rows=data.matchups.filter(m=>Number.isFinite(m.qisoWinProb)&&Number.isFinite(m.marketNoVigProb)).slice(0,12);
 const n=rows.length;
 const above=rows.filter(m=>m.qisoWinProb>m.marketNoVigProb).length;
 const share=n?above/n:0;
 const quoted=data.matchups.length, unquoted=data.modelOnly.length, total=quoted+unquoted;
 const coverage=total?quoted/total:0;
 const points=rows.map((m,i)=>[52+i*(500/Math.max(1,n)),190-m.qisoWinProb*155,190-m.marketNoVigProb*155]);
 return <section className="rcr-graphics" aria-label="QISO visual analytics">
 <article className="rcr-visual rcr-hero"><h2><Globe/> SPORTS PREDICTIVE INTELLIGENCE</h2><p>Selected dataset · model versus market probability</p>
 <svg className="rcr-chart" viewBox="0 0 600 230" role="img" aria-label={n?'Model and market probability comparison for '+n+' quoted matchups':'No quoted matchups available'}>
 <defs><radialGradient id="earthGlow"><stop stopColor="#123e64"/><stop offset=".75" stopColor="#092139"/><stop offset="1" stopColor="#020d16"/></radialGradient><clipPath id="earthClip"><circle cx="310" cy="103" r="83"/></clipPath></defs>
 <g opacity=".65"><circle cx="310" cy="103" r="83" fill="url(#earthGlow)" stroke="#32b4ff" strokeWidth="2"/><g clipPath="url(#earthClip)" fill="none" stroke="#3194b8" strokeWidth=".7">{[30,55,80].map(rx=><ellipse key={rx} cx="310" cy="103" rx={rx} ry="83"/>)}{[45,75,103,132,161].map(y=><path key={y} d={'M224 '+y+'H396'}/>)}<g fill="#cba146" stroke="#ffdf8a" strokeWidth=".7"><path d="M253 49 275 32 304 43 298 56 278 66 277 82 263 88 254 72 240 66Z M274 91 291 99 302 121 290 151 278 171 270 140 274 119Z M330 42 359 42 377 58 359 69 343 64 335 80 322 67Z M327 84 350 82 363 106 349 137 332 148 319 114Z M369 141 387 151 382 166 362 161Z"/></g></g><ellipse cx="310" cy="105" rx="132" ry="27" fill="none" stroke="#e7b650" strokeWidth="1.5" transform="rotate(-13 310 105)"/></g>
 {[0,25,50,75,100].map(v=><g key={v}><path d={'M43 '+(190-v*1.55)+'H580'} stroke="#9b8650" opacity=".24"/><text x="4" y={194-v*1.55} fill="#bcb7aa" fontSize="10">{v}%</text></g>)}
 {points.map(([x,y,z],i)=><g key={i}><title>{rows[i].pickSide}: QISO {percent(rows[i].qisoWinProb)}, market {percent(rows[i].marketNoVigProb)}</title><path d={'M'+x+' '+y+'V'+z} stroke={y<z?'#33e36d':'#f34e55'} strokeWidth="2"/><rect x={x-5} y={Math.min(y,z)} width="10" height={Math.max(3,Math.abs(y-z))} rx="1" fill={y<z?'#24dc54':'#ee454d'}/><text x={x} y="208" textAnchor="middle" fontSize="10" fill="#bcb7aa">{i+1}</text></g>)}
 {n>0&&<polyline points={points.map(([x,y])=>x+','+y).join(' ')} fill="none" stroke="#ffcf64" strokeWidth="2"/>}
 {!n&&<text x="300" y="218" textAnchor="middle" fill="#e9c77c" fontSize="12">No market comparison available</text>}
 </svg><div className="rcr-legend">Gold line: QISO probability · Green/red: above/below market · Each position is a matchup, not a time series</div></article>
 <article className="rcr-visual rcr-intel"><h2><Cpu/> QISO MARKET INTELLIGENCE</h2><p>Quoted matchups shown in chart</p><div className={"rcr-gauge"+(n?"":" rcr-gauge-empty")} style={{'--share':share*100+'%', '--needle':(-90+share*180)+'deg'}}><strong>{n?Math.round(share*100)+'%':'—'}</strong></div><p className="rcr-center">{above} of {n} above market probability</p><div className="rcr-signal"><Activity/> {data.header.engine}</div><div className="rcr-signal"><Target/> {data.header.cal}</div></article>
 <article className="rcr-visual rcr-predictions"><h2><BarChart3/> PROBABILITY MARKETS</h2>{rows.slice(0,4).map((m,i)=><div className="rcr-prob" key={m.id||i}><span>{m.pickSide}</span><b>{percent(m.qisoWinProb)}</b><div className="rcr-prob-track"><i style={{width:percent(m.qisoWinProb)}}/></div></div>)}{!n&&<p>No matched market prices in this dataset.</p>}</article>
 <article className="rcr-visual rcr-analytics"><h2><Activity/> MODEL ANALYTICS</h2><div className="rcr-metrics">{data.kpis.slice(0,4).map(k=><div key={k.label}><span>{k.label}</span><strong>{k.value}</strong></div>)}</div>{!data.kpis.length&&<p>No calibration metrics available.</p>}</article>
 <article className="rcr-visual rcr-coverage"><h2><Globe/> MARKET COVERAGE</h2><div className={"rcr-donut"+(total?"":" rcr-donut-empty")} style={{'--coverage':coverage*100+'%'}}><strong>{total}<small>matchups</small></strong></div><div className="rcr-legend">🟢 Quoted: {quoted} · 🟡 Model-only: {unquoted}</div></article>
 </section>
}
