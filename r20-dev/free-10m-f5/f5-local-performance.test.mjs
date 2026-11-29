// Exercise the actual emitted product routines with delayed I/O and closure.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {referencePages} from './generated/public-template-map.mjs';
const load=route=>readFileSync('r20-dev/free-10m-delivery/public'+referencePages[route],'utf8');
const present=load('/present'),home=load('/mijn-leven');
const slice=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert.ok(i>=0&&j>i);return s.slice(i,j)};
const readWarm=slice(present,' async function warmFirstPhoto(memory,decodeMissingVideo=true){',' function f5ScheduleWarm(){');
let reads=0,release,revoked=[];
const store={displayUrl:async()=>{reads++;return new Promise(r=>release=r)}};
const create=new Function('store','URL','Blob',`
 const presentationLibrary=store;
 let f5PresentationClosed=false;
 const f5WarmReads=new Map();
 ${readWarm}
 return {read:warmFirstPhoto,close:()=>{f5PresentationClosed=true}};
`);
const memory={id:'pwa:local-test',_taleraLocal:true,_zeroItems:[{kind:'photo',key:'media-original'}],photos:[]};
const api=create(store,{revokeObjectURL:u=>revoked.push(u)},Blob);
const a=api.read(memory,false),b=api.read(memory,false);
assert.equal(reads,1);release('blob:one');await Promise.all([a,b]);
assert.equal(memory.image,'blob:one');assert.equal(memory._taleraFirstWarm.key,'media-original');
const late={...memory,id:'pwa:local-second',_taleraFirstWarm:null,image:null};
const c=api.read(late,false);api.close();release('blob:late');await c;
assert.deepEqual(revoked,['blob:late']);assert.equal(late.image,null);
assert.equal(late._taleraFirstWarm,null);

const display=slice(home,'const f5DisplayReads=new Map();','async function f5ReadDisplayBlob(key){');
let displayReads=0,finish;
const shared=new Function('f5ReadDisplayBlob','window',display+';return displayBlob')(
 key=>{displayReads++;return new Promise(resolve=>finish=resolve)},{addEventListener(){}});
const first=shared('one'),second=shared('one');
assert.equal(displayReads,1);const blob=new Blob(['original']);finish(blob);
assert.equal(await first,blob);assert.equal(await second,blob);
const third=shared('one');assert.equal(displayReads,2,'Do not retain stale completed reads');finish(blob);await third;
const catalog=slice(home,'let f5CatalogRead=null;','async function f5ReadCatalog(){');
let scans=0,done;
const doc={readyState:'loading'};
const list=new Function('document','f5ReadCatalog',catalog+';return list')(doc,()=>{scans++;return new Promise(r=>done=r)});
const l1=list(),l2=list();assert.equal(scans,1);done([{id:'local-test'}]);
const [rows1,rows2]=await Promise.all([l1,l2]);rows1[0].id='changed';assert.equal(rows2[0].id,'local-test');
doc.readyState='complete';const l3=list();assert.equal(scans,2);done([{id:'after-write'}]);assert.equal((await l3)[0].id,'after-write');
assert.ok(!home.includes('const prepared=await Promise.all(own.map(async m=>{'));
assert.ok(home.includes('const showCount=own.length;')&&home.includes('const candidates=memories.filter(m=>m.image||m.key);'));
const boot=slice(present,'   const center=selected?.ms??runtime.currentMemory()?.ms??Date.now();','   if(selected){');
const start=boot.indexOf('   runtime.registerMemories(memories);');assert.ok(start>=0);
const before=boot.replace(/   const primary=selected\|\|near\[0\];[\s\S]*?   runtime.registerMemories\(memories\);/,'   await Promise.all(near.map(m=>warmFirstPhoto(m,false)));\n   runtime.registerMemories(memories);');
assert.notEqual(before,boot);
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
const selected={id:'pwa:selected',ms:100,tags:[]},memories=[selected,{id:'pwa:slow',ms:99,tags:[]}];
async function measure(code){
 const state={calls:[],registered:0};const t=performance.now();
 const run=new AsyncFunction('selected','runtime','memories','warmFirstPhoto','location','URLSearchParams','f5PresentationClosed',code);
 await run(selected,{currentMemory:()=>null,registerMemories:()=>state.registered++},memories,m=>{state.calls.push(m.id);return new Promise(r=>setTimeout(r,m===selected?15:120))},{search:''},URLSearchParams,false);
 return {ms:Math.round(performance.now()-t),calls:state.calls.length,registered:state.registered};
}
const baseline=await measure(before),candidate=await measure(boot);
assert.equal(baseline.calls,2);assert.equal(candidate.calls,1);assert.equal(candidate.registered,1);
assert.ok(candidate.ms+50<baseline.ms,'Slow unrelated read must not control registration');
console.log('TALERA_PERFORMANCE_CONTROLLED_SOURCE_TEST',JSON.stringify({baseline,candidate,duplicateCoverReads:1,lateUrlRevoked:true,coalescedDisplayReads:true,bootCatalogScans:1,postBootFresh:true,syntheticDelayOnly:true}));

const topic=slice(home,'let rows=[],urls=[],active=null,lastFocused=null,homeTopicClosed=false;','const close=()=>');
const listeners={},revokedTopic=[],timers=[];
let observer;
const TopicObserver=class{
 constructor(fn){this.fn=fn;observer=this;this.nodes=new Set()}
 observe(i){this.nodes.add(i)} unobserve(i){this.nodes.delete(i)} disconnect(){this.nodes.clear()}
};
const topicApi=new Function('IntersectionObserver','sheet','window','URL','setTimeout','clearTimeout',topic+';return {queueTopicThumb,escapeUrls,retain:(url,img)=>urls.push({url,img})}')(
 TopicObserver,{}, {addEventListener:(name,fn)=>listeners[name]=fn},
 {revokeObjectURL:u=>revokedTopic.push(u)},fn=>{timers.push(fn);return timers.length},()=>{});
const tile={isConnected:true},panel={isConnected:true},discarded={isConnected:false};
let started=0,finished=[];
const work=()=>{started++;return new Promise(r=>finished.push(r))};
topicApi.retain('blob:grid',tile);topicApi.retain('blob:panel',panel);
topicApi.queueTopicThumb(tile,work,false);topicApi.queueTopicThumb(discarded,work,false);topicApi.queueTopicThumb(panel,work,true);
assert.equal(started,0);assert.ok(observer.nodes.has(panel));
timers.shift()();assert.equal(started,1);
observer.fn([{target:panel,isIntersecting:true}]);timers.shift()();assert.equal(started,2);
panel.isConnected=false;topicApi.escapeUrls();assert.deepEqual(revokedTopic,['blob:panel']);
listeners.pagehide();assert.deepEqual(revokedTopic,['blob:panel','blob:grid']);
finished.forEach(r=>r());await Promise.resolve();
console.log('TALERA_TOPIC_VISIBLE_QUEUE_AND_URL_OWNERS_PASS');
