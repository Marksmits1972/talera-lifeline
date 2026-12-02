import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {cancelDepartingInboxReads} from './f5-account-switch-guard.mjs';
import {verifiedPublicScripts} from './generated/public-template-map.mjs';

const uri=verifiedPublicScripts['/__clean/menu-integration.mjs'];
const source=readFileSync(new URL('../free-10m-delivery/public'+uri,import.meta.url),'utf8');
assert.equal(createHash('sha256').update(source).digest('hex')+'.mjs',uri.split('/').at(-1));
const start=source.indexOf('let taleraInboxReadLifetime=new AbortController();');
const end=source.indexOf('async function taleraInboxLocal',start);
assert.ok(start>=0&&end>start,'generated menu must contain lifetime guard');
const snippet=source.slice(start,end);
const oldSnippet=`async function taleraInboxRpc(account,epoch,path,input){
 if(!inboxCurrent(account,epoch))throw Error('ACCOUNT_CHANGED');
 const r=await fetch(path,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json','x-talera-expected-account':account},body:JSON.stringify(input)});
 const data=await r.json().catch(()=>null);
 if(!inboxCurrent(account,epoch)||!r.ok||!data?.ok)throw Error('INBOX_UNAVAILABLE');
 return data;
}
`;

function fixture(){
 const window=new EventTarget();let requests=[],epoch=1,account='synthetic-A',respond;
 const context=vm.createContext({window,AbortController,JSON,Error,
  inboxCurrent:(a,e)=>a===account&&e===epoch,
  fetch:(path,opts)=>{
   requests.push([path,opts]);
   return new Promise((resolve,reject)=>{
    opts.signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true});
    respond=(r={ok:true,json:async()=>({ok:true,items:[]})})=>resolve(r);
   });
  }});
 vm.runInContext(snippet+'\nglobalThis.call=taleraInboxRpc;',context);
 const request=(a=account,e=epoch,path='/api/internal-share',input={action:'list',direction:'in',after:null})=>context.call(a,e,path,input);
 return {window,requests,request,respond:(...args)=>respond(...args),switchAccount:()=>{epoch++;account='synthetic-B'}};
}

test('the exact generated inbox RPC matches the minimal source edit and rejects drift',()=>{
 assert.equal(cancelDepartingInboxReads(oldSnippet),snippet);
 assert.throws(()=>cancelDepartingInboxReads(snippet),/INBOX_READ_LIFETIME_SOURCE_DRIFT/);
 assert.throws(()=>cancelDepartingInboxReads(oldSnippet.replace('const r=await fetch','const r=await other')),/INBOX_READ_LIFETIME_SOURCE_DRIFT/);
 assert.throws(()=>cancelDepartingInboxReads(oldSnippet+oldSnippet),/INBOX_READ_LIFETIME_SOURCE_DRIFT/);
});

test('read-only inbox request retains credentials, private cache and expected-account checks',async()=>{
 const f=fixture(),pending=f.request();
 assert.equal(f.requests.length,1);
 const [path,opts]=f.requests[0];
 assert.equal(path,'/api/internal-share');
 assert.equal(opts.credentials,'same-origin');assert.equal(opts.cache,'no-store');
 assert.equal(opts.method,'POST');assert.equal(opts.headers['x-talera-expected-account'],'synthetic-A');
 assert.deepEqual(JSON.parse(opts.body),{action:'list',direction:'in',after:null});
 f.respond();assert.equal((await pending).ok,true);
 await assert.rejects(f.request('wrong'),/ACCOUNT_CHANGED/);assert.equal(f.requests.length,1);
});

for(const type of ['beforeunload','pagehide']){
 test(type+' cancels an in-flight read; no new request before pageshow; fresh same-account read after restore',async()=>{
  const f=fixture(),pending=f.request(),caught=assert.rejects(pending,/aborted/);
  f.window.dispatchEvent(new Event(type));await caught;
  assert.equal(f.requests[0][1].signal.aborted,true);
  await assert.rejects(f.request(),/INBOX_READ_CANCELLED/);
  assert.equal(f.requests.length,1);
  f.window.dispatchEvent(new Event('pageshow'));
  const restored=f.request();assert.equal(f.requests.length,2);
  assert.notEqual(f.requests[1][1].signal,f.requests[0][1].signal);
  f.respond();assert.equal((await restored).ok,true);
 });
}

test('late response after account switch must not be used',async()=>{
 const f=fixture(),pending=f.request();f.switchAccount();f.respond();
 await assert.rejects(pending,/INBOX_UNAVAILABLE/);
});

test('if page departs during response JSON parsing, the result must not be used',async()=>{
 const f=fixture(),pending=f.request();let release,started;
 const parsing=new Promise(r=>started=r);
 f.respond({ok:true,json:()=>{started();return new Promise(r=>release=r)}});
 await parsing;f.window.dispatchEvent(new Event('pagehide'));
 release({ok:true,items:[{key:'synthetic'}]});
 await assert.rejects(pending,/INBOX_READ_CANCELLED/);
});
