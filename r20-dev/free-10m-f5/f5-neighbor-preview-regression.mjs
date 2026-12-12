// F5: require bounded first-swipe local preview with exact approved RH19
// animation preserved, and no change to record/tell, player or timeline DB.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {eliminateFirstSwipeBlank} from './f5-neighbor-preview.mjs';
import {scopeLocalMemories} from './f5-local-scope.mjs';
const raw=readFileSync('r20-dev/free-10m-delivery/generated/reference-present.html','utf8');
const account='f'.repeat(64);
const before=scopeLocalMemories(raw,account);
const output=eliminateFirstSwipeBlank(before);
assert.notEqual(before,output);
assert.equal(output.includes('talera-lifeline-dev-local-v1'),false);
assert.ok(output.includes('talera-free-local-'+account.slice(0,32)+'-v1'));
assert.equal(output.split('f5ColdAdjacentStarted=false').length-1,1);
assert.equal(output.split('void f5PrewarmFirstAdjacent(selected)').length-1,1);
assert.equal(output.split('void f5PrewarmFirstAdjacent(visible)').length-1,1);
assert.ok(output.includes('const nearby=[sorted[i-1],sorted[i+1]].filter(Boolean)'));
assert.ok(output.includes("!first.startsWith('blob:')"));
assert.ok(output.includes("await picture.decode()"));
assert.ok(output.includes("if(f5ColdAdjacentStarted||!memory?._taleraLocal)return;"));
assert.ok(output.includes('setPhotoLayer(photoLayerA, memoryPhotoA, memoryBackdropA, left.image, 1-p, -7*p);'));
assert.ok(output.includes('setPhotoLayer(photoLayerB, memoryPhotoB, memoryBackdropB, right.image, p, 7*(1-p));'));
assert.ok(!output.includes('runtime.currentMemory()?._photoLoading?right.image')&&
  !output.includes('runtime.currentMemory()?._photoLoading?left.image'),
  'Transitions must never borrow an image from a different memory ID');
// Confirm the existing V61 recording presentation stays one-photo-at-rest,
// but the SAME existing V3 swipe band is visible while .is-visible is set.
assert.equal(output.split('id="talera-f5-narrated-swipe-band"').length-1,1);
assert.ok(output.includes('body.talera-v61-narration-visual #photoStage .talera-photo-strip.talera-wheel-strip.is-visible'));
assert.ok(output.includes('{display:block!important;visibility:visible!important;opacity:1!important}'));
assert.ok(output.includes('id="talera-v61-r12-one-photo-owner"'));
assert.ok(output.includes("belt.classList.add('is-visible')"));
assert.ok(output.includes("belt.classList.remove('is-visible')"));
assert.equal(output.split('function taleraInlineSync(').length-1,before.split('function taleraInlineSync(').length-1);

assert.ok(output.includes('setPhotoLayer(photoLayerA, memoryPhotoA, memoryBackdropA'));
assert.ok(output.includes('setPhotoLayer(photoLayerB, memoryPhotoB, memoryBackdropB'));
assert.ok(output.includes('1-p, -7*p'));
assert.ok(output.includes('p, 7*(1-p)'));
assert.ok(output.includes('function showPhoto(memory,index,manual=false)'));
assert.ok(output.includes('function renderJourneyPreview()'));
assert.ok(output.includes('async function hydrate(memory)'));
assert.ok(output.includes('function activate(memory)'));
for(const original of ['talera-zero-memory-adapter','__taleraTimelineRuntime',
  'TaleraMemories','narrationCues','photoStage','videoAtMs']){
 assert.ok(output.includes(original),'Preserve original source: '+original);
}
const scriptBodies=[...output.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
 .map(x=>x[1]);
assert.ok(scriptBodies.length>3);
let validated=0;
for(let i=0;i<scriptBodies.length;i++){
 const source=scriptBodies[i].trim();
 if(!source||source.startsWith('{"'))continue;
 new vm.Script(source,{filename:'TALERA_PRESENT_script_'+i+'.js'});
 validated++;
}
assert.ok(validated>2);
// The owner has ordered removal of all 500 built-in presentation memories.
// The ORIGINAL anonymous baseline stays available solely for existing
// animation/voice source comparison; shipped code must have no sample records.
const {referencePages,guestPages}=await import('./generated/public-template-map.mjs');
const actualPresent=referencePages['/present'];
assert.match(actualPresent||'',/^\/__talera_free\/f5references\/[a-f0-9]{64}\.html$/);
const shipped=readFileSync('r20-dev/free-10m-delivery/public'+actualPresent,'utf8');
assert.ok(shipped.includes('const MEMORIES = [];') &&
  !shipped.includes('TALERA_STRESS_MEMORIES') &&
  !shipped.includes('talera-500-fotoband-') &&
  !shipped.includes('id:50, at:') &&
  !shipped.includes('const MEMORIES = [\n'),
  'All 50 original and 450 generated example memories must be absent from the shipped presentation');
assert.ok(shipped.includes('runtime.registerMemories(memories)') &&
  shipped.includes('const memories=rows.map(toMemory).filter(Boolean)'),
  'Existing per-account IndexedDB memories must still populate the same presentation');
assert.ok(shipped.includes('let ownSerial=0,ordinaryVideo=null') &&
  shipped.includes('runtime.currentMemory()?.id!==memory.id') &&
  shipped.includes('memory.photos[next]!==src') &&
  shipped.includes('window.__taleraOrdinarySelectPhoto='),
  'Single ordinary presentation controller must be bound to the selected memory ID');
assert.ok(shipped.includes("memory.thumbnail=photos[0]||placeholder;"),
  'One own thumbnail comes from this memory’s FIRST media item, photo or video');
assert.ok(shipped.includes('if(index===0)memory.thumbnail=cover;')&&
  shipped.includes("if(frames[0]?.kind==='video'&&!frames[0].url)"),
  'When a video starts a memory without stored still, derive its OWN first frame only');
// The sole account-local store now owns the shared sidecar writer. Verify
// it is mounted inside the memory store and can only write the derivative
// for a current, own video; the presentation remains a caller, not an owner.
assert.ok(shipped.includes('store.cacheVideoPoster=async(key,still,requestSignal)=>')&&
  shipped.includes("item=>isVideo(item)&&item.key===key")&&
  shipped.includes("const suffix=':phone-v1'")&&
  shipped.includes("encodeInline({key:key+suffix,blob:still})")&&
  shipped.includes("shape(original)!==previous.signature||!refs(catalog,key).length")&&
  shipped.includes("match&&q.result===key&&active(signal)){files.put(encoded)")&&
  shipped.includes("if(route!=='/mijn-leven')return;")&&
  shipped.includes("await taleraClosedMakeCover(memory,{key:first.key,kind:'video',url:null},0,[],true)")&&
  shipped.includes('await store.cacheVideoPoster?.(frame.key,blob,signal)')&&
  shipped.includes('await store.makeVideoPoster(original,signal)')&&
  shipped.includes('f5CancelObsoletePosterWork(memory?.id??null)'),
  'Only the own VIDEO first-frame JPEG may be prewarmed/persisted in existing scoped IDB');

assert.ok(shipped.includes('tile.el.dataset.owner=owner') &&
  shipped.includes("tile.el.style.visibility='hidden'"),
  'Each recycled strip tile must be hidden until its own image is decoded');
assert.ok(!shipped.includes('readyNeighbour?.currentSrc') &&
  !shipped.includes('const fallback=mem._taleraLocal?(') &&
  !shipped.includes('const fallback=base?.complete&&base.naturalWidth?'),
  'No own or sample thumbnail may borrow a different memory image');
assert.equal(shipped.split('function showPhoto(memory,index,manual=false').length-1,1,
  'There must be only one ordinary photo selector');
assert.ok(shipped.includes("if(!memory._zeroItems?.some(item=>item.kind==='audio')){") &&
  shipped.includes('window.__taleraOrdinaryActivate?.(memory)'),
  'Unvoiced memory must bypass original narrator before playing ordinary video');
assert.ok(shipped.includes('function playOrdinaryVideo(memory,index)') &&
  shipped.includes("window.TaleraLibrary?.blob?.(key)") &&
  shipped.includes('window.TaleraLibrary=window.TaleraLibraryFactory.create(window.TaleraMemories)') &&
  !shipped.includes("window.TaleraMemories?.blob?.(key)"),
  'Ordinary video must read original media through the single account-local library');
const libraryFactory=readFileSync('r20-dev/free-10m-f5/f5-library-access.browser.js','utf8');
assert.ok(shipped.includes(libraryFactory),'Shipped page must include the exact library gateway');
// The account-local memory store is the sole physical IndexedDB owner.
const memoryStores=[...shipped.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
 .filter(m=>m[1].includes('talera-memory-store-v1'));
assert.equal(memoryStores.length,1,'Exactly one physical library owner');
assert.ok(memoryStores[0][2].includes('const taleraPayload=')&&
 memoryStores[0][2].includes('taleraPayload.read('),
 'Only the existing library owner may resolve original payloads');
const playerWithoutLibrarySource=shipped.replace(memoryStores[0][0],'').replace(libraryFactory,'');
for(const name of ['list','get','blob','mediaUrl','displayUrl']){
 assert.ok(!playerWithoutLibrarySource.includes('store.'+name+'('),
  'The presentation may not bypass the library for '+name);
}

const narratorMarkers=['function taleraCreateIndependentNarrator({stage,store,runtime})',
  "const narratorAudible=window.__taleraCreateMotorAudio('talera-f5-narrator-audio')",
  'const taleraIndependentNarrator=taleraCreateIndependentNarrator'];
for(const marker of narratorMarkers)assert.ok(shipped.includes(marker),'Independent narrator marker missing: '+marker);
const legacy=/\btaleraInline\w*\b|\b__taleraInline\w*\b|\b__taleraV31SelectPhoto\b/;
assert.ok(!legacy.test(shipped),'No obsolete third runtime engine in the private/shared presenter');
const anonymous=readFileSync('r20-dev/free-10m-delivery/public'+guestPages['/present'],'utf8');
assert.ok(!legacy.test(anonymous)&&anonymous.includes('window.__taleraTimelineRuntime?.registerMemories([]);')&&
 anonymous.includes('TALERA_GUEST_LIBRARY_OWNER_MISSING'),
 'Signed-out presenter retains an empty gated library and no obsolete runtime motor');
const shippedScripts=[...shipped.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(x=>x[1]);
let compiled=0;
for(const content of shippedScripts){
 const js=content.trim();
 if(!js||js.startsWith('{"'))continue;
 new vm.Script(js,{filename:'TALERA_SHIPPED_PRESENT.js'});
 compiled++;
}
assert.ok(compiled>3,'Shipped presentation script must parse');
// Execute the REAL shipped boot fragment, not an invented presentation.
// Fresh local videos without a cached still MUST NOT block first registration.
// The five selected-neighbour photo/cached-still reads remain bounded.
assert.ok(shipped.includes('async function warmFirstPhoto(memory,decodeMissingVideo=true)')&&
  shipped.includes('else if(decodeMissingVideo){'),
  'Missing conditional new-video poster decoder');
const firstBootAnchor='   const center=selected?.ms??runtime.currentMemory()?.ms??Date.now();';
const firstBootStart=shipped.indexOf(firstBootAnchor);
const lastBootLine='   runtime.registerMemories(memories);';
const firstBootEnd=shipped.indexOf(lastBootLine,firstBootStart);
assert.ok(firstBootStart>0&&firstBootEnd>firstBootStart,
  'The real first-session registration code must be present');
const firstBootCode=shipped.slice(firstBootStart,firstBootEnd+lastBootLine.length);
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
const runFirstBoot=new AsyncFunction('selected','runtime','memories','warmFirstPhoto',
  'location','URLSearchParams','f5PresentationClosed',firstBootCode);
async function verifyFirstOpen(primaryKind){
  const primary={id:'pwa:new-selected-'+primaryKind,ms:Date.now(),
    _zeroItems:[{kind:primaryKind,key:'original-selected'}],tags:[]};
  const neighbour={id:'pwa:other-new-video',ms:Date.now()-250,
    _zeroItems:[{kind:'video',key:'original-other'}],tags:[]};
  let registered=0,decoderAttempts=0,covers=0;
  const runtime={currentMemory:()=>null,
    registerMemories:memories=>{
      assert.deepEqual(memories,[primary,neighbour]);registered++;
    }};
  const warm=(m,decodeMissingVideo)=>{
    assert.equal(decodeMissingVideo,false,
      'First-session boot must never request an uncached video decode');
    covers++;
    if(m===neighbour)return new Promise(()=>{});
    if(m._zeroItems[0].kind==='video'&&decodeMissingVideo!==false){
      decoderAttempts++;return new Promise(()=>{});
    }
    return Promise.resolve();
  };
  let timer;
  try{
   await Promise.race([
    runFirstBoot(primary,runtime,[primary,neighbour],warm,{search:''},URLSearchParams,false),
    new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(
      'FIRST_PWA_BOOT_STALLED_WAITING_FOR_UNRELATED_THUMBNAIL:'+primaryKind)),650)})
   ]);
  }finally{clearTimeout(timer)}
  assert.equal(registered,1,'Initial timeline must register exactly once');
  assert.equal(covers,1,'Only selected cover is read before registration');
  assert.equal(decoderAttempts,0,'No cold video decoder may block first launch');
}
await verifyFirstOpen('photo');
await verifyFirstOpen('video');
console.log('TALERA_FIRST_PWA_BOOT_NOT_BLOCKED_BY_NEIGHBOUR_PASS',
  JSON.stringify({firstPhotoPreserved:true,firstVideoUncachedNotBlocking:true,
    selectedChecks:1,neighboursDeferred:true,originalPosterOnDemand:true,
    firstSessionAcceptedOnActualIphone:false}));
console.log('TALERA_F5_FIRST_SWIPE_BOUNDED_PREWARM',JSON.stringify({
 success:true,syntheticOnly:true,accountPrivate:true,
 prewarmsMaxTwoNeighbors:true,noVideosOrFullAlbumsDecoded:true,
 firstTransitionAvoidsUnreadyLocalImage:true,directIdOwnedPresentation:true,
 approvedTimelineAnimationUnchanged:true,narratedSwipeRestoresExistingV3Band:true,originalNarrationUntouched:true,
 scriptsParse:validated
}));
await import('./f5-local-performance.test.mjs');
