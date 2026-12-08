// Exercise the actual existing authenticated editor and presentation, in the
// existing regression runner's disposable Chromium or WebKit context.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';

const syntheticBlueVideo=()=>execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-nostdin',
   '-f','lavfi','-i','color=c=blue:s=128x96:r=12','-t','1.2','-c:v','libx264',
   '-preset','ultrafast','-pix_fmt','yuv420p','-movflags','frag_keyframe+empty_moov',
   '-f','mp4','pipe:1'],{timeout:20000}).toString('base64');

export async function verifyEditReturn({browser,origin,gate,sid,mobileDevice,nativeCoverOnly=false}){
 const ctx=await browser.newContext({...mobileDevice,serviceWorkers:'block',
   extraHTTPHeaders:{'x-talera-f5-key':gate}});
 try{
  await ctx.addCookies([{name:'talera_sid',value:sid,domain:'127.0.0.1',path:'/',
    secure:false,httpOnly:true,sameSite:'Lax'}]);
  const page=await ctx.newPage(),errors=[];
  const scriptPolicyViolations=[];
  await page.exposeFunction('reportEditorScriptPolicyViolation',directive=>scriptPolicyViolations.push(directive));
  await page.addInitScript(()=>{
   if(!['/present','/tell'].includes(location.pathname))return;
   document.addEventListener('securitypolicyviolation',event=>{
    if(event.effectiveDirective.startsWith('script-src')){
     window.reportEditorScriptPolicyViolation(location.pathname+' '+event.effectiveDirective);
    }
   });
  });
  let retirementWarnings=0;
  page.on('console',message=>{if(message.text().startsWith('TALERA_DRAFT_RETIREMENT_RETRY'))retirementWarnings++;});
  page.on('pageerror',e=>errors.push({message:e.message,route:page.url(),stack:e.stack||''}));
  const eye=page.locator('#talera-f5-edit-return-eye'),pencil=page.locator('#talera-v5-editor-pencil');
  const go=async pathname=>{
   const res=await page.goto(origin+pathname,{waitUntil:'domcontentloaded'});
   assert.equal(res.status(),200,'Actual authenticated route '+pathname);
   await page.waitForFunction(()=>!!window.TaleraMemories?.get);
  };
  // Playwright's waitForFunction polls a truthy value, not the resolved
  // result of an asynchronous IndexedDB predicate. Poll explicitly so a
  // pending promise or a navigation cannot be mistaken for a successful save.
  const pollDb=async(fn,arg,limit,label)=>{
   const until=Date.now()+limit;
   while(Date.now()<until){
    try{if(await page.evaluate(fn,arg)===true)return;}
    catch(e){if(!/Execution context was destroyed|Cannot find context|navigation/i.test(e.message))throw e;}
    await page.waitForTimeout(150);
   }
   throw Error(label);
  };
  // IndexedDB completion precedes the product's own normal Save redirect.
  // Never start another test navigation while that redirect is outstanding.
  const waitForPublished=async id=>{
   await page.waitForURL(url=>url.origin===new URL(origin).origin&&url.pathname==='/mijn-leven'&&
    (id?url.searchParams.get('published')===id:!!url.searchParams.get('published')),{waitUntil:'domcontentloaded',timeout:20000});
   await page.waitForFunction(()=>!!window.TaleraMemories?.get);
   return new URL(page.url()).searchParams.get('published');
  };
  if(nativeCoverOnly){
   await go('/tell');
   await exerciseNativeCoverBatch(syntheticBlueVideo());
   assert.deepEqual(errors,[],'No actual script errors in focused native-cover regression');
   return;
  }
  // Do not let a locator click/scroll rescue an off-screen button. Check
  // original element, layout, real hit target and actual screenshot pixels.
  const assertEditorDock=async({ready=true}={})=>{
   await page.waitForFunction(ready=>{
    const b=document.getElementById('publish'),dock=b?.closest('.talera-r16-toolbar'),work=dock?.parentElement,content=work?.querySelector(':scope > .talera-memory-scroll');
    if(!b||!dock||!content||!work.classList.contains('talera-memory-dock'))return false;
    const r=b.getBoundingClientRect(),v=window.visualViewport,top=v?.offsetTop||0,bottom=top+(v?.height||innerHeight),cs=getComputedStyle(dock),target=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    const dockRect=dock.getBoundingClientRect(),contentRect=content.getBoundingClientRect(),main=document.getElementById('main');
    // The old fixed-toolbar margin must not consume space with the in-flow dock.
    return Math.abs(dockRect.bottom-bottom)<=1&&Math.abs(contentRect.bottom-dockRect.top)<=1&&getComputedStyle(main).marginBottom==='0px'&&getComputedStyle(content).justifyContent==='space-between'&&document.querySelectorAll('#publish').length===1&&getComputedStyle(content).overflowY==='auto'&&!content.contains(b)&&!['fixed','sticky'].includes(cs.position)&&r.width>0&&r.height>=44&&r.top>=top&&r.bottom<=bottom+.5&&(b===target||b.contains(target))&&(!ready||!b.disabled);
   },ready,{timeout:12000});
   const box=await page.locator('#publish').boundingBox();
   const shot=await page.screenshot({type:'png',scale:'css'});
   const pixels=await page.evaluate(async ({image,box})=>{
    const img=new Image();img.src='data:image/png;base64,'+image;await img.decode();
    const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
    const pixel=ctx.getImageData(Math.floor(box.x+16),Math.floor(box.y+box.height/2),1,1).data;
    return Array.from(pixel);
   },{image:shot.toString('base64'),box});
   if(ready)assert.ok(pixels[0]<45&&pixels[1]<65&&pixels[2]<105,'Ready primary action not painted navy: '+JSON.stringify({box,pixels}));
  };
  const exercisePickerReturn=async()=>{
   const old=page.viewportSize();
   for(const viewport of [{width:320,height:568},{width:390,height:460},{width:430,height:932},old]){
    await page.setViewportSize(viewport);
    await page.evaluate(()=>{window.dispatchEvent(new Event('pageshow'));document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('focus'));document.querySelector('.talera-memory-first input[type=file]')?.dispatchEvent(new Event('cancel',{bubbles:true}))});
    await assertEditorDock();
    await page.evaluate(()=>{const c=document.querySelector('.talera-memory-scroll');c.scrollTop=c.scrollHeight});
    await assertEditorDock();
    for(const field of ['#title','#dateToggle','.talera-tags-toggle']){
     await page.locator(field).scrollIntoViewIfNeeded();
     await page.waitForFunction(selector=>{
      const input=document.querySelector(selector),scroll=document.querySelector('.talera-memory-scroll');
      if(!input||!scroll||!scroll.contains(input))return false;
      const r=input.getBoundingClientRect(),s=scroll.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      return r.height>=44&&r.top>=s.top-.5&&r.bottom<=s.bottom+.5&&(input===hit||input.contains(hit));
     },field,{timeout:5000});
     await assertEditorDock();
    }
   }
   await page.evaluate(()=>{document.querySelector('.talera-memory-scroll').scrollTop=0});
  };
  await go('/tell');
  assert.equal(await eye.count(),0,'No eye on ordinary editor entry');
  const ids=await page.evaluate(async()=>{
   const mem=window.TaleraMemories;
   const photos=await Promise.all(['red','blue','green','orange','purple','teal','yellow'].map(async(color,i)=>{
    const canvas=document.createElement('canvas');canvas.width=80;canvas.height=80;
    const draw=canvas.getContext('2d');draw.fillStyle=color;draw.fillRect(0,0,80,80);
    const blob=await new Promise(ok=>canvas.toBlob(ok,'image/png'));
    return new File([blob],'edit-return-'+i+'.png',{type:'image/png'});
   }));
   const a=await mem.save({title:'Edit return first',date:'2026-11-23',time:'12:00:00',text:'Original first',tags:['Familie','Eigen aangehecht']},photos.slice(0,6));
   const b=await mem.save({title:'Edit return second, same day',date:'2026-11-23',time:'13:00:00',text:'Original second'},photos.slice(6));
   return [a.id,b.id];
  });
  const read=()=>page.evaluate(async()=>{
   const mem=window.TaleraMemories,rows=await mem.list();
   const stories=await Promise.all(rows.map(async r=>({id:r.id,title:r.title,text:r.text,tags:r.tags??[],
    items:await Promise.all(r.items.map(async item=>({key:item.key,bytes:[...new Uint8Array(await (await mem.blob(item.key)).arrayBuffer())]}))),
    cues:r.narrationCues??null})));
   const memoryStore=document.getElementById('talera-memory-store-v1');
   const name=['/mijn-leven','/meldingen','/present'].includes(location.pathname)
    ? document.documentElement.dataset.taleraDatabase
    : location.pathname==='/tell'?memoryStore.dataset.taleraDatabase:memoryStore.textContent.match(/var DB_NAME='([^']+)'/)?.[1];
   if(!/^talera-free-local-[a-f0-9]{32}-v1$/.test(name||''))throw Error('Missing verified account database in browser fixture');
   const db=await new Promise((ok,bad)=>{const q=indexedDB.open(name,1);q.onsuccess=()=>ok(q.result);q.onerror=()=>bad(q.error)});
   try{
    const catalog=await new Promise((ok,bad)=>{const q=db.transaction('files','readonly').objectStore('files').get('talera-v4-work:manifest');q.onsuccess=()=>ok(q.result?.blob??[]);q.onerror=()=>bad(q.error)});
    return {stories:stories.sort((a,b)=>a.id.localeCompare(b.id)),catalog};
   }finally{db.close()}
  });
  const baseline=await read();
  const settleImages=async()=>{
   await page.waitForLoadState('load');
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('.talera-work-tiles img')).every(img=>img.complete),null,{timeout:10000});
  };
  const selected=async id=>{
   await page.waitForFunction(id=>{const m=window.__taleraTimelineRuntime?.currentMemory?.();return m?.storyId===id&&!m._photoLoading&&m._zeroFrames?.length>0},id,{timeout:20000});
   // Wait for the actual existing social read to finish before the next
   // scripted navigation. WebKit can report a cancelled fetch as a page
   // error while tearing down the old document, even with its catch in place.
   // Keep the strict errors=[] assertion and do not suppress any errors.
   await page.waitForFunction(id=>{
     const m=window.__taleraTimelineRuntime?.currentMemory?.();
     const state=window.__taleraCleanSocial?.social?.current();
     return m?.storyId===id&&state?.memoryId===String(m.id)&&['ready','error'].includes(state.status);
   },id,{timeout:20000});
  };
  for(const [i,id] of ids.entries()){
   await go('/present?memory='+encodeURIComponent(id));await selected(id);
   if(i===0){
    await page.evaluate(()=>{const m=window.__taleraTimelineRuntime.currentMemory();window.__taleraOrdinarySelectPhoto(m.id,1,true)});
    await page.waitForFunction(()=>window.__taleraTimelineRuntime?.currentMemory?.()?._photoIndex===1,null,{timeout:10000});
   }
   await pencil.waitFor({state:'visible'});
   const pos=await pencil.boundingBox();
   assert.ok(pos,'Existing pencil hit area');
   // Locator.click may scroll/settle a mobile viewport first. The user
   // touches the actual hit area at pointerdown, not the earlier rect.
   await pencil.evaluate(el=>el.addEventListener('pointerdown',()=>{
    const r=el.getBoundingClientRect();
    sessionStorage.setItem('talera-ci-pencil-hit-rect',JSON.stringify({x:r.x,y:r.y,width:r.width,height:r.height}));
   },{once:true,capture:true,passive:true}));
   const dialogs=[];
   const handle=d=>{dialogs.push(d.type());return d.dismiss()};
   page.on('dialog',handle);
   await pencil.click();
   await page.waitForURL('**/tell?edit='+encodeURIComponent(id));
   try{await eye.waitFor({state:'visible',timeout:20000})}
   catch(e){
    console.error('TALERA_EDIT_RETURN_BOOT_DIAGNOSTIC',JSON.stringify({errors,
      banner:await page.locator('#error').first().textContent({timeout:1500}).catch(()=>null),
      library:await page.evaluate(()=>typeof window.TaleraMemories?.draftReadPayload).catch(()=>null)}));
    throw e;
   }
   const back=page.locator('#app header.top #back'),dots=page.locator('#app .talera-editor-memory-options-toggle');
   await back.waitFor({state:'visible'});await dots.waitFor({state:'visible'});
   // Check the actual header controls, not CSS inputs or a simulated layout.
   // The eye's visible icon must align with the back arrow's row and the
   // existing deletion menu's column while keeping its own touch target.
   await page.waitForFunction(()=>{
    const e=document.getElementById('talera-f5-edit-return-eye'),b=document.querySelector('#app header.top #back'),d=document.querySelector('#app .talera-editor-memory-options-toggle');
    if(!e||!b||!d)return false;
    const er=e.getBoundingClientRect(),br=b.getBoundingClientRect(),dr=d.getBoundingClientRect();
    return Math.abs(er.x+er.width/2-dr.x-dr.width/2)<=2&&Math.abs(er.y+er.height/2-br.y-br.height/2)<=2&&er.bottom<=dr.top;
   },null,{timeout:5000});
   const box=await eye.boundingBox(),backBox=await back.boundingBox(),dotsBox=await dots.boundingBox();
   const geometry=await page.evaluate(()=>{
    const hit=JSON.parse(sessionStorage.getItem('talera-ci-pencil-hit-rect')||'null');sessionStorage.removeItem('talera-ci-pencil-hit-rect');
    const button=document.getElementById('talera-f5-edit-return-eye'),style=getComputedStyle(button);
    const key=Object.keys(sessionStorage).find(k=>k.startsWith('talera-free-edit-return-'));
    return {hit,context:key?JSON.parse(sessionStorage.getItem(key)):null,background:style.backgroundColor,border:style.borderTopWidth,shadow:style.boxShadow,color:style.color,dotsColor:getComputedStyle(document.querySelector('.talera-editor-memory-options-toggle')).color};
   });
   assert.ok(geometry.hit,'Actual trusted pointer-down position missing');
   assert.equal(geometry.context.id,id,'Same exact captured memory ID');
   assert.ok(Math.abs(box.x+box.width/2-(dotsBox.x+dotsBox.width/2))<=2,'Eye must be centered over dots: '+JSON.stringify({box,dotsBox}));
   assert.ok(Math.abs(box.y+box.height/2-(backBox.y+backBox.height/2))<=2,'Eye must align with back-arrow row: '+JSON.stringify({box,backBox}));
   assert.ok(box.y+box.height<=dotsBox.y,'Eye must be above and not cover options');
   assert.ok(Math.abs(box.width-45)<=1&&Math.abs(box.height-45)<=1,'Accessible eye target');
   assert.equal(geometry.background,'rgba(0, 0, 0, 0)','Eye inherits white screen background');
   assert.equal(geometry.border,'0px','No circle outline');
   assert.equal(geometry.shadow,'none','No shadow');
   assert.equal(geometry.color,geometry.dotsColor,'Same icon color as options');
   // Inspect ACTUAL painted glyph pixels instead of merely comparing
   // clickable rectangles. A grid text node displaced the chevron despite
   // passing the earlier rectangle-only test. No screenshot leaves this
   // disposable synthetic browser context; report only measured geometry.
   const screenshot=await page.screenshot({scale:'css'});
   const glyphs=await page.evaluate(async({data,backBox,box})=>{
    const image=new Image();image.src='data:image/png;base64,'+data;await image.decode();
    const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
    const c=canvas.getContext('2d');c.drawImage(image,0,0);
    const rgba=c.getImageData(0,0,canvas.width,canvas.height).data;
    const measure=rect=>{
     let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity,count=0;
     for(let y=Math.max(0,Math.floor(rect.y));y<Math.min(canvas.height,Math.ceil(rect.y+rect.height));y++)
      for(let x=Math.max(0,Math.floor(rect.x));x<Math.min(canvas.width,Math.ceil(rect.x+rect.width));x++){
       const k=(y*canvas.width+x)*4;
       if(rgba[k+3]>200&&rgba[k]<145&&rgba[k+1]<165&&rgba[k+2]<185){
        count++;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
       }
      }
     return {count,width:maxX-minX+1,height:maxY-minY+1,centerY:(minY+maxY+1)/2};
    };
    return {back:measure(backBox),eye:measure(box)};
   },{data:screenshot.toString('base64'),backBox,box});
   assert.ok(glyphs.back.count>15&&glyphs.eye.count>20,'Both visible icons must paint: '+JSON.stringify(glyphs));
   assert.ok(glyphs.back.height>=14&&glyphs.eye.width>=20,'Clear reference-sized symbols: '+JSON.stringify(glyphs));
   assert.ok(Math.abs(glyphs.back.centerY-glyphs.eye.centerY)<=1.5,'Actual visible back and eye glyphs must share a centerline: '+JSON.stringify(glyphs));
   console.log('TALERA_EDITOR_PAINTED_HEADER_GLYPHS_ALIGNED',JSON.stringify(glyphs));
   const saveLabel=await page.evaluate(()=>{
    const lang=String(window.TaleraI18n?.language||document.documentElement.lang||'nl').slice(0,2);
    return {actual:document.getElementById('publish').textContent.trim(),expected:({nl:'Opslaan',en:'Save',de:'Speichern',fr:'Enregistrer',es:'Guardar'})[lang]||'Opslaan'};
   });
   assert.equal(saveLabel.actual,saveLabel.expected,'Existing pencil edit must say Save in the current language');
   await assertEditorDock();
   assert.equal(await page.locator('#app header.top strong').isVisible(),true,'Approved memory-first work editor retains TALERA logo');
   assert.equal(await page.locator('#taleraMemoryTagsDialog').count(),0,'No extra panel until the owner opens characteristics');
   if(i===0){
    // The photograph recorder is a full-screen view: its own Back must be
    // hit-testable, and return to the same edit without opening the mic.
    await page.locator('#speak').click();
    await page.waitForFunction(()=>{
     const p=document.getElementById('taleraV61RecControls'),b=document.getElementById('taleraV61RecBack');
     if(!p||!b||p.dataset.recorderAction!=='idle')return false;
     const r=b.getBoundingClientRect();
     return r.width>=44&&r.height>=44&&r.top>=0&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b&&
       getComputedStyle(document.getElementById('taleraV61RecStart')).backgroundColor==='rgb(7, 26, 61)'&&
       getComputedStyle(document.getElementById('taleraV61RecClose')).backgroundColor==='rgb(255, 255, 255)';
    },null,{timeout:10000});
    await page.locator('#taleraV61RecBack').click();
    await page.locator('#taleraV61RecControls').waitFor({state:'detached'});
    assert.equal(await page.locator('.talera-work-tiles .talera-v9-remove-media').count(),6);
    assert.ok(await eye.isVisible(),'Back preserves same existing story editing context');
    await exercisePickerReturn();
    console.log('TALERA_PHOTO_RECORDER_VISIBLE_BACK_SAME_EDITOR_PASS',JSON.stringify({browser:browser.browserType().name(),photoCount:6}));
    const toggle=page.locator('.talera-tags-toggle'),panel=page.locator('.talera-tags-panel'),publish=page.locator('#publish');
    assert.equal(await page.locator('.talera-work-tiles .talera-v9-remove-media').count(),6);
    await toggle.scrollIntoViewIfNeeded();
    const before=await publish.boundingBox(),gridBefore=await page.locator('.talera-work-tiles').boundingBox(),scrollBefore=await page.locator('#main').evaluate(e=>e.scrollTop);
    await toggle.click();await panel.waitFor({state:'visible'});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const afterBox=await publish.boundingBox(),gridAfter=await page.locator('.talera-work-tiles').boundingBox();
    const scrollAfter=await page.locator('#main').evaluate(e=>e.scrollTop);
    assert.ok(Math.abs(gridBefore.y+scrollBefore-gridAfter.y-scrollAfter)<=2&&Math.abs(gridBefore.height-gridAfter.height)<=2,'Opening characteristics must not move photos');
    assert.ok(Math.abs(before.y-afterBox.y)<=4,'Opening characteristics must not move the footer: '+JSON.stringify({before,afterBox}));
    assert.equal(await panel.locator('.talera-tag-apply,.talera-tag-cancel').count(),2);
    const visible=await panel.evaluate(dialog=>{
     const viewport=dialog.querySelector('.talera-memory-tags-body').getBoundingClientRect(),rows=[...dialog.querySelectorAll('.talera-tag-choice')].map(b=>b.getBoundingClientRect());
     return {count:rows.length,whole:rows.filter(r=>r.top>=viewport.top-1&&r.bottom<=viewport.bottom+1).length,minHeight:Math.min(...rows.map(r=>r.height)),height:viewport.height};
    });
    assert.ok(visible.count>=25&&visible.whole>=8&&visible.minHeight>=44,'Large, readable characteristics selection: '+JSON.stringify(visible));
    console.log('TALERA_EDITOR_LARGE_CHARACTERISTICS_DIALOG_PASS',JSON.stringify(visible));
    const choiceIndex=await page.locator('.talera-tag-choice').evaluateAll(nodes=>nodes.findIndex(n=>n.getAttribute('aria-pressed')==='false'));
    assert.ok(choiceIndex>=0,'Need an unselected existing characteristic');
    const option=page.locator('.talera-tag-choice').nth(choiceIndex);
    await option.click();assert.equal(await option.getAttribute('aria-pressed'),'true');
    await option.click();assert.equal(await option.getAttribute('aria-pressed'),'false');
    await panel.locator('.talera-tag-cancel').click();await panel.waitFor({state:'hidden'});
    // Capture the actual integrated app with six synthetic photos at the
    // owner's tall-phone geometry, both states, without touching any live
    // data or introducing another app. Only diagnostic test output, never
    // part of the public software artifact.
    if(browser.browserType().name()==='chromium'){
     const originalViewport=page.viewportSize();
     await page.setViewportSize({width:390,height:844});
     const capture=async label=>{
      await settleImages();
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const png=await page.screenshot({type:'jpeg',quality:72,scale:'css'});
      const b64=png.toString('base64'),chunks=b64.match(/.{1,5000}/g);
      chunks.forEach((part,n)=>console.log('TALERA_VISUAL_QA_'+label+'_'+n+'_'+chunks.length+' '+part));
     };
     await capture('CLOSED');
     await toggle.click();await panel.waitFor({state:'visible'});
     await capture('OPEN');
     await panel.locator('.talera-tag-cancel').click();await panel.waitFor({state:'hidden'});
     if(originalViewport)await page.setViewportSize(originalViewport);
     await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    }
   }
   await settleImages();
   const opened=await read();
   assert.equal(opened.catalog.filter(x=>x.existing===id).length,1,'One existing edit draft');
   await eye.click();
   try{await page.waitForURL('**/present?memory='+encodeURIComponent(id),{timeout:20000})}
   catch(e){throw Error('Clean eye return did not navigate: '+JSON.stringify({id,dialogs,errors,body:(await page.locator('body').innerText()).slice(0,1600)})+' '+e.message)}
   await selected(id);
   if(i===0)await page.waitForFunction(()=>window.__taleraTimelineRuntime?.currentMemory?.()?._photoIndex===1,null,{timeout:10000});
   page.off('dialog',handle);
   assert.deepEqual(dialogs,[],'No dialog for unmodified edit');
   const after=await read();
   assert.deepEqual(after,baseline,'No new draft, new story, lost original bytes, cue or other same-day memory');
  }
  // Test the approved direct selection and normal Save against the actual
  // same account-local library; the previously published story and bytes
  // must remain intact until Save, and a new memory still says Place.
  const target=ids[0];
  await go('/present?memory='+encodeURIComponent(target));await selected(target);
  await pencil.click();await page.waitForURL('**/tell?edit='+encodeURIComponent(target));
  await eye.waitFor({state:'visible'});
  await page.locator('.talera-tags-toggle').click();
  const choiceIndex=await page.locator('.talera-tag-choice').evaluateAll(nodes=>nodes.findIndex(n=>n.getAttribute('aria-pressed')==='false'));
    assert.ok(choiceIndex>=0,'Need an unselected existing characteristic');
    const option=page.locator('.talera-tag-choice').nth(choiceIndex);
  await option.click();assert.equal(await option.getAttribute('aria-pressed'),'true');
  const characteristics=page.locator('#taleraMemoryTagsDialog');
  await characteristics.locator('.talera-memory-own').click();
  await characteristics.locator('.talera-memory-own-form input').fill('Lokaal testkenmerk');
  await characteristics.locator('.talera-memory-own-form button').click();
  assert.equal(await characteristics.locator('.talera-tag-choice[data-tag="Lokaal testkenmerk"]').getAttribute('aria-pressed'),'true');
  await characteristics.locator('.talera-tag-apply').click();
  await page.locator('#taleraMemoryTagsDialog').waitFor({state:'detached'});
  const edited=await page.evaluate(async target=>{
   const story=await window.TaleraMemories.get(target);
   const draft=await window.TaleraMemories.blob('talera-v4-work:manifest');
   return {storyTags:story.tags??[],draftTags:draft?.find(x=>x.existing===target)?.tags??null};
  },target);
  assert.deepEqual(edited.storyTags,baseline.stories.find(x=>x.id===target).tags,'Tag selection is not a published change');
  // Wait for the original async draft queue via the same manifest.
  await pollDb(async target=>{
   const mem=window.TaleraMemories;if(!mem?.blob||!mem?.get)return false;
   const draft=await mem.blob('talera-v4-work:manifest');
   const story=await mem.get(target);
   const tags=draft?.find(x=>x.existing===target)?.tags;
   return !!story&&!!tags&&tags.length===(story.tags??[]).length+2&&tags.includes('Lokaal testkenmerk');
  },target,10000,'Applied existing and own tags not persisted to the original draft');
  assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('talera-kenmerken-catalog-v1')||'[]').includes('Lokaal testkenmerk')),
   'Own characteristic persists in the existing catalog');
  const expected=await page.evaluate(async target=>(await window.TaleraMemories.blob('talera-v4-work:manifest')).find(x=>x.existing===target).tags,target);
  await settleImages();
  await page.locator('#publish').click();
  await pollDb(async ({target,expected})=>{
   const mem=window.TaleraMemories;
   if(!mem?.get||!mem?.list)return false;
   const row=await mem.get(target),rows=await mem.list();
   const draft=await mem.blob('talera-v4-work:manifest');
   return !!row&&JSON.stringify(row.tags??[])===JSON.stringify(expected)&&
     JSON.stringify(rows.find(x=>x.id===target)?.tags??[])===JSON.stringify(expected)&&
     !(draft??[]).some(x=>x.existing===target);
  },{target,expected},20000,'Actual normal Save did not finish with the selected characteristic and original draft cleanup');
  await waitForPublished(target);
  // Reopen the actual existing library route, not merely the same JS context.
  await settleImages();
  await go('/mijn-leven');
  await page.waitForLoadState('load');
  const saved=await read();
  assert.equal(saved.stories.length,baseline.stories.length,'Save does not create a new memory');
  const expectedStories=structuredClone(baseline.stories);expectedStories.find(x=>x.id===target).tags=expected;
  assert.deepEqual(saved.stories,expectedStories,'Saving just characteristics preserves all original media, IDs and other stories');
  // Existing mixed photo/video story: presentation's genuine cached first
  // frame must also appear in the actual editor, never a blank media tile.
  // Test the uncached path separately with an actual decodable synthetic MP4.
  await go('/tell');
  const videoBytes=syntheticBlueVideo();
  for(const cached of [true,false,'invalid','interrupted']){
   const mixed=await page.evaluate(async ({videoBytes,cached})=>{
    const mem=window.TaleraMemories,canvas=document.createElement('canvas');
    canvas.width=128;canvas.height=96;const context=canvas.getContext('2d');
    context.fillStyle='red';context.fillRect(0,0,128,96);
    const photo=new File([await new Promise(ok=>canvas.toBlob(ok,'image/png'))],
     'mixed-photo-'+cached+'.png',{type:'image/png'});
    context.fillStyle='blue';context.fillRect(0,0,128,96);
    const poster=await new Promise(ok=>canvas.toBlob(ok,'image/jpeg'));
    const video=new File([Uint8Array.from(atob(videoBytes),ch=>ch.charCodeAt(0))],
     'mixed-video-'+cached+'.mp4',{type:'video/mp4'});
    const story=await mem.save({title:'Mixed image and video '+cached,date:'2026-11-25',text:'Synthetic'},cached==='interrupted'?[video,photo]:[photo,video]);
    const videoKey=story.items[cached==='interrupted'?0:1].key;
    if(cached===true||cached==='invalid')await mem.draftWriteRows([[videoKey+':phone-v1',cached==='invalid'?new Blob(['broken'],{type:'image/jpeg'}):poster]]);
    return {id:story.id,videoKey,cached};
   },{videoBytes,cached});
   if(cached==='interrupted'){
    // Fault injection only in this disposable browser, only for the first
    // video tile on the exact existing editor. No fake poster or decoder.
    await page.addInitScript(id=>{
     if(location.pathname!=='/tell'||new URLSearchParams(location.search).get('edit')!==id)return;
     let visibility='visible';
     Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>visibility});
     const state={blocked:true,failed:0,retired:[],visible(value){
      visibility=value?'visible':'hidden';document.dispatchEvent(new Event('visibilitychange'));
     }};
     const load=HTMLMediaElement.prototype.load;
     HTMLMediaElement.prototype.load=function(){
      if(this.classList.contains('talera-v61-native-cover')&&!this.hasAttribute('src')){
       state.retired.push({paused:this.paused,connected:this.isConnected});
      }
      if(state.blocked&&this.classList.contains('talera-v61-native-cover')&&this.hasAttribute('src')){
       state.failed++;this.removeAttribute('src');this.dispatchEvent(new Event('error'));return;
      }
      return load.call(this);
     };
     window.__taleraCIEditorCoverFault=state;
    },mixed.id);
   }
   await go('/tell?edit='+encodeURIComponent(mixed.id));
   await page.locator('#publish').waitFor({state:'visible',timeout:20000});
   if(cached==='interrupted'){
    await page.waitForFunction(()=>window.__taleraCIEditorCoverFault?.failed>=1,null,{timeout:12000}).catch(async error=>{
     const state=await page.evaluate(()=>({faultInstalled:!!window.__taleraCIEditorCoverFault,failures:window.__taleraCIEditorCoverFault?.failed,tiles:[...document.querySelectorAll('.talera-work-tiles .tile')].map(tile=>({native:!!tile.querySelector('video.talera-v61-native-cover'),imageReady:!!tile.querySelector('img')?.naturalWidth}))}));
     throw new Error('Expected first native video decoder fault did not occur: '+JSON.stringify(state),{cause:error});
    });
    await page.evaluate(()=>{const f=window.__taleraCIEditorCoverFault;f.visible(false);f.visible(true)});
    await page.waitForFunction(()=>window.__taleraCIEditorCoverFault?.failed>=2,null,{timeout:6000});
    await page.evaluate(()=>{const f=window.__taleraCIEditorCoverFault;f.visible(false);f.blocked=false;f.visible(true)});
    await page.waitForFunction(()=>{
     const img=document.querySelector('.talera-work-tiles .tile img');
     if(!img?.complete||!img.naturalWidth||!img.src.startsWith('blob:'))return false;
     const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
     const c=canvas.getContext('2d');c.drawImage(img,0,0,1,1);const [r,g,b]=c.getImageData(0,0,1,1).data;
     return b>100&&b>r+50&&b>g+50;
    },null,{timeout:20000});
    const retirement=await page.evaluate(()=>window.__taleraCIEditorCoverFault.retired);
    assert.ok(retirement.length>=2&&retirement.every(x=>x.paused),'Both retired native cover sources must be explicitly reset without disturbing the recovered image');
    console.log('TALERA_EDITOR_RETIRED_NATIVE_COVERS_RESET_PASS',JSON.stringify({browser:browser.browserType().name(),count:retirement.length,allPaused:true,actualRecoveredBluePoster:true}));
    console.log('TALERA_EDITOR_FIRST_VIDEO_REAL_JPEG_AFTER_TWO_CAMERA_RESUMES_PASS',browser.browserType().name());
   }
   await page.waitForFunction(({cached})=>{
    const tiles=[...document.querySelectorAll('.talera-work-tiles .tile')];
    const tile=tiles[cached==='interrupted'?0:1];if(!tile)return false;
    const image=tile.querySelector('img');
    if(image?.complete&&image.naturalWidth>0)return true;
    const v=tile.querySelector('video');
    return cached!==true&&!!v&&v.muted&&v.readyState>=2&&v.videoWidth>0&&
     getComputedStyle(v).opacity!=='0';
   },{cached},{timeout:20000});
   const linked=await page.evaluate(async ({id,key,index})=>{
    const mem=window.TaleraMemories,manifest=await mem.blob('talera-v4-work:manifest');
    const draft=manifest.find(g=>g.existing===id);
    const original=await mem.blob(key);
    const draftVideo=draft?.media?.[index];
    return {link:draft?.canonicalByDraft?.[draftVideo],size:original?.size,
     poster:draftVideo?!!(await mem.blob('talera-v4-work:preview:'+draftVideo)):false,
     bytes:[...new Uint8Array(await original.arrayBuffer())]};
   },{id:mixed.id,key:mixed.videoKey,index:cached==='interrupted'?0:1});
   assert.equal(linked.link,mixed.videoKey);
   assert.ok(linked.size>0,'Original video is still in the library');
   assert.deepEqual(Buffer.from(linked.bytes),Buffer.from(videoBytes,'base64'),'Original video bytes must stay identical');
   if(cached===true)assert.equal(linked.poster,true,'Existing poster is reused in the draft cache');
   console.log('TALERA_MIXED_EDIT_SAVE_START',JSON.stringify({case:cached,browser:browser.browserType().name()}));
   const warningsBefore=retirementWarnings;
   try{
    await page.locator('#publish').click();
    await pollDb(async id=>{
     const mem=window.TaleraMemories;if(!mem?.blob)return false;
     return !(await mem.blob('talera-v4-work:manifest')||[]).some(g=>g.existing===id);
    },mixed.id,20000,'Actual normal Save left the mixed memory in the pending queue');
    await waitForPublished(mixed.id);
   }catch(error){
    // Failure only: no stored values, media IDs, user text, or URL query.
    // Preserve the actual failure even if the diagnostic cannot run.
    let diagnosis={available:false};
    try{
     diagnosis=await Promise.race([
      page.evaluate(async id=>{
       const publish=document.getElementById('publish'),errorNode=document.getElementById('error');
       const status=document.getElementById('draft'),mem=window.TaleraMemories;
       const dom={route:location.pathname,visibility:document.visibilityState,
         publishPresent:!!publish,publishDisabled:!!publish?.disabled,
         busyVisible:!!document.querySelector('#busy:not([hidden])'),
         errorVisible:!!errorNode&&!errorNode.hidden&&getComputedStyle(errorNode).display!=='none',
         draftSavedLabel:status?.textContent?.includes('bewaard op dit toestel')||false,
         errorStorage:/opslagruimte|storage|quota/i.test(errorNode?.textContent||''),
         errorConcurrent:/intussen gewijzigd|changed in the meantime/i.test(errorNode?.textContent||''),
         errorMissingOriginal:/oorspronkelijke mediabestand|original media/i.test(errorNode?.textContent||''),
         errorDraftPending:/concept.*(niet.*bewaard|niet.*geladen)/i.test(errorNode?.textContent||'')};
       if(!mem?.blob||!mem?.get)return {available:true,dom,libraryReady:false};
       const catalog=await mem.blob('talera-v4-work:manifest');
       const row=await mem.get(id),draft=(Array.isArray(catalog)?catalog:[]).find(g=>g.existing===id);
       const keys=Array.isArray(draft?.media)?[...draft.media,...(draft.voice?[draft.voice]:[])]:[];
       return {available:true,dom,libraryReady:true,catalogArray:Array.isArray(catalog),
         catalogCount:Array.isArray(catalog)?catalog.length:null,storyPresent:!!row,
         draftPresent:!!draft,mediaCount:row?.items?.length??null,draftMediaCount:keys.length,
         canonicalMatchesStory:!!row&&!!draft&&keys.length===row.items?.length&&keys.every((key,index)=>draft.canonicalByDraft?.[key]===row.items[index].key)};
      },mixed.id),
      new Promise(resolve=>setTimeout(()=>resolve({available:false,timedOut:true}),5000))
     ]);
    }catch(_){}
    console.log('TALERA_MIXED_EDIT_SAVE_FAILURE',JSON.stringify({case:cached,browser:browser.browserType().name(),warnings:retirementWarnings-warningsBefore,pageErrorCount:errors.length,diagnosis}));
    throw error;
   }
   console.log('TALERA_MIXED_EDIT_SAVE_PASS',JSON.stringify({case:cached,browser:browser.browserType().name()}));
   await go('/tell');
  }
  console.log('TALERA_EDITOR_ACTUAL_MIXED_VIDEO_CACHED_AND_NATIVE_PREVIEW_PASS');
  await exerciseNativeCoverBatch(videoBytes);
  async function exerciseNativeCoverBatch(videoBytes){
   // Multiple uncached originals in one existing editor. Observe the real
   // renderer, not mocked video decoders, to distinguish coalesced DOM
   // scans from native decoder concurrency (which is a separate question).
   const manyVideos=await page.evaluate(async base64=>{
    const mem=window.TaleraMemories,bytes=Uint8Array.from(atob(base64),ch=>ch.charCodeAt(0));
    const files=Array.from({length:6},(_,i)=>new File([bytes],`native-cover-batch-${i}.mp4`,{type:'video/mp4'}));
    const row=await mem.save({title:'Native cover batch',date:'2026-11-26',text:'Synthetic'},files);
    return {id:row.id,keys:row.items.map(it=>it.key)};
   },videoBytes);
   assert.equal(new Set(manyVideos.keys).size,6,'Six original logical media IDs');
   await page.addInitScript(id=>{
    if(location.pathname!=='/tell'||new URLSearchParams(location.search).get('edit')!==id)return;
    const state={frames:0,pending:0,maxPending:0,loads:0,maxNativeWithSource:0,resets:0,maxActiveAttempts:0};
    const activeAttempts=new Set();
    const cover=el=>el.classList.contains('talera-v61-native-cover');
    const markActive=el=>{activeAttempts.add(el);state.maxActiveAttempts=Math.max(state.maxActiveAttempts,activeAttempts.size)};
    const raf=window.requestAnimationFrame;
    window.requestAnimationFrame=function(cb){
     const nativeScan=typeof cb==='function'&&(cb.name==='taleraV61AttachNativeCovers'||Function.prototype.toString.call(cb).includes('taleraV61CoverFramePending=false'));
     if(!nativeScan)return raf.call(this,cb);
     state.frames++;state.pending++;state.maxPending=Math.max(state.maxPending,state.pending);
     return raf.call(this,time=>{state.pending--;cb(time)});
    };
    const load=HTMLMediaElement.prototype.load;
    HTMLMediaElement.prototype.load=function(){
     if(cover(this)){
      if(this.hasAttribute('src')){
       markActive(this);
       state.loads++;
       state.maxNativeWithSource=Math.max(state.maxNativeWithSource,document.querySelectorAll('video.talera-v61-native-cover[src]').length);
      }else{activeAttempts.delete(this);state.resets++}
     }
     return load.call(this);
    };
    const play=HTMLMediaElement.prototype.play,pause=HTMLMediaElement.prototype.pause;
    HTMLMediaElement.prototype.play=function(){if(cover(this)&&this.hasAttribute('src'))markActive(this);return play.call(this)};
    HTMLMediaElement.prototype.pause=function(){if(cover(this))activeAttempts.delete(this);return pause.call(this)};
    window.__taleraCINativeCoverBatch=state;
   },manyVideos.id);
   await go('/tell?edit='+encodeURIComponent(manyVideos.id));
   await page.locator('#publish').waitFor({state:'visible',timeout:20000});
   let coverBatchError=null;
   try{
    await page.waitForFunction(()=>{
     const tiles=[...document.querySelectorAll('.talera-work-tiles .tile')];
     if(tiles.length!==6)return false;
     return tiles.every(tile=>{
      const img=tile.querySelector('img'),v=tile.querySelector('video.talera-v61-native-cover');
      const sources=[img?.complete&&img.naturalWidth?img:null,v?.readyState>=2&&v.videoWidth?v:null].filter(Boolean);
      const canvas=document.createElement('canvas');canvas.width=canvas.height=1;const c=canvas.getContext('2d');
      return sources.some(source=>{try{c.clearRect(0,0,1,1);c.drawImage(source,0,0,1,1);const [r,g,b,a]=c.getImageData(0,0,1,1).data;return a>240&&b>100&&b>r+50&&b>g+50}catch(_){return false}});
     });
    },null,{timeout:30000});
   }catch(e){coverBatchError=e.message}
   const coverBatch=await page.evaluate(async ({id,keys})=>{
    const mem=window.TaleraMemories,row=await mem.get(id);
    return {state:window.__taleraCINativeCoverBatch,tiles:[...document.querySelectorAll('.talera-work-tiles .tile')].map(tile=>({image:tile.querySelector('img')?.naturalWidth||0,video:tile.querySelector('video')?.readyState??null,videoWidth:tile.querySelector('video')?.videoWidth||0})),keys:row.items.map(it=>it.key),originals:await Promise.all(keys.map(async key=>[...new Uint8Array(await (await mem.blob(key)).arrayBuffer())]))};
   },manyVideos);
   console.log('TALERA_EDITOR_NATIVE_COVER_BATCH',JSON.stringify({browser:browser.browserType().name(),state:coverBatch.state,tiles:coverBatch.tiles,allActualBlue:!coverBatchError,error:coverBatchError}));
   assert.deepEqual(coverBatch.keys,manyVideos.keys);
   for(const bytes of coverBatch.originals)assert.deepEqual(Buffer.from(bytes),Buffer.from(videoBytes,'base64'),'All original video bytes must stay identical');
   assert.ok(coverBatch.state.frames>0&&coverBatch.state.maxPending===1,'Only one pending post-render native-cover scan per frame');
   assert.ok(coverBatch.state.loads>=6&&coverBatch.state.maxActiveAttempts<=2,'At most two active native load/capture attempts across the six original videos');
   assert.equal(coverBatchError,null,'All six original video tiles must show an actual decoded blue frame');
   // Read-only failure diagnostics on the same synthetic six-video editor.
   // No changed click, timeout, manifest, redirect, or success criterion.
   const nav=[];
   const onNavigate=frame=>{
    if(frame===page.mainFrame()){
     const url=new URL(frame.url());
     nav.push({route:url.pathname,publishedExpected:url.searchParams.get('published')===manyVideos.id});
    }
   };
   page.on('framenavigated',onNavigate);
   await page.evaluate(()=>{
    document.addEventListener('click',event=>{
     if(event.target instanceof Element&&event.target.closest('#publish')){
      try{sessionStorage.setItem('talera-ci-native-cover-save-click',JSON.stringify({trusted:event.isTrusted,disabled:!!document.querySelector('#publish')?.disabled}))}catch(_){}
     }
    },{capture:true,once:true});
   });
   const saveSnapshot=()=>page.evaluate(async ({id,keys})=>{
    const b=document.getElementById('publish'),mem=window.TaleraMemories,locationBase={route:location.pathname,publishedExpected:new URLSearchParams(location.search).get('published')===id};
    let click=null;try{click=JSON.parse(sessionStorage.getItem('talera-ci-native-cover-save-click')||'null')}catch(_){}
    const state={...locationBase,click,gateway:!!mem?.blob,button:b?{disabled:b.disabled,busy:b.getAttribute('aria-busy')}:null};
    if(!mem?.blob)return state;
    try{
     const data=await Promise.race([Promise.all([mem.blob('talera-v4-work:manifest'),mem.get(id)]),new Promise(resolve=>setTimeout(()=>resolve(null),3000))]);
     if(!data)return {...state,dbReadTimedOut:true};
     const [manifest,row]=data;
     return {...state,pending:Array.isArray(manifest)?manifest.filter(g=>g.existing===id).length:null,
      storyPresent:!!row,originalKeysIntact:!!row&&JSON.stringify(row.items?.map(i=>i.key))===JSON.stringify(keys)};
    }catch(error){return {...state,dbError:String(error?.message||error).slice(0,200)}}
   },manyVideos).catch(error=>({snapshotError:String(error?.message||error).slice(0,200)}));
   try{
   await page.locator('#publish').click();
   await pollDb(async id=>{
    const mem=window.TaleraMemories;if(!mem?.blob)return false;
    return !(await mem.blob('talera-v4-work:manifest')||[]).some(g=>g.existing===id);
   },manyVideos.id,20000,'Actual normal Save left the multi-video fixture in the pending queue');
   // Wait for the real Save redirect, not only the earlier IndexedDB commit.
   // The test must not interrupt the product's own navigation.
   await waitForPublished(manyVideos.id);
   }catch(error){
    console.log('TALERA_EDITOR_NATIVE_COVER_SAVE_FAILURE',JSON.stringify({browser:browser.browserType().name(),nav:nav.slice(-10),
     after:await saveSnapshot(),pageErrors:errors.slice(-6).map(e=>({message:e.message.slice(0,200),route:new URL(e.route).pathname})),
     diagnosticOnly:true}));
    throw error;
   }finally{page.off('framenavigated',onNavigate)}

   await go('/tell');
  }
  // An existing story can be reopened before its Home decoder completed.
  // Playback of its third original is real; use its real decoded frame,
  // not a second video decoder or a fabricated placeholder.
  const playingPoster=await page.evaluate(async videoBytes=>{
   const mem=window.TaleraMemories,c=document.createElement('canvas');
   c.width=c.height=80;const ctx=c.getContext('2d');
   ctx.fillStyle='red';ctx.fillRect(0,0,80,80);
   const a=new File([await new Promise(ok=>c.toBlob(ok,'image/png'))],'playing-repair-a.png',{type:'image/png'});
   ctx.fillStyle='green';ctx.fillRect(0,0,80,80);
   const b=new File([await new Promise(ok=>c.toBlob(ok,'image/png'))],'playing-repair-b.png',{type:'image/png'});
   const v=new File([Uint8Array.from(atob(videoBytes),x=>x.charCodeAt(0))],'playing-repair-third.mp4',{type:'video/mp4'});
   const row=await mem.save({title:'Playing third video repair',date:'2026-11-29',text:'Original stays untouched'},[a,b,v]);
   return {id:row.id,key:row.items[2].key};
  },videoBytes);
  await go('/present?memory='+encodeURIComponent(playingPoster.id));await selected(playingPoster.id);
  assert.equal(await page.evaluate(async f=>!!(await window.TaleraMemories.blob(f.key+':phone-v1')),playingPoster),false,'Third video starts without a poster');
  await page.evaluate(()=>{const m=window.__taleraTimelineRuntime.currentMemory();window.__taleraOrdinarySelectPhoto(m.id,2,true)});
  await pollDb(async f=>{
   const mem=window.TaleraMemories;if(!mem?.blob)return false;
   const still=await mem.blob(f.key+':phone-v1');
   if(!(still instanceof Blob)||still.type!=='image/jpeg')return false;
   const url=URL.createObjectURL(still);
   try{
    const img=new Image();img.src=url;await img.decode();
    const c=document.createElement('canvas');c.width=c.height=1;const ctx=c.getContext('2d');
    ctx.drawImage(img,0,0,1,1);const [r,g,b]=ctx.getImageData(0,0,1,1).data;
    return b>100&&b>r+50&&b>g+50;
   }catch(_){return false}finally{URL.revokeObjectURL(url)}
  },playingPoster,20000,'Playing original did not provide its actual blue thumbnail');
  await go('/tell?edit='+encodeURIComponent(playingPoster.id));
  await page.locator('#publish').waitFor({state:'visible',timeout:20000});
  await page.waitForFunction(()=>{
   const tile=document.querySelectorAll('.talera-work-tiles .tile')[2],img=tile?.querySelector('img');
   return img?.complete&&img.naturalWidth>0&&!tile.querySelector('video.talera-v61-native-cover');
  },null,{timeout:15000});
  const playingBytes=await page.evaluate(async f=>[...new Uint8Array(await (await window.TaleraMemories.blob(f.key)).arrayBuffer())],playingPoster);
  assert.deepEqual(Buffer.from(playingBytes),Buffer.from(videoBytes,'base64'),'Passive poster capture preserves original video bytes');
  console.log('TALERA_PLAYING_THIRD_ORIGINAL_REPAIRS_EDITOR_POSTER_PASS',browser.browserType().name());
  await page.locator('#publish').click();
  await pollDb(async id=>{
   // Save may navigate before the new document installs its local gateway.
   // Absence of a gateway is NOT an empty manifest or a successful save.
   const mem=window.TaleraMemories;if(!mem?.blob||!mem?.get)return false;
   const story=await mem.get(id);
   return !!story&&!(await mem.blob('talera-v4-work:manifest')||[]).some(g=>g.existing===id);
  },playingPoster.id,20000,'Actual normal Save left the mixed story pending');
  await waitForPublished(playingPoster.id);
  await go('/tell');
  // Old published memories from before the thumbnail existed: the REAL
  // account-local Home library, not the editor, repairs the missing cache.
  // Existing JPEG, corrupted JPEG, and missing JPEG are distinct cases.
  const legacyPosters=await page.evaluate(async videoBytes=>{
   const mem=window.TaleraMemories,rows=[];
   const canvas=document.createElement('canvas');canvas.width=80;canvas.height=80;
   const c=canvas.getContext('2d');c.fillStyle='green';c.fillRect(0,0,80,80);
   const good=await new Promise(ok=>canvas.toBlob(ok,'image/jpeg'));
   const photo=new File([good],'old-photo.jpg',{type:'image/jpeg'});
   for(const state of ['valid','invalid','missing','blank']){
    const video=new File([Uint8Array.from(atob(videoBytes),x=>x.charCodeAt(0))],'old-video-'+state+'.mp4',{type:'video/mp4'});
    const row=await mem.save({title:'Library repair '+state,date:'2026-11-29',text:'Old original remains untouched'},[photo,video]);
    const key=row.items[1].key;
    if(state==='valid')await mem.draftWriteRows([[key+':phone-v1',good]]);
    if(state==='invalid')await mem.draftWriteRows([[key+':phone-v1',new Blob(['corrupt'],{type:'image/jpeg'})]]);
    if(state==='blank'){c.fillStyle='#f3f6f7';c.fillRect(0,0,80,80);await mem.draftWriteRows([[key+':phone-v1',await new Promise(ok=>canvas.toBlob(ok,'image/jpeg'))]])}
    rows.push({id:row.id,key,photoKey:row.items[0].key,state,row:JSON.stringify(row),good:[...new Uint8Array(await good.arrayBuffer())]});
   }
   return rows;
  },videoBytes);
  await go('/mijn-leven');
  await page.evaluate(()=>window.TaleraMemories.list());
  await pollDb(async fixtures=>{
   const mem=window.TaleraMemories;if(!mem?.blob)return false;
   for(const f of fixtures.filter(x=>x.state!=='valid')){
    const b=await mem.blob(f.key+':phone-v1');if(!(b instanceof Blob)||b.type!=='image/jpeg')return false;
    const url=URL.createObjectURL(b);
    try{
     const img=new Image();img.src=url;await img.decode();
     const c=document.createElement('canvas');c.width=c.height=1;const ctx=c.getContext('2d');
     ctx.drawImage(img,0,0,1,1);const [r,g,b]=ctx.getImageData(0,0,1,1).data;
     if(!(b>100&&b>r+50&&b>g+50))return false;
    }catch(_){return false}finally{URL.revokeObjectURL(url)}
   }
   return true;
  },legacyPosters,45000,'Missing and corrupt old video posters did not persist as real blue JPEGs in the library');
  const verifyLibrary=()=>page.evaluate(async fixtures=>{
   const mem=window.TaleraMemories,results=[];
   for(const f of fixtures){
    const row=await mem.get(f.id),original=await mem.blob(f.key),photo=await mem.blob(f.photoKey),still=await mem.blob(f.key+':phone-v1');
    results.push({state:f.state,row:JSON.stringify(row),bytes:[...new Uint8Array(await original.arrayBuffer())],
     photoBytes:[...new Uint8Array(await photo.arrayBuffer())],poster:still?[...new Uint8Array(await still.arrayBuffer())]:null});
   }
   return results;
  },legacyPosters);
  // The existing independent Home GPS index may legitimately record that
  // these synthetic originals contain no readable GPS. Do not mistake
  // that approved metadata-only write for a thumbnail change. All other
  // fields and every original byte must match exactly.
  const withoutNoGpsMarker=value=>{
   const row=JSON.parse(value);
   for(const item of row.items){
    if(item.capturePlaceChecked==='v4-no-readable-gps')delete item.capturePlaceChecked;
   }
   return row;
  };
  const repaired=await verifyLibrary();
  for(const [i,f] of legacyPosters.entries()){
   assert.deepEqual(withoutNoGpsMarker(repaired[i].row),withoutNoGpsMarker(f.row),'Background repair never updates story/catalog or IDs except the independent known no-GPS marker');
   assert.deepEqual(Buffer.from(repaired[i].bytes),Buffer.from(videoBytes,'base64'),'Original video untouched');
   assert.deepEqual(repaired[i].photoBytes,f.good,'Original accompanying photo untouched');
   if(f.state==='valid')assert.deepEqual(repaired[i].poster,f.good,'Existing good poster kept byte-for-byte');
  }
  // A full new document must read the already persisted cache; no editor
  // save or re-import was invoked. All prior data and the same account stay.
  await go('/mijn-leven');
  const reopened=await verifyLibrary();
  const stable=rows=>rows.map(r=>({...r,row:withoutNoGpsMarker(r.row)}));
  assert.deepEqual(stable(reopened),stable(repaired),'Repaired stills persist across fresh library entry');
  console.log('TALERA_LIBRARY_AUTOMATIC_OLD_VIDEO_MISSING_AND_INVALID_JPEG_REPAIRED_PASS',browser.browserType().name());
  await go('/tell');

  // New one-photo memory follows the owner's ordinary path, including the
  // native file INPUT, actual writing overlay and real Place click. Browser
  // events here test return/layout only, not a physical iPhone camera.
  const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=80;c.height=80;const x=c.getContext('2d');x.fillStyle='#1177cc';x.fillRect(0,0,80,80);return c.toDataURL('image/png').split(',')[1]});
  const photo=Buffer.from(png,'base64');
  await page.locator('#photoInput').setInputFiles({name:'editor-dock-return.png',mimeType:'image/png',buffer:photo});
  await page.locator('.talera-memory-first .talera-work-tiles .tile').waitFor({state:'visible',timeout:20000});
  await assertEditorDock();
  await page.locator('#write').click();
  await page.locator('#taleraWriterText').fill('TALERA dock return synthetic text');
  await page.locator('#taleraWriterDone').click();
  await page.locator('#taleraWriterOverlay').waitFor({state:'detached',timeout:12000});
  await exercisePickerReturn();
  await page.locator('#publish').click();
  const publishedId=await waitForPublished();
  await pollDb(async ({png,publishedId})=>{
   const mem=window.TaleraMemories;if(!mem?.list)return false;
   const row=(await mem.list()).find(r=>r.id===publishedId&&r.text==='TALERA dock return synthetic text');if(!row||row.items?.length!==1)return false;
   const b=await mem.blob(row.items[0].key),actual=new Uint8Array(await b.arrayBuffer()),expected=Uint8Array.from(atob(png),x=>x.charCodeAt(0));
   return actual.length===expected.length&&actual.every((x,i)=>x===expected[i]);
  },{png,publishedId},20000,'Real Place after photo and writer return did not retain original bytes and text');
  console.log('TALERA_EDITOR_DOCK_RETURN_REAL_SAVE_AND_PLACE_PASS',JSON.stringify({browser:browser.browserType().name(),actualPaint:true,actualHitTarget:true,physicalIphoneAccepted:false}));
  await go('/tell');
  await page.locator('#without').click();
  await page.locator('#taleraV61RecClose').click();
  await page.locator('#publish').waitFor({state:'visible'});
  await assertEditorDock({ready:false});
  assert.equal(await eye.count(),0,'No eye on new memory');
  const label=await page.locator('#publish').textContent();
  assert.ok(!['Opslaan','Save','Speichern','Enregistrer','Guardar'].includes(label.trim()),'New memory must use Place, not Save: '+label);
  console.log('TALERA_EDITOR_CLEAN_LAYOUT_DIRECT_TAG_SELECTION_EXISTING_SAVE_NEW_PLACE_PASS',JSON.stringify({browser:browser.browserType().name(),realAccountLocalLibrary:true}));
  // The editor sees that same persisted canonical JPEG immediately, even
  // if its own native video decoder would fail. No save is needed.
  const repairedLegacy=legacyPosters.find(f=>f.state==='missing');
  await go('/tell?edit='+encodeURIComponent(repairedLegacy.id));
  await page.locator('#publish').waitFor({state:'visible',timeout:20000});
  await page.waitForFunction(()=>{
   const tile=document.querySelectorAll('.talera-work-tiles .tile')[1],img=tile?.querySelector('img');
   return img?.complete&&img.naturalWidth>0&&!tile.querySelector('video.talera-v61-native-cover');
  },null,{timeout:15000});
  const linkedPoster=await page.evaluate(async f=>{
   const mem=window.TaleraMemories,drafts=await mem.blob('talera-v4-work:manifest');
   const draft=drafts.find(x=>x.existing===f.id),draftId=draft.media[1];
   if(draft.canonicalByDraft[draftId]!==f.key)return null;
   const b=await mem.blob('talera-v4-work:preview:'+draftId);
   return b?[...new Uint8Array(await b.arrayBuffer())]:null;
  },repairedLegacy);
  assert.deepEqual(linkedPoster,repaired.find(x=>x.state==='missing').poster,'Existing editor reuses the repaired library JPEG without saving');
  console.log('TALERA_LIBRARY_REPAIRED_POSTER_REUSED_ON_EDIT_WITHOUT_SAVE_PASS',browser.browserType().name());
  // A stale, valid but blank draft JPEG must not hide a good persisted
  // original thumbnail or overwrite it via the actual normal Save button.
  await page.evaluate(async f=>{
   const mem=window.TaleraMemories,drafts=await mem.blob('talera-v4-work:manifest');
   const draft=drafts.find(g=>g.existing===f.id),id=draft?.media?.[1];
   if(!id||draft.canonicalByDraft?.[id]!==f.key)throw Error('Missing exact draft link for stale poster regression');
   const c=document.createElement('canvas');c.width=c.height=80;const x=c.getContext('2d');
   x.fillStyle='#f3f6f7';x.fillRect(0,0,80,80);
   await mem.draftWriteRows([['talera-v4-work:preview:'+id,await new Promise(ok=>c.toBlob(ok,'image/jpeg'))]]);
  },repairedLegacy);
  await go('/tell?edit='+encodeURIComponent(repairedLegacy.id));
  await page.waitForFunction(()=>{
   const tile=document.querySelectorAll('.talera-work-tiles .tile')[1],img=tile?.querySelector('img');
   if(!img?.complete||!img.naturalWidth)return false;
   const c=document.createElement('canvas');c.width=c.height=1;const x=c.getContext('2d');x.drawImage(img,0,0,1,1);
   const [r,g,b]=x.getImageData(0,0,1,1).data;return b>100&&b>r+50&&b>g+50;
  },null,{timeout:15000});
  await page.locator('#publish').click();
  await pollDb(async f=>{
   const mem=window.TaleraMemories;
   if(!mem?.blob||!mem?.get)return false;
   const story=await mem.get(f.id);
   return !!story&&!(await mem.blob('talera-v4-work:manifest')||[]).some(g=>g.existing===f.id);
  },repairedLegacy,20000,'Real Save did not finish stale concept regression');
  await waitForPublished(repairedLegacy.id);
  const afterStale=await page.evaluate(async f=>{
   const mem=window.TaleraMemories,b=await mem.blob(f.key+':phone-v1'),v=await mem.blob(f.key);
   return {poster:[...new Uint8Array(await b.arrayBuffer())],original:[...new Uint8Array(await v.arrayBuffer())]};
  },repairedLegacy);
  assert.deepEqual(afterStale.poster,linkedPoster,'Actual Save must preserve the good canonical miniature despite the old gray draft');
  assert.deepEqual(Buffer.from(afterStale.original),Buffer.from(videoBytes,'base64'),'Original video unchanged');
  console.log('TALERA_LIBRARY_GRAY_POSTER_REPAIRED_AND_STALE_DRAFT_SAVE_PROTECTED_PASS',browser.browserType().name());

  assert.deepEqual(errors,[],'No actual script errors');
  assert.deepEqual(scriptPolicyViolations,[],'The signed-in editor and presentation must use only scripts permitted by CSP');
  console.log('TALERA_EDIT_RETURN_ACTUAL_PENCIL_EYE_SAME_ID_POSITION_ORIGINAL_BYTES_AND_DRAFT_PASS',JSON.stringify({browser:browser.browserType().name(),twoSameDayStories:true,headerEye:true,transparentBackground:true}));
 }finally{await ctx.close()}
}
