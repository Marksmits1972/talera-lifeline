// Same authenticated candidate /present menu and /tell editor. Synthetic media
// in the existing disposable picker context, no live account or second app.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {openSync,writeSync,readSync,ftruncateSync,closeSync,readFileSync,statSync,readdirSync,copyFileSync,existsSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {webkit as webkitEngine,devices} from 'playwright';

// Only after the real product player has failed. This is a native control
// inside the exact same authenticated /present document and account, not an
// alternate playback path or a substitute for a passing product assertion.
// Reconstruct once via the same presentation gateway, then compare its File
// and a byte-preserving full-range Blob view without another IDB read.
export async function diagnoseLocalNativeOriginal(page,key,options={}){
 return page.evaluate(async ({key,options})=>{
  const existing=[...document.querySelectorAll('video')].filter(v=>v.currentSrc&&!v.ended);
  if(existing.length)return {skipped:'active-native-resource',existing:existing.map(v=>({ready:v.readyState,paused:v.paused,network:v.networkState}))};
  const gateway=window.TaleraLibrary||window.TaleraMemories;
  const original=await gateway?.blob(key);
  if(!(original instanceof Blob))return {error:'missing-exact-library-original'};
  const prefix=await original.slice(0,32).arrayBuffer();
  const suffix=await original.slice(Math.max(0,original.size-32)).arrayBuffer();
  const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
  async function probe(source,variant){
   const video=document.createElement('video'),url=URL.createObjectURL(source),events=[],start=performance.now();
   const state=event=>({event,ms:Math.round(performance.now()-start),ready:video.readyState,
    network:video.networkState,width:video.videoWidth,height:video.videoHeight,
    error:video.error?.code||null,connected:video.isConnected});
   let played=false;
   try{
    video.muted=true;video.defaultMuted=true;video.playsInline=true;video.preload='auto';
    video.setAttribute('muted','');video.setAttribute('playsinline','');
    video.style.cssText='position:fixed;left:0;top:0;width:96px;height:96px;opacity:.001;pointer-events:none;z-index:-1';
    document.body.appendChild(video);
    played=await new Promise(resolve=>{
     let finished=false;
     const finish=ok=>{if(finished)return;finished=true;clearTimeout(timer);resolve(ok)};
     const timer=setTimeout(()=>{events.push(state('timeout'));finish(false)},8000);
     for(const name of ['loadstart','loadedmetadata','loadeddata','playing','stalled','error'])video.addEventListener(name,()=>{
      events.push(state(name));
      if(name==='loadedmetadata'&&!finished)void video.play().catch(()=>{events.push(state('play-rejected'));finish(false)});
      if(name==='playing')finish(video.readyState>=2&&video.videoWidth>0);
      if(name==='error')finish(false);
     });
     video.src=url;video.load();
    });
   }finally{video.pause();video.removeAttribute('src');video.load();video.remove();URL.revokeObjectURL(url)}
   return {variant,played,events:events.slice(0,20)};
  }
  if(options.rawInputId){
   // Diagnostic only: this File comes from the native browser file input,
   // never from IndexedDB or the product gateway. Both sources must retain
   // exactly the same bytes; play sequentially on the same quiet document.
   const raw=document.getElementById(options.rawInputId)?.files?.[0];
   if(!(raw instanceof File))return {error:'missing-native-input-file'};
   const digest=async blob=>{
    const chunks=[];for(let i=0;i<blob.size;i+=4194304){const h=await crypto.subtle.digest('SHA-256',await blob.slice(i,i+4194304).arrayBuffer());chunks.push(hex(h))}
    return chunks;
   };
   const rawHashes=await digest(raw),storedHashes=await digest(original);
   const rawExact=raw.size===options.size&&JSON.stringify(rawHashes)===JSON.stringify(options.expectedChunks);
   const storedExact=original.size===options.size&&JSON.stringify(storedHashes)===JSON.stringify(options.expectedChunks);
   if(!rawExact||!storedExact)return {error:'raw-or-stored-byte-mismatch',rawExact,storedExact,rawSize:raw.size,storedSize:original.size};
   // Do not normalize MIME or create a second decoder in parallel. Report
   // types and the order, so a source-selection result is not overclaimed.
   const rawProbe=()=>probe(raw,'native-input-file'),storedProbe=()=>probe(original,'exact-gateway-blob');
   const order=options.rawFirst?['raw','stored']:['stored','raw'];
   let rawResult,storedResult;
   if(options.rawFirst){rawResult=await rawProbe();storedResult=await storedProbe()}
   else{storedResult=await storedProbe();rawResult=await rawProbe()}
   return {rawExact,storedExact,bytes:raw.size,rawType:raw.type,storedType:original.type,storedIsFile:original instanceof File,order,raw:rawResult,stored:storedResult};
  }
  const file=await probe(original,'exact-gateway-blob');
  const view=original.slice(0,original.size,original.type);
  const slice=await probe(view,'full-range-blob-view');
  return {size:original.size,type:original.type,isFile:typeof File==='function'&&original instanceof File,
   viewSize:view.size,viewType:view.type,prefix:hex(prefix),suffix:hex(suffix),file,slice};
 },{key,options}).catch(error=>({error:error.message.slice(0,150)}));
}

// If the real product has already failed, probe the same exact input on
// the existing anonymous TV receiver route in a fresh document. No new route,
// app, data store, or product player; this diagnostic cannot pass the test.
async function diagnoseFreshNativeInput(page,origin,file,httpSource=null,documentPath='/tv'){
 const fresh=await page.context().newPage();
 try{
  const response=await fresh.goto(origin+documentPath,{waitUntil:'domcontentloaded'});
  if(response?.status()!==200)return {httpStatus:response?.status()};
  await fresh.evaluate(()=>{
   const input=document.createElement('input');input.type='file';input.id='talera-ci-native-file-control';input.hidden=true;document.body.append(input);
  });
  if(!httpSource)await fresh.locator('#talera-ci-native-file-control').setInputFiles(file);
  return await fresh.evaluate(async({httpSource,size,documentPath})=>{
   const f=document.getElementById('talera-ci-native-file-control')?.files?.[0];
   if(!httpSource&&!(f instanceof File))return {error:'missing-native-file'};
   const v=document.createElement('video'),url=httpSource||URL.createObjectURL(f),trace=[],start=performance.now();
   v.muted=true;v.defaultMuted=true;v.playsInline=true;v.preload='auto';
   v.setAttribute('muted','');v.setAttribute('playsinline','');
   v.style.cssText='position:fixed;left:0;top:0;width:160px;height:90px;z-index:10000';document.body.append(v);
   const state=(event,reason=null)=>({event,reason,ms:Math.round(performance.now()-start),ready:v.readyState,network:v.networkState,width:v.videoWidth,height:v.videoHeight,error:v.error?.code||null,paused:v.paused,time:v.currentTime});
   try{
    const played=await new Promise(resolve=>{
     let done=false;const finish=ok=>{if(done)return;done=true;clearTimeout(timer);resolve(ok)};
     const timer=setTimeout(()=>{trace.push(state('timeout'));finish(false)},12000);
     for(const event of ['loadstart','loadedmetadata','loadeddata','canplay','playing','stalled','error'])
      v.addEventListener(event,()=>{trace.push(state(event));if(event==='playing')finish(v.readyState>=2&&v.videoWidth>0);if(event==='error')finish(false)});
     v.src=url;v.load();void v.play().catch(e=>{trace.push(state('play-rejected',e?.name||'Error'));finish(false)});
    });
    let seeked=null;
    if(documentPath==='/present'&&played&&Number.isFinite(v.duration)&&v.duration>2){
     const target=v.duration*0.9;
     seeked=await new Promise(resolve=>{
      const finish=ok=>{clearTimeout(timer);v.removeEventListener('seeked',onSeek);resolve(ok)};
      const onSeek=()=>{trace.push(state('seeked'));finish(Math.abs(v.currentTime-target)<1)};
      const timer=setTimeout(()=>{trace.push(state('seek-timeout'));finish(false)},8000);
      v.addEventListener('seeked',onSeek);
      v.currentTime=target;
     });
    }
    return {size:f?.size??size,type:f?.type??'video/quicktime',played,seeked,trace:trace.slice(0,30)};
   }finally{v.pause();v.removeAttribute('src');v.load();v.remove();if(!httpSource)URL.revokeObjectURL(url)}
  },{httpSource,documentPath,size:httpSource?statSync(file).size:null});
 }catch(error){return {error:error.message.slice(0,200)}}finally{await fresh.close().catch(()=>{})}
}

async function compareNativeByteSources(page,origin,file,nativeGate){
 const size=statSync(file).size;
 const url=origin+'/tv?talera-ci-native-byte-source=1';
 const requests=[];
 const hash=fixtureSha256(file);
 const report={size,sha256:hash,requests};
 const direct=spawnSync('gst-launch-1.0',['-q','filesrc','location='+file,'!','qtdemux','!','fakesink','sync=false'],
  {timeout:15000,encoding:'utf8',maxBuffer:65536});
 report.directDemux={status:direct.status,error:direct.error?.code||null,signal:direct.signal,
  stderr:direct.stderr?.replaceAll(file,'[fixture]').trim().slice(0,800)||null};
 const browser=page.context().browser();
 assert.ok(browser,'Missing browser for isolated media document');
 const context=await browser.newContext({...devices['iPhone 13'],locale:'nl-NL',serviceWorkers:'block',
  extraHTTPHeaders:{'x-talera-f5-key':nativeGate}});
 let fd;
 const handler=async route=>{
  const range=route.request().headers().range;
  if(!range){
   if(requests.length<40)requests.push({range:null,status:200});
   await route.fulfill({status:200,path:file,contentType:'video/quicktime',headers:{'accept-ranges':'bytes','cache-control':'no-store'}});
   return;
  }
  const match=/^bytes=(\d+)-(\d*)$/.exec(range);
  const start=match?Number(match[1]):NaN;
  const requestedEnd=match?.[2]?Number(match[2]):size-1;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(requestedEnd)||start>=size||requestedEnd<start){
   if(requests.length<40)requests.push({range,status:416});
   await route.fulfill({status:416,headers:{'content-range':'bytes */'+size}});
   return;
  }
  const end=Math.min(requestedEnd,size-1);
  const body=Buffer.alloc(end-start+1);
  let length=0;
  while(length<body.length){
   const count=readSync(fd,body,length,body.length-length,start+length);
   if(!count)throw Error('Incomplete diagnostic range');
   length+=count;
  }
  if(requests.length<40)requests.push({range,status:206,start,end,
   prefix:body.subarray(0,16).toString('hex'),suffix:body.subarray(-16).toString('hex')});
  await route.fulfill({status:206,body,contentType:'video/quicktime',headers:{
   'accept-ranges':'bytes','content-range':'bytes '+start+'-'+end+'/'+size,'cache-control':'no-store'}});
 };
 try{
  await context.addCookies(await page.context().cookies(origin));
  fd=openSync(file,'r');
  await context.route(url,handler);
  const seed=await context.newPage();
  report.http=await diagnoseFreshNativeInput(seed,origin,file,url,'/present');
  report.blob=await diagnoseFreshNativeInput(seed,origin,file,null,'/present');
 }finally{
  try{await context.close()}finally{if(fd!==undefined)closeSync(fd)}
 }
 return report;
}

function runnerMemoryDiagnostic(){
 const result={};
 for(const [key,file] of [['cgroupCurrent','/sys/fs/cgroup/memory.current'],['cgroupMax','/sys/fs/cgroup/memory.max'],['procMem','/proc/meminfo']]){
  try{const value=readFileSync(file,'utf8');result[key]=key==='procMem'?value.split('\n').filter(l=>/^MemAvailable:|^SwapFree:/.test(l)).join(' '):value.trim()}catch{}
 }
 return result;
}

// Diagnostic only after a failed original product playback: hold every
// encoded video packet constant, change the container, and compare the
// native decoder on the same existing /tv route. Never replaces the test.
function remuxSameEncodedLargeVideo(generated,original){
 const file=path.join(generated,'video-187500000-same-stream.mp4'),size=187500000;
 assert.equal(statSync(original).size,size);
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',original,'-map','0:v:0',
  '-c','copy','-movflags','+faststart',file],{timeout:30000,stdio:'ignore'});
 const encodedBytes=statSync(file).size;
 assert.ok(encodedBytes>=185000000&&encodedBytes<=size-8,'Same-stream fixture must contain almost entirely encoded media');
 const fd=openSync(file,'r+'),header=Buffer.alloc(8);
 header.writeUInt32BE(size-encodedBytes,0);header.write('free',4);
 try{writeSync(fd,header,0,8,encodedBytes);ftruncateSync(fd,size)}finally{closeSync(fd)}
 assert.equal(statSync(file).size,size);
 const packetHash=source=>execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-i',source,
  '-map','0:v:0','-c','copy','-f','hash','-hash','sha256','-'],{timeout:30000,encoding:'utf8'}).trim();
 const originalPacketHash=packetHash(original),remuxPacketHash=packetHash(file);
 assert.match(originalPacketHash,/^SHA256=[a-f0-9]{64}$/i);
 assert.equal(remuxPacketHash,originalPacketHash,'Container-only control must preserve the encoded video packets');
 const decode=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-xerror','-i',file,'-f','null','-'],
  {timeout:120000,encoding:'utf8',maxBuffer:4*1024*1024});
 if(decode.error)throw decode.error;
 assert.equal(decode.status,0,'Same-stream fixture full decode failed: '+decode.stderr);
 return {file,encodedBytes,size,paddingBytes:size-encodedBytes,packetHash:remuxPacketHash};
}
async function diagnoseSameEncodedLargeVideo(page,origin,generated,original){
 try{
  const remux=remuxSameEncodedLargeVideo(generated,original);
  const results=[];
  for(const [format,file] of [['mov',original],['mp4',remux.file],['mp4',remux.file],['mov',original]])
   results.push({format,probe:await diagnoseFreshNativeInput(page,origin,file),runner:runnerMemoryDiagnostic()});
  console.log('TALERA_LARGE_NATIVE_SAME_STREAM_CONTAINER_COMPARISON',JSON.stringify({encodedBytes:remux.encodedBytes,
   size:remux.size,paddingBytes:remux.paddingBytes,packetHash:remux.packetHash,results,diagnosticOnly:true}));
 }catch(error){console.log('TALERA_LARGE_NATIVE_SAME_STREAM_CONTAINER_COMPARISON_ERROR',JSON.stringify({message:error.message.slice(0,200),diagnosticOnly:true}))}
}

// Read bounded native media diagnostics for the isolated synthetic test.
// Never print complete GStreamer logs, URLs, or account/session information.
function summarizeNativeMediaLogs(generated){
 const matches=readdirSync(generated).filter(name=>/^talera-native-gst-\d+\.log$/.test(name)).sort().slice(-8);
 const redacted=line=>line.replace(/(?:https?|blob|file):[^\s"'<>]+/gi,'[media-url]').replace(/\b[a-f0-9]{32,}\b/gi,'[id]').slice(0,320);
 const files=[];
 for(const name of matches){
  const file=path.join(generated,name),bytes=statSync(file).size,max=Math.min(bytes,2*1024*1024);
  const fd=openSync(file,'r'),buf=Buffer.alloc(max);
  let length=0;
  try{length=readSync(fd,buf,0,max,bytes-max)}finally{closeSync(fd)}
  const lines=buf.subarray(0,length).toString('utf8').split(/\r?\n/);
  const relevant=lines.filter(line=>/\b(?:ERROR|WARN|CRITICAL)\b/i.test(line)||
   /not[- ]negotiated|missing plugin|no suitable decoder|decode error|internal data stream error|resource error/i.test(line));
  files.push({name,bytes,tailBytes:length,matches:relevant.length,messages:relevant.slice(-18).map(redacted)});
 }
 return files;
}
// After a failed mandatory product assertion, use the same local Worker,
// original file and native check in a fresh WebKit process. This can neither
// pass the product assertion nor change browser sandbox/dependency settings.
async function diagnoseFreshWebKitProcess(origin,generated,original,nativeGate){
 let browser=null,ctx=null;
 const report={diagnosticOnly:true,processIsolated:true,probes:[]};
 try{
  assert.equal(new URL(origin).hostname,'127.0.0.1','Diagnostic only on existing local candidate');
  assert.equal(typeof nativeGate,'string');
  browser=await webkitEngine.launch({headless:true,env:{...process.env,
   GST_DEBUG:'3,webkit*:5',GST_DEBUG_NO_COLOR:'1',
   GST_DEBUG_FILE:path.join(generated,'talera-native-gst-%p.log')}});
  report.engine=browser.version();
  ctx=await browser.newContext({...devices['iPhone 13'],locale:'nl-NL',serviceWorkers:'block',
   extraHTTPHeaders:{'x-talera-f5-key':nativeGate}});
  const seed=await ctx.newPage();
  for(let i=0;i<2;i++){
   report.probes.push({attempt:i+1,probe:await diagnoseFreshNativeInput(seed,origin,original),runner:runnerMemoryDiagnostic()});
  }
 }catch(error){report.error=String(error?.message||error).slice(0,200)}
 finally{
  if(ctx)await ctx.close().catch(()=>{});
  if(browser)await browser.close().catch(()=>{});
  try{report.nativeLogs=summarizeNativeMediaLogs(generated)}catch(error){report.logError=String(error?.message||error).slice(0,200)}
  console.log('TALERA_FRESH_WEBKIT_PROCESS_NATIVE_LOGS',JSON.stringify(report));
 }
}

// Additional diagnostic only: a second, fully decoded source of the same size
// compares native playback across two encoding profiles without replacing the original acceptance test.
function generateAlternateLargeVideo(generated){
 const file=path.join(generated,'video-187500000-alternate.mp4'),size=187500000;
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','testsrc2=s=1920x1080:r=30:d=90',
  '-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=90','-vf','noise=alls=15:allf=t+u',
  '-c:v','libx264','-preset','ultrafast','-profile:v','main','-x264-params','cabac=1:bframes=2',
  '-b:v','35M','-maxrate','40M','-bufsize','40M','-pix_fmt','yuv420p','-threads','4',
  '-c:a','aac','-b:a','128k','-movflags','+faststart','-fs','186000000',file],{timeout:120000,stdio:'ignore'});
 const encodedBytes=statSync(file).size;
 assert.ok(encodedBytes>=185000000&&encodedBytes<=size-8,'Alternate fixture must contain almost entirely encoded media');
 const fd=openSync(file,'r+'),header=Buffer.alloc(8);
 header.writeUInt32BE(size-encodedBytes,0);header.write('free',4);
 try{writeSync(fd,header,0,8,encodedBytes);ftruncateSync(fd,size)}finally{closeSync(fd)}
 assert.equal(statSync(file).size,size);
 const decode=spawnSync('ffmpeg',['-hide_banner','-loglevel','info','-nostats','-xerror','-i',file,'-f','null','-'],{timeout:120000,encoding:'utf8',maxBuffer:4*1024*1024});
 if(decode.error)throw decode.error;
 assert.equal(decode.status,0,'Alternate fixture full decode failed: '+decode.stderr);
 const info=decode.stderr.split(/\r?\n/).filter(line=>/Input #|Duration:|Stream #.*Video:|Stream #.*Audio:|major_brand|compatible_brands/.test(line));
 return {file,encodedBytes,size,paddingBytes:size-encodedBytes,info};
}
async function diagnoseAlternateLargeVideo(page,origin,generated,original){
 // Same browser process, exact same files, fresh existing /tv documents,
 // sequential decoding; counterbalanced order to expose transient failures.
 // These controls cannot turn a failed product test into a pass.
 try{
  const alternate=generateAlternateLargeVideo(generated);
  console.log('TALERA_ALTERNATE_LARGE_FIXTURE_VALIDATE',JSON.stringify({encodedBytes:alternate.encodedBytes,size:alternate.size,paddingBytes:alternate.paddingBytes,ffmpeg:alternate.info}));
  const results=[];
  for(const [format,file] of [['mov',original],['mp4',alternate.file],['mp4',alternate.file],['mov',original]]){
   const probe=await diagnoseFreshNativeInput(page,origin,file);
   results.push({format,probe,runner:runnerMemoryDiagnostic()});
  }
  console.log('TALERA_LARGE_NATIVE_PROFILE_COMPARISON',JSON.stringify({results,diagnosticOnly:true}));
 }catch(error){console.log('TALERA_LARGE_NATIVE_PROFILE_COMPARISON_ERROR',JSON.stringify({message:error.message.slice(0,200),diagnosticOnly:true}))}
}

function fixtureSha256(file){
 const hash=createHash('sha256'),fd=openSync(file,'r'),buf=Buffer.alloc(4194304);
 try{for(;;){const n=readSync(fd,buf,0,buf.length,null);if(!n)break;hash.update(buf.subarray(0,n))}}finally{closeSync(fd)}
 return hash.digest('hex');
}
// Make the exact synthetic original before either browser runner starts.
// The same helper remains mandatory inside the original product picker test.
export function prepareLargeVideoFixture(generated,{withAudio=false}={}){
 const large=path.join(generated,'video-187500000.mov'),size=187500000;
 // An opt-in CI diagnostic shares one synthetic file between the two native
 // ports. Ordinary tests retain the original generator and every assertion.
 const sharedDir=process.env.TALERA_EXACT_LARGE_VIDEO_DIR;
 const mode=process.env.TALERA_EXACT_LARGE_VIDEO_MODE;
 if(sharedDir){
  assert.equal(process.env.CI,'true');
  assert.ok(process.env.RUNNER_TEMP&&path.resolve(sharedDir).startsWith(path.resolve(process.env.RUNNER_TEMP)+path.sep));
  assert.ok(['create','read'].includes(mode));
  assert.match(process.env.F5_EXACT_SOURCE_SHA||'',/^[a-f0-9]{40}$/);
 }else assert.equal(mode,undefined);
 const sharedFile=sharedDir&&path.join(sharedDir,'video-187500000.mov');
 const manifest=sharedDir&&path.join(sharedDir,'fixture.json');
 const reuse=sharedDir&&(mode==='read'||existsSync(manifest));
 let start;
 if(reuse){
  const record=JSON.parse(readFileSync(manifest,'utf8'));
  assert.equal(record.source,process.env.F5_EXACT_SOURCE_SHA);
  assert.equal(record.size,size);
  assert.match(record.sha256,/^[a-f0-9]{64}$/);
  start=record.encodedBytes;
  assert.ok(Number.isInteger(start)&&start>=185000000&&start<=size-8);
  assert.equal(statSync(sharedFile).size,size);
  assert.equal(fixtureSha256(sharedFile),record.sha256);
  copyFileSync(sharedFile,large);
  assert.equal(fixtureSha256(large),record.sha256);
 }else{
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','testsrc2=s=1920x1080:r=30:d=90',
   ...(withAudio?['-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=90','-map','0:v:0','-map','1:a:0','-c:a','aac','-b:a','128k']:[]),
   '-vf','noise=alls=15:allf=t+u','-c:v','libx264','-preset','ultrafast','-b:v','35M','-maxrate','40M','-bufsize','40M',
   '-pix_fmt','yuv420p','-threads','4','-movflags','+faststart','-fs','186000000',large],{timeout:120000,stdio:'ignore'});
  start=statSync(large).size;
  assert.ok(start>=185000000&&start<=size-8,'Genuine large encoded fixture must account for almost the entire exact test size');
  // Validate the actual padded fixture below, not merely its precursor.
  console.log('TALERA_LARGE_VIDEO_GENUINE_ENCODED_FIXTURE',JSON.stringify({encodedBytes:start,exactSize:size,paddingBytes:size-start,codec:'h264',width:1920,height:1080}));
  const fd=openSync(large,'r+'),header=Buffer.alloc(8);
  header.writeUInt32BE(size-start,0);header.write('free',4);
  try{writeSync(fd,header,0,8,start);ftruncateSync(fd,size)}finally{closeSync(fd)}
  assert.equal(statSync(large).size,size);
 }
 assert.equal(statSync(large).size,size);
 // Decode the exact file that the product picker will receive, including
 // the final free atom. Keep the original media/byte/playback requirements.
 // CI provides FFmpeg (including its npm static fallback), not necessarily ffprobe.
 // Read metadata from the SAME successful full-decode process, with no second dependency.
 const decode=spawnSync('ffmpeg',['-hide_banner','-loglevel','info','-nostats','-xerror','-i',large,'-f','null','-'],{timeout:120000,encoding:'utf8',maxBuffer:4*1024*1024});
 if(decode.error)throw decode.error;
 assert.equal(decode.status,0,'Exact padded fixture full decode failed: '+decode.stderr);
 const info=decode.stderr.split(/\r?\n/).filter(line=>/Input #|Duration:|Stream #.*Video:|major_brand|compatible_brands/.test(line));
 if(withAudio){
  const audioDecode=spawnSync('ffmpeg',['-hide_banner','-loglevel','info','-nostats','-xerror','-i',large,
   '-map','0:a:0','-f','null','-'],{timeout:120000,encoding:'utf8',maxBuffer:4*1024*1024});
  if(audioDecode.error)throw audioDecode.error;
  const audioInfo=audioDecode.stderr.split(/\r?\n/).filter(line=>/Stream #|matches no streams/.test(line));
  console.log('TALERA_EXACT_AAC_TRACK_VALIDATE',JSON.stringify({status:audioDecode.status,streams:audioInfo}));
  assert.equal(audioDecode.status,0,'The large original AAC track must decode');
  assert.ok(audioInfo.some(line=>/Audio:\s*aac\b/i.test(line)),'The large original must contain AAC');
 }
 console.log('TALERA_EXACT_PADDED_NATIVE_FIXTURE_VALIDATE',JSON.stringify({ffmpeg:info,runner:runnerMemoryDiagnostic()}));
 if(sharedDir){
  const digest=fixtureSha256(large);
  if(!reuse){
   copyFileSync(large,sharedFile);
   assert.equal(fixtureSha256(sharedFile),digest);
   writeFileSync(manifest,JSON.stringify({source:process.env.F5_EXACT_SOURCE_SHA,size,encodedBytes:start,sha256:digest}),{flag:'wx'});
  }
  console.log('TALERA_EXACT_SHARED_LARGE_VIDEO',JSON.stringify({platform:process.platform,bytes:size,sha256:digest,encodedBytes:start,reused:!!reuse}));
 }
 return {large,size};
}
async function measureAvcPickerStorage({page,origin,nativeGate,input,sourceBytes,sourceHash,webkit}){
 const browser=page.context().browser();
 const cookies=await page.context().cookies(origin);
 const measure=async compact=>{
  const ctx=await browser.newContext({...devices['iPhone 13'],locale:'nl-NL',serviceWorkers:'block',
   extraHTTPHeaders:{'x-talera-f5-key':nativeGate}});
  try{
   await ctx.addCookies(cookies);
   const picker=await ctx.newPage();
   if(compact){
    const moduleUrl=origin+'/__clean/talera-video-quality.mjs';
    const response=await ctx.request.get(moduleUrl);
    assert.ok(response.ok(),'Could not read the packaged optimizer');
    const source=await response.text();
    await picker.route(moduleUrl,async route=>{
     const quality="new media.Quality({quality:'high',bitrateMode:'variable'})";
     assert.equal(source.split(quality).length,2,'Optimizer quality setting changed');
     // Reuse the bitrate from the successful same-resolution encoder probe.
     let instrumented=source.replace(quality,
      "new media.Quality({bitrate:Math.floor(file.size*8/original.duration*0.70)-128000,bitrateMode:'variable'})");
     if(webkit){
      const codecs=instrumented.match(/const codecs=[^\n]+;/g);
      assert.equal(codecs?.length,1,'Optimizer codec selection changed');
      instrumented=instrumented.replace(codecs[0],"const codecs=['avc'];");
     }
     const fallback="const fallback=(file,reason)=>({file,status:'original',reason});";
     const candidate="  if(!candidate.size||candidate.size>=file.size)";
     assert.equal(instrumented.split(fallback).length,2,'Optimizer fallback changed');
     assert.equal(instrumented.split(candidate).length,2,'Optimizer candidate size check changed');
     instrumented=instrumented.replace(fallback,
      "const fallback=(file,reason)=>{globalThis.__taleraAvcProbeReason=reason;return {file,status:'original',reason}};")
      .replace(candidate,"  globalThis.__taleraAvcProbeCandidateBytes=candidate.size;\n"+candidate);
     await route.fulfill({status:200,contentType:'text/javascript; charset=utf-8',body:instrumented});
    });
    await picker.goto(origin+'/present?talera_menu=hub',{waitUntil:'domcontentloaded'});
    await picker.locator('#talera-more-menu [data-view="settings"]').click({timeout:20000});
    await picker.locator('#talera-video-quality').selectOption('4k');
    picker.once('dialog',dialog=>dialog.accept());
    await picker.locator('#talera-compact-storage').selectOption('compact');
   }
   await picker.goto(origin+'/tell',{waitUntil:'domcontentloaded'});
   const fileInput=picker.locator('#photoInput');
   await fileInput.waitFor({state:'attached'});
   const preference=await picker.evaluate(async()=>{
    const quality=await import('/__clean/talera-video-quality.mjs');
    const scope=document.getElementById('talera-memory-store-v1')?.dataset.taleraDatabase;
    return {video:quality.getVideoQuality(),profile:quality.readMediaImportPreference(scope)?.profile??'maximum'};
   });
   assert.deepEqual(preference,compact?{video:'4k',profile:'compact'}:{video:'original',profile:'maximum'});
   await picker.evaluate(async()=>{
    const read=async()=>await navigator.storage.estimate().then(value=>value.usage??null).catch(()=>null);
    const before=await read();
    let peak=before,samples=0,pending=Promise.resolve();
    const sample=async()=>{
     const value=await read();
     if(value===null)return;
     samples++;
     peak=peak===null?value:Math.max(peak,value);
    };
    const timer=setInterval(()=>{pending=pending.then(sample)},100);
    window.__taleraPickerStorageReport=async()=>{
     clearInterval(timer);
     await pending;
     await sample();
     return {before,peak,samples,after:await read()};
    };
   });
   await fileInput.setInputFiles(input);
   const name=path.basename(input);
   let draft=null,lastState=null;
   for(let attempt=0;attempt<120&&!draft;attempt++){
    const result=await picker.evaluate(async name=>{
     const mem=window.TaleraMemories;
     const draft=await mem.draftReadPayload('talera-v4-work:manifest','talera-v4-work:');
     const [id,file]=draft.originals.find(([,value])=>value.name===name)??[];
     const group=draft.catalog.find(group=>group.media.includes(id));
     if(!file||!group)return {pending:true,names:draft.originals.map(([,value])=>value.name),
      error:document.getElementById('error')?.textContent?.slice(0,200)};
     const quality=group.mediaQualityByDraft?.[id];
     const {matchesMediaSource}=await import('/__clean/talera-video-quality.mjs');
     const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
     const saved=await mem.save({title:'Video storage measurement',date:'2026-11-23',text:'synthetic'},[file]);
     return {key:saved.items[0].key,hash,draftBytes:file.size,
      compactSourceBytes:quality?.source.length,compactStoredVerified:quality?await matchesMediaSource(file,quality.stored):false,
      draftMediaBytes:draft.originals.reduce((sum,[,blob])=>sum+blob.size,0)};
    },name);
    if(result.pending){lastState=result;await new Promise(resolve=>setTimeout(resolve,300));}
    else draft=result;
   }
   assert.ok(draft,'Picker draft never became readable: '+JSON.stringify({compact,...lastState}));
   const usage=await picker.evaluate(()=>window.__taleraPickerStorageReport());
   const encoderProbe=compact?await picker.evaluate(()=>({
    candidateBytes:globalThis.__taleraAvcProbeCandidateBytes??null,
    fallback:globalThis.__taleraAvcProbeReason??null
   })):null;
   await picker.reload({waitUntil:'domcontentloaded'});
   await picker.waitForFunction(async key=>{
    const mem=window.TaleraMemories;
    return typeof mem?.blob==='function'&&Boolean(await mem.blob(key));
   },draft.key,{timeout:20000,polling:150});
   const stored=await picker.evaluate(async ({key,hash})=>{
    const published=await window.TaleraMemories.blob(key);
    const publishedHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await published.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
    const media=await import('/__clean/talera-mediabunny.mjs');
    const input=new media.Input({source:new media.BlobSource(published),formats:media.ALL_FORMATS});
    try{
     const video=await input.getPrimaryVideoTrack();
     const audio=await input.getAudioTracks();
     return {publishedBytes:published.size,publishedHash,draftMatchesPublished:hash===publishedHash,
      width:await video.getDisplayWidth(),height:await video.getDisplayHeight(),color:await video.getColorSpace(),
      codec:await video.getCodecParameterString(),duration:await input.computeDuration(),
      audio:await Promise.all(audio.map(async track=>({codec:await track.getCodec(),duration:await track.computeDuration()})))};
    }finally{input.dispose()}
   },{key:draft.key,hash:draft.hash});
   const {key,hash,...draftMetrics}=draft;
   return {...draftMetrics,...stored,encoderProbe,estimatedOriginUsageDuringPicker:usage};
  }finally{await ctx.close()}
 };
 const original=await measure(false);
 const compact=await measure(true);
 const marker=webkit?'TALERA_WEBKIT_AVC_PICKER_STORAGE_COMPARISON':'TALERA_CHROMIUM_ACTUAL_PICKER_STORAGE_COMPARISON';
 console.log(marker,JSON.stringify({sourceBytes,original,compact}));
 assert.equal(original.publishedHash,sourceHash);
 assert.equal(original.publishedBytes,sourceBytes);
 if(webkit&&compact.publishedHash===sourceHash){
  assert.ok(compact.encoderProbe.fallback,'WebKit must report why the AVC result was rejected');
  assert.equal(compact.publishedBytes,sourceBytes);
  assert.equal(compact.compactSourceBytes,undefined);
 }else{
  assert.equal(compact.compactSourceBytes,sourceBytes);
  assert.ok(compact.compactStoredVerified&&compact.publishedBytes<sourceBytes,'Compact picker must store a smaller verified file');
 }
 for(const result of [original,compact]){
  assert.ok(result.draftMatchesPublished);
  assert.equal(result.draftMediaBytes,result.publishedBytes);
  assert.deepEqual([result.width,result.height],[1440,810]);
 }
 assert.deepEqual(compact.color,original.color);
 assert.deepEqual(compact.audio,original.audio);
 assert.equal(compact.duration,original.duration);
 assert.match(compact.codec,/^(avc1|avc3)\./);
}

export async function verifyVideoQuality({page,origin,generated,sourcePath,priorPhotoKey,webkit,nativeGate}){
 // Observe native optional poster reads from the first actual editor and
 // presentation navigation, including the interval before pagehide.
 await page.evaluate(()=>sessionStorage.setItem('talera-ci-poster-exit-reads',JSON.stringify({present:{leaves:0,late:0},tell:{leaves:0,late:0}})));
 const observePosterExitReads=()=>{
  const route=location.pathname==='/present'?'present':location.pathname==='/tell'?'tell':null;
  if(!route)return;
  // This init script can also see a later unrelated page context.
  if(!sessionStorage.getItem('talera-ci-poster-exit-reads'))return;
  let leaving=false;
  const record=field=>{
   const key='talera-ci-poster-exit-reads',old=JSON.parse(sessionStorage.getItem(key));
   old[route][field]++;sessionStorage.setItem(key,JSON.stringify(old));
  };
  window.addEventListener('beforeunload',()=>{leaving=true;record('leaves')},{capture:true});
  window.addEventListener('pagehide',()=>{leaving=true},{capture:true});
  window.addEventListener('pageshow',()=>{leaving=false},{capture:true});
  const read=FileReader.prototype.readAsArrayBuffer;
  FileReader.prototype.readAsArrayBuffer=function(...args){
   if(leaving&&String(new Error().stack||'').includes('readPosterSlice'))record('late');
   return read.apply(this,args);
  };
 };
 await page.addInitScript(observePosterExitReads);
 await page.evaluate(observePosterExitReads);
 const assertPosterExitReads=async()=>{
  const exit=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('talera-ci-poster-exit-reads')));
  console.log('TALERA_PRESENTATION_POSTER_EXIT_NATIVE_READS',JSON.stringify({webkit,...exit.present,tell:exit.tell}));
  for(const route of ['present','tell']){
   assert.ok(exit[route].leaves>0,'Actual /'+route+' beforeunload observed');
   assert.equal(exit[route].late,0,'Optional proof must not open native readers after /'+route+' beforeunload');
  }
 };
 const openRestoredDraft=async (full=false)=>{
  const readySelector=full?'#main .talera-work-tiles .tiles .tile[data-id]':'#taleraV9AddMediaInput';
  await page.waitForFunction(selector=>!!document.querySelector(selector)||!!document.querySelector('#cards [data-open]'),readySelector,{timeout:20000});
  if(!await page.locator(readySelector).count()){
   assert.equal(await page.locator('#cards [data-open]').count(),1,'Exactly one existing synthetic draft');
   await page.locator('#cards [data-open]').click();
  }
  await page.locator(readySelector).first().waitFor({state:'attached',timeout:20000});
  if(full)assert.equal(await page.locator(readySelector).count(),6,'Reopened full draft still has all six media');
 };
 const choose=async (value,compact=false,full=false)=>{
  await page.goto(origin+'/present?talera_menu=hub',{waitUntil:'domcontentloaded'});
  await page.locator('#talera-more-menu [data-view="settings"]').click({timeout:20000});
  const select=page.locator('#talera-video-quality');
  await select.waitFor({state:'visible'});
  assert.deepEqual(await select.locator('option').evaluateAll(v=>v.map(x=>x.value)),['original','4k','1080','720']);
  await select.selectOption(value);
  const profile=page.locator('#talera-compact-storage');
  if(compact){
   if(await profile.inputValue()!=='compact'){
    page.once('dialog',dialog=>dialog.accept());
    await profile.selectOption('compact');
   }
  }else if(await profile.inputValue()!=='maximum')await profile.selectOption('maximum');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#talera-more-menu [data-view="settings"]').click({timeout:20000});
  assert.equal(await page.locator('#talera-video-quality').inputValue(),value);
  assert.equal(await page.locator('#talera-compact-storage').inputValue(),compact?'compact':'maximum');
  await page.goto(origin+'/tell',{waitUntil:'domcontentloaded'});
  await openRestoredDraft(full);
 };

 // Exercise the new photo encoder in the actual served TALERA module.
 // This fixture is generated locally by the browser; it is not user media.
 const {fixtureData,...photoTrial}=await page.evaluate(async webkit=>{
  const {optimizePlainPhoto,fingerprintMediaSource,matchesMediaSource}=await import('/__clean/talera-video-quality.mjs');
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=768;
  const ctx=canvas.getContext('2d',{alpha:false,colorSpace:'srgb'});
  const pixels=ctx.createImageData(canvas.width,canvas.height);
  for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
   const i=(y*canvas.width+x)*4;
   pixels.data.set([Math.round(100+60*Math.sin(x/57)+18*Math.cos(y/11)),Math.round(120+60*Math.cos(y/79)+12*Math.sin(x/13)),Math.round(125+50*Math.sin((x+y)/61)),255],i);
  }
  ctx.putImageData(pixels,0,0);
  const fixture=await new Promise(r=>canvas.toBlob(r,'image/jpeg',1));canvas.width=0;
  if(!fixture||fixture.type!=='image/jpeg')throw Error('JPEG fixture missing');
  const bytes=new Uint8Array(await fixture.arrayBuffer()),parts=[bytes.slice(0,2)];let pos=2;
  // Strip ONLY the generated fixture's color-profile segment to build a plain
  // JFIF test input. This is never applied to a user's selected file.
  while(pos+4<=bytes.length&&bytes[pos]===255){
   const marker=bytes[pos+1],end=pos+2+bytes[pos+2]*256+bytes[pos+3];
   if(marker===218){parts.push(bytes.slice(pos));break}
   if(end>bytes.length||end<=pos)throw Error('Invalid synthetic JPEG');
   if(marker!==226)parts.push(bytes.slice(pos,end));pos=end;
  }
  const source=new File(parts,'synthetic.jpg',{type:'image/jpeg',lastModified:123});
  const fingerprint=await fingerprintMediaSource(source);
  const result=await optimizePlainPhoto(source);
  const metadata=new File([source.slice(0,2),Uint8Array.of(255,225,0,8,69,120,105,102,0,0),source.slice(2)],'metadata.jpg',{type:'image/jpeg',lastModified:123});
  const fallback=await optimizePlainPhoto(metadata);
  const stop=new AbortController();stop.abort();let aborted=false;
  try{await optimizePlainPhoto(source,{signal:stop.signal})}catch(e){aborted=e.name==='AbortError'}
  const image=await createImageBitmap(result.file);
  const dimensions=[image.width,image.height];image.close();
  const fixtureData=await new Promise((resolve,reject)=>{
   const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(source);
  });
  return {fixtureData,webkit,sourceBytes:source.size,storedBytes:result.file.size,status:result.status,reason:result.reason,
   screening:result.screening,dimensions,sourceUntouched:await matchesMediaSource(source,fingerprint),
   sameObject:result.file===source,storedName:result.file.name,storedModified:result.file.lastModified,metadataOriginal:fallback.file===metadata,aborted};
 });
 assert.ok(photoTrial.sourceUntouched&&photoTrial.metadataOriginal&&photoTrial.aborted);
 assert.deepEqual(photoTrial.dimensions,[1024,768]);
 assert.equal(photoTrial.storedName,'synthetic.jpg');assert.equal(photoTrial.storedModified,123);
 if(photoTrial.status==='optimized'){
  assert.ok(photoTrial.storedBytes<photoTrial.sourceBytes);
  assert.ok(photoTrial.screening.worstTileMean<=2.5);
 }else{
  assert.ok(webkit,'Chromium must demonstrate real JPEG compression');
  assert.ok(photoTrial.sameObject&&photoTrial.reason);
  assert.equal(photoTrial.storedBytes,photoTrial.sourceBytes);
 }
 console.log('TALERA_SMART_STORAGE_PHOTO_BROWSER_TRIAL',JSON.stringify(photoTrial));
 let largeDecodeFailure=null;
 const before=await page.evaluate(async key=>[...new Uint8Array(await (await window.TaleraMemories.blob(key)).arrayBuffer())],priorPhotoKey);
 const input=path.join(generated,'video-quality-fixture.mp4');
 execFileSync('ffmpeg',['-y','-f','lavfi','-i','testsrc2=s=1440x810:r=24:d=2','-f','lavfi','-i','sine=frequency=440:duration=2',
  '-c:v','libx264','-crf','10','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
  '-c:a','aac','-threads','1','-movflags','+faststart',input],{timeout:40000,stdio:'ignore'});
 const bytes=readFileSync(input);
 const beforeHash=createHash('sha256').update(bytes).digest('hex');
 await measureAvcPickerStorage({page,origin,nativeGate,input,sourceBytes:bytes.length,sourceHash:beforeHash,webkit});
 await choose('720',true);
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
  const [id,f]=d.originals.find(([,v])=>v.name===name)||[];
  if(!f)throw Error('VIDEO_QUALITY_NEW_FILE_MISSING');
  const mediaQuality=d.catalog.find(group=>group.media.includes(id))?.mediaQualityByDraft?.[id];
  const {matchesMediaSource}=await import('/__clean/talera-video-quality.mjs');
  const storedVerified=mediaQuality?await matchesMediaSource(f,mediaQuality.stored):false;
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('');
  let width=0,height=0;
  const video=document.createElement('video'),url=URL.createObjectURL(f);
  try{video.muted=true;video.playsInline=true;
   await new Promise(resolve=>{const timer=setTimeout(resolve,15000);video.onloadeddata=()=>{clearTimeout(timer);width=video.videoWidth;height=video.videoHeight;resolve()};video.onerror=()=>{clearTimeout(timer);resolve()};video.src=url;video.load()})
  }finally{video.removeAttribute('src');URL.revokeObjectURL(url)}
  return {size:f.size,hash,width,height,sourceSize:mediaQuality?.source.length,storedVerified};
 },path.basename(input));
 assert.equal(createHash('sha256').update(readFileSync(input)).digest('hex'),beforeHash,'Source file changed');
 if(encoded.hash===beforeHash){
  assert.equal(encoded.size,bytes.length);
  assert.equal(encoded.sourceSize,undefined);
  console.log('TALERA_VIDEO_QUALITY_SAFE_ORIGINAL_FALLBACK',JSON.stringify({webkit,...encoded}));
  const measure=({name,sameResolution})=>page.evaluate(async ({name,sameResolution})=>{
   const media=await import('/__clean/talera-mediabunny.mjs');
   const {optimizeVideo}=await import('/__clean/talera-video-quality.mjs');
   const draft=await window.TaleraMemories.draftReadPayload('talera-v4-work:manifest','talera-v4-work:');
   const file=draft.originals.find(([,value])=>value.name===name)?.[1];
   if(!file)throw Error('Missing original synthetic video for encoder probe');
   const attempts=[],chunks=[];
   class ProbeTarget extends media.AppendOnlyStreamTarget{
    constructor(stream){
     const sink=stream.getWriter();
     super(new WritableStream({
      write(bytes){chunks.push(new Blob([bytes]));return sink.write(bytes)},
      close(){return sink.close()},abort(error){return sink.abort(error)}
     }));
    }
   }
   const metadata=async blob=>{
    const input=new media.Input({source:new media.BlobSource(blob),formats:media.ALL_FORMATS});
    try{
     const [video,audio,duration]=await Promise.all([input.getPrimaryVideoTrack(),input.getAudioTracks(),input.computeDuration()]);
     return {duration,width:await video.getDisplayWidth(),height:await video.getDisplayHeight(),
      color:await video.getColorSpace(),hdr:await video.hasHighDynamicRange(),
      audio:await Promise.all(audio.map(async track=>({codec:await track.getCodec(),duration:await track.computeDuration()})))};
    }catch(error){return {error:error.message}}
    finally{input.dispose()}
   };
   const measuredSource=await metadata(file);
   // The existing 4K preset leaves this fixture's 1440x810 dimensions intact.
   // Reserve 128 kbit/s of this fixture's budget for audio and container.
   const targetBitrate=sameResolution?Math.floor(file.size*8/measuredSource.duration*0.70)-128000:null;
   if(sameResolution&&!Number.isSafeInteger(targetBitrate))throw Error('Missing fixture bitrate');
   const quality=sameResolution?new media.Quality({bitrate:targetBitrate,bitrateMode:'variable'}):null;
   const result=await optimizeVideo(file,sameResolution?'4k':'720',{loadMedia:async()=>({
    ...media,
    AppendOnlyStreamTarget:ProbeTarget,
    async canEncodeVideo(codec,config){
     const supported=await media.canEncodeVideo(codec,quality?{...config,quality}:config);
     attempts.push({codec,acceleration:config.hardwareAcceleration,supported});
     return supported;
    },
    Conversion:{
     init(options){
      return media.Conversion.init(quality?{...options,video:{...options.video,quality}}:options);
     }
    }
   })});
   const candidate=new Blob(chunks,{type:'video/mp4'});
   return {engineHasVideoEncoder:typeof globalThis.VideoEncoder==='function',reason:result.reason,
    status:result.status,sourceBytes:file.size,outputBytes:result.file.size,attempts,targetBitrate,
    measuredSource,candidateBytes:candidate.size,
    measuredCandidate:candidate.size?await metadata(candidate):null};
  },{name,sameResolution});
  const name=path.basename(input);
  const probe=await measure({name,sameResolution:false});
  console.log('TALERA_SMART_STORAGE_VIDEO_ENCODER_PROBE',JSON.stringify({webkit,...probe}));
  const sameResolution=await measure({name,sameResolution:true});
  console.log('TALERA_SAME_RESOLUTION_VIDEO_PROBE',JSON.stringify({webkit,...sameResolution}));
  assert.equal(sameResolution.sourceBytes,probe.sourceBytes);
  assert.ok(sameResolution.candidateBytes>0,'Same-resolution encoder produced no bytes: '+sameResolution.reason);
  assert.equal(sameResolution.measuredCandidate.width,probe.measuredSource.width);
  assert.equal(sameResolution.measuredCandidate.height,probe.measuredSource.height);
 }
 else{
  assert.ok(encoded.size<bytes.length,'Encoded output must be smaller');
  assert.equal(encoded.sourceSize,bytes.length);
  assert.equal(encoded.storedVerified,true);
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
 console.log('TALERA_VIDEO_QUALITY_ENGINE',JSON.stringify({webkit,vendor:await page.evaluate(()=>navigator.vendor)}));
 // Real 187.5 MB local picker transfer using a genuinely encoded H.264 MOV.
 // The former 96x96 one-second sample with a ~187 MB sparse free atom
 // intermittently failed even independent native WebKit controls. Use the same
 // exact byte count with >=185 MB actual movie data and at most 2.5 MB padding.
 // Keep every original draft/save/reload/backup/hash and product-player check.
 // This is not a claim of actual 4K iPhone HDR acceptance.
 {
  await choose('original');
  const withAudio=webkit&&process.env.TALERA_DIAGNOSE_NATIVE_BYTE_SOURCES==='true';
  const {large,size}=prepareLargeVideoFixture(generated,{withAudio});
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
   return {draft,saved:await digest(saved),size:saved.size,type:saved.type,key:row.items[0].key,storyId:row.id};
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
   // Compare the old detached test harness with a DOM-attached decoder.
   // These controls are diagnostic: run 46295370165 proved a detached
   // failure with actual native playback succeeding, and the reverse.
   // Every byte assertion and real product playback below remains mandatory.
   async function probe(attached){
    const v=document.createElement('video'),url=URL.createObjectURL(f),events=[];
    const state=event=>({event,ready:v.readyState,network:v.networkState,width:v.videoWidth,height:v.videoHeight,
      currentTime:v.currentTime,error:v.error?.code||null,message:v.error?.message?.slice(0,200)||null,connected:v.isConnected});
    let playable=false;
    try{
     v.muted=true;v.playsInline=true;
     if(attached){v.defaultMuted=true;v.preload='auto';v.setAttribute('muted','');v.setAttribute('playsinline','');v.style.cssText='position:fixed;left:0;top:0;width:96px;height:96px;opacity:.001;pointer-events:none';document.body.appendChild(v)}
     playable=await new Promise(resolve=>{
      let finished=false;
      const finish=ok=>{if(finished)return;finished=true;clearTimeout(timer);resolve(ok)};
      const timer=setTimeout(()=>{events.push(state('timeout'));finish(false)},30000);
      for(const name of ['loadstart','loadedmetadata','loadeddata','canplay','stalled','abort','error'])v.addEventListener(name,()=>{
       events.push(state(name));if(name==='loadeddata')finish(v.videoWidth>0&&v.videoHeight>0);if(name==='error')finish(false);
      });
      v.src=url;v.load();
     });
    }finally{v.pause();v.removeAttribute('src');v.load();v.remove();URL.revokeObjectURL(url)}
    return {playable,events:events.slice(0,20)};
   }
   const detached=await probe(false);
   const attached=detached.playable?null:await probe(true);
   return {size:f.size,hashes,detached,attached};
  },hashes.key);
  assert.equal(persisted.size,size);assert.deepEqual(persisted.hashes,expected);
  console.log('TALERA_LARGE_VIDEO_DECODE_DIAGNOSTICS',JSON.stringify({webkit,detached:persisted.detached,attached:persisted.attached,chunkSha256Exact:true}));
  if(!persisted.detached.playable)console.warn('TALERA_DETACHED_DECODER_NONPRODUCT_FAILURE',JSON.stringify({webkit,attached:persisted.attached?.playable}));
  else console.log('TALERA_VIDEO_QUALITY_187500000_REAL_PICKER_AND_STORAGE_PASS',JSON.stringify({webkit,reloaded:true,playable:true}));
  // Exercise the shipped backup/archive and restore adapter on the same
  // authenticated fixture. A disposable restore DB is only test data in
  // this browser context, not another app, account or public origin.
  const backup=await page.evaluate(async key=>{
   const base='/__f5/';
   const {readAll,openExisting,restoreRowsAtomic,verifyRestoredLibraryReadback,verifyLibraryMediaIntegrity}=await import(base+'f5-library-persistence.mjs');
   const {createFreeArchive,decodeFreeArchive}=await import(base+'f5-portable-archive.mjs');
   const memoryStore=document.getElementById('talera-memory-store-v1');
   const name=['/mijn-leven','/meldingen','/present'].includes(location.pathname)
    ? document.documentElement.dataset.taleraDatabase
    : location.pathname==='/tell'?memoryStore.dataset.taleraDatabase:memoryStore.textContent.match(/var DB_NAME='([^']+)'/)?.[1];
   if(!/^talera-free-local-[a-f0-9]{32}-v1$/.test(name||''))throw Error('Missing verified account database in browser fixture');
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
  // Independently require the existing real product player to decode the
  // saved memory on the same app, after leaving the restored editor. No
  // second player route, alternate app, data mutation or synthetic fallback.
  // Observe the existing real player independently of the poster lifecycle.
  await page.addInitScript(()=>{
   if(location.pathname!=='/present')return;
   window.__taleraLargeNativeTrace=[];
   const urls=new Map(),create=URL.createObjectURL;
   URL.createObjectURL=function(value){
    const url=create.call(this,value);
    if(value instanceof Blob&&value.size>95*1024*1024)urls.set(url,{size:value.size,type:value.type,file:value instanceof File});
    return url;
   };
   const nodes=new WeakMap();let nextNode=0;
   for(const name of ['loadstart','loadedmetadata','loadeddata','canplay','playing','stalled','abort','error'])document.addEventListener(name,event=>{
    const v=event.target;if(!v?.matches?.('video.talera-v61-inline-video'))return;
    if(!nodes.has(v))nodes.set(v,++nextNode);
    window.__taleraLargeNativeTrace.push({event:name,node:nodes.get(v),storyId:window.__taleraTimelineRuntime?.currentMemory?.()?.storyId||null,
     ready:v.readyState,network:v.networkState,width:v.videoWidth,height:v.videoHeight,error:v.error?.code||null,
     message:v.error?.message?.slice(0,200)||null,originalBlob:v.currentSrc.startsWith('blob:'),nativeSource:urls.get(v.currentSrc)||null,connected:v.isConnected,currentTime:v.currentTime});
   },true);
  });
  let productDecoded=false,productError=null;
  await page.goto(origin+'/present?memory='+encodeURIComponent(hashes.storyId),{waitUntil:'domcontentloaded'});
  try{
   await page.waitForFunction(id=>window.__taleraLargeNativeTrace?.some(x=>x.event==='playing'&&x.storyId===id&&x.originalBlob&&x.connected&&x.ready>=2&&x.width>0&&x.height>0),hashes.storyId,{timeout:45000});
   const source=await page.evaluate(id=>window.__taleraLargeNativeTrace.find(x=>x.event==='playing'&&x.storyId===id&&x.originalBlob&&x.connected&&x.ready>=2&&x.width>0&&x.height>0)?.nativeSource,hashes.storyId);
   assert.ok(source,'Actual original source metadata missing');
   assert.equal(source.size,187500000);assert.equal(source.type,hashes.type);
   productDecoded=true;
  }catch(error){productError=error.message.slice(0,160)}
  const nativeTrace=await page.evaluate(()=>window.__taleraLargeNativeTrace||[]);
  console.log('TALERA_187500000_ACTUAL_PRODUCT_VIDEO_DIAGNOSTIC',JSON.stringify({webkit,productDecoded,productError,nativeTrace}));
  if(withAudio&&productDecoded){
   await page.waitForFunction(()=>{
    const sound=document.getElementById('talera-f5-shared-audio');
    const video=document.querySelector('video.talera-v61-inline-video');
    return sound?.error||sound?.currentTime>.25||document.getElementById('talera-f5-ordinary-sound-hint')||
      (video&&!video.muted&&!video.paused&&!sound?.getAttribute('src'));
   },null,{timeout:8000}).catch(()=>{});
   const audioState=await page.evaluate(()=>{
    const video=document.querySelector('video.talera-v61-inline-video');
    const sound=document.getElementById('talera-f5-shared-audio');
    return {enabled:window.__taleraAudioControls?.isEnabled?.()??null,
     hint:!!document.getElementById('talera-f5-ordinary-sound-hint'),
     sameSource:!!video?.currentSrc&&(video.currentSrc===sound?.currentSrc||video.currentSrc===sound?.getAttribute('src')),
     pictureTime:video?.currentTime??null,soundTime:sound?.currentTime??null,
     paused:sound?.paused??null,muted:sound?.muted??null,volume:sound?.volume??null,
     ready:sound?.readyState??null,error:sound?.error?.code??null,
     decodedAudioBytes:sound?.webkitAudioDecodedByteCount??null};
   });
   console.log('TALERA_LARGE_AAC_PRESENTATION_AUDIO',JSON.stringify({sha256:fixtureSha256(large),...audioState}));
   assert.equal(audioState.enabled,true,'Presenter sound must be enabled for the failure regression');
   const before=await page.locator('video.talera-v61-inline-video').evaluate(video=>({time:video.currentTime,src:video.currentSrc}));
   if(audioState.sameSource){
    // Exercise recovery even if native audio happens to load on this run.
    await page.evaluate(()=>{
     const audio=document.getElementById('talera-f5-shared-audio');
     Object.defineProperty(audio,'error',{configurable:true,value:{code:4}});
     try{audio.dispatchEvent(new Event('error'))}finally{delete audio.error}
    });
   }
   await page.waitForFunction(()=>{
    const video=document.querySelector('video.talera-v61-inline-video');
    const audio=document.getElementById('talera-f5-shared-audio');
    return !!document.getElementById('talera-f5-ordinary-sound-hint')||
      (video&&!video.muted&&!video.paused&&audio?.paused&&!audio.getAttribute('src'));
   },null,{timeout:10000});
   const genuinePolicyHint=await page.locator('#talera-f5-ordinary-sound-hint').count()>0;
   if(genuinePolicyHint)await page.locator('#memoryStoryScroll').tap({timeout:6000});
   console.log('TALERA_NATIVE_AUDIO_ACTIVATION_PATH',JSON.stringify({genuinePolicyHint}));
   await page.waitForFunction(({time,src})=>{
    const video=document.querySelector('video.talera-v61-inline-video');
    const audio=document.getElementById('talera-f5-shared-audio');
    return video?.currentSrc===src&&!video.muted&&!video.paused&&video.currentTime>time+.2&&audio?.paused&&!audio.getAttribute('src');
   },before,{timeout:10000});
   assert.equal(await page.locator('#talera-f5-ordinary-sound-hint').count(),0);
   console.log('TALERA_LARGE_AAC_PRESENTATION_NATIVE_AUDIO_FALLBACK_PASS');

  }
  if(webkit&&process.platform==='linux'&&process.env.TALERA_DIAGNOSE_NATIVE_BYTE_SOURCES==='true'){
   try{console.log('TALERA_EXACT_NATIVE_BYTE_SOURCES',JSON.stringify(await compareNativeByteSources(page,origin,large,nativeGate)))}
   catch(error){console.log('TALERA_EXACT_NATIVE_BYTE_SOURCES_ERROR',JSON.stringify({message:String(error?.message||error).slice(0,200)}))}
  }
  if(!productDecoded){
   largeDecodeFailure='Existing presentation player did not play the saved large original';
   if(webkit){
    console.log('TALERA_SAME_PRESENTATION_ORIGINAL_CONTROL',JSON.stringify(await diagnoseLocalNativeOriginal(page,hashes.key)));
    // Isolate actual native input-file decoding from the IndexedDB gateway.
    // Diagnostic only: a real product failure remains a failed regression.
    await page.evaluate(()=>{const input=document.createElement('input');input.type='file';input.id='talera-ci-raw-video-control';input.hidden=true;document.body.append(input)});
    await page.locator('#talera-ci-raw-video-control').setInputFiles(large);
    console.log('TALERA_RAW_INPUT_VS_STORED_VIDEO_CONTROL',JSON.stringify(await diagnoseLocalNativeOriginal(page,hashes.key,{rawInputId:'talera-ci-raw-video-control',size,expectedChunks:expected,rawFirst:true})));
    console.log('TALERA_FRESH_DOCUMENT_NATIVE_FILE_CONTROL',JSON.stringify({runner:runnerMemoryDiagnostic(),probe:await diagnoseFreshNativeInput(page,origin,large)}));
    // Diagnostic reopening on the same browser account and stored original.
    // The failed initial product playback still fails the regression even
    // if a later document succeeds; no retry can mask that original result.
    await page.goto('about:blank',{waitUntil:'domcontentloaded'});
    const start=performance.now();let reopenMs=null,reopenError=null;
    try{
     await page.goto(origin+'/present?memory='+encodeURIComponent(hashes.storyId),{waitUntil:'domcontentloaded'});
     await page.waitForFunction(id=>window.__taleraLargeNativeTrace?.some(x=>x.event==='playing'&&x.storyId===id&&x.originalBlob&&x.connected&&x.ready>=2&&x.width>0&&x.height>0),hashes.storyId,{timeout:15000});
     reopenMs=performance.now()-start;
    }catch(error){reopenError=error.message.slice(0,160)}
    console.log('TALERA_187500000_REOPEN_PRODUCT_DIAGNOSTIC',JSON.stringify({webkit,reopenMs,reopenError,trace:await page.evaluate(()=>window.__taleraLargeNativeTrace||[]).catch(()=>[])}));
    await diagnoseFreshWebKitProcess(origin,generated,large,nativeGate);
    await diagnoseSameEncodedLargeVideo(page,origin,generated,large);
    await diagnoseAlternateLargeVideo(page,origin,generated,large);
   }
  }
  await page.goto(origin+'/tell',{waitUntil:'domcontentloaded'});
  await assertPosterExitReads();
  await openRestoredDraft();
  await awaitDraft(3);
 }
 // A single actual picker selection with one small photo and one larger
 // video, not two separate imports. The original save and existing group
 // cap remain in force; all prior bytes and identifiers are still checked.
 {
  await choose('original');
  const png=await page.evaluate(async()=>{
   const canvas=document.createElement('canvas');canvas.width=12;canvas.height=12;
   const ctx=canvas.getContext('2d');ctx.fillStyle='#d87d23';ctx.fillRect(0,0,12,12);
   const b=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
   return [...new Uint8Array(await b.arrayBuffer())];
  });
  const photo=Buffer.from(png),padding=Buffer.alloc(10*1024*1024);
  padding.writeUInt32BE(padding.length,0);padding.write('free',4);
  const video=Buffer.concat([bytes,padding]);
  await page.evaluate(()=>{
   window.__taleraBatchTest={values:[],panels:0,visible:false};
   let prior=null;
   new MutationObserver(()=>{
    const panel=document.querySelector('.talera-batch-progress');
    if(panel&&panel!==prior){window.__taleraBatchTest.panels++;prior=panel}
    if(!panel)return;
    const ring=panel.querySelector('[role=progressbar]'),v=ring.getAttribute('aria-valuenow');
    if(v!==null&&Number(v)!==window.__taleraBatchTest.values.at(-1))window.__taleraBatchTest.values.push(Number(v));
    if(panel.getBoundingClientRect().width>100)window.__taleraBatchTest.visible=true;
   }).observe(document.body,{subtree:true,childList:true,attributes:true,characterData:true});
  });
  await page.locator('#taleraV9AddMediaInput').setInputFiles([
   {name:'batch-mixed-photo.png',mimeType:'image/png',buffer:photo},
   {name:'batch-mixed-video.mp4',mimeType:'video/mp4',buffer:video}
  ]);
  await awaitDraft(5);
  await page.locator('.talera-batch-progress').waitFor({state:'detached',timeout:30000});
  const outcome=await page.evaluate(async()=>{
   const d=await window.TaleraMemories.draftReadPayload('talera-v4-work:manifest','talera-v4-work:');
   const files=[];
   for(const [,f] of d.originals.filter(([,f])=>f.name.startsWith('batch-mixed-')))files.push([f.name,Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('')]);
   return {...window.__taleraBatchTest,files};
  });
  assert.equal(outcome.panels,1,'One overlay for the whole selection');
  assert.ok(outcome.visible,'The overlay must be visible');
  assert.equal(outcome.values.at(-1),100);
  assert.ok(outcome.values.some(v=>v>0&&v<99),'Actual intermediate progress required');
  assert.deepEqual(outcome.values,[...outcome.values].sort((a,b)=>a-b));
  assert.deepEqual(Object.fromEntries(outcome.files),{'batch-mixed-photo.png':createHash('sha256').update(photo).digest('hex'),'batch-mixed-video.mp4':createHash('sha256').update(video).digest('hex')});
  console.log('TALERA_BATCH_MIXED_SELECTION_REAL_PROGRESS_PASS',JSON.stringify({webkit,values:outcome.values}));
 }
 // Use the ordinary picker and the existing draft transaction with the same JPEG.
 await choose('original',true);
 const originalJpeg=Buffer.from(fixtureData,'base64');
 const fixtureName='smart-storage-picker.jpg';
 await page.locator('#taleraV9AddMediaInput').setInputFiles({name:fixtureName,mimeType:'image/jpeg',buffer:originalJpeg});
 await awaitDraft(6);
 await page.reload({waitUntil:'domcontentloaded'});
 await openRestoredDraft(true);
 const importedPhoto=await page.evaluate(async ({name,source})=>{
  const d=await window.TaleraMemories.draftReadPayload('talera-v4-work:manifest','talera-v4-work:');
  const [id,file]=d.originals.find(([,value])=>value.name===name)||[];
  if(!file)throw Error('SMART_STORAGE_PICKER_FILE_MISSING');
  const quality=d.catalog.find(group=>group.media.includes(id))?.mediaQualityByDraft?.[id];
  const {matchesMediaSource,fingerprintMediaSource}=await import('/__clean/talera-video-quality.mjs');
  const original=new File([Uint8Array.from(atob(source),char=>char.charCodeAt(0))],name,{type:'image/jpeg'});
  const bitmap=await createImageBitmap(file);
  const dimensions=[bitmap.width,bitmap.height];bitmap.close();
  return {storedBytes:file.size,sourceBytes:original.size,dimensions,compact:Boolean(quality),
   sourceMatch:quality?await matchesMediaSource(original,quality.source):false,
   storedMatch:quality?await matchesMediaSource(file,quality.stored):false,
   originalMatch:!quality&&await matchesMediaSource(file,await fingerprintMediaSource(original))};
 },{name:fixtureName,source:fixtureData});
 assert.deepEqual(importedPhoto.dimensions,[1024,768]);
 if(importedPhoto.compact){
  assert.ok(importedPhoto.storedBytes<importedPhoto.sourceBytes);
  assert.ok(importedPhoto.sourceMatch&&importedPhoto.storedMatch);
 }else{
  assert.ok(webkit,'Chromium must demonstrate real JPEG compression through the picker');
  assert.equal(importedPhoto.storedBytes,importedPhoto.sourceBytes);
  assert.ok(importedPhoto.originalMatch);
 }
 console.log('TALERA_SMART_STORAGE_PHOTO_PICKER_READBACK',JSON.stringify({webkit,...importedPhoto}));
 await choose('original',false,true);
 const after=await page.evaluate(async key=>[...new Uint8Array(await (await window.TaleraMemories.blob(key)).arrayBuffer())],priorPhotoKey);
 assert.deepEqual(after,before,'Previously saved photo changed');
 console.log('TALERA_VIDEO_QUALITY_EXISTING_PHOTO_BYTES_UNCHANGED');
 await assertPosterExitReads();
 assert.equal(largeDecodeFailure,null,largeDecodeFailure||'Large original decode');
}
