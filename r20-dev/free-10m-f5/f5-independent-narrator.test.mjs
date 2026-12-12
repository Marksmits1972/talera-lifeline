// TALERA F5 narrator isolation: source contract + actual synthetic state machine.
// No separate app, no cloud media, no customer accounts or live publication.
import assert from 'node:assert/strict';
import './f5-voice-orb.test.mjs';
import {translate} from './f5-language.mjs';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {referencePages} from './generated/public-template-map.mjs';
const dir='r20-dev/free-10m-f5/';
const base='r20-dev/free-10m-delivery/public/';
const source=readFileSync(dir+'f5-independent-narrator.browser.js','utf8');
const page=readFileSync(base+referencePages['/present'].slice(1),'utf8');
const record=readFileSync(base+referencePages['/vertelmodus-embed-record'].slice(1),'utf8');
const original=readFileSync(base+referencePages['/vertelmodus-embed'].slice(1),'utf8');
const worker=readFileSync(dir+'f5-worker.mjs','utf8');
assert.notEqual(referencePages['/vertelmodus-embed'],
  referencePages['/vertelmodus-embed-record']);
assert.match(record,/TALERA_RECORD_ENGINE_ONLY independent source copy/);
assert.ok(!original.includes('TALERA_RECORD_ENGINE_ONLY'),'Original presentation code changed');
assert.ok(worker.includes("'/vertelmodus-embed-record':'/vertelmodus-embed'"),
  'Worker still sends recording through presentation asset');

assert.ok(page.includes('id="talera-f5-narrated-swipe-band"'),
  'Narrated memories must expose the existing photo strip during horizontal swipe');
assert.ok(page.includes(
  'body.talera-v61-narration-visual #photoStage .talera-photo-strip.talera-wheel-strip.is-visible'),
  'Original 11-page wheel must be visible ONLY while actually active in narration');
assert.ok(page.includes(
  'const ordinaryTap=Boolean(window.__taleraTimelineRuntime?.currentMemory()?._taleraLocal);'),
  'Narrated and ordinary local memories must use the same real-swipe entry condition');
assert.ok(page.includes('if(d.ordinaryTap&&d.started&&!d.wheelOpened)'),
  'A tap may not reveal the wheel; a horizontal swipe must open it at the first threshold');
assert.ok(page.includes('const taleraIndependentNarrator=taleraCreateIndependentNarrator'));
assert.ok(page.includes("if(!memory._zeroItems?.some(item=>item.kind==='audio'))"));
assert.ok(page.includes('void taleraIndependentNarrator.open(memory);'));
// Verify the actual packaged activation router closes the outgoing narrator
// before dispatching a fully hydrated ordinary memory. Engines stay unchanged.
const routeStart=page.indexOf(' function activate(memory){');
const routeEnd=page.indexOf(' // The RH19 photo gesture picker',routeStart);
assert.ok(routeStart>=0&&routeEnd>routeStart);
const routeCalls=[];
const routeMemory={id:'pwa:ordinary-route-contract',_taleraLocal:true,_zeroItems:[{kind:'photo'}]};
vm.runInNewContext(page.slice(routeStart,routeEnd)+'\nactivate(routeMemory);',{
  routeMemory,runtime:{currentMemory:()=>routeMemory},
  taleraIndependentNarrator:{stop:()=>routeCalls.push('stop')},
  window:{__taleraOrdinaryActivate:()=>routeCalls.push('ordinary')},
  f5PresentationClosed:false,loaded:new Map(),f5VoiceRead:null,
  f5CancelObsoletePosterWork:()=>{},f5ClearPreparedOrdinaryOriginal:()=>{},f5TouchFrames:()=>{},
  hydrate:async()=>{}
});
assert.deepEqual(routeCalls,['stop','ordinary'],'Outgoing narrator must stop before ordinary activation');
console.log('TALERA_ROUTER_STOPS_NARRATOR_BEFORE_ORDINARY_PASS');
assert.ok(!/\btaleraInline\w*\b|\b__taleraInline\w*\b|\b__taleraV31SelectPhoto\b/.test(page),
  'No obsolete third playback engine or alias in the packaged presenter');
assert.ok(!/taleraInline|__taleraV31SelectPhoto|scheduleAuto|showPhoto\(/.test(source),
  'Narrator must not execute ordinary presentation timers, event hooks or controls');
assert.ok(source.includes('mediaId:frames[index].key'),'Narrator cues must use original media IDs');
const audioFactoryStart=page.indexOf('  const taleraCreateMotorAudio=id=>{');
const audioFactoryEnd=page.indexOf('  // Ordinary memory engine.',audioFactoryStart);
assert.ok(audioFactoryStart>=0&&audioFactoryEnd>audioFactoryStart);
const audioContext={
  window:{},
  document:{
    body:{appendChild(){}},
    createElement:()=>({
      style:{}, paused:true, pause(){this.paused=true}, load(){},
      removeAttribute(name){delete this[name]}
    })
  }
};
const narratorOutput=vm.runInNewContext(page.slice(audioFactoryStart,audioFactoryEnd)+
  "window.__taleraCreateMotorAudio('talera-f5-narrator-audio')",audioContext);
const narratorOwner={};
const narratorAudio=narratorOutput.claim(narratorOwner,'blob:narrator');
assert.equal(narratorOutput.get(),narratorAudio);
assert.equal(narratorAudio.id,'talera-f5-narrator-audio');
assert.equal(narratorOutput.isOwner(narratorOwner),true);
assert.equal(narratorAudio.src,'blob:narrator');
assert.ok(!page.includes("taleraCreateMotorAudio('talera-f5-present-audio')"),
  'Ordinary video must not instantiate a second audio element');
narratorAudio.paused=false;
narratorOutput.release(narratorOwner);
assert.equal(narratorAudio.src,undefined);
assert.equal(narratorAudio.paused,true);
assert.equal(narratorOutput.isOwner(narratorOwner),false);
assert.equal(narratorOutput.claim(narratorOwner,'blob:narrator-next'),narratorAudio);

const sandbox={};
vm.runInNewContext(source+
  '\nthis.plan=taleraIndependentNarrationPlan;this.create=taleraCreateIndependentNarrator;',sandbox);
const memory={
 id:'pwa:local-narrator-synthetic',
 _zeroItems:[{kind:'audio',key:'voice-original'}],
 _zeroFrames:[
  {kind:'photo',key:'photo-A',url:'blob:photo-A'},
  {kind:'photo',key:'photo-B',url:'blob:photo-B'},
  {kind:'video',key:'video-C'},
  {kind:'photo',key:'photo-D',url:'blob:photo-D'},
  {kind:'video',key:'video-E'}
 ],
 _taleraNarrationCues:[
  {t:0,mediaId:'photo-A',index:3},
  {t:12000,mediaId:'video-C',index:0,videoAtMs:400},
  {t:21000,mediaId:'photo-B',index:2},
  {t:28000,mediaId:'photo-A',index:3},
  {t:35000,mediaId:'video-C',index:1,videoAtMs:200}
 ]
};
const plan=sandbox.plan(memory);
assert.deepEqual(JSON.parse(JSON.stringify(plan.cues.map(c=>c.t))),
  [0,12000,21000,28000,35000]);
assert.deepEqual(JSON.parse(JSON.stringify(plan.cues.map(c=>c.mediaId))),
  ['photo-A','video-C','photo-B','photo-A','video-C']);
assert.deepEqual(JSON.parse(JSON.stringify(plan.cues.map(c=>c.index))),[0,2,1,0,2],
  'Stable IDs, not stale indexes, own all swipes');
assert.deepEqual(JSON.parse(JSON.stringify(plan.remainingPhotos.map(f=>f.key))),['photo-D']);
assert.deepEqual(JSON.parse(JSON.stringify(plan.videos.map(f=>f.key))),['video-C'],
  'Only video referenced by a cue is repeated once with original audio');
const invalid=structuredClone(memory);
invalid._taleraNarrationCues=[{t:100,mediaId:'different-account-photo',index:0}];
assert.throws(()=>sandbox.plan(invalid),/oorspronkelijke media-ID/);
const early=structuredClone(memory);
early._taleraNarrationCues=[{t:900,mediaId:'photo-B',index:3}];
assert.deepEqual(JSON.parse(JSON.stringify(sandbox.plan(early).cues.map(c=>c.t))),
  [0,900]);
const noCues=structuredClone(memory);
noCues._taleraNarrationCues=[];
assert.equal(sandbox.plan(noCues).cues[0].mediaId,'photo-A');

// Browser engine runs entirely within its own DOM and media state.
// Test actual lifecycle with synthetic Blob/File references; never use
// the original Talera presentation controller as a mocked dependency.
const made=[],revoked=[],intervals=[],timeouts=[];
const documentListeners=new Map();
const dispatch=(type,event={})=>{
  for(const handler of [...(documentListeners.get(type)||[])])handler(event);
};
class FakeBlob{constructor(size=17){this.size=size}}
let blockNextVoice=false,blockNextOriginal=false,failNextOriginal=false;
class FakeElement{
 constructor(tag){this.tag=tag;this.style={position:'relative'};this.children=[];
  this.hidden=false;this.paused=true;this.currentTime=0;this.readyState=4;this.duration=90;
  this.blockOnce=tag==='audio'&&blockNextVoice;
  if(this.blockOnce)blockNextVoice=false}
 appendChild(node){this.children.push(node);node.parentElement=this;return node}
 remove(){this.removed=true;if(this.parentElement)
  this.parentElement.children=this.parentElement.children.filter(x=>x!==this)}
 setAttribute(k,v){if(k!=='muted')this[k]=v}
 removeAttribute(k){if(k!=='muted')delete this[k]}
 load(){}
 pause(){this.paused=true;this.onpause?.()}
 play(){
  if(this.tag==='video'&&this.className?.includes('talera-independent-original-video')){
    if(failNextOriginal){failNextOriginal=false;return Promise.reject(Object.assign(new Error('Decode refused'),{name:'NotSupportedError'}))}
    if(blockNextOriginal){blockNextOriginal=false;return Promise.reject(Object.assign(new Error('iOS gesture required'),{name:'NotAllowedError'}))}
  }
  if(this.blockOnce){
    this.blockOnce=false;
    return Promise.reject(Object.assign(new Error('iOS gesture required'),{name:'NotAllowedError'}));
  }
  this.paused=false;this.onplay?.();this.onplaying?.();return Promise.resolve()}
}
const host=new FakeElement('host');const stage=new FakeElement('stage');
const permanentAudio=new FakeElement('audio');
made.push(permanentAudio);
let sharedOwner=null;
const sharedAudible={
 claim(owner,src){
   permanentAudio.onplay=permanentAudio.onpause=permanentAudio.onended=null;
   permanentAudio.ontimeupdate=permanentAudio.onplaying=permanentAudio.onloadedmetadata=null;
   permanentAudio.pause();permanentAudio.paused=true;permanentAudio.currentTime=0;
   permanentAudio.src=src;permanentAudio.muted=false;permanentAudio.defaultMuted=false;
   if(blockNextVoice){permanentAudio.blockOnce=true;blockNextVoice=false}
   sharedOwner=owner;return permanentAudio;
 },
 release(owner){
   if(owner!==sharedOwner)return;
   permanentAudio.onplay=permanentAudio.onpause=permanentAudio.onended=null;
   permanentAudio.ontimeupdate=permanentAudio.onplaying=null;
   permanentAudio.pause();permanentAudio.src='';sharedOwner=null;
 },
 isOwner(owner){return owner===sharedOwner},get(){return permanentAudio}
};
const tapHandlers=new Map([['click',new Set()],['touchstart',new Set()],['touchend',new Set()]]);
const tapSurface={
 addEventListener(type,fn){assert.ok(tapHandlers.has(type));tapHandlers.get(type).add(fn)},
 removeEventListener(type,fn){tapHandlers.get(type)?.delete(fn)},
 tap(){
   const target={closest(){return null}};
   const finger={identifier:7,clientX:140,clientY:210};
   for(const fn of [...tapHandlers.get('touchstart')])fn({
     target,touches:[finger],changedTouches:[finger]
   });
   for(const fn of [...tapHandlers.get('touchend')])fn({
     target,touches:[],changedTouches:[finger],cancelable:true,
     preventDefault(){},stopImmediatePropagation(){}
   });
 }
};
stage.parentElement=host;
let current=memory.id;
const bodyClasses=new Set();
const fakeDots=Array.from({length:memory._zeroFrames.length},()=>({
  active:false,classList:{toggle(name,on){assert.equal(name,'active');this.active=on}}
}));
const ctx={
 window:{TaleraI18n:{setText(el,key,params){assert.equal(key,'core.media.narratorSoundHint');el.textContent=translate('nl',key,params)}},__taleraAudioControls:{isEnabled:()=>false},__taleraCreateMotorAudio(id){assert.equal(id,'talera-f5-narrator-audio');return sharedAudible}},
 navigator:{audioSession:{type:'ambient'}},
 document:{createElement(tag){const el=new FakeElement(tag);el.ownerDocument=this;made.push(el);return el},
  getElementById(id){return id==='memoryStoryScroll'?tapSurface:null},
  querySelectorAll(selector){assert.equal(selector,'.talera-photo-dot');return fakeDots},
  body:{children:[],appendChild(node){this.children.push(node);node.parentElement=this;return node},
    classList:{add(x){bodyClasses.add(x)},remove(x){bodyClasses.delete(x)}}},
  addEventListener(name,fn){
    if(!documentListeners.has(name))documentListeners.set(name,new Set());
    documentListeners.get(name).add(fn);
  },
  removeEventListener(name,fn){documentListeners.get(name)?.delete(fn)}},
 Blob:FakeBlob,console,
 URL:{createObjectURL:()=>{const x='blob:independent-voice';return x},
  revokeObjectURL(x){revoked.push(x)}},
 getComputedStyle:()=>({position:'relative'}),
 setInterval:(fn,ms)=>{intervals.push({fn,ms});return intervals.length},
 clearInterval(){},
 setTimeout:(fn,ms)=>{timeouts.push({fn,ms});return timeouts.length},
 clearTimeout(){},
 Promise
};
vm.runInNewContext(source+
  '\nthis.create=taleraCreateIndependentNarrator;',ctx);
permanentAudio.ownerDocument=ctx.document;
let fetchedMedia=[],deferredVoice=null,failVoiceRead=false,missingVideo=false,deferredOriginal=null;
const motor=ctx.create({
 stage,store:{
  blob:async id=>{assert.equal(id,'voice-original');if(failVoiceRead)throw Error('Missing local voice');return deferredVoice||new FakeBlob()},
  mediaUrl:async id=>{fetchedMedia.push(id);if(id==='video-C'&&deferredOriginal)return deferredOriginal;return missingVideo&&id==='video-C'?null:'blob:synthetic-'+id}
 },runtime:{currentMemory:()=>({id:current})}
});
await motor.open(memory);
await Promise.resolve();await Promise.resolve();
const audio=made.find(x=>x.tag==='audio');
assert.ok(audio&&audio.src==='blob:independent-voice',
  'One original voice Blob must own the narrator clock');
assert.equal(audio.muted,false,
  'Narrator voice must be unmuted even if presenter audio preference is OFF');
assert.equal(ctx.navigator.audioSession.type,'playback',
  'iPhone PWA narration must request audio-session playback, not ambient');
assert.equal(fakeDots[0].classList.active,true,'First orange dot must be active at t=0');
assert.ok(bodyClasses.has('talera-v61-narration-visual'));
assert.ok(made.some(x=>x.tag==='img'&&x.src==='blob:photo-A'),
  'Narration must render media-ID A at t=0 without the presenter');
audio.currentTime=12.1;audio.ontimeupdate();
await Promise.resolve();await Promise.resolve();
const silentVideo=made.find(x=>x.tag==='video');
assert.ok(silentVideo&&silentVideo.muted&&silentVideo.controls===false,
  'Narrated preview must be silent');
assert.ok(fetchedMedia.includes('video-C'));
assert.equal(fakeDots[2].classList.active,true,'Orange video dot must follow voice cue');
// Narrator video compositor must stop immediately at horizontal swipe intent,
// independently of the existing photo-wheel gesture implementation.
const voiceLayer=stage.children.find(x=>x.className==='talera-independent-narrator-layer'&&!x.removed);
assert.ok(voiceLayer,'Narrated player remains within original photo stage');
const validPhotoTarget={
 closest(selector){return selector==='#memoryStoryScroll'?{}:null}
};
await silentVideo.play(); // Simulate active video decode on a real iPhone.
assert.equal(silentVideo.paused,false);
dispatch('pointerdown',{pointerId:9,pointerType:'touch',isPrimary:true,
  clientX:180,clientY:200,target:validPhotoTarget});
assert.equal(audio.paused,false,'A tap without horizontal movement must keep voice playing');
dispatch('pointermove',{pointerId:9,clientX:177,clientY:239});
assert.equal(audio.paused,false,'Vertical scrolling must not pause narrator voice');
assert.equal(silentVideo.paused,false,'Vertical scrolling must not pause video');
dispatch('pointermove',{pointerId:9,clientX:132,clientY:204});
assert.equal(audio.paused,true,'Horizontal swipe must pause the voice timer immediately');
assert.equal(silentVideo.paused,true,'Horizontal swipe must stop iOS video decoding immediately');
assert.equal(voiceLayer.style.visibility,'hidden',
  'Narrator video compositor must be hidden behind the existing wheel');
dispatch('pointerup',{pointerId:9});
dispatch('talera:wheel-motion',{detail:{active:false}});
await Promise.resolve();
assert.equal(voiceLayer.style.visibility,'','Canceled swipe must restore narrator layer');
assert.equal(audio.paused,false,'Canceled swipe must restore audible narration');
assert.equal(silentVideo.paused,false,'Canceled swipe must restore silent video preview');
assert.equal(ctx.navigator.audioSession.type,'playback');

assert.equal(fakeDots[0].classList.active,false);
audio.currentTime=21.1;audio.ontimeupdate();
await Promise.resolve();await Promise.resolve();
assert.ok(made.some(x=>x.tag==='img'&&x.src==='blob:photo-B'));
assert.equal(fakeDots[1].classList.active,true,'Orange photo dot must follow voice cue');
audio.currentTime=35.1;audio.ontimeupdate();
await Promise.resolve();await Promise.resolve();
assert.equal(fakeDots[2].classList.active,true,'Repeated video cue must update orange dot');
audio.onended();
await Promise.resolve();await Promise.resolve();
assert.ok(timeouts.some(x=>x.ms===4000),
  'Only AFTER voice ends may unused photos use the post-voice clock');
assert.equal(fakeDots[3].classList.active,true,'Unshown-photo phase moves orange dot');
const s1=timeouts.at(-1);s1.fn(); // Skip synthetic unused photo.
await new Promise(resolve=>setImmediate(resolve)); // Let original ID Blob resolve.
const videos=made.filter(x=>x.tag==='video');
assert.ok(videos.length>=2,'Original round creates a native video after the muted cue');
assert.equal(videos.at(-1).muted,false,'Original native video owns its own audible soundtrack');
assert.equal(videos.at(-1).src,'blob:synthetic-video-C','Original media URL belongs to the video alone');
assert.equal(videos.at(-1).paused,false,'Native original video starts automatically when allowed');
assert.equal(audio.src,'','Voice source has been released before original video playback');
assert.equal(audio.paused,true,'Voice output is silent, not a second video decoder');
assert.strictEqual(made.filter(x=>x.tag==='audio').at(-1),audio,'Persistent voice node retained for future narration');
assert.equal(host.children.some(x=>x.tag==='button'&&!x.removed),false,
  'The original-video round must NOT require a separate Listen button');
assert.equal(fakeDots[2].classList.active,true,'Original-video round selects correct dot');
const finalPicture=made.filter(x=>x.tag==='video').at(-1);
await finalPicture.play();
dispatch('pointerdown',{pointerId:14,pointerType:'touch',isPrimary:true,
  clientX:202,clientY:210,target:validPhotoTarget});
dispatch('pointermove',{pointerId:14,clientX:166,clientY:212});
assert.equal(finalPicture.paused,true,'Original final video must also freeze during swipe');
assert.equal(audio.paused,true,'Voice node remains released during original-video swipe');
assert.equal(voiceLayer.style.visibility,'hidden');

current='pwa:another-memory';motor.stop();
assert.equal(bodyClasses.has('talera-v61-narration-visual'),false);
assert.equal(ctx.navigator.audioSession.type,'ambient',
  'Narrator must restore original native audio session when switching motors');
assert.equal(documentListeners.get('pointerdown')?.size||0,0,
  'Narrator pointer listeners must be removed after story change');
assert.equal(documentListeners.get('talera:wheel-motion')?.size||0,0,
  'Narrator wheel-finish listener must never leak into ordinary presentation');
assert.ok(stage.children.every(x=>x.removed||!x.className?.includes('talera-independent-narrator-layer')));
assert.ok(revoked.includes('blob:independent-voice'));

// A persistent global presenter OFF must not silence the separated narrator.
current=memory.id;
ctx.window.__taleraAudioControls.isEnabled=()=>false;
await motor.open(memory);
await Promise.resolve();await Promise.resolve();
const independentAudio=made.filter(x=>x.tag==='audio').at(-1);
assert.equal(independentAudio.muted,false);
assert.equal(ctx.navigator.audioSession.type,'playback');
independentAudio.onended();
await new Promise(resolve=>setImmediate(resolve));
const photoTimer=timeouts.at(-1);photoTimer.fn();
await new Promise(resolve=>setImmediate(resolve));
const ownVideo=made.filter(x=>x.tag==='video').at(-1);
assert.equal(ownVideo.muted,false,'Native original video must be audible independently of presenter');
assert.equal(ownVideo.src,'blob:synthetic-video-C');
assert.equal(independentAudio.paused,true);
assert.equal(independentAudio.src,'');
motor.stop();
assert.equal(ctx.navigator.audioSession.type,'ambient');

// Simulate genuine iOS autoplay failure. An ordinary-video gesture may
// already have authorized this single node. If Safari still rejects an
// audible play, the EXISTING presentation surface is the only recovery tap.
blockNextVoice=true;
await motor.open(memory);
await new Promise(resolve=>setImmediate(resolve));
const blockedAudio=made.filter(x=>x.tag==='audio').at(-1);
const permission=ctx.document.body.children.find(x=>x.tag==='div'&&
  x.id==='talera-f5-narrator-sound-hint'&&!x.removed);
assert.ok(permission,'Safari rejected voice sound must show a temporary non-interactive hint');
assert.equal(permission.textContent,'Tik één keer voor geluid');
assert.equal(blockedAudio.paused,true,'iOS denied autoplay must not be mistaken for playback');
tapSurface.tap();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(blockedAudio.paused,false,'Genuine presentation tap must start original voice');
assert.equal(blockedAudio.muted,false);
assert.equal(permission.removed,true);
motor.stop();
assert.equal(ctx.navigator.audioSession.type,'ambient');
assert.equal([...tapHandlers.values()].every(set=>set.size===0),true,
  'Narrator touch/click handlers must not leak into ordinary presentation');
assert.equal(made.filter(x=>x.tag==='audio').length,1,
  'One persistent audio node must survive all voice/video transitions');

// Audio-only memories: no fictitious media/cues or second player. The
// visual component gets the existing original Blob + existing audio clock.
let orbMounts=0,orbDestroyed=0,orbBlob=null,orbTicks=[];
ctx.taleraMountVoiceOrb=layer=>{
  assert.equal(layer.className,'talera-independent-narrator-layer');orbMounts++;
  return {preparePlayback(blob){orbBlob=blob},playbackTick(audio,duration){
    assert.equal(audio,permanentAudio);orbTicks.push({at:audio.currentTime,duration,paused:audio.paused})},
    destroy(){orbDestroyed++}};
};
const voiceOnly={id:'pwa:voice-only-synthetic',_zeroItems:[{kind:'audio',key:'voice-original'}],
  _zeroFrames:[],_taleraNarrationCues:[],_taleraNarrationDurationMs:301000};
assert.deepEqual(Array.from(motor.plan(voiceOnly).cues),[]);
current=voiceOnly.id;
let releaseVoice;deferredVoice=new Promise(resolve=>{releaseVoice=resolve});
const pendingVoice=motor.open(voiceOnly);
assert.equal(orbMounts,1,'The approved orb must mount before a cold original audio read completes');
assert.equal(orbBlob,null);assert.equal(permanentAudio.paused,true);
releaseVoice(new FakeBlob());await pendingVoice;deferredVoice=null;
assert.equal(orbMounts,1);assert.ok(orbBlob instanceof FakeBlob);
assert.equal(permanentAudio.paused,false);
permanentAudio.currentTime=301;permanentAudio.ontimeupdate();
assert.equal(orbTicks.at(-1).at,301);
assert.equal(orbTicks.at(-1).duration,301);
permanentAudio.pause();assert.equal(orbTicks.at(-1).paused,true);
motor.stop();assert.equal(orbDestroyed,1);assert.equal(made.filter(x=>x.tag==='audio').length,1);
current=memory.id;await motor.open(memory);
assert.equal(orbMounts,1,'Photo/video narration must never use the voice-only visual');
motor.stop();
console.log('TALERA_VOICE_ONLY_EXISTING_NARRATOR_CONTRACT_PASS');

// Verify native end advances exactly once, ordinary taps cannot advance cues,
// and missing/unsupported originals do not strand the remaining queue.
const twoVideos=structuredClone(memory);
twoVideos._taleraNarrationCues.push({t:45000,mediaId:'video-E',index:4});
async function enterOriginals(){
  current=memory.id;
  await motor.open(twoVideos);
  const a=permanentAudio;
  const before=made.filter(x=>x.tag==='video').length;
  tapSurface.tap();
  assert.equal(made.filter(x=>x.tag==='video').length,before,'Ordinary tap cannot change narrator cue');
  a.onended();
  await new Promise(resolve=>setImmediate(resolve));
  timeouts.findLast(t=>t.ms===4000).fn();
  await new Promise(resolve=>setImmediate(resolve));
}
await enterOriginals();
let firstNative=made.filter(x=>x.tag==='video').at(-1);
assert.equal(firstNative.src,'blob:synthetic-video-C');
assert.equal(firstNative.muted,false);
const oldEnd=firstNative.onended;oldEnd();oldEnd();
await new Promise(resolve=>setImmediate(resolve));
let nextNative=made.filter(x=>x.tag==='video').at(-1);
assert.notEqual(firstNative,nextNative);
assert.equal(nextNative.src,'blob:synthetic-video-E');
assert.equal(firstNative.removed,true);
assert.equal(permanentAudio.src,'');
nextNative.onended();assert.notEqual(nextNative.removed,true,'Final picture remains visible until leaving the memory');motor.stop();assert.equal(nextNative.removed,true);

missingVideo=true;await enterOriginals();missingVideo=false;
nextNative=made.filter(x=>x.tag==='video').at(-1);
assert.equal(nextNative.src,'blob:synthetic-video-E','Missing original does not stop following video');motor.stop();

failNextOriginal=true;await enterOriginals();
nextNative=made.filter(x=>x.tag==='video').at(-1);
assert.equal(nextNative.src,'blob:synthetic-video-E','Decoder rejection advances once');motor.stop();

blockNextOriginal=true;await enterOriginals();
firstNative=made.filter(x=>x.tag==='video').at(-1);
assert.equal(firstNative.paused,true);
assert.ok(ctx.document.body.children.some(x=>x.id==='talera-f5-narrator-sound-hint'&&!x.removed));
tapSurface.tap();await new Promise(resolve=>setImmediate(resolve));
assert.equal(firstNative.paused,false,'Only real policy denial permits a recovery tap');
assert.equal(firstNative.muted,false);
assert.equal(permanentAudio.src,'');motor.stop();

// A cancelled swipe during a cold original read must not play an empty node.
let resolveOriginal;
deferredOriginal=new Promise(resolve=>{resolveOriginal=resolve});
await enterOriginals();
let pendingNative=made.filter(x=>x.tag==='video').at(-1);
assert.ok(!pendingNative.src&&pendingNative.paused);
dispatch('pointerdown',{pointerId:45,pointerType:'touch',isPrimary:true,clientX:200,clientY:210,target:validPhotoTarget});
dispatch('pointermove',{pointerId:45,clientX:163,clientY:210});
dispatch('pointerup',{pointerId:45});
dispatch('talera:wheel-motion',{detail:{active:false}});
assert.ok(!pendingNative.src&&pendingNative.paused,'Cancelled swipe must not start an empty decoder');
resolveOriginal('blob:synthetic-video-C');deferredOriginal=null;
await new Promise(resolve=>setImmediate(resolve));
assert.equal(pendingNative.src,'blob:synthetic-video-C');
assert.equal(pendingNative.paused,false);
motor.stop();

failVoiceRead=true;current=memory.id;await motor.open(memory);failVoiceRead=false;
assert.ok(stage.children.every(x=>x.removed||!x.className?.includes('talera-independent-narrator-layer')));
await motor.open(memory);assert.equal(permanentAudio.paused,false,'A failed voice read can be reopened');motor.stop();

assert.ok(!source.includes('syncPicture')&&!source.includes('narratorAudible.claim(s,url)'),'Obsolete soundtrack split must be absent');
assert.doesNotMatch(source,/\bvideoSerial\b/,'The native cue video already has an object-identity lifetime guard');
assert.doesNotMatch(page,/\b(?:autoInterval|AUTO_STEP_MS)\b/,'The ordinary queue must not retain an unused interval or its timing constant');
console.log('TALERA_NATIVE_NARRATOR_QUEUE_FAILURE_CONTRACT_PASS');


console.log('TALERA_INDEPENDENT_NARRATOR_TEST_PASS',JSON.stringify({
 originalIdsUnchanged:true,repeatSwipesRetained:true,
 recorderAndPresentationSourcesDistinct:true,
 narrationNoPresentationFunctions:true,voiceClockDrivesCues:true,
 videoSilentDuringVoice:true,remainingPhotosAfterVoice:true,
 originalVideoAudioAfterVoice:true,oneNativeVideoWithOwnSound:true,
 noSecondListenButton:true,videoCompositorStopsOnSwipe:true,
 tapOrVerticalMoveKeepsPlayback:true,abortedSwipeResumes:true,
 orangeDotsFollowAllCues:true,
 nativeAudioSessionPlayback:true,nativeSessionRestored:true,
 originalAudioIndependentOfPresenter:true,iOSListenGestureRecoverable:true,
 narratorAudioNodeSingle:true,temporarySoundHintNoButton:true,
 isolatedCleanup:true,
 actualIphoneAccepted:false,productionChanged:false
}));
