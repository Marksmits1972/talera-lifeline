import {languageCatalog} from './f5-language-catalog.mjs';
// TALERA Free: SAME verified public service worker, with account-locked offline shell.
// Never change the original presentation/voice or local stories/files schema.
import {createHash} from 'node:crypto';
const SW_SHA='f9d6ff3c356c20ace44d36af5e870706246f19725a354ecd8bd578d6056d843b';
export const OFFLINE_RUNTIME=String.raw`
'use strict';
const taleraOfflinePacks=__TALERA_OFFLINE_LANGUAGE_PACKS__;
const offlineLanguage=()=>{const langs=(self.navigator.languages?.length?self.navigator.languages:[self.navigator.language]).map(x=>String(x).toLowerCase().split('-')[0]);return langs.find(l=>Object.prototype.hasOwnProperty.call(taleraOfflinePacks,l))||'en'};
const offlineT=key=>taleraOfflinePacks[offlineLanguage()][key];

// Only a device-local encrypted copy of the verified page SHELL is stored.
// Original media and stories remain in their existing account-scoped IndexedDB.
const BUILD='__TALERA_OFFLINE_PACKAGE_VERSION__';
const DB='talera-f5-offline-shell-v1', STATIC='talera-f5-offline-static-'+BUILD;
const PAGES=['/mijn-leven','/meldingen','/present','/present?talera_menu=hub','/tell','/__f5/backup',
 '/vertelmodus-embed?mode=present','/vertelmodus-embed?mode=record'];
const MODULES=['/__f5/backup-controller.mjs','/__f5/f5-portable-idb.mjs',
 '/__f5/f5-portable-archive.mjs','/__f5/f5-library-persistence.mjs'];
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
let epoch=0;
const route=url=>url.pathname+url.search;
const page=url=>PAGES.includes(route(url));
// A real owner's presentation deep link must work offline without writing
// private HTML for every story ID. Keep only the exact account-locked,
// encrypted base /present snapshot; the existing presentation reads the
// original local memory from URL.search and account-scoped IndexedDB.
const offlinePage=url=>{
 if(page(url))return route(url);
 // Only the exact existing owner-local routes. Reuse the encrypted base
 // page without creating a second media store or changing any original UI.
 const pairs=[...url.searchParams.entries()];
 if(url.pathname==='/present'&&pairs.length===2&&url.searchParams.getAll('memory').length===1&&/^local-[a-z0-9-]{8,90}$/i.test(url.searchParams.get('memory')||'')){
  const scope=pairs.find(([key])=>key!=='memory');
  if(scope?.[0]==='theme'&&scope[1].length>0&&scope[1].length<=36&&scope[1]===scope[1].trim()&&!/[\u0000-\u001f\u007f<>\\]/.test(scope[1]))return '/present';
  if(scope?.[0]==='decade'&&/^\d{4}$/.test(scope[1])&&Number(scope[1])>=1900&&Number(scope[1])<=new Date().getFullYear()&&Number(scope[1])%10===0)return '/present';
  return null;
 }
 if(pairs.length!==1)return null;
 const [key,id]=pairs[0];
 if(url.pathname==='/present'&&key==='received'&&/^[a-f0-9]{64}$/.test(id))return '/present';if(!/^local-[a-z0-9-]{8,90}$/i.test(id))return null;
 if(url.pathname==='/present'&&key==='memory')return '/present';
 if(url.pathname==='/mijn-leven'&&key==='published')return '/mijn-leven';
 if(url.pathname==='/tell'&&key==='edit')return '/tell';
 return null;
};
const moduleRoute=url=>!url.search&&MODULES.includes(url.pathname);
const manifestLanguage=url=>url.pathname==='/manifest.webmanifest'&&url.searchParams.size===1&&url.searchParams.has('lang')&&Object.prototype.hasOwnProperty.call(taleraOfflinePacks,url.searchParams.get('lang'));
const staticRoute=url=>manifestLanguage(url)||!url.search&&(moduleRoute(url)||
 url.pathname.startsWith('/__clean/')||url.pathname.startsWith('/__talera_free/')||
 /^\/(?:pwa-(?:192|512)\.png|apple-touch-icon\.png|favicon\.png|manifest\.webmanifest|talera-brand-v9\.svg)$/.test(url.pathname));
// IDB open has no AbortSignal. Keep one unresolved native request, even
// after its callers have received an error. A late connection must never
// become usable by a retired caller. Preserve the existing shell schema.
const SHELL_OPEN_MS=15000;
let shellOpen=null;
function open(){
 if(shellOpen)return shellOpen.promise.then(()=>open());
 const entry={promise:null};shellOpen=entry;
 entry.promise=new Promise((ok,bad)=>{
  let settled=false,timer=null,r;
  const release=()=>{if(shellOpen===entry)shellOpen=null};
  const fail=error=>{
   if(settled)return;
   settled=true;clearTimeout(timer);bad(error);
  };
  try{r=indexedDB.open(DB,1)}catch(error){release();fail(error);return}
  timer=setTimeout(()=>fail(Error('TALERA_OFFLINE_SHELL_OPEN_TIMEOUT')),SHELL_OPEN_MS);
  r.onblocked=()=>fail(Error('TALERA_OFFLINE_SHELL_OPEN_BLOCKED'));
  r.onupgradeneeded=()=>{
   if(settled){try{r.transaction.abort()}catch{}return}
   try{r.result.createObjectStore('shell')}catch(error){
    fail(error);try{r.transaction.abort()}catch{}
   }
  };
  r.onerror=()=>{release();fail(r.error||Error('TALERA_OFFLINE_SHELL_OPEN_FAILED'))};
  r.onsuccess=()=>{
   const db=r.result;release();
   if(settled){db.close();return}
   settled=true;clearTimeout(timer);ok(db);
  };
 });
 return entry.promise;
}
async function read(key){
 const db=await open();
 try{return await new Promise((ok,bad)=>{
  const q=db.transaction('shell','readonly').objectStore('shell').get(key);
  q.onsuccess=()=>ok(q.result);q.onerror=()=>bad(q.error);
 })}finally{db.close()}
}
async function put(key,value){
 const db=await open();
 try{await new Promise((ok,bad)=>{
  const tx=db.transaction('shell','readwrite');tx.objectStore('shell').put(value,key);
  tx.oncomplete=ok;tx.onerror=()=>bad(tx.error);tx.onabort=()=>bad(tx.error);
 })}finally{db.close()}
}
async function lock(pending=false){
 epoch++;
 const db=await open();
 try{await new Promise((ok,bad)=>{
  const tx=db.transaction('shell','readwrite'),s=tx.objectStore('shell');
  s.clear();if(pending)s.put(true,'pending-logout');
  tx.oncomplete=ok;tx.onerror=()=>bad(tx.error);tx.onabort=()=>bad(tx.error);
 })}finally{db.close()}
 const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
 for(const client of clients)client.postMessage({type:'TALERA_OFFLINE_LOCKED_V1'});
}
const NETWORK_DEADLINE_MS=4000;
async function boundedFetch(request, options={}, readResponse=r=>r){
 const controller=new AbortController();
 let timer;
 const deadline=new Promise((_,reject)=>{
  timer=setTimeout(()=>{
   reject(Error('TALERA_OFFLINE_NETWORK_TIMEOUT'));
   controller.abort();
  },NETWORK_DEADLINE_MS);
 });
 try{return await Promise.race([
  fetch(request,{...options,signal:controller.signal}).then(readResponse),deadline
 ])}finally{clearTimeout(timer)}
}
const temporaryFailure=response=>[408,500,502,503,504].includes(response.status);
async function finishLogout(){
 if(!await read('pending-logout'))return true;
 try{
  const r=await boundedFetch('/api/logout',{method:'POST',credentials:'include',
   headers:{'content-type':'application/json'},body:'{}',cache:'no-store'});
  if(!r.ok)return false;
  await lock();return 'finished';
 }catch{return false}
}
let grantInFlight=null;
async function grant(id,stamp){
 if(stamp!==epoch||await read('pending-logout')||!UUID.test(id||''))return null;
 if(grantInFlight){
  const other=await grantInFlight;
  return stamp===epoch&&other?.id===id&&!await read('pending-logout')?other:null;
 }
 const task=(async()=>{
  let state=await read('grant');
  if(stamp!==epoch||await read('pending-logout'))return null;
  if(state&&state.id!==id){await lock();return null}
  if(state)return state;
  const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  state={id,key};
  if(stamp!==epoch||await read('pending-logout'))return null;
  await put('grant',state);
  // An auth/logout transition can race an IndexedDB write. Never leave a
  // newly created grant behind when its original account became obsolete.
  if(stamp!==epoch||await read('pending-logout')){
   await lock(!!await read('pending-logout'));
   return null;
  }
  return state;
 })();
 grantInFlight=task;
 try{return await task}finally{if(grantInFlight===task)grantInFlight=null}
}
// Commit readiness in the SAME transaction that rechecks its account grant.
// An older asynchronous snapshot may never re-enable access after sign-out.
async function readyIfCurrent(id,stamp){
 const db=await open();
 try{await new Promise((ok,bad)=>{
  const tx=db.transaction('shell','readwrite'),s=tx.objectStore('shell');
  const q=s.get('grant');
  q.onsuccess=()=>{
   if(stamp===epoch&&q.result?.id===id)s.put({id,version:BUILD},'ready');
  };
  q.onerror=()=>bad(q.error);
  tx.oncomplete=ok;tx.onerror=()=>bad(tx.error);tx.onabort=()=>bad(tx.error);
 })}finally{db.close()}
}
async function seal(id,key,data){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 return {id,iv,bytes:await crypto.subtle.encrypt({name:'AES-GCM',iv},key,
   new TextEncoder().encode(data))};
}
async function unseal(key,record){
 const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:record.iv},key,record.bytes);
 return new TextDecoder().decode(bytes);
}
async function snapshot(path,r,id,stamp,preparedHtml){
 if(stamp!==epoch||!r.ok||!page(new URL(path,self.location.origin)))return;
 const html=preparedHtml??await r.clone().text();
 if(html.length>5000000)return;
 const state=await grant(id,stamp);
 if(!state||stamp!==epoch)return;
 const encoded=JSON.stringify({
  html,csp:r.headers.get('content-security-policy')||'',
  type:r.headers.get('content-type')||'text/html; charset=utf-8',
  frame:r.headers.get('x-frame-options')||''
 });
 const sealed=await seal(id,state.key,encoded);
 if(stamp!==epoch||await read('pending-logout'))return;
 if((await read('grant'))?.id!==id)return;
 await put('page:'+path,sealed);
}
async function cached(path,stamp){
 if(await read('pending-logout'))return null;
 const state=await read('grant'),doc=await read('page:'+path);
 if(!state?.key||doc?.id!==state.id)return null;
 try{
  const x=JSON.parse(await unseal(state.key,doc));
  if(!await requiredAssetsCached(requiredAssets(x.html,path))||
     await read('pending-logout')||stamp!==epoch)return null;
  const h=new Headers({'content-type':x.type,'cache-control':'private, no-store',
   'x-content-type-options':'nosniff','x-talera-offline':'verified-device-shell'});
  if(x.csp)h.set('content-security-policy',x.csp);
  if(x.frame)h.set('x-frame-options',x.frame);
  return new Response(x.html,{status:200,headers:h});
 }catch{return null}
}
const unavailable=()=>new Response('<!doctype html><html lang='+offlineLanguage()+'><meta name=viewport content=width=device-width,initial-scale=1><title>'+offlineT('offline.page.title')+'</title><body style="font-family:system-ui;padding:2rem"><h1>TALERA</h1><p>'+offlineT('offline.page.explanation')+'</p></body></html>',{
 status:503,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store'}});
async function assets(req){
 const url=new URL(req.url),protectedModule=moduleRoute(url);
 // Expanded public binary parts are validated and cached by the existing page loader.
 // Never store them a second time in the versioned account-shell cache.
 if(/^\/__talera_free\/assets\/places-[a-f0-9]{64}\.bin$/.test(url.pathname)&&!url.search){
  try{return await fetch(new Request(req,{credentials:'omit',cache:req.cache==='reload'?'reload':'force-cache',referrerPolicy:'no-referrer'}))}catch{return new Response(offlineT('offline.error.code'),{status:503})}
 }
 // Preserve the locked offline boundary during a pending sign-out.
 if(protectedModule&&await read('pending-logout'))
  return new Response(offlineT('offline.error.signIn'),{status:401});
 // When an authenticated browser opens Backup online before its offline
 // grant is ready, let the SAME Worker check the real account session.
 // Do not cache or serve protected modules offline without the grant.
 if(protectedModule&&!await read('grant')){
  try{return await fetch(req)}
  catch{return new Response(offlineT('offline.error.signInRead'),{status:401})}
 }
 const c=await caches.open(STATIC);
 const locality=/^\/__talera_free\/places-[a-f0-9]{64}\.(bin|json)$/.test(url.pathname)&&!url.search;
 if(locality){const cached=await c.match(req);if(cached)return cached;}
 // Only exact content-addressed, explicitly public immutable app code.
 // Private modules, HTML, navigation, account and session responses remain
 // network-first and subject to their existing authorization boundaries.
 const immutableCode=!protectedModule&&!url.search&&
  /^\/__talera_free\/assets\/[a-f0-9]{64}\.(?:js|css)$/.test(url.pathname);
 if(immutableCode&&!['reload','no-cache','no-store'].includes(req.cache)){
  const cached=await c.match(req);
  const policy=cached?.headers?.get('cache-control')||'';
  if(cached?.ok&&/\bpublic\b/i.test(policy)&&/\bimmutable\b/i.test(policy)&&
     !/\b(?:private|no-store)\b/i.test(policy))return cached;
 }
 try{
  const networkRequest=locality?new Request(req,{credentials:'omit',cache:'force-cache'}):req;
  const r=await boundedFetch(networkRequest,{},async response=>{
   if(response.ok&&response.type!=='opaque')try{await c.put(req,response.clone())}catch{}
   return response;
  });
  return temporaryFailure(r)?(await c.match(req))||r:r;
 }catch{return (await c.match(req))||new Response(offlineT('offline.error.code'),{status:503})}
}
async function navigate(event){
 const url=new URL(event.request.url),path=route(url),stamp=epoch;
 const logout=await finishLogout();
 if(!logout)return unavailable();
 // The successful replay deliberately advanced epoch. Allow the request to
 // receive the signed-out online page, with no offline fallback on that hop.
 const entry=logout==='finished'?null:offlinePage(url);
 if(entry&&stamp!==epoch)return unavailable();
 let response;
 try{response=entry?await boundedFetch(event.request):await fetch(event.request)}catch{}
 // A server-verified public shell remains safe if another signed-out
 // request cleared the old grant while this navigation was in flight.
 if(response?.headers.get('x-talera-free-f5')==='anonymous-snapshot-only'){
  if(stamp===epoch)await lock();
  return response;
 }
 if(entry&&stamp!==epoch)return unavailable();
 if(response){
  const id=response.headers.get('x-talera-offline-account');
  if(entry&&[401,403].includes(response.status)){
   if(stamp===epoch)await lock();
   return response;
  }
  if(response.ok&&page(url)&&UUID.test(id||''))event.waitUntil(snapshot(path,response.clone(),id,stamp));
  if(!entry||!temporaryFailure(response))return response;
 }
 return entry&&await cached(entry,stamp)||response||unavailable();
}
async function me(event){
 // Capture the epoch BEFORE the first asynchronous logout check.
 // Otherwise an old request could adopt a newer login's epoch while waiting.
 const stamp=epoch;
 // A stale guest request after logout must retain the published 401 contract.
 // A newer verified login must instead be protected from an old 401 by 409.
 const stale=async()=>{
  const current=await read('grant'),authenticated=!!current?.id;
  return new Response(authenticated?offlineT('offline.error.stale'):offlineT('offline.error.signedOut'),{
   status:authenticated?409:401,headers:{'cache-control':'no-store'}});
 };
 if(!await finishLogout())return new Response(offlineT('offline.error.signedOutPending'),{status:401});
 if(stamp!==epoch)return stale();
 try{
  const {r,data}=await boundedFetch(event.request,{},async r=>({
   r,data:r.ok?await r.clone().json():null
  }));
  if(stamp!==epoch)return stale();
  if(!r.ok){
   if([401,403].includes(r.status))await lock();
   if(temporaryFailure(r))throw Error('TALERA_OFFLINE_ACCOUNT_UNAVAILABLE');
   return r;
  }
  const state=await read('grant');
  if(stamp!==epoch)return stale();
  if(state?.id&&state.id!==data?.account?.id)event.waitUntil(lock());
  else if(state?.id&&state.id===data?.account?.id){
   event.waitUntil((async()=>{
    const record=await seal(state.id,state.key,JSON.stringify(data));
    if(stamp===epoch)await put('me',record);
   })());
  }
  return r;
 }catch{
  if(stamp!==epoch)return stale();
  const state=await read('grant'),data=await read('me');
  if(stamp!==epoch)return stale();
  if(!state?.key||data?.id!==state.id)return new Response(offlineT('offline.error.account'),{status:503});
  try{
   const body=await unseal(state.key,data);
   if(stamp!==epoch)return stale();
   return new Response(body,{status:200,headers:{
   'content-type':'application/json','cache-control':'no-store',
   'x-talera-offline':'verified-device-account'}})}
  catch{return new Response(offlineT('offline.error.check'),{status:503})}
 }
}
async function auth(request){
 const logout=new URL(request.url).pathname==='/api/logout';
 if(!logout&&!await finishLogout())return new Response(offlineT('offline.error.switch'),{status:503});
 await lock(logout);
 try{
  const r=await (logout?boundedFetch(request):fetch(request));
  if(logout&&r.ok)await lock();
  return r;
 }catch{
  return logout?new Response('{"ok":true,"offline":true}',{status:200,headers:{
   'content-type':'application/json','cache-control':'no-store'}}):
   new Response(offlineT('offline.error.internetLogin'),{status:503});
 }
}
function requiredAssets(html,path){
 const urls=new Set();
 for(const tag of html.matchAll(/<script\b[^>]*>|<link\b[^>]*>/gi)){
  const script=/^<script\b/i.test(tag[0]);
  if(!script&&!/\srel=["']stylesheet["']/i.test(tag[0]))continue;
  const source=tag[0].match(script?/\ssrc=["']([^"']+)["']/i:/\shref=["']([^"']+)["']/i);
  if(!source)continue;
  try{
   const url=new URL(source[1],self.location.origin);
   if(url.origin===self.location.origin&&staticRoute(url))urls.add(url.href);
  }catch{}
 }
 if(path==='/__f5/backup')for(const module of MODULES)urls.add(new URL(module,self.location.origin).href);
 return urls;
}
async function requiredAssetsCached(urls){
 if(!urls.size)return true;
 const cache=await caches.open(STATIC);
 for(const url of urls){
  const response=await cache.match(url);
  const css=new URL(url).pathname.endsWith('.css');
  const type=response?.headers.get('content-type')||'';
  if(!response?.ok||!(css?/^text\/css\b/i:/(?:java|ecma)script\b/i).test(type))return false;
 }
 return true;
}
async function warmAssets(response,path,stamp,preparedHtml){
 const html=preparedHtml??await response.clone().text(),urls=requiredAssets(html,path);
 const discovered=new Set(urls);
 for(const match of html.matchAll(/\b(?:src|href)=["']([^"']+)["']/gi)){
  try{
   const url=new URL(match[1],self.location.origin);
   if(url.origin===self.location.origin&&staticRoute(url))discovered.add(url.href);
  }catch{}
 }
 const work=[...discovered];
 // Keep the existing limit on parallel downloads.
 for(let i=0;i<work.length&&stamp===epoch;i+=3){
  await Promise.all(work.slice(i,i+3).map(async url=>{
   try{
    if(stamp===epoch&&(!urls.has(url)||!await requiredAssetsCached(new Set([url]))))
     await assets(new Request(url,{credentials:'include'}));
   }catch{}
  }));
 }
 return stamp===epoch&&await requiredAssetsCached(urls);
}
let preparation=null;
function prepare(){
 const stamp=epoch;
 if(preparation?.stamp===stamp){
  preparation.repeat=true;
  return preparation.task;
 }
 const current={stamp,repeat:false,task:null};
 preparation=current;
 current.task=(async()=>{
  try{
   await prepareCurrent(stamp).catch(()=>{});
   if(current.repeat&&stamp===epoch)await prepareCurrent(stamp);
  }finally{if(preparation===current)preparation=null}
 })();
 return current.task;
}
async function fetchPreparationPage(path,expectedAccount){
 return boundedFetch(path,{credentials:'include',cache:'no-store'},async response=>{
  const id=response.headers.get('x-talera-offline-account');
  if(!response.ok||!UUID.test(id||'')||(expectedAccount&&id!==expectedAccount))return null;
  const html=await response.text();
  return html.length<=5000000?{response,id,html}:null;
 });
}
async function prepareCurrent(expectedEpoch){
 if(!await finishLogout()||expectedEpoch!==epoch)return;
 const previous=await read('grant'),ready=await read('ready');
 if(expectedEpoch!==epoch||previous?.id&&ready?.id===previous.id&&ready?.version===BUILD)return;
 const stamp=expectedEpoch;
 let first;
 try{first=await fetchPreparationPage('/mijn-leven')}catch{return}
 if(!first||stamp!==epoch)return;
 const {id}=first;
 await snapshot('/mijn-leven',first.response,id,stamp,first.html);
 let complete=await warmAssets(first.response,'/mijn-leven',stamp,first.html);
 for(const p of PAGES){
  if(p==='/mijn-leven'||stamp!==epoch)continue;
  try{
   const next=await fetchPreparationPage(p,id);
   if(!next){complete=false;continue}
   await snapshot(p,next.response,id,stamp,next.html);
   complete=(await warmAssets(next.response,p,stamp,next.html))&&complete;
  }catch{complete=false}
 }
 if(stamp!==epoch)return;
 try{
  const data=await boundedFetch('/api/me',{credentials:'include',cache:'no-store'},
   r=>r.ok?r.json():null);
  if(data){
   const state=await read('grant');
   if(data?.account?.id===id&&state?.id===id){
    const record=await seal(id,state.key,JSON.stringify(data));
    if(stamp===epoch)await put('me',record);
   }
  }
 }catch{}
 if(complete&&stamp===epoch&&(await read('me'))?.id===id&&
    (await Promise.all(PAGES.map(p=>read('page:'+p)))).every(v=>v?.id===id))
  await readyIfCurrent(id,stamp);
}
self.addEventListener('message',event=>{
 if(event.data?.type==='TALERA_OFFLINE_PREPARE_V1')
  event.waitUntil(prepare().catch(()=>{}));
});
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(url.origin!==self.location.origin)return;
 if(req.method==='POST'&&['/api/login','/api/logout','/api/register'].includes(url.pathname)){
  event.respondWith(auth(req));return;
 }
 if(req.method!=='GET')return;
 if(!url.search&&url.pathname==='/api/me'){event.respondWith(me(event));return}
 if(req.mode==='navigate'){event.respondWith(navigate(event));return}
 if(staticRoute(url)){event.respondWith(assets(req));return}
});
`;
export function buildF5OfflineServiceWorker(original,packageVersion){
 if(typeof original!=='string'||createHash('sha256').update(original).digest('hex')!==SW_SHA)
  throw Error('TALERA_OFFLINE_ORIGINAL_SERVICE_WORKER_CHANGED');
 if(!/^[a-f0-9]{32}$/.test(packageVersion))throw Error('TALERA_OFFLINE_PACKAGE_VERSION_REQUIRED');
 const i=original.indexOf('self.addEventListener("fetch",');
 if(i<0||!original.slice(i).includes('event.respondWith(fetch(event.request).catch('))
  throw Error('TALERA_OFFLINE_ORIGINAL_FETCH_CONTRACT_CHANGED');
 return original.slice(0,i)+'\n'+OFFLINE_RUNTIME.replaceAll('__TALERA_OFFLINE_PACKAGE_VERSION__',packageVersion).replace('__TALERA_OFFLINE_LANGUAGE_PACKS__',JSON.stringify(Object.fromEntries(Object.entries(languageCatalog).map(([lang,pack])=>[lang,Object.fromEntries(Object.entries(pack).filter(([key])=>key.startsWith('offline.page.')||key.startsWith('offline.error.')))]))).replace(/</g,'\\u003c'));
}
