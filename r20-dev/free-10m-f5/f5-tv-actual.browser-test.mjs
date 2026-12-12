// Exercise the actual packaged Free Worker, owner /present and unauthenticated
// /tv, within the existing local browser regression. No new app or Worker.
// Synthetic local media only; QR camera pixels are injected, not the decoder.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
export async function verifyTvActual({browser,origin,gate,sid,mobileDevice}){
 const headers={'x-talera-f5-key':gate,'cf-connecting-ip':'192.0.2.84'};
 const owner=await browser.newContext({...mobileDevice,locale:'nl-NL',serviceWorkers:'block',extraHTTPHeaders:headers});
 const receiver=await browser.newContext({viewport:{width:1920,height:1080},locale:'nl-NL',serviceWorkers:'block',extraHTTPHeaders:headers});
 try{
  // Observe the browser's real autoplay policy in each newly created TV
  // presentation frame. No synthetic activation, source replacement, or
  // handling of a rejected play promise for the product: return it unchanged.
  await receiver.addInitScript(()=>{
   if(!['/tv','/tv/present'].includes(location.pathname))return;
   const revoked=location.pathname==='/tv'?new Set():window.parent.__taleraTvTestRevoked;
   if(revoked){
    window.__taleraTvTestRevoked=revoked;
    const revoke=URL.revokeObjectURL;
    URL.revokeObjectURL=function(value){revoked.add(value);return revoke.call(this,value)};
   }
   const trace=[];window.__taleraTvTestMediaTrace=trace;
   const state=m=>({tag:m.tagName,id:m.id||null,cls:m.className||null,paused:m.paused,
    muted:m.muted,defaultMuted:m.defaultMuted,ready:m.readyState,network:m.networkState,
    time:m.currentTime,error:m.error?.code||null,connected:m.isConnected,
    source:m.currentSrc?.startsWith('blob:')?'blob':m.currentSrc?'other':'none',
    active:document.userActivation?.isActive??navigator.userActivation?.isActive??null,
    everActive:navigator.userActivation?.hasBeenActive??null,visible:document.visibilityState});
   const record=(event,m,reason=null)=>{trace.push({event,reason,...state(m)});if(trace.length>120)trace.shift()};
   const original=HTMLMediaElement.prototype.play;
   HTMLMediaElement.prototype.play=function(...args){
    record('play-request',this);
    let result;try{result=original.apply(this,args)}catch(e){record('play-throw',this,e?.name||'Error');throw e}
    if(result&&typeof result.then==='function')result.then(()=>record('play-resolved',this),e=>record('play-rejected',this,e?.name||'Error'));
    return result;
   };
   for(const event of ['loadstart','loadedmetadata','loadeddata','playing','pause','error','stalled'])
    document.addEventListener(event,e=>{if(e.target instanceof HTMLMediaElement)record(event,e.target)},true);
  });
  await owner.addCookies([{name:'talera_sid',value:sid,domain:'127.0.0.1',path:'/',secure:false,httpOnly:true,sameSite:'Lax'}]);
  const phone=await owner.newPage(),tv=await receiver.newPage();
  const post=[],signal=[],assetFailures=[];let paired=false;
  for(const [role,page] of [['phone',phone],['tv',tv]]){
   page.on('response',res=>{
    if(new URL(res.url()).pathname!=='/api/tv-pairing')return;
    let action='unknown';try{action=res.request().postDataJSON()?.command?.action||'unknown'}catch{}
    signal.push({role,action,status:res.status()});
   });
   page.on('requestfailed',req=>{
    const route=new URL(req.url()).pathname;
    if(route.startsWith('/__f5/tv/')||route==='/api/tv-pairing')assetFailures.push({role,route,error:req.failure()?.errorText});
   });
  }
  for(const ctx of [owner,receiver])ctx.on('request',req=>{
   if(req.method()==='POST')post.push({url:new URL(req.url()).pathname,bytes:req.postDataBuffer()?.length||0,paired});
  });
  assert.equal((await phone.goto(origin+'/tell')).status(),200);
  await phone.waitForFunction(()=>typeof window.TaleraMemories?.save==='function');
  // Match the existing ordinary/narrator regression's synthetic codecs.
  const mediaDir=mkdtempSync(join(tmpdir(),'talera-tv-fixtures-'));
  let movie,voice,cameraJpeg;
  try{
   const videoPath=join(mediaDir,'original.webm'),voicePath=join(mediaDir,'voice.wav'),picturePath=join(mediaDir,'camera-size.jpg');
   execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=blue:s=160x120:d=5',
    '-f','lavfi','-i','sine=frequency=440:duration=5','-shortest','-c:v','libvpx',
    '-b:v','160k','-c:a','libopus','-b:a','64k',videoPath],{timeout:30000});
   execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=frequency=330:duration=6',
    '-c:a','pcm_s16le','-ar','22050',voicePath],{timeout:30000});
   // Produce the 12MP JPEG outside the mobile browser: do not allocate a
   // 49 MB canvas before the QR camera starts (especially on WebKit).
   execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=0x1122ee:s=4032x3024','-frames:v','1',
    '-c:v','mjpeg','-q:v','2','-threads','1',picturePath],{timeout:30000});
   movie=readFileSync(videoPath);voice=readFileSync(voicePath);cameraJpeg=readFileSync(picturePath);
  }finally{rmSync(mediaDir,{recursive:true,force:true})}
  const digest=b=>createHash('sha256').update(b).digest('hex');
  const fixtures=await phone.evaluate(async({movie,voice,cameraJpeg})=>{
   const picture=async(color,name)=>{
    const c=document.createElement('canvas');c.width=160;c.height=100;
    c.getContext('2d').fillStyle=color;c.getContext('2d').fillRect(0,0,c.width,c.height);
    return new File([await new Promise(ok=>c.toBlob(ok,'image/png'))],name+'.png',{type:'image/png'});
   };
   const a=await window.TaleraMemories.save({title:'TV synthetic active memory',date:'2026-11-11',time:'12:00:00',text:'TV private synthetic story'},[await picture('#ee1122','red'),await picture('#22cc33','green')]);
   // A real camera-size JPEG, not only tiny PNGs. The original remains
   // untouched and is still unselected during the preceding privacy checks.
   const bytes=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
   const largeFile=new File([bytes(cameraJpeg)],'camera-size.jpg',{type:'image/jpeg'});
   const b=await window.TaleraMemories.save({title:'TV unselected memory',date:'2026-11-12',time:'12:00:00',text:'Not for the TV'},[largeFile]);
   const video=()=>new File([bytes(movie)],'tv-original.webm',{type:'video/webm'});
   const audio=()=>new File([bytes(voice)],'tv-voice.wav',{type:'audio/wav'});
   const c=await window.TaleraMemories.save({title:'TV original video',date:'2026-11-13',time:'12:00:00',text:'Synthetic soundtrack'},[video()]);
   const d=await window.TaleraMemories.save({title:'TV voice',date:'2026-11-14',time:'12:00:00',text:'Synthetic recorded cues',narrationDurationMs:6000,narrationCues:[]},
    [await picture('#ee1122','voice-red'),await picture('#22cc33','voice-green'),video(),audio()]);
   const visual=d.items.filter(x=>x.kind!=='audio').map(x=>x.key),voiceKey=d.items.find(x=>x.kind==='audio').key;
   await window.TaleraMemories.updateCues(d.id,[{t:0,index:0,mediaId:visual[0]},{t:1500,index:1,mediaId:visual[1]},{t:3000,index:2,mediaId:visual[2],videoAtMs:0}]);
   const row=await window.TaleraMemories.get(d.id);
   return {id:a.id,keys:a.items.map(x=>x.key),other:b.id,otherKey:b.items[0].key,
    videoId:c.id,videoKey:c.items[0].key,narratedId:d.id,narratedVideoKey:visual[2],voiceKey,cues:row.narrationCues};
  },{movie:movie.toString('base64'),voice:voice.toString('base64'),cameraJpeg:cameraJpeg.toString('base64')});
  // The handoff route does not grant anonymous visitors the owner controller.
  // Leave the actual TV context pristine for its persistent-storage assertion.
  const anonymous=await browser.newContext({...mobileDevice,locale:'nl-NL',serviceWorkers:'block',extraHTTPHeaders:headers});
  try{
   const guest=await anonymous.newPage();
   assert.equal((await guest.goto(origin+'/present?talera_menu=tv')).status(),200);
   await guest.waitForFunction(()=>window.__taleraMoreMenu?.ready&&document.documentElement.dataset.taleraAuth==='signed-out');
   assert.equal(await guest.locator('#talera-more-menu [data-view="tv"]').count(),0);
   assert.equal(await guest.locator('#talera-tv-controller').count(),0);
   assert.equal(await guest.evaluate(()=>typeof window.__taleraTvControllerOpen),'undefined');
  }finally{await anonymous.close()}
  assert.equal((await tv.goto(origin+'/tv/present')).status(),200,'Original TV frame route must build successfully');
  await tv.waitForFunction(()=>typeof window.TaleraLibrary?.list==='function');
  assert.equal(await tv.evaluate(()=>window.__taleraTvFrameAuthorized),false);
  assert.deepEqual(await tv.evaluate(()=>window.TaleraLibrary.list()),[]);
  assert.equal(await tv.evaluate(()=>typeof window.TaleraMemories.updatePhotoText),'undefined');
  assert.equal(await tv.locator('#talera-present-photo-text-script').count(),0);
  assert.equal((await tv.goto(origin+'/tv')).status(),200);
  await tv.locator('#talera-tv-start').click();
  await tv.locator('#talera-tv-qr').waitFor({state:'visible',timeout:30000});
  const qr=await tv.locator('#talera-tv-qr').evaluate(c=>c.toDataURL('image/png'));
  // Supply camera pixels for the real scanner. Keep the actual QR decoder,
  // signalling API, browser WebRTC and approval buttons untouched.
  const installCamera=()=>phone.evaluate(async qr=>{
   const image=new Image();image.src=qr;await image.decode();
   const c=document.createElement('canvas');c.width=image.width;c.height=image.height;
   const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
   // Distinguish invalid QR pixels from a camera/readiness issue. Use the
   // shipped decoder on actual rendered pixels but do not pass its result to the UI.
   const decoder=(await import('/__f5/tv/f5-transfer-jsqr.mjs')).default;
   const {readTvPairingPayload}=await import('/__f5/tv/f5-transfer-qr.mjs');
   const pixels=ctx.getImageData(0,0,c.width,c.height);
   if(!readTvPairingPayload(decoder(pixels.data,pixels.width,pixels.height)?.data))throw Error('TV_TEST_QR_PIXELS_INVALID');
   // Record entry BEFORE captureStream; its failure must not look like the
   // scan button was never clicked. This is diagnostic test state only.
   let track=null;
   const camera={calls:0,frames:0,phase:'installed',error:null,get state(){return track?.readyState||null}};
   const getUserMedia=async()=>{
    camera.calls++;camera.phase='capture-start';
    try{
     // A static canvas painted BEFORE captureStream may not emit a first frame.
     // Repaint after capture starts, then deliver regular real video frames.
     const stream=c.captureStream(10);track=stream.getVideoTracks()[0];
     if(!track)throw Error('TV_TEST_CAMERA_TRACK_MISSING');
     camera.phase='stream-created';
     const paint=()=>{ctx.drawImage(image,0,0);track.requestFrame?.();camera.frames++};
     const timer=setInterval(()=>{if(track.readyState!=='live'){clearInterval(timer);return}paint()},100);
     paint();camera.phase='stream-returned';return stream;
    }catch(error){camera.phase='capture-error';camera.error={name:error?.name||'Error',message:String(error?.message||'').slice(0,200)};throw error}
   };
   window.__tvSyntheticCamera=camera;
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:getUserMedia,configurable:true});
   if(navigator.mediaDevices.getUserMedia!==getUserMedia)throw Error('TV_TEST_CAMERA_INSTALL_FAILED');
  },qr);
  // Test actual Home navigation and Settings entry, including the handoff
  // to the existing presenter. The camera fixture must be restored after
  // navigation, so the real media pairing below uses the selected memory.
  assert.equal((await phone.goto(origin+'/mijn-leven')).status(),200);
  await phone.waitForFunction(()=>Boolean(window.__taleraMoreMenu?.state?.()?.accountId));
  await phone.locator('#navMore').click();
  await phone.locator('#talera-more-menu [data-view="settings"]').waitFor({state:'visible'});
  assert.equal(await phone.locator('#talera-more-menu [data-view="tv"]').count(),0,'No TV in the main menu');
  await phone.locator('#talera-more-menu [data-view="settings"]').click();
  await phone.locator('#talera-more-menu [data-view="tv"]').waitFor({state:'visible'});
  assert.equal(await phone.locator('#talera-more-menu [data-view="tv"] strong').textContent(),'Presenteren');
  await phone.locator('#talera-more-menu [data-view="tv"]').click();
  await phone.locator('#talera-tv-controller').waitFor({state:'visible',timeout:30000});
  assert.equal(new URL(phone.url()).pathname,'/present');
  assert.equal(new URL(phone.url()).search,'','One-time handoff was consumed');
  assert.ok((await phone.locator('#talera-tv-controller').innerText()).includes('talera.app/tv'));
  assert.ok(!(await phone.locator('#talera-tv-controller').innerText()).includes('workers.dev'));
  await phone.locator('#talera-tv-controller button').filter({hasText:'Sluiten'}).click();
  assert.equal(await phone.locator('#talera-tv-controller').count(),0);
  console.log('TALERA_TV_HOME_SETTINGS_HANDOFF_PASS');
  assert.equal((await phone.goto(origin+'/present?memory='+encodeURIComponent(fixtures.id))).status(),200);
  await phone.waitForFunction(id=>window.__taleraTimelineRuntime?.currentMemory?.()?.storyId===id&&typeof window.__taleraTvControllerOpen==='function'&&Boolean(window.__taleraMoreMenu?.state?.()?.accountId),fixtures.id,{timeout:30000});
  await phone.evaluate(()=>window.__taleraMoreMenu.open());
  assert.equal(await phone.locator('#talera-more-menu [data-view="tv"]').count(),0);
  await phone.locator('#talera-more-menu [data-view="settings"]').click();
  await phone.locator('#talera-more-menu [data-view="tv"]').click();
  await phone.locator('#talera-tv-controller').waitFor({state:'visible'});
  // Install into the final active phone document, after all menu handoffs.
  await installCamera();
  assert.equal(await phone.evaluate(()=>window.__tvSyntheticCamera?.phase),'installed');
  await phone.locator('#talera-tv-controller button').filter({hasText:'Scan de QR-code'}).click();
  const code=tv.locator('#talera-tv-code');
  try{await code.waitFor({state:'visible',timeout:30000})}catch(error){
   const camera=await phone.evaluate(()=>{
    const v=document.querySelector('#talera-tv-controller video'),p=window.__tvSyntheticCamera;
    return {cameraInstalled:!!p,cameraCalled:(p?.calls||0)>0,calls:p?.calls,phase:p?.phase,error:p?.error,frames:p?.frames,track:p?.state,videoReady:v?.readyState,videoWidth:v?.videoWidth,videoHeight:v?.videoHeight,videoPaused:v?.paused,videoHidden:v?.hidden,route:location.pathname,scanStatus:document.querySelector('#talera-tv-controller [role=status]')?.textContent?.slice(0,120),scanVisible:[...document.querySelectorAll('#talera-tv-controller button')].some(b=>!b.hidden&&b.textContent.includes('Scan de QR-code'))};
   });
   console.error('TALERA_TV_PAIRING_DIAGNOSTIC',JSON.stringify({camera,signal,assetFailures}));
   throw error;
  }
  const codeText=await code.textContent();
  assert.ok(codeText&&codeText.trim().length>0);
  await phone.waitForFunction(code=>document.querySelector('#talera-tv-controller [role=status]')?.textContent.includes(code),codeText,{timeout:20000});
  await phone.locator('#talera-tv-controller button').filter({hasText:'Bevestigen'}).click();
  assert.equal(await tv.locator('#talera-tv-stage iframe').count(),0,'Both approvals are mandatory');
  await tv.locator('#talera-tv-confirm').click();
  await phone.locator('#talera-tv-controller-bar').waitFor({state:'visible',timeout:15000});
  paired=true;
  const primed=await tv.evaluate(()=>{
   const nodes=[...document.querySelectorAll('#talera-f5-present-audio,#talera-f5-narrator-audio')];
   if(document.getElementById('talera-f5-present-audio'))throw Error('Obsolete TV audio element still present');
   window.__taleraTvTestNarratorAudio=document.getElementById('talera-f5-narrator-audio');
   return {count:nodes.length,paused:nodes.every(node=>node.paused),
    sourcesCleared:nodes.every(node=>!node.hasAttribute('src')),
    privateToFrame:nodes.every(node=>window.__taleraTvTakeAudible(window,node.id)===null),
    trustedPrime:nodes.every(node=>window.__taleraTvTestMediaTrace?.some(e=>e.event==='play-request'&&e.id===node.id&&e.active===true)),
    primePlayed:nodes.every(node=>window.__taleraTvTestMediaTrace?.some(e=>e.event==='play-resolved'&&e.id===node.id))};
  });
  assert.deepEqual(primed,{count:1,paused:true,sourcesCleared:true,privateToFrame:true,trustedPrime:true,primePlayed:true},
   'The receiver confirmation must activate only the independent narrator audio and clear its priming source');
  const target=tv.frameLocator('#talera-tv-stage iframe');
  // Check actually composited TV pixels, not merely a loaded DOM/Blob.
  // The two original synthetic photos have deliberately distinct saturated
  // colors; a visible black/empty stage must never pass this test.
  async function expectTvPhotoPixels(activeFrame,expectedIndex,color=expectedIndex===0?'red':'green'){
   const stage=target.locator('#photoStage');
   const deadline=Date.now()+7000;
   let last={red:0,green:0,blue:0},diagnostic=null;
   do{
    const png=await stage.screenshot({timeout:5000,animations:'allow'});
    const rgb=execFileSync('ffmpeg',['-v','error','-f','image2pipe','-i','pipe:0','-f','rawvideo','-pix_fmt','rgb24','-'],
      {input:png,maxBuffer:40*1024*1024,timeout:10000});
    let red=0,green=0,blue=0;
    for(let i=0;i<rgb.length;i+=3){const r=rgb[i],g=rgb[i+1],b=rgb[i+2];
     if(r>140&&r>g*1.6&&r>b*1.6)red++;
     if(g>140&&g>r*1.6&&g>b*1.6)green++;
     if(b>140&&b>r*1.6&&b>g*1.6)blue++;
    }
    const count=rgb.length/3;
    last={red:red/count,green:green/count,blue:blue/count};
    if(last[color]>=0.08&&Object.entries(last).every(([key,value])=>key===color||last[color]>value)){
     console.log('TALERA_TV_COMPOSITED_PHOTO_PIXELS_PASS',{expectedIndex,...last});return;
    }
    await new Promise(resolve=>setTimeout(resolve,200));
   }while(Date.now()<deadline);
   try{diagnostic=await activeFrame.evaluate(()=>{
    const m=window.__taleraTimelineRuntime?.currentMemory?.();
    const stage=document.getElementById('photoStage');
    return {authorized:window.__taleraTvFrameAuthorized===true,loading:!!m?._photoLoading,
     index:m?._photoIndex,photoCount:m?.photos?.length??0,
     stageVisible:!!stage&&getComputedStyle(stage).visibility==='visible',
     imageNodes:[...stage?.querySelectorAll('img')||[]].map(n=>({loaded:n.complete&&n.naturalWidth>0,
      width:n.naturalWidth,height:n.naturalHeight,hasBlob:n.src.startsWith('blob:')}))};
   })}catch{diagnostic={frameGone:true}}
   console.error('TALERA_TV_COMPOSITED_PHOTO_FAILURE',JSON.stringify({expectedIndex,...last,diagnostic}));
   assert.fail('Expected actual colored photo pixels on the TV; received blank or wrong photo');
  }
  await target.locator('#photoStage').waitFor({state:'visible',timeout:30000});
  const element=await tv.locator('#talera-tv-stage iframe').elementHandle();
  const frame=await element.contentFrame();
  await frame.waitForFunction(id=>window.__taleraTvFrameAuthorized&&window.__taleraTimelineRuntime?.currentMemory?.()?.storyId===id&&!window.__taleraTimelineRuntime?.currentMemory?.()?._photoLoading,fixtures.id,{timeout:30000});
  const state=await frame.evaluate(async({id,keys,other})=>{
   const rows=await window.TaleraLibrary.list(),record=await window.TaleraLibrary.get(id);
   const originals=await Promise.all(keys.map(async key=>{
    const b=await window.TaleraLibrary.blob(key);return {native:b instanceof Blob,size:b?.size,type:b?.type};
   }));
   return {rows:rows.map(r=>r.id),keys:record.items.map(r=>r.key),text:record.text,other:await window.TaleraLibrary.get(other),originals,
    guarded:window.__taleraTvStorageBlocked};
  },fixtures);
  assert.deepEqual(state.rows,[fixtures.id]);assert.deepEqual(state.keys,fixtures.keys);
  assert.equal(state.text,'TV private synthetic story');assert.equal(state.other,null);assert.equal(state.guarded,true);
  assert.ok(state.originals.every(x=>x.native&&x.size>0&&x.type==='image/png'));
  assert.equal(await frame.evaluate(()=>window.TaleraLibrary.blob('unselected-key').then(x=>x===null,()=>true)),true);
  await phone.locator('#talera-tv-controller-bar button').filter({hasText:'Pauzeren'}).click();
  await target.locator('#talera-ordinary-pause-indicator').waitFor({state:'attached',timeout:5000});
  const previousIndex=await frame.evaluate(()=>window.__taleraTimelineRuntime.currentMemory()._photoIndex||0);
  assert.equal(previousIndex,0,'The first selected photo must be the first displayed photo');
  await expectTvPhotoPixels(frame,previousIndex);
  // Init scripts can run while a newly attached iframe still has its initial
  // URL. Inspect the live presenting document instead: verify the rendered
  // URLs contain the original bytes, then observe a fresh real bridge read
  // using the native createObjectURL in this exact realm. No change to the
  // rendered source or the product's playback logic.
  async function assertPhotoTransport(activeFrame,keys){
   const evidence=await activeFrame.evaluate(async keys=>{
    const m=window.__taleraTimelineRuntime.currentMemory();
    const urls=m.photos;
    const hash=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('');
    const originals=await Promise.all(keys.map(key=>window.TaleraLibrary.blob(key)));
    const exact=Array.isArray(urls)&&urls.length===keys.length&&(await Promise.all(urls.map(async(url,i)=>{
     if(typeof url!=='string'||!url.startsWith('blob:'))return false;
     const displayed=await (await fetch(url)).blob();
     return displayed.size===originals[i].size&&await hash(displayed)===await hash(originals[i]);
    }))).every(Boolean);
    const create=URL.createObjectURL,created=[];let fresh=null;
    try{
     URL.createObjectURL=function(blob){const url=create.call(this,blob);created.push({url,native:blob instanceof Blob,type:blob.type,size:blob.size});return url};
     fresh=await window.TaleraLibrary.displayUrl(keys[0]);
     const match=created.find(x=>x.url===fresh);
     const local=!!match&&match.native&&match.type===originals[0].type&&match.size===originals[0].size;
     const freshExact=typeof fresh==='string'&&fresh.startsWith('blob:')&&await hash(await (await fetch(fresh)).blob())===await hash(originals[0]);
     return {exact,local,freshExact,received:window.__taleraTvPictureState()==='received'};
    }finally{URL.createObjectURL=create;if(fresh&&!urls.includes(fresh))URL.revokeObjectURL(fresh)}
   },keys);
   console.log('TALERA_TV_PHOTO_TRANSPORT',evidence);
   assert.deepEqual(evidence,{exact:true,local:true,freshExact:true,received:true},'Displayed photo bytes and native frame URL creation must be proven');
  }
  await assertPhotoTransport(frame,fixtures.keys);
  assert.equal(await tv.locator('#talera-tv-photo-status').count(),0,'No warning on confirmed real photo');
  await phone.locator('#talera-tv-controller-bar button').filter({hasText:'Volgende foto'}).click();
  await frame.waitForFunction(expected=>window.__taleraTimelineRuntime?.currentMemory?.()?._photoIndex===expected,(previousIndex+1)%2,{timeout:10000});
  await phone.locator('#talera-tv-controller-bar button').filter({hasText:'Pauzeren'}).click();
  await target.locator('#talera-ordinary-pause-indicator').waitFor({state:'attached',timeout:5000});
  await expectTvPhotoPixels(frame,(previousIndex+1)%2);
  await phone.locator('#talera-tv-controller-bar button').filter({hasText:'Vorige foto'}).click();
  await frame.waitForFunction(expected=>window.__taleraTimelineRuntime?.currentMemory?.()?._photoIndex===expected,previousIndex,{timeout:10000});
  await phone.locator('#talera-tv-controller-bar button').filter({hasText:'Pauzeren'}).click();
  await target.locator('#talera-ordinary-pause-indicator').waitFor({state:'attached',timeout:5000});
  await expectTvPhotoPixels(frame,previousIndex);
  const pausedIndex=await frame.evaluate(()=>window.__taleraTimelineRuntime.currentMemory()._photoIndex);
  await phone.locator('#talera-tv-controller-bar button').filter({hasText:'Hervatten'}).click();
  await target.locator('#talera-ordinary-pause-indicator').waitFor({state:'detached',timeout:5000});
  assert.equal(await frame.evaluate(()=>window.__taleraTimelineRuntime.currentMemory()._photoIndex),pausedIndex,'Resume does not skip the paused photograph');
  // Move on the existing phone timeline, not via a second presentation engine.
  async function selectOnPhone(id){
   await phone.evaluate(id=>{
    const rt=window.__taleraTimelineRuntime,m=rt.findMemory({storyId:id});
    if(!m)throw Error('TV phone timeline is missing selected fixture');
    rt.setCenter(m.ms);rt.draw();
   },id);
   await phone.waitForFunction(id=>window.__taleraTimelineRuntime.currentMemory()?.storyId===id,id);
   await tv.waitForFunction(id=>{
    const w=document.querySelector('#talera-tv-stage iframe')?.contentWindow;
    return w?.__taleraTvFrameAuthorized&&w.__taleraTimelineRuntime?.currentMemory?.()?.storyId===id&&!w.__taleraTimelineRuntime.currentMemory()._photoLoading;
   },id,{timeout:30000});
   return await (await tv.locator('#talera-tv-stage iframe').elementHandle()).contentFrame();
  }
  async function originalDigest(f,key){
   return await f.evaluate(async key=>{
    const b=await window.TaleraLibrary.blob(key);
    if(!(b instanceof Blob))throw Error('Original TV media missing');
    const hash=await crypto.subtle.digest('SHA-256',await b.arrayBuffer());
    return [...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('');
   },key);
  }
  const cameraFrame=await selectOnPhone(fixtures.other);
  await expectTvPhotoPixels(cameraFrame,0,'blue');
  const cameraPicture=await cameraFrame.evaluate(()=>{
   const m=window.__taleraTimelineRuntime.currentMemory();
   const images=[...document.querySelectorAll('#photoStage img')];
   return {decoded:images.some(n=>m.photos.includes(n.src)&&n.complete&&n.naturalWidth===4032&&n.naturalHeight===3024)};
  });
  assert.deepEqual(cameraPicture,{decoded:true},'The actual camera-size JPEG is decoded at its original dimensions');
  await assertPhotoTransport(cameraFrame,[fixtures.otherKey]);
  assert.equal(await originalDigest(cameraFrame,fixtures.otherKey),digest(cameraJpeg),'The original camera JPEG bytes from the sender reach the TV unchanged');
  assert.equal(await tv.locator('#talera-tv-photo-status').count(),0);
  const videoFrame=await selectOnPhone(fixtures.videoId);
  assert.equal(await originalDigest(videoFrame,fixtures.videoKey),digest(movie),'Original video bytes preserved');
  assert.equal(await videoFrame.evaluate(id=>window.TaleraLibrary.get(id),fixtures.id),null);
  try{
   await videoFrame.waitForFunction(()=>{
    const v=document.querySelector('#photoStage video.talera-v61-inline-video');
    return v&&!window.parent.document.getElementById('talera-f5-present-audio')&&
     !document.getElementById('talera-f5-present-audio')&&!v.paused&&!v.muted&&v.currentTime>.1&&
     v.readyState>=2&&v.videoWidth>0&&
     (typeof v.webkitAudioDecodedByteCount==='number'?v.webkitAudioDecodedByteCount>0:
      v.audioTracks?v.audioTracks.length>0:true);
   },null,{timeout:15000});
  }catch(error){
   const media=await videoFrame.evaluate(()=>({
    trace:window.__taleraTvTestMediaTrace||[],receiverTrace:window.parent.__taleraTvTestMediaTrace||[],
    nodes:[...document.querySelectorAll('audio,video'),window.parent.__taleraTvTestNarratorAudio].filter(Boolean).map(m=>({tag:m.tagName,id:m.id,cls:m.className,paused:m.paused,muted:m.muted,defaultMuted:m.defaultMuted,ready:m.readyState,network:m.networkState,time:m.currentTime,duration:m.duration,error:m.error?.code||null,connected:m.isConnected,source:m.currentSrc?.startsWith('blob:')?'blob':m.currentSrc?'other':'none'})),
    soundEnabled:window.__taleraAudioControls?.isEnabled?.(),authorized:window.__taleraTvFrameAuthorized,
    activation:navigator.userActivation?{active:navigator.userActivation.isActive,everActive:navigator.userActivation.hasBeenActive}:null
   })).catch(e=>({diagnosticError:e.message.slice(0,200)}));
   console.error('TALERA_TV_ORDINARY_NATIVE_MEDIA_FAILURE',JSON.stringify({media,signal,assetFailures}));
   throw error;
  }
  const oldAudibleSource=await videoFrame.evaluate(()=>{
   const v=document.querySelector('#photoStage video.talera-v61-inline-video');
   // Observe the actual live presenting realm, not its initial about:blank
   // document. Capture the parent recorder while this frame is attached,
   // so the pagehide callback never has to resolve window.parent again.
   const observed=window.parent.__taleraTvTestRevoked;
   if(!(observed&&typeof observed.add==='function'))throw Error('TV revoke recorder missing');
   const revoke=URL.revokeObjectURL;
   URL.revokeObjectURL=function(value){
    const result=revoke.call(this,value);
    observed.add(value);return result;
   };
   window.parent.__taleraTvTestNativeVideo=v;
   return v.currentSrc;
  });
  assert.ok(oldAudibleSource.startsWith('blob:'));
  assert.equal(await videoFrame.evaluate(async src=>{
   const b=await (await fetch(src)).arrayBuffer();
   return [...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
  },oldAudibleSource),digest(movie),'Native video reads exact original media with its soundtrack');
  console.log('TALERA_TV_ORDINARY_VIDEO_AND_ORIGINAL_SOUND_PASS');
  const narrated=await selectOnPhone(fixtures.narratedId);
  assert.equal(await narrated.evaluate(id=>window.TaleraLibrary.get(id),fixtures.videoId),null,'Prior TV memory no longer readable');
  assert.equal(await originalDigest(narrated,fixtures.voiceKey),digest(voice),'Original recorded voice bytes preserved');
  assert.equal(await originalDigest(narrated,fixtures.narratedVideoKey),digest(movie));
  assert.deepEqual(await narrated.evaluate(async id=>(await window.TaleraLibrary.get(id)).narrationCues,fixtures.narratedId),fixtures.cues.map(({t,index,mediaId,videoAtMs})=>({t,index,mediaId,...(videoAtMs===undefined?{}:{videoAtMs})})));
  try{
   await narrated.waitForFunction(()=>{
    const a=window.parent.document.getElementById('talera-f5-narrator-audio');
    return document.querySelector('.talera-independent-narrator-layer')&&a===window.parent.__taleraTvTestNarratorAudio&&!window.parent.document.getElementById('talera-f5-present-audio')&&a.ownerDocument===window.parent.document&&!a.paused&&!a.muted&&a.currentTime>.1&&a.currentTime<5.5;
   },null,{timeout:15000});
  }catch(error){
   const media=await narrated.evaluate(()=>({
    trace:window.__taleraTvTestMediaTrace||[],receiverTrace:window.parent.__taleraTvTestMediaTrace||[],
    nodes:[...document.querySelectorAll('audio,video'),window.parent.__taleraTvTestNarratorAudio].filter(Boolean).map(m=>({tag:m.tagName,id:m.id,cls:m.className,paused:m.paused,muted:m.muted,defaultMuted:m.defaultMuted,ready:m.readyState,network:m.networkState,time:m.currentTime,duration:m.duration,error:m.error?.code||null,connected:m.isConnected,source:m.currentSrc?.startsWith('blob:')?'blob':m.currentSrc?'other':'none'})),
    soundEnabled:window.__taleraAudioControls?.isEnabled?.(),authorized:window.__taleraTvFrameAuthorized,
    activation:navigator.userActivation?{active:navigator.userActivation.isActive,everActive:navigator.userActivation.hasBeenActive}:null,
    currentStory:window.__taleraTimelineRuntime?.currentMemory?.()?.storyId,
    narratorLayers:document.querySelectorAll('.talera-independent-narrator-layer').length
   })).catch(e=>({diagnosticError:e.message.slice(0,200)}));
   console.error('TALERA_TV_NARRATED_NATIVE_MEDIA_FAILURE',JSON.stringify({media,signal,assetFailures}));
   throw error;
  }
  assert.equal(await narrated.evaluate(()=>document.querySelectorAll('#talera-f5-present-audio,#talera-f5-narrator-audio').length),0,'No second audio element in the frame');
  const audioHandoff=await tv.evaluate(()=>({
   separatePlayers:window.__taleraTvTestNativeVideo!==window.__taleraTvTestNarratorAudio,
   oldPaused:window.__taleraTvTestNativeVideo.paused,
   oldSource:window.__taleraTvTestNativeVideo.getAttribute('src'),
   narratorSource:window.__taleraTvTestNarratorAudio.currentSrc
  }));
  assert.equal(audioHandoff.separatePlayers,true,'Presentation native video and narration audio remain independent');
  assert.equal(audioHandoff.oldPaused,true,'Previous player stopped on memory handoff');
  assert.equal(audioHandoff.oldSource,null,'Previous player source attribute was cleared');
  assert.match(audioHandoff.narratorSource,/^blob:/,'Narrator plays a native Blob URL on its own element');
  assert.notEqual(audioHandoff.narratorSource,oldAudibleSource,'Narrator uses a different audio source');
  const retiredVideo=await tv.evaluate(async url=>({
   revoked:window.__taleraTvTestRevoked.has(url),
   readable:await fetch(url).then(()=>true,()=>false)
  }),oldAudibleSource);
  assert.deepEqual(retiredVideo,{revoked:true,readable:false},
   'Previous native video URL must be explicitly revoked AND no longer readable');
  assert.equal(await narrated.evaluate(async()=>{
   const a=window.parent.document.getElementById('talera-f5-narrator-audio');
   const bytes=await (await fetch(a.currentSrc)).arrayBuffer();
   return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
  }),digest(voice),'Native audible output reads the exact original voice bytes');
  await phone.locator('#talera-tv-controller-bar button').filter({hasText:'Pauzeren'}).click();
  await narrated.waitForFunction(()=>window.parent.document.getElementById('talera-f5-narrator-audio')?.paused===true);
  const voiceAt=await narrated.evaluate(()=>window.parent.document.getElementById('talera-f5-narrator-audio').currentTime);
  await phone.waitForTimeout(350);
  assert.ok(Math.abs(await narrated.evaluate(()=>window.parent.document.getElementById('talera-f5-narrator-audio').currentTime)-voiceAt)<.08,'Paused voice must not progress');
  await phone.locator('#talera-tv-controller-bar button').filter({hasText:'Hervatten'}).click();
  await narrated.waitForFunction(at=>{
   const a=window.parent.document.getElementById('talera-f5-narrator-audio');
   return a&&!a.paused&&!a.muted&&a.currentTime>at+.08;
  },voiceAt,{timeout:10000});
  await narrated.waitForFunction(()=>{
   const a=window.parent.document.getElementById('talera-f5-narrator-audio'),v=document.querySelector('video.talera-independent-narrator-video');
   return a&&!a.paused&&!a.muted&&a.currentTime>=3&&v&&v.muted&&v.currentTime>.1;
  },null,{timeout:15000});
  console.log('TALERA_TV_VOICE_VIDEO_CUE_PASS');
  // After the voice ends the original independent engine must replay the
  // original video with its own sound, not mix the sound into the voice cue.
  await narrated.waitForFunction(()=>{
   const a=window.parent.document.getElementById('talera-f5-narrator-audio'),v=document.querySelector('video.talera-independent-original-video');
   return a&&v&&a.paused&&!a.hasAttribute('src')&&!v.paused&&!v.muted&&v.currentTime>.1&&
     (typeof v.webkitAudioDecodedByteCount==='number'?v.webkitAudioDecodedByteCount>0:v.audioTracks?v.audioTracks.length>0:true);
  },null,{timeout:22000});
  console.log('TALERA_TV_FULL_NARRATION_CYCLE_ORIGINAL_SOUND_PASS');
  assert.ok(post.filter(p=>p.url==='/api/tv-pairing').every(p=>p.bytes<=16000));
  assert.equal(post.filter(p=>p.paired&&p.url==='/api/tv-pairing').length,0,'Presentation sends no central signalling traffic after pairing');
  const lastAudibleSource=await narrated.evaluate(()=>document.querySelector('video.talera-independent-original-video').currentSrc);
  assert.ok(lastAudibleSource.startsWith('blob:'));
  assert.equal(await narrated.evaluate(async()=>{const v=document.querySelector('video.talera-independent-original-video');return [...new Uint8Array(await crypto.subtle.digest('SHA-256',await(await fetch(v.currentSrc)).arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('')}),digest(movie),'One native original video reads exact original bytes');
  await phone.locator('#talera-tv-controller-bar button').filter({hasText:'Stoppen'}).click();
  await tv.locator('#talera-tv-stage iframe').waitFor({state:'detached',timeout:20000});
  try{
   await tv.waitForFunction(url=>{const a=window.__taleraTvTestNarratorAudio;
    return a&&!a.isConnected&&a.paused&&!a.hasAttribute('src')&&
     document.querySelectorAll('#talera-f5-present-audio,#talera-f5-narrator-audio').length===0&&
     window.__taleraTvTestRevoked.has(url)&&window.__taleraTvTakeAudible(window)===null;
   },lastAudibleSource,{timeout:15000});
  }catch(error){
   console.error('TALERA_TV_DISCONNECT_AUDIO_DIAGNOSTIC',JSON.stringify(await tv.evaluate(url=>{
    const a=window.__taleraTvTestNarratorAudio;
    return {connected:a?.isConnected,paused:a?.paused,hasSrc:a?.hasAttribute('src'),
     browserStillReportsOldCurrentSrc:a?.currentSrc===url,revoked:window.__taleraTvTestRevoked.has(url),
     nodeCount:document.querySelectorAll('#talera-f5-present-audio,#talera-f5-narrator-audio').length,bridgeClosed:window.__taleraTvTakeAudible(window)===null};
   },lastAudibleSource)));
   throw error;
  }
  console.log('TALERA_TV_DISCONNECT_NATIVE_AUDIO_RETIRED_SOURCE_REVOKED_PASS');
  assert.deepEqual(await phone.evaluate(async()=> (await window.TaleraMemories.list()).map(r=>r.id).sort()),[fixtures.id,fixtures.other,fixtures.videoId,fixtures.narratedId].sort());
  assert.equal(await tv.evaluate(async()=> (await indexedDB.databases()).length),0,'Receiver has no persistent library');
  console.log('TALERA_TV_ACTUAL_BROWSER_PASS',{samePackage:true,qrDecoded:true,bothApprovals:true,activeMemoryOnly:true,nativeBlob:true,disconnected:true,realDevicesAccepted:false});
 }finally{await owner.close();await receiver.close()}
}

