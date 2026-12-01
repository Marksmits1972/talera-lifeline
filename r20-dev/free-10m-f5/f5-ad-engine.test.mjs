import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AD_ENGINE_DEFAULT,normalizeAdPolicy,createAdEngine} from './f5-ad-engine.mjs';
const config={enabled:true,revision:1,activeIntervalMs:100,maxPerWindow:2,windowMs:1000,
  requestTimeoutMs:30,displayTimeoutMs:30,maxSampleGapMs:100,placement:'ordinary-memory-boundary'};
const context={visible:true,online:true,active:true,permitted:true,screen:'ordinary-browse'};
const free={kind:'free',revision:1,validUntilMs:100000};
function rig(overrides={},install=true){
  let t=1000;const calls=[],metrics=[];
  const adapter={prepare:async input=>{calls.push(['prepare',Object.keys(input).sort()]);return Symbol('creative');},
    show:async (creative,input)=>{calls.push(['show',Object.keys(input).sort()]);return 'shown';},
    close:()=>calls.push(['close']),...overrides};
  const raw=createAdEngine({adapter,now:()=>t,metric:x=>metrics.push(x)});
  let current=raw.switchAccount();const g=current;
  const e={...raw,switchAccount(){current=raw.switchAccount();return current;},setContext(c,gen=current){return raw.setContext(c,gen);},opportunity(seq,gen=current){return raw.opportunity(seq,gen);}};
  if(install)e.setPolicy(config);
  e.setRight(free,g);e.setContext(context,g);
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
test('confirmed Free at a settled boundary uses only placement and abort signal; metrics are anonymous',async()=>{
  const {e,prime,calls,metrics}=rig();prime();
  assert.equal(await e.opportunity(1),'shown');assert.deepEqual(calls,[['prepare',['placement','signal']],['show',['placement','signal']],['close']]);
  assert.deepEqual(metrics,[{event:'opportunity'},{event:'request'},{event:'result',result:'shown'}]);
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
  assert.equal(e.setContext(context,g),false);e.setRight(free,next);e.setContext(context,next);prime();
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
