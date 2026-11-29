// Real integrated Free Worker, disposable technical account and browser IDB.
// No live data, no production deployment. Run identically on baseline/candidate.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {mkdirSync,rmSync} from 'node:fs';
import path from 'node:path';
import {chromium,webkit,devices} from 'playwright';
const here=path.resolve('r20-dev/free-10m-f5');
const dir=path.join(here,'generated','performance-'+randomUUID());
mkdirSync(dir,{recursive:true});
const origin='http://127.0.0.1:8864',gate='1'.repeat(64);
const sample=process.env.TALERA_PERFORMANCE_SAMPLE||'candidate';
const worker=spawn(path.resolve('node_modules/.bin/wrangler'),['dev','--local','--ip','127.0.0.1','--port','8864','--config',path.join(here,'wrangler.jsonc'),'--persist-to',path.join(dir,'worker-do'),'--var','STAGING_F5_KEY:'+gate,'--var','STAGING_ACCESS_KEY:'+'2'.repeat(64),'--var','STAGING_SOCIAL_KEY:'+'3'.repeat(64),'--var','AUTH_NAMESPACE_KEY:SYNTHETIC_F5_PERFORMANCE_KEY','--var','DEMO_IDENTITY_KEY:SYNTHETIC_F5_PERFORMANCE_SOCIAL_KEY'],{env:{...process.env,WRANGLER_SEND_METRICS:'false'},stdio:['ignore','pipe','pipe']});
let log='',browser;
worker.stdout.on('data',x=>log+=x);worker.stderr.on('data',x=>log+=x);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
 let started=false;
 for(let i=0;i<100;i++){try{await fetch(origin+'/mijn-leven',{headers:{'x-talera-f5-key':gate}});started=true;break}catch{}await wait(250)}
 assert.ok(started,'Local worker failed: '+log.slice(-3000));
 const engine=process.env.TALERA_PERFORMANCE_BROWSER==='webkit'?'webkit':'chromium';
 browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({headless:true,...(process.env.CI?{channel:'chrome'}:{})});
 for(const count of [6,120]){
  const suffix=randomUUID().replaceAll('-','').slice(0,12);
  const signed=await fetch(origin+'/api/register',{method:'POST',headers:{origin,'x-talera-f5-key':gate,'cf-connecting-ip':count===6?'192.0.2.61':'192.0.2.62','content-type':'application/json'},body:JSON.stringify({email:'perf-'+suffix+'@example.invalid',username:'perf'+suffix,displayName:'Synthetic technical test',password:'Synthetic_Free_Only_Roll_2026',birthDate:'1974-04-02'})});
  assert.equal(signed.status,200,(await signed.clone().text()).slice(0,250));const sid=/talera_sid=([a-f0-9]{64})/.exec(signed.headers.get('set-cookie')||'')?.[1];assert.ok(sid);
  const ctx=await browser.newContext({...devices['iPhone 13'],locale:'nl-NL',serviceWorkers:'block',extraHTTPHeaders:{'x-talera-f5-key':gate}});
  try{
   await ctx.addCookies([{name:'talera_sid',value:sid,domain:'127.0.0.1',path:'/',secure:false,httpOnly:true,sameSite:'Lax'}]);
   await ctx.addInitScript(()=>{
    const counts={catalog:0,media:0};
    for(const name of ['get','getAll']){const original=IDBObjectStore.prototype[name];IDBObjectStore.prototype[name]=function(...args){if(this.name==='stories'&&name==='getAll')counts.catalog++;if(this.name==='files'&&name==='get')counts.media++;return original.apply(this,args)}}
    window.__perfCounts=counts;
   });
   const page=await ctx.newPage();
   await page.goto(origin+'/tell',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>typeof window.TaleraMemories?.save==='function');
   const selected=await page.evaluate(async n=>{
    let selected;
    for(let i=0;i<n;i++){
     const c=document.createElement('canvas');c.width=256;c.height=256;
     const x=c.getContext('2d');x.fillStyle='rgb('+((i*37)%255)+',60,160)';x.fillRect(0,0,256,256);
     const b=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
     const file=new File([b],'synthetic-'+i+'.png',{type:'image/png'});
     const r=await window.TaleraMemories.save({title:'Performance '+i,date:'2024-'+String(Math.floor(i/28)+1).padStart(2,'0')+'-'+String(i%28+1).padStart(2,'0'),text:'Synthetic',tags:['Performance'],narrationCues:[]},[file]);
     assertRow(r);selected=r.id;
    }
    return selected;
    function assertRow(r){if(!r?.id)throw Error('Missing real saved row')}
   },count);
   async function measured(url,ready,label){
    const t=Date.now();
    await page.goto(origin+url,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(ready,selected,{timeout:30000});
    const readyMs=Date.now()-t,atReady=await page.evaluate(()=>({...window.__perfCounts}));
    await wait(1000);
    const after=await page.evaluate(()=>({...window.__perfCounts}));
    return {label,readyMs,atReady,after};
   }
   const homeReady=()=>{const i=document.getElementById('heroImage');return i?.complete&&i.naturalWidth>0&&!!document.querySelector('#demoCards.talera-own-topics-ready')};
   const presentReady=id=>{const m=window.__taleraTimelineRuntime?.currentMemory?.();return m?.storyId===id&&m.image?.startsWith('blob:')&&Array.from(document.querySelectorAll('#photoStage img')).some(x=>x.src===m.image&&x.complete&&x.naturalWidth>0)};
   const measurements=[];
   measurements.push(await measured('/mijn-leven',homeReady,'home-first'));
   measurements.push(await measured('/mijn-leven',homeReady,'home-reopen'));
   measurements.push(await measured('/present?memory='+encodeURIComponent(selected),presentReady,'present-first'));
   measurements.push(await measured('/present?memory='+encodeURIComponent(selected),presentReady,'present-reopen'));
   const persisted=await page.evaluate(async id=>{const row=await window.TaleraMemories.get(id);return {id:row.id,key:row.items[0].key,size:(await window.TaleraMemories.blob(row.items[0].key)).size}},selected);
   assert.equal(persisted.id,selected);assert.ok(persisted.size>0);
   console.log('TALERA_PERFORMANCE',JSON.stringify({sample,engine,count,measurements,originalStillReadable:true}));
  }finally{await ctx.close()}
 }
}finally{await browser?.close();worker.kill('SIGTERM');await wait(500);rmSync(dir,{recursive:true,force:true})}
