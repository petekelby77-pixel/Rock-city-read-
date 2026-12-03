import assert from 'node:assert/strict';
import { chromium, firefox, webkit, devices } from 'playwright-core';
const base=process.env.RCR_TEST_URL||'http://127.0.0.1:8010';
const sportNames=['NFL','NBA','NHL','CBB','CFB','SOCCER'];
const errors=[];
for(const [name,engine,options] of [['Chromium',chromium,{viewport:{width:1440,height:900}}],['Firefox',firefox,{viewport:{width:1440,height:900}}],['Mobile WebKit',webkit,devices['iPhone 13']]]){
 const browser=await engine.launch({headless:true});
 try{
 const context=await browser.newContext(options);
 const page=await context.newPage();
 page.on('pageerror',e=>errors.push(name+': '+e.message));
 const mobile=name==='Mobile WebKit';
 const now=Date.now(), generated=new Date(now-60000).toISOString();
 const rows=sportNames.flatMap((sport,i)=>Array.from({length:5},(_,j)=>({sport:sport.toLowerCase(),event_id:i+'-'+j,start_utc:new Date(now+3600000*(i*5+j+1)).toISOString(),pregame_verified:true,away_team:'Test Away '+sport+' '+j,home_team:'Test Home '+sport+' '+j,p_away:.4,p_home:.6,p_draw:0,away_score:20,home_score:24,home_spread:-4})));
 let failFeed=false,requests=0;
 await page.route('https://rock-city-read-model-only.onrender.com/api/forecasts',route=>{requests++;return route.fulfill({status:failFeed?503:200,headers:{'access-control-allow-origin':'*'},json:{generated_at_utc:generated,forecasts:rows}})});
 const nav=page.getByRole('navigation',{name:'QISO navigation'});
 const openTab=async label=>{const btn=nav.getByRole('button',{name:label,exact:true});await btn.click();assert.equal(await btn.getAttribute('aria-current'),'page');};
 const wait=async loc=>loc.waitFor({state:'visible'});
 await page.goto(base+'/#real');await wait(page.getByRole('heading',{name:/ROCK CITY READ/}));
 await wait(page.getByText('Engine connected · 30 upcoming forecasts',{exact:true}));
 assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
 await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));assert.ok(await page.evaluate(()=>scrollY>0),'page scrolls');
 const search=page.getByPlaceholder('Search Raiders, Lakers...');
 const cards=mobile?page.locator('.rcr-mobile-forecasts article'):page.getByTestId('model-only-table').locator('tbody tr');
 assert.equal(await cards.count(),20);
 await page.getByRole('button',{name:/Load 20 more/}).click();assert.equal(await cards.count(),30);
 for(const sport of sportNames){await page.getByRole('button',{name:sport,exact:true}).click();assert.equal(await cards.count(),5);}
 await page.getByRole('button',{name:'Reset filters'}).click();
 await search.fill('Test Away NFL 0');assert.equal(await cards.count(),1);
 const first=cards.first();
 await (mobile?first.getByRole('button',{name:'View details'}):first.getByRole('button',{name:/Test Away NFL 0 @/})).click();
 await wait(first.getByText('Model probabilities, not confidence guarantees.'));
 await first.getByRole('button',{name:/Save game/i}).click();
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('rcr-watch-v1')).length),1);
 await page.reload();await wait(page.getByText('Engine connected · 30 upcoming forecasts',{exact:true}));
 await page.getByRole('button',{name:/Show watchlist/}).click();assert.equal(await cards.count(),1);
 await page.getByRole('button',{name:'Reset filters'}).click();
 for(const label of ['QISO EV & Kelly Calculator','Model Calibration & Performance','Research','Parlay Card','QISO Architecture Pipeline','Live Slate & Edge Finder'])await openTab(label);
 await page.getByRole('textbox',{name:'QISO command'}).fill('open simulator');await page.getByRole('button',{name:'Open',exact:true}).click();assert.equal(await nav.getByRole('button',{name:'QISO EV & Kelly Calculator'}).getAttribute('aria-current'),'page');
 await openTab('Live Slate & Edge Finder');
 failFeed=true;await page.getByRole('button',{name:'Refresh forecast connection'}).click();await wait(page.getByText('Engine unavailable or stale · archived fallback',{exact:true}));
 failFeed=false;await page.getByRole('button',{name:'Refresh forecast connection'}).click();await wait(page.getByText('Engine connected · 30 upcoming forecasts',{exact:true}));assert.ok(requests>=4);
 await page.getByRole('group',{name:'Data source'}).getByRole('button',{name:'mock',exact:true}).click();await wait(page.getByTestId('source-banner').getByText('MOCK DATA',{exact:true}));
 const chart=page.locator('.rcr-chart [role=button]').first();await wait(chart);await chart.click();await wait(page.getByRole('dialog'));await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).first().click();assert.equal(await page.getByRole('dialog').count(),0);assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
 console.log(name+': browser checks passed (synthetic feed, not live forecast validation)');
 await context.close();
 }catch(e){await browser.contexts()[0]?.pages()[0]?.screenshot({path:'browser-failure-'+name.replaceAll(' ','-')+'.png',fullPage:true}).catch(()=>{});errors.push(name+': '+e.stack);}
 finally{await browser.close();}
}
assert.deepEqual(errors,[]);
