// The enlarged ruler uses the existing timeline canvas, calendar and photo book.
// No second memory order, media, storage, playback or network.
export const LOUPE_HOLD_MS=2000;
export const LOUPE_SLOP_PX=16;
export const LOUPE_VISUAL_SCALE=1.10;
export const LOUPE_PANEL_SCALE=2/3;
export const LOUPE_TOUCH_ZONE=1/3;
export const LOUPE_VISIBLE_DAYS=6/LOUPE_VISUAL_SCALE;
export const LOUPE_DATE_GAP=12;
// Shared visual ink only; the existing coordinates and selection are unchanged.
// A touch strengthens the same ink instead of painting a backdrop or switching
// every mark to white. Glass in the loupe has a stable dark tint.
export function timelineRulerInk(strength=0,lightRest=false,busy=false,loupe=false){
 const t=Math.max(0,Math.min(1,strength));
 const light=loupe||lightRest;
 const blend=(dark,ivory,rest,focus)=>{
  const rgb=light?ivory:dark;
  const alpha=Math.round((rest+(focus-rest)*t)*1000)/1000;
  return 'rgba('+rgb.join(',')+','+alpha+')';
 };
 const navy=[15,39,71],ivory=[255,248,232];
 return {
  major:blend(navy,ivory,.76,.98),
  minor:blend(navy,ivory,.40,.68),
  label:blend(navy,ivory,.92,1),
  strongSub:blend(navy,ivory,.84,.96),
  sub:blend(navy,ivory,.73,.91),
  axis:blend(navy,ivory,.55,.91),
  // Only the actual ink gets a thin opposite-colour edge on busy or
  // uncertain imagery. No continuous strip, shadow field or photo blur.
  edge:blend(ivory,navy,.54,.92),
  edgeWidth:busy&&!loupe ? .8+.8*t : 0
 };
}

// The analyser stores a small, ephemeral horizontal luminance profile of
// the displayed photo zone. No photo data is read during gestures. A mark
// keeps one colour throughout its glyphs; the axis uses the overall tone.
export function timelineRulerInkAt({strength=0,light=false,busy=false,profile='',x=null,width=0,empty=false,loupe=false}={}){
 if(loupe)return timelineRulerInk(1,true,false,true);
 if(empty)return timelineRulerInk(strength,false,false);
 if(x!==null&&width>0&&/^[dDlL]{12}$/.test(profile)){
  const index=Math.max(0,Math.min(11,Math.floor(x/width*12)));
  const cell=profile[index];
  light=cell.toLowerCase()==='l';
  busy=busy||cell===cell.toUpperCase();
 }
 return timelineRulerInk(strength,light,busy||!profile);
}
export function paintTimelineRulerStroke(ctx,ink){
 if(ink.edgeWidth>0){
  ctx.save();ctx.strokeStyle=ink.edge;ctx.lineWidth+=ink.edgeWidth;
  ctx.stroke();ctx.restore();
 }
 ctx.stroke();
}
export function paintTimelineRulerLabel(ctx,ink,label,x,y){
 if(ink.edgeWidth>0){
  ctx.save();ctx.strokeStyle=ink.edge;ctx.lineWidth=ink.edgeWidth;
  ctx.lineJoin='round';ctx.strokeText(label,x,y);ctx.restore();
 }
 ctx.fillText(label,x,y);
}

// Observe the existing gesture, never own it. Repaint only canvas ink;
// no selection, navigation, playback, pointer capture or gesture changes.
export function mountTimelineRulerAppearance({surface,repaint,setStrength}){
 let strength=0,frame=0;
 const pressed=new Set();
 function render(value){
  strength=value;
  setStrength(value);
  surface.style.setProperty('--talera-ruler-focus',String(value));
  if(surface.dataset.taleraLoupe!=='open')repaint();
 }
 function cancel(){if(frame)cancelAnimationFrame(frame);frame=0}
 function focus(){cancel();render(1)}
 function release(){
  cancel();
  if(!strength)return;
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){render(0);return}
  const start=performance.now(),initial=strength;
  function step(now){
   const t=Math.max(0,Math.min(1,(now-start)/360));
   render(initial*(1-t)*(1-t));
   frame=t<1?requestAnimationFrame(step):0;
  }
  frame=requestAnimationFrame(step);
 }
 function reset(){pressed.clear();cancel();render(0)}
 surface.addEventListener('pointerdown',e=>{
  if(e.button!==0||e.target.closest?.('button,a,input,select,textarea'))return;
  pressed.add(e.pointerId);focus();
 },{capture:true,passive:true});
 function end(e){if(pressed.delete(e.pointerId)&&!pressed.size)release()}
 for(const type of ['pointerup','pointercancel','lostpointercapture'])
  window.addEventListener(type,end,{capture:true,passive:true});
 window.addEventListener('blur',reset,{passive:true});
 window.addEventListener('pagehide',reset,{passive:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)reset()},{passive:true});
 const repaintInk=()=>{if(surface.dataset.taleraLoupe!=='open')repaint()};
 new MutationObserver(repaintInk).observe(surface,{attributes:true,attributeFilter:['data-rest-contrast','data-rest-detail','data-ruler-profile']});
 // An empty date window must use navy on the original paper, never a stale
 // colour profile from the previously shown photograph.
 new MutationObserver(repaintInk).observe(document.documentElement,{attributes:true,attributeFilter:['data-talera-timeline-window']});
}
const LOUPE_INITIAL_TOP=6;
const LOUPE_MS_DAY=86400000;
const clampLoupe=(x,min,max)=>Math.max(min,Math.min(max,x));

// Coordinates in CSS pixels, relative to the existing ruler. Keep the
// panel's internal proportions, but place its axis at the original axis.
// Only shift upward if necessary to leave the separate date badge free.
export function alignLoupeToNativeAxis(nativeAxis,panelHeight,dateTop){
 const axisOffset=(nativeAxis-LOUPE_INITIAL_TOP)*LOUPE_PANEL_SCALE;
 const desiredTop=nativeAxis-axisOffset;
 const top=Math.max(LOUPE_INITIAL_TOP,Math.min(desiredTop,dateTop-panelHeight-LOUPE_DATE_GAP));
 return {top,axis:top+axisOffset};
}

// Normally one wheel unit is one day. Only very close/coincident memories
// receive extra room, so each original ID has its own reachable stop.
// Calendar labels and beacons share this projection (including the expansion).
export function createLoupeScale(memories,lifeStart,lifeEnd){
 const stops=[];let shift=0,previous=-Infinity;
 const day=ms=>(ms-lifeStart)/LOUPE_MS_DAY;
 for(const m of memories){
  if(!Number.isFinite(m.ms)||m.ms<lifeStart||m.ms>lifeEnd)continue;
  const position=Math.max(day(m.ms)+shift,previous+.46);
  shift=position-day(m.ms);previous=position;
  stops.push({id:m.id,ms:m.ms,position});
 }
 const end=day(lifeEnd)+shift;
 const byId=new Map(stops.map(s=>[s.id,s]));
 const anchors=[{ms:lifeStart,position:0},...stops,{ms:lifeEnd,position:end}];
 function upper(key,value){
  let l=0,r=anchors.length;
  while(l<r){const mid=(l+r)>>1;if(anchors[mid][key]<=value)l=mid+1;else r=mid}
  return l;
 }
 function convert(key,other,value){
  const i=upper(key,value),a=anchors[Math.max(0,i-1)],b=anchors[Math.min(anchors.length-1,i)];
  if(i===0||i===anchors.length||b[key]===a[key])return a[other];
  return a[other]+(b[other]-a[other])*(value-a[key])/(b[key]-a[key]);
 }
 return {
  stops,byId,end,
  msAt:p=>convert('position','ms',clampLoupe(p,0,end)),
  positionAt:ms=>convert('ms','position',clampLoupe(ms,lifeStart,lifeEnd)),
 };
}

// A drag moves the actual scale continuously. When an unselected memory is
// reached, land on its exact stop before continuing, never skipping IDs.
export function nextLoupeMove(scale,position,target,selectedId){
 target=clampLoupe(target,0,scale.end);
 const direction=Math.sign(target-position);
 if(!direction)return {position};
 const list=scale.stops;
 let lo=0,hi=list.length;
 while(lo<hi){const mid=(lo+hi)>>1;if(list[mid].position<position)lo=mid+1;else hi=mid}
 let i=direction>0?lo:Math.min(list.length-1,lo);
 for(;i>=0&&i<list.length;i+=direction){
  const s=list[i];
  if(direction>0&&s.position>target||direction<0&&s.position<target)break;
  if(direction>0&&s.position<position||direction<0&&s.position>position||s.id===selectedId)continue;
  return {position:s.position,stop:s};
 }
 return {position:target};
}

// The loupe retains the native day tick marks and calendar projection, but
// uses the former second label row for one substantially larger weekday.
// All coordinates are in the original ruler's (pre-zoom) drawing space.
export function paintLoupeWeekdayLabels({ctx,from,to,lifeStart,lifeEnd,locale,project,axisY,availableHeight,dayWidth,tick,ink=timelineRulerInk(1,true,false,true)}){
 const dt=new Date(from);dt.setHours(0,0,0,0);
 const weekday=new Intl.DateTimeFormat(locale,{weekday:'short'});
 const labelTop=axisY+12;
 const rowHeight=Math.max(0,availableHeight-14);
 const fontSize=Math.min(24,Math.floor(rowHeight));
 const maxWidth=Math.max(1,dayWidth*.86);
 while(dt.getTime()<=to){
  const ms=dt.getTime();
  if(ms>=lifeStart&&ms<=lifeEnd){
   const x=project(ms);
   // Preserve the existing major tick, without either of its small labels.
   tick(x,axisY,true,'','',true);
   if(fontSize>0){
    ctx.save();
    ctx.font='700 '+fontSize+'px Inter,-apple-system,sans-serif';
    ctx.fillStyle=ink.label;
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(weekday.format(dt).replace(/\.$/,''),x,labelTop+rowHeight/2,maxWidth);
    ctx.restore();
   }
  }
  dt.setDate(dt.getDate()+1);
 }
}

export function mountTimelineLoupe({surface,openNative,closeNative,selection,select,memories,lifeStart,lifeEnd,locale,redraw,nearest,clear}){
 const panel=document.createElement('div');
 panel.id='talera-timeline-loupe';panel.hidden=true;panel.setAttribute('aria-hidden','true');
 surface.insertBefore(panel,surface.firstChild);
 let pending=null,active=null,opened=false,frame=0,outside=null,swallowClick=false;
 let scale=null,position=0,target=0,previousX=0,readyAt=0,lastPainted=null,selecting=false;
 const upperTouches=new Set();
 const now=()=>performance.now();
 const pxPerUnit=()=>Math.max(1,surface.clientWidth)*LOUPE_PANEL_SCALE/LOUPE_VISIBLE_DAYS;
 const clearPending=()=>{if(!pending)return;clearTimeout(pending.timer);pending=null};
 function render(){
  if(!opened)return;
  // Use the exact projected visible range, not a date-distance fallback.
  // Dense same-time stories retain the independent stops and native IDs.
  const candidate=nearest(scale,position,selection().id);
  if(!candidate)clear();
  else if(candidate.id!==selection().id){
   selecting=true;
   try{select(candidate.id)}finally{selecting=false}
  }
  const current=selection();
  panel.dataset.memoryId=current.id==null?'':String(current.id);
  panel.dataset.position=String(position);
  lastPainted={id:current.id,ms:scale.msAt(position)};
  redraw(lastPainted.ms);
 }
 function stop(){if(frame)cancelAnimationFrame(frame);frame=0;target=position;readyAt=0}
 function refresh(){
  scale=createLoupeScale(memories(),lifeStart,lifeEnd);
  const current=selection(),selected=scale.byId.get(current.id);
  position=selected&&Math.abs(current.ms-selected.ms)<1?selected.position:scale.positionAt(current.ms);
  target=position;
 }
 function pump(t){
  frame=0;
  if(!opened||target===position)return;
  if(t<readyAt){frame=requestAnimationFrame(pump);return}
  const next=nextLoupeMove(scale,position,target,selection().id);
  const before=position;
  position=next.position;
  if(next.stop){
   let accepted=false;selecting=true;
   try{accepted=select(next.stop.id)}finally{selecting=false}
   if(!accepted){position=before;target=position;render();return}
   // Give the selected photo time to be seen before another memory crosses.
   readyAt=t+180;
  }
  render();
  if(target!==position)frame=requestAnimationFrame(pump);
 }
 function shift(dx){
  if(!dx)return;
  // Bound pending movement during a dense cluster, not travel through empty days.
  target=clampLoupe(target+dx/pxPerUnit(),Math.max(0,position-2),Math.min(scale.end,position+2));
  if(!frame)pump(now());
 }
 function open(p){
  clearPending();
  if(!p||!openNative(p.id))return false;
  refresh();opened=true;surface.dataset.taleraLoupe='open';panel.hidden=false;
  active=p.id;previousX=p.lastX;render();return true;
 }
 function close(){
  if(!opened)return;
  stop();active=null;opened=false;panel.hidden=true;lastPainted=null;upperTouches.clear();delete surface.dataset.taleraLoupe;
  closeNative();
 }
 function inside(e){
  const r=surface.getBoundingClientRect();
  return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;
 }
 function cancelEvent(e){if(e.cancelable)e.preventDefault();e.stopImmediatePropagation()}
 function beginPointer(e){
  if(active!==null||e.button!==0||e.isPrimary===false)return;
  stop();active=e.pointerId;previousX=e.clientX;
  try{surface.setPointerCapture(e.pointerId)}catch{}
 }
 function movePointer(e){
  const dx=previousX-e.clientX;previousX=e.clientX;
  if(dx)shift(dx)
 }
 function finishPointer(e){
  if(active!==e.pointerId)return;
  active=null;
  if(e.type!=='pointerup'){stop();return}
  // Never keep rolling after the finger has stopped. A dense cluster can
  // settle on the one memory just reached; a new gesture cancels any backlog.
  stop();
  const selected=scale.byId.get(selection().id);
  if(selected&&Math.abs(selected.position-position)*pxPerUnit()<=8){
   position=target=selected.position;render();
  }
 }
 // The zoom is not modal. Only the upper third operates the calendar;
 // the native photo/rememberance surface receives its own gestures unchanged.
 function upper(e){
  const height=window.visualViewport?.height||window.innerHeight;
  return e.clientY>=0&&e.clientY<=height*LOUPE_TOUCH_ZONE;
 }
 function control(e){return !!e.target?.closest?.('button,a,input,textarea,select,[role="button"]')}
 document.addEventListener('pointerdown',e=>{
  swallowClick=false;if(!opened)return;
  if(control(e))return;
  if(upper(e)){
   if(active===null)beginPointer(e);
   cancelEvent(e);return;
  }
  // Do not swallow a lower-region pointerdown: the original photo band
  // must be able to capture and follow the very first movement.
  if(active===null&&e.isPrimary!==false&&e.button===0){
   stop();outside={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
  }
 },true);
 document.addEventListener('pointermove',e=>{
  if(opened&&active===e.pointerId){movePointer(e);cancelEvent(e);return}
  if(!outside||outside.id!==e.pointerId)return;
  if(Math.hypot(e.clientX-outside.x,e.clientY-outside.y)>LOUPE_SLOP_PX)outside.moved=true;
  // Leave real lower-region swipes entirely to the original photo engine.
 },true);
 function pointerFinish(e){
  if(opened&&active===e.pointerId){finishPointer(e);cancelEvent(e);return}
  if(!outside||outside.id!==e.pointerId)return;
  const tap=!outside.moved&&Math.hypot(e.clientX-outside.x,e.clientY-outside.y)<=LOUPE_SLOP_PX&&e.type==='pointerup';
  outside=null;
  // A single short tap closes, but a swipe keeps the loupe open.
  // Do not interrupt the native pointerup (it owns the lower gesture).
  if(tap){swallowClick=true;close()}
 }
 document.addEventListener('pointerup',pointerFinish,true);
 document.addEventListener('pointercancel',pointerFinish,true);
 document.addEventListener('click',e=>{
  if(swallowClick){swallowClick=false;cancelEvent(e);return}
  if(opened&&upper(e)&&!control(e))cancelEvent(e);
 },true);
 // Scope Safari touch suppression to upper-origin touches only, including
 // an upper drag that crosses the boundary. Never suppress lower swipes.
 for(const type of ['touchstart','touchmove','touchend','touchcancel']){
  document.addEventListener(type,e=>{
   const changed=Array.from(e.changedTouches||[]);
   if(type==='touchstart'&&opened&&!control(e))for(const t of changed)if(upper(t))upperTouches.add(t.identifier);
   const owns=changed.some(t=>upperTouches.has(t.identifier));
   if(type==='touchend'||type==='touchcancel')for(const t of changed)upperTouches.delete(t.identifier);
   if(owns)cancelEvent(e);
  },{capture:true,passive:false});
 }
 // Safari selection/callout should be disabled only on the calendar.
 for(const type of ['contextmenu','selectstart','dragstart']){
  document.addEventListener(type,e=>{if((opened&&upper(e)&&!control(e))||inside(e)||surface.contains(e.target))cancelEvent(e)},true);
 }
 function interrupt(){clearPending();close();active=null;outside=null;swallowClick=false;upperTouches.clear()}
 window.addEventListener('pagehide',interrupt);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt()});
 return {
  get opened(){return opened},
  arm(e){
   clearPending();
   if(e.button!==0||e.isPrimary===false)return false;
   if(e.cancelable)e.preventDefault();
   const p={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,timer:0};
   pending=p;p.timer=setTimeout(()=>open(p),LOUPE_HOLD_MS);return true;
  },
  cancelPending(id){
   if(!pending||(id!==undefined&&pending.id!==id))return false;
   clearPending();return true;
  },
  waiting(e){
   if(!pending||pending.id!==e.pointerId)return false;
   pending.lastX=e.clientX;
   if(Math.hypot(e.clientX-pending.x,e.clientY-pending.y)<=LOUPE_SLOP_PX)return true;
   clearPending();return false;
  },
  down(e){if(!opened)return false;if(inside(e))beginPointer(e);return true},
  move(e){if(!opened)return false;if(active===e.pointerId)movePointer(e);return true},
  end(e){if(!opened)return false;finishPointer(e);return true},
  wheel(e){if(!opened)return false;shift((e.deltaX||e.deltaY)*(e.deltaMode===1?16:1));return true},
  // The same native ruler drawing functions are supplied by its closure.
  paint({ctx,w,h,axisY,drawDensity,drawMemoryBeacons,tick}){
   if(!opened||!scale)return;
   // The native photo book can move while the loupe remains visible. Follow
   // its exact current date and story identity, including same-day stories,
   // without feeding that change back into the native selection bridge.
   const current=selection();
   if(!selecting&&lastPainted&&(current.id!==lastPainted.id||Math.abs(current.ms-lastPainted.ms)>1)){
    stop();
    if(current.id!=null&&!scale.byId.has(current.id))scale=createLoupeScale(memories(),lifeStart,lifeEnd);
    const selected=scale.byId.get(current.id);
    position=target=selected&&Math.abs(current.ms-selected.ms)<1?selected.position:scale.positionAt(current.ms);
    panel.dataset.memoryId=current.id==null?'':String(current.id);
    panel.dataset.position=String(position);lastPainted={id:current.id,ms:current.ms};
   }
   // Scale the original renderer around the fixed needle and baseline.
   // Pointer distance uses the identical enlarged calendar scale.
   const unit=w/(LOUPE_VISIBLE_DAYS*LOUPE_VISUAL_SCALE),x=p=>w/2+(p-position)*unit;
   const from=scale.msAt(position-LOUPE_VISIBLE_DAYS/2),to=scale.msAt(position+LOUPE_VISIBLE_DAYS/2);
   const project=ms=>x(scale.positionAt(ms));
   const left=Math.max(0,x(0)),right=Math.min(w,x(scale.end));
   // Clip the paint to the actual rounded translucent panel, not the full-width
   // canvas behind it. This also respects any native mobile canvas offset.
   const canvasRect=ctx.canvas.getBoundingClientRect(),surfaceRect=surface.getBoundingClientRect();
   const sx=w/Math.max(1,canvasRect.width),sy=h/Math.max(1,canvasRect.height);
   const nativeAxis=canvasRect.top+axisY/sy-surfaceRect.top;
   const dateTop=surface.querySelector('#focusText').getBoundingClientRect().top-surfaceRect.top;
   const layout=alignLoupeToNativeAxis(nativeAxis,panel.getBoundingClientRect().height,dateTop);
   const topValue=layout.top+'px';
   if(surface.style.getPropertyValue('--talera-loupe-top')!==topValue)surface.style.setProperty('--talera-loupe-top',topValue);
   const card=panel.getBoundingClientRect();
   const cx=(card.left-canvasRect.left+1)*sx,cy=(card.top-canvasRect.top+1)*sy;
   const cw=Math.max(0,(card.width-2)*sx),ch=Math.max(0,(card.height-2)*sy);
   const radius=Math.min(14*sx,cw/2,ch/2);
   ctx.save();ctx.beginPath();
   ctx.moveTo(cx+radius,cy);ctx.arcTo(cx+cw,cy,cx+cw,cy+ch,radius);
   ctx.arcTo(cx+cw,cy+ch,cx,cy+ch,radius);ctx.arcTo(cx,cy+ch,cx,cy,radius);
   ctx.arcTo(cx,cy,cx+cw,cy,radius);ctx.closePath();ctx.clip();
   // The translucent panel, ticks and needle move together, preserving the
   // previously approved dimensions and calendar scale.
   const compactAxis=(surfaceRect.top+layout.axis-canvasRect.top)*sy;
   const zoom=LOUPE_VISUAL_SCALE*LOUPE_PANEL_SCALE;
   ctx.translate(w/2,compactAxis);ctx.scale(zoom,zoom);ctx.translate(-w/2,-axisY);
   ctx.beginPath();ctx.rect(left,0,Math.max(0,right-left),h);ctx.clip();
   // No aggregate density bars in the loupe: exactly one narrow original
   // story beacon per memory, in the existing timeline color.
   drawMemoryBeacons(3,from,to,w,axisY,m=>x(scale.byId.get(m.id)?.position??scale.positionAt(m.ms)));
   const ink=timelineRulerInk(1,true,false,true);
   ctx.strokeStyle=ink.axis;ctx.lineWidth=1.2;
   ctx.beginPath();ctx.moveTo(left,axisY+.5);ctx.lineTo(right,axisY+.5);ctx.stroke();
   paintLoupeWeekdayLabels({
    ctx,from,to,lifeStart,lifeEnd,locale:locale(),project,axisY,
    availableHeight:Math.max(0,(cy+ch-compactAxis)/zoom),dayWidth:unit,tick,ink
   });
   ctx.restore();
  }
 };
}
