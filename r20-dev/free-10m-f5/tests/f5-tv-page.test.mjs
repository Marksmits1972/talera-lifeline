import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {tvModule,TV_MODULE_NAMES,TV_FRAME_CSP,renderTvPresentationFrame,tvReceiverPage,installTvMenu,attachTvController} from '../f5-tv-page.mjs';
const baseOriginal='<!doctype html><html><head></head><body><div id="photoStage"></div><div id="memoryStoryScroll"></div><script>window.TaleraMemories={get:originalRead,localOnly:true};window.TaleraLibrary=window.TaleraLibraryFactory.create(window.TaleraMemories);</script><script id="original-motor">/* preserved motor */</script><script>const active={id:"m1"};let controls=[];const currentMemory=()=>active,ordinaryMemory=()=>true,ordinaryPhotoEligible=()=>true,clearOrdinaryUserPause=()=>controls.push("clear"),showPhoto=(m,i,manual)=>controls.push([m.id,i,manual]),scheduleAuto=m=>controls.push(["resume",m.id]);  function ordinarySoundHint(show){}</script><script></script><script>function existingSelection(){const selected=receivedProjection?memories[0]:isLocalId(wanted)?map.get(\'pwa:\'+wanted):null;return selected}</script></body></html>';
// Minimal exact source boundaries used by the authentic generated presenter.
const original=baseOriginal.replace('ordinaryMemory=()=>true,','ordinaryPhotoEligibleUnused=()=>true,').replace('</body>',String.raw`<script>
const fixtureShared=(()=>{
 let media=null,owner=null;
    const node=()=>{
      if(!media){
        media=document.createElement('audio');
        media.id='talera-f5-shared-audio';
      }
      return media;
    };
    const clear=()=>{if(!media)return;media.onplay=null};
    return {
      get:node,
      claim(who){owner=who;return node()},
      clear,
      isOwner(who){return owner===who},
    };
})();
function fixtureAudio(){return fixtureShared.get()}
  const ordinaryMemory=m=>!!(!document.hidden&&m&&!m._photoLoading&&true);
function fixtureNarratorCurrent(active,s,generation){
  const isCurrent=s=>active===s&&s.generation===generation&&true;
  return isCurrent(s)
}
function fixtureNarratorStop(s){
    if(s.interruptedRetryTimer)clearTimeout(s.interruptedRetryTimer);
    if(s.audio){
      s.audio.onplay=s.audio.onpause=s.audio.onended=null;
    }
}
function fixtureNarratorAttach(layer,audio,s){layer.appendChild(audio);s.audio=audio;}
function fixtureNarratorDetach(s){if(s.audio.parentElement!==document.body)document.body.appendChild(s.audio);}
</script></body>`);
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
 const paired=frame({__taleraTvTakeLibrary:()=>({}),__taleraTvTakeAudible:()=>({})}).context;
 vm.runInContext('window.__taleraTvOrdinaryControl.select("wrong",0);window.__taleraTvOrdinaryControl.select("m1",1);window.__taleraTvOrdinaryControl.resume("m1")',paired);
 assert.equal(vm.runInContext('JSON.stringify(controls)',paired),'["clear",["m1",1,true],"clear",["resume","m1"]]');
});


test('TV frame uses only the approved receiver audio, leaves it in the parent and fails closed on drift',()=>{
 const audio={id:'talera-f5-shared-audio'},library={list:async()=>[],get:async()=>null,blob:async()=>null};
 let accesses=0,current=true;
 const parent={retainedAudio:audio,__taleraTvTakeLibrary:()=>library,__taleraTvTakeAudible:()=>{accesses++;return current?audio:null}};
 const paired=frame(parent).context;
 assert.equal(vm.runInContext('fixtureAudio()',paired),audio);
 assert.equal(accesses,1);
 vm.runInContext('fixtureNarratorAttach(null,fixtureAudio(),{});fixtureNarratorDetach({audio:fixtureAudio()})',paired);
 // Revoking the current frame cannot clear or re-acquire the next frame's output.
 const callback=()=>{};audio.onplay=callback;current=false;
 vm.runInContext('fixtureShared.clear();fixtureNarratorStop({audio:window.parent.retainedAudio})',paired);
 assert.equal(audio.onplay,callback);
 assert.equal(vm.runInContext('(()=>{const s={generation:1};return fixtureNarratorCurrent(s,s,1)})()',paired),false);
 assert.throws(()=>vm.runInContext('fixtureAudio()',paired),/TV_SHARED_AUDIBLE_UNAVAILABLE/);
 // The unauthorized frame's read-only store cannot call the audio bridge.
 const unpaired=frame({__taleraTvTakeAudible:()=>{throw Error('unauthorized audio access')}}).context;
 assert.equal(unpaired.__taleraTvFrameAuthorized,false);
 const missing=frame({__taleraTvTakeLibrary:()=>library}).context;
 assert.throws(()=>vm.runInContext('fixtureAudio()',missing),/TV_SHARED_AUDIBLE_UNAVAILABLE/);
 assert.throws(()=>renderTvPresentationFrame(original.replace('layer.appendChild(audio);s.audio=audio;','return;')),/TV_SHARED_AUDIBLE_SOURCE_DRIFT/);
});
