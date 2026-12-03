// TALERA Free: repair optional video stills in the existing account-local
// library, without opening the editor, changing a story or rewriting a video.
// The presentation's existing frame renderer keeps exactly its own timing.
export function mountLibraryVideoPosters({store,open,done,encodeInline,decodeInline,dbName,route}){
 if(!/^talera-free-local-[a-f0-9]{32}-v1$/.test(dbName))return;
 const suffix=':phone-v1',limit=1500000;
 const read=(os,key)=>new Promise((resolve,reject)=>{
  const q=os.get(key);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);
 });
 const rows=os=>new Promise((resolve,reject)=>{
  const q=os.getAll();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);
 });
 const isVideo=item=>item?.kind==='video'&&typeof item.key==='string'&&item.key.length>0;
 const owned=row=>row?.source==='pwa-local'&&Array.isArray(row.items);
 const refs=(catalog,key)=>catalog.filter(owned).flatMap(row=>row.items.filter(item=>isVideo(item)&&item.key===key));
 const shape=row=>row?.payloadKey?JSON.stringify([row.key,row.payloadKey,row.metadata]):JSON.stringify([row?.key,row?.blob?.size,row?.blob?.type,row?.blob?.name,row?.blob?.lastModified]);
 const rawBlob=row=>{try{return decodeInline(row)?.blob??null}catch(_){return null}};
 // Optional native work belongs to this visible document lifetime. Abort
 // both tiny JPEG reads and the hidden decoder on navigation/background;
 // a restored document must never restart a queued job from its old epoch.
 let lifetime=new AbortController();
 let pageAway=false;
 const renewLifetime=()=>{if(!pageAway&&document.visibilityState!=='hidden'&&lifetime.signal.aborted)lifetime=new AbortController()};
 // /present and /tell both run optional poster reads. WebKit can
 // invalidate the optional canvas/sidecar Blob in the interval between
 // beforeunload and pagehide. Stop only poster work at the earlier
 // boundary; never pause or release the active original media here.
 if(route==='/present'||route==='/tell'){
  window.addEventListener('beforeunload',()=>lifetime.abort(),{capture:true});
  // A cancelled navigation may leave this same document active.
  window.addEventListener('focus',renewLifetime);
 }
 window.addEventListener('pagehide',()=>{pageAway=true;lifetime.abort()});
 window.addEventListener('pageshow',()=>{pageAway=false;renewLifetime()});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')lifetime.abort();else renewLifetime()});
 const active=signal=>!lifetime.signal.aborted&&!signal?.aborted&&document.visibilityState!=='hidden';
 function readPosterSlice(blob,start,end,signal){
  const pageSignal=lifetime.signal;
  if(!active(signal))return Promise.resolve(null);
  return new Promise(resolve=>{
   let reader,finished=false;
   const finish=value=>{
    if(finished)return;finished=true;
    pageSignal.removeEventListener('abort',cancel);signal?.removeEventListener('abort',cancel);
    if(reader)reader.onload=reader.onerror=reader.onabort=null;
    resolve(value instanceof ArrayBuffer&&!pageSignal.aborted&&!signal?.aborted?new Uint8Array(value):null);
   };
   const cancel=()=>{if(reader&&reader.readyState===1)try{reader.abort()}catch(_){};finish(null)};
   pageSignal.addEventListener('abort',cancel,{once:true});signal?.addEventListener('abort',cancel,{once:true});
   if(pageSignal.aborted||signal?.aborted)return cancel();
   try{
    const part=blob.slice(start,end);
    if(typeof FileReader!=='function'){
     void part.arrayBuffer().then(finish,()=>finish(null));return;
    }
    reader=new FileReader();reader.onload=()=>finish(reader.result);
    reader.onerror=reader.onabort=()=>finish(null);reader.readAsArrayBuffer(part);
   }catch(_){finish(null)}
  });
 }
 // Provenance is inside an ordinary JPEG APP15 segment, not a new row,
 // key, database or change of original-media representation. Legacy readers
 // still decode JPEG normally. A marked image is not exempt from decoding.
 const proof=new TextEncoder().encode('TALERA-FRAME-1'),head=new Uint8Array([255,239,0,proof.length+2,...proof]);
 async function hasProof(blob,signal){
  if(!(blob instanceof Blob)||blob.type!=='image/jpeg'||blob.size<2+head.length)return false;
  const bytes=await readPosterSlice(blob,0,2+head.length,signal);
  return !!bytes&&bytes[0]===255&&bytes[1]===216&&head.every((v,i)=>bytes[i+2]===v);
 }
 async function mark(blob,signal){
  if(!(blob instanceof Blob)||blob.type!=='image/jpeg'||blob.size+head.length>limit)return null;
  // Own the small derived JPEG bytes, rather than retaining slices backed
  // by a canvas/provider Blob that WebKit may invalidate on navigation.
  const bytes=await readPosterSlice(blob,0,blob.size,signal);
  return bytes&&bytes[0]===255&&bytes[1]===216&&active(signal)?new Blob([bytes.subarray(0,2),head,bytes.subarray(2)],{type:'image/jpeg'}):null;
 }
 // A neutral, near-uniform legacy image may be an unpainted canvas OR
 // a legitimate scene. It is only suspicious, not corrupt or disposable.
 // Decode it and independently compare to a proven frame before replacing.
 function inspectPoster(blob,signal){
  if(!(blob instanceof Blob)||!blob.size||!blob.type.startsWith('image/'))return Promise.resolve({state:'bad'});
  if(!active(signal))return Promise.resolve({state:'unknown'});
  const pageSignal=lifetime.signal;
  return new Promise(resolve=>{
   let image,url,timer,finished=false,canvas;
   const cancel=()=>finish({state:'unknown'});
   const finish=value=>{
    if(finished)return;finished=true;clearTimeout(timer);
    signal?.removeEventListener('abort',cancel);pageSignal.removeEventListener('abort',cancel);
    if(image){image.onload=image.onerror=null;image.removeAttribute('src')}
    if(canvas){canvas.width=0;canvas.height=0}
    if(url)URL.revokeObjectURL(url);resolve(value);
   };
   try{
    image=new Image();url=URL.createObjectURL(blob);
    image.onload=async()=>{
     try{
      if(!image.naturalWidth||!image.naturalHeight)return finish({state:'bad'});
      const confirmed=await hasProof(blob,signal);
      if(finished||pageSignal.aborted||!active(signal))return cancel();
      canvas=document.createElement('canvas');canvas.width=16;canvas.height=16;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,16,16);
      const px=ctx.getImageData(0,0,16,16).data,min=[255,255,255],max=[0,0,0];let alpha=true;
      for(let i=0;i<px.length;i+=4){
       if(px[i+3]<250)alpha=false;
       for(let j=0;j<3;j++){min[j]=Math.min(min[j],px[i+j]);max[j]=Math.max(max[j],px[i+j])}
      }
      const neutral=Math.max(...max)-Math.min(...min)<=18;
      const nearBlank=neutral&&(Math.max(...max)<=20||Math.min(...min)>=215);
      const color=min.map((v,i)=>(v+max[i])/2);
      finish({state:!alpha?'suspect':!confirmed&&nearBlank?'suspect':'good',color,confirmed,nearBlank});
     }catch(_){cancel()}
    };
    image.onerror=()=>finish({state:'bad'});
    timer=setTimeout(cancel,3500);signal?.addEventListener('abort',cancel,{once:true});
    pageSignal.addEventListener('abort',cancel,{once:true});image.src=url;
   }catch(_){cancel()}
  });
 }
 store.isUsableVideoPoster=async blob=>(await inspectPoster(blob)).state==='good';
 store.isProvenVideoPoster=async blob=>await hasProof(blob)&&(await inspectPoster(blob)).state==='good';
 // One frame acquisition primitive for editor, background repair and real
 // playback. Do not paint on loadeddata/seeked or a wall-clock guess.
 // A transparent canvas catches a drawImage no-op; true black stays opaque.
 function captureVideoPosterFrame(video,isCurrent,signal){
  const pageSignal=lifetime.signal;
  return new Promise(resolve=>{
   let timer,handle,raf,finished=false,busy=false,canvas;
   const startTime=Number(video?.currentTime)||0;
   const frames=()=>video?.getVideoPlaybackQuality?.().totalVideoFrames||0;
   const startFrames=frames();
   const current=()=>!pageSignal.aborted&&active(signal)&&typeof isCurrent==='function'&&isCurrent()&&video?.isConnected;
   const finish=value=>{
    if(finished)return;finished=true;clearTimeout(timer);
    signal?.removeEventListener('abort',abort);pageSignal.removeEventListener('abort',abort);
    if(handle!==undefined)try{video.cancelVideoFrameCallback?.(handle)}catch(_){}
    if(raf!==undefined)cancelAnimationFrame(raf);
    if(canvas){canvas.width=0;canvas.height=0}
    resolve(value||null);
   };
   const abort=()=>finish(null);
   const schedule=()=>{
    if(finished||busy)return;
    if(!current())return finish(null);
    if(typeof video.requestVideoFrameCallback==='function'){
     try{handle=video.requestVideoFrameCallback(()=>{handle=undefined;void paint()});return}catch(_){}
    }
    // Older engines: require actual decoded-frame progress, rather than
    // a metadata-ready event. No frame evidence means leave the still pending.
    raf=requestAnimationFrame(()=>{raf=undefined;if(frames()>startFrames||video.currentTime>startTime+.025)void paint();else schedule()});
   };
   async function paint(){
    if(finished||busy)return;
    if(!current())return finish(null);
    if(video.readyState<2||video.seeking||!video.videoWidth||!video.videoHeight)return schedule();
    busy=true;
    try{
     const factor=Math.min(1,720/Math.max(video.videoWidth,video.videoHeight));
     canvas=document.createElement('canvas');
     canvas.width=Math.max(1,Math.round(video.videoWidth*factor));canvas.height=Math.max(1,Math.round(video.videoHeight*factor));
     const ctx=canvas.getContext('2d',{willReadFrequently:true});
     ctx.drawImage(video,0,0,canvas.width,canvas.height);
     // No background fill: an unpainted canvas is transparent, not a JPEG.
     const px=ctx.getImageData(0,0,canvas.width,canvas.height).data;
     let opaque=true;for(let i=3;i<px.length;i+=4)if(px[i]<250){opaque=false;break}
     if(!opaque){canvas.width=0;canvas.height=0;canvas=null;busy=false;return schedule()}
     const blob=await new Promise(ok=>canvas.toBlob(ok,'image/jpeg',.78));
     if(finished||!current())return finish(null);
     const confirmed=await mark(blob,signal);
     if(confirmed)return finish(confirmed);
    }catch(_){}
    if(canvas){canvas.width=0;canvas.height=0;canvas=null}
    busy=false;schedule();
   }
   timer=setTimeout(abort,9000);
   signal?.addEventListener('abort',abort,{once:true});
   pageSignal.addEventListener('abort',abort,{once:true});
   schedule();
  });
 }
 store.captureVideoPosterFrame=captureVideoPosterFrame;
 // Serial hidden decoder shared across background Home and draft import.
 // Native visible editor/video-player captures observe their existing element.
 let hiddenTail=Promise.resolve();
 function makePoster(original,signal){
  const pageSignal=lifetime.signal;
  const run=()=>new Promise(resolve=>{
   if(!(original instanceof Blob)||!original.size||pageSignal.aborted||!active(signal))return resolve(null);
   let video,url,finished=false;
   const local=new AbortController();
   const cancel=()=>finish(null);
   const finish=value=>{
    if(finished)return;finished=true;local.abort();signal?.removeEventListener('abort',cancel);pageSignal.removeEventListener('abort',cancel);
    if(video){video.onloadedmetadata=video.onerror=null;try{video.pause();video.removeAttribute('src');video.load()}catch(_){}video.remove()}
    if(url)URL.revokeObjectURL(url);resolve(value||null);
   };
   try{
    video=document.createElement('video');video.muted=true;video.defaultMuted=true;video.playsInline=true;
    video.setAttribute('muted','');video.setAttribute('playsinline','');video.setAttribute('webkit-playsinline','');video.setAttribute('aria-hidden','true');
    video.style.cssText='position:fixed;left:0;top:0;width:96px;height:96px;opacity:.001;pointer-events:none;z-index:-1';
    video.preload='auto';
    video.onloadedmetadata=()=>{if(Number.isFinite(video.duration)&&video.duration>.2){try{video.currentTime=Math.min(.15,video.duration/3)}catch(_){}}
     void video.play().catch(()=>{})};
    video.onerror=cancel;signal?.addEventListener('abort',cancel,{once:true});
    pageSignal.addEventListener('abort',cancel,{once:true});
    url=URL.createObjectURL(original);document.body.appendChild(video);
    // Arm the callback BEFORE assigning/loading the source.
    void captureVideoPosterFrame(video,()=>!finished,local.signal).then(finish,()=>finish(null));
    video.src=url;video.load();
   }catch(_){finish(null)}
  });
  const task=hiddenTail.catch(()=>{}).then(run);hiddenTail=task.catch(()=>{});return task;
 }
 store.makeVideoPoster=makePoster;
 async function snapshot(key,fromCatalog=false){
  const db=await open(),tx=db.transaction(['stories','files'],'readonly'),files=tx.objectStore('files');
  const [catalog,original,poster]=await Promise.all([fromCatalog?null:rows(tx.objectStore('stories')),read(files,key),read(files,key+suffix)]);
  if(!original||(!fromCatalog&&!refs(catalog,key).length))return null;
  return {original,poster,signature:shape(original)};
 }
 // Cache rows may be old plain Blobs or the current chunked inline form.
 // Compare existing bytes before replacing a demonstrably broken sidecar.
 // A concurrent good poster must always win. This only reads tiny stills.
 async function posterBytes(row,signal){
  if(!row)return null;
  const blob=rawBlob(row);
  if(blob instanceof Blob&&blob.size<=limit){const bytes=await readPosterSlice(blob,0,blob.size,signal);if(bytes)return {type:blob.type,bytes}}
  // Unknown/malformed records are not overwritten: fail closed.
  return undefined;
 }
 function samePoster(a,b){
  if(a===null||b===null)return a===b;
  return !!a&&!!b&&a.type===b.type&&a.bytes.length===b.bytes.length&&a.bytes.every((v,i)=>v===b.bytes[i]);
 }
 async function commit(key,still,previous,signal){
  if(!previous||!active(signal)||!(still instanceof Blob)||!still.size||still.size>limit||!still.type.startsWith('image/'))return false;
  if(!await hasProof(still,signal)||(await inspectPoster(still,signal)).state!=='good')return false;
  const before=await posterBytes(previous.poster,signal);
  if(before===undefined||!active(signal))return false;
  const encoded=await encodeInline({key:key+suffix,blob:still});
  const db=await open();
  if(!active(signal))return false;
  const tx=db.transaction(['stories','files'],'readwrite'),finished=done(tx),files=tx.objectStore('files');
  let written=false;
  try{
   const [catalog,original,current]=await Promise.all([rows(tx.objectStore('stories')),read(files,key),read(files,key+suffix)]);
   if(!active(signal)||!original||shape(original)!==previous.signature||!refs(catalog,key).length){await finished;return false}
   // No write against a new record, altered original link or deleted story.
   // Keep the existing DB transaction alive only while comparing bounded
   // legacy/current sidecar bytes. Never hash or load the whole original.
   await new Promise((resolve,reject)=>{
    let settled=false,match=false,problem=null;
    posterBytes(current,signal).then(value=>{match=samePoster(before,value);settled=true},e=>{problem=e;settled=true});
    const pulse=()=>{
     const q=files.getKey(key);
     q.onerror=()=>reject(q.error);
     q.onsuccess=()=>{
      try{
       if(!settled)return pulse();
       if(problem)throw problem;
       if(match&&q.result===key&&active(signal)){files.put(encoded);written=true}
       resolve();
      }catch(e){reject(e)}
     };
    };pulse();
   });
   await finished;
   return written;
  }catch(error){try{tx.abort()}catch(_){};try{await finished}catch(_){};return false}
 }
 // One guarded canonical sidecar writer. Unproven legacy candidates
 // cannot fill an absent cache, and never replace a good existing image.
 async function writeProven(key,still,previous,signal){
  if(!previous||!active(signal))return false;
  const state=await inspectPoster(rawBlob(previous.poster),signal);
  if(state.state==='good')return true;
  if(state.state==='unknown'||!await hasProof(still,signal))return false;
  const next=await inspectPoster(still,signal);
  if(next.state!=='good'||!active(signal))return false;
  // Preserve byte-exact a legitimate neutral legacy image if the independent
  // real source frame has the same neutral color. No destructive "blank" scan.
  if(state.state==='suspect'&&state.nearBlank&&next.nearBlank&&state.color&&next.color&&
     state.color.every((x,i)=>Math.abs(x-next.color[i])<=12)){
   // An independently confirmed monochrome scene is legitimate. Preserve
   // the existing pixels; if JPEG, add only ordinary frame provenance.
   const tagged=await mark(rawBlob(previous.poster),signal);
   return tagged?commit(key,tagged,previous,signal):true;
  }
  return commit(key,still,previous,signal);
 }
 store.cacheVideoPoster=async(key,still,requestSignal)=>{
  // The caller may cancel only its optional poster job; the existing
  // document lifetime and account/canonical sidecar guards still apply.
  const signal=requestSignal||lifetime.signal;
  try{
   if(typeof key!=='string'||!active(signal))return false;
   const previous=await snapshot(key);if(!previous)return false;
   return await writeProven(key,still,previous,signal);
  }catch(_){return false}
 };
 // Observe the existing presentation video only. No seek/pause/start or
 // motor timing change. Caller can retry on a later actual frame if needed.
 if(route==='/present')store.cachePlayingVideoPoster=async(key,video,isCurrent)=>{
  const signal=lifetime.signal;
  try{
   if(typeof key!=='string'||!active(signal)||!isCurrent())return false;
   const previous=await snapshot(key);if(!previous||!active(signal)||!isCurrent())return false;
   const state=await inspectPoster(rawBlob(previous.poster),signal);
   if(state.state==='good')return true;
   if(state.state==='unknown'||!active(signal)||!isCurrent())return false;
   const still=await captureVideoPosterFrame(video,isCurrent,signal);
   return !!still&&await writeProven(key,still,previous,signal);
  }catch(_){return false}
 };
 if(route!=='/mijn-leven')return; // no unrelated Home decoding in player/editor.
 const queue=new Map(),checked=new Set(),failures=new Map();let timer=null,job=null,suspended=document.visibilityState==='hidden';
 // Background repair is the lowest priority. Give the current screen and
 // native input a quiet window, and yield between even cheap healthy-cache
 // inspections. No persistent timer/worker, no dropped repair or new store.
 const quietMs=450,betweenChecksMs=80;
 let quietUntil=0,nextCheckAt=0;
 const deferForInput=()=>{
  quietUntil=Date.now()+quietMs;
  // Existing request/decoder cancellation. An already-issued IDB get may
  // finish, but cannot launch an obsolete native decoder or cache write.
  if(job&&!job.controller.signal.aborted)job.controller.abort();
  // Do not scan a large queue or reset a timer on every pointermove.
  // The scheduled callback rechecks quietUntil before dispatching work.
  if(timer===null&&!job)schedule();
 };
 const enqueue=(catalog,priority=false)=>{
  for(const row of catalog)if(owned(row))for(const item of row.items){
   if(!isVideo(item)||checked.has(item.key)||job?.key===item.key)continue;
   const old=queue.get(item.key);
   if(old){if(priority)old.priority=true;continue}
   const count=failures.get(item.key)||0;
   if(count<3)queue.set(item.key,{item,priority,at:Date.now()+250});
  }
  schedule();
 };
 function schedule(){
  if(suspended||job||!queue.size||!active())return;
  let at=Infinity;for(const entry of queue.values())at=Math.min(at,entry.at);
  if(timer!==null)clearTimeout(timer);
  timer=setTimeout(()=>{timer=null;void next()},Math.max(0,Math.max(at,quietUntil,nextCheckAt)-Date.now()));
 }
 async function next(){
  if(suspended||job||!active()||!queue.size)return;
  const now=Date.now();if(now<quietUntil||now<nextCheckAt)return schedule();
  let ready=null;
  for(const pair of queue)if(pair[1].at<=now&&(!ready||pair[1].priority&&!ready[1].priority)){ready=pair;if(pair[1].priority)break}
  if(!ready)return schedule();
  const [key,entry]=ready,item=entry.item;queue.delete(key);
  const controller=new AbortController();job={key,controller};
  const signal=controller.signal;let complete=false;
  try{
   const previous=await snapshot(key,true);
   if(!previous||!active(signal))return;
   const state=await inspectPoster(rawBlob(previous.poster),signal);
   if(state.state==='good'){complete=true;return}
   if(state.state==='unknown'||!active(signal))return;
   const original=await store.blob(key);
   // A stale legacy size is not a reason to decode a different linked file.
   if(!(original instanceof Blob)||original.size!==item.size||!active(signal))return;
   const still=await makePoster(original,signal);
   if(still&&active(signal))complete=await writeProven(key,still,previous,signal);
  }catch(_){/* cache never blocks the library */}
  finally{
   if(complete){checked.add(key);failures.delete(key)}
   else if(signal.aborted)queue.set(key,{...entry,at:Date.now()+250});
   else{
    const count=(failures.get(key)||0)+1;failures.set(key,count);
    if(count<3)queue.set(key,{...entry,at:Date.now()+[0,700,2200][count]});
   }
   job=null;nextCheckAt=Date.now()+betweenChecksMs;schedule();
  }
 }
 const list=store.list,get=store.get;
 store.list=async(...args)=>{const result=await list(...args);if(Array.isArray(result))enqueue(result);return result};
 store.get=async(...args)=>{const result=await get(...args);if(result)enqueue([result],true);return result};
 const suspend=()=>{suspended=true;if(timer!==null){clearTimeout(timer);timer=null}job?.controller.abort()};
 const resume=()=>{
  const was=suspended;suspended=document.visibilityState==='hidden';
  if(was&&!suspended){
   for(const [key,count] of failures)if(count>=3)failures.delete(key);
   void store.list().catch(()=>{});
  }
  schedule();
 };
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')suspend();else resume()});
 // Observe only; never prevent, consume or delay an actual user event.
 const listen={capture:true,passive:true};
 document.addEventListener('pointerdown',deferForInput,listen);
 document.addEventListener('pointermove',event=>{if(event.buttons||event.pointerType==='touch')deferForInput()},listen);
 for(const name of ['touchstart','touchmove','wheel','scroll','keydown'])document.addEventListener(name,deferForInput,listen);
 window.addEventListener('pagehide',suspend);
 window.addEventListener('pageshow',resume);
}
export function installEditorPosterCycle(html){
 const replaceSection=(start,end,replacement)=>{
  const a=html.indexOf(start),b=html.indexOf(end,a+start.length);
  if(a<0||b<0||html.split(start).length!==2||html.split(end).length!==2)throw Error('TALERA_EDITOR_POSTER_CYCLE_SOURCE_DRIFT');
  html=html.slice(0,a)+replacement+'\n'+html.slice(b);
 };
 replaceSection('async function taleraV61MakeVideoPreview(file){','let activeThumbs=0,activeVideoThumbs=0;',`async function taleraV61MakeVideoPreview(file){
  return mem.makeVideoPoster?mem.makeVideoPoster(file):null;
 }`);
 replaceSection('async function taleraV61KeepVideoPosters(group,row){','async function taleraV61PersistMediaIds(g,persisted){',`async function taleraV61KeepVideoPosters(group,row){
  const items=Array.isArray(row?.items)?row.items:[];
  for(let i=0;i<(group?.media||[]).length;i++){
   const id=group.media[i],item=items[i],file=assets.get(id),poster=previewBlobs.get(id);
   if(item?.kind==='video'&&item.key&&kind(file)==='video'&&poster instanceof Blob&&poster.size)
    await mem.cacheVideoPoster?.(item.key,poster);
  }
 }`);
 return html;
}
export function installLibraryVideoPosters(html,route){
 const matches=[...html.matchAll(/window\.TaleraMemories=\{[^\n;]*localOnly:true\};/g)];
 if(matches.length!==1)throw Error('TALERA_VIDEO_POSTER_LIBRARY_MARKER_DRIFT');
 const marker=matches[0],at=marker.index+marker[0].length;
 const source=mountLibraryVideoPosters.toString();
 if(source.includes('</script>'))throw Error('TALERA_VIDEO_POSTER_UNSAFE_SOURCE');
 const mount='\n('+source+')({store:window.TaleraMemories,open,done,encodeInline:taleraPayload.encodeInline,decodeInline:taleraPayload.decodeInline,dbName:DB_NAME,route:'+JSON.stringify(route)+'});\n';
 const mounted=html.slice(0,at)+mount+html.slice(at);
 return route==='/tell'?installEditorPosterCycle(mounted):mounted;
}
