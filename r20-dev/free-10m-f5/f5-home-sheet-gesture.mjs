// Improve the existing Home sheet, not its layout or the Home/presentation
// timeline. The original non-mobile/non-Mine controller remains unchanged.
// Replace the two conflicting touch owners on mobile with ONE gesture owner.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const desktop='(min-width: 1024px) and (hover: hover) and (pointer: fine)';
const legacy=String.raw` const sheet=$('sheet'),button=$('sheetHandle');
 const expand=(on)=>{sheet.classList.toggle('expanded',on);button.setAttribute('aria-expanded',String(on))};
 button.addEventListener('click',()=>expand(!sheet.classList.contains('expanded')));
 let touch=null;sheet.addEventListener('touchstart',e=>{if(e.touches.length===1&&e.target.closest('.sheet-handle'))touch=e.touches[0].clientY},{passive:true});
 sheet.addEventListener('touchend',e=>{if(touch===null)return;const dy=e.changedTouches[0].clientY-touch;if(Math.abs(dy)>33)expand(dy<0);touch=null},{passive:true});
`;
const start='<script id="talera-v18-home-fixed">';
const coreStart='let gesture=null,preventClick=false,finishTimer=0;';
const end='if(hero){';
const oldCoreHash='36e2fd6694a922482a008ec548e27823e95c32a19e9fb97597d2081c04637760';

const mobile=String.raw`
 // Restrict ownership to the real mobile Mine surface. A range control,
 // editable field or horizontal year rail remains the native input owner.
 const protectedControls='input,textarea,select,label,[contenteditable],[role="slider"],.v17-rail-wrap';
 const expandedControls='a,button,.memory-card,.v17-hit,.talera-topic-card';
 const bound=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
 const collapsedTop=()=>innerHeight*(innerHeight<=700?.44:innerHeight<=880?.46:.48);
 function expandedTop(){
   const p=document.createElement('div');
   p.style.cssText='position:fixed;top:calc(16px + env(safe-area-inset-top));width:0;height:0;visibility:hidden;';
   document.body.append(p);const y=p.getBoundingClientRect().top;p.remove();return y;
 }
 let settleFrame=0,finishTimer=0,suppressClickUntil=0;
 function cancelSettle(){
   if(settleFrame)cancelAnimationFrame(settleFrame);
   if(finishTimer)clearTimeout(finishTimer);
   settleFrame=finishTimer=0;
   sheet.classList.remove('talera-v18-settling');
 }
 function releaseStyle(){
   cancelSettle();sheet.classList.remove('talera-v18-dragging');
   sheet.style.transition='';sheet.style.transform='';
   sheet.style.removeProperty('--talera-v18-sheet-top');
 }
 function finish(open){
   const current=sheet.getBoundingClientRect().top;
   cancelSettle();
   sheet.classList.add('talera-v18-settling');
   sheet.style.transition='none';sheet.style.transform='none';
   sheet.style.setProperty('--talera-v18-sheet-top',current+'px');
   sheet.classList.toggle('expanded',open);
   handle.setAttribute('aria-expanded',String(open));
   if(!open)area.scrollTop=0;
   const destination=open?expandedTop():collapsedTop();
   if(matchMedia('(prefers-reduced-motion: reduce)').matches||Math.abs(current-destination)<.5){
     releaseStyle();return;
   }
   // Commit the current visible position before the single settle animation.
   sheet.getBoundingClientRect();
   settleFrame=requestAnimationFrame(()=>{
     settleFrame=0;
     sheet.style.transition='top .32s cubic-bezier(.2,.78,.26,1)';
     sheet.style.setProperty('--talera-v18-sheet-top',destination+'px');
   });
   finishTimer=setTimeout(()=>{releaseStyle();if(!open)area.scrollTop=0},380);
 }
 function abortGesture(){
   const g=gesture;gesture=null;
   if(g?.moving)finish(g.expanded);
 }
 function eligible(g,dy,dx){
   if(Math.abs(dy)<5||Math.abs(dy)<Math.abs(dx)*1.2)return false;
   if(g.settling)return true;
   if(!g.expanded)return dy<0;
   return dy>0&&(g.fromHandle||area.scrollTop<=1);
 }
 function deliberate(g,dy){
   // 18px deliberate travel, or a light fast flick of at least 10px.
   // A tap or tiny jitter never changes the endpoint.
   const elapsed=Math.max(1,performance.now()-g.startedAt);
   return Math.abs(dy)>=18||(Math.abs(dy)>=10&&Math.abs(dy)/elapsed>=.22);
 }
 sheet.addEventListener('touchstart',e=>{
   // A new genuine touch must never be swallowed by the previous drag.
   suppressClickUntil=0;
   if(e.touches.length!==1){abortGesture();return}
   const target=e.target?.closest?e.target:null;
   const fromHandle=!!target?.closest('#sheetHandle');
   const expanded=sheet.classList.contains('expanded');
   const settling=sheet.classList.contains('talera-v18-settling');
   if(target?.closest(protectedControls)||
      (expanded&&!settling&&!fromHandle&&target?.closest(expandedControls))){
     gesture=null;return;
   }
   const t=e.touches[0],top=sheet.getBoundingClientRect().top;
   // Measure safe-area bounds ONE time, never allocate/force layout on every move.
   gesture={identifier:t.identifier,x:t.clientX,y:t.clientY,startedAt:performance.now(),
     expanded,settling,fromHandle,startTop:top,low:expandedTop(),high:collapsedTop(),moving:false};
 },{passive:true,capture:true});
 sheet.addEventListener('touchmove',e=>{
   const g=gesture;
   if(!g)return;
   if(e.touches.length!==1){abortGesture();return}
   const t=e.touches[0];if(t.identifier!==g.identifier)return;
   const dy=t.clientY-g.y,dx=t.clientX-g.x;
   if(!g.moving){
     // Commit to the first clear horizontal direction; do not hijack it later.
     if(Math.abs(dx)>=8&&Math.abs(dx)>Math.abs(dy)*1.2){gesture=null;return}
     if(!eligible(g,dy,dx)){
       // An expanded upward content scroll or reverse drag in the collapsed
       // state belongs to its original owner, even if the finger turns later.
       if(Math.abs(dy)>=5&&Math.abs(dy)>=Math.abs(dx)*1.2){gesture=null;}
       return;
     }
     // Native scrolling already won on the expanded body: do not steal it.
     if(g.expanded&&!g.settling&&!g.fromHandle&&!e.cancelable){gesture=null;return}
     g.moving=true;cancelSettle();
     sheet.classList.add('talera-v18-dragging');
     if(!g.expanded||g.fromHandle||g.settling)area.scrollTop=0;
     sheet.style.transition='none';sheet.style.transform='none';
   }
   if(e.cancelable)e.preventDefault();
   sheet.style.setProperty('--talera-v18-sheet-top',bound(g.startTop+dy,g.low,g.high)+'px');
   e.stopPropagation();
 },{passive:false,capture:true});
 sheet.addEventListener('touchend',e=>{
   const g=gesture;if(!g)return;
   const t=[...e.changedTouches].find(t=>t.identifier===g.identifier);
   if(!t)return;
   gesture=null;
   const dy=t.clientY-g.y,dx=t.clientX-g.x;
   const commit=deliberate(g,dy);
   // A very fast flick may deliver its final displacement only at touchend.
   // Without sufficient vertical evidence it remains a normal tap.
   if(!g.moving&&!(eligible(g,dy,dx)&&commit&&
      (!g.expanded||g.settling||g.fromHandle||e.cancelable)))return;
   if(e.cancelable)e.preventDefault();
   e.stopPropagation();
   suppressClickUntil=performance.now()+500;
   finish(commit?dy<0:g.expanded);
 },{passive:false,capture:true});
 sheet.addEventListener('touchcancel',abortGesture,{passive:true,capture:true});
 sheet.addEventListener('click',e=>{
   if(e.detail!==0&&performance.now()<suppressClickUntil){
     suppressClickUntil=0;e.preventDefault();e.stopImmediatePropagation();
   }
 },{capture:true});
 handle.addEventListener('click',()=>finish(!sheet.classList.contains('expanded')));
 new MutationObserver(()=>{
   if(!sheet.classList.contains('expanded')&&!sheet.classList.contains('talera-v18-dragging'))area.scrollTop=0;
 }).observe(sheet,{attributes:true,attributeFilter:['class']});
 window.addEventListener('pagehide',()=>{gesture=null;suppressClickUntil=0;releaseStyle()});
`;

export function improveExistingHomeSheet(html,route){
 if(route!=='/mijn-leven')return html;
 assert.equal(html.split(legacy).length,2,'HOME_SHEET_LEGACY_SOURCE_DRIFT');
 assert.equal(html.split(start).length,2,'HOME_SHEET_CONTROLLER_SOURCE_DRIFT');
 const i=html.indexOf(start),j=html.indexOf(end,i),k=html.indexOf(coreStart,i);
 assert.ok(i>=0&&k>i&&j>k,'HOME_SHEET_CONTROLLER_RANGE_DRIFT');
 assert.equal(createHash('sha256').update(html.slice(i,j)).digest('hex'),oldCoreHash,'HOME_SHEET_CONTROLLER_BYTES_DRIFT');
 const old=html.slice(k,j).replace(coreStart,'let preventClick=false,finishTimer=0;');
 const originalGuard=`if(tab!=='mine'||matchMedia('${desktop}').matches){\n${legacy}}\n`;
 html=html.slice(0,k)+`let gesture=null;
if(document.body.dataset.tab==='mine'&&!matchMedia('${desktop}').matches){
${mobile}
}else{
${old}}
`+html.slice(j);
 // The old compatibility script owns non-Mine/desktop exactly as before;
 // on mobile Mine the existing V18 script owns touch AND handle clicks.
 return html.replace(legacy,()=>originalGuard);
}
