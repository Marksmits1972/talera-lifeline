import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AD_ENGINE_DEFAULT,normalizeAdPolicy,createAdEngine,createAdBrowserRuntime} from './f5-ad-engine.mjs';
const config={enabled:true,revision:1,activeIntervalMs:100,maxPerWindow:2,windowMs:1000,
  requestTimeoutMs:30,displayTimeoutMs:30,maxSampleGapMs:100,placement:'ordinary-memory-boundary',format:'image',allowedModes:['personalized','non-personalized','limited']};
const context={visible:true,online:true,active:true,permitted:true,screen:'ordinary-browse'};
const free={kind:'free',revision:1,validUntilMs:100000};
const permission={mode:'non-personalized',revision:1,validUntilMs:100000,policyRevision:1};
const capabilities={formats:['image','video','interactive'],modes:['personalized','non-personalized','limited']};
function rig(overrides={},install=true){
  let t=1000;const calls=[],metrics=[];
  const adapter={capabilities,prepare:async input=>{calls.push(['prepare',Object.keys(input).sort()]);return Symbol('creative');},
    show:async (creative,input)=>{calls.push(['show',Object.keys(input).sort()]);return 'shown';},
    close:()=>calls.push(['close']),...overrides};
  const raw=createAdEngine({adapter,now:()=>t,metric:x=>metrics.push(x)});
  let current=raw.switchAccount();const g=current;
  const e={...raw,switchAccount(){current=raw.switchAccount();return current;},setContext(c,gen=current){return raw.setContext(c,gen);},opportunity(seq,gen=current){return raw.opportunity(seq,gen);}};
  if(install)e.setPolicy(config);
  e.setRight(free,g);e.setConsent(permission,g);e.setContext(context,g);
  const step=(ms=100)=>{t+=ms;e.tick();};
  const prime=()=>step();
  return {e,g,calls,metrics,step,prime};
}
test('missing policy always OFF; malformed setting cannot enable',async()=>{
  assert.equal(normalizeAdPolicy(null),AD_ENGINE_DEFAULT);
  assert.equal(normalizeAdPolicy({...config,requestTimeoutMs:0}),AD_ENGINE_DEFAULT);
  for(const x of [undefined,{}, {...config,placement:'recording'}])assert.equal(normalizeAdPolicy(x),AD_ENGINE_DEFAULT);
  const {e,prime,calls}=rig({},false);prime();assert.equal(await e.opportunity(1),'skipped');assert.deepEqual(calls,[]);
});
test('confirmed Free at a settled boundary uses only format, mode, placement and abort signal; metrics are anonymous',async()=>{
  const {e,prime,calls,metrics}=rig();prime();
  assert.equal(await e.opportunity(1),'shown');assert.deepEqual(calls,[['prepare',['format','mode','placement','signal']],['show',['format','mode','placement','signal']],['close']]);
  assert.deepEqual(metrics,[{event:'opportunity',mode:'non-personalized',format:'image'},{event:'request',mode:'non-personalized',format:'image'},{event:'result',mode:'non-personalized',format:'image',result:'shown'}]);
  assert.equal(await e.opportunity(1),'skipped');
});
test('paid and unknown rights, invalid status, expiry, blocked screens and offline never request',async()=>{
  for(const [right,ctx] of [[{kind:'ad-free',revision:2,validUntilMs:100000},context],[{kind:'unknown',revision:2,validUntilMs:100000},context],
    [{...free,revision:2,validUntilMs:1000},context],[free,{...context,online:false}],[free,{...context,visible:false}],
    [free,{...context,permitted:false}],[free,{...context,screen:'recording'}],[free,{...context,screen:'presentation'}],
    [free,{...context,screen:'guest'}],[free,{...context,screen:'checkout'}]]){
    const {e,g,prime,calls}=rig();e.setRight(right,g);e.setContext(ctx);prime();
    assert.equal(await e.opportunity(1),'skipped');assert.deepEqual(calls,[]);
  }
});
test('background and suspended time cannot form an ad debt',async()=>{
  const {e,step,calls}=rig();step(5000);assert.equal(await e.opportunity(1),'skipped');
  e.setContext({...context,visible:false});step(5000);e.setContext(context);
  step(40);assert.equal(await e.opportunity(2),'skipped');step(60);
  assert.equal(await e.opportunity(3),'shown');assert.equal(calls.filter(x=>x[0]==='prepare').length,1);
});
test('no fill is capped and never immediately retries even with rapid swipes',async()=>{
  const {e,prime,calls,step}=rig({prepare:async()=>{calls.push(['prepare']);return null;}});
  prime();assert.equal(await e.opportunity(1),'no-fill');assert.equal(await e.opportunity(2),'skipped');
  prime();assert.equal(await e.opportunity(3),'no-fill');prime();assert.equal(await e.opportunity(4),'skipped');
  step(1000);assert.equal(await e.opportunity(5),'no-fill');assert.equal(calls.filter(x=>x[0]==='prepare').length,3);
});
test('upgrade cancels in-flight request and ignores late creative; stale rights rejected',async()=>{
  let done, started;
  const ready=new Promise(r=>started=r);
  const {e,g,prime,calls}=rig({prepare:()=>{started();return new Promise(r=>done=r);}});
  prime();const p=e.opportunity(1);await ready;
  assert.equal(await e.opportunity(2),'skipped');
  assert.equal(e.setRight({kind:'ad-free',revision:2,validUntilMs:100000},g),true);
  done('late');assert.equal(await p,'cancelled');assert.equal(e.setRight(free,g),false);
  prime();assert.equal(await e.opportunity(3),'skipped');assert.equal(calls.some(x=>x[0]==='show'),false);
});
test('account generation prevents old account reply from restoring Free',async()=>{
  const {e,g,calls,prime}=rig();const next=e.switchAccount();assert.equal(e.setRight(free,g),false);
  e.setContext(context);prime();assert.equal(await e.opportunity(1),'skipped');
  e.setRight({kind:'ad-free',revision:9,validUntilMs:100000},next);prime();assert.equal(await e.opportunity(2),'skipped');assert.deepEqual(calls,[]);
});
test('emergency disable closes current creative and does not resume a stale policy',async()=>{
  let shown;const started=new Promise(r=>shown=r);
  const {e,prime,calls}=rig({show:()=>{shown();return new Promise(()=>{});}});
  prime();const pending=e.opportunity(1);await started;
  e.setPolicy(AD_ENGINE_DEFAULT);assert.equal(await pending,'cancelled');
  assert.equal(e.setPolicy(config),false);prime();assert.equal(await e.opportunity(2),'skipped');assert.ok(calls.some(x=>x[0]==='close'));
});
test('request timeout, provider exceptions and display timeout cannot block use',async()=>{
  for(const [adapter,result] of [[{prepare:()=>new Promise(()=>{})},'timeout'],
    [{prepare:()=>{throw Error('vendor');}},'error'],[{show:()=>new Promise(()=>{})},'timeout']]){
    const {e,prime,calls}=rig(adapter);prime();assert.equal(await e.opportunity(1),result);assert.ok(calls.some(x=>x[0]==='close'));
    assert.equal(await e.opportunity(2),'skipped');
  }
});
test('expiry/consent withdrawal/hidden tab cancel current operation',async()=>{
  for(const cancel of [(e,g)=>e.invalidateRight(g),e=>e.setContext({...context,permitted:false}),e=>e.setContext({...context,visible:false}),e=>e.destroy()]){
    let start;const started=new Promise(r=>start=r);
    const {e,g,prime,calls}=rig({prepare:()=>{start();return new Promise(()=>{});}});
    prime();const operation=e.opportunity(1);await started;cancel(e,g);assert.equal(await operation,'cancelled');
    assert.equal(calls.some(x=>x[0]==='show'),false);
  }
});

test('late boundary and stale view from previous account are ignored',async()=>{
  const {e,g,prime,calls}=rig();const next=e.switchAccount();
  assert.equal(e.setContext(context,g),false);e.setRight(free,next);e.setConsent(permission,next);e.setContext(context,next);prime();
  assert.equal(await e.opportunity(1,g),'skipped');assert.equal(await e.opportunity(1,next),'shown');
  assert.equal(calls.filter(x=>x[0]==='prepare').length,1);
});
test('right expiry while pending aborts before any creative can display',async()=>{
  let begin;const started=new Promise(r=>begin=r);
  const {e,g,prime,step,calls}=rig({prepare:()=>{begin();return new Promise(()=>{});}});
  e.setRight({kind:'free',revision:2,validUntilMs:1150},g);e.setContext(context);prime();
  const p=e.opportunity(1);await started;step(100);assert.equal(await p,'cancelled');
  assert.equal(calls.some(x=>x[0]==='show'),false);
});

test('malformed current-account right fails closed without restoring stale entitlement',async()=>{
  const {e,g,prime,calls}=rig();
  assert.equal(e.setRight({kind:'invalid'},g),false);prime();
  assert.equal(await e.opportunity(1),'skipped');assert.equal(e.setRight(free,g),false);
  assert.deepEqual(calls,[]);
});

function shellRig({rawPolicy=config,readRight,overrideAdapter={}}={}){
  let time=1000,inc=0,current=free;
  const calls=[],reads=[],intervals=new Map();
  const win=new EventTarget(),doc=new EventTarget();
  doc.hidden=false;win.navigator={onLine:true};
  win.setInterval=(fn,ms)=>{intervals.set(++inc,{fn,ms});return inc;};
  win.clearInterval=id=>intervals.delete(id);
  const adapter={capabilities,prepare:async input=>{calls.push(['prepare',Object.keys(input).sort()]);return {};},
    show:async (creative,input)=>{calls.push(['show',Object.keys(input).sort()]);return 'shown';},
    close:()=>calls.push(['close']),...overrideAdapter};
  const runtime=createAdBrowserRuntime({win,doc,policy:rawPolicy,adapter,now:()=>time,
    readRight:async input=>{reads.push(Object.keys(input));return readRight?readRight(input):current;}});
  const step=(ms=50)=>{time+=ms;for(const {fn} of intervals.values())fn();};
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  return {runtime,win,doc,calls,reads,intervals,step,flush,setRight:r=>current=r};
}
test('disabled browser runtime does not register timers, request rights or contact provider',async()=>{
  const rig=shellRig({rawPolicy:AD_ENGINE_DEFAULT});
  assert.equal(rig.runtime,null);assert.equal(rig.intervals.size,0);
  rig.doc.dispatchEvent(new Event('visibilitychange'));rig.win.dispatchEvent(new Event('online'));
  await rig.flush();assert.deepEqual(rig.reads,[]);assert.deepEqual(rig.calls,[]);
});
test('browser runtime requires signed-in account and confirmed right; uses one rights read for multiple boundaries',async()=>{
  const {runtime,reads,calls,step,flush,intervals}=shellRig();
  assert.equal(await runtime.settledBoundary(1,0),'skipped');assert.equal(reads.length,0);
  const generation=runtime.accountChanged(true);runtime.setAdConsent(permission,generation);runtime.setBrowseContext(context,generation);await flush();
  step();step();assert.equal(await runtime.settledBoundary(1,generation),'shown');
  assert.equal(await runtime.settledBoundary(1,generation),'skipped');
  step();step();assert.equal(await runtime.settledBoundary(2,generation),'shown');
  assert.deepEqual(reads,[['signal']]);assert.equal(calls.filter(x=>x[0]==='prepare').length,2);
  runtime.stop();assert.equal(intervals.size,0);assert.equal(await runtime.settledBoundary(3,generation),'skipped');
});
test('visibility/offline stops requests; stale account data cannot resume ads',async()=>{
  let finish;const {runtime,win,doc,reads,calls,step,flush}=shellRig({readRight:()=>new Promise(r=>finish=r)});
  const first=runtime.accountChanged(true);runtime.setAdConsent(permission,first);runtime.setBrowseContext(context,first);await flush();
  const old=finish;
  doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));
  const second=runtime.accountChanged(true);runtime.setAdConsent(permission,second);runtime.setBrowseContext(context,second);
  old(free);await flush();step();step();
  assert.equal(await runtime.settledBoundary(1,second),'skipped');assert.equal(reads.length,1);
  assert.equal(runtime.setBrowseContext(context,first),false);
  doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));await flush();finish({kind:'ad-free',revision:2,validUntilMs:100000});await flush();
  step();step();assert.equal(await runtime.settledBoundary(2,second),'skipped');assert.deepEqual(calls,[]);
  win.navigator.onLine=false;win.dispatchEvent(new Event('offline'));await flush();assert.equal(reads.length,2);
  runtime.stop();
});
test('payment revalidation aborts in-flight ad and prevents late creative from showing',async()=>{
  let late,start;const started=new Promise(r=>start=r);
  const {runtime,reads,calls,step,flush,setRight}=shellRig({overrideAdapter:{prepare:()=>{start();return new Promise(r=>late=r);}}});
  const gen=runtime.accountChanged(true);runtime.setAdConsent(permission,gen);runtime.setBrowseContext(context,gen);await flush();step();step();
  const pending=runtime.settledBoundary(1,gen);await started;
  setRight({kind:'ad-free',revision:2,validUntilMs:100000});
  assert.equal(await runtime.rightMayHaveChanged(gen),true);late({});
  assert.equal(await pending,'cancelled');step();step();assert.equal(await runtime.settledBoundary(2,gen),'skipped');
  assert.equal(calls.some(x=>x[0]==='show'),false);assert.equal(reads.length,2);runtime.stop();
});
test('failed right refresh is fail-closed and rapid swipes do not trigger repeated API reads',async()=>{
  const {runtime,reads,calls,step,flush}=shellRig({readRight:async()=>{throw Error('offline auth');}});
  const gen=runtime.accountChanged(true);runtime.setAdConsent(permission,gen);runtime.setBrowseContext(context,gen);await flush();
  for(let i=1;i<=20;i++){step();assert.equal(await runtime.settledBoundary(i,gen),'skipped');}
  assert.equal(reads.length,1);assert.deepEqual(calls,[]);runtime.stop();
});

test('explicit format/mode policy and compatible adapter required; no silent fallback',async()=>{
  for(const x of [{...config,format:'banner'},{...config,allowedModes:[]},{...config,allowedModes:['personalized','personalized']},{...config,allowedModes:['unknown']}])
    assert.equal(normalizeAdPolicy(x),AD_ENGINE_DEFAULT);
  for(const caps of [undefined,{formats:['video'],modes:['non-personalized']},{formats:['image'],modes:['personalized']}]){
    const {e,prime,calls}=rig({capabilities:caps});prime();
    assert.equal(await e.opportunity(1),'skipped');assert.deepEqual(calls,[]);
  }
  const {e,g,prime,calls}=rig();
  e.setPolicy({...config,revision:2,allowedModes:['personalized']});
  e.setConsent({...permission,policyRevision:2},g);prime();
  assert.equal(await e.opportunity(1),'skipped');assert.deepEqual(calls,[]);
});
test('all supported mode/format combinations send only enumerated fields',async()=>{
  for(const mode of capabilities.modes)for(const format of capabilities.formats){
    const supplied=[];
    const {e,g,prime}=rig({prepare:async input=>{supplied.push(input);return {};},show:async (_,input)=>{supplied.push(input);return 'shown';}});
    assert.equal(e.setPolicy({...config,revision:2,format}),true);
    assert.equal(e.setConsent({...permission,revision:2,policyRevision:2,mode,
      rawToken:'private',email:'private',memoryId:'private',interests:['private']},g),true);
    prime();assert.equal(await e.opportunity(1),'shown');assert.equal(supplied.length,2);
    for(const input of supplied){
      assert.deepEqual(Object.keys(input).sort(),['format','mode','placement','signal']);
      assert.equal(input.mode,mode);assert.equal(input.format,format);assert.ok(Object.isFrozen(input));
    }
  }
});
test('no permission, blocked, invalid or expired permission never requests, even confirmed Free',async()=>{
  for(const consent of [null,{...permission,mode:'blocked',revision:2},
    {...permission,mode:'invalid',revision:2},{...permission,validUntilMs:1000,revision:2}]){
    const {e,g,prime,calls}=rig();e.setConsent(consent,g);prime();
    assert.equal(await e.opportunity(1),'skipped');assert.deepEqual(calls,[]);
  }
  const {e,g,prime,calls}=rig();e.setPolicy({...config,revision:2});prime();
  assert.equal(await e.opportunity(1),'skipped');assert.deepEqual(calls,[]);
  assert.equal(e.setConsent(permission,g),false);
});
test('withdrawal during prepare cancels; stale permission cannot restart; newer revision starts at next eligible boundary',async()=>{
  let begin,late;const started=new Promise(r=>begin=r);
  let count=0;const {e,g,prime,calls}=rig({prepare:()=>{if(++count===1){begin();return new Promise(r=>late=r);}return {};}});
  prime();const op=e.opportunity(1);await started;
  assert.equal(e.invalidateConsent(g),true);late({});assert.equal(await op,'cancelled');
  assert.equal(e.setConsent(permission,g),false);prime();
  assert.equal(await e.opportunity(2),'skipped');
  assert.equal(e.setConsent({...permission,revision:2},g),true);
  assert.equal(await e.opportunity(3),'skipped');prime();assert.equal(await e.opportunity(4),'shown');
  assert.equal(count,2);assert.equal(calls.filter(x=>x[0]==='show').length,1);
});
test('mode revision during visible creative closes it, no reuse with different mode',async()=>{
  let begin;const started=new Promise(r=>begin=r);
  const {e,g,prime,calls}=rig({show:()=>{begin();return new Promise(()=>{});}});
  prime();const op=e.opportunity(1);await started;
  assert.equal(e.setConsent({...permission,revision:2,mode:'limited'},g),true);
  assert.equal(await op,'cancelled');assert.ok(calls.some(x=>x[0]==='close'));
  assert.equal(e.setConsent(permission,g),false);
  assert.equal(await e.opportunity(2),'skipped');
});
test('expiry of consent during prepare cancels before show',async()=>{
  let begin;const started=new Promise(r=>begin=r);
  const {e,g,prime,step,calls}=rig({prepare:()=>{begin();return new Promise(()=>{});}});
  e.setConsent({...permission,revision:2,validUntilMs:1150},g);prime();
  const op=e.opportunity(1);await started;step(100);
  assert.equal(await op,'cancelled');assert.equal(calls.some(x=>x[0]==='show'),false);
});
test('account or policy change invalidates permission; old account/policy cannot restore',async()=>{
  const {e,g,prime,calls}=rig();const next=e.switchAccount();e.setRight(free,next);e.setContext(context,next);
  assert.equal(e.setConsent(permission,g),false);prime();assert.equal(await e.opportunity(1),'skipped');
  e.setConsent(permission,next);e.setPolicy({...config,revision:2});
  assert.equal(e.setConsent({...permission,revision:99},next),false);
  prime();assert.equal(await e.opportunity(2),'skipped');assert.deepEqual(calls,[]);
  e.setConsent({...permission,policyRevision:2},next);prime();assert.equal(await e.opportunity(3),'shown');
});
test('runtime requires explicit permission; Free Plus remains blocked even with valid personalized mode',async()=>{
  const {runtime,step,flush,setRight,calls}=shellRig();
  const gen=runtime.accountChanged(true);runtime.setBrowseContext(context,gen);await flush();
  step();step();assert.equal(await runtime.settledBoundary(1,gen),'skipped');
  runtime.setAdConsent({...permission,mode:'personalized'},gen);
  setRight({kind:'ad-free',revision:2,validUntilMs:100000});
  await runtime.rightMayHaveChanged(gen);step();step();
  assert.equal(await runtime.settledBoundary(2,gen),'skipped');assert.deepEqual(calls,[]);
  runtime.stop();
});
test('browser runtime permission revocation during request cancels independently of rights refresh',async()=>{
  let begin,late;const started=new Promise(r=>begin=r);
  const {runtime,step,flush,calls,reads}=shellRig({overrideAdapter:{prepare:()=>{begin();return new Promise(r=>late=r);}}});
  const gen=runtime.accountChanged(true);runtime.setAdConsent(permission,gen);runtime.setBrowseContext(context,gen);await flush();
  step();step();const op=runtime.settledBoundary(1,gen);await started;
  assert.equal(runtime.invalidateAdConsent(gen),true);late({});assert.equal(await op,'cancelled');
  assert.equal(runtime.setAdConsent(permission,gen),false);step();step();
  assert.equal(await runtime.settledBoundary(2,gen),'skipped');
  assert.equal(calls.some(x=>x[0]==='show'),false);assert.equal(reads.length,1);runtime.stop();
});
