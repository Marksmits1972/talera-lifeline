import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {tvModule,TV_MODULE_NAMES,TV_FRAME_CSP,renderTvPresentationFrame,tvReceiverPage,tvLanguageModule,installTvMenu,attachTvController} from '../f5-tv-page.mjs';
import {translate} from '../f5-language.mjs';
const baseOriginal='<!doctype html><html><head></head><body><div id="photoStage"></div><div id="memoryStoryScroll"></div><script>window.TaleraMemories={get:originalRead,localOnly:true};window.TaleraLibrary=window.TaleraLibraryFactory.create(window.TaleraMemories);</script><script id="original-motor">/* preserved motor */</script><script>const active={id:"m1"};let controls=[];const currentMemory=()=>active,ordinaryMemory=()=>true,ordinaryPhotoEligible=()=>true,clearOrdinaryUserPause=()=>controls.push("clear"),showPhoto=(m,i,manual)=>controls.push([m.id,i,manual]),scheduleAuto=m=>controls.push(["resume",m.id]);  function ordinarySoundHint(show){}</script><script></script><script>function existingSelection(){const selected=receivedProjection?memories[0]:isLocalId(wanted)?map.get(\'pwa:\'+wanted):null;return selected}</script></body></html>';
// Minimal exact source boundaries used by the authentic generated presenter.
const original=baseOriginal.replace('ordinaryMemory=()=>true,','ordinaryPhotoEligibleUnused=()=>true,').replace('</body>',String.raw`<script>
const fixtureMotor=id=>{
 let media=null,owner=null;
    const node=()=>{
      if(!media){
        media=document.createElement('audio');
        media.id=id;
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
};
const fixturePresent=fixtureMotor("talera-f5-present-audio");
const fixtureNarrator=fixtureMotor("talera-f5-narrator-audio");
function fixtureAudio(){return fixtureNarrator.get()}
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
 const calls=[],created=[],revoked=[],events=new Map();
 class FrameBlob extends Blob {}
 const context=vm.createContext({parent,Blob:FrameBlob,navigator:{storage,serviceWorker:{register(){calls.push('serviceWorker')}}},
  indexedDB:{open(){calls.push('DB')}},localStorage:{getItem(){calls.push('localStorage')}},sessionStorage:{getItem(){calls.push('sessionStorage')}},
  caches:{open(){calls.push('cache')}},
  URL:{createObjectURL(blob){assert.ok(blob instanceof FrameBlob);created.push(blob);return 'blob:frame-'+created.length},revokeObjectURL(url){revoked.push(url)}},
  addEventListener(name,fn){events.set(name,fn)},
  TaleraLibraryFactory:{create:store=>store},
  document:{documentElement:{classList:{add(){calls.push('visible')}}},addEventListener(){}}
 });
 vm.runInContext('window=globalThis',context);
 for(const script of scripts(renderTvPresentationFrame(original)))vm.runInContext(script,context);
 return {context,calls,created,revoked,events};
}
test('exact static module allowlist, no data URLs and receiver from same app',()=>{
 for(const file of TV_MODULE_NAMES)assert.ok(tvModule('/__f5/tv/'+file));
 for(const path of ['/__f5/tv/../f5-worker.mjs','/__f5/tv/f5-worker.mjs','/__f5/tv/f5-tv-ui.mjs/extra','/__f5/tv/f5-tv-ui.mjs?x=1'])assert.equal(tvModule(path),false);
 const page=tvReceiverPage();
 const nl=tvReceiverPage('nl');assert.match(nl,/<html lang="nl">/);assert.match(nl,/>Open TALERA op je telefoon</);assert.match(nl,/>Verbinden</);assert.match(nl,/>Bevestigen</);assert.match(nl,/>Stoppen</);
 const tvPacks=JSON.parse(tvLanguageModule().slice('export const languageCatalog=Object.freeze('.length,-3));
 assert.equal(tvPacks.nl['tv.controller.heading'],'Presenteren op TV');
 assert.ok(Object.values(tvPacks).every(pack=>Object.keys(pack).every(key=>key.startsWith('tv.'))));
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
 assert.equal(await context.TaleraLibrary.displayUrl('private'),null);
 await assert.rejects(context.TaleraLibrary.save({}));
 assert.throws(()=>context.indexedDB.open('private'));
 assert.throws(()=>context.navigator.storage.getDirectory());
 assert.throws(()=>context.navigator.serviceWorker.register('/sw.js'));
 assert.deepEqual(calls,[]);
});
test('TV photo URLs use the frame native Blob realm, preserve exact bytes, revoke on departure and reject stale reads',async()=>{
 const original=new Blob(['original-photo'],{type:'image/jpeg'});let active=true,resolveLate;
 const library={list:async()=>[],get:async()=>null,blob:async key=>key==='photo'?original:key==='late'?new Promise(resolve=>resolveLate=resolve):null,
  mediaUrl:async()=> 'blob:original-video',displayUrl:async()=>{throw Error('PARENT_PHOTO_URL_MUST_NOT_BE_USED')}};
 const {context,created,revoked}=frame({__taleraTvTakeLibrary:()=>active?library:null});
 const store=context.TaleraLibrary;
 assert.equal(context.__taleraTvPictureState(),'not-requested');
 assert.equal(await store.displayUrl('photo'),'blob:frame-1');
 assert.equal(context.__taleraTvPictureState(),'received');
 assert.equal(created[0].type,original.type);assert.equal(await created[0].text(),await original.text());
 assert.equal(await store.mediaUrl('video'),'blob:original-video');
 assert.equal(await store.displayUrl('private'),null);assert.equal(context.__taleraTvPictureState(),'missing');
 const late=store.displayUrl('late');assert.equal(context.__taleraTvPictureState(),'receiving');
 active=false;context.__taleraTvReleaseDisplayUrls();resolveLate(original);
 assert.equal(await late,null);assert.equal(created.length,1);assert.deepEqual(revoked,['blob:frame-1']);
 assert.equal(await store.displayUrl('photo'),null);
 context.__taleraTvReleaseDisplayUrls();assert.deepEqual(revoked,['blob:frame-1']);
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
test('renderer fails closed on source drift, menu patch only adds authenticated Settings entry',()=>{
 assert.throws(()=>renderTvPresentationFrame(original.replace('  function ordinarySoundHint(show){','function wrong(){')));
 assert.throws(()=>renderTvPresentationFrame(original.replace('localOnly:true','localOnly:false')));
 assert.throws(()=>renderTvPresentationFrame(original.replace('id="photoStage"','id="other"')));
 const menu=`function render(){body.innerHTML=html+notice();taleraCleanFreeMenu();taleraRenderPeopleView();taleraRenderInbox();body.scrollTop=0;}function click(button){if(button.dataset.view){go(button.dataset.view);return}}
 if(['hub','account','login','privacy','messages','settings','people','mine','shared','subscription','help','language','storage'].includes(requestedMenu))open(requestedMenu);
 document.documentElement.dataset.taleraMoreMenu='mounted';`;
 const next=installTvMenu(menu);
 assert.ok(next.includes("state.view==='settings'"));assert.ok(next.includes("state.account"));
 assert.ok(next.includes("has('received')"));assert.ok(next.includes("option('tv'"));assert.ok(next.includes("close();window.__taleraTvControllerOpen()"));
 assert.ok(next.includes("location.assign('/present?talera_menu=tv')"));
 assert.ok(next.includes("talera:tv-controller-ready"));
 assert.ok(!next.includes('[data-view="mine"]'));
 assert.doesNotThrow(()=>new vm.Script(next));
 assert.throws(()=>installTvMenu('unrecognized source'));
 assert.match(attachTvController('<body></body>'),/f5-tv-ui\.mjs/);
});

test('Settings TV visibility and handoff are account-, route- and readiness-bound',()=>{
 const fixture=String.raw`
 function render(){if(!state.open)return;body.innerHTML=html+notice();taleraCleanFreeMenu();taleraRenderPeopleView();taleraRenderInbox();body.scrollTop=0;}
 function click(button){if(button.dataset.view){go(button.dataset.view);return}}
 const requestedMenu=new URLSearchParams(location.search).get('talera_menu');
 if(['hub','account','login','privacy','messages','settings','people','mine','shared','subscription','help','language','storage'].includes(requestedMenu))open(requestedMenu);
 document.documentElement.dataset.taleraMoreMenu='mounted';
 `;
 function setup(path,search='',account=null,ready=false){
  const events=new Map(),calls=[];
  const storage={after(node){body.rows.push(node)}};
  const state={open:true,view:'hub',account};
  const body={rows:[],set innerHTML(value){this.rows=[]},querySelector:selector=>selector==='[data-view="storage"]'&&state.view==='settings'?storage:null};
  const location={pathname:path,search,assign:url=>calls.push(['navigate',url])};
  const cx=vm.createContext({state,location,URLSearchParams,body,html:'',notice:()=>'',taleraCleanFreeMenu(){},taleraRenderPeopleView(){},taleraRenderInbox(){},
   option:(view,icon,label,sub)=>[view,icon,label,sub],go:view=>{state.view=view;calls.push(['go',view]);vm.runInContext('render()',cx)},
   open:view=>{state.view=view;state.open=true;vm.runInContext('render()',cx)},close:()=>{state.open=false;calls.push(['close'])},
   history:{state:null,replaceState(_,title,url){location.search='';calls.push(['replace',url])}},
   document:{documentElement:{dataset:{}},createElement:()=>({content:{},set innerHTML(value){this.content.firstElementChild=value}}),
    addEventListener:(name,fn)=>events.set(name,fn)},
   t:key=>translate('nl',key),TaleraI18n:{language:'nl'},TaleraLibrary:{},__taleraMoreMenu:{state:()=>({accountId:state.account?.id||null})}
  });
  vm.runInContext('window=globalThis',cx);
  if(ready)cx.__taleraTvControllerOpen=()=>calls.push(['controller']);
  vm.runInContext(installTvMenu(fixture),cx);
  return {state,body,calls,location,cx,render:()=>vm.runInContext('render()',cx),click:view=>vm.runInContext('click({dataset:{view:'+JSON.stringify(view)+'}})',cx),event:name=>events.get(name)?.(),ready:()=>{cx.__taleraTvControllerOpen=()=>calls.push(['controller']);events.get('talera:tv-controller-ready')?.()}};
 }
 const own={id:'owner'};
 const home=setup('/mijn-leven','',own);
 assert.deepEqual(home.body.rows,[]);
 home.click('settings');
 assert.equal(home.body.rows.length,1);assert.equal(home.body.rows[0][0],'tv');assert.equal(home.body.rows[0][2],'Presenteren');
 home.click('tv');assert.deepEqual(home.calls.at(-1),['navigate','/present?talera_menu=tv']);
 const guest=setup('/mijn-leven');guest.click('settings');assert.equal(guest.body.rows.length,0);
 guest.click('tv');assert.ok(!guest.calls.some(c=>c[0]==='navigate'));
 const received=setup('/present','?received='+'a'.repeat(64),own,true);received.click('settings');
 assert.equal(received.body.rows.length,0);received.click('tv');assert.ok(!received.calls.some(c=>c[0]==='controller'));
 const present=setup('/present','',own);present.click('settings');assert.equal(present.body.rows.length,0);
 present.ready();assert.equal(present.body.rows[0][2],'Presenteren');present.click('tv');
 assert.deepEqual(present.calls.slice(-2),[['close'],['controller']]);
 const handoff=setup('/present','?talera_menu=tv');
 handoff.ready();assert.ok(!handoff.calls.some(c=>c[0]==='controller'));
 handoff.state.account=own;handoff.render(); // load(settings) can win the auth-ready race
 assert.deepEqual(handoff.calls,[['replace','/present'],['close'],['controller']]);
 handoff.event('talera:auth-ready');handoff.ready();assert.equal(handoff.calls.filter(c=>c[0]==='controller').length,1);
 const canceled=setup('/present','?talera_menu=tv',own);canceled.state.open=false;canceled.ready();
 assert.ok(!canceled.calls.some(c=>c[0]==='controller'));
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
 const audio={id:'talera-f5-narrator-audio'},present={id:'talera-f5-present-audio'},library={list:async()=>[],get:async()=>null,blob:async()=>null};
 let accesses=0,current=true;
 const parent={retainedAudio:audio,__taleraTvTakeLibrary:()=>current?library:null,__taleraTvTakeAudible:(_caller,id)=>{accesses++;return current?[audio,present].find(node=>node.id===id):null}};
 const paired=frame(parent).context;
 assert.equal(vm.runInContext('fixtureAudio()',paired),audio);
 assert.equal(vm.runInContext('fixturePresent.get()',paired),present);
 assert.notEqual(present,audio);
 assert.equal(accesses,2);
 vm.runInContext('fixtureNarratorAttach(null,fixtureAudio(),{});fixtureNarratorDetach({audio:fixtureAudio()})',paired);
 // Revoking the current frame cannot clear or re-acquire the next frame's output.
 const callback=()=>{};audio.onplay=callback;current=false;
 vm.runInContext('fixtureNarrator.clear();fixtureNarratorStop({audio:window.parent.retainedAudio})',paired);
 assert.equal(audio.onplay,callback);
 assert.equal(vm.runInContext('(()=>{const s={generation:1};return fixtureNarratorCurrent(s,s,1)})()',paired),false);
 assert.throws(()=>vm.runInContext('fixtureAudio()',paired),/TV_MOTOR_AUDIO_UNAVAILABLE/);
 // The unauthorized frame's read-only store cannot call the audio bridge.
 const unpaired=frame({__taleraTvTakeAudible:()=>{throw Error('unauthorized audio access')}}).context;
 assert.equal(unpaired.__taleraTvFrameAuthorized,false);
 const missing=frame({__taleraTvTakeLibrary:()=>library}).context;
 assert.throws(()=>vm.runInContext('fixtureAudio()',missing),/TV_MOTOR_AUDIO_UNAVAILABLE/);
 assert.throws(()=>renderTvPresentationFrame(original.replace('layer.appendChild(audio);s.audio=audio;','return;')),/TV_MOTOR_AUDIO_SOURCE_DRIFT/);
});

test('receiver retires audio and distinguishes missing, hidden and actually loaded TV images',async()=>{
 const source=readFileSync(new URL('../f5-tv-ui.mjs',import.meta.url),'utf8');
 const start=source.indexOf('function receiverUi(){'),end=source.indexOf('function controllerUi(){');
 assert.ok(start>=0&&end>start,'Actual receiver source boundary');
 class Node {
  constructor(tag){this.tagName=tag;this.children=[];this.handlers=new Map();this.attrs=new Map();this.style={};this.paused=true;this.ended=false;this.currentSrc='';this.plays=0;this.contentWindow={}}
  addEventListener(name,fn){this.handlers.set(name,fn)}
  setAttribute(name,value){this.attrs.set(name,value)}
  async fire(name){await this.handlers.get(name)?.({isTrusted:true})}
  appendChild(node){node.parent=this;this.children.push(node);return node}
  append(node){this.appendChild(node)}
  remove(){if(this.parent){this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null}}
  get isConnected(){return !!this.parent}
  set src(value){this.attrs.set('src',value);this.currentSrc=value}
  get src(){return this.attrs.get('src')??''}
  getAttribute(name){return this.attrs.get(name)??null}
  hasAttribute(name){return this.attrs.has(name)}
  removeAttribute(name){this.attrs.delete(name)}
  pause(){this.paused=true}
  play(){this.paused=false;this.plays++;return Promise.resolve()}
  // Deliberately model a browser that keeps the historical currentSrc string.
  load(){}
  querySelectorAll(){return []}
 }
 const body=new Node('body'),nodes=Object.fromEntries(['status','qr','code','confirm','start','stop','stage','wait'].map(n=>['talera-tv-'+n,new Node(n)]));
 const revoked=new Set(),library={},labels=()=>key=>translate('nl',key),timers=new Map();
 let callbacks,serial=0,now=0,timerSerial=0;
 const session={approved:false,close(){this.approved=false;callbacks.onClosed()}};
 const ctx=vm.createContext({document:{body,addEventListener(){}},addEventListener(){},labels,el:tag=>new Node(tag),by:id=>nodes[id],
  Blob,setTimeout,clearTimeout,Date:class extends Date{static now(){return now}},
  setInterval:fn=>{timers.set(++timerSerial,fn);return timerSerial},clearInterval:id=>timers.delete(id),
  URL:{createObjectURL:()=> 'blob:prime-'+(++serial),revokeObjectURL:url=>revoked.add(url)},
  openTvPresentationReceiver:async options=>(callbacks=options,session),drawTvPairingQR(){}});
 vm.runInContext('window=globalThis',ctx);
 vm.runInContext(source.slice(start,end)+'\nreceiverUi();',ctx);
 assert.equal(body.children.length,0,'No receiver audio before explicit confirmation');
 await nodes['talera-tv-start'].fire('click');
 callbacks.onVerification('123456',()=>{session.approved=true;callbacks.onReady(library);callbacks.onSelection()});
 await nodes['talera-tv-confirm'].fire('click');
 await new Promise(resolve=>setImmediate(resolve));
 const [audio,voice]=body.children,stage=nodes['talera-tv-stage'],first=stage.children[0];
 assert.equal(audio.tagName,'audio');assert.equal(audio.plays,1);
 assert.equal(voice.tagName,'audio');assert.equal(voice.plays,1);
 assert.ok(revoked.has('blob:prime-2'));assert.equal(voice.hasAttribute('src'),false);
 assert.equal(ctx.__taleraTvTakeAudible(first.contentWindow,voice.id),voice);
 assert.equal(ctx.__taleraTvTakeAudible(first.contentWindow,'unknown'),null);
 assert.ok(revoked.has('blob:prime-1'));assert.equal(audio.hasAttribute('src'),false);
 assert.equal(ctx.__taleraTvTakeAudible(first.contentWindow,audio.id),audio);
 audio.src='blob:memory-one';audio.paused=false;callbacks.onSelection();
 const second=stage.children[0];
 assert.notEqual(first,second);assert.equal(first.isConnected,false);
 assert.equal(body.children[0],audio,'Retain the presentation element across frames');
 assert.equal(ctx.__taleraTvTakeAudible(second.contentWindow,voice.id),voice);
 assert.equal(ctx.__taleraTvTakeAudible(first.contentWindow,audio.id),null);
 assert.equal(ctx.__taleraTvTakeAudible(second.contentWindow,audio.id),audio);
 assert.ok(revoked.has('blob:memory-one'));assert.equal(audio.paused,true);assert.equal(audio.hasAttribute('src'),false);
 // A connected iframe is NOT a successful image. Inspect real code's
 // bounded status transition without touching the parent audio path.
 callbacks.onSelection({id:'local-photo',items:[{key:'pic',kind:'photo'}]});
 const third=stage.children[0],w=third.contentWindow;
 const tick=()=>{for(const t of [...timers.values()])t()};
 now=13000;tick();assert.equal(stage.children[1].textContent,translate('nl','tv.receiver.presentationNotOpen')+' (TV-1)');
 w.__taleraTvFrameAuthorized=true;w.__taleraTvPictureState=()=> 'receiving';tick();
 assert.equal(stage.children[1].textContent,translate('nl','tv.receiver.photoNotReceived')+' (TV-3)');
 w.__taleraTimelineRuntime={currentMemory:()=>({storyId:'local-photo',image:'blob:frame-1'})};
 w.__taleraTvPictureState=()=> 'missing';tick();assert.equal(stage.children[1].textContent,translate('nl','tv.receiver.photoCannotOpen')+' (TV-4)');
 const img={src:'blob:frame-1',complete:true,naturalWidth:400,naturalHeight:300,getBoundingClientRect:()=>({width:400,height:300})};
 third.contentDocument={getElementById:()=>({querySelectorAll:()=>[img]})};
 let visible=false;w.getComputedStyle=()=>({display:'block',visibility:visible?'visible':'hidden',opacity:'1'});
 w.__taleraTvPictureState=()=> 'received';tick();assert.equal(stage.children[1].textContent,translate('nl','tv.receiver.photoNotVisible')+' (TV-5)');
 visible=true;tick();assert.equal(stage.children.length,1);assert.equal(timers.size,0);
 let released=0;w.__taleraTvReleaseDisplayUrls=()=>released++;
 audio.src='blob:memory-two';audio.paused=false;
 await nodes['talera-tv-stop'].fire('click');
 assert.equal(released,1);
 assert.ok(revoked.has('blob:memory-two'));assert.equal(audio.paused,true);
 assert.equal(audio.hasAttribute('src'),false);assert.equal(audio.isConnected,false);
 assert.equal(body.children.length,0);assert.equal(stage.children.length,0);
 assert.equal(ctx.__taleraTvTakeAudible(third.contentWindow,audio.id),null);
});
