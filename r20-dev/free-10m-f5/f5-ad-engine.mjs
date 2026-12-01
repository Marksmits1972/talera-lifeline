// Provider-neutral TALERA Free advertising policy. No I/O, DOM, account store,
// SDK or provider credentials. Included in the same Free asset build, dormant
// until the owner approves an adapter, placement policy and real rights source.
export const AD_ENGINE_DEFAULT = Object.freeze({enabled:false});
const allowedContexts = new Set(['ordinary-browse']);
const permittedPlacement = 'ordinary-memory-boundary';
const formats = new Set(['image','video','interactive']);
const modes = new Set(['personalized','non-personalized','limited']);
const validList = (value,allowed) => Array.isArray(value)&&value.length>0&&
  value.every(v=>allowed.has(v))&&new Set(value).size===value.length;
function adapterCapabilities(adapter) {
  const c=adapter?.capabilities;
  return c&&validList(c.formats,formats)&&validList(c.modes,modes)
    ? Object.freeze({formats:Object.freeze([...c.formats]),modes:Object.freeze([...c.modes])})
    : null;
}
const finite = n => typeof n === 'number' && Number.isFinite(n);
const safeInt = n => Number.isSafeInteger(n) && n > 0;
const outcomes = new Set(['shown','no-fill','error','timeout','cancelled','skipped']);
export function normalizeAdPolicy(raw) {
  // All limits must be set by an approved policy; absence means OFF.
  if (!raw || raw.enabled !== true || !safeInt(raw.revision) ||
      !safeInt(raw.activeIntervalMs) || !safeInt(raw.maxPerWindow) ||
      !safeInt(raw.windowMs) || !safeInt(raw.requestTimeoutMs) ||
      !safeInt(raw.displayTimeoutMs) || !safeInt(raw.maxSampleGapMs) ||
      raw.placement !== permittedPlacement || !formats.has(raw.format) ||
      !validList(raw.allowedModes,modes)) return AD_ENGINE_DEFAULT;
  return Object.freeze({enabled:true,revision:raw.revision,
    activeIntervalMs:raw.activeIntervalMs,maxPerWindow:raw.maxPerWindow,
    windowMs:raw.windowMs,requestTimeoutMs:raw.requestTimeoutMs,
    displayTimeoutMs:raw.displayTimeoutMs,maxSampleGapMs:raw.maxSampleGapMs,
    placement:permittedPlacement,format:raw.format,
    allowedModes:Object.freeze([...raw.allowedModes])});
}
const inactiveContext = Object.freeze({visible:false,online:false,active:false,
  permitted:false,screen:'unknown'});
function normalizeContext(c) {
  return Object.freeze({visible:c?.visible===true,online:c?.online===true,
    active:c?.active===true,permitted:c?.permitted===true,
    screen:allowedContexts.has(c?.screen)?c.screen:'unknown'});
}
const blockedConsent = Object.freeze({mode:'blocked',revision:-1,validUntilMs:0,policyRevision:0});
function normalizeConsent(value) {
  // The trusted app must validate the provider-specific permission upstream.
  // This contract is deliberately not a legal/CMP decision or raw consent token.
  return value&& (value.mode==='blocked'||modes.has(value.mode))&&
    Number.isSafeInteger(value.revision)&&value.revision>=0&&safeInt(value.policyRevision)&&
    finite(value.validUntilMs)
    ? Object.freeze({mode:value.mode,revision:value.revision,validUntilMs:value.validUntilMs,
        policyRevision:value.policyRevision}) : null;
}
const unknownRight = Object.freeze({kind:'unknown',validUntilMs:0,revision:-1});
function normalizeRight(r) {
  return r && ['free','ad-free','unknown'].includes(r.kind) &&
    Number.isSafeInteger(r.revision) && r.revision>=0 && finite(r.validUntilMs)
    ? Object.freeze({kind:r.kind,validUntilMs:r.validUntilMs,revision:r.revision})
    : unknownRight;
}
function abortError(){return Object.assign(new Error('advertisement cancelled'),{name:'AbortError'});}
function timed(task,ms,signal) {
  return new Promise((resolve,reject)=>{
    if(signal.aborted){reject(abortError());return;}
    let ended=false;
    const finish=(fn,value)=>{if(ended)return;ended=true;clearTimeout(timer);
      signal.removeEventListener('abort',onAbort);fn(value);};
    const onAbort=()=>finish(reject,abortError());
    const timer=setTimeout(()=>finish(reject,Object.assign(new Error('advertisement timeout'),{name:'TimeoutError'})),ms);
    signal.addEventListener('abort',onAbort,{once:true});
    Promise.resolve().then(()=>{if(signal.aborted)throw abortError();return task();})
      .then(v=>finish(resolve,v),e=>finish(reject,e));
  });
}
// Only trusted TALERA-owned adapters may be supplied. An adapter is not a
// third-party SDK: it must own a separately validated isolated render context,
// obey AbortSignal, and synchronously remove its creative in close(). A
// third-party implementation is intentionally absent. No private inputs pass it.
export function createAdEngine({adapter=null,now=()=>Date.now(),metric=()=>{}}={}) {
  let policy=AD_ENGINE_DEFAULT, context=inactiveContext, right=unknownRight, consent=blockedConsent;
  const capabilities=adapterCapabilities(adapter);
  let generation=0, policyRevision=0, elapsed=0, sample=null, busy=null, destroyed=false;
  let opportunities=[],lastSequence=-1;
  const report=(event,op,result)=>{try{metric(Object.freeze({event,mode:op.mode,format:op.format,
    ...(outcomes.has(result)?{result}:{})}));}catch{}};
  const clock=()=>{const t=now();return finite(t)?t:NaN;};
  const eligible=()=>!destroyed&&policy.enabled&&context.online&&context.visible&&
    context.active&&context.permitted&&allowedContexts.has(context.screen)&&right.kind==='free'&&
    clock()<right.validUntilMs&&clock()<consent.validUntilMs&&consent.policyRevision===policy.revision&&
    policy.allowedModes.includes(consent.mode)&&capabilities?.modes.includes(consent.mode)&&
    capabilities.formats.includes(policy.format)&&adapter&&typeof adapter.prepare==='function'&&
    typeof adapter.show==='function'&&typeof adapter.close==='function';
  const reset=()=>{elapsed=0;sample=null;};
  const cancel=()=>{
    const op=busy;
    if(!op)return;
    op.cancelled=true;
    op.abort.abort();
    try{adapter.close();}catch{} // isolate any adapter failure from core navigation
  };
  function sampleTime() {
    const t=clock();
    if(!eligible()||busy||!finite(t)){sample=null;return;}
    if(sample!==null){
      const delta=t-sample;
      // Do not count suspension or background time; no catch-up ad debt.
      if(delta>=0&&delta<=policy.maxSampleGapMs)elapsed=Math.min(policy.activeIntervalMs,elapsed+delta);
    }
    sample=t;
  }
  function setPolicy(raw) {
    const next=normalizeAdPolicy(raw);
    if(next.enabled&&next.revision<=policyRevision)return false;
    if(next.enabled)policyRevision=next.revision;
    policy=next;consent=blockedConsent;cancel();reset();opportunities=[];return true;
  }
  function switchAccount(){
    // Opaque local generation, never a user ID and never passed to adapter.
    generation++;right=unknownRight;consent=blockedConsent;context=inactiveContext;cancel();reset();
    opportunities=[];lastSequence=-1;return generation;
  }
  function setRight(value,accountGeneration) {
    if(destroyed||accountGeneration!==generation)return false;
    const next=normalizeRight(value);
    if(next===unknownRight){invalidateRight(accountGeneration);return false;}
    if(next.revision<right.revision)return false;
    if(next.revision===right.revision&&right.revision>=0&&
       (next.kind!==right.kind||next.validUntilMs!==right.validUntilMs))return false;
    right=next;
    if(!eligible()){cancel();reset();}
    return true;
  }
  function invalidateRight(accountGeneration){
    if(accountGeneration!==generation)return false;
    // Keep revision watermark so an old network reply cannot restore rights.
    right=Object.freeze({kind:'unknown',validUntilMs:0,revision:right.revision});
    cancel();reset();return true;
  }
  function invalidateConsent(accountGeneration) {
    if(destroyed||accountGeneration!==generation)return false;
    consent=Object.freeze({mode:'blocked',revision:consent.revision,validUntilMs:0,policyRevision:policy.revision||0});
    cancel();reset();return true;
  }
  function setConsent(value,accountGeneration) {
    if(destroyed||accountGeneration!==generation||!policy.enabled)return false;
    const next=normalizeConsent(value);
    if(!next){invalidateConsent(accountGeneration);return false;}
    if(next.policyRevision!==policy.revision||next.revision<consent.revision)return false;
    if(next.revision===consent.revision){
      // A newer explicit revision is needed to restore an invalidated permission.
      if(next.mode===consent.mode&&next.validUntilMs===consent.validUntilMs)return true;
      invalidateConsent(accountGeneration);return false;
    }
    consent=next;cancel();reset();
    if(eligible())sample=clock();
    return true;
  }
  function setContext(value,accountGeneration) {
    if(destroyed||accountGeneration!==generation)return false;
    // Capture only known booleans/enums. Do not retain caller's DOM, URL or media.
    sampleTime();context=normalizeContext(value);
    if(!eligible()){cancel();sample=null;}
    else if(!busy)sample=clock();
    return true;
  }
  function tick(){if(!eligible()){cancel();sample=null;}else sampleTime();}
  async function opportunity(sequence,accountGeneration) {
    if(destroyed||accountGeneration!==generation)return 'skipped';
    // A settled, conscious transition must be signalled by the existing app.
    // A local monotone counter deduplicates events without a memory ID.
    if(!Number.isSafeInteger(sequence)||sequence<0||sequence<=lastSequence)return 'skipped';
    lastSequence=sequence;tick();
    if(!eligible()||busy||elapsed<policy.activeIntervalMs)return 'skipped';
    const t=clock();
    opportunities=opportunities.filter(v=>t-v<policy.windowMs&&t>=v);
    if(opportunities.length>=policy.maxPerWindow)return 'skipped';
    // Cap *attempts*, including failures/no-fill, so no fill does not retry each swipe.
    opportunities.push(t);reset();
    const op={generation,revision:policy.revision,consentRevision:consent.revision,
      mode:consent.mode,format:policy.format,abort:new AbortController(),cancelled:false};
    busy=op;report('opportunity',op);
    const current=()=>busy===op&&!op.cancelled&&!op.abort.signal.aborted&&
      op.generation===generation&&op.revision===policy.revision&&op.consentRevision===consent.revision&&eligible();
    const input=Object.freeze({placement:permittedPlacement,mode:op.mode,format:op.format,signal:op.abort.signal});
    const remaining=()=>Math.max(1,Math.min(right.validUntilMs,consent.validUntilMs)-clock());
    let result='skipped';
    try{
      if(!current()){result='cancelled';return result;}
      report('request',op);
      const creative=await timed(()=>{if(!current())throw abortError();return adapter.prepare(input);},Math.min(policy.requestTimeoutMs,remaining()),op.abort.signal);
      if(!current()){result='cancelled';return result;}
      if(creative==null){result='no-fill';return result;}
      // The adapter's opaque handle stays in this operation, never metric data.
      // Re-check inside the scheduled task to cover cancellation in a microtask.
      result=await timed(()=>{if(!current())throw abortError();return adapter.show(creative,input);},
        Math.min(policy.displayTimeoutMs,remaining()),op.abort.signal);
      result=current()&&result==='shown'?'shown':current()?'error':'cancelled';
      return result;
    } catch(e) {
      result=op.cancelled||e?.name==='AbortError'?'cancelled':e?.name==='TimeoutError'?'timeout':'error';
      return result;
    } finally {
      op.abort.abort();
      try{adapter.close();}catch{}
      if(busy===op){busy=null;reset();if(eligible())sample=clock();}
      report('result',op,result);
    }
  }
  function destroy(){destroyed=true;cancel();reset();}
  return Object.freeze({setPolicy,switchAccount,setRight,invalidateRight,setConsent,invalidateConsent,setContext,tick,opportunity,destroy});
}

// Browser lifecycle coordinator for the SAME TALERA shell. Not auto-started:
// the verified existing app must explicitly supply the account/right reader,
// context and a settled transition. It must not pass memory IDs or media.
// Disablement creates no listener, interval, rights request, SDK or ad request.
export function createAdBrowserRuntime({win,doc,policy:raw,readRight,adapter,now=()=>Date.now(),metric}={}) {
  const policy=normalizeAdPolicy(raw);
  if(!policy.enabled||!win||!doc||typeof readRight!=='function'||
     !adapterCapabilities(adapter)||!adapter||typeof adapter.prepare!=='function'||typeof adapter.show!=='function'||
     typeof adapter.close!=='function')return null;
  const engine=createAdEngine({adapter,now,metric});
  engine.setPolicy(policy);
  let gen=engine.switchAccount(), signedIn=false, stopped=false, suspended=false;
  let screen=inactiveContext, request=null, validUntil=0, refreshAllowed=false, lastBoundary=-1;
  let pendingNewRight=false;
  const browserAvailable=()=>!stopped&&!suspended&&doc.hidden===false&&win.navigator?.onLine===true;
  const applyContext=()=>engine.setContext({
    visible:browserAvailable()&&screen.visible,online:browserAvailable()&&screen.online,
    active:signedIn&&screen.active&&!pendingNewRight,
    permitted:screen.permitted,screen:screen.screen
  },gen);
  const cancelRead=()=>{const op=request;request=null;pendingNewRight=false;op?.abort.abort();};
  function blockRight(){engine.invalidateRight(gen);validUntil=0;applyContext();}
  async function refresh() {
    if(!signedIn||!browserAvailable())return false;
    if(request)return request.promise;
    if(!refreshAllowed)return false;
    refreshAllowed=false;
    const op={generation:gen,abort:new AbortController(),promise:null};
    request=op;pendingNewRight=true;applyContext();
    op.promise=(async()=>{
      try{
        const rawRight=await timed(()=>readRight({signal:op.abort.signal}),policy.requestTimeoutMs,op.abort.signal);
        if(request!==op||op.generation!==gen||!signedIn||!browserAvailable())return false;
        const right=normalizeRight(rawRight);
        if(right===unknownRight||right.validUntilMs<=now()||!engine.setRight(right,gen)){
          blockRight();return false;
        }
        validUntil=right.validUntilMs;refreshAllowed=true;return true;
      }catch{
        if(request===op&&op.generation===gen)blockRight();
        return false;
      }finally{
        if(request===op){request=null;pendingNewRight=false;applyContext();}
      }
    })();
    return op.promise;
  }
  function accountChanged(active) {
    if(stopped)return null;
    cancelRead();gen=engine.switchAccount();signedIn=active===true;
    screen=inactiveContext;validUntil=0;lastBoundary=-1;refreshAllowed=signedIn;
    applyContext();if(signedIn)void refresh();return gen;
  }
  function setBrowseContext(value,accountGeneration) {
    if(stopped||accountGeneration!==gen)return false;
    screen=normalizeContext(value);applyContext();return true;
  }
  // A trusted consent authority must signal changes promptly. No CMP, SDK,
  // identity or raw consent strings are accepted by the coordinator.
  function setAdConsent(value,accountGeneration) {
    if(stopped||accountGeneration!==gen||!signedIn)return false;
    return engine.setConsent(value,gen);
  }
  function invalidateAdConsent(accountGeneration) {
    if(stopped||accountGeneration!==gen||!signedIn)return false;
    return engine.invalidateConsent(gen);
  }
  // Trusted payment/rights source calls this when a verified right might have
  // changed. Abort previous refresh first; no old reply may win a race.
  function rightMayHaveChanged(accountGeneration){
    if(stopped||accountGeneration!==gen||!signedIn)return Promise.resolve(false);
    cancelRead();refreshAllowed=true;pendingNewRight=true;applyContext();
    if(!browserAvailable()){blockRight();return Promise.resolve(false);}
    return refresh();
  }
  function onInactive(){
    suspended=true;cancelRead();applyContext();refreshAllowed=signedIn;
    // Do not discard the revision watermark, and do not request on a hidden page.
  }
  function onActive(){
    if(doc.hidden||win.navigator?.onLine!==true)return;
    suspended=false;refreshAllowed=signedIn;applyContext();if(signedIn)void refresh();
  }
  function onVisibility(){if(doc.hidden)onInactive();else onActive();}
  const bindings=[[doc,'visibilitychange',onVisibility],[win,'offline',onInactive],
    [win,'online',onActive],[win,'pagehide',onInactive],[win,'pageshow',onActive]];
  for(const [target,event,fn] of bindings)target.addEventListener(event,fn);
  const ticket=win.setInterval(()=>{
    applyContext();engine.tick();
  },Math.max(1,Math.min(1000,Math.floor(policy.maxSampleGapMs/2))));
  async function settledBoundary(boundarySequence,accountGeneration) {
    if(stopped||!signedIn||accountGeneration!==gen||!Number.isSafeInteger(boundarySequence)||
       boundarySequence<0||boundarySequence<=lastBoundary)return 'skipped';
    lastBoundary=boundarySequence;
    if(!browserAvailable()||
       !screen.active||!screen.visible||!screen.online||!screen.permitted||screen.screen!=='ordinary-browse')return 'skipped';
    if(request)return 'skipped';
    if(validUntil<=now()){
      // At most one expiry refresh; no repeated reads on every swipe if it fails.
      if(refreshAllowed)void refresh();
      return 'skipped';
    }
    refreshAllowed=true;applyContext();
    return engine.opportunity(boundarySequence,gen);
  }
  function stop(){
    if(stopped)return;stopped=true;cancelRead();
    win.clearInterval(ticket);
    for(const [target,event,fn] of bindings)target.removeEventListener(event,fn);
    engine.destroy();
  }
  return Object.freeze({accountChanged,setBrowseContext,setAdConsent,invalidateAdConsent,rightMayHaveChanged,settledBoundary,stop});
}
