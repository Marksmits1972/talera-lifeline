// Exercise the actual packaged Free Worker, owner /present and unauthenticated
// /tv, within the existing local browser regression. No new app or Worker.
// Synthetic local media only; QR camera pixels are injected, not the decoder.
import assert from 'node:assert/strict';
export async function verifyTvActual({browser,origin,gate,sid,mobileDevice}){
 const headers={'x-talera-f5-key':gate,'cf-connecting-ip':'192.0.2.84'};
 const owner=await browser.newContext({...mobileDevice,locale:'nl-NL',serviceWorkers:'block',extraHTTPHeaders:headers});
 const receiver=await browser.newContext({viewport:{width:1920,height:1080},locale:'nl-NL',serviceWorkers:'block',extraHTTPHeaders:headers});
 try{
  await owner.addCookies([{name:'talera_sid',value:sid,domain:'127.0.0.1',path:'/',secure:false,httpOnly:true,sameSite:'Lax'}]);
  const phone=await owner.newPage(),tv=await receiver.newPage();
  const post=[];let paired=false;
  for(const ctx of [owner,receiver])ctx.on('request',req=>{
   if(req.method()==='POST')post.push({url:new URL(req.url()).pathname,bytes:req.postDataBuffer()?.length||0,paired});
  });
  assert.equal((await phone.goto(origin+'/tell')).status(),200);
  await phone.waitForFunction(()=>typeof window.TaleraMemories?.save==='function');
  const fixtures=await phone.evaluate(async()=>{
   const picture=async(color,name)=>{
    const c=document.createElement('canvas');c.width=160;c.height=100;
    c.getContext('2d').fillStyle=color;c.getContext('2d').fillRect(0,0,c.width,c.height);
    return new File([await new Promise(ok=>c.toBlob(ok,'image/png'))],name+'.png',{type:'image/png'});
   };
   const a=await window.TaleraMemories.save({title:'TV synthetic active memory',date:'2026-11-11',time:'12:00:00',text:'TV private synthetic story'},[await picture('#ee1122','red'),await picture('#22cc33','green')]);
   const b=await window.TaleraMemories.save({title:'TV unselected memory',date:'2026-11-12',time:'12:00:00',text:'Not for the TV'},[await picture('#1122ee','blue')]);
   return {id:a.id,keys:a.items.map(x=>x.key),other:b.id,otherKey:b.items[0].key};
  });
  assert.equal((await tv.goto(origin+'/tv/present')).status(),200,'Original TV frame route must build successfully');
  await tv.waitForFunction(()=>typeof window.TaleraLibrary?.list==='function');
  assert.equal(await tv.evaluate(()=>window.__taleraTvFrameAuthorized),false);
  assert.deepEqual(await tv.evaluate(()=>window.TaleraLibrary.list()),[]);
  assert.equal((await tv.goto(origin+'/tv')).status(),200);
  await tv.locator('#talera-tv-start').click();
  await tv.locator('#talera-tv-qr').waitFor({state:'visible',timeout:30000});
  const qr=await tv.locator('#talera-tv-qr').evaluate(c=>c.toDataURL('image/png'));
  assert.equal((await phone.goto(origin+'/present?memory='+encodeURIComponent(fixtures.id))).status(),200);
  await phone.waitForFunction(id=>window.__taleraTimelineRuntime?.currentMemory?.()?.storyId===id&&typeof window.__taleraTvControllerOpen==='function'&&Boolean(window.__taleraMoreMenu?.state?.()?.accountId),fixtures.id,{timeout:30000});
  // Supply camera pixels for the real scanner. Keep the actual QR decoder,
  // signalling API, browser WebRTC and approval buttons untouched.
  await phone.evaluate(async qr=>{
   const image=new Image();image.src=qr;await image.decode();
   const c=document.createElement('canvas');c.width=image.width;c.height=image.height;
   c.getContext('2d').drawImage(image,0,0);
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>c.captureStream(10),configurable:true});
  },qr);
  // Exercise the existing authenticated menu entry, not a bypass of it.
  await phone.evaluate(()=>window.__taleraMoreMenu.open());
  await phone.locator('#talera-more-menu [data-view="tv"]').click();
  await phone.locator('#talera-tv-controller').waitFor({state:'visible'});
  await phone.locator('#talera-tv-controller button').filter({hasText:'Scan de QR-code'}).click();
  const code=tv.locator('#talera-tv-code');
  await code.waitFor({state:'visible',timeout:30000});
  const codeText=await code.textContent();
  assert.ok(codeText&&codeText.trim().length>0);
  await phone.waitForFunction(code=>document.querySelector('#talera-tv-controller [role=status]')?.textContent.includes(code),codeText,{timeout:20000});
  await phone.locator('#talera-tv-controller button').filter({hasText:'Bevestigen'}).click();
  assert.equal(await tv.locator('#talera-tv-stage iframe').count(),0,'Both approvals are mandatory');
  await tv.locator('#talera-tv-confirm').click();
  await phone.locator('#talera-tv-controller-bar').waitFor({state:'visible',timeout:15000});
  paired=true;
  const target=tv.frameLocator('#talera-tv-stage iframe');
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
  const previousIndex=await frame.evaluate(()=>window.__taleraTimelineRuntime.currentMemory()._photoIndex||0);
  await phone.locator('#talera-tv-controller-bar button').filter({hasText:'Volgende foto'}).click();
  await frame.waitForFunction(expected=>window.__taleraTimelineRuntime?.currentMemory?.()?._photoIndex===expected,(previousIndex+1)%2,{timeout:10000});
  assert.ok(post.filter(p=>p.url==='/api/tv-pairing').every(p=>p.bytes<=16000));
  assert.equal(post.filter(p=>p.paired&&p.url==='/api/tv-pairing').length,0,'Presentation sends no central signalling traffic after pairing');
  await phone.locator('#talera-tv-controller-bar button').filter({hasText:'Stoppen'}).click();
  await tv.locator('#talera-tv-stage iframe').waitFor({state:'detached',timeout:20000});
  assert.deepEqual(await phone.evaluate(async()=> (await window.TaleraMemories.list()).map(r=>r.id).sort()),[fixtures.id,fixtures.other].sort());
  assert.equal(await tv.evaluate(async()=> (await indexedDB.databases()).length),0,'Receiver has no persistent library');
  console.log('TALERA_TV_ACTUAL_BROWSER_PASS',{samePackage:true,qrDecoded:true,bothApprovals:true,activeMemoryOnly:true,nativeBlob:true,disconnected:true,realDevicesAccepted:false});
 }finally{await owner.close();await receiver.close()}
}
