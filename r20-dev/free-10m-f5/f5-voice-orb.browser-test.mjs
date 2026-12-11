// Real browser acceptance against the SAME existing authenticated TALERA worker.
// Test signal is generated only in the disposable browser test context.
import assert from 'node:assert/strict';
async function assertRecorderActions(page,state){
  await page.waitForFunction(state=>{
    const p=document.getElementById('taleraV61RecControls'),back=document.getElementById('taleraV61RecBack');
    const start=document.getElementById('taleraV61RecStart'),done=document.getElementById('taleraV61RecClose');
    if(!p||p.dataset.recorderAction!==state||!back||!start||!done)return false;
    const r=back.getBoundingClientRect(),top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return r.width>=44&&r.height>=44&&r.top>=0&&r.bottom<=innerHeight&&top===back&&
      !!back.getAttribute('aria-label')&&!back.disabled&&
      getComputedStyle(start).backgroundColor===(state==='idle'?'rgb(7, 26, 61)':'rgb(255, 255, 255)')&&
      getComputedStyle(done).backgroundColor===(state==='idle'?'rgb(255, 255, 255)':'rgb(7, 26, 61)');
  },state,{timeout:10000});
}
async function assertVoiceCardNoOverlap(page){
  const result=await page.locator('#speak').evaluate(el=>{
    const range=document.createRange();range.selectNodeContents(el);
    const text=range.getBoundingClientRect(),button=el.getBoundingClientRect();
    const icon=getComputedStyle(el,'::before');
    return {textLeft:text.left,iconRight:button.left+parseFloat(icon.left)+parseFloat(icon.width),
      padding:parseFloat(getComputedStyle(el).paddingLeft),textWidth:text.width};
  });
  assert.ok(result.textWidth>0&&result.padding>=37&&result.textLeft-result.iconRight>=8,'Voice action icon must never cover the rendered label '+JSON.stringify(result));
}
// Test the real generated layouts, including the actual moving recorder/share controls.
async function assertVoiceOrbLayout(page,selector,controlId,{recording=false}={}){
  await page.waitForFunction(({selector,controlId,recording})=>{
    const root=document.querySelector(selector),control=document.getElementById(controlId);
    const t=root?.querySelector('.talera-voice-orb-timing');
    const graphic=root?.querySelector('.talera-voice-orb-symbol');
    if(!root||!control||!t||!graphic)return false;
    const r=root.getBoundingClientRect(),c=control.getBoundingClientRect(),b=t.getBoundingClientRect(),g=graphic.getBoundingClientRect();
    if(c.width<=0||c.height<=0||getComputedStyle(control).visibility==='hidden')return false;
    if(!b.width||!b.height||!g.width||!g.height)return false;
    // Bounds are actual CSS pixels; tolerate subpixel rounding, not overlap.
    return b.bottom+12<=c.top&&b.left>=r.left+20&&b.right<=r.right-20&&
      g.top>=r.top&&g.bottom<=b.top-4&&b.width>=Math.min(540,r.width-48)-2&&
      (recording?getComputedStyle(root.querySelector('progress')).display==='none':getComputedStyle(root.querySelector('progress')).display!=='none');
  },{selector,controlId,recording},{timeout:12000});
  const layout=await page.locator(selector).evaluate(root=>({
    rings:root.querySelectorAll('.talera-voice-orb-ring').length,
    bars:root.querySelectorAll('.talera-voice-orb-bar').length,
    background:getComputedStyle(root).backgroundImage,
    core:getComputedStyle(root.querySelector('.talera-voice-orb-core')).backgroundImage,
    wave:Array.from(root.querySelectorAll('.talera-voice-orb-bar')).map(n=>getComputedStyle(n).backgroundColor)
  }));
  assert.equal(layout.rings,3);assert.equal(layout.bars,10);
  assert.match(layout.background,/rgb\(16, 31, 53\)/);
  assert.match(layout.core,/radial-gradient/);
  assert.ok(layout.wave.every(color=>color==='rgb(247, 252, 255)'));
}
export async function verifyVoiceOrb(browser,accountContext,origin,gate){
  const ctx=await browser.newContext({
    viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'nl-NL',
    extraHTTPHeaders:{'x-talera-f5-key':gate}
  });
  try{
    await ctx.addCookies(await accountContext.cookies(origin));
    const page=await ctx.newPage();
    await page.addInitScript(()=>{
      // Real native MediaRecorder input; no mocked recorder, storage or player.
      const nativeNow=performance.now.bind(performance);
      let offset=0;
      Object.defineProperty(performance,'now',{value:()=>nativeNow()+offset});
      window.__orbTestClock=n=>{offset=n};
      navigator.mediaDevices.getUserMedia=async constraints=>{
        if(!constraints.audio)throw Error('Synthetic voice fixture only');
        const context=new AudioContext();
        await context.resume();
        const oscillator=context.createOscillator(),gain=context.createGain();
        oscillator.frequency.value=330;gain.gain.value=.45;
        const output=context.createMediaStreamDestination();
        oscillator.connect(gain);gain.connect(output);oscillator.start();
        window.__orbTestTone=value=>{gain.gain.value=value};
        return output.stream;
      };
    });
    await page.goto(origin+'/tell',{waitUntil:'domcontentloaded'});
    await page.locator('#without').click({timeout:20000});
    await page.locator('#frame .talera-voice-orb').waitFor({timeout:10000});
    assert.equal(await page.evaluate(()=>typeof window.__orbTestTone),'undefined','Idle orb must not request microphone');
    await assertRecorderActions(page,'idle');
    await page.locator('#taleraV61RecBack').click();
    await page.locator('#taleraV61RecControls').waitFor({state:'detached'});
    assert.ok(await page.locator('#speak').isVisible(),'Back returns to same memory editor without recording');
    await page.locator('#speak').click();
    await page.locator('#taleraV61RecStart').click();
    const orb=page.locator('#frame .talera-voice-orb');
    await orb.waitFor({timeout:10000});
    await page.waitForFunction(()=>Number(document.querySelector('#frame .talera-voice-orb')?.dataset.level||0)>.06,null,{timeout:12000});
    await assertRecorderActions(page,'recording');
    assert.match(await orb.innerText(),/5 minuten/);
    const live=await orb.evaluate(el=>({level:Number(el.dataset.level),scale:Number(el.querySelector('.talera-voice-orb-core').style.transform.match(/scale\(([^)]+)/)[1])}));
    assert.ok(Math.abs(live.scale-(1+live.level*.045*1.25))<.0011,'Only live visual energy increases exactly 25% '+JSON.stringify(live));
    await assertVoiceOrbLayout(page,'#frame .talera-voice-orb','taleraV61RecControls',{recording:true});
    await page.waitForTimeout(1200);
    // Simulate elapsed time only to verify the original count-up clock has
    // no 5 minute auto-stop. Restore the clock before writing original bytes.
    await page.evaluate(()=>window.__orbTestClock(301000));
    await page.waitForFunction(()=>/^05:/.test(document.getElementById('taleraV61RecClock')?.textContent||''));
    assert.equal(await page.locator('#taleraV61RecStart').isEnabled(),true);
    await page.evaluate(()=>{window.__orbTestClock(0);window.__orbTestTone(0)});
    await page.waitForFunction(()=>Number(document.querySelector('#frame .talera-voice-orb')?.dataset.level||0)<.005,null,{timeout:10000});
    await page.waitForTimeout(1000);
    await page.evaluate(()=>window.__orbTestTone(.45));
    await page.waitForFunction(()=>Number(document.querySelector('#frame .talera-voice-orb')?.dataset.level||0)>.06);
    await page.waitForTimeout(1000);
    await page.locator('#taleraV61RecStart').click();
    await page.locator('#taleraV61RecPlay').waitFor({timeout:15000});
    await page.locator('#taleraV61RecStart').waitFor({state:'visible'});
    await assertRecorderActions(page,'ready');
    await page.locator('#taleraV61RecPlay').click();
    await page.waitForFunction(()=>Number(document.querySelector('#frame .talera-voice-orb')?.dataset.level||0)>.02,null,{timeout:10000});
    assert.ok(await orb.locator('progress').isVisible());
    await assertVoiceOrbLayout(page,'#frame .talera-voice-orb','taleraV61RecControls');
    await page.locator('#taleraV61RecPlay').click();
    await page.waitForFunction(()=>document.querySelector('#frame .talera-voice-orb')?.dataset.level==='0.000');
    await page.locator('#taleraV61RecClose').click();
    assert.equal(await orb.count(),0);
    await assertVoiceCardNoOverlap(page);
    const draft=await page.evaluate(async()=>{
      const d=await window.TaleraMemories.draftReadPayload('talera-v4-work:manifest','talera-v4-work:');
      const g=d.catalog.find(x=>x.voice&&x.media.length===0),file=d.originals.find(([key])=>key===g?.voice)?.[1];
      if(!g||!(file instanceof Blob))throw Error('Voice-only original not saved in private draft');
      const hash=async blob=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))).map(x=>x.toString(16).padStart(2,'0')).join('');
      return {hash:await hash(file),size:file.size,cues:g.voiceCues||[],wave:g.voiceWave||[]};
    });
    assert.ok(draft.size>0);assert.deepEqual(draft.cues,[]);assert.deepEqual(draft.wave,[]);
    await page.locator('#publish').click();
    await page.waitForURL(url=>url.pathname==='/mijn-leven'&&url.searchParams.has('published'),{timeout:25000});
    const id=new URL(page.url()).searchParams.get('published');
    await page.goto(origin+'/present?memory='+encodeURIComponent(id),{waitUntil:'domcontentloaded'});
    await page.waitForFunction(id=>{
      const m=window.__taleraTimelineRuntime?.currentMemory?.();
      return m?.storyId===id&&!m._photoLoading&&m._zeroFrames?.length===0;
    },id,{timeout:25000});
    const presented=page.locator('#photoStage .talera-voice-orb');
    await presented.waitFor({timeout:15000});
    await page.waitForFunction(()=>Number(document.querySelector('#photoStage .talera-voice-orb')?.dataset.level||0)>.02,null,{timeout:15000});
    await page.waitForFunction(()=>Number(document.querySelector('#photoStage .talera-voice-orb progress')?.value||0)>0);
    const readback=await page.evaluate(async id=>{
      const row=await window.TaleraMemories.get(id),item=row.items[0],original=await window.TaleraMemories.blob(item.key);
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await original.arrayBuffer()))).map(x=>x.toString(16).padStart(2,'0')).join('');
      const audio=document.getElementById('talera-f5-narrator-audio');
      return {kinds:row.items.map(x=>x.kind),key:item.key,hash,size:original.size,cues:row.narrationCues||[],
        shared:audio===document.querySelector('.talera-independent-narrator-layer audio'),count:document.querySelectorAll('#talera-f5-narrator-audio').length};
    },id);
    assert.deepEqual(readback.kinds,['audio']);assert.deepEqual(readback.cues,[]);
    assert.equal(readback.hash,draft.hash);assert.equal(readback.size,draft.size);
    assert.ok(readback.shared);assert.equal(readback.count,1);
    await page.evaluate(()=>document.getElementById('talera-f5-narrator-audio').pause());
    await page.waitForFunction(()=>document.querySelector('#photoStage .talera-voice-orb')?.dataset.level==='0.000');
    // Reflow the SAME presentation while its native audio is paused. The bar
    // must follow the actual dock even when there is no audio animation tick.
    for(const viewport of [{width:390,height:844},{width:320,height:568},{width:430,height:932},{width:1280,height:800}]){
      await page.setViewportSize(viewport);
      await assertVoiceOrbLayout(page,'#photoStage .talera-voice-orb','talera-clean-social');
    }
    await page.setViewportSize({width:390,height:844});
    console.log('TALERA_VOICE_ORB_BLUE_SYMBOL_AND_SHARE_DOCK_GEOMETRY_PASS',JSON.stringify({recording:true,preview:true,pausedPresentation:true,widths:[390,320,430,1280]}));
    // Real stored neighbour, no fictitious app or media. Exercise the existing
    // moving wheel BEFORE selecting the voice memory, from both directions.
    const neighbours=await page.evaluate(async id=>{
      const row=await window.TaleraMemories.get(id);
      const canvas=document.createElement('canvas');canvas.width=64;canvas.height=96;
      canvas.getContext('2d').fillStyle='#c46337';canvas.getContext('2d').fillRect(0,0,64,96);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      const day=new Date(row.date+'T12:00:00Z');
      const out=[];
      for(const offset of [-2,-1]){
        const date=new Date(day.getTime()+offset*86400000).toISOString().slice(0,10);
        const saved=await window.TaleraMemories.save({title:'Synthetic voice swipe photo '+offset,date,text:''},
          [new File([blob],'voice-swipe.png',{type:'image/png'})]);
        out.push(saved.id);
      }
      return out;
    },id);
    await page.goto(origin+'/present?memory='+encodeURIComponent(neighbours[1]),{waitUntil:'domcontentloaded'});
    await page.waitForFunction(id=>window.__taleraTimelineRuntime?.currentMemory?.()?.storyId===id&&
      !window.__taleraTimelineRuntime.currentMemory()._photoLoading,neighbours[1],{timeout:20000});
    const indexDirection=await page.evaluate(({voiceId,photoId})=>{
      const list=window.__taleraPhotoBook.list();
      return list.findIndex(m=>m.storyId===voiceId)-list.findIndex(m=>m.storyId===photoId);
    },{voiceId:id,photoId:neighbours[1]});
    assert.equal(Math.abs(indexDirection),1,'Voice-only fixture must be the actual immediate neighbour');
    const sample=()=>page.evaluate(voiceId=>{
      const voice=window.__taleraPhotoBook.list().find(m=>m.storyId===voiceId);
      const tile=[...document.querySelectorAll('.talera-wheel-page')].find(el=>el.dataset.owner===String(voice.id));
      const preview=tile?.querySelector('.talera-voice-orb-preview'),rect=preview?.getBoundingClientRect(),stage=document.getElementById('photoStage').getBoundingClientRect();
      return {visible:!!preview&&getComputedStyle(preview).visibility==='visible'&&rect.right>stage.left&&rect.left<stage.right,
        rings:preview?.querySelectorAll('.talera-voice-orb-ring').length,bars:preview?.querySelectorAll('.talera-voice-orb-bar').length,
        blue:preview&&getComputedStyle(preview).backgroundImage.includes('rgb(16, 31, 53)'),
        level:preview?.dataset.level,voices:document.querySelectorAll('.talera-independent-narrator-layer audio').length};
    },id);
    const drag=async direction=>{
      const b=await page.locator('#memoryStoryScroll').boundingBox();
      const x=b.x+b.width*(direction>0?.82:.18),y=b.y+b.height*.42;
      await page.mouse.move(x,y);await page.mouse.down();
      await page.mouse.move(x-direction*b.width*.47,y,{steps:8});
      await page.waitForFunction(()=>window.__taleraIntegratedBand?.getState()?.drag&&window.__taleraIntegratedBand.getState().active);
    };
    await drag(indexDirection);
    const entering=await sample();
    const pixels=await page.screenshot();
    const rgb=await page.evaluate(async({png,dir})=>{
      const img=new Image();img.src='data:image/png;base64,'+png;await img.decode();
      const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
      const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
      const stage=document.getElementById('photoStage').getBoundingClientRect();
      const x=Math.floor((stage.left+stage.width*(dir>0?.92:.08))*img.width/innerWidth);
      const y=Math.floor((stage.top+stage.height*.62)*img.height/innerHeight);
      return [...ctx.getImageData(x,y,1,1).data];
    },{png:pixels.toString('base64'),dir:indexDirection});
    assert.ok(rgb[2]>rgb[0]+12&&rgb[0]<100,'Actual incoming rendered pixel must be dark blue instead of white '+rgb);
    // Slow release selects the adjacent story, rather than momentum-skipping it.
    await page.waitForTimeout(400);await page.mouse.up();
    await page.waitForFunction(id=>window.__taleraTimelineRuntime?.currentMemory?.()?.storyId===id&&
      !window.__taleraIntegratedBand?.getState()?.active,id,{timeout:15000});
    await page.locator('#photoStage .talera-voice-orb').waitFor({timeout:10000});
    await drag(-indexDirection);
    const outgoing=await sample();
    await page.waitForTimeout(400);await page.mouse.up();
    await page.waitForFunction(id=>window.__taleraTimelineRuntime?.currentMemory?.()?.storyId===id&&
      !window.__taleraIntegratedBand?.getState()?.active,neighbours[1],{timeout:15000});
    const proof={entering,outgoing};
    for(const view of Object.values(proof)){
      assert.ok(view.visible&&view.blue&&view.rings===3&&view.bars===10&&view.level==='0.000',
        'Incoming/outgoing voice tile must have the original static blue visual '+JSON.stringify(proof));
    }
    assert.equal(entering.voices,0,'The incoming still must not create a player or start audio');
    console.log('TALERA_VOICE_ORB_SWIPE_STATIC_PREVIEW_PASS',JSON.stringify(proof));
    await page.goto(origin+'/tell?edit='+encodeURIComponent(id),{waitUntil:'domcontentloaded'});
    await page.locator('#speak').waitFor({timeout:15000});
    await page.locator('#speak').click();
    await page.locator('#taleraV61RecPlay').click({timeout:10000});
    await page.locator('#frame .talera-voice-orb').waitFor({timeout:10000});
    const reopened=await page.evaluate(async id=>(await window.TaleraMemories.get(id)).items.map(x=>x.key),id);
    assert.deepEqual(reopened,[readback.key]);
    console.log('TALERA_VOICE_ORB_BROWSER_CAPTURE_SAVE_REOPEN_SHARED_AUDIO_PASS',JSON.stringify({
      existingEditor:true,realNativeMediaRecorder:true,voiceOnlyOriginalBytes:true,
      noFakePhotoOrCue:true,simulatedFiveMinutesNoCutoff:true,physicalIphoneAccepted:false
    }));
    // Exercise the user's actual photo-and-voice route. Done and Back use
    // the native recorder stop/save path, not a separate save or dialog.
    await page.goto(origin+'/tell',{waitUntil:'domcontentloaded'});
    const images=await page.evaluate(()=>Array.from({length:5},(_,i)=>{
      const c=document.createElement('canvas');c.width=80;c.height=80;
      const draw=c.getContext('2d');draw.fillStyle='rgb('+String(i*40+7)+',120,180)';
      draw.fillRect(0,0,80,80);return c.toDataURL('image/png').split(',')[1];
    }));
    await page.locator('#photoInput').setInputFiles(images.map((image,i)=>({name:'rec-action-'+i+'.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')})));
    const snapshot=(target=page,groupId=null)=>target.evaluate(async groupId=>{
      const d=await window.TaleraMemories.draftReadPayload('talera-v4-work:manifest','talera-v4-work:');
      const g=d.catalog.find(g=>groupId?g.id===groupId:g.media.length===5);
      if(!g)return null;
      const original=key=>d.originals.find(([k])=>k===key)?.[1];
      const digest=async key=>{const b=original(key);if(!(b instanceof Blob))throw Error('Missing original');return [...new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('')};
      return {id:g.id,media:g.media,photos:await Promise.all(g.media.map(digest)),voice:g.voice||null,voiceHash:g.voice?await digest(g.voice):null,voiceCues:g.voiceCues||[],voiceDurationMs:g.voiceDurationMs||0,voiceWave:g.voiceWave||[]};
    },groupId);
    // waitForFunction treats a Promise itself as truthy in some browser
    // runners. Poll the real asynchronous IndexedDB result on the test side,
    // and assert the exact original bytes only after import commits.
    let before=null;
    const deadline=Date.now()+15000;
    while(Date.now()<deadline){
      before=await snapshot();
      if(before)break;
      await page.waitForTimeout(100);
    }
    assert.ok(before&&!before.voice,'Five imported originals must exist in the persisted draft before recording');
    const open=page.locator('[data-open="'+before.id+'"]');
    if(await open.count())await open.click();
    await page.waitForFunction(()=>document.querySelectorAll('.talera-work-tiles .talera-v9-remove-media').length===5,null,{timeout:25000});
    await page.locator('#speak').click();
    await assertRecorderActions(page,'idle');
    await page.locator('#taleraV61RecStart').click();await assertRecorderActions(page,'recording');
    await page.waitForTimeout(1400);
    await page.locator('#taleraV61RecClose').click();
    await page.locator('#taleraV61RecControls').waitFor({state:'detached',timeout:20000});
    const after=await snapshot();
    assert.equal(after.id,before.id);assert.deepEqual(after.media,before.media);assert.deepEqual(after.photos,before.photos);
    assert.ok(after.voice&&after.voiceHash,'Done must finish native recording and save original audio before closing');
    for(const viewport of [{width:320,height:568},{width:390,height:844},{width:430,height:932}]){
      await page.setViewportSize(viewport);await assertVoiceCardNoOverlap(page);
    }
    await page.locator('#speak').click();await assertRecorderActions(page,'idle');
    await page.locator('#taleraV61RecBack').click();
    await page.locator('#taleraV61RecControls').waitFor({state:'detached'});
    assert.deepEqual(await snapshot(),after,'Idle Back does not change the saved original recording or photos');
    await page.locator('#speak').click();await page.locator('#taleraV61RecStart').click();
    await assertRecorderActions(page,'recording');await page.waitForTimeout(1400);
    await page.locator('#taleraV61RecBack').click();
    await page.locator('#taleraV61RecControls').waitFor({state:'detached',timeout:20000});
    const backSaved=await snapshot();
    assert.equal(backSaved.id,before.id);assert.deepEqual(backSaved.media,before.media);assert.deepEqual(backSaved.photos,before.photos);
    assert.ok(backSaved.voice&&backSaved.voice!==after.voice&&backSaved.voiceHash,'Back in active capture saves before returning');
    console.log('TALERA_RECORDER_PRIMARY_ACTION_BACK_AND_VOICE_CARD_PASS',JSON.stringify({voiceOnly:true,fivePhotoMemory:true,back:true,directDone:true,explicitStop:true,originalMediaIdsAndBytes:true,viewports:[320,390,430],physicalIphoneAccepted:false}));
    // A browser tab closed during a new recording is an abrupt interruption,
    // not the approved Done/Back action. Reopen the same authenticated
    // origin in the same browser storage context, without clearing IndexedDB.
    // This is a browser-level surrogate, NOT a real iPhone call/lock test.
    const beforeInterruption=await snapshot();
    assert.deepEqual(beforeInterruption,backSaved);
    await page.locator('#speak').click();
    await page.locator('#taleraV61RecStart').click();
    await assertRecorderActions(page,'recording');
    await page.waitForTimeout(1400);
    assert.deepEqual(await snapshot(),beforeInterruption,'Unfinished capture must not replace a committed draft');
    await page.close({runBeforeUnload:false});
    const recoveredPage=await ctx.newPage();
    await recoveredPage.goto(origin+'/tell',{waitUntil:'domcontentloaded'});
    await recoveredPage.waitForFunction(id=>typeof window.TaleraMemories?.draftReadPayload==='function'&&
      (Array.from(document.querySelectorAll('[data-open]')).some(el=>el.getAttribute('data-open')===id)||
       document.querySelectorAll('.talera-work-tiles .talera-v9-remove-media').length===5),beforeInterruption.id,{timeout:25000});
    assert.deepEqual(await snapshot(recoveredPage),beforeInterruption,
      'Abrupt close and reopen must preserve the last saved audio, cues, photo IDs and original bytes');
    const recoverOpen=recoveredPage.locator('[data-open="'+beforeInterruption.id+'"]');
    if(await recoverOpen.isVisible())await recoverOpen.click();
    await recoveredPage.waitForFunction(()=>document.querySelectorAll('.talera-work-tiles .talera-v9-remove-media').length===5,null,{timeout:25000});
    assert.ok(await recoveredPage.locator('#speak').isVisible(),'Reopened committed draft remains editable');
    console.log('TALERA_ABRUPT_CAPTURE_CLOSE_DRAFT_READBACK_PASS',JSON.stringify({sameOrigin:true,sameStorageContext:true,
      originalPhotoIdsAndBytes:true,priorVoiceIdAndBytes:true,priorCuesAndDuration:true,unfinishedReplacementNeverCommitted:true,
      physicalIphoneAccepted:false}));
    // Force a deterministic interruption during the real picker copy, before
    // encodeInline returns and the atomic IndexedDB draft write starts.
    // The test pauses a genuine native chunk read; the APP and store are not
    // replaced, and no artificial save completion or quota response is used.
    const pendingPhoto=await recoveredPage.evaluate(async()=>{
      const c=document.createElement('canvas');c.width=96;c.height=96;
      const draw=c.getContext('2d');draw.fillStyle='#f03a8b';draw.fillRect(0,0,96,96);
      draw.fillStyle='#18a58d';draw.fillRect(15,7,29,50);
      const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
      const bytes=await blob.arrayBuffer();
      const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
      return {bytes:[...new Uint8Array(bytes)],hash};
    });
    const interruptedName='talera-abrupt-copy-fixture.png';
    await recoveredPage.evaluate(name=>{
      const slice=Blob.prototype.slice;
      Blob.prototype.slice=function(...args){
        const part=slice.apply(this,args);
        if(this instanceof File&&this.name===name&&String(new Error().stack||'').includes('encodeInline')){
          const nativeRead=part.arrayBuffer.bind(part);
          Object.defineProperty(part,'arrayBuffer',{value:async()=>{
            const bytes=await nativeRead();
            window.__taleraInterruptedCopy={size:bytes.byteLength,actualNativeRead:true};
            return new Promise(()=>{}); // Only this test page is interrupted.
          }});
        }
        return part;
      };
    },interruptedName);
    const input={name:interruptedName,mimeType:'image/png',buffer:Buffer.from(pendingPhoto.bytes)};
    await recoveredPage.locator('#taleraV9AddMediaInput').setInputFiles(input);
    await recoveredPage.waitForFunction(()=>{
      const progress=document.querySelector('.talera-batch-progress [role="progressbar"]');
      return window.__taleraInterruptedCopy?.actualNativeRead&&progress&&
        Number(progress.getAttribute('aria-valuenow'))<100;
    },null,{timeout:20000});
    assert.equal(await recoveredPage.evaluate(()=>window.__taleraInterruptedCopy.size),pendingPhoto.bytes.length);
    assert.deepEqual(await snapshot(recoveredPage,beforeInterruption.id),beforeInterruption,
      'Interrupted import must not publish a partial draft before the atomic commit');
    await recoveredPage.close({runBeforeUnload:false});
    const retriedPage=await ctx.newPage();
    await retriedPage.goto(origin+'/tell',{waitUntil:'domcontentloaded'});
    await retriedPage.waitForFunction(id=>typeof window.TaleraMemories?.draftReadPayload==='function'&&
      (Array.from(document.querySelectorAll('[data-open]')).some(el=>el.getAttribute('data-open')===id)||
       document.querySelectorAll('.talera-work-tiles .talera-v9-remove-media').length===5),beforeInterruption.id,{timeout:25000});
    assert.deepEqual(await snapshot(retriedPage,beforeInterruption.id),beforeInterruption,
      'Reopening after interrupted native copy must retain the prior complete draft');
    const retryOpen=retriedPage.locator('[data-open="'+beforeInterruption.id+'"]');
    if(await retryOpen.isVisible())await retryOpen.click();
    await retriedPage.waitForFunction(()=>document.querySelectorAll('.talera-work-tiles .talera-v9-remove-media').length===5,null,{timeout:25000});
    await retriedPage.locator('#taleraV9AddMediaInput').setInputFiles(input);
    let appended=null;
    const retryDeadline=Date.now()+25000;
    while(Date.now()<retryDeadline){
      appended=await snapshot(retriedPage,beforeInterruption.id);
      if(appended?.media.length===6)break;
      await retriedPage.waitForTimeout(100);
    }
    await retriedPage.locator('.talera-batch-progress').waitFor({state:'detached',timeout:25000});
    assert.equal(appended?.media.length,6,'Selecting the interrupted original again commits once');
    assert.deepEqual(appended.media.slice(0,5),beforeInterruption.media);
    assert.deepEqual(appended.photos.slice(0,5),beforeInterruption.photos);
    assert.ok(!beforeInterruption.media.includes(appended.media[5]));
    assert.equal(appended.photos[5],pendingPhoto.hash);
    for(const field of ['id','voice','voiceHash','voiceCues','voiceDurationMs','voiceWave'])
      assert.deepEqual(appended[field],beforeInterruption[field],field+' must survive interrupted copy and retry');
    console.log('TALERA_ABRUPT_PICKER_COPY_CLOSE_AND_RESELECT_PASS',JSON.stringify({
      realPicker:true,realNativeChunkRead:true,closedBeforeCommit:true,sameOrigin:true,oldMediaAndVoiceExact:true,
      newOriginalExact:true,newMediaIdOnce:true,physicalIphoneAccepted:false}));
  }finally{await ctx.close()}
}
