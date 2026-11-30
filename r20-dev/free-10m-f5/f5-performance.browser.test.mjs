// Real integrated Free Worker, disposable technical account and browser IDB.
// No live data, no production deployment. Run identically on baseline/candidate.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {randomUUID,createHash} from 'node:crypto';
import {mkdirSync,rmSync,readFileSync,existsSync,openSync,readSync,closeSync,statSync} from 'node:fs';
import path from 'node:path';
import {once} from 'node:events';
import {chromium,webkit,devices} from 'playwright';
import {diagnoseLocalNativeOriginal} from './f5-video-quality.browser-test.mjs';
const here=path.resolve('r20-dev/free-10m-f5');
const dir=path.join(here,'generated','performance-'+randomUUID());
mkdirSync(dir,{recursive:true});
const origin='http://127.0.0.1:8864',gate='1'.repeat(64);
const sample=process.env.TALERA_PERFORMANCE_SAMPLE||'candidate';
const worker=spawn(path.resolve('node_modules/.bin/wrangler'),['dev','--local','--ip','127.0.0.1','--port','8864','--config',path.join(here,'wrangler.jsonc'),'--persist-to',path.join(dir,'worker-do'),'--var','STAGING_F5_KEY:'+gate,'--var','STAGING_ACCESS_KEY:'+'2'.repeat(64),'--var','STAGING_SOCIAL_KEY:'+'3'.repeat(64),'--var','AUTH_NAMESPACE_KEY:SYNTHETIC_F5_PERFORMANCE_ONLY_LOCAL_TEST_KEY','--var','DEMO_IDENTITY_KEY:SYNTHETIC_F5_PERFORMANCE_ONLY_LOCAL_SOCIAL_KEY'],{env:{...process.env,CI:'true',BROWSER:'none',WRANGLER_SEND_METRICS:'false'},stdio:['ignore','pipe','pipe']});
let log='',browser;
worker.stdout.on('data',x=>log=(log+x).slice(-6000));worker.stderr.on('data',x=>log=(log+x).slice(-6000));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
// Actual Linux browser process snapshots, not a JS heap proxy or an iPhone
// estimate. PSS apportions shared mappings; neither value is a peak sample.
function processRows(){
 return execFileSync('ps',['-eo','pid=,ppid=,comm='],{encoding:'utf8',timeout:3000}).trim().split('\n').map(line=>{
  const m=line.trim().match(/^(\d+)\s+(\d+)\s+(.+)$/);return m?{pid:Number(m[1]),ppid:Number(m[2]),name:m[3]}:null;
 }).filter(Boolean);
}
// WebKit's sandbox can launch/reparent process helpers outside the direct
// Playwright descendant tree. On this dedicated CI runner also include
// newly created browser-named processes, never preexisting foreign ones.
let browserProcessBaseline=new Set();
function browserMemory(){
 try{
  const rows=processRows();
  const descendants=new Set([process.pid]);
  for(let changed=true;changed;){changed=false;for(const row of rows)if(descendants.has(row.ppid)&&!descendants.has(row.pid)){descendants.add(row.pid);changed=true}}
  const processes=rows.filter(r=>(descendants.has(r.pid)||!browserProcessBaseline.has(r.pid))&&/chrome|chromium|headless|webkit|minibrowser|wpewebprocess/i.test(r.name));
  let pssKiB=0,rssKiB=0,read=0;
  for(const row of processes)try{
   const text=readFileSync('/proc/'+row.pid+'/smaps_rollup','utf8');
   const pss=text.match(/^Pss:\s+(\d+) kB/m),rss=text.match(/^Rss:\s+(\d+) kB/m);
   if(pss&&rss){pssKiB+=Number(pss[1]);rssKiB+=Number(rss[1]);read++}
  }catch{}
  const names={};for(const row of processes)names[row.name]=(names[row.name]||0)+1;
  return {processes:processes.length,measured:read,names,scope:'descendants-or-new-browser-named-process',pssKiB:read?pssKiB:null,rssKiB:read?rssKiB:null,physicalIphone:false,peak:false};
 }catch(error){return {unavailable:error.message.slice(0,150),physicalIphone:false,peak:false}}
}
try{
 let started=false;
 for(let i=0;i<140;i++){if(worker.exitCode!==null)break;try{if((await fetch(origin+'/__f5/health',{signal:AbortSignal.timeout(800)})).status===200){started=true;break}}catch{}await wait(280)}
 assert.ok(started,'Local worker failed: '+log.slice(-3000));
 const engine=process.env.TALERA_PERFORMANCE_BROWSER==='webkit'?'webkit':'chromium';
 try{browserProcessBaseline=new Set(processRows().map(x=>x.pid))}catch{}
 browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({headless:true,...(process.env.CI?{channel:'chrome'}:{})});
 const failures=[];
 for(const count of [6,120]){
  const suffix=randomUUID().replaceAll('-','').slice(0,12);
  const signed=await fetch(origin+'/api/register',{method:'POST',headers:{origin,'x-talera-f5-key':gate,'cf-connecting-ip':count===6?'192.0.2.61':'192.0.2.62','content-type':'application/json'},body:JSON.stringify({email:'perf-'+suffix+'@example.invalid',username:'perf'+suffix,displayName:'Synthetic technical test',password:'Synthetic_Free_Only_Roll_2026',birthDate:'1974-04-02'})});
  assert.equal(signed.status,200,(await signed.clone().text()).slice(0,250));const sid=/talera_sid=([a-f0-9]{64})/.exec(signed.headers.get('set-cookie')||'')?.[1];assert.ok(sid);
  const ctx=await browser.newContext({...devices['iPhone 13'],locale:'nl-NL',serviceWorkers:'block',extraHTTPHeaders:{'x-talera-f5-key':gate}});
  try{
   await ctx.addCookies([{name:'talera_sid',value:sid,domain:'127.0.0.1',path:'/',secure:false,httpOnly:true,sameSite:'Lax'}]);
   await ctx.addInitScript(()=>{
    const counts={catalog:0,media:0,urlsCreated:0,urlsRevoked:0,urlsLive:0};
    const live=new Set(),create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
    URL.createObjectURL=blob=>{const url=create(blob);live.add(url);counts.urlsCreated++;counts.urlsLive=live.size;return url};
    URL.revokeObjectURL=url=>{if(live.delete(url))counts.urlsRevoked++;counts.urlsLive=live.size;return revoke(url)};
    const mediaReadTrace=[];window.__perfMediaReadTrace=mediaReadTrace;
    for(const name of ['get','getAll']){const original=IDBObjectStore.prototype[name];IDBObjectStore.prototype[name]=function(...args){if(this.name==='stories'&&name==='getAll')counts.catalog++;if(this.name==='files'&&name==='get'){counts.media++;if(mediaReadTrace.length<256)mediaReadTrace.push({key:String(args[0]),ms:performance.now()})}return original.apply(this,args)}}
    window.__perfCounts=counts;
    window.__perfDocument={token:crypto.randomUUID(),pageshow:[]};
    window.addEventListener('pageshow',event=>window.__perfDocument.pageshow.push({persisted:event.persisted,ms:performance.now()}));
    // Observe actual native resource selection, including transient errors
    // that may remove the player before the polling assertion can see it.
    const trace=[],nodes=new WeakMap();let nextNode=0;
    window.__perfNativeVideoTrace=trace;
    // Test-only observer of the same native player retirement. Record a
    // source-less reset across the next real navigation, never alter play.
    const nativeLoad=HTMLMediaElement.prototype.load;
    HTMLMediaElement.prototype.load=function(...args){
     if(this.matches('video.talera-v61-inline-video')&&!this.hasAttribute('src')){
      try{sessionStorage.setItem('talera-ci-retired-native-video',JSON.stringify({paused:this.paused,connected:this.isConnected,sourceRemoved:true,storyId:window.__taleraTimelineRuntime?.currentMemory?.()?.storyId||null}))}catch(_){}
     }
     return nativeLoad.apply(this,args);
    };
    for(const name of ['loadstart','loadedmetadata','loadeddata','canplay','playing','stalled','abort','error'])document.addEventListener(name,e=>{
     const v=e.target;if(!v?.matches?.('video.talera-v61-inline-video'))return;
     if(!nodes.has(v))nodes.set(v,++nextNode);
     trace.push({event:name,node:nodes.get(v),storyId:window.__taleraTimelineRuntime?.currentMemory?.()?.storyId||null,
      ready:v.readyState,network:v.networkState,width:v.videoWidth,height:v.videoHeight,error:v.error?.code||null,
      connected:v.isConnected,originalBlob:v.currentSrc.startsWith('blob:'),currentTime:v.currentTime});
     if(trace.length>80)trace.shift();
    },true);
    let seed=4217;Math.random=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646};
   });
   const page=await ctx.newPage();
   await page.goto(origin+'/tell',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>typeof window.TaleraMemories?.save==='function');
   const fixture=await page.evaluate(async n=>{
    let selected;const ids=[];
    for(let i=0;i<n;i++){
     const c=document.createElement('canvas');c.width=256;c.height=256;
     const x=c.getContext('2d');x.fillStyle='rgb('+((i*37)%255)+',60,160)';x.fillRect(0,0,256,256);
     const b=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
     const file=new File([b],'synthetic-'+i+'.png',{type:'image/png'});
     const r=await window.TaleraMemories.save({title:'Performance '+i,date:'2024-'+String(Math.floor(i/28)+1).padStart(2,'0')+'-'+String(i%28+1).padStart(2,'0'),text:'Synthetic',tags:['Performance'],narrationCues:[]},[file]);
     assertRow(r);ids.push(r.id);selected={id:r.id,key:r.items[0].key,sha:[...new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('')};
    }
    return {...selected,ids};
    function assertRow(r){if(!r?.id)throw Error('Missing real saved row')}
   },count);
   const selected=fixture.id;
   async function measured(url,ready,label){
    const t=Date.now();
    await page.goto(origin+url,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(ready,selected,{timeout:30000});
    const readyMs=Date.now()-t,atReady=await page.evaluate(()=>({...window.__perfCounts}));
    await wait(1000);
    const after=await page.evaluate(()=>({...window.__perfCounts}));
    return {label,readyMs,atReady,after};
   }
   const homeReady=()=>{const i=document.getElementById('heroImage');return i?.complete&&i.naturalWidth>0&&i.currentSrc.startsWith('blob:')&&document.getElementById('heroCaption')?.dataset.presentHref.includes('memory=local-')&&!!document.querySelector('#demoCards.talera-own-topics-ready')};
   const presentReady=id=>{const m=window.__taleraTimelineRuntime?.currentMemory?.();return m?.storyId===id&&m.image?.startsWith('blob:')&&Array.from(document.querySelectorAll('#photoStage img')).some(x=>x.src===m.image&&x.complete&&x.naturalWidth>0)};
   const measurements=[];
   measurements.push(await measured('/mijn-leven',homeReady,'home-first'));
   measurements.push(await measured('/mijn-leven',homeReady,'home-reopen'));
   measurements.push(await measured('/present?memory='+encodeURIComponent(selected),presentReady,'present-first'));
   measurements.push(await measured('/present?memory='+encodeURIComponent(selected),presentReady,'present-reopen'));
   const persisted=await page.evaluate(async id=>{const row=await window.TaleraMemories.get(id);const file=await window.TaleraMemories.blob(row.items[0].key);return {id:row.id,key:row.items[0].key,size:file.size,sha:[...new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('')}},selected);
   assert.equal(persisted.id,selected);assert.equal(persisted.key,fixture.key);assert.equal(persisted.sha,fixture.sha);assert.ok(persisted.size>0);
   console.log('TALERA_PERFORMANCE',JSON.stringify({sample,engine,count,measurements,originalStillReadable:true}));
   // Exercise the same timeline bridge repeatedly in one real product
   // document; URL counters are not a native RAM measurement.
   if(count===120){
    const nativeBefore=browserMemory();
    const before=await page.evaluate(()=>({...window.__perfCounts}));
    const seq=fixture.ids.filter((_,i)=>i%2===0).slice(0,50);
    await page.evaluate(async ids=>{
     const rt=window.__taleraTimelineRuntime;
     for(const id of ids){
      const m=rt.findMemory({storyId:id});if(!m)throw Error('Timeline catalog missing fixture '+id);
      rt.setCenter(m.ms);rt.writeMemory(m);rt.draw();
      await new Promise(requestAnimationFrame);
     }
    },seq);
    const finalId=seq.at(-1);
    await page.waitForFunction(presentReady,finalId,{timeout:30000});
    await wait(1000);
    const after=await page.evaluate(()=>({...window.__perfCounts}));
    let jsHeapBytes=null;
    if(engine==='chromium'){
     const cdp=await ctx.newCDPSession(page);
     await cdp.send('Performance.enable');
     jsHeapBytes=(await cdp.send('Performance.getMetrics')).metrics.find(x=>x.name==='JSHeapUsedSize')?.value??null;
     await cdp.detach();
    }
    console.log('TALERA_PERFORMANCE_RAPID',JSON.stringify({sample,engine,count,steps:seq.length,before,after,jsHeapBytes,finalCorrect:true,notNativeIosMemory:true,nativeLinuxSnapshots:{before:nativeBefore,after:browserMemory()}}));
    // Return to an early record after the inactivity-retention pass. This
    // verifies recreated temporary media, not merely reduced URL counts.
    const early=seq[0],returnStart=performance.now();
    const discarded=await page.evaluate(id=>{
     const rt=window.__taleraTimelineRuntime,m=rt.findMemory({storyId:id});
     if(!m)throw Error('Early fixture absent from real timeline');
     const wasUnhydrated=!!m._photoLoading;
     rt.setCenter(m.ms);rt.writeMemory(m);rt.draw();return wasUnhydrated;
    },early);
    await page.waitForFunction(presentReady,early,{timeout:30000});
    const color=await page.evaluate(id=>{
     const m=window.__taleraTimelineRuntime.currentMemory();
     if(m.storyId!==id)throw Error('Wrong return story');
     const image=[...document.querySelectorAll('#photoStage img')].find(x=>x.src===m.image&&x.complete&&x.naturalWidth);
     const c=document.createElement('canvas');c.width=c.height=1;const x=c.getContext('2d');x.drawImage(image,0,0,1,1);return [...x.getImageData(0,0,1,1).data].slice(0,3);
    },early);
    assert.ok(Math.abs(color[0]-0)<12&&Math.abs(color[1]-60)<12&&Math.abs(color[2]-160)<12,'Wrong photo pixels after distant return: '+color.join(','));
    console.log('TALERA_PERFORMANCE_RETURN_EARLY',JSON.stringify({sample,engine,count,discarded,readyMs:performance.now()-returnStart,correctPixels:true}));

   }
   const editStart=performance.now();
   await page.goto(origin+'/tell?edit='+encodeURIComponent(selected),{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>{const img=document.querySelector('.talera-work-tiles .tile img'),save=document.getElementById('publish');return img?.complete&&img.naturalWidth>0&&!!save&&!save.disabled},null,{timeout:30000});
   console.log('TALERA_PERFORMANCE_EDITOR',JSON.stringify({sample,engine,count,readyMs:performance.now()-editStart,counts:await page.evaluate(()=>({...window.__perfCounts}))}));

   if(count===120){
    // Real browser history, not programmatic pageshow or a new product
    // route. Whether the engine actually restores from BFCache is recorded.
    await page.goto(origin+'/mijn-leven',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(homeReady,selected,{timeout:30000});
    const beforeHistory=await page.evaluate(()=>window.__perfDocument);
    await page.goto(origin+'/present?memory='+encodeURIComponent(selected),{waitUntil:'domcontentloaded'});
    await page.waitForFunction(presentReady,selected,{timeout:30000});
    const backStart=performance.now();let backMs=null,backError=null,hero=null;
    try{
     await page.goBack({waitUntil:'commit',timeout:15000});
     await page.waitForFunction(homeReady,selected,{timeout:15000});
     backMs=performance.now()-backStart;
     hero=await page.evaluate(()=>{
      const image=document.getElementById('heroImage'),href=document.getElementById('heroCaption').dataset.presentHref;
      const c=document.createElement('canvas');c.width=c.height=1;const x=c.getContext('2d');x.drawImage(image,0,0,1,1);
      return {id:new URL(href,location.origin).searchParams.get('memory'),pixels:[...x.getImageData(0,0,1,1).data].slice(0,3)};
     });
     const index=fixture.ids.indexOf(hero.id);
     assert.ok(index>=0,'Browser back showed a different library');
     const expected=[(index*37)%255,60,160];assert.ok(hero.pixels.every((v,i)=>Math.abs(v-expected[i])<12),'Browser back showed the wrong story cover');
    }catch(error){backError=error.message.slice(0,220);failures.push(Error('Existing browser-back Home failed: '+backError))}
    const afterHistory=await page.evaluate(()=>({document:window.__perfDocument,path:location.pathname,heroReady:!!document.getElementById('heroImage')?.naturalWidth})).catch(()=>null);
    console.log('TALERA_PERFORMANCE_BROWSER_BACK',JSON.stringify({sample,engine,count,backMs,backError,heroCorrect:!!hero&&!backError,sameDocument:beforeHistory?.token===afterHistory?.document?.token,beforeHistory,afterHistory}));
    // Sustained work on the same real timeline and all 120 stored photos.
    // Keep one presentation document alive; observe quiescent URL counts
    // and Linux process snapshots, not a peak or physical iPhone RAM limit.
    await page.goto(origin+'/present?memory='+encodeURIComponent(selected),{waitUntil:'domcontentloaded'});
    await page.waitForFunction(presentReady,selected,{timeout:30000});
    await wait(1000);
    const sustainedBefore={counts:await page.evaluate(()=>({...window.__perfCounts})),native:browserMemory()};
    const sustainedRounds=[];
    for(let round=0;round<5;round++){
     const seq=Array.from({length:100},(_,i)=>fixture.ids[(i*37+round*59)%fixture.ids.length]);
     if(round===4)seq[seq.length-1]=selected;
     const start=performance.now();
     await page.evaluate(async ids=>{
      const rt=window.__taleraTimelineRuntime;
      for(const id of ids){
       const m=rt.findMemory({storyId:id});if(!m)throw Error('Sustained timeline catalog lost '+id);
       rt.setCenter(m.ms);rt.writeMemory(m);rt.draw();
       await new Promise(requestAnimationFrame);
      }
     },seq);
     const finalId=seq.at(-1);
     await page.waitForFunction(presentReady,finalId,{timeout:30000});
     const correctPixel=await page.evaluate(id=>{
      const m=window.__taleraTimelineRuntime.currentMemory();
      if(m.storyId!==id)throw Error('Sustained timeline selected wrong story');
      const img=[...document.querySelectorAll('#photoStage img')].find(x=>x.src===m.image&&x.complete&&x.naturalWidth);
      const c=document.createElement('canvas');c.width=c.height=1;const ctx=c.getContext('2d');
      ctx.drawImage(img,0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].slice(0,3);
     },finalId);
     const expected=[(fixture.ids.indexOf(finalId)*37)%255,60,160];
     assert.ok(correctPixel.every((v,i)=>Math.abs(v-expected[i])<12),'Wrong selected original pixels after sustained switches');
     const readyMs=performance.now()-start;
     await wait(1000);
     const counts=await page.evaluate(()=>({...window.__perfCounts}));
     sustainedRounds.push({round:round+1,steps:seq.length,readyMs,counts,native:browserMemory(),correctPixels:true});
    }
    const last=await page.evaluate(async id=>{
     const row=await window.TaleraMemories.get(id),file=await window.TaleraMemories.blob(row.items[0].key);
     return {id:row.id,key:row.items[0].key,sha:[...new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('')};
    },selected);
    assert.deepEqual(last,{id:selected,key:fixture.key,sha:fixture.sha},'Selected stored original changed after sustained switching');
    console.log('TALERA_PERFORMANCE_SUSTAINED_SWITCHES',JSON.stringify({sample,engine,count,totalSteps:500,before:sustainedBefore,rounds:sustainedRounds,finalOriginalIdAndShaExact:true,physicalIphone:false,peak:false}));
    if(sample==='candidate')assert.ok(sustainedRounds.every(r=>r.counts.urlsLive<=18),'Quiescent presentation object URL bound exceeded during sustained switching');
    if(sample==='candidate'){
     // Candidate-only lifecycle regression AFTER all comparable measurements.
     // Same authenticated product, actual store, actual optional native video.
     // Start its real existing fallback on a later video frame, then change
     // memory as soon as the real native element is attached (no fake decoder).
     const bytes=readFileSync(path.join(dir,'synthetic-4k.mp4'));
     await page.goto(origin+'/tell',{waitUntil:'domcontentloaded'});
     await page.waitForFunction(()=>typeof window.TaleraMemories?.save==='function');
     const posterFixture=await page.evaluate(async data=>{
      const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
      const ctx=canvas.getContext('2d');ctx.fillStyle='rgb(80,120,200)';ctx.fillRect(0,0,96,96);
      const photo=new File([await new Promise(r=>canvas.toBlob(r,'image/png'))],'fallback-first.png',{type:'image/png'});
      const video=new File([Uint8Array.from(atob(data),x=>x.charCodeAt(0))],'fallback-original.mp4',{type:'video/mp4'});
      const row=await window.TaleraMemories.save({title:'Technical optional poster lifetime',date:'2025-02-01',text:'Synthetic only'},[photo,video]);
      return {id:row.id,key:row.items.find(x=>x.kind==='video').key,size:video.size};
     },bytes.toString('base64'));
     await page.goto(origin+'/present?memory='+encodeURIComponent(posterFixture.id),{waitUntil:'domcontentloaded'});
     await page.waitForFunction(id=>window.__taleraTimelineRuntime?.currentMemory?.()?.storyId===id&&
       window.__taleraTimelineRuntime.currentMemory()._photoLoading===false&&
       typeof window.__taleraTryMissingPosterAfterFailure==='function',posterFixture.id,{timeout:15000});
     await page.evaluate(({key,nextId})=>{
      const rt=window.__taleraTimelineRuntime,store=window.TaleraMemories,owner=rt.currentMemory();
      const index=owner._zeroFrames.findIndex(x=>x.key===key);
      if(index!==1||owner._zeroFrames[index].url)throw Error('Expected optional unprepared second video cover');
      const other=rt.findMemory({storyId:nextId});if(!other)throw Error('Missing real next story');
      const state=window.__perfPosterAbort={started:false,attached:false,aborted:false,detached:false,revoked:false,result:null};
      const maker=store.makeVideoPoster,originalRevoke=URL.revokeObjectURL.bind(URL);
      const before=owner.photos[index];let observed=null,url=null;
      URL.revokeObjectURL=value=>{if(value===url)state.revoked=true;return originalRevoke(value)};
      store.makeVideoPoster=(original,signal)=>{
       state.started=true;state.originalBytes=original.size;
       const result=maker(original,signal);
       observer.signal=signal;return result.then(value=>{
        state.result=value===null;state.oldCoverUnchanged=owner.photos[index]===before&&!owner._zeroFrames[index].url;
        store.makeVideoPoster=maker;URL.revokeObjectURL=originalRevoke;return value;
       });
      };
      const observer=new MutationObserver(()=>{
       if(state.attached)return;
       observed=[...document.querySelectorAll('video[aria-hidden="true"]')].find(v=>v.getAttribute('src')?.startsWith('blob:'));
       if(!observed)return;
       observer.disconnect();url=observed.getAttribute('src');state.attached=true;
       // Existing actual timeline selector, no new player or navigation route.
       rt.setCenter(other.ms);rt.writeMemory(other);rt.draw();
       state.aborted=observer.signal?.aborted===true;
       state.detached=!observed.isConnected&&observed.getAttribute('src')===null;
      });
      observer.observe(document.body,{childList:true,subtree:true});
      window.__taleraTryMissingPosterAfterFailure(owner,index);
     },{key:posterFixture.key,nextId:selected});
     await page.waitForFunction(()=>window.__perfPosterAbort?.result!==null&&window.__perfPosterAbort?.attached,null,{timeout:10000});
     const cancelled=await page.evaluate(()=>window.__perfPosterAbort);
     assert.equal(cancelled.originalBytes,posterFixture.size);
     for(const flag of ['started','attached','aborted','detached','revoked','result','oldCoverUnchanged'])assert.equal(cancelled[flag],true,'Optional old poster '+flag+' failed');
     await page.waitForFunction(presentReady,selected,{timeout:15000});
     console.log('TALERA_PERFORMANCE_OPTIONAL_POSTER_ABORT',JSON.stringify({engine,actualNativeElement:true,...cancelled,nextOriginalCorrect:true}));
     // The same cancelled synthetic video's missing sidecar is still in
     // the real library. Observe a real hidden decoder on the actual Home
     // while dispatching controlled scroll events, then allow repair again.
     // This is a scheduling regression, not a touch-latency measurement.
     await page.addInitScript(()=>{
      if(location.pathname!=='/mijn-leven')return;
      const state=window.__perfHomeRepairHold={inputEvents:0,lastInput:null,stopped:false,firstAttached:null,quietMs:null};
      const input=()=>{state.inputEvents++;state.lastInput=performance.now();document.dispatchEvent(new Event('scroll'))};
      const timer=setInterval(input,75);input();
      setTimeout(()=>{clearInterval(timer);state.stopped=true},1400);
      const observer=new MutationObserver(()=>{
       const video=[...document.querySelectorAll('video[aria-hidden="true"]')].find(v=>v.getAttribute('src')?.startsWith('blob:'));
       if(!video||state.firstAttached!==null)return;
       state.firstAttached=performance.now();state.quietMs=state.firstAttached-state.lastInput;state.attachedAfterScrollStopped=state.stopped;
       observer.disconnect();
      });
      observer.observe(document,{childList:true,subtree:true});
     });
     await page.goto(origin+'/mijn-leven',{waitUntil:'domcontentloaded'});
     await page.waitForFunction(homeReady,selected,{timeout:15000});
     await page.waitForFunction(()=>window.__perfHomeRepairHold?.firstAttached!==null&&window.__perfHomeRepairHold?.firstAttached!==undefined,null,{timeout:20000});
     const held=await page.evaluate(()=>window.__perfHomeRepairHold);
     assert.ok(held.inputEvents>=10,'Controlled repeated scroll events missing');
     assert.equal(held.attachedAfterScrollStopped,true,'Home launched an optional native decoder during active input');
     assert.ok(held.quietMs>=420,'Home did not preserve a quiet interval before repair');
     console.log('TALERA_PERFORMANCE_HOME_REPAIR_INPUT_PRIORITY',JSON.stringify({engine,actualNativeElement:true,controlledScrollEvents:true,...held}));
    }
   }
   if(count===6){
    // Same genuine two-photo story and real short touch on both revisions.
    // Capture actual compositor pixels, and separately report the in-page
    // event-to-render-ready timestamp. Screenshot/automation overhead makes
    // the external observation an upper bound, not an iPhone timing claim.
    try{
    await page.goto(origin+'/tell',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>typeof window.TaleraMemories?.save==='function');
    const tapStory=await page.evaluate(async()=>{
     const files=[];for(const [name,color] of [['tap-red','rgb(210,25,35)'],['tap-green','rgb(25,210,35)']]){
      const c=document.createElement('canvas');c.width=c.height=240;const x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,240,240);
      files.push(new File([await new Promise(r=>c.toBlob(r,'image/png'))],name+'.png',{type:'image/png'}));
     }
     const row=await window.TaleraMemories.save({title:'Technical short touch',date:'2024-12-31',text:'Synthetic only'},files);return row.id;
    });
    await page.goto(origin+'/present?memory='+encodeURIComponent(tapStory),{waitUntil:'domcontentloaded'});
    await page.waitForFunction(id=>{const m=window.__taleraTimelineRuntime?.currentMemory?.();return m?.storyId===id&&!m._photoLoading&&m._photoIndex===0&&m.photos?.length===2&&m.photos.every(x=>x.startsWith('blob:'))},tapStory,{timeout:15000});
    await page.waitForFunction(presentReady,tapStory,{timeout:15000});
    const tapPoint=await page.evaluate(()=>{
     const r=document.getElementById('photoStage').getBoundingClientRect(),c=document.getElementById('memoryCaption').getBoundingClientRect();
     return {x:Math.round(r.left+r.width*.5),y:Math.round(Math.min(r.top+r.height*.36,c.top-18))};
    });
    const clip={x:tapPoint.x-4,y:tapPoint.y-4,width:8,height:8};
    async function observedColor(){
     const png=await page.screenshot({clip,animations:'allow'});
     return page.evaluate(async data=>{const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();const c=document.createElement('canvas');c.width=c.height=1;const x=c.getContext('2d');x.drawImage(img,0,0,1,1);return [...x.getImageData(0,0,1,1).data].slice(0,3)},png.toString('base64'));
    }
    const firstDeadline=performance.now()+2000;let first;
    do{first=await observedColor();if(first[0]>first[1]*1.7&&first[0]>first[2]*1.7)break;await wait(16)}while(performance.now()<firstDeadline);
    assert.ok(first[0]>first[1]*1.7&&first[0]>first[2]*1.7,'Original red photo not rendered before touch');
    await page.evaluate(()=>{
     const state=window.__perfShortTap={inputAt:null,clickAt:null,readyAt:null,inputEvent:null,isTrusted:false};
     const input=e=>{if(state.inputAt===null){state.inputAt=performance.now();state.inputEvent=e.type;state.isTrusted=e.isTrusted}};
     document.addEventListener('pointerdown',input,{once:true,capture:true});document.addEventListener('touchstart',input,{once:true,capture:true});
     document.addEventListener('click',()=>{state.clickAt=performance.now()},{once:true,capture:true});
     const until=performance.now()+6000;
     const frame=()=>{const m=window.__taleraTimelineRuntime?.currentMemory?.();
      if(state.inputAt!==null&&m?._photoIndex===1&&[...document.querySelectorAll('#photoStage img')].some(i=>i.src===m.image&&i.complete&&i.naturalWidth>0))state.readyAt=performance.now();
      else if(performance.now()<until)requestAnimationFrame(frame);
     };requestAnimationFrame(frame);
    });
    const tapStart=performance.now();await page.touchscreen.tap(tapPoint.x,tapPoint.y);
    const samples=[];let green=false;
    do{const pixels=await observedColor();samples.push({ms:Math.round(performance.now()-tapStart),pixels});green=pixels[1]>pixels[0]*1.7&&pixels[1]>pixels[2]*1.7;if(green)break;await wait(16)}while(performance.now()-tapStart<4000);
    await page.waitForFunction(()=>window.__perfShortTap?.readyAt!==null&&window.__perfShortTap?.readyAt!==undefined,null,{timeout:2000});
    const input=await page.evaluate(()=>window.__perfShortTap);
    assert.ok(green&&input.isTrusted&&input.inputAt!==null&&input.readyAt!==null,'Real short touch did not show correct next photo');
    console.log('TALERA_PERFORMANCE_REAL_SHORT_TOUCH',JSON.stringify({sample,engine,count,first,correctNextPixels:green,inPageMs:input.readyAt-input.inputAt,observedUpperBoundMs:samples.at(-1).ms,inputEvent:input.inputEvent,trusted:input.isTrusted,samples}));
    }catch(error){failures.push(Error('Real short touch observation failed: '+error.message));console.log('TALERA_PERFORMANCE_REAL_SHORT_TOUCH',JSON.stringify({sample,engine,count,error:error.message.slice(0,200)}))}

    // Actual original 4K source, no app-side re-encoding. This test is
    // deliberately after the photo observations so those remain available.
    const filePath=path.join(dir,'synthetic-4k.mp4');
    const bundled=path.resolve('node_modules/@ffmpeg-installer/linux-x64/ffmpeg');
    const ffmpeg=existsSync(bundled)?bundled:'ffmpeg';
    execFileSync(ffmpeg,['-y','-f','lavfi','-i','testsrc2=size=3840x2160:rate=24',
      '-t','2','-c:v','libx264','-threads','2','-preset','ultrafast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',filePath],
      {timeout:60000,stdio:'ignore'});
    const bytes=readFileSync(filePath),expected=createHash('sha256').update(bytes).digest('hex');
    await page.goto(origin+'/tell',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>typeof window.TaleraMemories?.save==='function');
    const mixed=await page.evaluate(async data=>{
     const mem=window.TaleraMemories,video=new File([Uint8Array.from(atob(data),x=>x.charCodeAt(0))],'technical-4k.mp4',{type:'video/mp4'});
     const record=await mem.save({title:'Technical original 4K',date:'2025-01-01',text:'Synthetic only'},[video]);
     const key=record.items.find(x=>x.kind==='video').key;
     const t=performance.now(),original=await mem.blob(key),readMs=performance.now()-t;
     const sha=[...new Uint8Array(await crypto.subtle.digest('SHA-256',await original.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('');
     const photos=[];
     for(let i=0;i<5;i++){
      const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.fillStyle='rgb(60,'+(40*i)+',150)';x.fillRect(0,0,256,256);
      photos.push(new File([await new Promise(r=>c.toBlob(r,'image/png'))],'voice-'+i+'.png',{type:'image/png'}));
     }
     const hz=22050,n=hz*4,b=new ArrayBuffer(44+2*n),v=new DataView(b);
     for(const [offset,value] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])for(let i=0;i<value.length;i++)v.setUint8(offset+i,value.charCodeAt(i));
     v.setUint32(4,36+2*n,true);v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,hz,true);
     v.setUint32(28,hz*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);v.setUint32(40,n*2,true);
     for(let i=0;i<n;i++)v.setInt16(44+2*i,Math.round(1500*Math.sin(2*Math.PI*330*i/hz)),true);
     const voice=new File([b],'technical.wav',{type:'audio/wav'});
     const narrated=await mem.save({title:'Technical narrative',date:'2025-01-02',narrationDurationMs:4000,text:'Synthetic only'},[...photos,voice]);
     const frames=narrated.items.filter(x=>x.kind==='photo');
     const cues=frames.map((x,i)=>({t:i*700,index:i,mediaId:x.key}));await mem.updateCues(narrated.id,cues);
     return {id:record.id,key,videoBytes:original.size,sha,readMs,voiceId:narrated.id,
      codecStatus:document.createElement('video').canPlayType('video/mp4; codecs="avc1.640033"')};
    },bytes.toString('base64'));
    assert.equal(mixed.sha,expected,'4K original bytes changed');assert.equal(mixed.videoBytes,bytes.length);
    const start=performance.now();
    await page.goto(origin+'/present?memory='+encodeURIComponent(mixed.id),{waitUntil:'domcontentloaded'});
    let videoReadyMs=null,videoError=null,videoTrace=null;
    try{
     // Only the attached original player actually PLAYING counts.
     // A hidden poster decoder may decode the 4K image after that player
     // already failed. That is not successful video playback.
     await page.waitForFunction(id=>window.__taleraTimelineRuntime?.currentMemory?.()?.storyId===id&&
      window.__perfNativeVideoTrace?.some(x=>x.storyId===id&&x.event==='playing'&&x.originalBlob&&x.connected&&x.ready>=2&&x.width===3840&&x.height===2160),mixed.id,{timeout:25000});
     videoReadyMs=performance.now()-start;
    }catch(e){
     videoError=e.message.slice(0,160);
     videoTrace=await page.evaluate(()=>{
      const m=window.__taleraTimelineRuntime?.currentMemory?.();
      return {active:m?.storyId||null,loading:m?._photoLoading,frames:m?._zeroFrames?.map(f=>({kind:f.kind,hasCover:!!f.url})),
       videos:Array.from(document.querySelectorAll('video')).map(v=>({inline:v.matches('video.talera-v61-inline-video'),hidden:v.getAttribute('aria-hidden')==='true',src:v.src.startsWith('blob:'),ready:v.readyState,network:v.networkState,paused:v.paused,width:v.videoWidth,height:v.videoHeight,error:v.error?.code||null,message:v.error?.message?.slice(0,150)||null}))};
     }).catch(()=>null);
    }
    const nativeEvents=await page.evaluate(()=>window.__perfNativeVideoTrace||[]);
    const leavingNative=await page.evaluate(()=>{
     sessionStorage.removeItem('talera-ci-retired-native-video');
     const v=document.querySelector('video.talera-v61-inline-video');
     return !!(v?.isConnected&&v.hasAttribute('src')&&v.src.startsWith('blob:'));
    });
    const voiceStart=performance.now();
    await page.goto(origin+'/present?memory='+encodeURIComponent(mixed.voiceId),{waitUntil:'domcontentloaded'});
    let voiceReadyMs=null,voiceError=null;
    try{
     await page.waitForFunction(id=>{const a=document.querySelector('.talera-independent-narrator-layer audio');return window.__taleraTimelineRuntime?.currentMemory?.()?.storyId===id&&a&&a.readyState>=2&&a.src.startsWith('blob:')},mixed.voiceId,{timeout:25000});
     voiceReadyMs=performance.now()-voiceStart;
    }catch(e){voiceError=e.message.slice(0,160)}
    const nativeRelease=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('talera-ci-retired-native-video')||'null'));
    console.log('TALERA_PERFORMANCE_NATIVE_PLAYER_RETIREMENT',JSON.stringify({sample,engine,leavingNative,actualNativeReset:nativeRelease,activeVideoPreviouslyDecoded:!videoError,voiceReady:!voiceError}));
    if(sample==='candidate'&&leavingNative&&(!nativeRelease?.sourceRemoved||!nativeRelease?.paused||nativeRelease.storyId!==mixed.id))
     failures.push(Error('The actual abandoned ordinary video did not reset its native source before navigation'));
    console.log('TALERA_PERFORMANCE_MIXED',JSON.stringify({sample,engine,videoBytes:mixed.videoBytes,originalReadMs:mixed.readMs,originalShaMatches:true,videoReadyMs,voiceReadyMs,codecStatus:mixed.codecStatus,videoError,videoTrace,nativeEvents,voiceError}));
    if(videoError||voiceError)failures.push(Error('Could not measure actual decoded active video/voice; see TALERA_PERFORMANCE_MIXED'));

    // A separate genuinely large encoded 4K video, not a tiny movie with
    // padding. Exercise the same existing picker, durable draft, original
    // library and attached native player on the same signed-in app/account.
    const largePath=path.join(dir,'technical-large-original-4k.mp4');
    execFileSync(ffmpeg,['-y','-f','lavfi','-i','testsrc2=size=3840x2160:rate=24',
      '-t','24','-c:v','libx264','-threads','2','-preset','ultrafast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',largePath],
      {timeout:120000,stdio:'ignore'});
    const largeSize=statSync(largePath).size;assert.ok(largeSize>=187500000,'Genuine encoded 4K source must be at least 187.5 MB');
    const expectedChunks=[],fd=openSync(largePath,'r'),buf=Buffer.alloc(4194304);
    try{for(let offset=0;offset<largeSize;offset+=buf.length){const n=readSync(fd,buf,0,Math.min(buf.length,largeSize-offset),offset);assert.equal(n,Math.min(buf.length,largeSize-offset));expectedChunks.push(createHash('sha256').update(buf.subarray(0,n)).digest('hex'))}}finally{closeSync(fd)}
    await page.goto(origin+'/tell',{waitUntil:'domcontentloaded'});
    const picker=page.locator('#photoInput, #taleraV9AddMediaInput');
    await page.waitForFunction(()=>typeof window.TaleraMemories?.draftReadPayload==='function'&&!!document.querySelector('#photoInput, #taleraV9AddMediaInput, #cards [data-open]'));
    if(!await picker.count()){
     const drafts=page.locator('#cards [data-open]');assert.equal(await drafts.count(),1,'Only the existing synthetic editor draft may be opened');await drafts.click();
    }
    await picker.first().waitFor({state:'attached'});
    const beforeLarge=browserMemory();
    const pickerStart=performance.now();
    await picker.first().setInputFiles(largePath);
    let imported=false;
    for(let n=0;n<180;n++){
     imported=await page.evaluate(async({name,size})=>{
      const d=await window.TaleraMemories.draftReadPayload('talera-v4-work:manifest','talera-v4-work:');
      return d.originals.some(([,f])=>f instanceof Blob&&f.name===name&&f.size===size)&&!document.body.innerText.includes('Import nog niet klaar');
     },{name:path.basename(largePath),size:largeSize});
     if(imported)break;await wait(1000);
    }
    assert.ok(imported,'Actual large 4K picker did not persist original');
    const importMs=performance.now()-pickerStart;
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>typeof window.TaleraMemories?.draftReadPayload==='function');
    const largeSaved=await page.evaluate(async({name,size})=>{
     const mem=window.TaleraMemories,d=await mem.draftReadPayload('talera-v4-work:manifest','talera-v4-work:');
     const original=d.originals.find(([,f])=>f instanceof Blob&&f.name===name)?.[1];
     if(!original||original.size!==size)throw Error('Large actual 4K draft did not survive reload');
     const digest=async blob=>{const hashes=[];for(let i=0;i<blob.size;i+=4194304){const h=await crypto.subtle.digest('SHA-256',await blob.slice(i,i+4194304).arrayBuffer());hashes.push([...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join(''))}return hashes};
     const draft=await digest(original),row=await mem.save({title:'Technical large genuine 4K',date:'2025-01-03',text:'Synthetic only'},[original]);
     const result=await mem.blob(row.items[0].key);
     return {id:row.id,key:row.items[0].key,draft,saved:await digest(result),size:result.size};
    },{name:path.basename(largePath),size:largeSize});
    assert.equal(largeSaved.size,largeSize);assert.deepEqual(largeSaved.draft,expectedChunks);assert.deepEqual(largeSaved.saved,expectedChunks);
    const afterLargeImport=browserMemory();
    const largeStart=performance.now();
    await page.goto(origin+'/present?memory='+encodeURIComponent(largeSaved.id),{waitUntil:'domcontentloaded'});
    let largePlayingMs=null,largeError=null;
    try{await page.waitForFunction(id=>window.__perfNativeVideoTrace?.some(x=>x.storyId===id&&x.event==='playing'&&x.originalBlob&&x.connected&&x.ready>=2&&x.width===3840&&x.height===2160),largeSaved.id,{timeout:45000});largePlayingMs=performance.now()-largeStart}
    catch(e){largeError=e.message.slice(0,160)}
    const largeTrace=await page.evaluate(()=>window.__perfNativeVideoTrace||[]);
    console.log('TALERA_PERFORMANCE_REAL_LARGE_4K',JSON.stringify({sample,engine,bytes:largeSize,seconds:24,frames:576,importMs,largePlayingMs,largeError,chunkSha256Exact:true,largeTrace,nativeLinuxSnapshots:{beforeImport:beforeLarge,afterImport:afterLargeImport,afterPlaybackAttempt:browserMemory()}}));
    if(largeError){
     if(engine==='webkit'){
      console.log('TALERA_PERFORMANCE_NATIVE_ORIGINAL_CONTROL',JSON.stringify({sample,engine,result:await diagnoseLocalNativeOriginal(page,largeSaved.key)}));
      // Diagnostic only: release the failed document and try the very same
      // product route/library again, with no extra import, account or worker.
      await page.goto('about:blank',{waitUntil:'domcontentloaded'});
      const afterRelease=browserMemory(),reopenStart=performance.now();let reopenMs=null,reopenError=null;
      try{
       await page.goto(origin+'/present?memory='+encodeURIComponent(largeSaved.id),{waitUntil:'domcontentloaded'});
       await page.waitForFunction(id=>window.__perfNativeVideoTrace?.some(x=>x.storyId===id&&x.event==='playing'&&x.originalBlob&&x.connected&&x.ready>=2&&x.width===3840&&x.height===2160),largeSaved.id,{timeout:15000});
       reopenMs=performance.now()-reopenStart;
      }catch(error){reopenError=error.message.slice(0,160)}
      console.log('TALERA_PERFORMANCE_REOPEN_LARGE_DIAGNOSTIC',JSON.stringify({sample,engine,reopenMs,reopenError,afterRelease,afterReopen:browserMemory(),trace:await page.evaluate(()=>window.__perfNativeVideoTrace||[]).catch(()=>[])}));
     }
     failures.push(Error('Actual large original 4K did not play'));
    }
    // A large individual memory stays within the existing six visual-media
    // envelope. Use actual independently hashed high-resolution originals,
    // not hundreds of photos in one unsupported user memory.
    const smallPath=path.join(dir,'technical-blue-original.mp4');
    execFileSync(ffmpeg,['-y','-f','lavfi','-i','color=c=blue:s=128x96:r=12','-t','2','-c:v','libx264','-threads','1','-pix_fmt','yuv420p','-movflags','+faststart',smallPath],{timeout:20000,stdio:'ignore'});
    await page.goto(origin+'/tell',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>typeof window.TaleraMemories?.save==='function');
    const heavy=await page.evaluate(async encoded=>{
     const mem=window.TaleraMemories,files=[];
     const digest=async f=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('');
     for(let j=0;j<6;j++){
      const canvas=document.createElement('canvas');canvas.width=2560;canvas.height=1920;
      const c=canvas.getContext('2d'),pixels=c.createImageData(canvas.width,canvas.height),words=new Uint32Array(pixels.data.buffer);let rng=3719+j*811;
      for(let i=0;i<words.length;i++){rng^=rng<<13;rng^=rng>>>17;rng^=rng<<5;words[i]=(rng&0xffffff)|0xff000000}
      c.putImageData(pixels,0,0);c.fillStyle=j===0?'rgb(215,30,35)':'rgb(30,215,35)';c.fillRect(0,0,canvas.width,canvas.height/2);
      const blob=await new Promise(ok=>canvas.toBlob(ok,'image/jpeg',.94));
      files.push(new File([blob],'heavy-'+j+'.jpg',{type:'image/jpeg',lastModified:1764547200000+j}));canvas.width=canvas.height=0;
     }
     const video=new File([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))],'heavy-first-blue.mp4',{type:'video/mp4'});
     const hz=22050,n=hz*4,b=new ArrayBuffer(44+2*n),v=new DataView(b);
     for(const [offset,value] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])for(let i=0;i<value.length;i++)v.setUint8(offset+i,value.charCodeAt(i));
     v.setUint32(4,36+2*n,true);v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,hz,true);
     v.setUint32(28,hz*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);v.setUint32(40,n*2,true);
     for(let i=0;i<n;i++)v.setInt16(44+2*i,Math.round(1500*Math.sin(2*Math.PI*330*i/hz)),true);
     const voice=new File([b],'heavy-narration.wav',{type:'audio/wav'});
     const result=[];
     for(const [type,input] of [['video',[video,...files.slice(0,5)]],['voice',[...files,voice]]]){
      const originalHashes=[];for(const file of input)originalHashes.push(await digest(file));
      const row=await mem.save({title:'Technical heavy six '+type,date:'2025-01-04',text:'Synthetic only',...(type==='voice'?{narrationDurationMs:4000}:{})},input);
      const cues=type==='voice'?row.items.filter(x=>x.kind==='photo').map((x,i)=>({t:i*650,index:i,mediaId:x.key})):[];
      if(cues.length)await mem.updateCues(row.id,cues);
      result.push({type,id:row.id,keys:row.items.map(x=>x.key),bytes:input.reduce((n,x)=>n+x.size,0),originalHashes,cues});
     }
     return result;
    },readFileSync(smallPath).toString('base64'));
    for(const item of heavy){
     assert.equal(item.keys.length,item.type==='voice'?7:6,'No change in approved six visual-media test envelope');
     if(item.type==='video')await page.addInitScript(id=>{
      if(new URLSearchParams(location.search).get('memory')!==id||location.pathname!=='/present')return;
      const trace=window.__perfHeavyVisibility=[];
      const state=e=>{
       const v=e.target;if(!v?.matches?.('video.talera-v61-inline-video'))return;
       const describe=el=>{
        if(!el)return null;const rect=el.getBoundingClientRect(),style=getComputedStyle(el);
        return {tag:el.tagName,id:el.id,classes:el.className,rect:[rect.x,rect.y,rect.width,rect.height],display:style.display,visibility:style.visibility,opacity:style.opacity};
       };
       const snap=event=>{
        const active=window.__taleraTimelineRuntime?.currentMemory?.();
        trace.push({event,ms:Math.round(performance.now()),storyId:active?.storyId,frame:active?._photoIndex,ready:v.readyState,connected:v.isConnected,currentTime:v.currentTime,width:v.videoWidth,height:v.videoHeight,originalBlob:v.currentSrc.startsWith('blob:'),video:describe(v),stage:describe(document.getElementById('photoStage')),parent:describe(v.parentElement),bridge:describe(document.querySelector('.talera-v61-first-frame-bridge'))});
       };
       snap(e.type);if(trace.length>80)trace.shift();
       if(e.type==='playing')for(const ms of [100,300,700,1200])setTimeout(()=>snap('playing+'+ms),ms);
      };
      for(const e of ['loadedmetadata','loadeddata','playing','ended','stalled','error'])document.addEventListener(e,state,true);
     },item.id);
     const start=performance.now();await page.goto(origin+'/present?memory='+encodeURIComponent(item.id),{waitUntil:'domcontentloaded'});
     const results={};
     const measure=async(label,ready)=>{try{await page.waitForFunction(ready,item.id,{timeout:25000});results[label]={ms:Math.round(performance.now()-start),counts:await page.evaluate(()=>({...window.__perfCounts}))}}catch(e){results[label]={ms:null,error:e.message.slice(0,150)}}};
     const decodedVideo=id=>window.__taleraTimelineRuntime?.currentMemory?.()?.storyId===id&&Array.from(document.querySelectorAll('video.talera-v61-inline-video')).some(v=>v.isConnected&&v.currentSrc.startsWith('blob:')&&v.readyState>=2&&v.videoWidth===128&&v.videoHeight===96&&!v.ended&&v.currentTime<v.duration&&v.getBoundingClientRect().width>0&&v.getBoundingClientRect().height>0&&getComputedStyle(v).display!=='none'&&getComputedStyle(v).visibility!=='hidden');
     const decodedVoice=id=>{const a=document.querySelector('.talera-independent-narrator-layer audio');return window.__taleraTimelineRuntime?.currentMemory?.()?.storyId===id&&a?.readyState>=2&&a.src.startsWith('blob:')};
     const firstPhoto=id=>{const m=window.__taleraTimelineRuntime?.currentMemory?.();if(m?.storyId!==id)return false;
      return [...document.querySelectorAll('#photoStage img, .talera-independent-narrator-layer img')].some(img=>{
       const bounds=img.getBoundingClientRect(),style=getComputedStyle(img);
       if(!img.complete||!img.naturalWidth||!img.currentSrc.startsWith('blob:')||!bounds.width||!bounds.height||style.visibility==='hidden'||Number(style.opacity)===0)return false;
       const c=document.createElement('canvas');c.width=c.height=1;const x=c.getContext('2d');
       try{x.drawImage(img,Math.floor(img.naturalWidth/2),Math.floor(img.naturalHeight/4),1,1,0,0,1,1);const [r,g,b]=x.getImageData(0,0,1,1).data;return r>130&&r>g+60&&r>b+60}catch(_){return false}
      })};
     const gateReady=id=>{const m=window.__taleraTimelineRuntime?.currentMemory?.();return m?.storyId===id&&!m._photoLoading&&m._zeroFrames?.length===6};
     const playingVideo=id=>window.__taleraTimelineRuntime?.currentMemory?.()?.storyId===id&&window.__perfNativeVideoTrace?.some(x=>x.storyId===id&&x.event==='playing'&&x.originalBlob&&x.connected&&x.ready>=2&&x.width===128&&x.height===96);
     await Promise.all([measure('firstVisual',item.type==='video'?decodedVideo:firstPhoto),measure('activationGate',gateReady),measure('activePlayer',item.type==='video'?playingVideo:decodedVoice)]);
     // Observe actual scoped IndexedDB reads before the integrity readback.
     // No new media loads or native element calls are introduced by this probe.
     const readOrder=item.type==='video'?await page.evaluate(keys=>{
      const trace=window.__perfMediaReadTrace||[],original=trace.findIndex(r=>r.key===keys[0]);
      const trailing=keys.slice(1).map(key=>trace.findIndex(r=>r.key===key||r.key===key+':phone-v1'));
      return {original,originalReads:trace.filter(r=>r.key===keys[0]).length,trailing,
       originalBeforeLastTrailing:original>=0&&trailing.every(i=>i>=0)&&original<Math.max(...trailing)};
     },item.keys):null;
     if(sample==='candidate'&&item.type==='video')
      assert.ok(readOrder.originalBeforeLastTrailing,'Active ordinary original must start reading before trailing covers finish: '+JSON.stringify(readOrder));
     const integrity=await page.evaluate(async ({id,keys})=>{
      const mem=window.TaleraMemories,row=await mem.get(id),hashes=[];
      for(const key of keys){const blob=await mem.blob(key);hashes.push([...new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join(''))}
      return {keys:row.items.map(x=>x.key),hashes,cues:row.narrationCues??[]};
     },item);
     assert.deepEqual(integrity.keys,item.keys);assert.deepEqual(integrity.hashes,item.originalHashes);
     if(item.type==='voice')assert.deepEqual(integrity.cues.map(x=>({t:x.t,index:x.index,mediaId:x.mediaId})),item.cues);
     console.log('TALERA_PERFORMANCE_HEAVY_SIX_VISUAL_MEDIA',JSON.stringify({sample,engine,type:item.type,visualCount:6,originalBytes:item.bytes,results,readOrder,nativeTrace:item.type==='video'?await page.evaluate(()=>window.__perfNativeVideoTrace||[]):null,visibilityTrace:item.type==='video'?await page.evaluate(()=>window.__perfHeavyVisibility||[]):null,originalHashesAndIdsExact:true,cuesExact:true}));
     if(Object.values(results).some(v=>v.error))failures.push(Error('Heavy six-visual-media fixture not fully usable: '+item.type));
    }
    // Diagnostic only, AFTER the comparable timings. The existing mixed
    // video gate stays strict. Contrast the very same bytes constructed as
    // a File in the library gateway with the actual native editor picker.
    // This does not replace any failed first playback or create another app.
    if(engine==='webkit'&&videoError){
     const reopenExact=async id=>{
      const start=performance.now();let playingMs=null,error=null;
      try{
       await page.goto(origin+'/present?memory='+encodeURIComponent(id),{waitUntil:'domcontentloaded'});
       await page.waitForFunction(storyId=>window.__taleraTimelineRuntime?.currentMemory?.()?.storyId===storyId&&
        window.__perfNativeVideoTrace?.some(x=>x.storyId===storyId&&x.event==='playing'&&x.originalBlob&&x.connected&&x.ready>=2&&x.width===3840&&x.height===2160),id,{timeout:25000});
       playingMs=Math.round(performance.now()-start);
      }catch(e){error=e.message.slice(0,150)}
      return {playingMs,error,trace:await page.evaluate(()=>window.__perfNativeVideoTrace||[]).catch(()=>[])};
     };
     const editor=async()=>{
      await page.goto(origin+'/tell',{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>typeof window.TaleraMemories?.draftReadPayload==='function');
     };
     const nativeExact=async key=>{
      // The existing authenticated photo-only editor does not warm the
      // adjacent video memories like the presentation timeline may.
      const photoId=fixture.ids[0];
      await page.goto(origin+'/tell?edit='+encodeURIComponent(photoId),{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>typeof (window.TaleraLibrary||window.TaleraMemories)?.blob==='function',null,{timeout:10000});
      // Never remove real product players to manufacture a quiet result.
      // Allow any existing optional native work to release on its own.
      await page.waitForFunction(()=>![...document.querySelectorAll('video')].some(v=>v.currentSrc&&!v.ended),null,{timeout:12000}).catch(()=>null);
      return diagnoseLocalNativeOriginal(page,key);
     };
     try{
      const sameOriginal=await reopenExact(mixed.id);
      const originalControl=await nativeExact(mixed.key);
      console.log('TALERA_PERFORMANCE_MIXED_SAME_BYTES_CONTROL',JSON.stringify({sample,engine,bytes:mixed.videoBytes,firstPlaybackFailed:true,originalShaMatches:true,reopen:sameOriginal,native:originalControl}));
      // The same fixture is now picked through the real editor, not
      // re-encoded, converted or substituted for the original story.
      await editor();
      const picker=page.locator('#photoInput, #taleraV9AddMediaInput');
      await page.waitForFunction(()=>!!document.querySelector('#photoInput, #taleraV9AddMediaInput, #cards [data-open]'));
      if(!await picker.count()){
       const drafts=page.locator('#cards [data-open]');assert.equal(await drafts.count(),1,'Only the existing synthetic editor draft may be opened');await drafts.click();
      }
      await picker.first().waitFor({state:'attached'});
      const pickedAt=performance.now();await picker.first().setInputFiles(filePath);
      const name=path.basename(filePath),size=mixed.videoBytes;
      await page.waitForFunction(async({name,size})=>{
       const d=await window.TaleraMemories.draftReadPayload('talera-v4-work:manifest','talera-v4-work:');
       return d.originals.some(([,f])=>f instanceof Blob&&f.name===name&&f.size===size)&&!document.body.innerText.includes('Import nog niet klaar');
      },{name,size},{timeout:40000,polling:1000});
      // Match the proven large-picker flow: re-open the committed draft.
      // Final read+save must not depend on a transient earlier draft row.
      await page.reload({waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>typeof window.TaleraMemories?.draftReadPayload==='function');
      // Mirror the actual large-picker suite: after reload, the editor may
      // display its saved draft card rather than the open draft form.
      await page.waitForFunction(()=>!!document.getElementById('taleraV9AddMediaInput')||!!document.querySelector('#cards [data-open]'),null,{timeout:20000});
      if(!await page.locator('#taleraV9AddMediaInput').count()){
       const cards=page.locator('#cards [data-open]');assert.equal(await cards.count(),1,'Exactly one existing diagnostic synthetic draft');await cards.click();
      }
      await page.locator('#taleraV9AddMediaInput').waitFor({state:'attached',timeout:20000});
      let picked=null;const pickerDeadline=Date.now()+30000;
      while(!picked&&Date.now()<pickerDeadline){
       picked=await page.evaluate(async({name,size})=>{
       const mem=window.TaleraMemories,d=await mem.draftReadPayload('talera-v4-work:manifest','talera-v4-work:');
       const f=d.originals.find(([,f])=>f instanceof Blob&&f.name===name&&f.size===size)?.[1];
       if(!f||document.body.innerText.includes('Import nog niet klaar'))return null;
       const digest=async blob=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('');
       const draftSha=await digest(f),row=await mem.save({title:'Technical same bytes native picker',date:'2025-01-05',text:'Synthetic only'},[f]);
       const key=row.items.find(x=>x.kind==='video').key,original=await mem.blob(key);
       return {id:row.id,key,bytes:original.size,draftSha,savedSha:await digest(original),file:original instanceof File,type:original.type};
       },{name,size});
       if(!picked)await wait(600);
      }
      assert.ok(picked,'Exact actual picker original did not survive reload and final manifest commit');
      assert.equal(picked.bytes,size);assert.equal(picked.draftSha,expected,'Actual picker draft changed same original bytes');assert.equal(picked.savedSha,expected,'Actual picker save changed same original bytes');
      assert.notEqual(picked.key,mixed.key,'Diagnostic must not replace original story/media ID');
      const pickerImportMs=Math.round(performance.now()-pickedAt);
      const pickerPlayback=await reopenExact(picked.id);
      const pickerControl=pickerPlayback.error?await nativeExact(picked.key):null;
      console.log('TALERA_PERFORMANCE_MIXED_PICKER_SAME_BYTES',JSON.stringify({sample,engine,firstPlaybackFailed:true,bytes:size,pickerImportMs,sameSha:true,distinctOriginalId:true,file:picked.file,type:picked.type,playback:pickerPlayback,native:pickerControl}));
     }catch(error){
      console.log('TALERA_PERFORMANCE_MIXED_DIAGNOSTIC_ERROR',JSON.stringify({sample,engine,error:error.message.slice(0,300)}));
      failures.push(Error('Mixed exact-byte diagnostic could not complete: '+error.message));
     }
    }
    // Final diagnostic after every real product measurement. The native input
    // is test-only and detached afterwards; no story, product draft or media
    // row is created by the control. Use the same authenticated photo editor.
    if(engine==='webkit'&&(videoError||largeError)){
     const controls=[];
     if(videoError){
      const chunks=[],chunk=4194304;
      for(let i=0;i<bytes.length;i+=chunk)chunks.push(createHash('sha256').update(bytes.subarray(i,i+chunk)).digest('hex'));
      controls.push({label:'mixed-4k',key:mixed.key,source:filePath,size:mixed.videoBytes,expectedChunks:chunks,rawFirst:true});
     }
     if(largeError)controls.push({label:'large-4k',key:largeSaved.key,source:largePath,size:largeSize,expectedChunks,rawFirst:false});
     for(const c of controls){
      let result;
      try{
       await page.goto(origin+'/tell?edit='+encodeURIComponent(fixture.ids[0]),{waitUntil:'domcontentloaded'});
       await page.waitForFunction(()=>typeof (window.TaleraLibrary||window.TaleraMemories)?.blob==='function',null,{timeout:10000});
       await page.waitForFunction(()=>![...document.querySelectorAll('video')].some(v=>v.currentSrc&&!v.ended),null,{timeout:12000}).catch(()=>null);
       const inputId='talera-ci-native-raw-source';
       await page.evaluate(id=>{
        const input=document.createElement('input');input.id=id;input.type='file';input.hidden=true;document.body.appendChild(input);
       },inputId);
       try{
        await page.locator('#'+inputId).setInputFiles(c.source);
        result=await diagnoseLocalNativeOriginal(page,c.key,{rawInputId:inputId,size:c.size,expectedChunks:c.expectedChunks,rawFirst:c.rawFirst});
       }finally{await page.evaluate(id=>document.getElementById(id)?.remove(),inputId).catch(()=>null)}
      }catch(error){result={error:error.message.slice(0,250)}}
      console.log('TALERA_PERFORMANCE_RAW_SOURCE_CONTROL',JSON.stringify({sample,engine,label:c.label,firstProductStartFailed:true,...result}));
      if(result?.error||result?.rawExact===false||result?.storedExact===false)failures.push(Error('Native raw-vs-stored control not verified: '+c.label+' '+JSON.stringify(result).slice(0,180)));
     }
    }
   }

  }catch(e){failures.push(e);console.error('TALERA_PERFORMANCE_FIXTURE_FAILED',sample,engine,count,e.stack||e.message)}finally{await ctx.close()}
 }
 if(failures.length)throw new AggregateError(failures,'One or more performance fixtures failed');
}finally{
 await browser?.close();
 if(worker.exitCode===null){const done=once(worker,'exit');worker.kill('SIGTERM');await Promise.race([done,wait(2500)])}
 rmSync(dir,{recursive:true,force:true})
}
