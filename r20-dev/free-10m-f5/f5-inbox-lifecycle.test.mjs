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
 const context=vm.createContext({window,AbortController,JSON,Error,setTimeout,clearTimeout,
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
  const f=fixture(),pending=f.request(),caught=assert.rejects(pending,/INBOX_READ_CANCELLED/);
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

function localReadFixture(inboxSource){
 const controls={remote:[],names:[],local:[],received:[],navigations:[],closed:0,epoch:1};
 class Node {
  constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.style={};this.textContent='';this.listeners={};this.disabled=false}
  append(...children){this.children.push(...children)}
  prepend(child){this.children=this.children.filter(x=>x!==child);this.children.unshift(child)}
  remove(){this.removed=true}
  replaceChildren(...children){this.children=children}
  setAttribute(){}
  addEventListener(type,fn){this.listeners[type]=fn}
  querySelectorAll(tag){return this.children.flatMap(n=>[...(n.tagName===tag?[n]:[]),...n.querySelectorAll(tag)])}
 }
 const body=new Node('body'),state={open:true,view:'messages',account:{id:'A'}};
 const pending=list=>new Promise((resolve,reject)=>list.push({resolve,reject}));
 const receive={openReceivedStore:async()=>({list:()=>pending(controls.local),close(){controls.closed++}}),
  receivedTransport(){return {}},receiveInternalShare:(entry)=>{controls.received.push(entry);return pending(controls.receipt||(controls.receipt=[]))}};
 const rpc=(a,e,p)=>pending(p.includes('people')?controls.names:controls.remote);
 const marker='async function taleraInboxRpc(';
 const begin=inboxSource.indexOf(marker),end=inboxSource.indexOf('async function taleraInboxLocal',begin);
 const prefix=inboxSource.slice(0,begin);
 // Native fetch/account/lifetime checks are tested by the existing RPC tests.
 const snippet=prefix+'const taleraInboxRpc=rpc;\n'+inboxSource.slice(end);
 const api=new Function('state','document','window','body','t','location','taleraReceive','rpc','AbortController',
  'let authEpoch=1;'+snippet+'\nreturn {render:taleraRenderInbox,data:taleraInboxData,clear:taleraClearInbox,switchAccount(){authEpoch++;state.account={id:"B"};taleraClearInbox()}}')(
   state,{createElement:tag=>new Node(tag)},{TaleraI18n:{language:'nl'},addEventListener(){}},body,k=>k,
   {assign:url=>controls.navigations.push(url)},receive,rpc,AbortController);
 const root=()=>body.children.filter(x=>!x.removed).at(0);
 return {controls,api,root,buttons:()=>root().querySelectorAll('button'),status:()=>root().children[1].textContent,
  heading:()=>root().children[2].children[0]?.children[0]?.children[0]?.textContent};
}
const tickInbox=async()=>{for(let i=0;i<30;i++)await Promise.resolve()};
const localInboxRow={key:'local1',sender:'sender',senderName:'Saved sender',createdAt:1,expiresAt:Date.now()+60000,unread:true,content:{title:'Local title',eventDate:'2020-01-01'}};
async function proveLocalInbox(inboxSource,assert){
 const f=localReadFixture(inboxSource);f.api.render();const unread=f.api.data();await tickInbox();
 assert.equal(f.controls.local.length,1,'same local scan for list and badge');
 f.controls.local[0].resolve([localInboxRow]);await tickInbox();
 assert.equal(f.controls.remote.length,1);assert.equal(f.controls.names.length,1);
 assert.equal(f.buttons().length,1);assert.equal(f.buttons()[0].dataset.internalReceived,'local1');assert.equal(f.heading(),'Saved sender');
 assert.equal(f.status(),'menu.internal.loading');
 // A held names lookup cannot block the server list, either.
 f.controls.remote[0].resolve({items:[{...localInboxRow,key:'server2',createdAt:2,title:'Remote title'},{...localInboxRow,title:'Wrong remote duplicate'}],next:null});
 await tickInbox();assert.equal((await unread).length,2);
 assert.deepEqual(f.buttons().map(x=>x.dataset.internalReceived),['server2','local1']);assert.equal(f.status(),'');
 const first=f.buttons()[0];f.controls.names[0].resolve({items:[{id:'sender',name:'Remote sender'}],next:null});await tickInbox();
 assert.equal(f.heading(),'Remote sender');assert.equal(f.buttons()[0],first,'name update does not replace button');
 // A stale local or network result cannot repaint after account change.
 const stale=localReadFixture(inboxSource);stale.api.render();await tickInbox();
 stale.controls.local[0].resolve([localInboxRow]);await tickInbox();assert.equal(stale.buttons().length,1);
 const old=stale.root();stale.api.switchAccount();stale.api.render();await tickInbox();
 stale.controls.remote[0].resolve({items:[{...localInboxRow,key:'old-account'}],next:null});
 stale.controls.names[0].resolve({items:[{id:'sender',name:'Old account'}],next:null});await tickInbox();
 assert.equal(old.removed,true);assert.equal(stale.buttons().length,0);
 stale.controls.local[1].resolve([]);await tickInbox();stale.controls.remote[1].reject(Error('offline'));await tickInbox();
 assert.equal(stale.status(),'menu.storage.checkError1','no false empty inbox on remote error');
 stale.controls.names[1].resolve({items:[],next:null});await tickInbox();
 // While the user opens a local memory, merging a late list must not reset
 // the disabled buttons or overwrite the receive progress.
 const busy=localReadFixture(inboxSource);busy.api.render();await tickInbox();busy.controls.local[0].resolve([localInboxRow]);await tickInbox();
 const click=busy.buttons()[0].listeners.click();await tickInbox();
 assert.equal(busy.controls.received.length,1);assert.equal(busy.buttons()[0].disabled,true);
 busy.controls.remote[0].resolve({items:[{...localInboxRow,key:'server3',createdAt:3}],next:null});await tickInbox();
 assert.equal(busy.buttons().length,1);assert.equal(busy.status(),'menu.internal.receiveProgress');
 busy.controls.receipt[0].reject(Error('receive failed'));await click;
 assert.equal(busy.buttons().length,2);assert.equal(busy.status(),'menu.internal.receiveError');
 assert.ok(busy.buttons().every(x=>!x.disabled));busy.controls.names[0].resolve({items:[],next:null});await tickInbox();
}

test('generated inbox local rows and remote metadata are independent, guarded by account and current view',async()=>{
 const begin=source.indexOf('let taleraInboxPanel=null,'),end=source.indexOf('const compactStorageLabels=',begin);
 assert.ok(begin>=0&&end>begin);
 await proveLocalInbox(source.slice(begin,end),assert);
});

test('optional inbox network deadline releases a view without accumulating retired native reads',async()=>{
 const window=new EventTarget(),timers=new Map(),requests=[];let seq=0,epoch=1;
 const context=vm.createContext({window,AbortController,JSON,Error,
  inboxCurrent:(a,e)=>a==='synthetic-A'&&e===epoch,
  setTimeout:(fn,ms)=>{timers.set(++seq,{fn,ms});return seq},
  clearTimeout:id=>timers.delete(id),
  // Deliberately ignore abort, to prove the waiter and native ownership are separate.
  fetch:(path,opts)=>new Promise(resolve=>requests.push({path,opts,resolve}))});
 vm.runInContext(snippet+'\nglobalThis.call=taleraInboxRpc;',context);
 const request=()=>context.call('synthetic-A',epoch,'/api/internal-share',{action:'list',direction:'in',after:null});
 const tick=async()=>{for(let i=0;i<30;i++)await Promise.resolve()};
 const fire=()=>{const pair=[...timers][0];assert.equal(pair[1].ms,15000);timers.delete(pair[0]);pair[1].fn()};
 const a=request(),b=request(),aError=assert.rejects(a,/INBOX_READ_TIMEOUT/),bError=assert.rejects(b,/INBOX_READ_TIMEOUT/);
 assert.equal(requests.length,1);fire();await Promise.all([aError,bError]);
 assert.equal(requests[0].opts.signal.aborted,true);
 await assert.rejects(request(),/INBOX_READ_TIMEOUT/);assert.equal(requests.length,1);
 requests[0].resolve({ok:true,json:async()=>({ok:true,items:[{key:'late'}]})});await tick();
 const retry=request();assert.equal(requests.length,2);
 requests[1].resolve({ok:true,json:async()=>({ok:true,items:[]})});assert.equal((await retry).ok,true);
 const late=request(),caught=assert.rejects(late,/INBOX_READ_CANCELLED/);
 window.dispatchEvent(new Event('pagehide'));await caught;
 assert.equal(requests[2].opts.signal.aborted,true);window.dispatchEvent(new Event('pageshow'));
 await assert.rejects(request(),/INBOX_READ_CANCELLED/);assert.equal(requests.length,3);
 requests[2].resolve({ok:true,json:async()=>({ok:true,items:[]})});await tick();
 const fresh=request();requests[3].resolve({ok:true,json:async()=>({ok:true,items:[]})});assert.equal((await fresh).ok,true);
 assert.equal(timers.size,0);
});
