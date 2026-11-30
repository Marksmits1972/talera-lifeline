// Controlled gesture tests on the EXACT generated Mine HTML in the existing
// integrated artifact, plus source-drift/route checks. No browser claims.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {improveExistingHomeSheet} from './f5-home-sheet-gesture.mjs';
const root=process.env.TALERA_HOME_SHEET_PACKAGE_DIR||'.';
const localControl=process.env.TALERA_HOME_SHEET_CONTROL_ONLY==='1';
const {referencePages,guestPages}=await import(pathToFileURL(path.resolve(root,'r20-dev/free-10m-f5/generated/public-template-map.mjs')).href);
const read=(map,route)=>readFileSync(path.join(root,'r20-dev/free-10m-delivery/public',map[route].slice(1)),'utf8');
const script=html=>/<script id="talera-v18-home-fixed">([\s\S]*?)<\/script>/.exec(html)?.[1];
const legacy=html=>/<script id="talera-flow-v16">([\s\S]*?)<\/script>/.exec(html)?.[1];
const plain={closest:()=>null};
const target=(...selectors)=>({closest:s=>selectors.some(x=>s.split(',').includes(x))?{}:null});

function harness(html,{desktop=false,tab='mine'}={}){
 const code=script(html);assert.ok(code);
 let now=1000,seq=0,top=388.24,measurements=0,prop=null;
 const timers=new Map(),styles=new Map(),classes=new Set(),handlers=new Map(),handleHandlers=new Map(),windowHandlers=new Map();
 const setClass=(name,on)=>on?classes.add(name):classes.delete(name);
 const classList={contains:n=>classes.has(n),toggle:(n,on)=>{const value=on===undefined?!classes.has(n):on;setClass(n,value);return value},
  add:(...ns)=>ns.forEach(n=>classes.add(n)),remove:(...ns)=>ns.forEach(n=>classes.delete(n))};
 const style={transition:'',transform:'',setProperty:(k,v)=>{styles.set(k,v);if(k==='--talera-v18-sheet-top')prop=parseFloat(v)},
  removeProperty:k=>{styles.delete(k);if(k==='--talera-v18-sheet-top')prop=null}};
 const area={scrollTop:0},handle={aria:'false',setAttribute:(k,v)=>{if(k==='aria-expanded')handle.aria=v},addEventListener:(k,fn)=>handleHandlers.set(k,fn)};
 const sheet={style,classList,getBoundingClientRect:()=>({top:prop??(classes.has('expanded')?16:top)}),addEventListener:(k,fn)=>handlers.set(k,fn)};
 const document={body:{dataset:{tab},append(){}},getElementById:id=>({sheet,sheetHandle:handle,sheetBody:area})[id],querySelector:()=>null,
  createElement:()=>({style:{},getBoundingClientRect:()=>{measurements++;return {top:16}},remove(){}})};
 const window={addEventListener:(k,fn)=>windowHandlers.set(k,fn)};
 function advance(ms){const limit=now+ms;while(true){const row=[...timers].filter(([,v])=>v.at<=limit).sort((a,b)=>a[1].at-b[1].at)[0];if(!row)break;now=row[1].at;timers.delete(row[0]);row[1].fn()}now=limit}
 const scope={document,window,innerHeight:844,performance:{now:()=>now},matchMedia:s=>({matches:desktop&&s.includes('min-width')}),
  MutationObserver:class{observe(){}},
  setTimeout:(fn,ms)=>{const id=++seq;timers.set(id,{fn,at:now+ms});return id},
  clearTimeout:id=>timers.delete(id),requestAnimationFrame:fn=>{const id=++seq;timers.set(id,{fn,at:now+16});return id},cancelAnimationFrame:id=>timers.delete(id)};
 runInNewContext(code,scope);
 const readState=()=>({...window.__taleraSheetProbe.state(),aria:handle.aria,property:prop,measurements,timers:timers.size});
 function event(type,dx=0,dy=0,{at=plain,id=1,count=1,cancelable=true,detail=1}={}){
  const t={identifier:id,clientX:190+dx,clientY:550+dy};
  const e={target:at,cancelable,detail,touches:type==='touchend'||type==='touchcancel'?[]:Array.from({length:count},(_,i)=>({...t,identifier:id+i})),changedTouches:[t],
    defaultPrevented:false,stopped:false,preventDefault(){this.defaultPrevented=true},stopPropagation(){this.stopped=true},stopImmediatePropagation(){this.stopped=true}};
  handlers.get(type)?.(e);return e;
 }
 function tapHandle(){const e=event('click',0,0,{at:target('#sheetHandle','button')});if(!e.stopped)handleHandlers.get('click')?.(e);return e}
 return {event,state:readState,advance,tapHandle,area,pagehide:()=>windowHandlers.get('pagehide')?.()};
}
function gestureChecks(html,role){
 let h=harness(html);const original=h.state().sheetY;
 // Actual short vertical direction starts at the first clear movement.
 h.event('touchstart');h.advance(20);
 assert.equal(h.event('touchmove',0,-6).defaultPrevented,true);
 assert.equal(h.state().sheetY,original-6);
 h.advance(100);h.event('touchmove',0,-22);h.event('touchend',0,-22);h.advance(500);
 assert.equal(h.state().expanded,true);assert.equal(h.state().aria,'true');assert.equal(h.state().sheetY,16);
 assert.equal(h.state().property,null);assert.equal(h.state().drag,false);assert.equal(h.state().settling,false);
 // Collapsed link/button/card surfaces respond vertically, but never click.
 for(const selector of ['a','button','.memory-card','.v17-hit','.talera-topic-card']){
  h=harness(html);h.event('touchstart',0,0,{at:target(selector)});
  h.advance(120);h.event('touchmove',1,-21,{at:target(selector)});
  assert.equal(h.state().drag,true,selector);h.event('touchend',1,-21,{at:target(selector)});
  assert.equal(h.event('click',0,0,{at:target(selector)}).defaultPrevented,true,selector);
  h.advance(500);assert.equal(h.state().expanded,true);
 }
 // Quick light flick, including a final displacement without touchmove.
 h=harness(html);h.event('touchstart');h.advance(30);h.event('touchend',0,-12);h.advance(500);assert.equal(h.state().expanded,true);
 // A normal tap/jitter triggers no panel drag or accidental suppression.
 h=harness(html);h.event('touchstart',0,0,{at:target('a')});h.event('touchmove',1,-3);h.event('touchend',1,-3);
 assert.equal(h.event('click').defaultPrevented,false);assert.equal(h.state().expanded,false);
 // Keep range/rail, text input and horizontal gestures independent.
 for(const control of ['input','.v17-rail-wrap','select','textarea','label','[contenteditable]','[role="slider"]']){
  h=harness(html);h.event('touchstart',0,0,{at:target(control)});assert.equal(h.event('touchmove',1,-30).defaultPrevented,false,control);h.event('touchend',1,-30);assert.equal(h.state().expanded,false,control);
 }
 h=harness(html);h.event('touchstart');h.event('touchmove',20,-2);h.event('touchmove',18,-50);h.event('touchend',18,-50);assert.equal(h.state().expanded,false);
 // Slow tiny drift goes back to the original endpoint, no accidental open.
 h=harness(html);h.event('touchstart');h.advance(220);h.event('touchmove',0,-9);h.event('touchend',0,-9);h.advance(500);
 assert.equal(h.state().expanded,false);assert.equal(h.state().sheetY,original);
 // First new deliberate touch immediately overrides unfinished settling.
 h=harness(html);h.event('touchstart');h.event('touchmove',0,-21);h.event('touchend',0,-21);
 assert.equal(h.state().settling,true);h.advance(30);
 h.event('touchstart',0,0,{at:target('#sheetHandle','button')});h.event('touchmove',0,22);h.event('touchend',0,22);h.advance(500);
 assert.equal(h.state().expanded,false);assert.equal(h.state().property,null);assert.equal(h.state().timers,0);
 // A later real handle tap is not swallowed by a previous drag.
 h=harness(html);h.event('touchstart');h.event('touchmove',0,-21);h.event('touchend',0,-21);h.advance(10);
 h.event('touchstart',0,0,{at:target('#sheetHandle','button')});h.event('touchend');assert.equal(h.tapHandle().defaultPrevented,false);
 h.advance(500);assert.equal(h.state().expanded,false);
 // Preserve expanded content scrolling; no premature collapse at scrollTop>0.
 h=harness(html);h.tapHandle();h.advance(500);h.area.scrollTop=40;
 h.event('touchstart');assert.equal(h.event('touchmove',0,25).defaultPrevented,false);h.event('touchend',0,25);assert.equal(h.state().expanded,true);assert.equal(h.area.scrollTop,40);
 h.event('touchstart');assert.equal(h.event('touchmove',0,-40).defaultPrevented,false);h.event('touchend',0,-40);assert.equal(h.state().expanded,true);
 // Explicit handle downward closes even when the body has scrolled.
 h.event('touchstart',0,0,{at:target('#sheetHandle','button')});h.event('touchmove',0,23);h.event('touchend',0,23);h.advance(500);assert.equal(h.state().expanded,false);
 // A cancellation, multi-touch, and pagehide safely clean up the old drag.
 for(const cancel of ['touchcancel','multitouch','pagehide']){
  h=harness(html);h.event('touchstart');h.event('touchmove',0,-25);
  if(cancel==='touchcancel')h.event('touchcancel');else if(cancel==='multitouch')h.event('touchstart',0,0,{count:2});else h.pagehide();
  h.advance(500);assert.equal(h.state().expanded,false,cancel);assert.equal(h.state().drag,false);assert.equal(h.state().property,null);assert.equal(h.state().timers,0);
 }
 h=harness(html);h.event('touchstart');for(let i=6;i<=50;i++)h.event('touchmove',0,-i);assert.equal(h.state().measurements,1,'No new DOM layout probe per movement');h.event('touchend',0,-50);h.advance(500);
 // Existing desktop and notifications gesture handler is not replaced.
 for(const setup of [{desktop:true},{tab:'notifications'}]){
  h=harness(html,setup);h.event('touchstart');h.event('touchmove',0,-20);h.event('touchend',0,-20);h.advance(500);assert.equal(h.state().expanded,false);
 }
 console.log('TALERA_HOME_SHEET_GESTURE_CONTRACT_PASS',JSON.stringify({role,firstMovePx:6,deliberatePx:22,fastFlickPx:12,preserved:['year rail','input','horizontal','link tap','expanded scrolling','desktop','other tabs'],sourceProbePerMove:0,synthetic:true}));
}
for(const [role,source] of [['owner',referencePages],['guest',guestPages]]){
 const old=read(source,'/mijn-leven');let html=old;
 if(localControl){
   const before=harness(old);before.event('touchstart');before.advance(100);before.event('touchmove',0,-22);before.event('touchend',0,-22);before.advance(500);
   assert.equal(before.state().expanded,false,'Original 65px threshold regression not reproduced');
   const oldButton=harness(old);oldButton.event('touchstart',0,0,{at:target('a')});oldButton.event('touchmove',0,-80);assert.equal(oldButton.state().drag,false);
   html=improveExistingHomeSheet(old,'/mijn-leven');
   assert.equal(improveExistingHomeSheet(old,'/present'),old);
   assert.throws(()=>improveExistingHomeSheet(old.replace('threshold=65','threshold=64'),'/mijn-leven'),/DRIFT/);
   // Nothing outside the two original script bodies changes.
   const strip=s=>s.replace(script(s),'').replace(legacy(s),'');assert.equal(strip(html),strip(old));
   console.log('TALERA_HOME_SHEET_ORIGINAL_FAILURE_REPRODUCED',role);
 }
 assert.ok(html.includes('const protectedControls=')&&html.includes("if(tab!=='mine'||matchMedia("),'Exact same integrated mobile controller missing');
 gestureChecks(html,role);
}
