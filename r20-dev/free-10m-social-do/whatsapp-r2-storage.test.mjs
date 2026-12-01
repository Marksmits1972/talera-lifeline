// Test the actual social DO with real SQLite and the local R2 runtime.
// No production binding, no separate deployed Worker, no user media.
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {registerHooks} from 'node:module';
import {createHash} from 'node:crypto';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
registerHooks({resolve(specifier,context,next){
 if(specifier==='cloudflare:workers')return {url:'data:text/javascript,export class DurableObject%7Bconstructor(ctx,env)%7Bthis.ctx=ctx%3Bthis.env=env%7D%7D',shortCircuit:true};
 return next(specifier,context);
}});
const {FreeSocialMemory}=await import('./social-objects.mjs');
const owner='00000000-0000-4000-8000-000000000001',outsider='00000000-0000-4000-8000-000000000002';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const key=(hash,kind)=>'wa/v1/'+hash+'/'+kind;
const h=n=>n.toString(16).padStart(64,'0');
const session=h(555),otherSession=h(666);
const text={title:'Synthetic only',storyText:'Exact original text',eventDate:'2020-03-19'};
const photo=new Uint8Array([255,216,42,255,217]),audio=new Uint8Array([3,4,5]),poster=new Uint8Array([8,7,6]);
const compact=new Uint8Array([255,216,255,192,0,11,8,2,0,2,0,1,1,17,0,255,218,0,8,1,1,0,0,63,0,42,255,217]);
const item=(kind,mime,parts)=>({kind,mime,size:parts.reduce((n,x)=>n+x.length,0),parts:parts.length,hashes:parts.map(sha)});
const manifest=(items=[],posters=[])=>({version:1,items,posters,narrationCues:[],narrationDurationMs:0,compactPreview:{version:1,title:false,photo:false}});
function fixture(bucket){
 const db=new DatabaseSync(':memory:'),metrics={put:0,get:0,delete:0,bytes:0,deleted:0},storage={alarmAt:null,
   sql:{exec:(query,...params)=>{const rows=db.prepare(query).all(...params).map(x=>({...x}));return {toArray:()=>rows}}},
   transactionSync(fn){db.exec('BEGIN');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}},
   async setAlarm(n){this.alarmAt=n},async sync(){}};
 let tail=Promise.resolve();
 const ctx={storage,blockConcurrencyWhile(fn){const next=tail.then(fn);tail=next.catch(()=>{});return next}};
 const controls={failAfterPut:false,failDelete:false};
 const bound={async put(k,b,o){assert.equal(o.storageClass,'Standard');metrics.put++;metrics.bytes+=b.length;const r=await bucket.put(k,b,o);if(controls.failAfterPut)throw Error('NETWORK_LOST_AFTER_COMMIT');return r},
  async get(k){metrics.get++;return bucket.get(k)},
  async delete(ks){metrics.delete++;if(controls.failDelete)throw Error('TEMPORARY_DELETE_FAILURE');metrics.deleted+=ks.length;return bucket.delete(ks)}};
 const make=(mode='r2')=>new FreeSocialMemory(ctx,{WHATSAPP_MEDIA_WRITE_MODE:mode,R2_WHATSAPP_MEDIA:bound});
 return {db,storage,metrics,controls,make,ctx};
}
const mf=new Miniflare(convertV4MiniflareOptions({name:'local-r2-contract',modules:true,script:'export default {fetch(){return new Response(null,{status:404})}}',r2Buckets:{MEDIA:'whatsapp-contract-local'}}));
try {
 const bucket=await mf.getR2Bucket('MEDIA','local-r2-contract');
 test('actual R2 binding, mixed bytes, 75 MiB package, claim/reopen, legacy and rollback compatibility',async()=>{
  const {db,storage,metrics,make}=fixture(bucket),m=make(),legacy=make('legacy'),old=h(1),fresh=h(2),expires=Date.now()+7*86400000-1000;
  try{
   await legacy.initialize(h(42),owner);
   await legacy.stageShare(owner,text);await legacy.startShare(owner,old,expires);
   await legacy.saveSharePart(owner,old,0,0,'image/jpeg',photo);await legacy.completeShareManifest(owner,old,manifest([item('photo','image/jpeg',[photo])]));
   assert.equal((await m.browserGate(old,session,true)).allowed,true);
   assert.deepEqual((await m.sharedPart(old,0,0,session)).bytes,photo);
   assert.equal(metrics.put,0);
   await m.stageShare(owner,text);await m.startShare(owner,fresh,expires);
   assert.equal((await m.browserGate(fresh,session,true)).allowed,false);
   await assert.rejects(m.saveSharePart(outsider,fresh,0,0,'image/jpeg',photo),/OWNER_REQUIRED/);
   assert.equal(metrics.put,0);
   const started=performance.now();
   const video=Uint8Array.from({length:1048576},(_,i)=>i&255);
   const parts=Array.from({length:75},()=>video);
   await m.saveSharePart(owner,fresh,0,0,'image/jpeg',photo);
   // Exact retries before seal do not write another object or create duplicates.
   await m.saveSharePart(owner,fresh,0,0,'image/jpeg',photo);
   assert.equal(metrics.put,1);
   for(let p=0;p<parts.length;p++)await m.saveSharePart(owner,fresh,1,p,'video/mp4',parts[p]);
   await m.saveSharePart(owner,fresh,2,0,'audio/mp4',audio);
   await m.saveSharePoster(owner,fresh,1,'image/jpeg',poster);
   await m.saveShareMedia(owner,fresh,'preview','image/jpeg',compact,true);
   const doc={...manifest([item('photo','image/jpeg',[photo]),item('video','video/mp4',parts),item('audio','audio/mp4',[audio])],
    [{mediaIndex:1,mime:'image/jpeg',size:poster.length,sha256:sha(poster)}]),compactPreview:{version:1,title:true,photo:true},
    narrationCues:[{t:0,index:0,mediaIndex:0},{t:1000,index:1,mediaIndex:1}],narrationDurationMs:2000};
   const wrong=structuredClone(doc);wrong.items[1].hashes[0]=h(99);
   await assert.rejects(m.completeShareManifest(owner,fresh,wrong),/HASH_MISMATCH/);
   assert.equal((await m.browserGate(fresh,session,true)).allowed,false);
   await m.completeShareManifest(owner,fresh,doc);
   const uploadMs=performance.now()-started;
   assert.equal(db.prepare('SELECT count(*) n FROM share_media WHERE token_hash=?').get(fresh).n,0,'No DO BLOB retained by new share');
   assert.equal(db.prepare('SELECT count(*) n FROM whatsapp_r2_media WHERE token_hash=? AND ready=1').get(fresh).n,79);
   assert.equal((await bucket.list({prefix:'wa/v1/'+fresh+'/'})).objects.length,79);
   const storedObject=await bucket.head(key(fresh,'asset-1-0'));
   assert.equal(storedObject.size,video.length);
   // Local Miniflare does not emulate storage-class accounting. The wrapper
   // above asserts that every actual binding put explicitly requests Standard.
   assert.ok(['','Standard'].includes(storedObject.storageClass));
   const count=metrics.get;
   assert.equal(await m.sharedPart(fresh,1,0,otherSession),null);
   assert.equal(metrics.get,count,'Denied access never reads private R2');
   assert.equal((await m.browserGate(fresh,null,false)).hasPreview,true);
   assert.deepEqual((await m.browserPreview(fresh)).bytes,compact);
   assert.equal((await m.browserGate(fresh,session,true)).allowed,true);
   assert.equal((await m.browserGate(fresh,otherSession,true)).allowed,false);
   const readStart=performance.now();
   // Rollback mode keeps existing R2 reads and claims; only new writes use legacy.
   const recovered=make('legacy');
   assert.deepEqual((await recovered.shareContent(fresh,session)).manifest,doc);
   for(let p=0;p<parts.length;p++)assert.equal(sha((await recovered.sharedPart(fresh,1,p,session)).bytes),doc.items[1].hashes[p]);
   for(let pass=0;pass<2;pass++){
    assert.deepEqual((await recovered.sharedPart(fresh,0,0,session)).bytes,photo);
    assert.deepEqual((await recovered.sharedPart(fresh,2,0,session)).bytes,audio);
    assert.deepEqual((await recovered.sharedPoster(fresh,1,session)).bytes,poster);
   }
   const readMs=performance.now()-readStart;
   await assert.rejects(recovered.saveSharePart(owner,fresh,0,0,'image/jpeg',photo),/SHARE_ALREADY_COMPLETE/);
   const metaBytes=db.prepare('SELECT SUM(length(token_hash)+length(kind)+length(mime)+length(sha256)+16) n FROM whatsapp_r2_media WHERE token_hash=?').get(fresh).n;
   console.log('TALERA_WHATSAPP_R2_LOCAL_MEASUREMENT',JSON.stringify({mediaBytes:metrics.bytes,putRequests:metrics.put,getRequests:metrics.get,uploadMs:Math.round(uploadMs),readMs:Math.round(readMs),referenceMetadataBytes:metaBytes,originalDoBlobBytes:0,expiryHours:Math.round((expires-Date.now())/3600000),synthetic:true}));
   await recovered.revokeShare(owner,fresh);
   assert.equal((await recovered.browserGate(fresh,session,false)).active,false);
   assert.equal(await recovered.sharedPart(fresh,1,0,session),null);
   assert.equal(await recovered.browserPreview(fresh),null);
   await recovered.alarm();
   assert.equal((await bucket.list({prefix:'wa/v1/'+fresh+'/'})).objects.length,0);
   assert.deepEqual((await recovered.sharedPart(old,0,0,session)).bytes,photo);
   assert.equal(db.prepare('SELECT count(*) n FROM whatsapp_r2_media WHERE token_hash=?').get(fresh).n,0);
  }finally{db.close()}
 });
 test('interrupted put, retry, incomplete manifest/idle, delete retries, expiry and missing bucket fail closed',async()=>{
  const {db,metrics,controls,storage,make,ctx}=fixture(bucket),m=make(),fresh=h(10),aborted=h(11),expired=h(12),empty=h(13),expires=Date.now()+3600000;
  try{
   await m.initialize(h(43),owner);await m.stageShare(owner,text);
   await m.startShare(owner,fresh,expires);
   controls.failAfterPut=true;
   await assert.rejects(m.saveSharePart(owner,fresh,0,0,'image/jpeg',photo),/NETWORK_LOST/);
   assert.equal(db.prepare('SELECT ready FROM whatsapp_r2_media WHERE token_hash=?').get(fresh).ready,0);
   assert.ok(await bucket.head(key(fresh,'asset-0-0')));
   await assert.rejects(m.completeShareManifest(owner,fresh,manifest([item('photo','image/jpeg',[photo])])),/INCOMPLETE_SHARE_MEDIA/);
   controls.failAfterPut=false;
   await m.saveSharePart(owner,fresh,0,0,'image/jpeg',photo);
   await m.completeShareManifest(owner,fresh,manifest([item('photo','image/jpeg',[photo])]));
   assert.equal((await m.browserGate(fresh,session,true)).allowed,true);
   assert.equal((await bucket.list({prefix:'wa/v1/'+fresh+'/'})).objects.length,1);
   const without=new FreeSocialMemory(ctx,{WHATSAPP_MEDIA_WRITE_MODE:'r2'});
   await assert.rejects(without.startShare(owner,h(14),expires),/BINDING_REQUIRED/);
   await assert.rejects(without.sharedPart(fresh,0,0,session),/BINDING_REQUIRED/);
   await m.startShare(owner,aborted,expires);controls.failAfterPut=true;
   await assert.rejects(m.saveSharePart(owner,aborted,0,0,'image/jpeg',photo),/NETWORK_LOST/);
   controls.failAfterPut=false;
   db.prepare('UPDATE whatsapp_r2_shares SET upload_deadline=? WHERE token_hash=?').run(Date.now()-1,aborted);
   await assert.rejects(m.saveSharePart(owner,aborted,0,0,'image/jpeg',photo),/UPLOAD_EXPIRED/);
   await m.startShare(owner,expired,expires);await m.saveSharePart(owner,expired,0,0,'image/jpeg',photo);
   await m.completeShareManifest(owner,expired,manifest([item('photo','image/jpeg',[photo])]));
   db.prepare('UPDATE shares SET expires_at=? WHERE token_hash=?').run(Date.now()-1,expired);
   assert.equal((await m.browserGate(expired,session,true)).active,false);
   // Text-only requires no blob, still fully protected and revocable.
   await m.startShare(owner,empty,expires);
   // An uploaded optional/unreferenced sidecar is never exposed and is
   // cleaned even while the successfully finalized link remains valid.
   await m.saveSharePart(owner,empty,0,0,'image/jpeg',photo);
   await m.completeShareManifest(owner,empty,manifest());
   assert.equal(db.prepare('SELECT ready FROM whatsapp_r2_media WHERE token_hash=?').get(empty).ready,-1);
   assert.equal((await m.browserGate(empty,session,true)).allowed,true);
   assert.equal((await m.shareContent(empty,session)).storyText,text.storyText);
   await m.revokeShare(owner,fresh);
   controls.failDelete=true;await m.alarm();
   for(const k of [fresh,aborted,expired]){
    assert.equal((await m.browserGate(k,session,false)).active,false);
    assert.ok(await bucket.head(key(k,'asset-0-0')));
    assert.equal(db.prepare('SELECT count(*) n FROM whatsapp_r2_media WHERE token_hash=?').get(k).n,1);
   }
   assert.ok(storage.alarmAt>Date.now(),'Failed cleanup persists retry alarm');
   controls.failDelete=false;await m.alarm();
   for(const k of [fresh,aborted,expired]){
    assert.equal(await bucket.head(key(k,'asset-0-0')),null);
    assert.equal(db.prepare('SELECT count(*) n FROM whatsapp_r2_media WHERE token_hash=?').get(k).n,0);
   }
   assert.equal((await m.browserGate(empty,session,false)).allowed,true);
   assert.equal(await bucket.head(key(empty,'asset-0-0')),null);
   console.log('TALERA_WHATSAPP_R2_CLEANUP_RETRIES_PASS',JSON.stringify({put:metrics.put,deletes:metrics.delete,removed:metrics.deleted,legacyUnaffected:true}));
  }finally{db.close()}
 });
 // Wait before disposing the same local R2 fixture.
 await new Promise(resolve=>{test.after(resolve)});
} finally {await mf.dispose()}
