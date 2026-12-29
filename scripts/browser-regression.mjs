import assert from 'node:assert/strict';
import { chromium, firefox, webkit, devices } from 'playwright-core';
const base=process.env.RCR_TEST_URL||'http://127.0.0.1:8010';
const sportNames=['NFL','NBA','NHL','CBB','CFB','SOCCER'];
const connectedStatus='Published feed reachable · 30 upcoming forecasts';
const outageStatus='Forecasts unavailable or stale · archived fallback';
const pages={
 'Home':{dept:'Home',id:'home'},
 'Live Predictions':{dept:'Predictions',id:'slate'},
 'Calculator':{dept:'Predictions',id:'calculator'},
 'Paper Cards':{dept:'Predictions',id:'parlay'},
 'Accuracy & Results':{dept:'Performance',id:'calibration'},
 'Forecast Archive':{dept:'Performance',id:'archive'},
 'Intuition Lab':{dept:'Intuition Lab',id:'intuition'},
 'Research':{dept:'Research',id:'research'},
 'System & Data':{dept:'Research',id:'architecture'},
 'Command Center':{dept:'Research',id:'tools'},
 'Intelligence Graphics':{dept:'Research',id:'graphics'}
};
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
 const feedUrls=['https://raw.githubusercontent.com/petekelby77-pixel/Rock-city-read-/refs/heads/backup/qiso-snapshots/qiso-public/independent-latest.json','https://rock-city-read-model-only.onrender.com/api/forecasts','https://raw.githubusercontent.com/petekelby77-pixel/Rock-city-read-/main/qiso-public/latest.json'];
 const feedRequests=new Map();
 for(const url of feedUrls)await page.route(url,route=>{requests++;feedRequests.set(url,(feedRequests.get(url)||0)+1);return route.fulfill({status:failFeed?503:200,headers:{'access-control-allow-origin':'*'},json:{generated_at_utc:generated,forecasts:rows,research_only:true,sports:Object.fromEntries(sportNames.map(s=>[s.toLowerCase(),{status:'validated'}]))}})});
 const wait=async loc=>loc.waitFor({state:'visible'});
 const openTab=async label=>{
  const pageInfo=pages[label];
  const deptNav=mobile?page.getByRole('navigation',{name:'Mobile departments'}):page.getByRole('navigation',{name:'QISO navigation'});
  const deptBtn=deptNav.getByRole('button',{name:pageInfo.dept,exact:true});
  await deptBtn.click();
  assert.equal(await deptBtn.getAttribute('aria-current'),'page');
  if(mobile){
   const picker=page.locator('.rcr-section-picker select');
   if(await picker.isVisible())await picker.selectOption(pageInfo.id);
  }else{
   const tools=page.getByRole('navigation',{name:'Department tools'});
   if(await tools.isVisible()){
    const btn=tools.getByRole('button',{name:label,exact:true});
    await btn.click();
    assert.equal(await btn.getAttribute('aria-current'),'page');
   }
  }
  await wait(page.locator('#rcr-active-content').getByRole('heading',{name:label,exact:true}));
 };
 await page.goto(base+'/#real');await wait(page.getByRole('heading',{name:/ROCK CITY READ/}));
 await wait(page.getByText(connectedStatus,{exact:true}));
 assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
 await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));assert.ok(await page.evaluate(()=>scrollY>0),'page scrolls');
 await openTab('Live Predictions');
 const search=page.getByPlaceholder('Search Raiders, Lakers...');
 const cards=mobile?page.locator('.rcr-mobile-forecasts article'):page.getByTestId('model-only-table').locator('tbody tr');
 assert.equal(await cards.count(),20);
 await page.getByRole('button',{name:/Load 20 more/}).click();assert.equal(await cards.count(),30);
 for(const sport of sportNames){await page.getByRole('button',{name:sport,exact:true}).click();assert.equal(await cards.count(),5,sport);}
 await page.getByRole('button',{name:'Reset filters'}).click();
 await search.fill('Test Away NFL 0');assert.equal(await cards.count(),1);
 const first=cards.first();
 await (mobile?first.getByRole('button',{name:'View details'}):first.getByRole('button',{name:/Test Away NFL 0 @/})).click();
 await wait(first.getByText('Model probabilities, not confidence guarantees.'));
 await first.getByRole('button',{name:/Save game/i}).click();
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('rcr-watch-v1')).length),1);
 await page.reload();await wait(page.getByText(connectedStatus,{exact:true}));
 await openTab('Live Predictions');
 await page.getByRole('button',{name:/Show watchlist/}).click();assert.equal(await cards.count(),1);
 await page.getByRole('button',{name:'Reset filters'}).click();
 for(const label of ['Calculator','Accuracy & Results','Research','Paper Cards','System & Data','Live Predictions'])await openTab(label);
 const archived=Array.from({length:452},(_,i)=>({sport:sportNames[i%6].toLowerCase(),event_id:'archive-'+i, start_utc:'2026-12-06T20:00:00Z',pregame_verified:true,home_name:'Archive Home '+i,away_name:'Archive Away '+i,p_home:.6,p_away:.4,p_draw:0,home_score:24,away_score:20}));
 let failArchive=false;
 const second='2026-12-04T000000Z.json';
 await page.route('https://api.github.com/repos/petekelby77-pixel/Rock-city-read-/contents/backups/qiso?ref=backup%2Fqiso-snapshots',route=>route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},json:[{type:'file',name:second},{type:'file',name:'invalid.json'}]}));
 await page.route('https://raw.githubusercontent.com/petekelby77-pixel/Rock-city-read-/backup/qiso-snapshots/backups/qiso/'+second,route=>route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},json:{generated_at_utc:'2026-12-04T00:00:00Z',forecasts:archived.slice(0,2)}}));
 await page.route('https://raw.githubusercontent.com/petekelby77-pixel/Rock-city-read-/backup/qiso-snapshots/backups/qiso/2026-12-03T230025.247848Z.json',route=>route.fulfill({status:failArchive?503:200,headers:{'access-control-allow-origin':'*'},json:{generated_at_utc:'2026-12-03T23:00:25.247848+00:00',forecasts:archived}}));
 await openTab('Forecast Archive');
 const archive=page.getByRole('region',{name:'Historical forecast archive'});
 await wait(archive.getByText(/452 archived forecasts/));
 assert.equal(await archive.locator('article').count(),20);
 await archive.getByRole('button',{name:'Next',exact:true}).click();
 await wait(archive.getByText('21–40 of 452'));
 await archive.getByRole('button',{name:'Previous',exact:true}).click();
 await wait(archive.getByText('1–20 of 452'));
 await archive.getByLabel('Filter archived sports').selectOption('nfl');
 await archive.getByLabel('Search archived teams').fill('Archive Home 0');
 assert.equal(await archive.locator('article').count(),1);
 await archive.getByLabel('Search archived teams').fill('nonexistent');
 assert.equal(await archive.locator('article').count(),0);
 assert.ok(await archive.getByRole('button',{name:'Next',exact:true}).isDisabled());
 await archive.getByLabel('Search archived teams').fill('');
 await archive.getByLabel('Filter archived sports').selectOption('ALL');
 await wait(archive.getByText('Backup index checked',{exact:true}));
 await archive.getByLabel('Select historical snapshot').selectOption(second);
 await wait(archive.getByText(/2 archived forecasts · Generated/));
 assert.equal(await archive.locator('article').count(),2);
 await archive.getByLabel('Select historical snapshot').selectOption('2026-12-03T230025.247848Z.json');
 await wait(archive.getByText(/452 archived forecasts/));
 await openTab('Live Predictions');failArchive=true;await openTab('Forecast Archive');
 await wait(archive.getByText('Historical archive unavailable',{exact:true}));
 await openTab('Command Center');
 await page.getByRole('textbox',{name:'QISO command'}).fill('open simulator');await page.getByRole('button',{name:'Open',exact:true}).click();
 await wait(page.locator('#rcr-active-content').getByRole('heading',{name:'Calculator',exact:true}));
 await openTab('Live Predictions');
 await page.goto(base+'/?tab=intuition#intuition');await wait(page.getByRole('heading',{name:'Intuition Lab',exact:true}));await wait(page.getByRole('button',{name:'Sign in',exact:true}));await openTab('Live Predictions');
 failArchive=false;
 failFeed=true;await page.getByRole('button',{name:'Refresh predictions'}).click();await wait(page.getByText(outageStatus,{exact:true}));
 const outage=page.getByRole('region',{name:'Outage protection'});
 await wait(outage.getByText(/452 archived forecasts/));
 assert.equal(await cards.count(),0,'live slate withheld');
 await wait(outage.getByText('Live forecasts withheld. Historical backup only — not current predictions.'));
 failFeed=false;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await wait(page.getByText(connectedStatus,{exact:true}));
 assert.equal(await outage.count(),0,'archive fallback removed after automatic recovery');
 assert.ok(requests>=4); for(const url of feedUrls)assert.ok(feedRequests.get(url)>0,'Source exercised: '+url);
 await page.getByRole('group',{name:'Data source'}).getByRole('button',{name:'mock',exact:true}).click();await wait(page.getByTestId('source-banner').getByText('MOCK DATA',{exact:true}));
 await openTab('Intelligence Graphics');
 const chart=page.locator('.rcr-chart [role=button]').first();await wait(chart);await chart.click();await wait(page.getByRole('dialog'));await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).first().click();assert.equal(await page.getByRole('dialog').count(),0);assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
 console.log(name+': browser checks passed (synthetic feed, not live forecast validation)');
 await context.close();
 }catch(e){await browser.contexts()[0]?.pages()[0]?.screenshot({path:'browser-failure-'+name.replaceAll(' ','-')+'.png',fullPage:true}).catch(()=>{});errors.push(name+': '+e.stack);}
 finally{await browser.close();}
}
assert.deepEqual(errors,[]);
