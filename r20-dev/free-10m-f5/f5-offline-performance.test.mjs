// Directly execute narrow excerpts of the same service-worker runtime.
// No account data, network requests or new app. Includes account-epoch race.
import assert from 'node:assert/strict';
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
