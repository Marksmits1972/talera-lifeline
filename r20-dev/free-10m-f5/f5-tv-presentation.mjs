// Read-only, memory-only adapter for the EXISTING TALERA presentation library.
// No account storage, archive/import, fetch, media server, or alternate player.
// Transfer one explicitly selected story; request only its own original files.
const CHUNK=16*1024,HIGH_WATER=512*1024,META_LIMIT=512*1024;
export const TV_MEDIA_LIMIT=256*1024*1024,TV_RESIDENT_LIMIT=384*1024*1024;
const MAX_PENDING=32,WAIT_MS=30000;
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
const fail=()=>Error('TV_PRESENTATION_UNAVAILABLE');
const ok=(x)=>{if(!x)throw fail()};
const keyOk=x=>typeof x==='string'&&x.length>0&&x.length<=300&&!/[\x00-\x1f\x7f]/.test(x);
const textField=(v,max)=>{ok(typeof v==='string'&&v.length<=max);return v};
const number=(v,min=0)=>{ok(typeof v==='number'&&Number.isFinite(v)&&v>=min);return v};
const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).sort().join(',')===keys.split(',').sort().join(',');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const idOk=x=>Number.isSafeInteger(x)&&x>0;
const mimeOk=(mime,kind)=>typeof mime==='string'&&mime.length<=100&&new RegExp('^'+(kind==='photo'?'image':kind)+'/[a-z0-9][a-z0-9.+-]*(?:;[a-z0-9 =,."-]+)?$','i').test(mime);
const cleanClone=row=>JSON.parse(JSON.stringify(row));
// Preserve the canonical ID, ordered items, date precision and the narrator's
// original media references. Drop account, tags, location, edit state and all
// other local fields; they are not needed to present this story on a screen.
export function tvPresentationRow(source){
 ok(source?.source==='pwa-local'&&keyOk(source.id)&&Array.isArray(source.items)&&source.items.length<=1000);
 const seen=new Set(),visuals=[];
 const items=source.items.map(item=>{
  ok(keyOk(item?.key)&&['photo','video','audio'].includes(item.kind)&&!seen.has(item.key));seen.add(item.key);
  if(item.kind!=='audio')visuals.push(item.key);
  return {key:item.key,kind:item.kind};
 });
 for(const item of items)if(item.kind==='video')ok(!seen.has(item.key+':phone-v1'));
 const cues=source.narrationCues??[];ok(Array.isArray(cues)&&cues.length<=10000);
 const narrationCues=cues.map(c=>{
  const t=number(c?.t),ref=c?.mediaId;
  const index=Number(c?.index);
  if(ref!==undefined&&ref!==null&&ref!=='')ok(keyOk(ref)&&visuals.includes(ref));
  else ok(Number.isInteger(index)&&index>=0&&index<visuals.length);
  const out={t};
  if(Number.isInteger(index))out.index=index;
  if(ref)out.mediaId=ref;
  if(c.videoAtMs!==undefined)out.videoAtMs=number(c.videoAtMs);
  return out;
 });
 const date=textField(source.date??'',32),time=textField(source.time??'12:00:00',32);
 ok(/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date+'T'+time))&&/^\d{2}:\d{2}(?::\d{2})?$/.test(time));
 return {id:source.id,source:'pwa-local',date,time,datePrecision:textField(source.datePrecision??'unknown',32),
  title:textField(source.title??'',16384),text:textField(source.text??'',META_LIMIT),
  items,narrationCues,narrationDurationMs:number(source.narrationDurationMs??0),
  createdAt:textField(source.createdAt??date+'T'+time,64)};
}
function permitted(row){
 const assets=new Map(row.items.map(item=>[item.key,item.kind]));
 for(const item of row.items)if(item.kind==='video')assets.set(item.key+':phone-v1','photo');
 return assets;
}
const commandNames=new Set(['next-frame','previous-frame','pause','resume','show-text','hide-text']);
// Phone: only this adapter can read the original account-bound library.
// The TV cannot select a story, enumerate the library, write, or request keys
// not explicitly whitelisted by the currently selected story.
export function createTvPresentationSource({peer,library,onError=()=>{},isCurrent=()=>true,maxMedia=TV_MEDIA_LIMIT}){
 ok(peer&&library&&typeof library.get==='function'&&typeof library.blob==='function');
 let revision=0,active=null,closed=false,queue=Promise.resolve(),wireQueue=Promise.resolve();
 const still=r=>!closed&&peer.approved&&isCurrent()&&r===revision;
 const shutdown=()=>{if(closed)return;closed=true;revision++;active=null;peer.close();onError(fail())};
 const enqueue=(work,r=revision)=>{const task=queue.then(()=>{if(!closed&&!isCurrent())shutdown();return work()});queue=task.catch(()=>{if(r===revision)shutdown()});return task};
 // A15: reserve the ordered wire only for complete frames and commands.
 const transmit=(work,r=revision)=>{const task=wireQueue.then(()=>{if(!closed&&!isCurrent())shutdown();if(still(r))return work()});wireQueue=task.catch(()=>{if(r===revision)shutdown()});return task};
 const send=value=>peer.send(JSON.stringify(value));
 async function body(blob,r){
  for(let offset=0;offset<blob.size;offset+=CHUNK){
   const until=Date.now()+WAIT_MS;
   while(peer.bufferedAmount>HIGH_WATER){if(!still(r))return false;if(Date.now()>until)throw fail();await delay(20)}
   if(!still(r))return false;
   const bytes=await blob.slice(offset,offset+CHUNK).arrayBuffer();
   if(!still(r))return false;
   peer.send(bytes);
  }
  return still(r);
 }
 function select(id){
  if(closed||!peer.approved||!isCurrent()||!keyOk(id))return Promise.reject(fail());
  const r=++revision;active=null;queue=Promise.resolve();wireQueue=Promise.resolve();
  // Reset immediately, even when a previous native Blob read is still pending.
  // Old work checks its captured revision before each send.
  try{send({type:'reset',revision:r})}catch(error){shutdown();return Promise.reject(error)}
  return enqueue(async()=>{
   if(!still(r))return false;
   const original=await library.get(id);
   if(!still(r))return false;
   ok(original?.id===id);
   const row=tvPresentationRow(original),bytes=encoder.encode(JSON.stringify(row));
   ok(bytes.length>0&&bytes.length<=META_LIMIT);
   active={row,assets:permitted(row),pending:0};
   return transmit(()=>{
    send({type:'row',revision:r,size:bytes.length});
    return body(new Blob([bytes]),r);
   },r);
  });
 }
 function clear(){
  const r=++revision;active=null;queue=Promise.resolve();wireQueue=Promise.resolve();
  if(!closed&&!isCurrent()){shutdown();return Promise.resolve()}
  try{if(still(r))send({type:'reset',revision:r});return Promise.resolve()}
  catch(error){shutdown();return Promise.reject(error)}
 }
 function receive(data){
  try{
   ok(typeof data==='string'&&data.length<=1024);
   const message=JSON.parse(data);
   ok(exact(message,'type,revision,request,key')&&message.type==='get'&&idOk(message.revision)&&idOk(message.request)&&keyOk(message.key));
   // In-flight requests for an earlier selection may arrive during a swipe.
   if(message.revision<revision)return;
   ok(still(message.revision)&&active?.assets.has(message.key)&&active.pending<MAX_PENDING);
   const job=active;job.pending++;
   void enqueue(async()=>{
    try{
     const r=message.revision;if(!still(r)||!active?.assets.has(message.key))return;
     const kind=active.assets.get(message.key);
     let blob;
     try{blob=await library.blob(message.key)}catch(error){
      if(!message.key.endsWith(':phone-v1')||active.row.items.some(item=>item.key===message.key))throw error;
     }
     if(!still(r))return;
     await transmit(async()=>{
      if(!(blob instanceof Blob)||!blob.size||blob.size>maxMedia||!mimeOk(blob.type,kind)){
       send({type:'missing',revision:r,request:message.request});return;
      }
      send({type:'asset',revision:r,request:message.request,size:blob.size,mime:blob.type});
      await body(blob,r);
     },r);
    }finally{job.pending--}
   }).catch(()=>{});
  }catch{shutdown()}
 }
 function command(name){
  if(!commandNames.has(name)||!active||!still(revision))throw fail();
  const r=revision;return transmit(()=>send({type:'command',revision:r,name}),r);
 }
 function dispose(){if(closed)return;closed=true;revision++;active=null;peer.close()}
 return {select,clear,receive,command,dispose};
}
// Television: implements the existing abstract read-only library shape.
// A reset releases all object URLs, rejects pending reads and forgets ALL prior
// rows and Blobs. No IndexedDB, localStorage, service-worker or OPFS writes.
export function createTvPresentationProjection({peer,onSelection=()=>{},onClear=()=>{},onCommand=()=>{},onError=()=>{},
 createUrl=blob=>URL.createObjectURL(blob),revokeUrl=url=>URL.revokeObjectURL(url),maxMedia=TV_MEDIA_LIMIT,maxResident=TV_RESIDENT_LIMIT}){
 let revision=0,row=null,assets=new Map(),pending=new Map(),cache=new Map(),urls=new Set(),bytes=0,incoming=null,seq=0,closed=false,idleTimer=null;
 const armIdle=()=>{
  clearTimeout(idleTimer);idleTimer=null;
  if(incoming||pending.size)idleTimer=setTimeout(shutdown,WAIT_MS);
 };
 const release=()=>{
  clearTimeout(idleTimer);idleTimer=null;
  incoming=null;row=null;assets.clear();cache.clear();bytes=0;
  for(const p of pending.values())p.reject(fail());pending.clear();
  for(const url of urls)revokeUrl(url);urls.clear();
 };
 const dispose=()=>{if(closed)return;closed=true;release();onClear()};
 const shutdown=()=>{if(closed)return;dispose();peer.close();onError(fail())};
 function complete(){
  const part=incoming;incoming=null;
  if(part.type==='row'){
   const data=new Uint8Array(part.size);let offset=0;
   for(const chunk of part.chunks){data.set(new Uint8Array(chunk),offset);offset+=chunk.byteLength}
   const value=tvPresentationRow(JSON.parse(decoder.decode(data)));
   row=value;assets=permitted(value);onSelection(cleanClone(value));return;
  }
  const p=pending.get(part.request);ok(p);
  pending.delete(part.request);
  const blob=new Blob(part.chunks,{type:part.mime});ok(blob.size===part.size);
  bytes+=blob.size;cache.set(p.key,blob);p.resolve(blob);
 }
 function receive(data){
  if(closed)return;
  try{
   ok(peer.approved);
   if(data instanceof ArrayBuffer){
    ok(incoming&&data.byteLength>0&&data.byteLength<=CHUNK&&incoming.received+data.byteLength<=incoming.size);
    incoming.chunks.push(data);incoming.received+=data.byteLength;
    if(incoming.received===incoming.size)complete();
    armIdle();return;
   }
   ok(typeof data==='string'&&data.length<=1024);const m=JSON.parse(data);
   if(m.type==='reset'){
    ok(exact(m,'type,revision')&&idOk(m.revision)&&m.revision>revision);
    release();revision=m.revision;onClear();return;
   }
   ok(m.revision===revision&&revision>0&&!incoming);
   if(m.type==='row'){
    ok(exact(m,'type,revision,size')&&!row&&idOk(m.size)&&m.size<=META_LIMIT);
   }else if(m.type==='asset'){
    const p=pending.get(m.request);
    ok(exact(m,'type,revision,request,size,mime')&&p&&idOk(m.size)&&m.size<=maxMedia&&bytes+m.size<=maxResident&&mimeOk(m.mime,assets.get(p.key)));
   }else if(m.type==='missing'){
    ok(exact(m,'type,revision,request')&&pending.has(m.request));
    const p=pending.get(m.request);pending.delete(m.request);p.resolve(null);armIdle();return;
   }else if(m.type==='command'){
    ok(exact(m,'type,revision,name')&&row&&commandNames.has(m.name));onCommand(m.name);return;
   }else throw fail();
   incoming={...m,received:0,chunks:[]};armIdle();
  }catch{shutdown()}
 }
 const blob=async key=>{
  if(closed||!row||!assets.has(key)||!peer.approved)return null;
  if(cache.has(key))return cache.get(key);
  for(const p of pending.values())if(p.key===key)return p.promise;
  if(pending.size>=MAX_PENDING)throw fail();
  const request=++seq,r=revision;let resolve,reject;
  const promise=new Promise((yes,no)=>{resolve=yes;reject=no});
  pending.set(request,{key,promise,resolve,reject});armIdle();
  try{peer.send(JSON.stringify({type:'get',revision:r,request,key}))}
  catch{shutdown()}
  return promise;
 };
 const mediaUrl=async key=>{
  const r=revision,b=await blob(key);
  if(!b||closed||revision!==r)return null;
  const url=createUrl(b);urls.add(url);return url;
 };
 const library={localOnly:true,list:async()=>peer.approved&&row?[cleanClone(row)]:[],get:async id=>peer.approved&&row?.id===id?cleanClone(row):null,blob,mediaUrl,displayUrl:mediaUrl};
 return {library:Object.freeze(library),receive,dispose};
}
