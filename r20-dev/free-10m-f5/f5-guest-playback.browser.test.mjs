// Real recipient-browser regression of the SAME packaged Free Worker.
// Synthetic local account + bytes only; no new deployment, binding or app.
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {mkdirSync,rmSync,existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium,webkit,devices,request} from 'playwright';
const here=path.dirname(fileURLToPath(import.meta.url));
// The production guest capability is a Secure/HttpOnly __Host- cookie.
// Use real local TLS for both engines; HTTP loopback cookie exceptions differ.
const origin='https://127.0.0.1:8829',gate='1'.repeat(64);
const engineName=process.env.TALERA_GUEST_PLAYBACK_BROWSER||'chromium';
assert.ok(['chromium','webkit'].includes(engineName));
const engine=engineName==='webkit'?webkit:chromium;
const nonce=randomUUID().replaceAll('-','').slice(0,14);
const persist=path.join(here,'generated','guest-playback-test-'+nonce);
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
mkdirSync(persist,{recursive:true});
let worker,browser,fixtureApi,logs='';
try{
 worker=spawn(path.resolve('node_modules/.bin/wrangler'),['dev','--local','--ip','127.0.0.1','--port','8829',
  '--config',path.join(here,'wrangler.jsonc'),'--persist-to',persist,'--local-protocol','https',
  '--var','STAGING_F5_KEY:'+gate,'--var','STAGING_ACCESS_KEY:'+'2'.repeat(64),
  '--var','STAGING_SOCIAL_KEY:'+'3'.repeat(64),
  '--var','AUTH_NAMESPACE_KEY:SYNTHETIC_F5_GUEST_PLAYBACK_ONLY_LOCAL_TEST_KEY',
  '--var','DEMO_IDENTITY_KEY:SYNTHETIC_F5_GUEST_PLAYBACK_ONLY_LOCAL_SOCIAL_KEY','--log-level','error'],
  {env:{...process.env,CI:'true',BROWSER:'none',WRANGLER_SEND_METRICS:'false'},stdio:['ignore','pipe','pipe']});
 for(const channel of [worker.stdout,worker.stderr])channel.on('data',d=>logs=(logs+d.toString()).slice(-7000));
 // Accept only the local Wrangler dev certificate in these test contexts.
 // Never change production TLS, browser-claim policy or cookie attributes.
 fixtureApi=await request.newContext({ignoreHTTPSErrors:true,timeout:25000});
 let ready=false;
 for(let i=0;i<100;i++){
  if(worker.exitCode!==null)throw Error('Local Worker exited '+logs);
  try {if((await fixtureApi.get(origin+'/__f5/health',{timeout:1000})).ok()){ready=true;break}}catch{}
  await delay(350);
 }
 assert.ok(ready,'Same local Worker not reachable '+logs);
 const reg=await fixtureApi.post(origin+'/api/register',{headers:{origin,'x-talera-f5-key':gate,'cf-connecting-ip':'192.0.2.87','content-type':'application/json'},data:{email:'guest-playback-'+nonce+'@example.invalid',username:'guestplay'+nonce,displayName:'Synthetic guest playback',password:'Synthetic_Guest_Only_123456!',birthDate:'1974-04-02'}});
 assert.equal(reg.status(),200,(await reg.text()).slice(0,250));
 const cookie=/talera_sid=[a-f0-9]{64}/.exec(reg.headers()['set-cookie']||'')?.[0];
 assert.ok(cookie,'Synthetic owner login required');
 const ownerPost=async(route,payload,mime='application/json')=>{
  const r=await fixtureApi.post(origin+route,{headers:{origin,cookie,'x-talera-f5-key':gate,'content-type':mime},data:mime==='application/json'?JSON.stringify(payload):payload});
  assert.equal(r.status(),200,route.replace(/[a-f0-9]{64}/g,'[id]')+' '+(await r.text()).slice(0,250));
  return r.json();
 };
 browser=await engine.launch({headless:true,...engine===chromium&&existsSync('/usr/bin/google-chrome')?{channel:'chrome'}:{}});
 const fixture=await browser.newPage();
 const photos=(await fixture.evaluate(async()=>{
  const result=[];
  for(const [width,height,color] of [[240,96,'#b94237'],[96,240,'#31a071']]){
   const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
   const ctx=canvas.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,width,height);
   ctx.fillStyle='#fff';ctx.fillRect(9,9,24,35);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.9));
   result.push(Array.from(new Uint8Array(await blob.arrayBuffer())));
  }
  return result;
 })).map(b=>({kind:'photo',mime:'image/jpeg',bytes:Buffer.from(b)}));
 await fixture.close();
 const samples=8000*9,wave=Buffer.alloc(44+samples*2);
 wave.write('RIFF',0);wave.writeUInt32LE(wave.length-8,4);wave.write('WAVEfmt ',8);
 wave.writeUInt32LE(16,16);wave.writeUInt16LE(1,20);wave.writeUInt16LE(1,22);
 wave.writeUInt32LE(8000,24);wave.writeUInt32LE(16000,28);wave.writeUInt16LE(2,32);
 wave.writeUInt16LE(16,34);wave.write('data',36);wave.writeUInt32LE(samples*2,40);
 for(let i=0;i<samples;i++)wave.writeInt16LE(Math.round(900*Math.sin(i*2*Math.PI*220/8000)),44+i*2);
 const issue=async voiced=>{
  const staged=await ownerPost('/api/pwa/memory-link',{localMemoryId:'local-'+randomUUID(),title:'Synthetic two-photo playback',storyText:'Two ordered originals',eventDate:'2007-04-06',consent:true});
  const issued=await ownerPost('/api/memories/'+staged.memoryId+'/shares',{consent:true,hours:168});
  const root='/api/shares/'+issued.id;
  const media=voiced?[...photos,{kind:'audio',mime:'audio/wav',bytes:wave}]:photos;
  for(let i=0;i<media.length;i++)await ownerPost(root+'/media/'+i+'/0',media[i].bytes,media[i].mime);
  await ownerPost(root+'/manifest',{version:1,compactPreview:{version:1,title:false,photo:false},
   items:media.map(m=>({kind:m.kind,mime:m.mime,size:m.bytes.length,parts:1,hashes:[hash(m.bytes)]})),
   posters:[],narrationCues:voiced?[{t:0,index:0,mediaIndex:0},{t:2600,index:1,mediaIndex:1}]:[],
   narrationDurationMs:voiced?9000:0,datePrecision:'day',time:'12:00:00'});
  assert.ok(issued.link.startsWith(origin+'/s/'));
  return issued;
 };
 const crawler=await browser.newContext({ignoreHTTPSErrors:true,extraHTTPHeaders:{'x-talera-f5-key':gate}});
 const run=async voiced=>{
  const issued=await issue(voiced),cx=await browser.newContext({...devices['iPhone 13'],locale:'nl-NL',ignoreHTTPSErrors:true,
   extraHTTPHeaders:{'x-talera-f5-key':gate,'cf-connecting-ip':'192.0.2.88'}});
  try{
   const before=await crawler.request.get(issued.link);
   assert.equal(before.status(),200);assert.ok(!(await before.text()).includes('Two ordered originals'));
   assert.equal((await crawler.request.get(issued.link+'/media/0/0')).status(),404);
   const page=await cx.newPage();await page.bringToFront();
   await page.addInitScript(()=>{
    window.__guestReadyAt=0;
    window.__guestScriptPolicyViolations=[];
    document.addEventListener('securitypolicyviolation',event=>{
     if(event.effectiveDirective.startsWith('script-src')){
      window.__guestScriptPolicyViolations.push(event.effectiveDirective);
     }
    });
    window.addEventListener('talera:guest-first-frame-ready',()=>window.__guestReadyAt=performance.now());
   });
   // A trace of statuses/booleans only, no capability tokens or cookie values.
   const claimTrace=[];
   page.on('response',r=>{
    const route=r.url()===issued.link?'entry':r.url()===issued.link+'/claim'?'claim':null;
    if(route)claimTrace.push({route,method:r.request().method(),status:r.status(),
     presenter:r.headers()['x-talera-free-f5']==='original-presentation-one-memory-capability'});
   });
   page.on('requestfailed',r=>{
    const route=r.url()===issued.link?'entry':r.url()===issued.link+'/claim'?'claim':null;
    if(route)claimTrace.push({route,method:r.method(),failed:true});
   });
   const accepted=page.waitForResponse(r=>r.url()===issued.link&&r.status()===200&&
    r.headers()['x-talera-free-f5']==='original-presentation-one-memory-capability',{timeout:30000});
   let actual;
   try{
    [actual]=await Promise.all([accepted,page.goto(issued.link,{waitUntil:'domcontentloaded'}).catch(e=>{if(!/navigation|aborted|interrupted/i.test(String(e)))throw e})]);
   }catch(e){
    const cookies=(await cx.cookies(origin)).filter(c=>c.name.startsWith('__Host-talera_g_')).map(c=>({secure:c.secure,httpOnly:c.httpOnly,path:c.path,sameSite:c.sameSite}));
    console.error('TALERA_GUEST_TLS_CLAIM_DIAGNOSTIC',engineName,JSON.stringify({voiced,claimTrace,cookies}));
    throw e;
   }
   const cookies=(await cx.cookies(origin)).filter(c=>c.name.startsWith('__Host-talera_g_'));
   assert.equal(cookies.length,1,'A real browser must store its first-opener cookie');
   assert.ok(cookies[0].secure&&cookies[0].httpOnly&&cookies[0].path==='/'&&cookies[0].sameSite==='Lax','Production guest cookie attributes must remain protected');
   assert.ok(claimTrace.some(r=>r.route==='claim'&&r.method==='POST'&&r.status===200),'Visible document must perform a successful actual claim POST');
   console.log('TALERA_GUEST_TLS_FIRST_BROWSER_CLAIM_PASS',engineName,JSON.stringify({voiced,claimTrace,secure:true,httpOnly:true,sameSite:'Lax'}));
   const html=await actual.text();
   assert.ok(html.includes('<div id="taleraGuestEntryCover" aria-hidden="true"></div>'),
    'No zoomed preview or duplicate first photo in native guest entry');
   await page.waitForFunction(()=>window.__guestReadyAt>0&&!document.getElementById('taleraGuestEntryCover')&&
    window.__taleraTimelineRuntime?.currentMemory?.()?._taleraLocal,null,{timeout:25000});
   const state=await page.evaluate(async()=>{
    const m=window.__taleraTimelineRuntime.currentMemory(),stage=document.getElementById('photoStage');
    return {id:m.id,count:(await window.TaleraMemories.list()).length,photoCount:m.photos.length,
     w:Math.round(stage.getBoundingClientRect().width),viewport:innerWidth};
   });
   assert.equal(state.count,1);assert.equal(state.photoCount,2);assert.equal(state.w,state.viewport);
   assert.equal((await crawler.request.get(issued.link)).status(),403);
   const stage=await page.locator('#photoStage').boundingBox();
   const x=Math.round(stage.x+stage.width*.5),y=Math.round(stage.y+stage.height*.58);
   const hidden=async h=>page.evaluate(h=>{
    if(h)Object.defineProperty(document,'hidden',{value:true,configurable:true});else delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
   },h);
   if(!voiced){
    const index=()=>page.evaluate(()=>window.__taleraTimelineRuntime.currentMemory()._photoIndex||0);
    const expect=idx=>page.waitForFunction(i=>{
     const m=window.__taleraTimelineRuntime.currentMemory();
     if((m._photoIndex||0)!==i)return false;
     const [w,h]=i===0?[240,96]:[96,240];
     return [...document.querySelectorAll('#memoryPhotoA,#memoryPhotoB,#photoStage .talera-story-synced-sharp')].some(img=>{
      const css=getComputedStyle(img);
      return img.currentSrc===m.photos[i]&&img.complete&&img.naturalWidth===w&&img.naturalHeight===h&&
       css.display!=='none'&&css.visibility!=='hidden'&&Number(css.opacity)>0;
     });
    },idx,{timeout:15000});
    assert.equal(await index(),0);await expect(0);
    await expect(1);
    const first=await page.evaluate(()=>performance.now()-window.__guestReadyAt);
    assert.ok(first>=9500&&first<15500,'The original 10s clock starts at the first visible real photo: '+first);
    await page.touchscreen.tap(x,y);await expect(0);
    await page.mouse.move(x,y);await page.mouse.down();await page.waitForTimeout(2200);await page.mouse.up();
    await page.locator('#talera-ordinary-pause-indicator').waitFor({state:'visible',timeout:2500});
    await page.waitForTimeout(10500);assert.equal(await index(),0,'Release does not resume after a long hold');
    await page.touchscreen.tap(x,y);await expect(1);
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-90,y,{steps:8});
    assert.equal(await page.evaluate(()=>!!window.__taleraBandRolling),false);
    assert.equal(await index(),1);
    await page.mouse.up();await page.waitForTimeout(300);assert.equal(await index(),1);await expect(1);
    await hidden(true);await page.waitForTimeout(160);await hidden(false);
    assert.equal(await page.evaluate(()=>!!window.__taleraSharePauseActive),false);await expect(0);
    assert.equal(await page.evaluate(()=>window.__taleraTimelineRuntime.currentMemory().id),state.id);
    assert.equal(await page.locator('#taleraNativeInvite').isHidden(),true);
    console.log('TALERA_GUEST_ACTUAL_ORDINARY_PLAYBACK_PASS',engineName,JSON.stringify({firstAdvanceMs:first,photos:2,originalEngine:true,acceptedOnIphone:false}));
   }else{
    await page.waitForFunction(()=>{const a=document.getElementById('talera-f5-narrator-audio'),p=document.querySelector('.talera-independent-narrator-photo');return a&&p?.complete&&p.naturalWidth>0},null,{timeout:12000});
    if(await page.evaluate(()=>document.getElementById('talera-f5-narrator-audio').paused))await page.touchscreen.tap(x,y);
    await page.waitForFunction(()=>document.getElementById('talera-f5-narrator-audio')?.currentTime>.12,null,{timeout:8000});
    const before=await page.evaluate(()=>{const a=document.getElementById('talera-f5-narrator-audio');window.__voiceIdentity=a;return a.currentTime});
    await hidden(true);await page.waitForTimeout(150);
    assert.equal(await page.evaluate(()=>document.getElementById('talera-f5-narrator-audio').paused),true);
    await hidden(false);
    // Actual engine is permitted to need the approved native one-tap hint
    // when WebKit refuses resuming audio after document visibility changes.
    await page.waitForTimeout(250);
    if(await page.evaluate(()=>document.getElementById('talera-f5-narrator-audio').paused))await page.touchscreen.tap(x,y);
    await page.waitForFunction(t=>{const a=document.getElementById('talera-f5-narrator-audio');return a===window.__voiceIdentity&&a.currentTime>t+.08},before,{timeout:8000});
    await page.waitForFunction(()=>{const m=window.__taleraTimelineRuntime.currentMemory(),a=document.getElementById('talera-f5-narrator-audio'),p=document.querySelector('.talera-independent-narrator-photo');return a.currentTime>=2.6&&p?.currentSrc===m._zeroFrames[1].url&&!p.hidden},null,{timeout:8000});
    assert.equal(await page.evaluate(()=>!!window.__taleraSharePauseActive),false);
    assert.equal(await page.locator('#taleraNativeInvite').isHidden(),true);
    console.log('TALERA_GUEST_ACTUAL_NARRATED_PLAYBACK_PASS',engineName,JSON.stringify({nativeAudio:true,originalTimedCue:true,acceptedOnIphone:false}));
   }
   assert.deepEqual(await page.evaluate(()=>window.__guestScriptPolicyViolations),[],
    'The shared presentation must execute its approved scripts under its production CSP');
   await ownerPost('/api/shares/'+issued.id+'/revoke',{});
   assert.equal((await cx.request.get(issued.link+'/media/0/0')).status(),404);
   assert.equal((await crawler.request.get(issued.link)).status(),404);
  }finally{await cx.close()}
 };
 await run(false);await run(true);await crawler.close();
 console.log('TALERA_GUEST_ACTUAL_PLAYBACK_PRIVACY_PASS',engineName);
}finally{
 await browser?.close();
 await fixtureApi?.dispose();
 if(worker){worker.kill('SIGTERM');await delay(350)}
 rmSync(persist,{recursive:true,force:true});
}
