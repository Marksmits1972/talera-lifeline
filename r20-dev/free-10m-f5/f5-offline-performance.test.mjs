// Directly execute narrow excerpts of the same service-worker runtime.
// No account data, network requests or new app. Includes account-epoch race.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {OFFLINE_RUNTIME as sw} from './f5-offline-sw.mjs';
const excerpt=(a,b)=>{const i=sw.indexOf(a),j=sw.indexOf(b,i);assert.ok(i>=0&&j>i);return sw.slice(i,j)};
{
 const code=excerpt('let preparation=null;','async function fetchPreparationPage(');
 const calls=[],resolvers=[];
 const api=new Function('prepareCurrent','let epoch=0;'+code+';return {prepare,lock:()=>epoch++}')(
  stamp=>{calls.push(stamp);return new Promise(resolve=>resolvers.push(resolve))});
 const a=api.prepare(),b=api.prepare();
 assert.equal(a,b);
 assert.deepEqual(calls,[0]);
 api.lock();const c=api.prepare();assert.deepEqual(calls,[0,1],'new epoch must not reuse old preparation');
 resolvers[0]();await Promise.all([a,b]);
 const d=api.prepare();
 assert.equal(c,d,'old completion must not clear newer task');
 assert.deepEqual(calls,[0,1],'invalidated preparation must not repeat');
 resolvers[1]();
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(calls,[0,1,1],'a new request during preparation queues one retry for the current epoch');
 resolvers[2]();await Promise.all([c,d]);
 const e=api.prepare();assert.deepEqual(calls,[0,1,1,1]);resolvers[3]();await e;
}
{
 const code=excerpt('function requiredAssets(html,path){','let preparation=null;');
 let calls=0,peak=0,inflight=0;
 const api=new Function('assets','self','staticRoute','caches','let epoch=0;const STATIC="test";'+code+'return {warmAssets,lock:()=>epoch++}')(
  async request=>{calls++;peak=Math.max(peak,++inflight);await new Promise(r=>setTimeout(r,5));inflight--},
  {location:{origin:'https://example.invalid'}},()=>true,{open:async()=>({match:async()=>undefined})});
 const response=new Response(Array.from({length:12},(_,i)=>'<script src="/code-'+i+'.js"></script>').join(''));
 await api.warmAssets(response,'/mijn-leven',0);
 assert.equal(calls,12);assert.equal(peak,3);
 const p=api.warmAssets(response,'/mijn-leven',0);await new Promise(r=>setTimeout(r,1));api.lock();await p;
 assert.equal(calls,15,'only already-started batch can complete after invalidation');
}
{
 const code=excerpt('async function assets(req){','async function navigate(event){');
 const p='/__talera_free/assets/'+'a'.repeat(64)+'.js';
 let network=0,pending=false,hasGrant=true;
 const cache=new Map();
 const scope={URL,Response,Request,STATIC:'test',moduleRoute:u=>u.pathname.startsWith('/__f5/'),
  read:async k=>k==='pending-logout'?pending:k==='grant'?hasGrant?{id:'test'}:null:null,
  offlineT:k=>k,
  fetch:async req=>{network++;return new Response('original code',{headers:{'cache-control':'public, max-age=31536000, immutable'}})},
  caches:{open:async()=>({match:async req=>cache.get(req.url)?.clone(),put:async(req,r)=>cache.set(req.url,r)})}
 };
 scope.boundedFetch=async (request,options,readResponse)=>readResponse(await scope.fetch(request,options));
 scope.temporaryFailure=()=>false;
 const assets=new Function('scope','with(scope){'+code+';return assets}')(scope);
 const req=new Request('https://example.invalid'+p);
 await assets(req);await assets(req);assert.equal(network,1,'warm public hash must not refetch');
 await assets(new Request(req,{cache:'reload'}));assert.equal(network,2);
 const privateCode=new Request('https://example.invalid/__f5/module.mjs');
 await assets(privateCode);await assets(privateCode);assert.equal(network,4,'protected module stays network-first');
 pending=true;assert.equal((await assets(privateCode)).status,401);assert.equal(network,4);
 cache.set(req.url,new Response('private',{headers:{'cache-control':'private,no-store'}}));
 await assets(req);assert.equal(network,5,'private cache result never eligible');
}
{
 const code=excerpt('async function navigate(event){','async function me(event){');
 let resolveFetch,markFetchStarted;
 const scope={
  URL,epoch:0,route:url=>url.pathname,offlinePage:()=>'/mijn-leven',
  finishLogout:async()=>true,unavailable:()=>new Response(null,{status:503}),
  lock:async()=>{assert.fail('A stale request may not lock the newer account')},
  boundedFetch:()=>{markFetchStarted();return new Promise(resolve=>{resolveFetch=resolve})}
 };
 const navigate=new Function('scope','with(scope){'+code+';return navigate}')(scope);
 for(const [kind,status] of [['anonymous-snapshot-only',200],['personalized-durable-account',503]]){
  const started=new Promise(resolve=>{markFetchStarted=resolve});
  const request=navigate({request:new Request('https://example.invalid/mijn-leven')});
  await started;
  scope.epoch++;
  resolveFetch(new Response('page',{headers:{'x-talera-free-f5':kind}}));
  assert.equal((await request).status,status,kind);
 }
}
console.log('TALERA_OFFLINE_PERFORMANCE_CONTROLLED_SOURCE_PASS: repeat coalesced within the current epoch, peak=3, public immutable fetch 1 instead of 2, private auth and logout preserved');

 // A03: actual backup controller account gate, simulated native IO and timers.
 // A hung response/JSON/digest cannot authorize an archive operation.
 {
 const source=readFileSync(new URL('./f5-backup-controller.mjs',import.meta.url),'utf8');
 const start=source.indexOf('const ACCOUNT_CHECK_MS='),end=source.indexOf('// Read the existing story catalogue',start);
 assert.ok(start>=0&&end>start);
 const id='11111111-1111-4111-8111-111111111111',hash=new Uint8Array(32).fill(17);
 const db='talera-free-local-'+'11'.repeat(16)+'-v1';
 let fetches=0,controller=null,resolveFetch,resolveJson,resolveDigest,mode='fetch';
 const timers=new Map();let seq=0,authorized=0;
 const set=(fn,ms)=>{timers.set(++seq,{fn,ms});return seq};
 const clear=key=>timers.delete(key);
 const tick=async()=>{for(let i=0;i<20;i++)await Promise.resolve()};
 const fire=()=>{const pair=[...timers][0];assert.equal(pair[1].ms,15000);timers.delete(pair[0]);pair[1].fn()};
 const response=()=>({ok:true,json:()=>mode==='json'?new Promise(r=>resolveJson=r):Promise.resolve({account:{id:mode==='invalid'?'bad':id}})});
 const fetch=(_url,options)=>{
  fetches++;controller=options.signal;
  assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');
  assert.equal(options.redirect,'error');
  return mode==='fetch'?new Promise(r=>resolveFetch=r):Promise.resolve(mode==='401'?{ok:false}:response());
 };
 const crypto={subtle:{digest:()=>mode==='digest'?new Promise(r=>resolveDigest=r):Promise.resolve(mode==='wrong'?new Uint8Array(32):hash)}};
 const verify=new Function('fetch','AbortController','TextEncoder','crypto','db','setTimeout','clearTimeout',
  source.slice(start,end)+';return assertCurrentAccount')(fetch,AbortController,TextEncoder,crypto,db,set,clear);
 const run=()=>verify().then(()=>{authorized++;return 'allowed'},error=>error.message);
 const p=run();await tick();fire();
 assert.equal(await p,'TALERA_BACKUP_ACCOUNT_CHECK_TIMEOUT');assert.equal(controller.aborted,true);
 assert.equal(await run(),'TALERA_BACKUP_ACCOUNT_CHECK_TIMEOUT');assert.equal(fetches,1);
 mode='valid';resolveFetch(response());await tick();assert.equal(authorized,0);
 assert.equal(await run(),'allowed');assert.equal(authorized,1);
 assert.equal(await run(),'allowed');assert.equal(fetches,3,'each new operation revalidates');
 mode='json';const body=run();await tick();fire();assert.equal(await body,'TALERA_BACKUP_ACCOUNT_CHECK_TIMEOUT');
 resolveJson({account:{id}});await tick();assert.equal(authorized,2);
 mode='digest';const digest=run();await tick();fire();assert.equal(await digest,'TALERA_BACKUP_ACCOUNT_CHECK_TIMEOUT');
 resolveDigest(hash);await tick();assert.equal(authorized,2);
 mode='401';assert.equal(await run(),'TALERA_BACKUP_SESSION_EXPIRED_REOPEN');
 mode='invalid';assert.equal(await run(),'TALERA_BACKUP_SESSION_UNVERIFIED');
 mode='wrong';assert.equal(await run(),'TALERA_BACKUP_ACCOUNT_CHANGED_REOPEN');
 mode='valid';assert.equal(await run(),'allowed');assert.equal(authorized,3);
 assert.equal(timers.size,0);
 }
 console.log('TALERA_A03_BACKUP_ACCOUNT_GATE_RECOVERY_PASS');

 // A09: the exact offline shell opener; native event and timer injection.
 {
 const code=excerpt('const SHELL_OPEN_MS=','async function read(key){');
 const timers=new Map(),requests=[];let seq=0,closed=0,created=0,aborts=0;
 const set=(fn,ms)=>{timers.set(++seq,{fn,ms});return seq};
 const clear=key=>timers.delete(key);
 const tick=async()=>{for(let i=0;i<20;i++)await Promise.resolve()};
 const fire=()=>{const pair=[...timers][0];assert.equal(pair[1].ms,15000);timers.delete(pair[0]);pair[1].fn()};
 const conn=()=>({close(){closed++},createObjectStore(name){assert.equal(name,'shell');created++}});
 const idb={open(name,version){assert.equal(name,'shell-test');assert.equal(version,1);const req={transaction:{abort(){aborts++}}};requests.push(req);return req}};
 const open=new Function('indexedDB','DB','setTimeout','clearTimeout',code+';return open')(idb,'shell-test',set,clear);
 const result=p=>p.then(value=>({value}),error=>({error:error.message}));
 const a=result(open()),b=result(open());assert.equal(requests.length,1);
 fire();assert.equal((await a).error,'TALERA_OFFLINE_SHELL_OPEN_TIMEOUT');assert.equal((await b).error,'TALERA_OFFLINE_SHELL_OPEN_TIMEOUT');
 assert.equal((await result(open())).error,'TALERA_OFFLINE_SHELL_OPEN_TIMEOUT');assert.equal(requests.length,1);
 requests[0].result=conn();requests[0].onsuccess();assert.equal(closed,1);
 const c=open(),d=open();assert.equal(requests.length,2);
 requests[1].result=conn();requests[1].onsuccess();assert.equal(await c,requests[1].result);
 await tick();assert.equal(requests.length,3);requests[2].result=conn();requests[2].onsuccess();
 assert.equal(await d,requests[2].result);assert.notEqual(await c,await d);
 const blocked=result(open());requests[3].onblocked();assert.equal((await blocked).error,'TALERA_OFFLINE_SHELL_OPEN_BLOCKED');
 requests[3].result=conn();requests[3].onupgradeneeded();assert.equal(aborts,1);assert.equal(created,0);
 requests[3].onerror();
 const initial=open();requests[4].result=conn();requests[4].onupgradeneeded();
 assert.equal(created,1);requests[4].onsuccess();assert.equal(await initial,requests[4].result);
 const failed=result(open());requests[5].error=Error('native failure');requests[5].onerror();
 assert.equal((await failed).error,'native failure');assert.equal(timers.size,0);
 // A failed shell open cannot turn into a successful cache authorization.
 const authCode=excerpt('async function auth(request){','function requiredAssets(');
 const auth=new Function('finishLogout','lock','fetch','URL','offlineT','Response','boundedFetch',
  authCode+';return auth')(async()=>true,()=>Promise.reject(Error('TALERA_OFFLINE_SHELL_OPEN_TIMEOUT')),
  ()=>{assert.ok(false,'No auth mutation without successful local lock')},URL,k=>k,Response,()=>{assert.ok(false,'No offline logout success without local lock')});
 await assert.rejects(auth({url:'https://example.invalid/api/logout'}),/TALERA_OFFLINE_SHELL_OPEN_TIMEOUT/);
 await assert.rejects(auth({url:'https://example.invalid/api/login'}),/TALERA_OFFLINE_SHELL_OPEN_TIMEOUT/);
 }
 console.log('TALERA_A09_OFFLINE_SHELL_OPEN_RECOVERY_PASS');
