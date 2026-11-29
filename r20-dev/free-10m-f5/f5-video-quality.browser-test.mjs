// Same authenticated candidate /present menu and /tell editor. Synthetic media
// in the existing disposable picker context, no live account or second app.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {copyFileSync,openSync,writeSync,readSync,ftruncateSync,closeSync,readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';

export async function verifyVideoQuality({page,origin,generated,sourcePath,priorPhotoKey,webkit}){
 const openRestoredDraft=async()=>{
  await page.waitForFunction(()=>!!document.getElementById('taleraV9AddMediaInput')||!!document.querySelector('#cards [data-open]'),null,{timeout:20000});
  if(!await page.locator('#taleraV9AddMediaInput').count()){
   assert.equal(await page.locator('#cards [data-open]').count(),1,'Exactly one existing synthetic draft');
   await page.locator('#cards [data-open]').click();
  }
  await page.locator('#taleraV9AddMediaInput').waitFor({state:'attached',timeout:20000});
 };
 const choose=async value=>{
  await page.goto(origin+'/present?talera_menu=hub',{waitUntil:'domcontentloaded'});
  await page.locator('#talera-more-menu [data-view="settings"]').click({timeout:20000});
  const select=page.locator('#talera-video-quality');
  await select.waitFor({state:'visible'});
  assert.deepEqual(await select.locator('option').evaluateAll(v=>v.map(x=>x.value)),['original','4k','1080','720']);
  await select.selectOption(value);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#talera-more-menu [data-view="settings"]').click({timeout:20000});
  assert.equal(await page.locator('#talera-video-quality').inputValue(),value);
  await page.goto(origin+'/tell',{waitUntil:'domcontentloaded'});
  await openRestoredDraft();
 };
 const before=await page.evaluate(async key=>[...new Uint8Array(await (await window.TaleraMemories.blob(key)).arrayBuffer())],priorPhotoKey);
 const input=path.join(generated,'video-quality-fixture.mp4');
 execFileSync('ffmpeg',['-y','-f','lavfi','-i','testsrc2=s=1440x810:r=24:d=2','-f','lavfi','-i','sine=frequency=440:duration=2',
  '-c:v','libx264','-crf','10','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
  '-c:a','aac','-threads','1','-movflags','+faststart',input],{timeout:40000,stdio:'ignore'});
 const bytes=readFileSync(input);
 const beforeHash=createHash('sha256').update(bytes).digest('hex');
 await choose('720');
 await page.locator('#taleraV9AddMediaInput').setInputFiles(input);
 const awaitDraft=async count=>{
  for(let i=0;i<180;i++){
   const result=await page.evaluate(async count=>{
    const d=await window.TaleraMemories.draftReadPayload('talera-v4-work:manifest','talera-v4-work:');
    const error=document.getElementById('error')?.textContent||'';
    if(count===3&&/nog niet veilig bewaard|Opslaan mislukt|Import nog niet klaar/i.test(error)){
     // Existing synthetic-picker trace records the actual IDB request error,
     // operation and key; never output a real media's bytes.
     return {failure:error,trace:window.__taleraIdbTestTrace?.slice(-70)||[]};
    }
    return {ready:d.catalog?.some(g=>g.media?.length===count)&&d.originals.filter(([,v])=>v instanceof Blob).length>=count&&
     !document.body.innerText.includes('Import nog niet klaar')};
   },count);
   if(result.failure)throw Error('VIDEO_QUALITY_REAL_IDB_FAILURE '+JSON.stringify(result));
   if(result.ready)return;
   await new Promise(r=>setTimeout(r,1000));
  }
  throw Error('VIDEO_QUALITY_DRAFT_TIMEOUT: '+(await page.locator('body').innerText()).slice(0,600));
 };
 await awaitDraft(2);
 const encoded=await page.evaluate(async name=>{
  const d=await window.TaleraMemories.draftReadPayload('talera-v4-work:manifest','talera-v4-work:');
  const f=d.originals.find(([,v])=>v.name===name)?.[1];
  if(!f)throw Error('VIDEO_QUALITY_NEW_FILE_MISSING');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('');
  let width=0,height=0;
  const video=document.createElement('video'),url=URL.createObjectURL(f);
  try{video.muted=true;video.playsInline=true;
   await new Promise(resolve=>{const timer=setTimeout(resolve,15000);video.onloadeddata=()=>{clearTimeout(timer);width=video.videoWidth;height=video.videoHeight;resolve()};video.onerror=()=>{clearTimeout(timer);resolve()};video.src=url;video.load()})
  }finally{video.removeAttribute('src');URL.revokeObjectURL(url)}
  return {size:f.size,hash,width,height};
 },path.basename(input));
 assert.equal(createHash('sha256').update(readFileSync(input)).digest('hex'),beforeHash,'Source file changed');
 if(encoded.hash===beforeHash){assert.equal(encoded.size,bytes.length);console.log('TALERA_VIDEO_QUALITY_SAFE_ORIGINAL_FALLBACK',JSON.stringify({webkit,...encoded}))}
 else{
  assert.ok(encoded.size<bytes.length,'Encoded output must be smaller');
  assert.deepEqual([encoded.width,encoded.height],[1280,720]);
  console.log('TALERA_VIDEO_QUALITY_ACTUAL_EDITOR_ENCODE_PASS',JSON.stringify({webkit,source:bytes.length,...encoded}));
 }
 // Reload so a source alias for a compressed file must come from the existing
 // account-local cache, not solely a transient JavaScript variable.
 await page.reload({waitUntil:'domcontentloaded'});
 await openRestoredDraft();
 await page.locator('#taleraV9AddMediaInput').setInputFiles(input);
 await page.locator('#taleraDuplicateReview').waitFor({state:'visible',timeout:30000});
 await page.locator('#v7DupSkip').click();
 await awaitDraft(2);
 console.log('TALERA_VIDEO_QUALITY_DUPLICATE_SOURCE_AFTER_RELOAD_PASS');
 // Diagnostic only: see whether WebKit can preserve the original binary
 // record shape at sizes that Chromium rejects. This never touches a real
 // library and does not relax the actual picker acceptance below.
 if(webkit){
  for(const probeSize of [187500000,500000000]){
  const probes=await page.evaluate(async probeSize=>{
   const name=document.getElementById('talera-memory-store-v1').textContent.match(/var DB_NAME='([^']+)'/)[1];
   const db=await new Promise((resolve,reject)=>{
    const q=indexedDB.open(name,1);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);
   });
   const txn=(mode,action)=>new Promise((resolve,reject)=>{
    const t=db.transaction('files',mode),s=t.objectStore('files');
    let q;try{q=action(s)}catch(error){try{t.abort()}catch{}reject(error);return}
    t.oncomplete=()=>resolve(q?.result);
    t.onerror=e=>reject(e.target?.error||t.error);
    t.onabort=()=>reject(t.error);
   });
   const result=[];
   try{
    for(const size of [probeSize]){
     const key='talera-test-only-large-binary-'+crypto.randomUUID();
     try{
      const parts=[];
      for(let i=0;i<size;i+=4194304){
       const b=new Uint8Array(Math.min(4194304,size-i));
       b[0]=i/4194304%251;b[b.length-1]=197;
       parts.push(b.buffer);
      }
      await txn('readwrite',s=>s.put({key,binaryParts:parts,metadata:{length:size,type:'video/quicktime',name:'synthetic.mov',lastModified:123}}));
      const row=await txn('readonly',s=>s.get(key));
      const exact=row.binaryParts.length===parts.length&&row.binaryParts.every((b,i)=>{
       const x=new Uint8Array(b),y=new Uint8Array(parts[i]);
       return x.length===y.length&&x.every((v,j)=>v===y[j]);
      });
      result.push({size,exact});
     }catch(error){result.push({size,exact:false,error:error?.message||String(error)})}
     finally{await txn('readwrite',s=>s.delete(key))}
    }
   }finally{db.close()}
   return result;
  },probeSize);
  console.log('TALERA_WEBKIT_EXISTING_BINARY_RECORD_LIMIT_PROBE',JSON.stringify(probes));
  }
 }
 // Real 187.5 MB local picker transfer, using a playable synthetic MOV with a
 // legal padding atom. Not a claim to have tested actual 4K iPhone HDR media.
 {
  await choose('original');
  const large=path.join(generated,'video-187500000.mov'),size=187500000;
  copyFileSync(sourcePath,large);
  const start=statSync(large).size,fd=openSync(large,'r+'),header=Buffer.alloc(8);
  header.writeUInt32BE(size-start,0);header.write('free',4);
  try{writeSync(fd,header,0,8,start);ftruncateSync(fd,size)}finally{closeSync(fd)}
  await page.locator('#taleraV9AddMediaInput').setInputFiles(large);
  await awaitDraft(3);
  // The picker/provider's original object is no longer alive after reload.
  // Prove that the actual persisted draft is independently readable.
  await page.reload({waitUntil:'domcontentloaded'});
  await openRestoredDraft();
  await awaitDraft(3);
  const hashes=await page.evaluate(async({name,size})=>{
   const mem=window.TaleraMemories,d=await mem.draftReadPayload('talera-v4-work:manifest','talera-v4-work:');
   const f=d.originals.find(([,v])=>v.name===name)?.[1];if(!f||f.size!==size)throw Error('LARGE_VIDEO_DRAFT_INVALID');
   const digest=async blob=>{
    const hashes=[];for(let i=0;i<blob.size;i+=4194304){
     const h=await crypto.subtle.digest('SHA-256',await blob.slice(i,i+4194304).arrayBuffer());
     hashes.push(Array.from(new Uint8Array(h),v=>v.toString(16).padStart(2,'0')).join(''));
    }return hashes;
   };
   const draft=await digest(f),row=await mem.save({title:'Large synthetic local original',date:'2026-11-23',text:'synthetic'},[f]);
   const saved=await mem.blob(row.items[0].key);
   return {draft,saved:await digest(saved),size:saved.size,key:row.items[0].key};
  },{name:path.basename(large),size});
  const expected=[],readFd=openSync(large,'r'),buffer=Buffer.alloc(4194304);
  try{
   for(let i=0;i<size;i+=buffer.length){
    const n=readSync(readFd,buffer,0,Math.min(buffer.length,size-i),i);
    assert.equal(n,Math.min(buffer.length,size-i));
    expected.push(createHash('sha256').update(buffer.subarray(0,n)).digest('hex'));
   }
  }finally{closeSync(readFd)}
  assert.equal(hashes.size,size);assert.deepEqual(hashes.draft,expected);assert.deepEqual(hashes.saved,expected);
  await page.reload({waitUntil:'domcontentloaded'});
  await openRestoredDraft();
  const persisted=await page.evaluate(async key=>{
   const f=await window.TaleraMemories.blob(key);
   const hashes=[];
   for(let i=0;i<f.size;i+=4194304){
    const h=await crypto.subtle.digest('SHA-256',await f.slice(i,i+4194304).arrayBuffer());
    hashes.push(Array.from(new Uint8Array(h),v=>v.toString(16).padStart(2,'0')).join(''));
   }
   const v=document.createElement('video'),url=URL.createObjectURL(f);
   let playable=false;
   try{
    v.muted=true;v.playsInline=true;
    playable=await new Promise(resolve=>{
     const timer=setTimeout(()=>resolve(false),30000);
     v.onloadeddata=()=>{clearTimeout(timer);resolve(v.videoWidth>0&&v.videoHeight>0)};
     v.onerror=()=>{clearTimeout(timer);resolve(false)};
     v.src=url;v.load();
    });
   }finally{v.removeAttribute('src');URL.revokeObjectURL(url)}
   return {size:f.size,hashes,playable};
  },hashes.key);
  assert.equal(persisted.size,size);assert.deepEqual(persisted.hashes,expected);
  assert.ok(persisted.playable,'Stored large original does not decode after reload');
  console.log('TALERA_VIDEO_QUALITY_187500000_REAL_PICKER_AND_STORAGE_PASS',JSON.stringify({webkit,reloaded:true,playable:true}));
  // Exercise the shipped backup/archive and restore adapter on the same
  // authenticated fixture. A disposable restore DB is only test data in
  // this browser context, not another app, account or public origin.
  const backup=await page.evaluate(async key=>{
   const base='/__f5/';
   const {readAll,openExisting,restoreRowsAtomic,verifyRestoredLibraryReadback,verifyLibraryMediaIntegrity}=await import(base+'f5-library-persistence.mjs');
   const {createFreeArchive,decodeFreeArchive}=await import(base+'f5-portable-archive.mjs');
   const name=document.getElementById('talera-memory-store-v1').textContent.match(/var DB_NAME='([^']+)'/)[1];
   const db=await openExisting(name,false);
   let snapshot;
   try{snapshot=await readAll(db)}finally{db.close()}
   const story=snapshot.stories.find(s=>s.items?.some(i=>i.key===key));
   if(!story)throw Error('LARGE_VIDEO_BACKUP_CATALOG_MISSING');
   const ids=new Set(story.items.map(i=>i.key));
   const source={stories:[story],files:snapshot.files.filter(f=>ids.has(f.key))};
   verifyLibraryMediaIntegrity(source);
   const archive=await createFreeArchive({...source,sourceScope:'large-video-synthetic-fixture'});
   const decoded=await decodeFreeArchive(archive);
   const dest=await new Promise((resolve,reject)=>{
    const q=indexedDB.open('talera-test-large-video-restore-'+crypto.randomUUID(),1);
    q.onupgradeneeded=()=>{q.result.createObjectStore('stories',{keyPath:'id'});q.result.createObjectStore('files',{keyPath:'key'})};
    q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);
   });
   try{
    await restoreRowsAtomic(dest,decoded);
    const restored=await readAll(dest);
    verifyLibraryMediaIntegrity(restored);
    await verifyRestoredLibraryReadback(decoded,restored);
    return {size:restored.files.find(f=>f.key===key)?.blob?.size,stories:restored.stories.length};
   }finally{dest.close()}
  },hashes.key);
  assert.deepEqual(backup,{size,stories:1});
  console.log('TALERA_LARGE_VIDEO_EXISTING_BACKUP_RESTORE_PASS',JSON.stringify({webkit,size}));
 }
 const after=await page.evaluate(async key=>[...new Uint8Array(await (await window.TaleraMemories.blob(key)).arrayBuffer())],priorPhotoKey);
 assert.deepEqual(after,before,'Previously saved photo changed');
 console.log('TALERA_VIDEO_QUALITY_EXISTING_PHOTO_BYTES_UNCHANGED');
}
