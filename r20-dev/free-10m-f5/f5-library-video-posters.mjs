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
 const active=signal=>!signal||(!signal.aborted&&document.visibilityState!=='hidden');
 // Timeout means unknown, not a corrupt file: never replace a good still
 // just because a backgrounded or busy iPhone did not decode it in time.
 function inspectPoster(blob,signal){
  if(!(blob instanceof Blob)||!blob.size||!blob.type.startsWith('image/'))return Promise.resolve(false);
  if(!active(signal))return Promise.resolve(null);
  return new Promise(resolve=>{
   let image,url,timer,finished=false;
   const cancel=()=>finish(null);
   const finish=value=>{
    if(finished)return;finished=true;clearTimeout(timer);
    signal?.removeEventListener('abort',cancel);
    if(image){image.onload=image.onerror=null;image.removeAttribute('src')}
    if(url)URL.revokeObjectURL(url);resolve(value);
   };
   try{
    image=new Image();url=URL.createObjectURL(blob);
    image.onload=()=>finish(!!(image.naturalWidth&&image.naturalHeight));
    image.onerror=()=>finish(false);
    timer=setTimeout(cancel,2500);signal?.addEventListener('abort',cancel,{once:true});image.src=url;
   }catch(_){finish(null)}
  });
 }
 async function snapshot(key,fromCatalog=false){
  const db=await open(),tx=db.transaction(['stories','files'],'readonly'),files=tx.objectStore('files');
  const [catalog,original,poster]=await Promise.all([fromCatalog?null:rows(tx.objectStore('stories')),read(files,key),read(files,key+suffix)]);
  if(!original||(!fromCatalog&&!refs(catalog,key).length))return null;
  return {original,poster,signature:shape(original)};
 }
 // Cache rows may be old plain Blobs or the current chunked inline form.
 // Compare existing bytes before replacing a demonstrably broken sidecar.
 // A concurrent good poster must always win. This only reads tiny stills.
 async function posterBytes(row){
  if(!row)return null;
  const blob=rawBlob(row);
  if(blob instanceof Blob&&blob.size<=limit)return {type:blob.type,bytes:new Uint8Array(await blob.arrayBuffer())};
  // Unknown/malformed records are not overwritten: fail closed.
  return undefined;
 }
 function samePoster(a,b){
  if(a===null||b===null)return a===b;
  return !!a&&!!b&&a.type===b.type&&a.bytes.length===b.bytes.length&&a.bytes.every((v,i)=>v===b.bytes[i]);
 }
 async function commit(key,still,previous,signal){
  if(!previous||!active(signal)||!(still instanceof Blob)||!still.size||still.size>limit||!still.type.startsWith('image/'))return false;
  if(await inspectPoster(still,signal)!==true)return false;
  const before=await posterBytes(previous.poster);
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
    posterBytes(current).then(value=>{match=samePoster(before,value);settled=true},e=>{problem=e;settled=true});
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
 // The existing presentation's genuine decoded frame can use this SAME
 // guarded sidecar writer; the presentation motor and all its UI stay intact.
 store.cacheVideoPoster=async(key,still)=>{
  try{
   if(typeof key!=='string'||!active())return false;
   const previous=await snapshot(key);
   if(!previous)return false;
   const state=await inspectPoster(rawBlob(previous.poster));
   if(state===true)return true;
   if(state!==false)return false;
   return await commit(key,still,previous);
  }catch(_){return false}
 };
 if(route!=='/mijn-leven'&&route!=='/tell')return; // Never start a decoder inside either presentation motor.
 // Same first-frame technique as the existing editor/presentation: a real,
 // muted native video frame, downscaled to a small JPEG, not a placeholder.
 // One decoder, local object URL only, cleaned on every exit.
 function capture(original,signal){
  if(!(original instanceof Blob)||!original.size||!active(signal))return Promise.resolve(null);
  return new Promise(resolve=>{
   let video,url,timer,frame,canvas,finished=false,drawing=false;
   const cancel=()=>finish(null);
   const finish=value=>{
    if(finished)return;finished=true;clearTimeout(timer);if(frame)cancelAnimationFrame(frame);
    signal?.removeEventListener('abort',cancel);
    if(video){
     video.onloadedmetadata=video.onloadeddata=video.onseeked=video.oncanplay=video.ontimeupdate=video.onerror=null;
     try{video.pause();video.removeAttribute('src');video.load()}catch(_){}
     video.remove();
    }
    if(canvas){canvas.width=0;canvas.height=0}
    if(url)URL.revokeObjectURL(url);resolve(value||null);
   };
   const draw=()=>{
    if(finished||drawing||!active(signal)||video.readyState<2||video.seeking||!video.videoWidth||!video.videoHeight)return;
    drawing=true;
    video.pause();
    frame=requestAnimationFrame(()=>{
     if(finished||!active(signal))return finish(null);
     try{
      const factor=Math.min(1,720/Math.max(video.videoWidth,video.videoHeight));
      canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(video.videoWidth*factor));canvas.height=Math.max(1,Math.round(video.videoHeight*factor));
      canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
      canvas.toBlob(finish,'image/jpeg',.78);
     }catch(_){finish(null)}
    });
   };
   try{
    video=document.createElement('video');video.muted=true;video.defaultMuted=true;video.playsInline=true;
    video.setAttribute('playsinline','');video.setAttribute('webkit-playsinline','');video.setAttribute('aria-hidden','true');
    video.style.cssText='position:fixed;left:0;top:0;width:96px;height:96px;opacity:.001;pointer-events:none;z-index:-1';
    video.preload='auto';
    video.onloadedmetadata=()=>{
     if(Number.isFinite(video.duration)&&video.duration>.2){try{video.currentTime=Math.min(.15,video.duration/3)}catch(_){}}
     // Safari may reject autoplay. Seek/loadeddata still permit capture.
     void video.play().then(draw,draw);
    };
    video.onloadeddata=video.onseeked=video.oncanplay=video.ontimeupdate=draw;
    video.onerror=cancel;timer=setTimeout(cancel,6500);
    signal.addEventListener('abort',cancel,{once:true});
    url=URL.createObjectURL(original);document.body.appendChild(video);video.src=url;video.load();
   }catch(_){finish(null)}
  });
 }
 // Existing editor: request just the canonical video that is still missing a
 // cover after its native tile has had a chance to decode. Serialize all
 // fallback requests and cancel on navigation/hidden state. No library-wide
 // scan or independent decoder while either presentation motor is active.
 if(route==='/tell'){
  let pending=Promise.resolve(),epoch=0,controller=null;
  const cancel=()=>{epoch++;controller?.abort()};
  const canRepair=()=>document.visibilityState!=='hidden'&&!document.body.classList.contains('talera-v61-inline-recording')&&!document.getElementById('taleraWriterOverlay');
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')cancel()});
  window.addEventListener('pagehide',cancel);
  store.repairVideoPoster=key=>{
   const requestedEpoch=epoch;
   if(typeof key!=='string'||!key||!canRepair())return Promise.resolve(null);
   const work=async()=>{
    if(epoch!==requestedEpoch||!canRepair())return null;
    const task=new AbortController();controller=task;const signal=task.signal;
    const observer=new MutationObserver(()=>{if(!canRepair())task.abort()});
    observer.observe(document.body,{attributes:true,attributeFilter:['class'],childList:true,subtree:true});
    try{
     const previous=await snapshot(key);
     if(!previous||!active(signal))return null;
     const existing=rawBlob(previous.poster),state=await inspectPoster(existing,signal);
     if(state===true)return existing;
     if(state!==false||!active(signal))return null;
     const original=await store.blob(key);
     if(!(original instanceof Blob)||!original.size||!active(signal))return null;
     const still=await capture(original,signal);
     if(!still||!active(signal))return null;
     await commit(key,still,previous,signal);
     const current=await snapshot(key);
     if(!current||current.signature!==previous.signature||!active(signal))return null;
     const cached=rawBlob(current.poster);
     return await inspectPoster(cached,signal)===true?cached:null;
    }catch(_){return null}finally{observer.disconnect();if(controller===task)controller=null}
   };
   const result=pending.then(work,work);
   pending=result.then(()=>{},()=>{});
   return result;
  };
  return;
 }
 const queue=new Map(),checked=new Set();let timer=null,job=null,suspended=document.visibilityState==='hidden';
 const enqueue=catalog=>{
  for(const row of catalog)if(owned(row))for(const item of row.items)
   if(isVideo(item)&&!checked.has(item.key)&&!queue.has(item.key))queue.set(item.key,item);
  schedule();
 };
 function schedule(){
  if(suspended||timer!==null||job||!queue.size||document.visibilityState==='hidden')return;
  timer=setTimeout(()=>{timer=null;void next()},250);
 }
 async function next(){
  if(suspended||job||document.visibilityState==='hidden'||!queue.size)return;
  const key=queue.keys().next().value,item=queue.get(key);queue.delete(key);
  const controller=new AbortController();job=controller;
  const signal=controller.signal;
  try{
   const db=await open(),cached=await read(db.transaction('files','readonly').objectStore('files'),key+suffix);
   const cachedState=await inspectPoster(rawBlob(cached),signal);
   if(cachedState!==false||!active(signal))return;
   const previous=await snapshot(key,true);
   if(!previous||!active(signal))return;
   const state=await inspectPoster(rawBlob(previous.poster),signal);
   if(state!==false||!active(signal))return;
   const original=await store.blob(key);
   if(!(original instanceof Blob)||original.size!==item.size||!active(signal))return;
   const still=await capture(original,signal);
   if(still&&active(signal))await commit(key,still,previous,signal);
  }catch(_){/* optional cache; never block or corrupt the library */}
  finally{
   if(signal.aborted)queue.set(key,item);else checked.add(key);
   job=null;schedule();
  }
 }
 const list=store.list,get=store.get;
 store.list=async(...args)=>{const result=await list(...args);if(Array.isArray(result))enqueue(result);return result};
 store.get=async(...args)=>{const result=await get(...args);if(result)enqueue([result]);return result};
 const suspend=()=>{suspended=true;if(timer!==null){clearTimeout(timer);timer=null}job?.abort()};
 const resume=()=>{suspended=document.visibilityState==='hidden';schedule()};
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')suspend();else resume()});
 window.addEventListener('pagehide',suspend);
 window.addEventListener('pageshow',resume);
}
export function installLibraryVideoPosters(html,route){
 const matches=[...html.matchAll(/window\.TaleraMemories=\{[^\n;]*localOnly:true\};/g)];
 if(matches.length!==1)throw Error('TALERA_VIDEO_POSTER_LIBRARY_MARKER_DRIFT');
 const marker=matches[0],at=marker.index+marker[0].length;
 const source=mountLibraryVideoPosters.toString();
 if(source.includes('</script>'))throw Error('TALERA_VIDEO_POSTER_UNSAFE_SOURCE');
 const mount='\n('+source+')({store:window.TaleraMemories,open,done,encodeInline:taleraPayload.encodeInline,decodeInline:taleraPayload.decodeInline,dbName:DB_NAME,route:'+JSON.stringify(route)+'});\n';
 return html.slice(0,at)+mount+html.slice(at);
}
