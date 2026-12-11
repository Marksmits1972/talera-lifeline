// Exercise the actual emitted product routines with delayed I/O and closure.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {boundPresentationMediaReads} from './f5-edit-return.mjs';
import {referencePages,verifiedPublicScripts} from './generated/public-template-map.mjs';
const load=route=>readFileSync('r20-dev/free-10m-delivery/public'+referencePages[route],'utf8');
const present=load('/present'),home=load('/mijn-leven');
const slice=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert.ok(i>=0&&j>i);return s.slice(i,j)};

// Exercise the freshly emitted candidate; never substitute a test player.
const posterHtml=present;
const posterLifetime=slice(posterHtml,'const f5OptionalPosterJobs=new Set();',' // Keep up to five first-frame object URLs');
assert.ok(posterHtml.includes('f5CancelObsoletePosterWork(memory?.id??null)')&&
 posterHtml.includes('f5PresentationClosed=true;f5CancelObsoletePosterWork(null)'));
function posterFixture(){
 const state={id:'video-one',reads:[],decodes:[],urls:[],writes:[],revoked:[]};
 const document={hidden:false},memory={id:state.id,_photoIndex:0,photos:['existing-cover']},frame={key:'original-id',kind:'video',url:null},urls=[];
 const loaded=new Map([[memory.id,urls]]),runtime={currentMemory:()=>({id:state.id})};
 const library={blob:key=>new Promise(resolve=>state.reads.push({key,resolve}))};
 const store={makeVideoPoster:(original,signal)=>new Promise(resolve=>state.decodes.push({original,signal,resolve})),
  cacheVideoPoster:async(key,blob,signal)=>{state.writes.push({key,blob,signal});return true}};
 const api=new Function('store','presentationLibrary','runtime','window','document','URL','loaded','f5CurrentHydration','AbortController',
   posterLifetime+';return {cover:taleraClosedMakeCover,cancel:f5CancelObsoletePosterWork,remaining:()=>f5OptionalPosterJobs.size}')(
   store,library,runtime,{},document,{createObjectURL:b=>{state.urls.push(b);return 'blob:cover'},revokeObjectURL:u=>state.revoked.push(u)},
   loaded,m=>state.id===m.id,AbortController);
 return {state,memory,frame,urls,api,document,run:()=>api.cover(memory,frame,0,urls),
  switchTo:id=>{state.id=id;api.cancel(id)},tick:()=>new Promise(r=>setImmediate(r))};
}
const originalPosterSource=new Blob(['exact original'],{type:'video/mp4'}),decodedPoster=new Blob(['derived JPEG'],{type:'image/jpeg'});
{
 const f=posterFixture(),work=f.run();assert.equal(f.state.reads.length,1);
 f.switchTo('another-story');f.state.reads[0].resolve(originalPosterSource);await work;
 assert.equal(f.state.decodes.length,0,'late original must not start a retired hidden decoder');
 assert.equal(f.api.remaining(),0);assert.equal(f.state.urls.length,0);
}
{
 const f=posterFixture(),work=f.run();f.state.reads[0].resolve(originalPosterSource);await f.tick();
 assert.equal(f.state.decodes.length,1);const job=f.state.decodes[0];assert.strictEqual(job.original,originalPosterSource);
 f.switchTo(f.memory.id);assert.equal(job.signal.aborted,false,'same selected story keeps its optional work');
 f.switchTo('another-story');assert.equal(job.signal.aborted,true,'abort the old native poster immediately');
 job.resolve(decodedPoster);await work; // native result that ignores cancellation must be discarded
 assert.equal(f.state.urls.length,0);assert.equal(f.state.writes.length,0);assert.deepEqual(f.memory.photos,['existing-cover']);
 assert.equal(f.api.remaining(),0);
}
{
 const f=posterFixture(),work=f.run();f.state.reads[0].resolve(originalPosterSource);await f.tick();
 f.state.decodes[0].resolve(decodedPoster);assert.equal(await work,'blob:cover');
 assert.deepEqual(f.urls,['blob:cover']);assert.equal(f.state.writes.length,1);assert.equal(f.state.writes[0].signal.aborted,false);
 assert.equal(f.api.remaining(),0,'no retained finished decoder jobs');
}
{
 const f=posterFixture(),work=f.run();f.state.reads[0].resolve(originalPosterSource);await f.tick();
 f.document.hidden=true;f.api.cancel(null);assert.equal(f.state.decodes[0].signal.aborted,true);
 f.state.decodes[0].resolve(decodedPoster);await work;assert.equal(f.state.urls.length,0);assert.equal(f.api.remaining(),0);
}
console.log('TALERA_OPTIONAL_POSTER_SELECTION_LIFETIME_PASS: late original skipped, detached decoder canceled, stale pixels ignored, valid selected poster preserved');
const readWarm=slice(present,' async function warmFirstPhoto(memory,decodeMissingVideo=true){',' window.__taleraAdoptPlayedCover=');
let reads=0,release,revoked=[];
const store={displayUrl:async()=>{reads++;return new Promise(r=>release=r)}};
const create=new Function('store','URL','Blob',`
 const presentationLibrary=store;
 let f5PresentationClosed=false;
 const f5WarmReads=new Map();
 const f5TouchFrames=()=>{};
 ${readWarm}
 return {read:warmFirstPhoto,close:()=>{f5PresentationClosed=true}};
`);
const memory={id:'pwa:local-test',_taleraLocal:true,_zeroItems:[{kind:'photo',key:'media-original'}],photos:[]};
const api=create(store,{revokeObjectURL:u=>revoked.push(u)},Blob);
const a=api.read(memory,false),b=api.read(memory,false);
assert.equal(reads,1);release('blob:one');await Promise.all([a,b]);
assert.equal(memory.image,'blob:one');assert.equal(memory._taleraFirstWarm.key,'media-original');
const late={...memory,id:'pwa:local-second',_taleraFirstWarm:null,image:null};
const c=api.read(late,false);api.close();release('blob:late');await c;
assert.deepEqual(revoked,['blob:late']);assert.equal(late.image,null);
assert.equal(late._taleraFirstWarm,null);

const display=slice(home,'const f5DisplayReads=new Map();','async function f5ReadDisplayBlob(key){');
let displayReads=0,finish;
const shared=new Function('f5ReadDisplayBlob','window',display+';return displayBlob')(
 key=>{displayReads++;return new Promise(resolve=>finish=resolve)},{addEventListener(){}});
const first=shared('one'),second=shared('one');
assert.equal(displayReads,1);const blob=new Blob(['original']);finish(blob);
assert.equal(await first,blob);assert.equal(await second,blob);
const third=shared('one');assert.equal(displayReads,2,'Do not retain stale completed reads');finish(blob);await third;
const catalog=slice(home,'let f5CatalogRead=null;','async function f5ReadCatalog(){');
let scans=0,done;
const doc={readyState:'loading'};
const list=new Function('document','f5ReadCatalog',catalog+';return list')(doc,()=>{scans++;return new Promise(r=>done=r)});
const l1=list(),l2=list();assert.equal(scans,1);done([{id:'local-test'}]);
const [rows1,rows2]=await Promise.all([l1,l2]);rows1[0].id='changed';assert.equal(rows2[0].id,'local-test');
doc.readyState='complete';const l3=list();assert.equal(scans,2);done([{id:'after-write'}]);assert.equal((await l3)[0].id,'after-write');
assert.ok(!home.includes('const prepared=await Promise.all(own.map(async m=>{'));
assert.ok(home.includes('const showCount=own.length;')&&home.includes('const candidates=memories.filter(m=>m.image||m.key);'));
const boot=slice(present,'   const center=selected?.ms??runtime.currentMemory()?.ms??Date.now();','   if(selected){');
const start=boot.indexOf('   runtime.registerMemories(memories);');assert.ok(start>=0);
const before=boot.replace('   runtime.registerMemories(memories);','   await Promise.all(near.map(m=>warmFirstPhoto(m,false)));\n   runtime.registerMemories(memories);');
assert.notEqual(before,boot);
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
const selected={id:'pwa:selected',ms:100,tags:[]},memories=[selected,{id:'pwa:slow',ms:99,tags:[]}];
async function measure(code){
 const state={calls:[],registered:0};const t=performance.now();
 const run=new AsyncFunction('selected','runtime','memories','warmFirstPhoto','location','URLSearchParams','f5PresentationClosed',code);
 await run(selected,{currentMemory:()=>null,registerMemories:()=>state.registered++},memories,m=>{state.calls.push(m.id);return new Promise(r=>setTimeout(r,m===selected?15:120))},{search:''},URLSearchParams,false);
 return {ms:Math.round(performance.now()-t),calls:state.calls.length,registered:state.registered};
}
const baseline=await measure(before),candidate=await measure(boot);
assert.equal(baseline.calls,2);assert.equal(candidate.calls,0);assert.equal(candidate.registered,1);
assert.ok(candidate.ms+50<baseline.ms,'No media read may control metadata registration');
// A selected cover that never settles must not prevent metadata registration.
{
 let registered=0,coverReads=0;
 const run=new AsyncFunction('selected','runtime','memories','warmFirstPhoto','location','URLSearchParams','f5PresentationClosed',boot);
 const runtime={currentMemory:()=>selected,registerMemories:rows=>{assert.strictEqual(rows,memories);registered++}};
 const hold=()=>{coverReads++;return new Promise(()=>{})};
 const active=run(selected,runtime,memories,hold,{search:''},URLSearchParams,false);
 assert.equal(registered,1,'Metadata registration must not await the selected cover');
 assert.equal(coverReads,0,'Active hydration, not boot registration, owns cover reads');
 await active;
 await run(selected,runtime,memories,hold,{search:''},URLSearchParams,true);
 assert.equal(registered,1,'Closed presentation must not register memories');
 assert.equal(coverReads,0);
}
console.log('TALERA_PERFORMANCE_CONTROLLED_SOURCE_TEST',JSON.stringify({baseline,candidate,duplicateCoverReads:1,lateUrlRevoked:true,coalescedDisplayReads:true,bootCatalogScans:1,postBootFresh:true,syntheticDelayOnly:true}));

const topic=slice(home,'let rows=[],urls=[],active=null,lastFocused=null,homeTopicClosed=false;','const close=()=>');
const listeners={},revokedTopic=[],timers=[];
let observer;
const TopicObserver=class{
 constructor(fn){this.fn=fn;observer=this;this.nodes=new Set()}
 observe(i){this.nodes.add(i)} unobserve(i){this.nodes.delete(i)} disconnect(){this.nodes.clear()}
};
const topicApi=new Function('IntersectionObserver','sheet','window','URL','setTimeout','clearTimeout',topic+';return {queueTopicThumb,escapeUrls,retain:(url,img)=>urls.push({url,img})}')(
 TopicObserver,{}, {addEventListener:(name,fn)=>listeners[name]=fn},
 {revokeObjectURL:u=>revokedTopic.push(u)},fn=>{timers.push(fn);return timers.length},()=>{});
const tile={isConnected:true},panel={isConnected:true},discarded={isConnected:false};
let started=0,finished=[];
const work=()=>{started++;return new Promise(r=>finished.push(r))};
topicApi.retain('blob:grid',tile);topicApi.retain('blob:panel',panel);
topicApi.queueTopicThumb(tile,work,false);topicApi.queueTopicThumb(discarded,work,false);topicApi.queueTopicThumb(panel,work,true);
assert.equal(started,0);assert.ok(observer.nodes.has(panel));
timers.shift()();assert.equal(started,1);
observer.fn([{target:panel,isIntersecting:true}]);timers.shift()();assert.equal(started,2);
panel.isConnected=false;topicApi.escapeUrls();assert.deepEqual(revokedTopic,['blob:panel']);
listeners.pagehide();assert.deepEqual(revokedTopic,['blob:panel','blob:grid']);
finished.forEach(r=>r());await Promise.resolve();
console.log('TALERA_TOPIC_VISIBLE_QUEUE_AND_URL_OWNERS_PASS');


const hydrationHelpers=slice(present,' let f5PreparedOrdinaryOriginal=null,f5OrdinaryOriginalBusy=false;',' let currentPresentation=null');
const hydration=slice(present,' async function hydrate(memory){',' function disposePresentation(){');
const control={current:null,read:[],voiceReads:[],revoked:[],slow:null,voice:null,settled:0,covers:0};
const hydrationApi=new Function('control','URL','Blob',`
 let f5PresentationClosed=false;
 const loaded=new Map(),pending=new Map();
 const runtime={currentMemory:()=>control.current,settlePhoto:()=>control.settled++,writeMemory:()=>{}};
 const store={displayUrl:()=>{}};
 const document={hidden:false},window={};
 const presentationLibrary={
  displayUrl(key){control.read.push(key);return key==='slow'?new Promise(r=>control.slow=r):Promise.resolve('blob:'+key)},
  blob(key){control.voiceReads.push(key);return key==='voice'?new Promise(r=>control.voice=r):Promise.resolve(new Blob(['voice']))}
 };
 const f5TouchFrames=()=>{};
 const warmFirstPhoto=async()=>{},placeholder='placeholder',videoPoster='poster',taleraClosedMakeCover=()=>control.covers++;
 ${hydrationHelpers}
 ${hydration}
 return {hydrate,voice:f5ReadActiveVoice,loaded,pending,switchTo:m=>{control.current=m;if(f5VoiceRead&&f5VoiceRead.id!==m?.id)f5VoiceRead=null}};
`)(control,{revokeObjectURL:u=>control.revoked.push(u)},Blob);
const makeStory=(id,keys)=>({id,_taleraLocal:true,_photoLoading:true,_taleraFirstWarm:{key:keys[0].key,url:'blob:cover'},_zeroItems:keys});
const old=makeStory('old',[{kind:'photo',key:'first'},{kind:'photo',key:'slow'},{kind:'photo',key:'unneeded'},{kind:'audio',key:'voice'}]);
const current=makeStory('current',[{kind:'photo',key:'first'},{kind:'photo',key:'active'},{kind:'audio',key:'voice2'}]);
hydrationApi.switchTo(old);const slowHydration=hydrationApi.hydrate(old);await Promise.resolve();await Promise.resolve();
assert.deepEqual(control.read,['slow']);assert.deepEqual(control.voiceReads,['voice']);
hydrationApi.switchTo(current);control.slow('blob:obsolete');await slowHydration;
assert.deepEqual(control.revoked,['blob:obsolete'],'do not revoke the visible warmed cover');
assert.equal(old._photoLoading,true);assert.ok(!hydrationApi.loaded.has(old.id));assert.ok(!control.read.includes('unneeded'));
control.voice(new Blob(['old']));await new Promise(r=>setTimeout(r,0));
await hydrationApi.hydrate(current);assert.equal(current._photoLoading,false);
assert.deepEqual(control.voiceReads,['voice','voice2']);
const voice=await hydrationApi.voice(current,'voice2');assert.equal(await voice.text(),'voice');assert.equal(control.voiceReads.length,2);
const ordinaryVideo={id:'active-video',_taleraLocal:true,_photoLoading:true,_zeroItems:[{key:'video-no-poster',kind:'video'}]};
hydrationApi.switchTo(ordinaryVideo);await hydrationApi.hydrate(ordinaryVideo);
assert.equal(ordinaryVideo._zeroFrames[0].url,null);
assert.equal(control.covers,0,'Do not start a competing hidden decoder for the active ordinary original');

// A27: exact generated owner narration with first photo and later cached
// video stills. Neither a never-returning still nor a stale result owns play.
const a27Adoption=slice(present,' window.__taleraAdoptPlayedCover=',' function f5ScheduleWarm(){');
const a27Activate=slice(present,' function activate(memory){',' // The RH19 photo gesture picker');
function laterPosterFixture(guest=false){
 const control={current:null,requests:[],writes:[],starts:[],revoked:[],covers:0};
 const window={TaleraGuestOneMemory:guest,__taleraOrdinaryActivate:m=>control.starts.push(m.id)};
 const loaded=new Map(),pending=new Map(),document={hidden:false};let api;
 const runtime={currentMemory:()=>control.current,settlePhoto(){},writeMemory:m=>{control.writes.push(m.id);api.activate(m)}};
 const presentationLibrary={displayUrl:async key=>control.missingPhoto?null:'blob:'+key,blob:key=>{
  if(key.endsWith(':phone-v1'))return new Promise(resolve=>control.requests.push({key,resolve}));
  return Promise.resolve(new Blob(['voice'],{type:'audio/mp4'}));
 }};
 const context={window,document,loaded,pending,runtime,presentationLibrary,store:{displayUrl(){}},
  URL:{createObjectURL:blob=>'blob:'+blob.type+':'+blob.size,revokeObjectURL:u=>control.revoked.push(u)},
  f5PresentationClosed:false,warmFirstPhoto:async()=>{},placeholder:'placeholder',videoPoster:'poster',
  f5TouchFrames(){},taleraClosedMakeCover(){control.covers++},f5CancelObsoletePosterWork(){},
  taleraIndependentNarrator:{stop(){}},disposePresentation(){},activeId:null,present:m=>control.starts.push(m.id)};
 api=new Function(...Object.keys(context),hydrationHelpers+a27Adoption+hydration+a27Activate+
  ';return {activate,close:()=>{f5PresentationClosed=true;f5DeferredPosterNext=null}};')(...Object.values(context));
 const memory=(id,extra={})=>({id,_taleraLocal:true,_photoLoading:true,
  _zeroItems:[{key:id+':photo',kind:'photo'},{key:id+':v1',kind:'video'},{key:id+':v2',kind:'video'},{key:id+':voice',kind:'audio'}],
  _taleraFirstWarm:{key:id+':photo',url:'blob:'+id+':photo'},
  _taleraNarrationCues:[{index:0,t:0,mediaId:id+':photo'},{index:1,t:3000,mediaId:id+':v1'}],...extra});
 return {control,api,memory,select:m=>{control.current=m;api.activate(m)}};
}
const a27Tick=()=>new Promise(r=>setImmediate(r));
{
 const f=laterPosterFixture(),m=f.memory('a');f.select(m);await a27Tick();
 assert.equal(m._photoLoading,false);assert.ok(f.control.starts.includes('a'),'later still cannot hold the narrator start');
 assert.deepEqual(m._zeroFrames.map(x=>x.key),['a:photo','a:v1','a:v2']);
 assert.deepEqual(f.control.requests.map(x=>x.key),['a:v1:phone-v1']);assert.equal(f.control.covers,0);
 const starts=f.control.starts.length;
 f.control.requests[0].resolve(new Blob(['still'],{type:'image/jpeg'}));await a27Tick();
 assert.equal(m._zeroFrames[1].url,'blob:image/jpeg:5');assert.equal(m.photos[1],'blob:image/jpeg:5');
 assert.equal(f.control.requests[1].key,'a:v2:phone-v1');f.control.requests[1].resolve(null);await a27Tick();
 assert.equal(f.control.starts.length,starts,'late thumbnail must not restart narration');
}
{
 const f=laterPosterFixture(),a=f.memory('a'),b=f.memory('b');f.select(a);await a27Tick();f.select(b);await a27Tick();
 assert.ok(f.control.starts.includes('b'));assert.equal(b._photoLoading,false);
 assert.equal(f.control.requests.length,1,'one optional read, even across a story switch');
 f.control.requests[0].resolve(new Blob(['old'],{type:'image/jpeg'}));await a27Tick();
 assert.equal(a._zeroFrames[1].url,null);assert.equal(f.control.requests[1].key,'b:v1:phone-v1');
 f.api.close();f.control.requests[1].resolve(new Blob(['new'],{type:'image/jpeg'}));await a27Tick();
 assert.equal(b._zeroFrames[1].url,null);assert.equal(f.control.requests.length,2);
}
for(const mode of ['guest','first-video-cue','received','ordinary','missing-photo']){
 const f=laterPosterFixture(mode==='guest'),m=f.memory('a',mode==='first-video-cue'?{_taleraNarrationCues:[{t:0,index:1,mediaId:'a:v1'}]}:
  mode==='received'?{_taleraReceived:true}:mode==='ordinary'?{_zeroItems:[{key:'a:photo',kind:'photo'},{key:'a:v1',kind:'video'},{key:'a:v2',kind:'video'}]}:
  mode==='missing-photo'?{_taleraFirstWarm:null}:{});
 if(mode==='missing-photo')f.control.missingPhoto=true;
 f.select(m);await a27Tick();assert.equal(m._photoLoading,true,mode);assert.equal(f.control.starts.length,0,mode);
 f.control.requests[0].resolve(null);await a27Tick();f.control.requests[1].resolve(null);await a27Tick();
 assert.equal(m._photoLoading,false,mode);assert.ok(f.control.starts.includes('a'),mode);
}
console.log('TALERA_A27_LATER_OWNER_NARRATION_STILL_NONBLOCKING_PASS');

const ordinaryReadHelpers=slice(present,' let f5PreparedOrdinaryOriginal=null,f5OrdinaryOriginalBusy=false;',' let f5VoiceRead=null,f5VoiceBusy=false;');
function earlyOriginalFixture(){
 const state={current:null,calls:[],requests:[]},document={hidden:false},window={};
 const library={blob(key){state.calls.push(key);return new Promise((resolve,reject)=>state.requests.push({resolve,reject}))}};
 const api=new Function('presentationLibrary','document','window','f5CurrentHydration','Blob',
   ordinaryReadHelpers+';return {prepare:f5PrepareOrdinaryOriginal,read:f5ReadPreparedOrdinaryOriginal,clear:f5ClearPreparedOrdinaryOriginal,retained:()=>f5PreparedOrdinaryOriginal?.id??null}')(
   library,document,window,m=>m.id===state.current,Blob);
 const memory=(id,items=[{kind:'video',key:id+':0'},{kind:'photo',key:id+':1'}])=>({id,_zeroItems:items});
 return {state,document,window,api,memory,select:m=>{state.current=m?.id;api.clear(m?.id??null)}};
}
{
 const f=earlyOriginalFixture(),m=f.memory('active');
 f.select(m);f.api.prepare(m);f.api.prepare(m);
 assert.deepEqual(f.state.calls,['active:0'],'one early original read, never read next media');
 const pending=f.api.read(m,'active:0');
 assert.equal(f.api.retained(),null,'consumption releases the preparation entry');
 const original=new Blob(['exact video'],{type:'video/mp4'});
 f.state.requests.shift().resolve(original);
 assert.strictEqual(await pending,original);
 assert.deepEqual(f.state.calls,['active:0'],'no duplicate read when the player consumes the prepared original');
}
{
 const f=earlyOriginalFixture(),a=f.memory('abandoned'),b=f.memory('other');
 f.select(a);f.api.prepare(a);f.select(b);f.api.prepare(b);
 assert.equal(f.api.retained(),null);
 assert.deepEqual(f.state.calls,['abandoned:0'],'one speculative read at a time; no queued work behind stale selection');
 f.state.requests.shift().resolve(new Blob(['abandoned']));await new Promise(r=>setImmediate(r));
 const active=f.api.read(b,'other:0');assert.deepEqual(f.state.calls,['abandoned:0','other:0']);
 const original=new Blob(['other']);f.state.requests.shift().resolve(original);assert.strictEqual(await active,original);
}
{
 const f=earlyOriginalFixture(),m=f.memory('retry');f.select(m);f.api.prepare(m);
 const pending=f.api.read(m,'retry:0');f.state.requests.shift().reject(Error('temporary read error'));
 await new Promise(r=>setImmediate(r));assert.deepEqual(f.state.calls,['retry:0','retry:0']);
 const original=new Blob(['valid read']);f.state.requests.shift().resolve(original);assert.strictEqual(await pending,original);
}
{
 const f=earlyOriginalFixture(),m=f.memory('skip');
 f.select(m);f.api.prepare({...m,_taleraReceived:true});
 f.api.prepare(f.memory(m.id,[{kind:'video',key:'single'}]));
 f.api.prepare(f.memory(m.id,[{kind:'photo',key:'first'},{kind:'video',key:'next'}]));
 f.api.prepare(f.memory(m.id,[...m._zeroItems,{kind:'audio',key:'voice'}]));
 f.document.hidden=true;f.api.prepare(m);f.document.hidden=false;
 f.window.__taleraSharePauseActive=true;f.api.prepare(m);f.window.__taleraSharePauseActive=false;
 assert.deepEqual(f.state.calls,[]);
 f.api.prepare(m);f.api.clear();assert.equal(f.api.retained(),null);
 f.state.requests.shift().resolve(new Blob(['closed']));await new Promise(r=>setImmediate(r));
 assert.equal(f.api.retained(),null);
}
const ordinaryPrepareAt=hydration.indexOf('f5PrepareOrdinaryOriginal(memory)');
const orderedVisualPlanAt=hydration.indexOf("const visualItems=memory._zeroItems.filter(x=>x.kind!=='audio')");
const firstFrameReadAt=hydration.indexOf('for(const item of visualItems)');
assert.ok(ordinaryPrepareAt>=0&&orderedVisualPlanAt>ordinaryPrepareAt&&firstFrameReadAt>orderedVisualPlanAt,
 'Ordinary original preparation must precede the same ordered visual-frame reads');
console.log('TALERA_SELECTED_ORDINARY_ORIGINAL_READ_AHEAD_PASS: exact Blob identity, one pending read, stale release, failed-read fallback, no received or narrated prefetch');
console.log('TALERA_ACTIVE_FRAME_AND_VOICE_PREPARATION_PASS: superseded second cover released, no third cover read, active audio read once and prepared without early playback');
const year=slice(home,'let homeClosed=false;','const render=(year,moveHero)=>');
const yearTimers=new Map();let yearTimerId=0,yearJobs=0;
const yearApi=new Function('window','releaseHomePhoto','setTimeout','clearTimeout','let homePhotoRequest=0;'+year+';return {resetYearThumbs,pumpYearThumbs,push:job=>yearThumbQueue.push(job)}')(
 {addEventListener(){}},()=>{},fn=>{yearTimers.set(++yearTimerId,fn);return yearTimerId},id=>yearTimers.delete(id));
const oldImage={isConnected:true},newImage={isConnected:true};
yearApi.push({img:oldImage,run:async()=>{yearJobs+=100}});yearApi.pumpYearThumbs(65);
yearApi.resetYearThumbs();assert.equal(yearTimers.size,0);
yearApi.push({img:newImage,run:async()=>{yearJobs++}});yearApi.pumpYearThumbs(65);
for(const fn of yearTimers.values())fn();
assert.equal(yearJobs,1,'only latest year loads after input debounce');
console.log('TALERA_YEAR_COVER_REPLACE_QUEUE_PASS');
const originalRead=slice(present,'const f5OriginalReads=new Map();','async function f5ReadOriginalBlob(key){');
const originalFactory=new Function('f5ReadOriginalBlob','window',originalRead+';return blob');
let originalCalls=0;const originalResolvers=[];
const originalMock=()=>{originalCalls++;return new Promise(r=>originalResolvers.push(r))};
const accountOne=originalFactory(originalMock,{addEventListener(){}});
const accountTwo=originalFactory(originalMock,{addEventListener(){}});
const key='local-technical:0',canonicalA=accountOne(key),canonicalB=accountOne(key),distinctAccount=accountTwo(key);
assert.equal(originalCalls,2,'same account and original: one read; another scope: separate read');
const bytes1=new Blob(['canonical-original']),bytes2=new Blob(['another-account']);
originalResolvers.shift()(bytes1);originalResolvers.shift()(bytes2);
assert.strictEqual(await canonicalA,bytes1);assert.strictEqual(await canonicalB,bytes1);assert.strictEqual(await distinctAccount,bytes2);
const sidecarA=accountOne(key+':phone-v1'),sidecarB=accountOne(key+':phone-v1');
assert.equal(originalCalls,4,'Do not conflate mutable sidecar read and new write');
originalResolvers.shift()(bytes1);originalResolvers.shift()(bytes1);await Promise.all([sidecarA,sidecarB]);
const freshCanonical=accountOne(key);assert.equal(originalCalls,5,'No cache after completed original read');
originalResolvers.shift()(bytes1);await freshCanonical;
console.log('TALERA_CANONICAL_ORIGINAL_SINGLE_FLIGHT_PASS');

// Extract the actual emitted ordinary player, not a model implementation.
// A simulated native startup error / non-settling play promise must not
// trigger another IDB read, change the node or allow an obsolete restart.
const ordinaryStartup=slice(present,'  let f5OrdinaryStartupCancel=null;','  function showPhoto(memory,index,manual=false){');
function startupFixture(){
 const original=new Blob(['original bytes'],{type:'video/mp4'}),timers=new Map(),events=[],plays=[];
 let next=0,reads=0,created=0,current;
 const memory={id:'one',_taleraLocal:true,_photoIndex:0,_zeroFrames:[{kind:'video',key:'original-id'}],photos:['placeholder']};
 current=memory;
 const stage={appendChild(v){v.parentElement=this;events.push('attach')}};
 const video={style:{},paused:true,readyState:0,videoWidth:0,videoHeight:0,ended:false,parentElement:null,
  get isConnected(){return !!this.parentElement},get currentSrc(){return this.src||''},
  setAttribute(){},pause(){this.paused=true;events.push('pause')},
  removeAttribute(n){if(n==='src'){events.push('remove:'+this.src);this.src=''}},
  load(){this.readyState=0;this.videoWidth=0;this.error=null;events.push('load:'+this.src)},
  remove(){this.parentElement=null;events.push('detach')},
  play(){events.push('play:'+this.src);return new Promise((resolve,reject)=>plays.push({resolve,reject}))}};
 const document={getElementById:id=>id==='photoStage'?stage:null,createElement:tag=>{assert.equal(tag,'video');created++;return video}};
 const window={TaleraLibrary:{blob:async key=>{assert.equal(key,'original-id');reads++;return original}},
  __taleraTryMissingPosterAfterFailure:()=>events.push('fallback')};
 const api=new Function('window','document','URL','setTimeout','clearTimeout','runtime','navigator','Blob',`
 let ordinaryVideo=null,ordinaryVideoUrl=null,ordinaryVideoToken=0,ordinaryVideoOwner='',ordinaryVideoKey='',
     ordinaryNativeAudioSession=null,ordinaryRecoverSound=null,ordinarySoundOwner=null,ordinaryVideoBridge=null;
 const ordinaryMemory=()=>true,ordinarySoundHint=()=>{},clearOrdinaryVideoBridge=()=>{},showPhoto=()=>{};
 ${ordinaryStartup}
 return {play:playOrdinaryVideo,close:closeOrdinaryVideo};`)(window,document,{
  createObjectURL(b){assert.strictEqual(b,original);const url='blob:fixture-'+(++next);events.push('create:'+url);return url},
  revokeObjectURL:u=>events.push('revoke:'+u)
 },fn=>{const id=++next;timers.set(id,fn);return id},id=>timers.delete(id),{currentMemory:()=>current},{},Blob);
 const tick=()=>{const first=timers.entries().next().value;assert.ok(first,'Expected one bounded startup timer');timers.delete(first[0]);first[1]()};
 const micro=()=>new Promise(r=>setImmediate(r));
 return {api,memory,video,plays,events,timers,tick,micro,frameReady:m=>window.__taleraF5DirectOrdinaryFrameReady(m),metrics:()=>({reads,created}),
  switchAway:()=>{current={id:'other'}},ready:()=>{video.readyState=4;video.videoWidth=96;video.videoHeight=96;video.onloadeddata?.()}};
}
{
 const f=startupFixture();f.api.play(f.memory,0);await f.micro();
 assert.deepEqual(f.metrics(),{reads:1,created:1});assert.equal(f.timers.size,1);
 const first=f.video.src;f.video.error={code:4};f.video.onerror();assert.notEqual(f.video.src,first);
 assert.ok(f.events.indexOf('remove:'+first)<f.events.indexOf('revoke:'+first));
 assert.deepEqual(f.metrics(),{reads:1,created:1});assert.equal(f.timers.size,1);
 f.plays[0].reject(Object.assign(Error('stale native play'),{name:'NotSupportedError'}));await f.micro();
 f.video.onerror(); // queued old error event, no current MediaError
 assert.equal(f.timers.size,1);assert.ok(!f.events.includes('fallback'));
 assert.equal(f.plays.length,1,'Retry must select native source before requesting play again');
 f.video.onloadedmetadata();assert.equal(f.plays.length,2);
 f.ready();f.plays[1].resolve();await f.micro();assert.equal(f.timers.size,0);
 assert.equal(f.events.filter(x=>x.startsWith('create:')).length,2);
 // A real error after the first frame must use the existing fallback, NOT restart playback.
 f.video.error={code:3};f.video.onerror();assert.ok(f.events.includes('fallback'));assert.equal(f.events.filter(x=>x.startsWith('create:')).length,2);
}
{
 const f=startupFixture();f.api.play(f.memory,0);await f.micro();
 f.tick();assert.equal(f.timers.size,1);f.tick();assert.equal(f.timers.size,0);
 assert.ok(f.events.includes('fallback'));assert.deepEqual(f.metrics(),{reads:1,created:1});
 assert.equal(f.events.filter(x=>x.startsWith('create:')).length,2);
}
{
 const f=startupFixture();f.api.play(f.memory,0);await f.micro();
 f.switchAway();f.api.close(true);assert.equal(f.timers.size,0);
 f.plays[0].reject(Object.assign(Error('late error'),{name:'NotSupportedError'}));await f.micro();
 assert.equal(f.events.filter(x=>x.startsWith('create:')).length,1);assert.ok(!f.events.includes('fallback'));
}
{
 const f=startupFixture();f.api.play(f.memory,0);await f.micro();
 const original=f.video.src;f.api.close();
 assert.ok(f.events.indexOf('remove:'+original)<f.events.indexOf('load:'));
 assert.ok(f.events.indexOf('load:')<f.events.indexOf('detach'));
 assert.ok(f.events.indexOf('detach')<f.events.indexOf('revoke:'+original));
 assert.equal(f.timers.size,0);
}
console.log('TALERA_NATIVE_STARTUP_RETRY_PASS: one original read, one attached player, at most one startup retry, safe URL release, late play ignored, no restart after first frame');

// Use the actual emitted ordinary-player predicate, not a generic DOM
// readiness check. It must only reveal the current native original.
{
 const f=startupFixture();f.api.play(f.memory,0);await f.micro();
 assert.equal(f.frameReady(f.memory),false,'Undecoded original must not release direct entry');
 f.ready();assert.equal(f.frameReady(f.memory),true,'Decoded exact attached original should release direct entry');
 f.memory._zeroFrames[0].key='wrong';assert.equal(f.frameReady(f.memory),false,'Wrong media identity cannot reveal');
 f.memory._zeroFrames[0].key='original-id';f.video.ended=true;assert.equal(f.frameReady(f.memory),false,'Ended clip cannot reveal');
 f.video.ended=false;f.video.error={code:4};assert.equal(f.frameReady(f.memory),false);
 f.video.error=null;f.video.style.display='none';assert.equal(f.frameReady(f.memory),false,'Retired player cannot reveal');
 f.video.style.display='';f.switchAway();assert.equal(f.frameReady(f.memory),false,'Superseded story cannot reveal');
 f.api.close();assert.equal(f.frameReady(f.memory),false,'Detached player cannot reveal');
}
// Execute the existing Worker-generated direct-entry guard with controlled
// actual readiness. Preserve its photo/text paths, protected requested ID
// and two-frame anti-flash handoff; video readiness is additive only.
{
 const worker=readFileSync(new URL('./f5-worker.mjs',import.meta.url),'utf8');
 const target='local-test123';
 const guardSource=slice(worker,'function hideUnselectedEntryPhoto(html,requestUrl){','const AUTH_PATHS=');
 const guard=guardSource.slice(guardSource.indexOf('const js=String.raw`')+'const js=String.raw`'.length,guardSource.indexOf('`;',guardSource.indexOf('const js=String.raw`')));
 function entry(kind='video'){
  const memory={id:'pwa:'+target,storyId:target,_taleraLocal:true,_photoLoading:false,_zeroItems:kind==='text'?[]:[{kind}],image:'blob:expected'};
  let selected=memory,hidden=false,poll=null,ready=false,cleared=false;const raf=[],timeouts=[];
  const front={getAttribute:()=>front.src,src:null,complete:false,naturalWidth:0};
  const window={__taleraTimelineRuntime:{currentMemory:()=>selected},__taleraF5DirectOrdinaryFrameReady:m=>ready&&m===memory,addEventListener(){}};
  const document={currentScript:{dataset:{memory:target}},documentElement:{classList:{add:()=>{hidden=true},remove:()=>{hidden=false}}},getElementById:id=>id==='memoryPhotoA'?front:null};
  new Function('window','document','setInterval','clearInterval','requestAnimationFrame','setTimeout',guard)(window,document,fn=>{poll=fn;return 1},()=>{cleared=true},fn=>raf.push(fn),fn=>timeouts.push(fn));
  return {memory,front,hidden:()=>hidden,cleared:()=>cleared,poll:()=>poll(),settle:()=>{while(raf.length)raf.shift()()},ready:()=>{ready=true},away:()=>{selected={id:'other',storyId:'other',_photoLoading:false,_zeroItems:[{kind:'video'}]}}};
 }
 let e=entry();assert.equal(e.hidden(),true);e.poll();assert.equal(e.hidden(),true);
 e.ready();e.poll();assert.equal(e.hidden(),true);e.settle();assert.equal(e.hidden(),false);assert.equal(e.cleared(),true);
 e=entry();e.ready();e.memory._photoLoading=true;e.poll();e.settle();assert.equal(e.hidden(),true);e.memory._photoLoading=false;e.poll();e.away();e.settle();assert.equal(e.hidden(),true);
 e=entry('photo');e.front.src='blob:other';e.front.complete=true;e.front.naturalWidth=96;e.poll();e.settle();assert.equal(e.hidden(),true);e.front.src=e.memory.image;e.poll();e.settle();assert.equal(e.hidden(),false);
 e=entry('text');e.settle();assert.equal(e.hidden(),false);
}
console.log('TALERA_DIRECT_ENTRY_OWNED_NATIVE_FRAME_PASS: only current exact attached decoded original reveals; existing photo and text entry preserved');


// Exact optional-poster functions serialized into the authenticated app.
// A native file read may be canceled by pagehide while a real video starts.
const posterSource=readFileSync(new URL('./f5-library-video-posters.mjs',import.meta.url),'utf8');
// Execute the actual Home repair scheduler under a controlled clock. This
// measures dispatch policy, not browser latency or native memory.
const homePosterScheduler=slice(posterSource,' const queue=new Map(),checked=new Set()','\n}\nexport function installEditorPosterCycle');
function homeRepairFixture(count,delayFirst=false){
 let now=0,nextTimer=0,releaseFirst=null;const timers=new Map(),listeners={},checks=[];
 const records=Array.from({length:count},(_,i)=>({key:'local-synthetic:'+i,kind:'video',size:32}));
 const store={list:async()=>[{source:'pwa-local',items:records}],get:async()=>null,blob:async()=>{throw Error('No original read expected in healthy cache fixture')}};
 const document={visibilityState:'visible',addEventListener:(name,fn)=>listeners[name]=fn};
 const win={addEventListener:(name,fn)=>listeners[name]=fn};
 const api=new Function('store','document','window','Date','setTimeout','clearTimeout','AbortController','owned','isVideo','active','snapshot','inspectPoster','rawBlob','makePoster','writeProven',
  homePosterScheduler+';return {remaining:()=>queue.size,current:()=>job?.controller.signal}')(
  store,document,win,{now:()=>now},(fn,delay)=>{const id=++nextTimer;timers.set(id,{fn,at:now+delay});return id},id=>timers.delete(id),AbortController,
  row=>row.source==='pwa-local',item=>item.kind==='video',signal=>!signal?.aborted&&document.visibilityState!=='hidden',
  key=>{checks.push({key,at:now});if(delayFirst&&checks.length===1)return new Promise(r=>releaseFirst=r);return Promise.resolve({poster:{}})},
  async()=>({state:'good'}),x=>x,()=>{throw Error('Healthy cache must not decode')},()=>{throw Error('Healthy cache must not write')});
 const flush=()=>new Promise(r=>setImmediate(r));
 async function advanceTo(target){
  for(let guard=0;guard<1000;guard++){
   const pair=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
   if(!pair||pair[1].at>target){now=target;return}
   timers.delete(pair[0]);now=pair[1].at;pair[1].fn();await flush();
  }
  throw Error('Background repair timer did not yield');
 }
 return {store,checks,api,advanceTo,input:(name,event={})=>listeners[name]?.(event),release:()=>releaseFirst({poster:{}}),flush};
}
{
 const f=homeRepairFixture(120);await f.store.list();await f.advanceTo(250);assert.equal(f.checks.length,1);
 f.input('pointerdown');await f.advanceTo(400);f.input('pointermove',{buttons:1});
 await f.advanceTo(849);assert.equal(f.checks.length,1,'no repair dispatch during continuous active input');
 await f.advanceTo(850);assert.equal(f.checks.length,2);
 await f.advanceTo(11000);assert.equal(f.checks.length,120);assert.equal(f.api.remaining(),0);
 assert.ok(f.checks.slice(1).every((v,i)=>v.at-f.checks[i].at>=80),'yield between healthy poster checks');
}
{
 const f=homeRepairFixture(1,true);await f.store.list();await f.advanceTo(250);
 const signal=f.api.current();assert.equal(signal.aborted,false);
 await f.advanceTo(260);f.input('touchstart');assert.equal(signal.aborted,true);
 f.release();await f.flush();assert.equal(f.api.remaining(),1,'interrupted repair remains eligible');
 await f.advanceTo(709);assert.equal(f.checks.length,1);await f.advanceTo(710);
 assert.equal(f.checks.length,2);assert.equal(f.api.remaining(),0);
}
console.log('TALERA_HOME_BACKGROUND_POSTER_INPUT_PRIORITY_PASS: 120 repairs spaced, continuous input defers dispatch, in-flight obsolete check canceled and safely retried');
const posterRead=slice(posterSource,' let lifetime=new AbortController();',' // A neutral, near-uniform legacy image');
const posterReaders=[];
class CancellableReader{
 readAsArrayBuffer(part){this.part=part;this.readyState=1;posterReaders.push(this)}
 async complete(){this.result=await this.part.arrayBuffer();this.readyState=2;this.onload?.()}
 abort(){this.aborted=true;this.readyState=2;this.onabort?.()}
}
const jpeg=new Blob([Uint8Array.of(255,216,255,217)],{type:'image/jpeg'});
for(const route of ['/present','/tell','/mijn-leven']){
 const posterListeners={};
 posterReaders.length=0;
const posterApi=new Function('window','document','FileReader','limit','route',posterRead+';return {readPosterSlice,hasProof,mark}')(
 {addEventListener:(name,fn)=>{posterListeners[name]=fn}},{visibilityState:'visible',addEventListener:(name,fn)=>{posterListeners[name]=fn}},CancellableReader,1500000,route);
const marking=posterApi.mark(jpeg);await posterReaders.at(-1).complete();const marked=await marking;
assert.ok(marked instanceof Blob);assert.equal(marked.type,'image/jpeg');
const markedBytes=new Uint8Array(await marked.arrayBuffer());assert.deepEqual([...markedBytes.slice(0,2),...markedBytes.slice(-2)],[255,216,255,217]);
const checking=posterApi.hasProof(marked);await posterReaders.at(-1).complete();assert.equal(await checking,true);
const canceled=posterApi.hasProof(marked),oldPosterReader=posterReaders.at(-1);posterListeners.pagehide();
assert.equal(await canceled,false);assert.equal(oldPosterReader.aborted,true);assert.equal(oldPosterReader.onload,null);
assert.equal(await posterApi.mark(jpeg),null,'No optional JPEG read after page exit');
posterListeners.pageshow();const nextProof=posterApi.hasProof(marked);await posterReaders.at(-1).complete();assert.equal(await nextProof,true);
// A real WebKit pageerror arrived between beforeunload and pagehide:
 // a new optional proof read must not touch the already-leaving document.
 const underway=posterApi.hasProof(marked),leavingReader=posterReaders.at(-1);
 posterListeners.beforeunload();
 assert.equal(await underway,false);assert.equal(leavingReader.aborted,true);
 const readsAtExit=posterReaders.length;
 assert.equal(await posterApi.hasProof(marked),false);
 assert.equal(await posterApi.mark(jpeg),null);
 assert.equal(posterReaders.length,readsAtExit,'no new FileReader while beforeunload is pending');
 // If the same navigation is cancelled, a focus on the still-live page
 // resumes only fresh optional work. Actual pagehide still blocks it.
 posterListeners.focus();const continued=posterApi.hasProof(marked);
 await posterReaders.at(-1).complete();assert.equal(await continued,true);
 posterListeners.beforeunload();posterListeners.pagehide();posterListeners.focus();
 assert.equal(await posterApi.mark(jpeg),null,'focus cannot revive a page that has left');
 posterListeners.pageshow();const afterReturn=posterApi.hasProof(marked);
 await posterReaders.at(-1).complete();assert.equal(await afterReturn,true);
 console.log('TALERA_PRESENTATION_POSTER_BEFOREUNLOAD_RACE_PASS',route);
const signal=new AbortController(),pendingPoster=posterApi.mark(jpeg,signal.signal);signal.abort();assert.equal(await pendingPoster,null);
console.log('TALERA_OPTIONAL_POSTER_READ_LIFETIME_PASS: original JPEG pixels/marker retained; cancel on pagehide or job abort, no late provider read, bfcache resume verified',route);
}

// The actual shipped optional decoder and image inspector must not retain
// native resources across camera/background/navigation, even when no
// native video-frame callback ever arrives. The real player is NOT owned.
const posterCycle=slice(posterSource,' // A neutral, near-uniform legacy image',' async function snapshot(');
const lifeEvents={},lifeTimers=new Map(),lifeUrls=new Set(),lifeVideos=[],lifeImages=[],lifeStore={};
let lifeSeq=0;
const lifeWindow={addEventListener:(name,fn)=>{lifeEvents[name]=fn}};
const lifeDocument={visibilityState:'visible',addEventListener:(name,fn)=>{lifeEvents[name]=fn},
 body:{appendChild(v){v.isConnected=true}},
 createElement(tag){
  assert.equal(tag,'video');
  const v={style:{},isConnected:false,paused:false,currentTime:0,
   setAttribute(){},pause(){this.paused=true},removeAttribute(n){if(n==='src')this.src=''},
   load(){this.loads=(this.loads||0)+1},remove(){this.isConnected=false},
   requestVideoFrameCallback(fn){this.pendingFrame=fn;return 7},
   cancelVideoFrameCallback(id){assert.equal(id,7);this.pendingFrame=null;this.frameCanceled=true}};
  lifeVideos.push(v);return v;
 }};
class LifeImage{
 constructor(){lifeImages.push(this)}
 removeAttribute(n){if(n==='src')this.src=''}
}
const lifeApi=new Function('window','document','FileReader','limit','store','URL','Image','setTimeout','clearTimeout','requestAnimationFrame','cancelAnimationFrame','route',
 posterRead+posterCycle+';return {makePoster,captureVideoPosterFrame,inspectPoster}')(
 lifeWindow,lifeDocument,CancellableReader,1500000,lifeStore,
 {createObjectURL(){const url='blob:optional-'+(++lifeSeq);lifeUrls.add(url);return url},revokeObjectURL(url){assert.ok(lifeUrls.delete(url),'Optional URL must have exactly one owner')}},
 LifeImage,fn=>{const id=++lifeSeq;lifeTimers.set(id,fn);return id},id=>lifeTimers.delete(id),
 ()=>{throw Error('Expected native frame callback')},()=>{},'/present');
const videoBlob=new Blob(['exact original'],{type:'video/mp4'});
const oldRunning=lifeApi.makePoster(videoBlob),oldQueued=lifeApi.makePoster(videoBlob);
const oldInspect=lifeApi.inspectPoster(jpeg);
const activeVideo={isConnected:true,currentTime:0,paused:false,src:'blob:active',
 requestVideoFrameCallback(fn){this.pendingFrame=fn;return 5},
 cancelVideoFrameCallback(id){assert.equal(id,5);this.pendingFrame=null},
 pause(){throw Error('Optional observer must never pause the real player')}};
const observed=lifeApi.captureVideoPosterFrame(activeVideo,()=>true);
await new Promise(r=>setImmediate(r));
assert.equal(lifeVideos.length,1);assert.equal(lifeUrls.size,2);
lifeEvents.pagehide();lifeEvents.pageshow();
assert.equal(await oldRunning,null);assert.equal(await oldQueued,null);
assert.equal((await oldInspect).state,'unknown');assert.equal(await observed,null);
assert.equal(lifeVideos.length,1,'Queued work from old epoch must not start on restored page');
assert.ok(lifeVideos[0].paused&&lifeVideos[0].frameCanceled&&!lifeVideos[0].isConnected);
assert.equal(lifeVideos[0].src,'');assert.equal(lifeImages[0].src,'');
assert.equal(lifeUrls.size,0);assert.equal(lifeTimers.size,0);
assert.equal(activeVideo.src,'blob:active');assert.equal(activeVideo.paused,false);assert.equal(activeVideo.pendingFrame,null);
const resumed=lifeApi.makePoster(videoBlob);await new Promise(r=>setImmediate(r));
assert.equal(lifeVideos.length,2);assert.equal(lifeUrls.size,1);
lifeDocument.visibilityState='hidden';lifeEvents.visibilitychange();
assert.equal(await resumed,null);assert.equal(lifeUrls.size,0);assert.equal(lifeTimers.size,0);
lifeDocument.visibilityState='visible';lifeEvents.visibilitychange();
const fresh=lifeApi.makePoster(videoBlob);await new Promise(r=>setImmediate(r));
assert.equal(lifeVideos.length,3);lifeEvents.pagehide();assert.equal(await fresh,null);
assert.equal(lifeUrls.size,0);assert.equal(lifeTimers.size,0);
console.log('TALERA_OPTIONAL_NATIVE_DECODER_LIFETIME_PASS: hidden decoder and queued jobs stopped on hide, visible observer canceled without touching actual video, safe resume');

const retention=slice(present,' const f5RecentFrames=new Map();',' let f5VoiceRead=null,f5VoiceBusy=false;');
const retentionControl={active:'story-0',moving:false,revoked:[],elements:[{src:'blob:story-1',getAttribute:()=>null}]};
const retentionApi=new Function('control','URL',`
 let f5PresentationClosed=false;
 const loaded=new Map(),pending=new Map(),f5WarmReads=new Map();
 const runtime={currentMemory:()=>({id:control.active}),isMoving:()=>control.moving};
 const window={},document={querySelectorAll:()=>control.elements};
 const placeholder='placeholder',videoPoster='video';
 const setTimeout=()=>1;
 ${retention}
 return {loaded,pending,setWanted:ids=>f5WantedCovers=new Set(ids),touch:f5TouchFrames,trim:f5TrimRetainedFrames,recent:f5RecentFrames};
`)(retentionControl,{revokeObjectURL:u=>retentionControl.revoked.push(u)});
const models=Array.from({length:30},(_,i)=>({
 id:'story-'+i,_taleraLocal:true,_photoLoading:false,_taleraFirstWarm:{key:'media-'+i,url:'blob:story-'+i},
 _zeroItems:[{key:'media-'+i,kind:'photo'}],_taleraNarrationCues:[{t:100,index:0,mediaId:'media-'+i}],
 photos:['blob:story-'+i],_zeroFrames:[{key:'media-'+i,url:'blob:story-'+i}],image:'blob:story-'+i
}));
for(const m of models){retentionApi.loaded.set(m.id,[m.image]);retentionApi.touch(m)}
retentionApi.setWanted(['story-2']);retentionApi.pending.set('story-3',Promise.resolve());
retentionApi.trim();
assert.equal(retentionApi.recent.size,18);
for(let i=0;i<4;i++){assert.ok(retentionApi.loaded.has('story-'+i));assert.ok(!retentionControl.revoked.includes('blob:story-'+i))}
assert.equal(models[4]._photoLoading,true);assert.deepEqual(models[4]._zeroItems,[{key:'media-4',kind:'photo'}]);
assert.deepEqual(models[4]._taleraNarrationCues,[{t:100,index:0,mediaId:'media-4'}]);
assert.equal(models[4].image,'placeholder');assert.equal(retentionControl.revoked.length,12);
console.log('TALERA_RETAINED_FRAME_WINDOW_PASS: cap 18 inactive/selected/warm records, 12 released, active/attached/nearby/pending protected, original IDs and cue metadata retained');

const adoption=slice(present,' window.__taleraAdoptPlayedCover=',' function f5ScheduleWarm(){');
const adoptionControl={current:null,reads:0,created:0,decoderCalls:0,resolve:null};
const adoptionApi=new Function('control','URL','Blob',`
 let f5PresentationClosed=false;
 const window={},loaded=new Map();
 const runtime={currentMemory:()=>control.current};
 const presentationLibrary={blob:async()=>{control.reads++;return new Promise(r=>control.resolve=r)}};
 const f5TouchFrames=()=>{},taleraClosedMakeCover=()=>control.decoderCalls++;
 ${adoption}
 return {loaded,adopt:window.__taleraAdoptPlayedCover,fallback:window.__taleraTryMissingPosterAfterFailure};
`)(adoptionControl,{createObjectURL:()=>{adoptionControl.created++;return 'blob:adopted'}},Blob);
const playing={id:'active',_photoIndex:0,_zeroFrames:[{kind:'video',key:'first-video',url:null}],photos:['placeholder']};
adoptionControl.current=playing;adoptionApi.loaded.set(playing.id,[]);
const adoptionTask=adoptionApi.adopt(playing,'first-video',0);
adoptionControl.resolve(new Blob(['jpeg'],{type:'image/jpeg'}));await adoptionTask;
assert.equal(playing.image,'blob:adopted');assert.equal(playing._zeroFrames[0].url,'blob:adopted');
assert.deepEqual(adoptionApi.loaded.get(playing.id),['blob:adopted']);
assert.equal(adoptionControl.decoderCalls,0);
const switched={id:'switched',_zeroFrames:[{kind:'video',key:'second',url:null}],photos:[]};
adoptionControl.current=switched;adoptionApi.loaded.set(switched.id,[]);
const lateAdopt=adoptionApi.adopt(switched,'second',0);adoptionControl.current=playing;
adoptionControl.resolve(new Blob(['jpeg'],{type:'image/jpeg'}));await lateAdopt;
assert.equal(adoptionControl.created,1,'No late temporary URL after changing active memory');
adoptionApi.fallback(switched,0);assert.equal(adoptionControl.decoderCalls,0);
adoptionControl.current=switched;adoptionApi.fallback(switched,0);assert.equal(adoptionControl.decoderCalls,1);
console.log('TALERA_ACTIVE_NATIVE_VIDEO_POSTER_PRIORITY_PASS');

// Actual emitted version-check code: a retired optional read may not start
// a native fetch or consume its invalidated body; normal resumed reads work.
for(const route of ['/mijn-leven','/present']){
 const html=load(route),marker='<script id="talera-version-check-v9">';
 const src=slice(html,marker,'</script>').slice(marker.length);
 const current=/const CURRENT='([^']+)'/.exec(src)[1];
 const events={},requests=[];let now=100000,popups=0;
 const window={addEventListener:(name,fn)=>{events[name]=fn}};
 const document={readyState:'complete',visibilityState:'visible',getElementById:()=>null,
  addEventListener:(name,fn)=>{events[name]=fn},createElement:()=>{popups++;throw Error('Unexpected stale popup')}};
 const fetch=(path,options)=>new Promise(resolve=>requests.push({path,options,resolve,bodyReads:0}));
 new Function('window','document','fetch','Date',src)(window,document,fetch,{now:()=>now});
 const active=window.__taleraPwaInfo.check();assert.equal(requests.length,1);
 events.beforeunload();assert.equal(requests[0].options.signal.aborted,true);
 requests[0].resolve({ok:true,json:async()=>{requests[0].bodyReads++;return {version:current}}});
 await active;assert.equal(requests[0].bodyReads,0,'Retired version fetch must not consume body');
 now+=20000;events.focus();events.visibilitychange();await window.__taleraPwaInfo.check();
 assert.equal(requests.length,1,'No version fetch during departure');
 events.pageshow({persisted:false});assert.equal(requests.length,1,'Late initial pageshow must not revive retiring document');
 events.focus();assert.equal(requests.length,1,'Late initial pageshow must not reactivate focus checks');
 events.pagehide();events.pageshow({persisted:true});assert.equal(requests.length,2);
 assert.equal(requests[1].options.signal.aborted,false);
 requests[1].resolve({ok:true,json:async()=>{requests[1].bodyReads++;return {version:current}}});
 await new Promise(r=>setImmediate(r));assert.equal(requests[1].bodyReads,1);
 now+=20000;const resumed=window.__taleraPwaInfo.check();assert.equal(requests.length,3);
 document.visibilityState='hidden';events.visibilitychange();assert.equal(requests[2].options.signal.aborted,true);
 requests[2].resolve({ok:true,json:async()=>{requests[2].bodyReads++;return {version:'stale'}}});await resumed;
 assert.equal(requests[2].bodyReads,0);assert.equal(popups,0);
 now+=20000;document.visibilityState='visible';events.visibilitychange();assert.equal(requests.length,4);
 requests[3].resolve({ok:true,json:async()=>{requests[3].bodyReads++;return {version:current}}});
 await new Promise(r=>setImmediate(r));assert.equal(requests[3].bodyReads,1);
 console.log('TALERA_VERSION_OPTIONAL_READ_LIFETIME_PASS',route);
}

// Keep explicit authenticated social/share actions exactly as before.
// Use the actual generated adapter body, including both native read guards.
{
 const ui=readFileSync('r20-dev/free-10m-delivery/public'+verifiedPublicScripts['/__clean/ui-integration.mjs'],'utf8');
 const life=slice(ui,'let socialReadLifetime=new AbortController();','const socialAdapter={');
 const events={};
 const current=new Function('window',life+';return ()=>socialReadLifetime.signal')({addEventListener:(name,fn)=>{events[name]=fn}});
 const initial=current();assert.equal(initial.aborted,false);
 events.beforeunload();assert.equal(initial.aborted,true);
 events.pageshow({persisted:false});assert.equal(current(),initial,'Late first pageshow must not revive social reads');
 events.pagehide();events.pageshow({persisted:true});assert.notEqual(current(),initial);
 assert.equal(current().aborted,false,'True history restoration renews the social lifetime');
 const source=slice(ui,'async function coreRequest(path,options={}){','async function findStoryId');
 const pending=[];
 const request=new Function('fetch',source+';return coreRequest')((path,options)=>new Promise(resolve=>pending.push({path,options,resolve})));
 let controller=new AbortController();controller.abort();
 await assert.rejects(request('/api/pwa/memory-link',{signal:controller.signal}),{name:'AbortError'});
 assert.equal(pending.length,0,'No native fetch with a retired optional signal');
 controller=new AbortController();
 const reading=request('/api/pwa/memory-link',{signal:controller.signal});assert.equal(pending.length,1);
 controller.abort();let readBody=0;
 pending[0].resolve({ok:true,json:async()=>{readBody++;return {memoryId:'old'}}});
 await assert.rejects(reading,{name:'AbortError'});assert.equal(readBody,0);
 controller=new AbortController();
 const duringBody=request('/api/pwa/memory-link',{signal:controller.signal});
 let finishBody;
 pending[1].resolve({ok:true,json:()=>new Promise(resolve=>{finishBody=resolve})});
 await new Promise(r=>setImmediate(r));assert.equal(typeof finishBody,'function');
 controller.abort();finishBody({memoryId:'old'});
 await assert.rejects(duringBody,{name:'AbortError'});
 const explicit=request('/api/pwa/memory-link',{method:'POST',body:'synthetic'});
 assert.equal(pending[2].options.method,'POST');assert.equal(pending[2].options.body,'synthetic');
 assert.equal(pending[2].options.credentials,'same-origin');assert.equal(pending[2].options.cache,'no-store');
 pending[2].resolve({ok:true,json:async()=>({memoryId:'kept'})});
 assert.deepEqual(await explicit,{memoryId:'kept'});
 console.log('TALERA_SOCIAL_OPTIONAL_NATIVE_REQUEST_BOUNDARY_PASS');
}

 // A05/A13: exercise the exact authenticated media-read rewrite on the
 // same built presentation template; inject native events, not fake media IDs.
 {
 const tag='<script id="talera-memory-store-v1">';
 const html=boundPresentationMediaReads(present),store=slice(html,tag,'</script>').slice(tag.length);
 new Function(store);
 const cut=(a,b)=>slice(store,a,b);
 function clock(){let seq=0;const timers=new Map();return {timers,setTimeout:(fn,ms)=>{timers.set(++seq,{fn,ms});return seq},clearTimeout:id=>timers.delete(id),fire(ms){const pair=[...timers].find(([,x])=>x.ms===ms);assert.ok(pair,'expected timer '+ms);timers.delete(pair[0]);pair[1].fn()}}}
 const tick=async()=>{for(let i=0;i<30;i++)await Promise.resolve()};
 const result=p=>p.then(value=>({value}),error=>({error:error.message}));
 {
 const c=clock(),requests=[],txs=[];let closed=0,aborts=0,created=[];
 const idb={open(){const r={transaction:{abort(){aborts++}}};requests.push(r);return r}};
 const db={close(){closed++},objectStoreNames:{contains:k=>created.includes(k)},createObjectStore(k){created.push(k)},transaction(names,mode){assert.equal(mode,'readonly');assert.deepEqual(names,['stories','files']);const tx={abort(){this.aborted=true},objectStore(){return this}};txs.push(tx);return tx}};
 const window=new EventTarget();window.indexedDB=idb;
 const payload={read(tx,key,ok,fail){Object.assign(tx,{key,ok,fail})}};
 const source="const DB_NAME='synthetic',DB_VERSION=1;let conn=null,f5RenditionPageAway=false;"+cut('let f5MediaOpen=null;','function request(req)')+cut('const f5OriginalReads=new Map();','async function mediaUrl(key)')+';return {open,blob,retire:()=>{f5RenditionPageAway=true}}';
 const api=new Function('window','indexedDB','taleraPayload','setTimeout','clearTimeout',source)(window,idb,payload,c.setTimeout,c.clearTimeout);
 const a=result(api.open()),b=result(api.open());assert.equal(requests.length,1);c.fire(15000);assert.equal((await a).error,'TALERA_PRESENT_STORAGE_OPEN_TIMEOUT');assert.equal((await b).error,'TALERA_PRESENT_STORAGE_OPEN_TIMEOUT');
 assert.equal((await result(api.open())).error,'TALERA_PRESENT_STORAGE_OPEN_TIMEOUT');assert.equal(requests.length,1);
 requests[0].result=db;requests[0].onsuccess();assert.equal(closed,1);
 const blocked=result(api.open());requests[1].onblocked();assert.equal((await blocked).error,'TALERA_PRESENT_STORAGE_OPEN_BLOCKED');requests[1].onupgradeneeded();assert.equal(aborts,1);requests[1].onerror();
 const opened=api.open();requests[2].result=db;requests[2].onupgradeneeded();assert.deepEqual(created,['stories','files']);requests[2].onsuccess();assert.equal(await opened,db);
 const key='local-synthetic:0:phone-v1',p=result(api.blob(key)),q=result(api.blob(key));await tick();assert.equal(txs.length,1);assert.equal(txs[0].key,key);c.fire(60000);assert.equal((await p).error,'TALERA_PRESENT_MEDIA_READ_TIMEOUT');assert.equal((await q).error,'TALERA_PRESENT_MEDIA_READ_TIMEOUT');assert.equal(txs[0].aborted,true);
 assert.equal((await result(api.blob('local-synthetic:1'))).error,'TALERA_PRESENT_MEDIA_READ_RETIRING');assert.equal(txs.length,1);txs[0].ok({blob:'late'});txs[0].onabort();
 let settled=false;const original=new Blob(['original'],{type:'video/mp4'});const fresh=api.blob('local-synthetic:1').then(b=>{settled=true;return b});await tick();txs[1].ok({blob:original});await tick();assert.equal(settled,false);txs[1].oncomplete();assert.strictEqual(await fresh,original);
 const missing=api.blob('local-synthetic:2');await tick();txs[2].ok(null);txs[2].oncomplete();assert.equal(await missing,null);
 const r1=result(api.blob('local-synthetic:3')),r2=result(api.blob('local-synthetic:4'));await tick();c.fire(60000);c.fire(60000);await r1;await r2;txs[4].onabort();assert.equal((await result(api.blob('local-synthetic:5'))).error,'TALERA_PRESENT_MEDIA_READ_RETIRING');txs[3].onabort();
 const recover=api.blob('local-synthetic:5');await tick();txs[5].ok({blob:original});txs[5].oncomplete();assert.equal(await recover,original);api.retire();assert.equal((await result(api.blob('local-synthetic:6'))).error,'TALERA_PRESENT_MEDIA_READ_RETIRED');assert.equal(c.timers.size,0);
 }
 {
 const c=clock(),window=new EventTarget(),decodes=[],writes=[],reads=[];
 const original=new Blob(['original'],{type:'image/jpeg'}),small=new Blob(['small'],{type:'image/jpeg'});
 const blob=async key=>{reads.push(key);return key.endsWith(':phone-v1')?null:original};
 const phoneRendition=()=>new Promise(resolve=>decodes.push(resolve));
 const db={transaction(stores,mode){assert.equal(mode,'readwrite');const tx={check:{},abort(){this.aborted=true;this.reject(Error('aborted'))},objectStore(){return {get:id=>{tx.checkId=id;return tx.check},put:row=>{tx.row=row}}}};writes.push(tx);return tx}};
 const done=tx=>new Promise((resolve,reject)=>Object.assign(tx,{resolve,reject}));
 const api=new Function('window','blob','phoneRendition','open','done','setTimeout','clearTimeout',"const PHONE_VARIANT=':phone-v1',renditionTasks=new Map();"+cut('let f5RenditionSlot=null','async function displayUrl(key)')+';return f5ReadDisplayBlob')(window,blob,phoneRendition,async()=>db,done,c.setTimeout,c.clearTimeout);
 const first=api('first');await tick();assert.equal(decodes.length,1);c.fire(8000);assert.strictEqual(await first,original);assert.strictEqual(await api('second'),original);assert.equal(decodes.length,1);decodes[0](small);await tick();assert.equal(writes.length,0);
 const third=api('third');await tick();decodes[1](small);assert.strictEqual(await third,small);await tick();assert.equal(writes.length,1);assert.equal(writes[0].checkId,'third');writes[0].check.result={key:'third'};writes[0].check.onsuccess();assert.equal(writes[0].row.key,'third:phone-v1');
 const fourth=api('fourth');await tick();decodes[2](small);assert.strictEqual(await fourth,small);await tick();assert.equal(writes.length,1);c.fire(10000);await tick();assert.equal(writes[0].aborted,true);
 const fifth=api('fifth');await tick();decodes[3](small);assert.strictEqual(await fifth,small);await tick();assert.equal(writes.length,2);writes[1].check.result=undefined;writes[1].check.onsuccess();assert.equal(writes[1].row,undefined);writes[1].resolve();await tick();
 const sixth=api('sixth');await tick();window.dispatchEvent(new Event('beforeunload'));window.dispatchEvent(new Event('pageshow'));decodes[4](small);assert.strictEqual(await sixth,small);await tick();assert.equal(writes.length,2);assert.equal(c.timers.size,0);
 }
 }
 console.log('TALERA_A05_A13_AUTHENTICATED_MEDIA_READ_RECOVERY_PASS');
