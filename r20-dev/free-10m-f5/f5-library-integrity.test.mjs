// TALERA Free: same library-integrity contract used by backup and restore.
// Pure synthetic test values; no user library, no new Worker or app.
import assert from 'node:assert/strict';
import {verifyLibraryMediaIntegrity,verifyRestoredLibraryReadback,createOriginalPayloadStorage,identicalLibraryFile,readStorageCapacity,requestLibraryPersistence,summarizeLibraryMedia,completeLibraryWrite,openExisting,readAll} from './f5-library-persistence.mjs';

const photo=new File([new Uint8Array([1,2,3])],'old-photo.heic',{type:'image/heic'});
const video=new File([new Uint8Array([4,5])],'old-video.mov',{type:'video/quicktime'});
const voice=new File([new Uint8Array([6,7,8])],'old-voice.wav',{type:'audio/wav'});
const story={id:'local-test-stable-42',text:'synthetisch',items:[
 {key:'photo-42',kind:'photo'},{key:'video-84',kind:'video'},
 {key:'voice-12',kind:'audio'}],
 narrationCues:[{t:0,index:0,mediaId:'photo-42'},
 {t:1500,index:1,mediaId:'video-84',videoAtMs:250}]
};
const files=[{key:'photo-42',blob:photo},{key:'video-84',blob:video},
 {key:'voice-12',blob:voice},
 {key:'talera-v4-work:manifest',blob:[{media:['photo-42'],voice:'voice-12'}]}];
const before=JSON.stringify(story);
const good=verifyLibraryMediaIntegrity({stories:[story],files});
assert.deepEqual({...good},{stories:1,originalsChecked:3,explicitCuesChecked:2});
assert.equal(JSON.stringify(story),before);
assert.strictEqual(files[0].blob,photo);
const reject=(stories,records,message)=>assert.throws(
 ()=>verifyLibraryMediaIntegrity({stories,files:records}),message);
reject([{...story,items:[...story.items,{key:'unavailable',kind:'photo'}]}],
 files,/TALERA_LIBRARY_MISSING_ORIGINAL_MEDIA_ID/);
reject([story],files.filter(x=>x.key!=='voice-12'),
 /TALERA_LIBRARY_MISSING_ORIGINAL_MEDIA_ID/);
reject([story],files.map(x=>x.key==='photo-42'?{...x,blob:[]} : x),
 /TALERA_LIBRARY_MISSING_OR_EMPTY_ORIGINAL_MEDIA/);
reject([story],files.map(x=>x.key==='photo-42'?{...x,blob:new Blob([])}:x),
 /TALERA_LIBRARY_MISSING_OR_EMPTY_ORIGINAL_MEDIA/);
reject([{...story,narrationCues:[{t:0,index:0,mediaId:'voice-12'}]}],
 files,/TALERA_LIBRARY_INVALID_VOICE_MEDIA_ID/);
reject([{...story,narrationCues:[{t:0,index:0,mediaId:'missing-photo'}]}],
 files,/TALERA_LIBRARY_INVALID_VOICE_MEDIA_ID/);
reject([{...story,narrationCues:null,items:{'0':'photo-42'}}],
 files,/TALERA_LIBRARY_INVALID_STORY_MEDIA/);
reject([story,story],files,/TALERA_LIBRARY_INVALID_OR_DUPLICATE_STORY_ID/);
reject([story],[...files,files[0]],/TALERA_LIBRARY_INVALID_OR_DUPLICATE_FILE_ID/);
// Reject stale index-only narration references before exporting or restoring.
reject([{...story,narrationCues:[{t:0,index:2}]}],files,
 /TALERA_LIBRARY_INVALID_VOICE_MEDIA_INDEX/);
reject([{...story,narrationCues:[{t:0,index:-1}]}],files,
 /TALERA_LIBRARY_INVALID_VOICE_MEDIA_INDEX/);
reject([{...story,narrationCues:[{t:0,index:'not-an-index'}]}],files,
 /TALERA_LIBRARY_INVALID_VOICE_MEDIA_INDEX/);
reject([{...story,narrationCues:[{t:-2,index:0}]}],files,
 /TALERA_LIBRARY_INVALID_VOICE_CUE_TIME/);
reject([{...story,narrationCues:[{t:NaN,index:0}]}],files,
 /TALERA_LIBRARY_INVALID_VOICE_CUE_TIME/);
// A valid permanent mediaId overrides a stale legacy index, as in narrator.
const idOverridesLegacy=verifyLibraryMediaIntegrity({stories:[
 {...story,narrationCues:[{t:0,index:88,mediaId:'video-84'}]}
],files});
assert.equal(idOverridesLegacy.explicitCuesChecked,1);
// Backwards compatibility: existing index-only cues must remain valid.
const legacy=verifyLibraryMediaIntegrity({stories:[
 {...story,narrationCues:[{t:0,index:0},{t:500,index:1}]}
],files});
assert.equal(legacy.explicitCuesChecked,0);
assert.deepEqual({...verifyLibraryMediaIntegrity({stories:[
 {id:'local-text-only',text:'alleen tekst',items:[]}
],files:[]})},{stories:1,originalsChecked:0,explicitCuesChecked:0});
// A restored library must match all original binary bytes, ordered items,
 // narration plan and metadata, not merely contain the same record IDs.
const verified=await verifyRestoredLibraryReadback({stories:[story],files},{
 stories:[{...story}],files:files.map(row=>({...row}))
});
assert.deepEqual({...verified},{storyCount:1,fileCount:4,exact:true});
await assert.rejects(()=>verifyRestoredLibraryReadback({stories:[story],files},{
 stories:[{...story}],files:files.map(row=>row.key==='video-84'?
  {...row,blob:new File([Uint8Array.from([4,6])],'old-video.mov',{type:'video/quicktime'})}:row)
}),/TALERA_RESTORE_READBACK_MISMATCH/);
await assert.rejects(()=>verifyRestoredLibraryReadback({stories:[story],files},{
 stories:[{...story,narrationCues:[{t:9000,index:0}]}],files
}),/TALERA_RESTORE_READBACK_MISMATCH/);
await assert.rejects(()=>verifyRestoredLibraryReadback({stories:[story],files},{
 stories:[story],files:files.filter(row=>row.key!=='photo-42')
}),/TALERA_RESTORE_READBACK_MISMATCH/);
// Same bytes with separate File metadata and IDs require one physical row.
const pool=createOriginalPayloadStorage();
const planA=await pool.prepare('original-a',photo);
const renamed=new File([photo],'other-original.heic',{type:'image/heic',lastModified:1000});
const planB=await pool.prepare('original-b',renamed);
const planC=await pool.prepare('original-c',new File([new Uint8Array([1,2,4])],'other-original.heic',{type:'image/heic',lastModified:1000}));
assert.equal(planA.payloadKey,planB.payloadKey);
assert.notEqual(planA.payloadKey,planC.payloadKey);
const rowFor=p=>({key:p.key,payloadKey:p.payloadKey,metadata:p.metadata});
const physical={key:planA.payloadKey,blob:photo};
const binaryPhysical={key:planA.payloadKey,binaryParts:planA.binaryParts};
const oldLogical=pool.logicalRows([rowFor(planA),rowFor(planB),physical,{key:'raw-old',blob:video}]);
const logical=pool.logicalRows([rowFor(planA),rowFor(planB),binaryPhysical,{key:'raw-old',blob:video}]);
assert.deepEqual(await logical[0].blob.arrayBuffer(),await oldLogical[0].blob.arrayBuffer());
const inline=await pool.encodeInline({key:'draft',blob:renamed});
const observerFailure=await pool.encodeInline({key:'draft',blob:renamed},()=>{throw Error('UI observer')});
assert.ok(await identicalLibraryFile({key:'draft',blob:renamed},pool.decodeInline(observerFailure)));
assert.equal(inline.blob,undefined);
assert.deepEqual(await pool.decodeInline(inline).blob.arrayBuffer(),await renamed.arrayBuffer());
assert.equal(pool.decodeInline(inline).blob.lastModified,renamed.lastModified);
assert.throws(()=>pool.logicalRows([rowFor(planA),{key:planA.payloadKey,binaryParts:[new ArrayBuffer(2)]}]),/TALERA_LIBRARY_INVALID_SHARED_ORIGINAL/);
assert.deepEqual(logical.map(row=>row.key),['original-a','original-b','raw-old']);
assert.equal(logical[1].blob.name,renamed.name);
assert.equal(logical[1].blob.lastModified,renamed.lastModified);
assert.deepEqual(new Uint8Array(await logical[1].blob.arrayBuffer()),new Uint8Array(await photo.arrayBuffer()));
assert.throws(()=>pool.logicalRows([rowFor(planA)]),/TALERA_LIBRARY_INVALID_SHARED_ORIGINAL/);
assert.throws(()=>pool.logicalRows([rowFor(planA),{...physical,blob:new Blob(['wrong size'])}]),/TALERA_LIBRARY_INVALID_SHARED_ORIGINAL/);
assert.throws(()=>pool.logicalRows([{...rowFor(planB),metadata:{...planB.metadata,length:0}},physical]),/TALERA_LIBRARY_INVALID_SHARED_ORIGINAL/);
console.log('TALERA_SHARED_ORIGINAL_LOGICAL_METADATA_CONTRACT_PASS');
console.log('TALERA_RESTORE_ORIGINAL_BYTES_AND_CUES_VERIFIED_PASS');

console.log('TALERA_LIBRARY_ORIGINAL_AND_VOICE_REFERENCES_PASS',JSON.stringify({
 noBytesChanged:true,missingOriginalRejected:true,
 blankOriginalRejected:true,badVoiceCueRejected:true,
 indexOnlyLegacyCompatible:true,indexOnlyCueValidated:true,
  idTakesPrecedence:true,syntheticOnly:true,realIPhoneAccepted:false
}));

// A redundant length is recoverable only from independently verified bytes
// and catalog evidence. The actual failing iPhone row is not part of CI.
const staleLink={...rowFor(planA),metadata:{...planA.metadata,length:0}};
const recoveryCatalog=[{id:'local-length-proof',source:'pwa-local',items:[{
 key:planA.key,kind:'photo',mime:photo.type,size:photo.size
}]}];
for(const payload of [physical,binaryPhysical]){
 const restored=await pool.logicalRowsVerified([staleLink,payload],recoveryCatalog);
 assert.equal(restored.length,1);
 assert.equal(restored[0].key,planA.key);
 assert.equal(restored[0].blob.name,photo.name);
 assert.equal(restored[0].blob.lastModified,photo.lastModified);
 assert.equal(restored[0].blob.type,photo.type);
 assert.deepEqual(new Uint8Array(await restored[0].blob.arrayBuffer()),new Uint8Array(await photo.arrayBuffer()));
}
assert.equal(staleLink.metadata.length,0,'Read recovery never rewrites the stored row');
for(const [rows,catalog] of [
 [[staleLink],recoveryCatalog],
 [[staleLink,{key:planA.payloadKey,binaryParts:[Uint8Array.of(1,2,4).buffer]}],recoveryCatalog],
 [[staleLink,binaryPhysical],[]],
 [[staleLink,binaryPhysical],[{...recoveryCatalog[0],items:[{...recoveryCatalog[0].items[0],size:2}]}]],
 [[staleLink,binaryPhysical],[{...recoveryCatalog[0],items:[{...recoveryCatalog[0].items[0],mime:'image/png'}]}]],
 [[staleLink,binaryPhysical],[...recoveryCatalog,{source:'pwa-local',items:[{...recoveryCatalog[0].items[0],size:2}]}]],
 [[{...staleLink,metadata:{...staleLink.metadata,lastModified:null}},binaryPhysical],recoveryCatalog],
 [[{...staleLink,metadata:{...staleLink.metadata,name:undefined}},binaryPhysical],recoveryCatalog]
])await assert.rejects(pool.logicalRowsVerified(rows,catalog),/TALERA_LIBRARY_INVALID_SHARED_ORIGINAL/);
console.log('TALERA_VERIFIED_LENGTH_ONLY_RECOVERY_PASS');

// Missing redundant fields and invalid MIME representation are recoverable
// only when all published references independently agree and hash verifies.
const metadataVariants=[
 {name:photo.name,lastModified:photo.lastModified,type:photo.type},
 {name:photo.name,lastModified:photo.lastModified,length:photo.size},
 {...planA.metadata,type:null},
 {...planA.metadata,type:'IMAGE/HEIC'}
];
for(const metadata of metadataVariants){
 const row={...rowFor(planA),metadata};
 const [restored]=await pool.logicalRowsVerified([row,binaryPhysical],recoveryCatalog);
 assert.equal(restored.blob.type,photo.type);
 assert.equal(restored.blob.size,photo.size);
 assert.equal(restored.blob.name,photo.name);
 assert.equal(restored.blob.lastModified,photo.lastModified);
 assert.deepEqual(await restored.blob.arrayBuffer(),await photo.arrayBuffer());
}
for(const metadata of [
 {...planA.metadata,length:0,type:'IMAGE/PNG'},
 {...planA.metadata,length:0,type:'image/png'},
 {type:photo.type,length:0,lastModified:photo.lastModified},
 {...planA.metadata,length:0,lastModified:undefined}
])await assert.rejects(pool.logicalRowsVerified([{...rowFor(planA),metadata},binaryPhysical],recoveryCatalog),/TALERA_LIBRARY_INVALID_SHARED_ORIGINAL/);

// This executes the exact live asynchronous reader with a request-callback
// test double; the browser's transaction semantics still require browser CI.
async function readByCallback(row,payload,stories){
 const records=new Map([[row.key,row],[payload.key,payload]]);
 const request=fn=>{const q={};setImmediate(()=>{q.result=fn();q.onsuccess?.()});return q};
 const store={get:key=>request(()=>records.get(key)),
  getKey:key=>request(()=>records.has(key)?key:undefined),
  transaction:{objectStoreNames:{contains:v=>v==='stories'},objectStore:name=>{
   assert.equal(name,'stories');return {getAll:()=>request(()=>stories)};
  }}};
 return new Promise((resolve,reject)=>pool.read(store,row.key,resolve,reject));
}
const callbackRecovery=await readByCallback({...rowFor(planA),metadata:metadataVariants[1]},binaryPhysical,recoveryCatalog);
assert.equal(callbackRecovery.blob.type,photo.type);
assert.deepEqual(await callbackRecovery.blob.arrayBuffer(),await photo.arrayBuffer());
await assert.rejects(readByCallback(staleLink,{...binaryPhysical,binaryParts:[Uint8Array.of(3,2,1).buffer]},recoveryCatalog),/TALERA_LIBRARY_INVALID_SHARED_ORIGINAL/);
console.log('TALERA_VERIFIED_REDUNDANT_METADATA_AND_CALLBACK_READ_PASS');

// A new video over the native serialized-record limit must use the
// legacy-readable native Blob physical shape. Every bit, File metadata,
// logical ID and content identity must survive the same library adapter.
const sourceChunk=new Uint8Array(4*1024*1024);
for(let i=0;i<sourceChunk.length;i++)sourceChunk[i]=i%251;
const block=new Blob([sourceChunk]);
const testSize=187500000,largeParts=[];
for(let n=0;n<testSize;n+=block.size)largeParts.push(block.slice(0,Math.min(block.size,testSize-n)));
const largeVideo=new File(largeParts,'large.mov',{type:'video/quicktime',lastModified:123456});
const nativePool=createOriginalPayloadStorage({nativeVideoBlobs:true});
const binaryPool=createOriginalPayloadStorage({nativeVideoBlobs:false});
const copiedChunks=[];
const largeDraft=await nativePool.encodeInline({key:'large-draft',blob:largeVideo},(done,total)=>copiedChunks.push([done,total]));
assert.deepEqual(copiedChunks,Array.from({length:Math.ceil(testSize/block.size)},(_,i)=>[Math.min(testSize,(i+1)*block.size),testSize]));
console.log('TALERA_BATCH_COPY_PROGRESS_REAL_CHUNKS_PASS');
assert.deepEqual(Object.keys(largeDraft).sort(),['blob','key']);
assert.notEqual(largeDraft.blob,largeVideo,'Store an owned file, not the picker File object');
assert.ok(await identicalLibraryFile({key:'large-draft',blob:largeVideo},binaryPool.decodeInline(largeDraft)));
const largePlan=await nativePool.prepare('large-video-id',largeVideo);
assert.equal(largePlan.binaryParts,null);
await nativePool.verifyBatch([largePlan]);
const restoredLarge=binaryPool.logicalRows([rowFor(largePlan),{key:largePlan.payloadKey,blob:largePlan.blob}]);
assert.equal(restoredLarge[0].key,'large-video-id');
assert.ok(await identicalLibraryFile({key:'large-video-id',blob:largeVideo},restoredLarge[0]));
const digests=[];
for(let i=0;i<largeVideo.size;i+=block.size){
 const b=await largeVideo.slice(i,i+block.size).arrayBuffer();
 digests.push(Buffer.from(await crypto.subtle.digest('SHA-256',b)).toString('hex'));
}
const digest=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(largeVideo.size+':'+digests.join(':')))).toString('hex');
assert.equal(largePlan.payloadKey,'talera-original-payload-v1:'+digest);
const binaryPlan=await binaryPool.prepare('large-video-id',largeVideo);
await binaryPool.verifyBatch([binaryPlan]);
assert.equal(binaryPlan.payloadKey,largePlan.payloadKey);
assert.equal(binaryPlan.binaryParts.reduce((sum,b)=>sum+b.byteLength,0),testSize);
const binaryRestored=nativePool.logicalRows([rowFor(binaryPlan),{key:binaryPlan.payloadKey,binaryParts:binaryPlan.binaryParts}]);
assert.ok(await identicalLibraryFile({key:'large-video-id',blob:largeVideo},binaryRestored[0]));
console.log('TALERA_LARGE_VIDEO_OWNED_BLOB_LEGACY_SHAPE_BYTES_PASS');
console.log('TALERA_LARGE_VIDEO_EXISTING_BINARY_SHAPE_CROSS_READER_PASS');

// Metadata-only storage summary: repeated IDs must not inflate the count.
// A shared physical payload may still have multiple distinct logical IDs.
const sizeSummary=summarizeLibraryMedia([{items:[
 {key:'p',kind:'photo',size:150},{key:'v',kind:'video',size:300},{key:'u',kind:'audio'}]},
 {items:[{key:'p',kind:'photo',size:150},{key:'v',kind:'video',size:301}]}]);
assert.deepEqual(sizeSummary,{stories:2,bytes:{photo:150,video:0,audio:0,other:0},unknown:2,mediaIds:2,total:150});
assert.deepEqual(await readStorageCapacity({estimate:async()=>({quota:100,usage:95}),persisted:async()=>true}),{quota:100,usage:95,remaining:5,persistent:true});
assert.deepEqual(await readStorageCapacity({estimate:async()=>({quota:10,usage:12})}),{quota:10,usage:12,remaining:0,persistent:null});
assert.deepEqual(await readStorageCapacity({estimate:async()=>({quota:-1,usage:0}),persisted:async()=>{throw Error()}}),{quota:null,usage:null,remaining:null,persistent:null});
assert.equal(await requestLibraryPersistence({persisted:async()=>true,persist:()=>{throw Error('already persistent')}}),true);
assert.equal(await requestLibraryPersistence({persisted:async()=>false,persist:async()=>false}),false);
assert.equal(await requestLibraryPersistence({persist:async()=>{throw Error()}}),false);
console.log('TALERA_STORAGE_ESTIMATE_METADATA_ONLY_AND_PERSISTENCE_PASS');

// Deterministic fault injection into exactly the helper serialized in /tell.
// The real browser exercise below is a separate proof; this simulation does
// not claim to have filled a device or tested a recording.
function transactionFixture(){
 const committed=new Map([['old','original']]);
 const staged=new Map();
 let resolve,reject,aborts=0;
 const completion=new Promise((a,b)=>{resolve=a;reject=b});
 const tx={error:null,abort(){
  aborts++;staged.clear();
  reject(tx.error||new DOMException('aborted','AbortError'));
 }};
 return {tx,completion,committed,stage:(key,value)=>staged.set(key,value),
  commit(){for(const [key,value] of staged)committed.set(key,value);resolve()},
  fail(error){staged.clear();tx.error=error;reject(error)},get aborts(){return aborts}};
}
const quota=()=>new DOMException('native full','QuotaExceededError');
{
 const f=transactionFixture();
 const pending=completeLibraryWrite(f.tx,f.completion,()=>{
  f.stage('old','changed');
  throw quota();
 },()=> 'Translated storage warning');
 await assert.rejects(pending,{name:'QuotaExceededError',message:'Translated storage warning'});
 assert.equal(f.aborts,1);
 assert.deepEqual([...f.committed],[['old','original']]);
}
{
 const f=transactionFixture();
 const pending=completeLibraryWrite(f.tx,f.completion,()=>{
  f.stage('old','changed');f.stage('new','new bytes');
  return Promise.resolve();
 });
 f.fail(quota());
 await assert.rejects(pending,{name:'QuotaExceededError'});
 assert.equal(f.aborts,1);
 assert.deepEqual([...f.committed],[['old','original']]);
}
{
 const f=transactionFixture();
 const pending=completeLibraryWrite(f.tx,f.completion,()=>{
  f.stage('new','new bytes');
  return Promise.reject(quota());
 },()=>{throw Error('missing translations')});
 await assert.rejects(pending,{name:'QuotaExceededError',message:/Niet genoeg opslagruimte/});
 assert.equal(f.aborts,1);
 assert.deepEqual([...f.committed],[['old','original']]);
}
{
 const f=transactionFixture(),reason=new Error('other reason');
 await assert.rejects(completeLibraryWrite(f.tx,f.completion,()=>{throw reason}),error=>error===reason);
 assert.equal(f.aborts,1);
}
{
 const f=transactionFixture();let finished=false;
 const pending=completeLibraryWrite(f.tx,f.completion,()=>{f.stage('new','new bytes')}).then(()=>finished=true);
 await Promise.resolve();
 assert.equal(finished,false);assert.equal(f.committed.has('new'),false);
 f.commit();await pending;
 assert.equal(finished,true);assert.equal(f.committed.get('new'),'new bytes');assert.equal(f.aborts,0);
}
console.log('TALERA_LIBRARY_WRITE_SYNC_ASYNC_QUOTA_ABORT_AND_COMMIT_BOUNDARY_PASS');

// A04: deterministic native IndexedDB event fault injection, no real records.
{
 const oldIdb=Object.getOwnPropertyDescriptor(globalThis,'indexedDB');
 const oldSet=globalThis.setTimeout,oldClear=globalThis.clearTimeout;
 const timers=new Map();let sequence=0;
 globalThis.setTimeout=(fn,ms)=>{timers.set(++sequence,{fn,ms});return sequence};
 globalThis.clearTimeout=id=>timers.delete(id);
 const tick=async()=>{for(let i=0;i<30;i++)await Promise.resolve()};
 const fire=ms=>{
  const pair=[...timers].find(([,t])=>t.ms===ms);
  assert.ok(pair,'expected deadline '+ms);timers.delete(pair[0]);pair[1].fn();
 };
 const name='talera-free-local-'+'d'.repeat(32)+'-v1';
 let discoveryCount=0,releaseDiscovery,opens=[],closed=0;
 const idb={databases(){discoveryCount++;return new Promise(r=>releaseDiscovery=r)},open(){const req={};opens.push(req);return req}};
 const connection=()=>({name,version:1,objectStoreNames:{contains:k=>['stories','files'].includes(k)},close(){closed++}});
 const outcome=p=>p.then(value=>({value}),error=>({error:error.message}));
 try{
  Object.defineProperty(globalThis,'indexedDB',{configurable:true,writable:true,value:idb});
  const first=outcome(openExisting(name,true));await tick();fire(15000);await tick();
  assert.equal((await first).error,'TALERA_RESTORE_DISCOVERY_TIMEOUT');
  assert.equal((await outcome(openExisting(name,true))).error,'TALERA_RESTORE_DISCOVERY_TIMEOUT');
  assert.equal(discoveryCount,1);assert.equal(opens.length,0);
  releaseDiscovery([{name}]);await tick();delete idb.databases;
  const pending=outcome(openExisting(name,true));await tick();fire(15000);
  assert.equal((await pending).error,'TALERA_RESTORE_OPEN_TIMEOUT');
  assert.equal((await outcome(openExisting(name,true))).error,'TALERA_RESTORE_OPEN_TIMEOUT');assert.equal(opens.length,1);
  opens[0].result=connection();opens[0].onsuccess();assert.equal(closed,1);
  const retry=openExisting(name,true);await tick();opens[1].result=connection();opens[1].onsuccess();
  assert.strictEqual(await retry,opens[1].result);(await retry).close();
  const blocked=outcome(openExisting(name,true));await tick();opens[2].onblocked();
  assert.equal((await blocked).error,'TALERA_RESTORE_BLOCKED');
  opens[2].result=connection();opens[2].onsuccess();assert.equal(closed,3);
  const missing=outcome(openExisting(name,true));await tick();let upgradeAborts=0;
  opens[3].transaction={abort(){upgradeAborts++}};opens[3].onupgradeneeded();
  assert.equal((await missing).error,'TALERA_RESTORE_NO_NEW_DATABASE_ALLOWED');
  assert.equal(upgradeAborts,1);opens[3].onerror();
  function readFixture(){
   const requests={};let aborts=0;
   const tx={objectStore(key){return {getAll(){return requests[key]={}}}},abort(){aborts++}};
   return {db:{name,transaction(stores,mode){assert.equal(mode,'readonly');return tx}},tx,requests,get aborts(){return aborts}};
  }
  const held=readFixture(),snapshot=outcome(readAll(held.db));
  held.requests.stories.result=[story];held.requests.stories.onsuccess();fire(60000);
  assert.equal((await snapshot).error,'TALERA_RESTORE_READ_TIMEOUT');assert.equal(held.aborts,1);
  assert.equal((await outcome(readAll(readFixture().db))).error,'TALERA_RESTORE_READ_RETIRING');
  held.tx.onabort();
  const fresh=readFixture();let finished=false;
  const read=readAll(fresh.db).then(value=>{finished=true;return value});
  fresh.requests.stories.result=[story];fresh.requests.files.result=files;
  fresh.requests.stories.onsuccess();fresh.requests.files.onsuccess();await tick();
  assert.equal(finished,false,'a snapshot requires readonly transaction completion');
  fresh.tx.oncomplete();const rows=await read;
  assert.deepEqual(rows.stories,[story]);assert.equal(rows.files.length,files.length);
  // Two previously active snapshots may retire concurrently; neither
  // terminal event can unlock the other's unfinished abort.
  const one=readFixture(),two=readFixture();
  const p1=outcome(readAll(one.db)),p2=outcome(readAll(two.db));
  fire(60000);fire(60000);
  assert.equal((await p1).error,'TALERA_RESTORE_READ_TIMEOUT');
  assert.equal((await p2).error,'TALERA_RESTORE_READ_TIMEOUT');
  two.tx.onabort();
  assert.equal((await outcome(readAll(readFixture().db))).error,'TALERA_RESTORE_READ_RETIRING');
  one.tx.onabort();
  const final=readFixture(),complete=readAll(final.db);
  final.requests.stories.result=[];final.requests.files.result=[];
  final.requests.stories.onsuccess();final.requests.files.onsuccess();final.tx.oncomplete();
  assert.deepEqual(await complete,{stories:[],files:[]});
  assert.equal(timers.size,0);
 }finally{
  globalThis.setTimeout=oldSet;globalThis.clearTimeout=oldClear;
  if(oldIdb)Object.defineProperty(globalThis,'indexedDB',oldIdb);else delete globalThis.indexedDB;
 }
}
console.log('TALERA_A04_NATIVE_READ_RECOVERY_PASS');
