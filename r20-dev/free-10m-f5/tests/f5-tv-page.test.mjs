import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {tvModule,TV_MODULE_NAMES,TV_FRAME_CSP,renderTvPresentationFrame,tvReceiverPage,installTvMenu,attachTvController} from '../f5-tv-page.mjs';
const original='<!doctype html><html><head></head><body><div id="photoStage"></div><div id="memoryStoryScroll"></div><script>window.TaleraMemories={get:originalRead,localOnly:true};window.TaleraLibrary=window.TaleraLibraryFactory.create(window.TaleraMemories);</script><script id="original-motor">/* preserved motor */</script><script>const active={id:"m1"};let controls=[];const currentMemory=()=>active,ordinaryMemory=()=>true,ordinaryPhotoEligible=()=>true,clearOrdinaryUserPause=()=>controls.push("clear"),showPhoto=(m,i,manual)=>controls.push([m.id,i,manual]),scheduleAuto=m=>controls.push(["resume",m.id]);  function ordinarySoundHint(show){}</script><script></script><script>function existingSelection(){const selected=receivedProjection?memories[0]:isLocalId(wanted)?map.get(\'pwa:\'+wanted):null;return selected}</script></body></html>';
const scripts=html=>[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
function frame(parent,storage={getDirectory(){throw Error('original')}}){
 const calls=[];
 class FrameBlob extends Blob {}
 const context=vm.createContext({parent,Blob:FrameBlob,navigator:{storage,serviceWorker:{register(){calls.push('serviceWorker')}}},
  indexedDB:{open(){calls.push('DB')}},localStorage:{getItem(){calls.push('localStorage')}},sessionStorage:{getItem(){calls.push('sessionStorage')}},
  caches:{open(){calls.push('cache')}},
  TaleraLibraryFactory:{create:store=>store},
  document:{documentElement:{classList:{add(){calls.push('visible')}}},addEventListener(){}}
 });
 vm.runInContext('window=globalThis',context);
 for(const script of scripts(renderTvPresentationFrame(original)))vm.runInContext(script,context);
 return {context,calls};
}
test('exact static module allowlist, no data URLs and receiver from same app',()=>{
 for(const file of TV_MODULE_NAMES)assert.ok(tvModule('/__f5/tv/'+file));
 for(const path of ['/__f5/tv/../f5-worker.mjs','/__f5/tv/f5-worker.mjs','/__f5/tv/f5-tv-ui.mjs/extra','/__f5/tv/f5-tv-ui.mjs?x=1'])assert.equal(tvModule(path),false);
 const page=tvReceiverPage();
 assert.match(page,/id="talera-tv-qr"/);assert.match(page,/src="\/__f5\/tv\/f5-tv-ui.mjs"/);
 assert.doesNotMatch(page,/https?:\/\//);
 assert.match(TV_FRAME_CSP,/connect-src blob:/);assert.match(TV_FRAME_CSP,/frame-ancestors 'self'/);
 assert.match(TV_FRAME_CSP,/worker-src 'none'/);
});
test('existing stage and motor remain; standalone frame has empty/read-only library',async()=>{
 const html=renderTvPresentationFrame(original);
 assert.ok(html.includes('<div id="photoStage"></div>'));assert.ok(html.includes('<script id="original-motor">/* preserved motor */</script>'));
 const {context,calls}=frame({});
 assert.equal(context.__taleraTvFrameAuthorized,false);
 assert.equal((await context.TaleraLibrary.list()).length,0);
 assert.equal(await context.TaleraLibrary.blob('private'),null);
 await assert.rejects(context.TaleraLibrary.save({}));
 assert.throws(()=>context.indexedDB.open('private'));
 assert.throws(()=>context.navigator.storage.getDirectory());
 assert.throws(()=>context.navigator.serviceWorker.register('/sw.js'));
 assert.deepEqual(calls,[]);
});
test('only paired parent supplies scoped library; its native IDs and blob preserved',async()=>{
 const originalBlob=new Blob(['original'],{type:'image/jpeg'});
 const library={list:async()=>[{id:'canonical-id'}],get:async id=>({id}),blob:async()=>originalBlob,mediaUrl:async()=>null,displayUrl:async()=>null};
 const {context,calls}=frame({__taleraTvTakeLibrary:()=>library});
 assert.equal(context.__taleraTvFrameAuthorized,true);
 assert.equal((await context.TaleraGuestOneMemory.list())[0].id,'canonical-id');
 const actual=await context.TaleraLibrary.blob('media-id');
 assert.ok(actual instanceof context.Blob);
 assert.notEqual(actual,originalBlob);
 assert.equal(actual.type,originalBlob.type);
 assert.equal(await actual.text(),await originalBlob.text());
 await assert.rejects(context.TaleraLibrary.remove('canonical-id'));
 assert.deepEqual(calls,['visible']);
});
test('guard failure does not connect even when parent offers a library',async()=>{
 let accessed=false;
 const bad=Object.freeze({getDirectory(){}});
 const {context}=frame({__taleraTvTakeLibrary:()=>{accessed=true;return {}}},bad);
 assert.equal(context.__taleraTvFrameAuthorized,false);
 assert.equal(accessed,false);
 assert.equal((await context.TaleraLibrary.list()).length,0);
});
test('renderer fails closed on source drift, menu patch only adds authenticated present entry',()=>{
 assert.throws(()=>renderTvPresentationFrame(original.replace('  function ordinarySoundHint(show){','function wrong(){')));
 assert.throws(()=>renderTvPresentationFrame(original.replace('localOnly:true','localOnly:false')));
 assert.throws(()=>renderTvPresentationFrame(original.replace('id="photoStage"','id="other"')));
 const menu='function render(){body.innerHTML=html+notice();taleraCleanFreeMenu();taleraRenderPeopleView();taleraRenderInbox();body.scrollTop=0;}function click(button){if(button.dataset.view){go(button.dataset.view);return}}';
 const next=installTvMenu(menu);
 assert.ok(next.includes("location.pathname==='/present'"));assert.ok(next.includes("state.account"));
 assert.ok(next.includes("has('received')"));assert.ok(next.includes("option('tv'"));assert.ok(next.includes("close();window.__taleraTvControllerOpen();return"));
 assert.throws(()=>installTvMenu('unrecognized source'));
 assert.match(attachTvController('<body></body>'),/f5-tv-ui\.mjs/);
});

test('TV-only controls clear the existing ordinary pause and resume without skipping',()=>{
 const unpaired=frame({}).context;
 vm.runInContext('window.__taleraTvOrdinaryControl.select("m1",1);window.__taleraTvOrdinaryControl.resume("m1")',unpaired);
 assert.equal(vm.runInContext('JSON.stringify(controls)',unpaired),'[]');
 const paired=frame({__taleraTvTakeLibrary:()=>({})}).context;
 vm.runInContext('window.__taleraTvOrdinaryControl.select("wrong",0);window.__taleraTvOrdinaryControl.select("m1",1);window.__taleraTvOrdinaryControl.resume("m1")',paired);
 assert.equal(vm.runInContext('JSON.stringify(controls)',paired),'["clear",["m1",1,true],"clear",["resume","m1"]]');
});

