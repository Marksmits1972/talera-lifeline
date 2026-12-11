// Performance-only transforms of the existing account-local product. Apply
// after the approved route-specific rewrites; fail closed on source drift.
import assert from 'node:assert/strict';
function replaceOnce(html,before,after,label){
 assert.equal(html.split(before).length,2,'F5_PERFORMANCE_SOURCE_DRIFT:'+label);
 return html.replace(before,()=>after);
}
function range(html,start,end,replacement,label){
 const i=html.indexOf(start),j=html.indexOf(end,i+start.length);
 assert.ok(i>=0&&j>i&&html.indexOf(start,i+start.length)<0,'F5_PERFORMANCE_RANGE_DRIFT:'+label);
 return html.slice(0,i)+replacement+html.slice(j);
}

// Optional fallback/narration cover generation uses the existing hidden
// poster decoder, but must not keep a retired memory's original/decoder
// alive while the next original is selected. This is not playback control.
export function cancelObsoletePresentationPosters(html){
 const start='async function taleraClosedMakeCover(memory,frame,index,urls,prewarm=false){';
 const end=' // Keep up to five first-frame object URLs';
 const i=html.indexOf(start),j=html.indexOf(end,i);
 assert.ok(i>=0&&j>i&&html.indexOf(start,i+start.length)<0,'F5_POSTER_LIFETIME_SOURCE_DRIFT');
 let cover=html.slice(i,j);
 const one=(before,after,label)=>{cover=replaceOnce(cover,before,after,'POSTER_'+label)};
 one(start+"\n  if(!frame||frame.kind!=='video'||frame.url)return;",String.raw`const f5OptionalPosterJobs=new Set();
 function f5CancelObsoletePosterWork(activeId){
   for(const job of f5OptionalPosterJobs){
     if(job.memoryId===activeId)continue;
     f5OptionalPosterJobs.delete(job);job.controller.abort();
   }
 }
 async function taleraClosedMakeCover(memory,frame,index,urls,prewarm=false){
  if(!frame||frame.kind!=='video'||frame.url||document.hidden||!f5CurrentHydration(memory))return;
  const job={memoryId:memory.id,controller:new AbortController()};
  f5OptionalPosterJobs.add(job);
  const signal=job.controller.signal;
  const current=()=>!signal.aborted&&!document.hidden&&f5CurrentHydration(memory);`,'OWNER');
 one('      blob=await store.makeVideoPoster(original);',String.raw`      // IndexedDB get() cannot be canceled once issued. Never start a
      // decoder if the original arrived for an abandoned selection.
      if(!current())return null;
      blob=await store.makeVideoPoster(original,signal);`,'BEFORE_NATIVE');
 one('    if(!src)return;', '    if(!src||!current())return null;', 'BEFORE_LEGACY_NATIVE');
 one('        if(done)return;done=true;clearTimeout(timeout);',String.raw`        if(done)return;done=true;clearTimeout(timeout);
        signal.removeEventListener('abort',cancel);`,'LEGACY_CLEANUP');
 one('      const draw=()=>{',String.raw`      const cancel=()=>finish(null);
      const draw=()=>{
        if(!current())return cancel();`,'LEGACY_DRAW');
 one('      timeout=setTimeout(()=>finish(null),6000);\n      v.src=src;v.load();',String.raw`      timeout=setTimeout(()=>finish(null),6000);
      signal.addEventListener('abort',cancel,{once:true});
      if(!current())return cancel();
      v.src=src;v.load();`,'LEGACY_ABORT');
 one('    if(f5PresentationClosed||!blob?.size||(!loaded.has(memory.id)&&!prewarm))return null;',
     '    if(!current()||!blob?.size||frame.url||(!loaded.has(memory.id)&&!prewarm))return null;','LATE_RESULT');
 one('try{await store.cacheVideoPoster?.(frame.key,blob)}',
     'try{if(current())await store.cacheVideoPoster?.(frame.key,blob,signal)}','SIDE_CAR');
 one('  finally{if(src)URL.revokeObjectURL(src)}',String.raw`  finally{f5OptionalPosterJobs.delete(job);if(src)URL.revokeObjectURL(src)}`,'DONE');
 html=html.slice(0,i)+cover+html.slice(j);
 html=replaceOnce(html,' function activate(memory){\n   if(f5VoiceRead',
     ' function activate(memory){\n   f5CancelObsoletePosterWork(memory?.id??null);\n   if(f5VoiceRead','POSTER_ACTIVE_SELECTION');
 html=replaceOnce(html,'   f5PresentationClosed=true;f5WarmQueue=[];f5VoiceRead=null;',
     '   f5PresentationClosed=true;f5CancelObsoletePosterWork(null);f5WarmQueue=[];f5VoiceRead=null;','POSTER_PAGE_CLOSE');
 html=replaceOnce(html,' runtime.subscribe(activate);\n',String.raw` runtime.subscribe(activate);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){f5CancelObsoletePosterWork(null);f5ClearPreparedOrdinaryOriginal()}});
`,'POSTER_BACKGROUND');
 return html;
}

export function optimizeExistingLocalReads(html,route){
 // In-flight *Blob* sharing, NOT URL sharing: each existing consumer owns
 // and revokes its own URL. The map lives inside the one scoped store and
 // retains neither completed requests nor account-independent data.
 const start='async function displayBlob(key){';
 html=replaceOnce(html,start,String.raw`const f5DisplayReads=new Map();
async function displayBlob(key){
 const id=String(key||'');
 if(f5DisplayReads.has(id))return f5DisplayReads.get(id);
 const task=f5ReadDisplayBlob(id);
 f5DisplayReads.set(id,task);
 try{return await task}finally{if(f5DisplayReads.get(id)===task)f5DisplayReads.delete(id)}
}
function f5ClearDisplayReads(){f5DisplayReads.clear()}
window.addEventListener('pagehide',f5ClearDisplayReads);
async function f5ReadDisplayBlob(key){`,'DISPLAY_IN_FLIGHT');
 // Only account-owned canonical original IDs, never mutable sidecars,
 // draft rows, manifests, or preview-policy requests. The existing
 // mediaUrl() still creates a separate URL for each consumer. This avoids
 // materializing a large original twice when its poster repair and active
 // player start together, without changing the logical library.
 if(route==='/present'){
  const original='async function blob(key){const db=await open();';
  html=replaceOnce(html,original,String.raw`const f5OriginalReads=new Map();
async function blob(key){
 const id=String(key||'');
 if(!/^local-[a-z0-9-]+:(?:[0-9]+|new-[a-z0-9-]+)$/i.test(id))return f5ReadOriginalBlob(id);
 if(f5OriginalReads.has(id))return f5OriginalReads.get(id);
 const task=f5ReadOriginalBlob(id);
 f5OriginalReads.set(id,task);
 try{return await task}finally{if(f5OriginalReads.get(id)===task)f5OriginalReads.delete(id)}
}
window.addEventListener('pagehide',()=>f5OriginalReads.clear(),{once:true});
async function f5ReadOriginalBlob(key){const db=await open();`,'ORIGINAL_MEDIA_IN_FLIGHT');
 }
 if(route!=='/mijn-leven')return html;
 // Only simultaneous catalog reads. No long-lived snapshot; a later refresh
 // (including after editing, restore, logout) always reads the actual store.
 // Each caller receives independent record objects as with separate IDB reads.
 const list='async function list(){var db=await open(),r=await request(db.transaction(\'stories\',\'readonly\').objectStore(\'stories\').getAll());';
 html=replaceOnce(html,list,String.raw`let f5CatalogRead=null;
async function list(){
 // Coalesce only initial synchronous document boot calls. Later requests
 // must see intervening writes even when another read is still in flight.
 if(document.readyState!=='loading')return f5ReadCatalog();
 const task=f5CatalogRead||f5ReadCatalog();
 f5CatalogRead=task;
 try{return structuredClone(await task)}finally{if(f5CatalogRead===task)f5CatalogRead=null}
}
async function f5ReadCatalog(){var db=await open(),r=await request(db.transaction('stories','readonly').objectStore('stories').getAll());`,'CATALOG_IN_FLIGHT');
 return html;
}
export function optimizeExistingHome(html){
 const one=(before,after,label)=>{html=replaceOnce(html,before,after,label)};
 // The approved duplicate gallery is hidden permanently. Do not read media
 // or decode videos merely to fill it; keep existing count and empty state.
 html=range(html,'  const prepared=await Promise.all(own.map(async m=>{','  if(!show.length){',String.raw`  // Hidden duplicate gallery: metadata only, no reads or media decoders.
  const showCount=own.length;
`,'HIDDEN_GALLERY');
 // The old compatibility boot must not clear a newer hero asynchronously.
 one("  if(!show.length){","  if(!showCount){",'EMPTY_COUNT');
 one("  const ownHero=show.find(x=>x.src)||show[0];","  const ownHero=showCount?true:null;",'EMPTY_HOME');
 // Year rail starts from metadata, not an eagerly hydrated copy of the
 // entire library. Existing two visible cards read only their own covers.
 one(` const pic=(m.items||[]).find(f=>f.kind==='photo'||f.kind==='video');
 if(pic?.key&&window.TaleraMemories?.displayUrl){try{o.src=await window.TaleraMemories.displayUrl(pic.key);if(o.src)nodes.push(o.src)}catch(e){}}
 items.push(o);`,` items.push(o);`,'YEAR_METADATA');
 one('const nodes=[];',String.raw`const nodes=[];
let homeClosed=false;
let yearUrls=[],yearThumbQueue=[],yearThumbTimer=null,yearThumbActive=0;
const releaseYearUrls=()=>{for(const url of yearUrls)releaseHomePhoto(url);yearUrls=[]};
const resetYearThumbs=()=>{
 yearThumbQueue=[];
 if(yearThumbTimer!==null)clearTimeout(yearThumbTimer);
 yearThumbTimer=null;
};
function pumpYearThumbs(delay=0){
 if(homeClosed||yearThumbTimer!==null||!yearThumbQueue.length)return;
 yearThumbTimer=setTimeout(()=>{
  yearThumbTimer=null;
  while(yearThumbActive<2&&yearThumbQueue.length){
   const job=yearThumbQueue.shift();
   if(!job.img.isConnected)continue;
   yearThumbActive++;
   void job.run().finally(()=>{yearThumbActive--;pumpYearThumbs()});
  }
 },delay);
}
window.addEventListener('pagehide',()=>{homeClosed=true;homePhotoRequest++;resetYearThumbs();releaseYearUrls()},{once:true});
`,'YEAR_LIFETIME');
 one(' preview.replaceChildren();',' preview.replaceChildren();resetYearThumbs();releaseYearUrls();','YEAR_RELEASE');
 one(` if(m.src){const img=document.createElement('img');img.src=m.src;img.alt='';img.loading='lazy';a.appendChild(img)}`,String.raw` const first=m.record?.items?.find(f=>f.kind==='photo'||f.kind==='video');
 if(m.src||first){
  const img=document.createElement('img');img.alt='';img.loading='lazy';a.appendChild(img);
  if(m.src)img.src=m.src;
  else{
   const requestYear=current;
   yearThumbQueue.push({img,run:async()=>{
    try{
     const src=first.kind==='video'?await window.TaleraMemories.blob(first.key+':phone-v1').then(b=>b instanceof Blob&&b.size?URL.createObjectURL(b):null):await window.TaleraMemories.displayUrl(first.key);
     if(!src){img.remove();return}
     if(homeClosed||current!==requestYear||!a.isConnected){releaseHomePhoto(src);return}
     yearUrls.push(src);img.src=src;
    }catch{img.remove()}
   }});
   pumpYearThumbs(moveHero?0:65);
  }
 }`,'VISIBLE_YEAR_CARDS');
 // One representative per decade; choose from the same approved first-frame
 // eligible records before reading. If unreadable, retain a text-only card
 // rather than displaying a different story's cover or changing its link.
 one(` let image='';
 const photo=window.__taleraFirstHomePhoto(m);
 if(photo&&window.TaleraMemories?.displayUrl){
 try{image=await window.TaleraMemories.displayUrl(photo.key)||'';if(image)window.addEventListener('pagehide',()=>URL.revokeObjectURL(image),{once:true})}catch(e){}
 }
 entries.push({year,image,demo:false,id:m.id});`,` const photo=window.__taleraFirstHomePhoto(m);
 entries.push({year,image:'',key:photo?.key,demo:false,id:m.id});`,'DECADE_METADATA');
 one(' const candidates=memories.filter(m=>m.image);',' const candidates=memories.filter(m=>m.image||m.key);','DECADE_COVER_CHOICE');
 one(` if(representative){const img=new Image();img.src=representative.image;img.alt='';img.loading='lazy';button.appendChild(img)}`,String.raw` if(representative){
  const img=new Image();img.alt='';img.loading='lazy';button.appendChild(img);
  if(representative.image)img.src=representative.image;
  else void (async()=>{
   await Promise.resolve();
   const options=[representative,...candidates.filter(m=>m!==representative)];
   for(const option of options){
    if(decadeClosed||!button.isConnected)return;
    try{
     const url=option.image||await window.TaleraMemories.displayUrl(option.key);
     if(!url)continue;
     if(decadeClosed||!button.isConnected){if(url.startsWith('blob:'))URL.revokeObjectURL(url);return}
     if(url.startsWith('blob:'))decadeUrls.push(url);
     img.src=url;return;
    }catch{}
   }
   img.remove();
  })();
 }`,'DECADE_SINGLE_COVER');
 one('async function populate(){',String.raw`let decadeClosed=false;const decadeUrls=[];
window.addEventListener('pagehide',()=>{decadeClosed=true;for(const url of decadeUrls)URL.revokeObjectURL(url);decadeUrls.length=0},{once:true});
async function populate(){`,'DECADE_LIFETIME');
 // Topic grid and overlay own their own image nodes. A closed overlay must
 // release only its detached URLs, never the still-visible topic grid.
 one('let rows=[],urls=[],active=null,lastFocused=null;',String.raw`let rows=[],urls=[],active=null,lastFocused=null,homeTopicClosed=false;
const pendingTopicThumbs=[],watchedTopicThumbs=new Map();
let topicThumbActive=0,topicThumbTimer=null;
function pumpTopicThumbs(){
 if(homeTopicClosed||topicThumbTimer!==null)return;
 topicThumbTimer=setTimeout(()=>{
  topicThumbTimer=null;
  while(topicThumbActive<2&&pendingTopicThumbs.length){
   const job=pendingTopicThumbs.shift();
   if(!job.img.isConnected)continue;
   topicThumbActive++;
   void job.run().finally(()=>{topicThumbActive--;pumpTopicThumbs()});
  }
 },0);
}
function queueTopicThumb(img,run,lazy){
 if(homeTopicClosed)return;
 if(lazy&&topicThumbObserver){
  watchedTopicThumbs.set(img,run);topicThumbObserver.observe(img);
 }else{
  pendingTopicThumbs.push({img,run});pumpTopicThumbs();
 }
}
const topicThumbObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
 for(const entry of entries){
  if(!entry.isIntersecting)continue;
  const img=entry.target,run=watchedTopicThumbs.get(img);
  topicThumbObserver.unobserve(img);watchedTopicThumbs.delete(img);
  if(run&&img.isConnected&&!homeTopicClosed){pendingTopicThumbs.push({img,run});pumpTopicThumbs()}
 }
},{root:sheet,rootMargin:'100px'}):null;
window.addEventListener('pagehide',()=>{
 homeTopicClosed=true;topicThumbObserver?.disconnect();watchedTopicThumbs.clear();
 pendingTopicThumbs.length=0;
 if(topicThumbTimer!==null)clearTimeout(topicThumbTimer);
 escapeUrls()
},{once:true});`,'TOPIC_LIFETIME');
 one('const escapeUrls=()=>{urls.forEach(x=>URL.revokeObjectURL(x));urls=[];};',String.raw`const escapeUrls=()=>{
 const keep=[];
 for(const entry of urls){
  if(homeTopicClosed||!entry.img.isConnected)URL.revokeObjectURL(entry.url);
  else keep.push(entry);
 }
 urls=keep;
 for(const img of watchedTopicThumbs.keys())if(!img.isConnected){topicThumbObserver?.unobserve(img);watchedTopicThumbs.delete(img)}
 for(let i=pendingTopicThumbs.length-1;i>=0;i--)if(!pendingTopicThumbs[i].img.isConnected)pendingTopicThumbs.splice(i,1);
};`,'TOPIC_URL_OWNERS');
 one(` store.displayUrl(item.key).then(u=>{
   if(!u)return;
   if(panel.hidden&&!container.closest('#demoCards')){URL.revokeObjectURL(u);return;}
   urls.push(u);img.src=u;
 }).catch(()=>{img.remove();});`,String.raw` queueTopicThumb(img,async()=>{
  try{
   const u=await store.displayUrl(item.key);
   if(!u)return;
   if(!img.isConnected||homeTopicClosed||(panel.hidden&&!container.closest('#demoCards'))){URL.revokeObjectURL(u);return;}
   urls.push({url:u,img});img.src=u;
  }catch{img.remove()}
 },container.classList.contains('talera-topic-thumb'));`,'TOPIC_VISIBLE_READS');
 one(" sheet.replaceChildren();\n const head=text('div','talera-topic-panel-head')"," sheet.replaceChildren();escapeUrls();\n const head=text('div','talera-topic-panel-head')",'TOPIC_PANEL_RELEASE');
 return html;
}
export function optimizeExistingPresentation(html){
 const one=(before,after,label)=>{html=replaceOnce(html,before,after,label)};
 // Keep the existing media pipeline. Separate first-cover I/O from full
 // hydration; background readers never ask for an original video decode.
 one('const map=new Map(),loaded=new Map(),pending=new Map();',String.raw`const map=new Map(),loaded=new Map(),pending=new Map();
 let f5PresentationClosed=false;
 const f5WarmReads=new Map();
 let f5WarmQueue=[],f5WarmTimer=null,f5WarmBusy=false;
 // Hydrate the active story only. Abort obsolete I/O between reads; retain
 // the first-cover URL because the existing timeline may still paint it.
 const f5RecentFrames=new Map();
 const f5RetainedLimit=18; // bounded inactive cover/frame records, not a data limit.
 let f5TrimTimer=null,f5WantedCovers=new Set();
 function f5TouchFrames(memory){
   if(!memory?._taleraLocal||memory._taleraReceived)return;
   f5RecentFrames.delete(memory.id);f5RecentFrames.set(memory.id,memory);
   if(f5RecentFrames.size>f5RetainedLimit)f5ScheduleTrim();
 }
 function f5ScheduleTrim(){
   if(f5PresentationClosed||f5TrimTimer!==null)return;
   f5TrimTimer=setTimeout(()=>{
    f5TrimTimer=null;
    if(f5PresentationClosed)return;
    if(runtime.isMoving()||window.__taleraBandRolling){f5ScheduleTrim();return}
    f5TrimRetainedFrames();
   },450);
 }
 function f5TrimRetainedFrames(){
   const active=runtime.currentMemory()?.id;
   const attached=[];
   for(const el of document.querySelectorAll('[src], [poster], [style*="blob:"]')){
    for(const value of [el.src,el.currentSrc,el.poster,el.getAttribute('src'),el.getAttribute('style')])
     if(typeof value==='string'&&value.includes('blob:'))attached.push(value);
   }
   for(const [id,memory] of f5RecentFrames){
    if(f5RecentFrames.size<=f5RetainedLimit)break;
    if(id===active||f5WantedCovers.has(id)||pending.has(id)||
       f5WarmReads.has(id+':still')||f5WarmReads.has(id+':decode'))continue;
    const warm=memory._taleraFirstWarm?.url;
    const urls=[...new Set([...(loaded.get(id)||[]),warm].filter(u=>u&&u.startsWith('blob:')))];
    // A previous frame/overlay may still be connected; never revoke it
    // simply because the timeline now reports a different memory.
    if(urls.some(url=>attached.some(value=>value.includes(url))))continue;
    if(!urls.length){f5RecentFrames.delete(id);continue}
    for(const url of urls)URL.revokeObjectURL(url);
    loaded.delete(id);f5RecentFrames.delete(id);
    memory._taleraFirstWarm=null;
    memory.photos=[];memory._zeroFrames=[];memory._taleraFrames=[];
    memory._photoIndex=0;memory._photoLoading=true;
    memory.image=memory._zeroItems?.find(x=>x.kind==='photo'||x.kind==='video')?.kind==='video'?videoPoster:placeholder;
    memory.previewImage=memory.thumbnail=memory.image;
   }
 }
 // Start the selected ordinary first video's original read while the
 // remaining frame covers are assembled. Never start a hidden decoder,
 // read ahead for other stories, or bypass the ordered-frame gate.
 let f5PreparedOrdinaryOriginal=null,f5OrdinaryOriginalBusy=false;
 function f5ClearPreparedOrdinaryOriginal(activeId=null){
   if(f5PreparedOrdinaryOriginal?.id!==activeId)f5PreparedOrdinaryOriginal=null;
 }
 function f5PrepareOrdinaryOriginal(memory){
   const items=memory._zeroItems||[],visual=items.filter(x=>x.kind==='photo'||x.kind==='video');
   if(memory._taleraReceived||visual.length<2||visual[0].kind!=='video'||!visual[0].key||
      items.some(x=>x.kind==='audio')||!f5CurrentHydration(memory)||document.hidden||window.__taleraSharePauseActive)return;
   const key=visual[0].key;
   if(f5OrdinaryOriginalBusy||f5PreparedOrdinaryOriginal?.id===memory.id&&f5PreparedOrdinaryOriginal.key===key)return;
   const entry={id:memory.id,key,result:null};
   f5PreparedOrdinaryOriginal=entry;f5OrdinaryOriginalBusy=true;
   entry.result=(async()=>{
     try{return await presentationLibrary.blob(key)}
     catch{return null}
     finally{f5OrdinaryOriginalBusy=false}
   })();
 }
 async function f5ReadPreparedOrdinaryOriginal(memory,key){
   const entry=f5PreparedOrdinaryOriginal;
   if(entry?.id===memory.id&&entry.key===key){
     f5PreparedOrdinaryOriginal=null;
     const original=await entry.result;
     if(original instanceof Blob&&original.size)return original;
     // A failed speculative read must not replace the existing real read.
     if(!f5CurrentHydration(memory)||document.hidden||window.__taleraSharePauseActive)return null;
   }
   return presentationLibrary.blob(key);
 }
 let f5VoiceRead=null,f5VoiceBusy=false;
 function f5CurrentHydration(memory){
   return !f5PresentationClosed&&(memory._taleraReceived||runtime.currentMemory()?.id===memory.id);
 }
 function f5DiscardHydration(memory,urls,extra){
   const keep=f5PresentationClosed?null:memory._taleraFirstWarm?.url;
   for(const url of new Set([...urls,extra]))if(url&&url!==keep)URL.revokeObjectURL(url);
 }
 function f5PrepareVoice(memory){
   const key=memory._zeroItems?.find(item=>item.kind==='audio')?.key;
   if(!key||memory._taleraReceived||!f5CurrentHydration(memory))return;
   if(f5VoiceBusy||f5VoiceRead?.id===memory.id&&f5VoiceRead.key===key)return;
   f5VoiceBusy=true;
   const result=Promise.resolve().then(()=>presentationLibrary.blob(key)).then(blob=>({blob}),error=>({error})).finally(()=>{f5VoiceBusy=false});
   f5VoiceRead={id:memory.id,key,result};
 }
 async function f5ReadActiveVoice(memory,key){
   const read=f5VoiceRead;
   if(read?.id!==memory.id||read.key!==key)return presentationLibrary.blob(key);
   f5VoiceRead=null;
   const value=await read.result;
   if(value.error)throw value.error;
   return value.blob;
 }
`,'LIFETIME');
 one("if(!blob?.size||(!loaded.has(memory.id)&&!prewarm))return null;",
     "if(f5PresentationClosed||!blob?.size||(!loaded.has(memory.id)&&!prewarm))return null;",'LATE_VIDEO_COVER');
 // Keep source-identical original decoder call for explicit on-demand
 // requests, while coalescing identical policy requests per story.
 one('async function warmFirstPhoto(memory,decodeMissingVideo=true){',String.raw`async function warmFirstPhoto(memory,decodeMissingVideo=true){
   if(f5PresentationClosed||!memory?._taleraLocal||memory._taleraFirstWarm)return;
   const key=memory.id+':'+(decodeMissingVideo?'decode':'still');
   if(f5WarmReads.has(key))return f5WarmReads.get(key);
   const task=f5ReadFirstPhoto(memory,decodeMissingVideo);
   f5WarmReads.set(key,task);
   try{return await task}finally{if(f5WarmReads.get(key)===task)f5WarmReads.delete(key)}
 }
 async function f5ReadFirstPhoto(memory,decodeMissingVideo){`,'WARM_SINGLE_FLIGHT');
 one('   if(!url)return;\n   memory._taleraFirstWarm=',String.raw`   if(!url)return;
   if(f5PresentationClosed){URL.revokeObjectURL(url);return}
   memory._taleraFirstWarm=`,'LATE_WARM_RESULT');
 one('   memory.previewImage=url;\n }','   memory.previewImage=url;\n   f5TouchFrames(memory);\n }','TOUCH_WARM_COVER');
 // The wheel produces a new desired set, not an ever-growing queue of old
 // positions. At most one optional read in flight and two queued covers.
 html=range(html,' const warmCoverPending=new Set();',' async function hydrate(memory){',String.raw` window.__taleraAdoptPlayedCover=async(memory,key,index)=>{
   if(f5PresentationClosed||memory._taleraReceived||runtime.currentMemory()?.id!==memory.id)return;
   const frame=memory._zeroFrames?.[index],urls=loaded.get(memory.id);
   if(!frame||frame.key!==key||frame.url||!urls)return;
   try{
    const b=await presentationLibrary.blob(key+':phone-v1');
    if(f5PresentationClosed||runtime.currentMemory()?.id!==memory.id||loaded.get(memory.id)!==urls||
       frame.url||!(b instanceof Blob)||!b.size||!b.type.startsWith('image/'))return;
    const url=URL.createObjectURL(b);urls.push(url);frame.url=url;
    if(Array.isArray(memory.photos))memory.photos[index]=url;
    if(index===0){memory.thumbnail=memory.previewImage=url}
    if(memory._photoIndex===index)memory.image=url;
    f5TouchFrames(memory);
   }catch{}
 };
 window.__taleraTryMissingPosterAfterFailure=(memory,index)=>{
   if(f5PresentationClosed||memory._taleraReceived||runtime.currentMemory()?.id!==memory.id)return;
   const frame=memory._zeroFrames?.[index],urls=loaded.get(memory.id);
   if(frame?.kind==='video'&&!frame.url&&urls)
    void taleraClosedMakeCover(memory,frame,index,urls);
 };
 function f5ScheduleWarm(){
   if(f5PresentationClosed||f5WarmBusy||f5WarmTimer!==null||!f5WarmQueue.length)return;
   f5WarmTimer=setTimeout(async()=>{
    f5WarmTimer=null;
    if(f5PresentationClosed)return;
    const memory=f5WarmQueue.shift();
    if(!memory)return;
    f5WarmBusy=true;
    try{if(!memory._taleraFirstWarm&&!loaded.has(memory.id))await warmFirstPhoto(memory,false)}
    finally{f5WarmBusy=false;f5ScheduleWarm()}
   },50);
 }
 window.__taleraPrewarmLocalCovers=memories=>{
   if(f5PresentationClosed)return;
   f5WantedCovers=new Set(memories.filter(Boolean).map(m=>m.id));
   f5WarmQueue=memories.filter(m=>m?._taleraLocal&&!m._taleraFirstWarm&&!loaded.has(m.id)&&!pending.has(m.id)).slice(0,2);
   f5ScheduleWarm();
 };
`,'BOUNDED_WHEEL');
 one('      if(mem._taleraLocal&&mem._photoLoading)window.__taleraPrewarmLocalCover?.(mem);','      // Only the approaching pair is scheduled below.','STRIP_NO_WIDE_READS');
 one('    // Exactly one real PHOTO on either side is decoded ahead of a swipe.',String.raw`    window.__taleraPrewarmLocalCovers?.([items[c+1],items[c-1]]);
    // Exactly one real PHOTO on either side is decoded ahead of a swipe.`,'STRIP_REPLACE_QUEUE');
 one('   if(!memory||!memory._taleraLocal)return;\n   if(loaded.has(memory.id)||pending.has(memory.id))','   if(f5PresentationClosed||!memory||!memory._taleraLocal)return;\n   if(loaded.has(memory.id)||pending.has(memory.id))','HYDRATE_LIFETIME');
 one("       for(const item of memory._zeroItems.filter(x=>x.kind!=='audio')){",String.raw`       // Join any first-cover read already started by the wheel. No duplicate
       // first thumbnail request; the remaining frames use the old order.
       await warmFirstPhoto(memory,false);
       if(!f5CurrentHydration(memory))return;
       if(runtime.currentMemory()?.id===memory.id&&memory._taleraFirstWarm)runtime.settlePhoto(memory);
       f5PrepareVoice(memory);
       f5PrepareOrdinaryOriginal(memory);
       for(const item of memory._zeroItems.filter(x=>x.kind!=='audio')){
         if(!f5CurrentHydration(memory)){f5DiscardHydration(memory,urls);return}`,'HYDRATE_JOIN');
 one('       loaded.set(memory.id,urls);','       loaded.set(memory.id,urls);f5TouchFrames(memory);','TOUCH_HYDRATED_FRAME');
 one("       if(frames[0]?.kind==='video'&&!frames[0].url)\n         void taleraClosedMakeCover(memory,frames[0],0,urls);",String.raw`       if(frames[0]?.kind==='video'&&!frames[0].url){
         // An ordinary owner video already starts its original native
         // decoder. Its existing confirmed-frame repair supplies the
         // poster; never launch a competing hidden 4K decoder here.
         if(memory._taleraReceived||memory._zeroItems.some(x=>x.kind==='audio'))
           void taleraClosedMakeCover(memory,frames[0],0,urls);
       }`,'ACTIVE_VIDEO_BEFORE_POSTER');
 one("void cache(key,video,valid).then(ok=>{posterDone=ok===true}", "void cache(key,video,valid).then(ok=>{posterDone=ok===true;if(posterDone&&valid())window.__taleraAdoptPlayedCover?.(memory,key,index)}",'ADOPT_REPAIRED_COVER');
 one("          else closeOrdinaryVideo();\n        };","          else {closeOrdinaryVideo();window.__taleraTryMissingPosterAfterFailure?.(memory,index)}\n        };",'OPTIONAL_POSTER_AFTER_ERROR');

 // The exact native WebKit player can fail before its first frame even
 // when every original byte and its backup are correct. Retry only that
 // startup, once, on the SAME attached element and SAME original Blob.
 // No seek/restart after a decoded frame, no second decoder or storage read.
 one('  function closeOrdinaryVideo(keepElement=false){',String.raw`  let f5OrdinaryStartupCancel=null;
  // Direct-entry anti-flash may reveal the genuine active decoded original
  // even when its optional cover does not exist yet. Never accept a hidden
  // poster decoder, old owner/frame, revoked source or received/narrated item.
  window.__taleraF5DirectOrdinaryFrameReady=memory=>{
    const frame=memory?._zeroFrames?.[memory._photoIndex],video=ordinaryVideo;
    return Boolean(memory?._taleraLocal&&!memory._taleraReceived&&ordinaryMemory(memory)&&
      !window.__taleraSharePauseActive&&runtime.currentMemory()?.id===memory.id&&
      ordinaryVideoOwner===memory.id&&frame?.kind==='video'&&frame.key===ordinaryVideoKey&&
      video?.isConnected&&video.parentElement===document.getElementById('photoStage')&&
      video.style.display!=='none'&&ordinaryVideoUrl?.startsWith('blob:')&&
      video.currentSrc===ordinaryVideoUrl&&!video.error&&!video.ended&&
      video.readyState>=2&&video.videoWidth>0&&video.videoHeight>0);
  };
  function f5OrdinaryStartupRetry({current,hasFrame,retry,fallback,releaseOriginal}){
    let timer=null,attempt=0,decoded=false,closed=false;
    function clear(){if(timer!==null){clearTimeout(timer);timer=null}}
    function cancel(){closed=true;clear();releaseOriginal()}
    function ready(){
      if(closed||!current()||!hasFrame())return false;
      decoded=true;clear();releaseOriginal();return true;
    }
    function arm(){
      clear();if(closed||decoded||ready()||!current())return;
      timer=setTimeout(()=>{timer=null;if(!ready())failed()},7000);
    }
    function failed(){
      if(closed||!current())return;
      if(decoded||ready()||attempt>=1){cancel();fallback();return}
      clear();attempt++;
      try{retry();arm()}catch(e){cancel();fallback()}
    }
    return {arm,ready,failed,cancel,active:()=>!closed&&current(),attempt:()=>attempt};
  }
  function closeOrdinaryVideo(keepElement=false){
    if(f5OrdinaryStartupCancel){f5OrdinaryStartupCancel();f5OrdinaryStartupCancel=null}
`,'RECOVER_ONLY_BEFORE_FIRST_FRAME');
 // Only when the ordinary element is permanently abandoned, reset the
 // native source before the existing URL revocation. Retained elements
 // keep the same Safari playback gesture/session path.
 one('else {ordinaryVideo.remove();ordinaryVideo=null}',
     'else {try{ordinaryVideo.load()}catch(e){}ordinaryVideo.remove();ordinaryVideo=null}','RELEASE_ABANDONED_NATIVE_PLAYER');
 one('ordinaryVideo.onplaying=ordinaryVideo.ontimeupdate=null;',
     'ordinaryVideo.onplaying=ordinaryVideo.ontimeupdate=ordinaryVideo.onloadeddata=null;','CLEAR_STARTUP_HANDLER');
 one('const original=memory._taleraReceived?await window.__taleraReceivedPresentationLibrary?.blob?.(key):await window.TaleraLibrary?.blob?.(key);',
     'let original=memory._taleraReceived?await window.__taleraReceivedPresentationLibrary?.blob?.(key):await (window.__taleraF5ReadPreparedOrdinaryOriginal?window.__taleraF5ReadPreparedOrdinaryOriginal(memory,key):window.TaleraLibrary?.blob?.(key));','REUSE_ORIGINAL_BLOB_ONLY');
 one('if(!valid()||!video.paused||video.ended||playPending)return;',
     'if(!startup.active()||!video.paused||video.ended||playPending)return;','NO_RESTART_AFTER_CANCEL');
 one('          playPending=true;\n          Promise.resolve(video.play()).then(()=>{\n            if(valid())startSound();\n          }).catch(error=>{\n            if(!valid())return;\n            if(error?.name===\'NotSupportedError\'){fail();return}',String.raw`          playPending=true;
          const attempt=startup.attempt();
          const same=()=>startup.active()&&attempt===startup.attempt();
          Promise.resolve(video.play()).then(()=>{
            if(same()){startup.ready();startSound()}
          }).catch(error=>{
            if(!same())return;
            if(error?.name==='NotSupportedError'){startup.failed();return}`,'GUARD_OLD_PLAY_PROMISE');
 one('          }).finally(()=>{playPending=false});','          }).finally(()=>{if(same())playPending=false});','GUARD_OLD_PLAY_FINALLY');
 one('        video.onplaying=()=>{syncSound();settleVideoBridge();requestPoster()};',
     '        video.onplaying=()=>{startup.ready();syncSound();settleVideoBridge();requestPoster()};','CONFIRMED_NATIVE_FRAME');
 one('        video.onerror=fail;\n        video.src=url;start();',String.raw`        const startup=f5OrdinaryStartupRetry({
          current:()=>valid()&&!window.__taleraSharePauseActive,
          hasFrame:()=>video.readyState>=2&&video.videoWidth>0||video.currentTime>0||startedSound,
          releaseOriginal:()=>{original=null},fallback:fail,
          retry:()=>{
            // No decoded picture/audio clock has started. Keep the existing
            // poster and native element, abort only the old failed resource.
            if(!original)throw Error('Original startup source unavailable');
            video.onerror=video.onloadedmetadata=video.onloadeddata=null;
            video.pause();video.removeAttribute('src');video.load();
            const previous=url;url=null;ordinaryVideoUrl=null;
            if(previous)URL.revokeObjectURL(previous);
            url=URL.createObjectURL(original);ordinaryVideoUrl=url;
            playPending=false;
            video.onerror=onNativeError;video.onloadedmetadata=start;video.onloadeddata=startup.ready;
            // Recovery must not repeat the stalled play-while-selecting
            // sequence. The same native element first selects and reads
            // metadata; its existing onloadedmetadata handler starts play.
            // Healthy starts remain unchanged, and this attempt is bounded.
            video.src=url;video.load();
          }
        });
        // A queued error from the aborted resource may arrive after load()
        // reset MediaError. Do not consume the new attempt for that event.
        const onNativeError=()=>{if(video.error)startup.failed()};
        f5OrdinaryStartupCancel=startup.cancel;
        video.onloadeddata=startup.ready;video.onerror=onNativeError;
        video.src=url;start();startup.arm();`,'BOUNDED_RETRY_SAME_ELEMENT');

 one('         if(url)urls.push(url);\n         frames.push',String.raw`         if(!f5CurrentHydration(memory)){f5DiscardHydration(memory,urls,url);return}
         if(url)urls.push(url);
         frames.push`,'HYDRATE_ABORT');
 // Register verified metadata before image reads, even the selected cover.
 // Draw selected immediately before waiting for full hydration; existing
 // activate() still gates player start on complete ordered frames/cues.
 one("       urls.forEach(url=>URL.revokeObjectURL(url));\n       memory._photoLoading=false;",String.raw`       f5DiscardHydration(memory,urls);
       if(!f5CurrentHydration(memory))return;
       f5ClearPreparedOrdinaryOriginal();
       memory._photoLoading=false;`,'HYDRATE_ERROR');
 one('   // Prepare all five REAL nearby photos and already-cached video stills.','   // Read the selected cover only; the wheel schedules adjacent covers later.','BOOT_COMMENT');
 one('   await Promise.all(near.map(m=>warmFirstPhoto(m,false)));',String.raw`   if(f5PresentationClosed)return;
   // Register verified metadata before any cover I/O. Active hydration
   // below owns the first read; a slow image never gates registration.`,'SELECTED_FIRST');
 one('     await hydrate(selected);\n     runtime.setCenter(selected.ms);\n     runtime.writeMemory(selected);\n     runtime.draw();\n     activate(selected);',String.raw`     runtime.setCenter(selected.ms);
     runtime.writeMemory(selected);
     runtime.draw();
     window.__taleraPrewarmLocalCovers(near.filter(m=>m!==selected));
     await hydrate(selected);
     if(!f5PresentationClosed&&runtime.currentMemory()?.id===selected.id)activate(selected);`,'FIRST_VISIBLE_BEFORE_REST');
 one('window.__taleraFreePauseForShare=active=>{\n window.__taleraSharePauseActive=Boolean(active);\n if(!active)return;',String.raw`window.__taleraF5ReadPreparedOrdinaryOriginal=f5ReadPreparedOrdinaryOriginal;
window.__taleraFreePauseForShare=active=>{
 window.__taleraSharePauseActive=Boolean(active);
 if(!active)return;
 f5ClearPreparedOrdinaryOriginal();`,'ORDINARY_ORIGINAL_SHARE_PAUSE');
 one('const blob=await presentationLibrary.blob(voice.key);','const blob=await f5ReadActiveVoice(memory,voice.key);','ACTIVE_VOICE_READ');
 one(' function activate(memory){\n   if(window.__taleraSharePauseActive)return;',String.raw` function activate(memory){
   if(f5VoiceRead&&f5VoiceRead.id!==memory?.id)f5VoiceRead=null;
   f5ClearPreparedOrdinaryOriginal(memory?.id??null);
   if(memory&&((loaded.get(memory.id)||[]).length||memory._taleraFirstWarm))f5TouchFrames(memory);
   if(f5PresentationClosed||window.__taleraSharePauseActive)return;`,'ACTIVATE_CLOSED');
 // Install the lifetime guard before the very first asynchronous catalog I/O,
 // not after boot. Existing cleanup of players/media still executes below.
 one(' runtime.subscribe(activate);\n try{',String.raw` runtime.subscribe(activate);
 window.addEventListener('pagehide',()=>{
   f5PresentationClosed=true;f5WarmQueue=[];f5VoiceRead=null;f5ClearPreparedOrdinaryOriginal();
   if(f5TrimTimer!==null)clearTimeout(f5TrimTimer);f5RecentFrames.clear();f5WantedCovers.clear();
   if(f5WarmTimer!==null)clearTimeout(f5WarmTimer);
   f5WarmTimer=null;
 },{once:true});
 try{`,'EARLY_CLOSE');
 one('   const memories=rows.map(toMemory).filter(Boolean);','   if(f5PresentationClosed)return;\n   const memories=rows.map(toMemory).filter(Boolean);','CATALOG_LATE');
 // Move cleanup before the async boot as well so a pagehide during boot
 // releases already-attached URLs. No active player URL is revoked earlier.
 const closeAt=html.indexOf(" window.addEventListener('pagehide',()=>{\n   taleraIndependentNarrator.stop();\n   disposePresentation();");
 assert.ok(closeAt>=0,'F5_PERFORMANCE_CLOSE_MISSING');
 const closeEnd=html.indexOf(' },{once:true});',closeAt)+' },{once:true});'.length;
 assert.ok(closeEnd>closeAt);
 const cleanup=html.slice(closeAt,closeEnd);
 html=html.slice(0,closeAt)+html.slice(closeEnd);
 one(' runtime.subscribe(activate);\n',' runtime.subscribe(activate);\n'+cleanup+'\n','EARLY_CLEANUP');
 html=cancelObsoletePresentationPosters(html);
 // A later optional cached still never owns the narrator's startup. Preserve
 // the existing frame IDs/order and the required first-cover/guest gates.
 one(" let currentPresentation=null,localVideo=null,activeId=null,serial=0;",String.raw` let f5DeferredPosterActive=false,f5DeferredPosterNext=null;
 function f5DrainLaterNarrationPosters(){
   if(f5DeferredPosterActive||f5PresentationClosed||!f5DeferredPosterNext)return;
   const job=f5DeferredPosterNext;f5DeferredPosterNext=null;
   f5DeferredPosterActive=true;
   const still=()=>!f5PresentationClosed&&!document.hidden&&!window.__taleraSharePauseActive&&
     runtime.currentMemory()?.id===job.memory.id&&loaded.get(job.memory.id)===job.urls&&job.memory._zeroFrames===job.frames;
   // One optional cached-still read in flight; only the newest selection may
   // wait for this background slot. Playback never awaits this task.
   void (async()=>{
     for(const index of job.indexes){
       if(!still())break;
       const frame=job.frames[index];
       if(frame?.kind==='video'&&!frame.url)await window.__taleraAdoptPlayedCover(job.memory,frame.key,index,still);
     }
   })().catch(()=>{}).finally(()=>{f5DeferredPosterActive=false;f5DrainLaterNarrationPosters()});
 }
 function f5QueueLaterNarrationPosters(memory,frames,urls,indexes){
   if(!indexes.length||f5PresentationClosed||document.hidden||window.__taleraSharePauseActive||runtime.currentMemory()?.id!==memory.id)return;
   f5DeferredPosterNext={memory,frames,urls,indexes};
   f5DrainLaterNarrationPosters();
 }

 let currentPresentation=null,localVideo=null,activeId=null,serial=0;`,"LATER_NARRATION_POSTER_SLOT");
 one(" window.__taleraAdoptPlayedCover=async(memory,key,index)=>{\n   if(f5PresentationClosed||memory._taleraReceived||runtime.currentMemory()?.id!==memory.id)return;",String.raw` window.__taleraAdoptPlayedCover=async(memory,key,index,isCurrent=()=>true)=>{
   if(!isCurrent()||f5PresentationClosed||memory._taleraReceived||runtime.currentMemory()?.id!==memory.id)return;`,"LATER_POSTER_OWNER");
 one("    if(f5PresentationClosed||runtime.currentMemory()?.id!==memory.id||loaded.get(memory.id)!==urls||\n       frame.url||!(b instanceof Blob)",String.raw`    if(!isCurrent()||f5PresentationClosed||runtime.currentMemory()?.id!==memory.id||loaded.get(memory.id)!==urls||
       frame.url||!(b instanceof Blob)`,"LATER_POSTER_LATE_OWNER");
 one("       for(const item of memory._zeroItems.filter(x=>x.kind!=='audio')){",String.raw`       const visualItems=memory._zeroItems.filter(x=>x.kind!=='audio'),laterPosters=[];
       const firstCue=(memory._taleraNarrationCues||[]).slice().sort((a,b)=>(Number(a.t)||0)-(Number(b.t)||0))
         .find(c=>Number.isInteger(c?.index)&&visualItems[c.index]&&['photo','video'].includes(visualItems[c.index].kind));
       const coverIndex=firstCue?firstCue.index:0;
       // Only later cached video stills of an owner narration with a first
       // photo can be optional here. Keep first-cue, guest and ordinary
       // presentation contracts unchanged; the original frames keep their IDs.
       const deferLater=!memory._taleraReceived&&!window.TaleraGuestOneMemory&&visualItems[0]?.kind==='photo'&&
         memory._zeroItems.some(x=>x.kind==='audio')&&coverIndex===0&&(!firstCue?.mediaId||firstCue.mediaId===visualItems[0].key);
       for(const item of visualItems){`,"LATER_POSTER_SCOPE");
 one("         if(item.kind==='video'){\n           try{if(memory._taleraFirstWarm?.key===item.key)url=memory._taleraFirstWarm.url;",String.raw`         if(item.kind==='video'&&deferLater&&frames[0]?.url){laterPosters.push(frames.length)}
         else if(item.kind==='video'){
           try{if(memory._taleraFirstWarm?.key===item.key)url=memory._taleraFirstWarm.url;`,"LATER_POSTER_DEFER");
 one("       const firstCue=(memory._taleraNarrationCues||[]).slice().sort((a,b)=>(Number(a.t)||0)-(Number(b.t)||0))\n         .find(c=>Number.isInteger(c?.index)&&frames[c.index]&&['photo','video'].includes(frames[c.index].kind));\n       const coverIndex=firstCue?firstCue.index:0;\n","","LATER_POSTER_EXISTING_CUE");
 one("       loaded.set(memory.id,urls);f5TouchFrames(memory);\n       if(runtime.currentMemory()?.id===memory.id)runtime.writeMemory(memory);",String.raw`       loaded.set(memory.id,urls);f5TouchFrames(memory);
       if(runtime.currentMemory()?.id===memory.id)runtime.writeMemory(memory);
       f5QueueLaterNarrationPosters(memory,frames,urls,laterPosters);`,"LATER_POSTER_AFTER_ACTIVATION");
 one("   f5PresentationClosed=true;f5CancelObsoletePosterWork(null);f5WarmQueue=[];f5VoiceRead=null;f5ClearPreparedOrdinaryOriginal();","   f5PresentationClosed=true;f5CancelObsoletePosterWork(null);f5WarmQueue=[];f5VoiceRead=null;f5DeferredPosterNext=null;f5ClearPreparedOrdinaryOriginal();","LATER_POSTER_CLOSE");
 return html;
}
