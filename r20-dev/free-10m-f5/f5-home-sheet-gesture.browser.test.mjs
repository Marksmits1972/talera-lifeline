// Actual generated TALERA Home on the same local integration Worker; technical
// accounts only. Chromium trusted CDP swipes; WebKit controlled DOM touch
// events (not claimed as physical/native finger input) + real DOM scroll/tap.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {rmSync,mkdirSync} from 'node:fs';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {chromium,webkit,devices} from 'playwright';
const here=path.resolve('r20-dev/free-10m-f5'),dir=path.join(here,'generated','home-swipe-'+randomUUID());
mkdirSync(dir,{recursive:true});
const origin='http://127.0.0.1:8865',gate='1'.repeat(64),wait=ms=>new Promise(r=>setTimeout(r,ms));
const worker=spawn(path.resolve('node_modules/.bin/wrangler'),['dev','--local','--ip','127.0.0.1','--port','8865','--config',path.join(here,'wrangler.jsonc'),'--persist-to',dir,
 '--var','STAGING_F5_KEY:'+gate,'--var','STAGING_ACCESS_KEY:'+'2'.repeat(64),'--var','STAGING_SOCIAL_KEY:'+'3'.repeat(64),
 '--var','AUTH_NAMESPACE_KEY:SYNTHETIC_F5_HOME_SWIPE_ONLY_LOCAL_TEST_KEY','--var','DEMO_IDENTITY_KEY:SYNTHETIC_F5_HOME_SWIPE_ONLY_LOCAL_SOCIAL_KEY'],
 {env:{...process.env,CI:'true',BROWSER:'none',WRANGLER_SEND_METRICS:'false'},stdio:['ignore','pipe','pipe']});
let log='',browser;
worker.stdout.on('data',b=>log=(log+b).slice(-6000));worker.stderr.on('data',b=>log=(log+b).slice(-6000));
async function state(page){return page.evaluate(()=>window.__taleraSheetProbe.state())}
async function settled(page,open){await page.waitForFunction(open=>{const p=window.__taleraSheetProbe?.state();return p?.expanded===open&&!p.drag&&!p.settling&&document.getElementById('sheetHandle').getAttribute('aria-expanded')===String(open)},open,{timeout:4000});return state(page)}
async function point(page,selector){
 return page.evaluate(selector=>{
  const el=document.querySelector(selector);if(!el)throw Error('Missing real Mine target '+selector);
  const r=el.getBoundingClientRect(),xs=[.5,.3,.7],ys=[.5,.25,.75];
  for(const a of xs)for(const b of ys){
    const x=Math.round(r.left+r.width*a),y=Math.round(r.top+r.height*b);
    if(x>5&&x<innerWidth-5&&y>25&&y<innerHeight-25&&document.elementFromPoint(x,y)?.closest(selector))return {x,y,selector};
  }
  throw Error('Target not touchable '+selector+' '+JSON.stringify({x:r.x,y:r.y,w:r.width,h:r.height}));
 },selector)
}
async function touchDriver(page,ctx,engine){
 const cdp=engine==='chromium'?await ctx.newCDPSession(page):null;
 // In WebKit Playwright exposes tap but no native swipe API. Use real
 // browser event dispatch at the actual hit-tested node, explicitly synthetic.
 let p=null;
 return {
  async start(q){p=q;if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:q.x,y:q.y}]});
   else await page.evaluate(q=>{const el=document.elementFromPoint(q.x,q.y);if(!el)throw Error('No target');window.__ciHomeTouch={el,id:1};
    const t={identifier:1,clientX:q.x,clientY:q.y,target:el};const e=new Event('touchstart',{bubbles:true,cancelable:true});Object.defineProperties(e,{touches:{value:[t]},changedTouches:{value:[t]}});el.dispatchEvent(e)},q)},
  async move(dx,dy){const q={x:p.x+dx,y:p.y+dy};if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[q]});
   else return await page.evaluate(q=>{const {el,id}=window.__ciHomeTouch,t={identifier:id,clientX:q.x,clientY:q.y,target:el};const e=new Event('touchmove',{bubbles:true,cancelable:true});Object.defineProperties(e,{touches:{value:[t]},changedTouches:{value:[t]}});el.dispatchEvent(e);return {defaultPrevented:e.defaultPrevented}},q)},
  async end(dx,dy){const q={x:p.x+dx,y:p.y+dy};if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   else await page.evaluate(q=>{const {el,id}=window.__ciHomeTouch,t={identifier:id,clientX:q.x,clientY:q.y,target:el};const e=new Event('touchend',{bubbles:true,cancelable:true});Object.defineProperties(e,{touches:{value:[]},changedTouches:{value:[t]}});el.dispatchEvent(e);delete window.__ciHomeTouch},q)},
  close:async()=>cdp?.detach()
 }
}
try{
 let ready=false;
 for(let i=0;i<140;i++){if(worker.exitCode!==null)break;try{if((await fetch(origin+'/__f5/health',{signal:AbortSignal.timeout(800)})).status===200){ready=true;break}}catch{}await wait(250)}
 assert.ok(ready,'Existing local Worker did not start: '+log.slice(-1500));
 const failures=[];
 for(const engine of ['chromium','webkit']){
  try{
   browser=engine==='chromium'?await chromium.launch({headless:true,channel:'chrome'}):await webkit.launch({headless:true});
   const suffix=randomUUID().replaceAll('-','').slice(0,12);
   const reg=await fetch(origin+'/api/register',{method:'POST',headers:{origin,'x-talera-f5-key':gate,'cf-connecting-ip':engine==='chromium'?'192.0.2.81':'192.0.2.82','content-type':'application/json'},
    body:JSON.stringify({email:'home-swipe-'+suffix+'@example.invalid',username:'swipe'+suffix,displayName:'Technical Home swipe',password:'Synthetic_Home_Swipe_Only_2026',birthDate:'1974-04-02'})});
   assert.equal(reg.status,200,(await reg.clone().text()).slice(0,200));const sid=/talera_sid=([a-f0-9]{64})/.exec(reg.headers.get('set-cookie')||'')?.[1];assert.ok(sid);
   const ctx=await browser.newContext({...devices['iPhone 13'],viewport:{width:390,height:844},locale:'nl-NL',serviceWorkers:'block',extraHTTPHeaders:{'x-talera-f5-key':gate}});
   try{
    await ctx.addCookies([{name:'talera_sid',value:sid,domain:'127.0.0.1',path:'/',secure:false,httpOnly:true,sameSite:'Lax'}]);
    await ctx.addInitScript(()=>{window.__ciHomeInput=[];for(const type of ['touchstart','touchmove','touchend','touchcancel'])document.addEventListener(type,e=>window.__ciHomeInput.push({type,trusted:e.isTrusted,ms:performance.now(),cancelable:e.cancelable,y:e.touches?.[0]?.clientY??e.changedTouches?.[0]?.clientY,x:e.touches?.[0]?.clientX??e.changedTouches?.[0]?.clientX,target:e.target?.tagName,cls:String(e.target?.className||'').slice(0,80)}),{capture:true,passive:true})});
    const page=await ctx.newPage();
    const scriptViolations=[];
    await page.exposeFunction('reportHomeScriptViolation',directive=>scriptViolations.push(directive));
    await page.addInitScript(()=>{
     if(!['/mijn-leven','/meldingen'].includes(location.pathname))return;
     document.addEventListener('securitypolicyviolation',event=>{
      if(event.effectiveDirective.startsWith('script-src')){
       window.reportHomeScriptViolation(event.effectiveDirective);
      }
     });
    });
    page.on('pageerror',e=>console.log('TALERA_HOME_PAGE_ERROR',engine,String(e.message).slice(0,250)));
    console.log('TALERA_HOME_SHEET_ACCOUNT_READY',engine);
    await page.goto(origin+'/tell',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>typeof window.TaleraMemories?.save==='function');
    const fixture=await page.evaluate(async()=>{
     const year=new Date().getFullYear(),ids=[];
     const c=document.createElement('canvas');c.width=c.height=96;c.getContext('2d').fillStyle='#2674ae';c.getContext('2d').fillRect(0,0,96,96);
     const blob=await new Promise(r=>c.toBlob(r,'image/png'));
     for(let i=0;i<16;i++){
      const row=await window.TaleraMemories.save({title:'Technical swipe '+i,date:year+'-01-'+String(i+1).padStart(2,'0'),text:'Synthetic',tags:['Topic '+i]},[new File([blob],'swipe-'+i+'.png',{type:'image/png'})]);
      if(!row?.id)throw Error('Real synthetic storage failed');ids.push(row.id);
     }
     return {ids,year};
    });
    const openHome=async()=>{
     await page.goto(origin+'/mijn-leven',{waitUntil:'domcontentloaded'});
     await page.waitForFunction(()=>!!window.__taleraSheetProbe&&document.body.dataset.tab==='mine'&&!!document.querySelector('#demoCards.talera-own-topics-ready'),null,{timeout:20000});
     assert.ok((await page.locator('#talera-v18-home-fixed').textContent()).includes('const protectedControls='),'Exact integrated gesture source not loaded');
     await settled(page,false);
    };
    await openHome();
    console.log('TALERA_HOME_SHEET_FIXTURE_READY',engine,fixture.ids.length,JSON.stringify(await state(page)));
    const driver=await touchDriver(page,ctx,engine);
    const observed=[];
    // Start on title, year-box heading and actual new-memory link. No
    // navigation on a vertical drag beginning on a real interactive link.
    for(const selector of ['#sheetBody .sheet-title','#v17-timebox .v17-timehead','#sheetBody .main-only .action-start','#sheetHandle']){
     const before=await settled(page,false),p=await point(page,selector);
     console.log('TALERA_HOME_SHEET_TARGET',engine,selector,JSON.stringify(p));
     await page.evaluate(()=>window.__ciHomeInput.length=0);
     await driver.start(p);
     let first=null,delivered=null;
     // Chromium's native gesture recognizer can coalesce tiny CDP movements.
     // Never confuse a browser-undelivered movement with a delayed app response.
     // Require real motion at the first delivered clear vertical event, and a
     // total short swipe no greater than 24 CSS px. WebKit controlled events
     // must still move at 12 CSS px.
     for(const dy of engine==='chromium'?[8,12,16,20,24]:[12,24]){
      await driver.move(0,-dy);
      await wait(55);
      const sample=await state(page);
      const trace=await page.evaluate(()=>window.__ciHomeInput.slice());
      console.log('TALERA_HOME_SHEET_MOVE',JSON.stringify({engine,selector,dy,sample,trace}));
      const clear=trace.find(e=>e.type==='touchmove'&&Math.abs(p.y-e.y)>=5);
      if(clear&&!delivered){
       delivered=clear;
       assert.equal(sample.drag,true,'First delivered vertical gesture did not move the panel: '+JSON.stringify({sample,trace}));
       assert.ok(sample.sheetY<before.sheetY-4,'Panel did not follow the first delivered move');
       first={...sample,deliveredPx:Math.abs(p.y-clear.y)};
      }
     }
     assert.ok(first&&delivered,'No short native movement reached the existing panel (24px maximum)');
     await driver.end(0,-24);
     const firstSettled=await settled(page,true);
     // A compositor may paint one more frame after class/ARIA settlement.
     // Keep the original geometric requirement, bound the additional wait,
     // and report the first and final physical positions for diagnosis.
     const geometryStart=performance.now();
     try{await page.waitForFunction(y=>window.__taleraSheetProbe.state().sheetY<y-100,before.sheetY,{timeout:500})}
     catch(error){console.error('TALERA_HOME_SHEET_SETTLE_GEOMETRY_FAIL',JSON.stringify({engine,selector,before,firstSettled,final:await state(page)}));throw error}
     const after=await state(page);
     console.log('TALERA_HOME_SHEET_SETTLE_GEOMETRY',JSON.stringify({engine,selector,before,firstSettled,after,geometryMs:performance.now()-geometryStart}));
     assert.ok(after.sheetY<before.sheetY-100,'Short swipe failed to reach existing expanded position');
     assert.equal(new URL(page.url()).pathname,'/mijn-leven','Vertical drag accidentally navigated');
     const trust=await page.evaluate(()=>window.__ciHomeInput.filter(e=>e.type==='touchmove').at(-1)?.trusted);
     assert.equal(trust,engine==='chromium','Gesture input provenance mismatch');
     observed.push({selector,firstDelta:before.sheetY-first.sheetY,firstDeliveredPx:first.deliveredPx,openY:after.sheetY,collapsedY:before.sheetY,trusted:trust});
     // The existing expanded grip is overlapped by the unchanged header at
     // this viewport. Reopen the same real Home route to reset for the next
     // independent upward swipe; do not force a click through the mast.
     await openHome();
    }
    // Horizontal range input remains separate; unchanged native control.
    const p=await point(page,'#v17-year-slider');
    const slider=page.locator('#v17-year-slider');
    const initialYear=Number(await slider.inputValue());
    await driver.start(p);await driver.move(-55,0);await driver.end(-55,0);
    await settled(page,false);
    const inputBefore=Number(await slider.inputValue());
    console.log('TALERA_HOME_RANGE_SWIPE',JSON.stringify({engine,initialYear,afterSwipe:inputBefore}));
    const lo=Number(await slider.getAttribute('min')),hi=Number(await slider.getAttribute('max'));
    const want=inputBefore===lo?hi:lo;
    await slider.fill(String(want));await page.waitForFunction(v=>Number(document.getElementById('v17-year-slider').value)===v,want);
    assert.equal((await state(page)).expanded,false);
    // Interrupt an in-progress transition with another deliberate touch.
    // Keep the original movements, hit test, state assertion and timeout.
    // Only on failure capture the existing native input trace and geometry.
    const interrupt={firstPoint:null,secondPoint:null,firstState:null};
    try{
     interrupt.firstPoint=await point(page,'#sheetBody .sheet-title');
     await driver.start(interrupt.firstPoint);await driver.move(0,-24);await driver.end(0,-24);
     interrupt.firstState=await state(page);assert.equal(interrupt.firstState.settling,true);
     interrupt.secondPoint=await point(page,'#sheetBody .sheet-title');
     await driver.start(interrupt.secondPoint);await driver.move(0,25);await driver.end(0,25);
     await settled(page,false);
    }catch(error){
     try{
      const final=await page.evaluate(()=>{
       const p=window.__taleraSheetProbe?.state(),sheet=document.getElementById('sheet'),area=document.getElementById('sheetBody'),handle=document.getElementById('sheetHandle');
       return {state:p,aria:handle?.getAttribute('aria-expanded'),sheetClass:sheet?.className,
        bodyTouchAction:area?getComputedStyle(area).touchAction:null,
        events:window.__ciHomeInput.slice(-24)};
      });
      console.error('TALERA_HOME_SHEET_INTERRUPT_FAILURE',JSON.stringify({engine,...interrupt,final}));
     }catch(diagnosticError){console.error('TALERA_HOME_SHEET_INTERRUPT_DIAGNOSTIC_UNAVAILABLE',String(diagnosticError?.message||diagnosticError).slice(0,150))}
     throw error;
    }
    // Genuine tap still opens the original grip. Expanded content retains
    // native scrolling: real touch gesture in Chromium. Mobile WebKit does not
    // support native automation of scroll gestures or mouse wheel. Verify that
    // its app leaves the touch uncancelled and its genuine DOM scroller works.
    await page.locator('#sheetHandle').tap();await settled(page,true);
    const scrollInfo=await page.locator('#sheetBody').evaluate(el=>({scrollHeight:el.scrollHeight,clientHeight:el.clientHeight}));
    assert.ok(scrollInfo.scrollHeight>scrollInfo.clientHeight+60,'Synthetic real memories do not make a scrollable Home');
    const q=await point(page,'#v17-timebox .v17-timehead');
    if(engine==='chromium'){await driver.start(q);await driver.move(0,-25);await driver.move(0,-90);await driver.end(0,-90)}
    else{
     await driver.start(q);
     const m=await driver.move(0,-25);
     assert.equal(m?.defaultPrevented,false,'Expanded WebKit content gesture was cancelled');
     assert.equal((await state(page)).drag,false,'Expanded WebKit content gesture hijacked by panel');
     await driver.end(0,-25);
     await page.locator('#sheetBody').evaluate(el=>el.scrollBy(0,150));
    }
    await page.waitForFunction(()=>document.getElementById('sheetBody').scrollTop>10,null,{timeout:4000});
    assert.equal((await state(page)).expanded,true,'Normal content scroll collapsed sheet');
    await openHome();
    // On an ordinary tap the actual link still opens the existing editor.
    const actionPoint=await point(page,'#sheetBody .main-only .action-start');
    await Promise.all([page.waitForURL('**/tell**',{timeout:10000}),page.touchscreen.tap(actionPoint.x,actionPoint.y)]);
    await page.waitForFunction(()=>typeof window.TaleraMemories?.list==='function');
    const ids=await page.evaluate(async()=> (await window.TaleraMemories.list()).map(x=>x.id));
    assert.deepEqual(ids.slice().sort(),fixture.ids.slice().sort(),'Gesture/navigation altered original story identities');
    await driver.close();
    for(const route of ['/meldingen','/mijn-leven?published='+encodeURIComponent(fixture.ids[0])]){
     const response=await page.goto(origin+route,{waitUntil:'load'});
     assert.equal(response.status(),200);
     await page.waitForFunction(()=>typeof window.TaleraMemories?.list==='function');
    }
    assert.deepEqual(scriptViolations,[],'Signed-in Home routes must use only scripts permitted by their CSP');
    console.log('TALERA_HOME_SHEET_BROWSER_PASS',JSON.stringify({engine,trustedSwipes:engine==='chromium',controlledDomSwipes:engine==='webkit',observed,nativeContentScroll:engine==='chromium',webKitUncancelledGestureAndDomScroll:engine==='webkit',rangeIndependent:true,tapNavigation:true,interruptible:true,originalIdsIntact:true,physicalIphone:false}));
   }finally{await ctx.close()}
  }catch(error){failures.push(error);console.error('TALERA_HOME_SHEET_BROWSER_FAIL',engine,error.stack||error.message)}
  finally{await browser?.close();browser=null}
 }
 if(failures.length)throw new AggregateError(failures,'Home sheet browser checks failed');
}finally{
 await browser?.close();
 if(worker.exitCode===null){const done=once(worker,'exit');worker.kill('SIGTERM');await Promise.race([done,wait(2500)])}
 rmSync(dir,{recursive:true,force:true});
}
