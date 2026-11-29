// Same authenticated candidate /present menu and /tell editor. Synthetic media
// in the existing disposable picker context, no live account or second app.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {copyFileSync,openSync,writeSync,ftruncateSync,closeSync,readFileSync,statSync} from 'node:fs';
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
 // Real 187.5 MB local picker transfer, using a playable synthetic MOV with a
 // legal padding atom. Not a claim to have tested actual 4K iPhone HDR media.
 if(!webkit){
  await choose('original');
  const large=path.join(generated,'video-187500000.mov'),size=187500000;
  copyFileSync(sourcePath,large);
  const start=statSync(large).size,fd=openSync(large,'r+'),header=Buffer.alloc(8);
  header.writeUInt32BE(size-start,0);header.write('free',4);
  try{writeSync(fd,header,0,8,start);ftruncateSync(fd,size)}finally{closeSync(fd)}
  await page.locator('#taleraV9AddMediaInput').setInputFiles(large);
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
  const file=readFileSync(large),expected=[];
  for(let i=0;i<file.length;i+=4194304)expected.push(createHash('sha256').update(file.subarray(i,i+4194304)).digest('hex'));
  assert.equal(hashes.size,size);assert.deepEqual(hashes.draft,expected);assert.deepEqual(hashes.saved,expected);
  console.log('TALERA_VIDEO_QUALITY_187500000_REAL_PICKER_AND_STORAGE_PASS');
 }
 const after=await page.evaluate(async key=>[...new Uint8Array(await (await window.TaleraMemories.blob(key)).arrayBuffer())],priorPhotoKey);
 assert.deepEqual(after,before,'Previously saved photo changed');
 console.log('TALERA_VIDEO_QUALITY_EXISTING_PHOTO_BYTES_UNCHANGED');
}
