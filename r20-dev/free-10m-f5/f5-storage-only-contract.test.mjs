// TALERA Free F5 exact WhatsApp origin — ONLY storage/connectivity, not UX.
// All tests use synthetic identifiers; no live TALERA data or Cloudflare secret.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {scopeLocalMemories,privateAccountScope} from './f5-local-scope.mjs';
import {referencePages,guestPages} from './generated/public-template-map.mjs';
import './f5-editor-clean-layout.test.mjs';
import './f5-domain-links.test.mjs';
import {LEGACY_DESIGN_OG_IMAGE,WELCOME_URL} from './f5-domain-links.mjs';
import '../free-10m-social-do/guest-preview-policy.test.mjs';
import {alignEditedNarrationCueRefs} from './f5-edit-cue-rebind.mjs';
import {retainEditorCanonicalMediaIds} from './f5-editor-canonical-refs.mjs';
import {preserveOriginalMediaIdsOnEdit} from './f5-library-editor-stable-save.mjs';
import {exposeScopedStorageAsData,patchAuthenticatedEditReturn} from './f5-edit-return.mjs';
import {editReturnBrowserSources} from './generated/f5-edit-return-browser.mjs';
import {muteEditorOnlyVideo,restoreEditorVideoCover} from './f5-editor-video-mute-guard.mjs';

const root='r20-dev/';
const publicRoot=root+'free-10m-delivery/public';
for(const map of [referencePages,guestPages]){
 for(const [route,asset] of Object.entries(map)){
  if(!['/mijn-leven','/present','/tell'].includes(route))continue;
  const html=readFileSync(publicRoot+asset,'utf8');
  assert.ok(!html.includes(LEGACY_DESIGN_OG_IMAGE),'Legacy design metadata in served '+route);
 }
}
const {verifiedPublicScripts}=await import('./generated/public-template-map.mjs');
const menu=readFileSync(publicRoot+verifiedPublicScripts['/__clean/menu-integration.mjs'],'utf8');
assert.ok(menu.includes(WELCOME_URL),'Packaged menu must use the approved welcome destination');
assert.ok(menu.includes('talera-video-quality')&&menu.includes('talera-video-quality-v1'),
  'The existing settings menu must expose the local quality preference');
for(const route of ['/__clean/talera-video-quality.mjs','/__clean/talera-mediabunny.mjs'])
 assert.ok(readFileSync(publicRoot+verifiedPublicScripts[route],'utf8').length>100,'Missing local video module: '+route);
const videoEditor=readFileSync(publicRoot+referencePages['/tell'],'utf8');
assert.ok(videoEditor.includes('video:Infinity')&&videoEditor.includes("k==='photo'&&f.size>20*1024*1024"),
 'Remove the old video-only ceiling without changing the photo limit');
assert.ok(videoEditor.includes('TALERA-FRAME-1')&&videoEditor.includes('mem.makeVideoPoster?mem.makeVideoPoster(file):null')&&videoEditor.includes('await mem.cacheVideoPoster?.(item.key,poster)'), 'The same editor uses the confirmed-frame producer and guarded canonical writer');
assert.ok(!videoEditor.includes('for(const image of images)store.put(image)'), 'Editor Save may no longer bypass canonical miniatures');
assert.ok(videoEditor.includes('taleraReportVideoFallback')&&videoEditor.includes('video-sources-v1'),
 'Video fallback and duplicate-source recognition must be packaged in the real editor');

const base='https://talera-design-cleanup-fase1-test-20261107.mark-a39.workers.dev';
const build=readFileSync(root+'free-10m-delivery/build.mjs','utf8');
const assets=readFileSync(root+'free-10m-f5/f5-public-assets.mjs','utf8');
const gateway=readFileSync(root+'free-10m-f5/f5-worker.mjs','utf8');
const config=JSON.parse(readFileSync(root+'free-10m-f5/wrangler.staging.jsonc','utf8'));
assert.ok(build.includes(base),'Wrong public source in anonymous Free build');
assert.ok(assets.includes(base),'Wrong public source in embedded/public Free asset build');
assert.ok(!build.includes('talera-account-birthdate-test-20261107.mark-a39.workers.dev'),
  'Do not silently switch back to a different UI origin');
for(const forbidden of [
 'addTransparentVideoPicker','eliminateFirstSwipeBlank',
 'taleraF5AddVideoButton','talera-f5-narrated-swipe-band',
 'f5PrewarmFirstAdjacent','talera-f5-media-status'
])assert.ok(!gateway.includes(forbidden),'Storage-only app contains UI patch '+forbidden);
assert.ok(gateway.includes('const editReturnAccountScope=await privateAccountScope(actor.id);')&&
  gateway.includes('scopeLocalMemories(privateHtml,editReturnAccountScope)'),
  'Private local media must be bound to verified session identity');
assert.ok(gateway.includes("pathname==='/tell'?preserveOriginalMediaIdsOnEdit(retainEditorCanonicalMediaIds(alignEditedNarrationCueRefs(scoped),editReturnBrowserSources.editorLibrary.poster),editReturnBrowserSources.editorLibrary):scoped"),
  'Only recording media-ID integrity is allowed as an editor storage correction');
assert.ok(gateway.includes("const silenced=pathname==='/tell'?restoreEditorVideoCover(muteEditorOnlyVideo(stableEditedCues)):stableEditedCues;")&&
  gateway.includes('const editReturnHtml=patchAuthenticatedEditReturn(silenced,pathname,editReturnAccountScope,editReturnBrowserSources);')&&
  gateway.includes('const threeTabHome=homeScreen?evenlySpaceThreeHomeTabs(editReturnHtml):editReturnHtml;')&&
  gateway.includes("const storageHtml=homeScreen||presentation||pathname==='/tell'")&&
  gateway.includes('exposeScopedStorageAsData(birthYearHtml,editReturnAccountScope,{homeScreen,presentation})')&&
  gateway.includes('assetizeHtml(scopedHtml,new Set([...approvedAssets,...languageAssets]))'),
  'Existing approved editor video muting and three-tab Home must retain the same scoped storage');
assert.ok(gateway.includes("if(p==='/api/version'&&m==='GET')"),
  'Restore the original periodic version check without replacing the UI');
assert.ok(gateway.includes('allowedVersionCheck(url,m)'),
  'Keep strict original first-party query allowlisting');
assert.equal(config.name,'talera-free-f5-combined-stage-20261108');
assert.equal(config.durable_objects.bindings.length,7);
assert.equal(config.d1_databases?.length||0,0);
assert.deepEqual(config.r2_buckets,[{binding:"R2_WHATSAPP_MEDIA",bucket_name:"talera-free-whatsapp-temporary",jurisdiction:"eu",remote:false}]);
assert.equal(config.vars.WHATSAPP_MEDIA_WRITE_MODE,"r2");
assert.equal(config.services?.length||0,0);

const account1='ba6a9010-00ed-4e29-b14d-c9632bd74047';
const account2='45dc3d56-b7fb-44cf-bc3f-4c04338f64c6';
const s1=await privateAccountScope(account1);
const s2=await privateAccountScope(account2);
assert.match(s1,/^[a-f0-9]{64}$/);
// Golden account-local namespace fixed before the owner's real iPhone media.
// An accidental change would point the SAME signed-in account at a new,
// empty IndexedDB while its prior original blobs remain hidden on-device.
// Never change this mapping without an explicitly approved, verified,
// nondestructive migration plan.
assert.equal(s1,
  'a6afaca11456c65ab2b306da6eba92b3890a82d161a644862bc39c4c467ef03c',
  'SAME USER ACCOUNT NOW POINTS TO A DIFFERENT PRIVATE LIBRARY');
assert.notEqual(s1,s2,'Account separation is mandatory');
assert.equal(s1,await privateAccountScope(account1),'Same account must restore same local storage');
const html='<html><head><style>body{color:#071A3D}</style></head><body>'+
 '<h1>ORIGINAL TALERA</h1>'+
 '<script id="talera-memory-store-v1">var DB_NAME=\'talera-lifeline-dev-local-v1\';</script>'+
 '<script>const edit=indexedDB.open("talera-lifeline-dev-local-v1");</script>'+
 '<script>const remove=indexedDB.open(\'talera-lifeline-dev-local-v1\');</script>'+
 '<script>const year=\'talera-dev-birthyear-v1\';</script>'+
 '<p>Exact original buttons, styling, logos and gesture handlers stay here.</p></body></html>';
const result=scopeLocalMemories(html,s1);
const original='talera-lifeline-dev-local-v1';
const privateDb='talera-free-local-'+s1.slice(0,32)+'-v1';
const birthKey='talera-free-birthyear-'+s1.slice(0,32)+'-v1';
assert.equal(html.split(original).length-1,3,'All three editor/store/delete references present');
assert.equal(result.split(privateDb).length-1,3,'All three references must use same account DB');
assert.ok(!result.includes(original),'No shared legacy memory DB name may survive');
assert.equal(result,
  html.replaceAll(original,privateDb).replaceAll('talera-dev-birthyear-v1',birthKey),
  'No markup or styling changes beyond isolated storage namespace');
assert.ok(!scopeLocalMemories(html,s2).includes(privateDb),'Different user is isolated');
assert.throws(()=>scopeLocalMemories(html,'123'),/INVALID_PRIVATE_LOCAL_SCOPE/);
// Regression for the ACTUAL packaged /tell page: the latest photo File-copy
// must remain compatible with private editor media-ID preservation.
// This is read-only source/HTML composition, not a new app or media test.
const packagedTellPath=referencePages['/tell'];
assert.match(packagedTellPath||'',new RegExp('^/__talera_free/f5references/[a-f0-9]{64}[.]html$'),
 'Expected the exact same /tell artifact that the existing Worker serves');
const packagedTell=readFileSync('r20-dev/free-10m-delivery/public'+packagedTellPath,'utf8');
assert.equal(packagedTell.split('blob:taleraOwnedPhotoUploads[j]').length,2,
 'Current /tell must store owned original photo bytes');
assert.ok(!packagedTell.includes('blob:uploads[j]'),
 'No original photo picker-backed File may be persisted in /tell');
// Both real generated variants keep the same editor patch, not a second UI.
for(const page of [packagedTell,readFileSync('r20-dev/free-10m-delivery/public'+guestPages['/tell'],'utf8')]){
 const start=page.indexOf('function setupV20Tags(g,details){'),end=page.indexOf('}function setupV10(',start);
 assert.ok(start>0&&end>start);
 const owner=page.slice(start,end);
 assert.ok(page.includes('id="talera-memory-first-editor"')&&owner.includes('await saveDraft();paint()'));
 assert.ok(owner.includes('dialog.showModal()')&&owner.includes('talera-tag-apply')&&owner.includes('talera-tag-cancel'));
 assert.ok(owner.includes('talera-kenmerken-voorkeuren-v1')&&owner.includes('talera-kenmerken-catalog-v1'));
 assert.ok(owner.includes('pending.length<16')&&owner.includes('...catalog,...favorites,...pending'));
 assert.ok(page.includes("new URLSearchParams(location.search).get('edit')===g.existing"));
 // Parse the real emitted classic script, not just the JS generator.
 // A line comment in the join('') array must never break the delivered editor.
 const topicScroll=page.match(/<script id="talera-free-tell-topic-scroll-only">([\s\S]*?)<\/script>/);
 assert.ok(topicScroll,'Existing topic-scroll script must be packaged in both editors');
 assert.doesNotThrow(()=>new Function(topicScroll[1]),'Generated editor height script must parse');
 assert.ok(topicScroll[1].includes('--talera-tag-visible-height'),'Whole-row viewport bound must be delivered');

}
const editorSources=editReturnBrowserSources.editorLibrary;
assert.ok(editorSources&&['poster','receipt','writeReceipt','readDraft','payload'].every(k=>
 typeof editorSources[k]==='string'&&!editorSources[k].includes('__name(')));
for(const k of ['poster','receipt','writeReceipt','readDraft','payload'])assert.doesNotThrow(()=>new Function('return ('+editorSources[k]+')'));
const privateTell=preserveOriginalMediaIdsOnEdit(retainEditorCanonicalMediaIds(
 alignEditedNarrationCueRefs(scopeLocalMemories(packagedTell,s1)),editorSources.poster),editorSources);
assert.ok(privateTell.includes('await taleraPayload.prepare(files[j].key,taleraOwnedPhotoUploads[j])'),
 'Private editor must store the SAME byte-owned originals in the shared payload');
assert.ok(privateTell.includes('payloadPlans.push(existing&&canonicalIds!==undefined&&canonicalIds[j]?null:')&&
 privateTell.includes('payloadPlans.filter((plan,j)=>plan&&!reused.has(j))'),
 'Editing must never create write plans for retained original media IDs');
assert.ok(!privateTell.includes('blob:uploads[j]'),
 'Editor must never revert the byte-owned photo storage correction');
console.log('TALERA_F5_PACKAGED_TELL_PHOTO_COPY_EDITOR_COMPOSITION_PASS');
// Check the exact authenticated worker composition of the real built editor
// and present, not just the test fixture's source strings.
const editorHtml=patchAuthenticatedEditReturn(restoreEditorVideoCover(muteEditorOnlyVideo(privateTell)),'/tell',s1,editReturnBrowserSources);
const editorWithStorageData=exposeScopedStorageAsData(editorHtml,s1);
const editorScripts=html=>[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(match=>match[1]);
const otherEditor=editorHtml.replaceAll(s1,s2).replaceAll(s1.slice(0,32),s2.slice(0,32));
const otherWithStorageData=exposeScopedStorageAsData(otherEditor,s2);
assert.deepEqual(editorScripts(editorWithStorageData),editorScripts(otherWithStorageData));
assert.ok(editorWithStorageData.includes('data-talera-database="'+privateDb+'"'));
assert.ok(editorWithStorageData.includes('data-talera-birth-key="talera-free-birthyear-'+s1.slice(0,32)+'-v1"'));
assert.equal(editorWithStorageData.split('.dataset.taleraDatabase').length-1,3);
assert.equal(editorWithStorageData.split('.dataset.taleraBirthKey').length-1,2);
assert.throws(()=>exposeScopedStorageAsData(editorHtml,s2),/SCOPED_STORAGE_DATA_SOURCE_DRIFT/);

assert.ok(editorHtml.includes('draftDiscardPristineEdit:discardFreshEditConcept')&&editorHtml.includes('talera-f5-edit-return-eye'));
assert.ok(editorHtml.includes('draftDiscardCompletedEdit:discardCompletedEditConcept')&&
 editorHtml.includes('taleraRememberSavedDraft(tx,editorDraft,meta,files)')&&
 editorHtml.includes("await mem.blob(item.key+':phone-v1')"),
 'The same private editor contains all three focused media/draft corrections');

const packagedHome=readFileSync(publicRoot+referencePages['/mijn-leven'],'utf8');
const homeWithStorageData=scope=>exposeScopedStorageAsData(scopeLocalMemories(packagedHome,scope),scope,{homeScreen:true});
const homeOne=homeWithStorageData(s1),homeTwo=homeWithStorageData(s2);
assert.deepEqual(editorScripts(homeOne),editorScripts(homeTwo));
assert.match(homeOne,new RegExp('<html[^>]+data-talera-database="'+privateDb+'"'));
assert.ok(homeOne.includes('data-talera-birth-key="'+birthKey+'"'));
assert.equal(homeOne.split('document.documentElement.dataset.taleraDatabase').length-1,2);
assert.equal(homeOne.split('document.documentElement.dataset.taleraBirthKey').length-1,2);
const packagedPresent=readFileSync('r20-dev/free-10m-delivery/public'+referencePages['/present'],'utf8');
const presentHtml=patchAuthenticatedEditReturn(scopeLocalMemories(packagedPresent,s1),'/present',s1,editReturnBrowserSources);
assert.ok(presentHtml.includes('id="talera-f5-edit-return-frame"')&&presentHtml.includes('talera-free-edit-return-'+s1.slice(0,32)));
console.log('TALERA_EDIT_RETURN_REAL_PACKAGED_SOURCE_COMPOSITION_PASS');

// Fault-inject the EXACT authenticated editor routines, not an invented
// preview implementation. The native decoder is suspended/fails during two
// camera-like background/foreground cycles, then returns a decoded frame.
// This is deterministic lifecycle coverage, not an iPhone acceptance claim.
{
 const from=editorHtml.indexOf('const taleraV61CoverRetries=new Map()');
 const to=editorHtml.indexOf('function tileHtml(',from);
 assert.ok(from>=0&&to>from,'Authenticated editor recovery must be composed');
 const code=editorHtml.slice(from,to),video=new Blob(['original-video'],{type:'video/mp4'});
 const photo=new Blob(['original-photo'],{type:'image/png'}),jpeg=new Blob(['derived-preview'],{type:'image/jpeg'});
 const assets=new Map([['video',video],['photo',photo]]),previewBlobs=new Map(),writes=[],timers=new Map();
 let serial=0,created=0,blocked=true,refresh=0;
 const docEvents=new Map(),winEvents=new Map();
 function tile(id){return {dataset:{id},child:null,querySelector(){return this.child},
  appendChild(v){this.child=v;v.isConnected=true;v.owner=this}}}
 const tiles=[tile('video'),tile('photo')];
 const document={visibilityState:'visible',querySelectorAll:()=>tiles,
  addEventListener(name,fn){docEvents.set(name,fn)},
  createElement(tag){
   assert.equal(tag,'video');created++;
   return {style:{},listeners:new Map(),readyState:0,videoWidth:0,videoHeight:0,
    isConnected:false,src:'',setAttribute(){},removeAttribute(){this.src=''},pause(){},play(){return Promise.resolve()},
    addEventListener(name,fn){this.listeners.set(name,fn)},
    remove(){if(this.owner?.child===this)this.owner.child=null;this.isConnected=false},
    load(){if(!this.src)return;if(blocked){this.listeners.get('error')?.();return}
     this.readyState=2;this.videoWidth=128;this.videoHeight=96;this.listeners.get('loadeddata')?.()}
   };
  }};
 const window={addEventListener(name,fn){winEvents.set(name,fn)}};
 const context=vm.createContext({document,window,assets,previewBlobs,Blob,
  kind:f=>f?.type.startsWith('video/')?'video':'photo',originalUrl:id=>'blob:'+id,
  setTimeout(fn){const id=++serial;timers.set(id,fn);return id},
  clearTimeout:id=>timers.delete(id),requestAnimationFrame:fn=>fn(),
  mem:{captureVideoPosterFrame:async(v,current)=>{await Promise.resolve();return current()&&v.readyState>=2?jpeg:null},cacheVideoPoster:async()=>true},groups:[],refreshPreview:id=>{assert.equal(id,'video');refresh++;tiles[0].child?.remove()},
  writeFiles:async rows=>writes.push(...rows),console:{warn(){}}
 });
 vm.runInContext(code+'\nglobalThis.attach=taleraV61AttachNativeCovers;',context);
 const visibility=state=>{document.visibilityState=state;docEvents.get('visibilitychange')()};
 const tick=async()=>{const pending=[...timers.values()];timers.clear();for(const fn of pending)fn();await new Promise(ok=>setImmediate(ok))};
 context.attach();assert.equal(created,1);assert.equal(tiles[0].child,null);
 visibility('hidden');assert.equal(timers.size,0);await tick();assert.equal(created,1);
 visibility('visible');winEvents.get('focus')();winEvents.get('pageshow')({persisted:false});
 assert.equal(timers.size,1,'Resume signals must not queue duplicate retries');
 await tick();assert.equal(created,2);assert.equal(timers.size,1,'One bounded next retry, not a duplicate decoder loop');
 assert.equal(previewBlobs.size,0);
 await tick();await tick();assert.equal(created,4);assert.equal(timers.size,0,'Three bounded retries per visible cycle, no endless loop');
 visibility('hidden');blocked=false;visibility('visible');await tick();
 assert.equal(created,5);assert.equal(previewBlobs.get('video'),jpeg);
 assert.equal(refresh,1);assert.equal(writes.length,1);assert.equal(writes[0][0],'preview:video');assert.equal(writes[0][1],jpeg);
 assert.equal(assets.get('video'),video);assert.equal(assets.get('photo'),photo);
 visibility('hidden');visibility('visible');winEvents.get('focus')();await tick();
 assert.equal(created,5,'Existing healthy cover is never decoded again');
 console.log('TALERA_EDITOR_VIDEO_COVER_CAMERA_RESUME_BOUNDED_RETRY_ORIGINAL_UNCHANGED_PASS');
}

// Execute the same authenticated editor fragment with six independent
// originals and controlled asynchronous frame acquisitions. A ready
// fallback must stay visible while a due retry waits for a free slot.
{
 const from=editorHtml.indexOf('const taleraV61CoverRetries=new Map()');
 const to=editorHtml.indexOf('function tileHtml(',from);
 const code=editorHtml.slice(from,to),ids=Array.from({length:6},(_,i)=>'video-'+i);
 const assets=new Map(ids.map(id=>[id,new Blob([id],{type:'video/mp4'})]));
 const originalAssets=new Map(assets),previewBlobs=new Map(),jpeg=new Blob(['real-derivative-double'],{type:'image/jpeg'});
 const tiles=ids.map(id=>({dataset:{id},child:null,querySelector(){return this.child},appendChild(v){this.child=v;v.isConnected=true;v.owner=this}}));
 const frames=[],timers=new Map(),pending=new Map(),loads=[],resets=[],writes=[],events=new Map();let serial=0;
 const document={visibilityState:'visible',querySelectorAll:()=>tiles,addEventListener(){},createElement(tag){
  assert.equal(tag,'video');
  return {style:{},listeners:new Map(),readyState:0,videoWidth:0,videoHeight:0,duration:1,paused:true,isConnected:false,src:'',
   setAttribute(){},removeAttribute(){this.src=''},pause(){this.paused=true},play(){this.paused=false;return Promise.resolve()},
   addEventListener(name,fn){this.listeners.set(name,fn)},remove(){if(this.owner?.child===this)this.owner.child=null;this.isConnected=false},
   load(){if(!this.src){resets.push(this.owner.dataset.id);return}loads.push(this.owner.dataset.id);this.readyState=2;this.videoWidth=128;this.videoHeight=96;this.listeners.get('loadedmetadata')?.();this.listeners.get('loadeddata')?.()}
  };
 }};
 const context=vm.createContext({document,window:{addEventListener(name,fn){events.set(name,fn)}},assets,previewBlobs,Blob,
  kind:()=> 'video',originalUrl:id=>'blob:'+id,requestAnimationFrame:fn=>frames.push(fn),
  setTimeout(fn){const id=++serial;timers.set(id,fn);return id},clearTimeout:id=>timers.delete(id),
  mem:{captureVideoPosterFrame:(v,current)=>new Promise(ok=>{assert.ok(!pending.has(v));pending.set(v,image=>ok(current()?image:null))})},
  groups:[],refreshPreview:id=>context.retire(tiles.find(t=>t.dataset.id===id).child),writeFiles:async rows=>writes.push(...rows),console:{warn(){}}
 });
 vm.runInContext(code+'\nglobalThis.attach=taleraV61AttachNativeCovers;globalThis.retire=taleraV61RetireCover;globalThis.slots=()=>taleraV61CoverSlots.size;globalThis.retryState=id=>taleraV61CoverRetries.get(id);',context);
 const flush=async()=>{await new Promise(ok=>setImmediate(ok));while(frames.length){const batch=frames.splice(0);for(const f of batch)f();await new Promise(ok=>setImmediate(ok));assert.ok(context.slots()<=2)}};
 const settle=async(v,image)=>{const resolve=pending.get(v);assert.ok(resolve);pending.delete(v);resolve(image);await flush()};
 context.attach();context.attach();assert.deepEqual(loads,ids.slice(0,2));assert.equal(context.slots(),2);
 const first=tiles[0].child,fallback=tiles[1].child;
 await settle(first,jpeg);assert.deepEqual(loads,ids.slice(0,3));assert.ok(!first.isConnected);
 await settle(fallback,null);assert.deepEqual(loads,ids.slice(0,4));assert.ok(fallback.isConnected&&fallback.paused&&fallback.src==='blob:'+ids[1], 'Decoded native fallback is not destroyed');
 const retry=context.retryState(ids[1]),due=timers.get(retry.timer);timers.delete(retry.timer);due();
 assert.equal(retry.attempts,0);assert.equal(retry.due,true,'Busy slots must not consume a queued retry');assert.equal(context.slots(),2);
 await settle(tiles[2].child,jpeg);assert.equal(retry.attempts,0);assert.equal(retry.due,true);assert.ok(fallback.paused);assert.deepEqual(loads,ids.slice(0,5),'A still-blank tile must get the free slot before the visible fallback retry');
 await settle(tiles[3].child,jpeg);assert.deepEqual(loads,ids);assert.equal(retry.attempts,0);assert.equal(context.slots(),2);
 await settle(tiles[4].child,jpeg);assert.equal(retry.attempts,1);assert.equal(retry.due,false);assert.ok(!fallback.paused);assert.equal(loads.length,6,'Ready fallback reused without another native load');
 await settle(fallback,jpeg);assert.deepEqual(loads,ids);
 const late=[tiles[5].child];events.get('pagehide')({persisted:false});assert.equal(context.slots(),0);assert.equal(timers.size,0);
 for(const v of late)await settle(v,jpeg);
 assert.equal(loads.length,6,'No new decoder after nonpersisted pagehide');assert.equal(resets.length,6);
 assert.deepEqual([...previewBlobs.keys()].sort(),ids.slice(0,5));assert.equal(writes.length,5);
 for(const [id,original] of originalAssets)assert.strictEqual(assets.get(id),original);
 console.log('TALERA_EDITOR_NATIVE_COVER_TWO_ACTIVE_SLOTS_QUEUE_FALLBACK_RETRY_AND_EXIT_PASS');
}

console.log('TALERA_FREE_WHATSAPP_STORAGE_ONLY_CONTRACT_PASS',JSON.stringify({
 source:base,sevenDurableObjectBindings:true,noLegacyD1R2ProductionBind:true,privateTemporaryWhatsAppR2Only:true,
 visualAndInteractionMarkupUnchanged:true,mediaAndCuesStoredInSingleAccountDb:true,
 originalMediaAndDesignNotModified:true,realIphoneValidated:false,
 tenMillionLoadTestPassed:false
}));
