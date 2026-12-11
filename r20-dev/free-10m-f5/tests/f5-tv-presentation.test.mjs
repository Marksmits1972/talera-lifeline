import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTvPresentationSource,createTvPresentationProjection,tvPresentationRow} from '../f5-tv-presentation.mjs';
const date='2026-01-02';
const row=(id,items=[],extra={})=>({id,source:'pwa-local',date,time:'11:34:12',datePrecision:'exact',createdAt:'2026-01-02T11:34:12Z',title:'Mijn herinnering',text:'Voorbeeldverhaal',items,...extra});
const photo={key:'photo-1',kind:'photo'},video={key:'video-2',kind:'video'},voice={key:'voice-3',kind:'audio'};
const bytes=Uint8Array.from({length:200000},(_,i)=>i%251);
const file=(type,b=bytes)=>new Blob([b],{type});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){for(let i=0;i<1000;i++){if(fn())return;await sleep(1)}throw Error('test timeout')}
function fixture({library,sourceOptions={},projectionOptions={}}){
 const received=[],revoked=[],frames=[],reads=[],selections=[],commands=[];
 let source,projection,closed=false;
 const close=()=>{if(closed)return;closed=true;source?.dispose();projection?.dispose()};
 const sender={get approved(){return !closed},bufferedAmount:0,send(data){if(closed)throw Error('closed');frames.push(data);projection.receive(data)},close};
 const receiver={get approved(){return !closed},bufferedAmount:0,send(data){if(closed)throw Error('closed');received.push(data);source.receive(data)},close};
 const readLibrary={get:async id=>{reads.push(['get',id]);return library.get(id)},blob:async key=>{reads.push(['blob',key]);return library.blob(key)}};
 source=createTvPresentationSource({peer:sender,library:readLibrary,...sourceOptions});
 projection=createTvPresentationProjection({peer:receiver,onSelection:x=>selections.push(x),onCommand:x=>commands.push(x),
  createUrl:()=> 'blob:test/'+Math.random(),revokeUrl:url=>revoked.push(url),...projectionOptions});
 return {source,projection,frames,reads,selections,commands,received,revoked,close,get closed(){return closed}};
}
test('exact canonical order, cue ID and time projected; no account or unused metadata',()=>{
 const original=row('local-1',[photo,video,voice],{narrationCues:[{t:0,index:0,mediaId:'photo-1'},{t:1500,index:1,mediaId:'video-2',videoAtMs:2000}],narrationDurationMs:5000,account:'SECRET',location:{lat:1},tags:['private']});
 const projected=tvPresentationRow(original);
 assert.deepEqual(projected.items,[photo,video,voice]);assert.deepEqual(projected.narrationCues,original.narrationCues);
 assert.equal(projected.id,original.id);assert.equal(projected.narrationDurationMs,5000);
 for(const key of ['account','location','tags'])assert.ok(!(key in projected));
 assert.throws(()=>tvPresentationRow({...original,narrationCues:[{t:1,index:0,mediaId:'missing'}]}));
 assert.throws(()=>tvPresentationRow({...original,items:[photo,photo]}));
});
test('existing read shape receives only the selected memory; originals sent lazily, exact byte order, optional poster, and cleanup',async()=>{
 const story=row('local-1',[photo,video,voice],{narrationCues:[{t:0,index:0,mediaId:photo.key},{t:4000,index:1,mediaId:video.key,videoAtMs:900}],narrationDurationMs:8000});
 const next=row('local-2',[],{text:'Text only'});
 const files=new Map([[photo.key,file('image/jpeg')],[video.key,file('video/mp4')],[voice.key,file('audio/mp4')],[video.key+':phone-v1',file('image/jpeg',new Uint8Array([5,6]))]]);
 const f=fixture({library:{get:async id=>id===story.id?story:next,blob:async key=>files.get(key)}});
 try{
  await f.source.select(story.id);
  const lib=f.projection.library;
  assert.deepEqual(await lib.list(),[tvPresentationRow(story)]);
  assert.deepEqual(f.reads,[['get',story.id]]);
  assert.equal(await lib.get('local-other'),null);assert.equal(await lib.blob('other-private-file'),null);
  const originals=await Promise.all([lib.blob(photo.key),lib.blob(video.key),lib.blob(voice.key),lib.blob(video.key+':phone-v1')]);
  for(let i=0;i<3;i++){assert.deepEqual(new Uint8Array(await originals[i].arrayBuffer()),bytes);assert.equal(originals[i].type,files.get(story.items[i].key).type)}
  assert.deepEqual(new Uint8Array(await originals[3].arrayBuffer()),new Uint8Array([5,6]));
  const url=await lib.mediaUrl(photo.key);assert.ok(url.startsWith('blob:'));
  assert.equal(f.reads.filter(x=>x[1]===photo.key).length,1);
  assert.ok(f.frames.filter(x=>x instanceof ArrayBuffer).every(x=>x.byteLength<=16384));
  await f.source.command('pause');assert.deepEqual(f.commands,['pause']);assert.throws(()=>f.source.command('delete'));
  await f.source.select(next.id);
  assert.deepEqual(await lib.list(),[tvPresentationRow(next)]);assert.equal(await lib.get(story.id),null);assert.equal(await lib.blob(photo.key),null);assert.deepEqual(f.revoked,[url]);
  assert.equal(f.closed,false);
  await f.source.clear();assert.deepEqual(await lib.list(),[]);
 }finally{f.close()}
});
test('malicious TV request cannot read file outside active memory',async()=>{
 const f=fixture({library:{get:async()=>row('local-1',[photo]),blob:async()=>{throw Error('must not read')}}});
 await f.source.select('local-1');
 f.source.receive(JSON.stringify({type:'get',revision:1,request:1,key:'secret-file'}));
 assert.equal(f.closed,true);assert.deepEqual(f.reads,[['get','local-1']]);assert.deepEqual(await f.projection.library.list(),[]);
});
test('late read after selection changed is not delivered; old data and pending reads are discarded',async()=>{
 let resolveBlob;
 const wait=new Promise(resolve=>resolveBlob=resolve);
 const f=fixture({library:{get:async id=>row(id,id==='one'?[photo]:[]),blob:async()=>wait}});
 try{
  await f.source.select('one');
  const pending=f.projection.library.blob(photo.key);
  const rejected=assert.rejects(pending);
  await until(()=>f.reads.some(([action])=>action==='blob'));
  await f.source.select('two');await rejected;
  resolveBlob(file('image/jpeg'));await sleep(5);
  assert.equal(f.frames.some(x=>typeof x==='string'&&JSON.parse(x).type==='asset'),false);
  assert.deepEqual((await f.projection.library.list()).map(x=>x.id),['two']);
 }finally{f.close()}
});
test('bounded receiver rejects over-budget asset and clears projection; optional missing poster does not kill session',async()=>{
 const f=fixture({library:{get:async()=>row('local-1',[video]),blob:async key=>{if(key.endsWith(':phone-v1'))throw Error('no optional cover');return file('video/mp4')}},projectionOptions:{maxResident:1000}});
 await f.source.select('local-1');
 assert.equal(await f.projection.library.blob(video.key+':phone-v1'),null);
 assert.equal(f.closed,false);
 await assert.rejects(f.projection.library.blob(video.key));
 assert.equal(f.closed,true);assert.deepEqual(await f.projection.library.list(),[]);
});
test('voice-only and written memories do not need a visual frame',()=>{
 const v=tvPresentationRow(row('voice',[voice],{narrationDurationMs:3210}));
 assert.deepEqual(v.items,[voice]);assert.deepEqual(v.narrationCues,[]);
 assert.equal(tvPresentationRow(row('text')).items.length,0);
});
test('actual TALERA library gateway and actual independent narrator plan accept the projection unchanged',async()=>{
 const {readFile}=await import('node:fs/promises');
 const vm=await import('node:vm');
 const context=vm.createContext({Blob,URL,TextEncoder,TextDecoder,console});
 const gateway=await readFile(new URL('../f5-library-access.browser.js',import.meta.url),'utf8');
 const narrator=await readFile(new URL('../f5-independent-narrator.browser.js',import.meta.url),'utf8');
 vm.runInContext(gateway,context);vm.runInContext(narrator,context);
 const original=row('original-story',[photo,video,voice],{narrationCues:[{t:0,index:0,mediaId:photo.key},{t:1500,index:1,mediaId:video.key,videoAtMs:2700}],narrationDurationMs:5000});
 const f=fixture({library:{get:async()=>original,blob:async key=>file(key===voice.key?'audio/mp4':key===video.key?'video/mp4':'image/jpeg')}});
 try{
  await f.source.select(original.id);
  const api=context.TaleraLibraryFactory.create(f.projection.library);
  const story=await api.readStory(original.id);
  assert.equal(story.id,original.id);
  const ordered=await api.orderedMedia(original.id);
  assert.deepEqual(Array.from(ordered,x=>x.mediaId),[photo.key,video.key,voice.key]);
  assert.deepEqual(new Uint8Array(await (await api.originalBlob(voice.key)).arrayBuffer()),bytes);
  const actualPlan=context.taleraIndependentNarrationPlan({_zeroFrames:story.items.filter(x=>x.kind!=='audio'),_taleraNarrationCues:story.narrationCues});
  assert.equal(actualPlan.cues.length,2);
  assert.equal(actualPlan.cues[1].mediaId,video.key);
  assert.equal(actualPlan.cues[1].videoAtMs,2700);
  assert.equal(actualPlan.cues[1].t,1500);
  assert.equal(typeof api.save,'undefined');
 }finally{f.close()}
});

async function proveWirePriority({createTvPresentationSource,createTvPresentationProjection,Blob,TextEncoder,check}){
 const tick=async()=>{for(let i=0;i<80;i++)await Promise.resolve()};
 for(const phase of ['read','body','reset']){
  let source,projection,closed=false,resolveHeld,reads=0,commands=[];
  const frames=[],held=new Promise(r=>resolveHeld=r),raw=new Uint8Array([5,2,3,7]);
  const close=()=>{if(closed)return;closed=true;source?.dispose();projection?.dispose()};
  const sender={get approved(){return !closed},bufferedAmount:0,send(data){frames.push(data);projection.receive(data)},close};
  const receiver={get approved(){return !closed},send(data){source.receive(data)},close};
  class HeldBlob extends Blob{
   slice(...args){const part=super.slice(...args);return {arrayBuffer:async()=>{await held;return part.arrayBuffer()}}}
  }
  const normal=new Blob([raw],{type:'image/jpeg'});
  const delayed=new HeldBlob([raw],{type:'image/jpeg'});
  const library={get:async id=>({id,source:'pwa-local',date:'2026-01-02',time:'11:34:12',items:id==='one'?[{key:'image',kind:'photo'}]:[]}),
   blob:async()=>{reads++;return phase==='read'?held:delayed}};
  source=createTvPresentationSource({peer:sender,library});
  projection=createTvPresentationProjection({peer:receiver,onCommand:name=>commands.push(name)});
  try{
   await source.select('one');
   const pending=projection.library.blob('image').then(value=>({value}),error=>({error}));await tick();
   check(reads===1,'one selected original read');
   const hasAsset=()=>frames.some(x=>typeof x==='string'&&JSON.parse(x).type==='asset');
   check(hasAsset()===(phase!=='read'),'asset header only once native read is ready');
   const pause=source.command('pause'),resume=source.command('resume');
   await tick();
   if(phase==='read'){
    await pause;await resume;check(commands.join(',')==='pause,resume','commands bypass unresolved media read');
    resolveHeld(normal);
   }else{
    check(commands.length===0,'commands cannot interrupt an opened binary frame');
    if(phase==='reset'){
     await source.select('two');
     check(!!(await pending).error,'reset rejects old pending asset');
     resolveHeld();await pause;await resume;await tick();
     check(commands.length===0,'old commands never applied to new selection');
     check((await projection.library.list())[0]?.id==='two','new selection survives late old bytes');
     continue;
    }
    resolveHeld();
   }
   const result=await pending;await pause;await resume;
   check(!result.error&&result.value.size===4,'complete original received');
   check(Array.from(new Uint8Array(await result.value.arrayBuffer())).join(',')==='5,2,3,7','original bytes unchanged');
   check(commands.join(',')==='pause,resume','command order preserved');
   const assetIndex=frames.findIndex(x=>typeof x==='string'&&JSON.parse(x).type==='asset');
   const commandIndex=frames.findIndex(x=>typeof x==='string'&&JSON.parse(x).type==='command');
   check(phase==='read'?commandIndex<assetIndex:commandIndex>assetIndex+1,'wire order at safe boundary');
   check(!closed,'projection remains valid');
  }finally{close()}
 }
}

test('A15: commands bypass held media read but never interrupt a binary frame or cross selection revisions',async()=>{
 await proveWirePriority({createTvPresentationSource,createTvPresentationProjection,Blob,TextEncoder,check:(value,message)=>assert.ok(value,message)});
});
