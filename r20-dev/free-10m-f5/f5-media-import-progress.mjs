import assert from 'node:assert/strict';

// Same existing editor busy overlay and import transaction. Only one visual
// progress session per picker selection; no new storage or media transforms.
export function installBatchImportProgress(html){
 const once=(from,to,key)=>{
  assert.equal(html.split(from).length,2,'BATCH_IMPORT_'+key);
  html=html.replace(from,()=>to);
 };
 const controller=String.raw`
let taleraBatch=null;
function taleraBatchBegin(){
 const root=$('busy'),box=root.querySelector('.busybox');
 const panel=document.createElement('div');panel.className='talera-batch-progress';
 panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');
 panel.setAttribute('aria-labelledby','talera-batch-title');
 panel.innerHTML='<strong id="talera-batch-title"></strong><div class="talera-batch-ring" role="progressbar"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="talera-batch-track" cx="60" cy="60" r="51"/><circle class="talera-batch-fill" cx="60" cy="60" r="51" pathLength="100"/></svg><span class="talera-batch-value" aria-hidden="true"></span></div><button type="button" class="talera-batch-cancel"></button>';
 const title=panel.querySelector('strong'),ring=panel.querySelector('.talera-batch-ring'),fill=panel.querySelector('.talera-batch-fill'),value=panel.querySelector('.talera-batch-value'),cancel=panel.querySelector('button');
 const t=key=>window.TaleraI18n.t(key);
 title.textContent=t('core.tell.batchMedia.title');ring.setAttribute('aria-label',title.textContent);
 cancel.textContent=t('common.cancel');root.classList.add('talera-batch-active');box.append(panel);
 const state={root,panel,ring,fill,value,cancel,title,ids:new Map(),total:0,valueNow:-1,cancelled:false,locked:false,previousFocus:document.activeElement};
 taleraBatch=state;ring.classList.add('talera-batch-indeterminate');
 cancel.onclick=()=>{if(state.locked||state.cancelled)return;state.cancelled=true;cancel.disabled=true;title.textContent=t('core.tell.batchMedia.cancelling')};
 panel.addEventListener('keydown',event=>{
  if(event.key==='Tab'){event.preventDefault();(cancel.disabled?panel:cancel).focus()}
  if(event.key==='Escape'&&!cancel.disabled){event.preventDefault();cancel.click()}
 });
 panel.tabIndex=-1;cancel.focus({preventScroll:true});
}
function taleraBatchCheck(){
 if(taleraBatch?.cancelled)throw new DOMException('Import cancelled','AbortError');
}
function taleraBatchConfigure(entries,selected){
 const b=taleraBatch;if(!b)return;
 b.root.hidden=false;
 for(const [id,file] of entries){
  const weight=Math.max(1,file.size),convert=kind(file)==='video'&&selected!=='original';
  b.ids.set(id,{weight,convert,conversion:0,copied:0});b.total+=weight*(convert?2:1);
 }
 taleraBatchPaint();
}
function taleraBatchPaint(finished=false){
 const b=taleraBatch;if(!b||!b.total)return;
 const measured=[...b.ids.values()].reduce((sum,v)=>sum+v.weight*(v.copied+(v.convert?v.conversion:0)),0);
 const percent=finished?100:Math.min(99,Math.max(b.valueNow,Math.floor(100*measured/b.total)));
 if(percent===b.valueNow)return;
 b.valueNow=percent;b.ring.classList.remove('talera-batch-indeterminate');b.ring.setAttribute('aria-valuemin','0');b.ring.setAttribute('aria-valuemax','100');b.ring.setAttribute('aria-valuenow',String(percent));
 b.fill.style.strokeDasharray=percent+' 100';b.value.textContent=percent+'%';
}
function taleraBatchConversion(id,p){
 const row=taleraBatch?.ids.get(id);if(!row||!row.convert||!Number.isFinite(p))return;
 row.conversion=Math.max(row.conversion,Math.min(1,Math.max(0,p/100)));taleraBatchPaint();
}
function taleraBatchCopied(id,done,total){
 const row=taleraBatch?.ids.get(id);if(!row||total<=0||!Number.isFinite(done))return;
 row.copied=Math.max(row.copied,Math.min(1,Math.max(0,done/total)));taleraBatchPaint();
}
function taleraBatchLock(){
 taleraBatchCheck();const b=taleraBatch;if(!b)return;
 b.locked=true;b.cancel.disabled=true;b.cancel.hidden=true;b.panel.focus({preventScroll:true});
}
async function taleraBatchComplete(saved){
 try{await saved;taleraBatchPaint(true);
  // Leave a single paint opportunity for completion; no extra media work.
  await new Promise(resolve=>setTimeout(resolve,160));
 }catch(_){/* The original save handler owns the actual error and recovery. */}
}
function taleraBatchEnd(){
 const b=taleraBatch;if(!b)return;
 taleraBatch=null;b.root.classList.remove('talera-batch-active');b.panel.remove();
 if(b.previousFocus?.isConnected)b.previousFocus.focus({preventScroll:true});
}
`;
 once('let taleraVideoImportActive=false;',controller+'\nlet taleraVideoImportActive=false;','CONTROLLER');
 once(" busy('Foto’s controleren','0 van '+chosen.length);"," busy('Foto’s controleren','0 van '+chosen.length);\n taleraBatchBegin();",'BEGIN');
 once('const existing=await duplicateIndex();','const existing=await duplicateIndex();taleraBatchCheck();','REVIEW');
 once('   entries.push([id,f]);','   entries.push([id,f]);taleraBatchCheck();','READ');
 once("   if(choice==='cancel')return;","   if(choice==='cancel')return;taleraBatchCheck();",'DUPLICATES');
 once("    const selected=qualityModule?.getVideoQuality()||'original';","    const selected=qualityModule?.getVideoQuality()||'original';\n    taleraBatchCheck();taleraBatchConfigure(entries,selected);",'PLAN');
 once("     const [id,source]=entries[n];if(kind(source)!=='video')continue;","     taleraBatchCheck();const [id,source]=entries[n];if(kind(source)!=='video')continue;",'CONVERSION_CHECK');
 once("onProgress:p=>busy(strings[6],p+'%')","onProgress:p=>taleraBatchConversion(id,p)",'CONVERSION_PROGRESS');
 once("      if(result.status==='optimized'){","      taleraBatchCheck();taleraBatchConversion(id,100);\n      if(result.status==='optimized'){",'CONVERSION_DONE');
 once("  const taleraReportVideoFallback=()=>","  if(!taleraBatch.total)taleraBatchConfigure(entries,'original');\n  taleraBatchLock();\n  const taleraReportVideoFallback=()=>",'LOCK');
 const write='savingOriginals=savingOriginals.then(()=>writeFiles(entries));';
 assert.equal(html.split(write).length,3,'BATCH_IMPORT_WRITE_COUNT');
 html=html.replaceAll(write,()=> 'savingOriginals=savingOriginals.then(()=>writeFiles(entries,taleraBatchCopied));');
 const saved='void saved.then(taleraReportVideoFallback).catch(()=>{});';
 assert.equal(html.split(saved).length,3,'BATCH_IMPORT_SAVE_COUNT');
 html=html.replaceAll(saved,()=>saved+'\n    await taleraBatchComplete(saved);');
 once(" }catch(e){showError('Import nog niet klaar: '+e.message);if(!groups.length)open('start')}"," }catch(e){if(!taleraBatch?.cancelled){showError('Import nog niet klaar: '+e.message);if(!groups.length)open('start')}}",'CANCEL_SAFE');
 once(' finally{taleraVideoImportActive=false;clearBusy()}',' finally{taleraBatchEnd();taleraVideoImportActive=false;clearBusy()}','END');
 const css=`<style id="talera-batch-media-style">
#busy.talera-batch-active{background:rgba(7,26,61,.38);padding:20px;z-index:1200}
#busy.talera-batch-active .busybox{width:min(100%,340px);box-sizing:border-box;padding:26px 22px;background:#fff;border-radius:24px;color:#071A3D;box-shadow:0 18px 60px rgba(7,26,61,.22)}
#busy.talera-batch-active .busybox > :not(.talera-batch-progress){display:none!important}
.talera-batch-progress{display:flex;flex-direction:column;align-items:center;gap:23px;outline:none}
#talera-batch-title{font-size:19px;font-weight:700;text-align:center}
.talera-batch-ring{width:132px;height:132px;position:relative;display:grid;place-items:center}
.talera-batch-ring svg{width:100%;height:100%;transform:rotate(-90deg);overflow:visible}
.talera-batch-ring circle{fill:none;stroke-width:7}
.talera-batch-track{stroke:#e1e7ef}
.talera-batch-fill{stroke:#23497E;stroke-linecap:round;stroke-dasharray:0 100}
.talera-batch-value{position:absolute;inset:0;display:grid;place-items:center;font-size:30px;font-weight:700;font-variant-numeric:tabular-nums}
.talera-batch-indeterminate .talera-batch-fill{stroke-dasharray:28 100}
.talera-batch-indeterminate svg{animation:talera-batch-turn 1.25s linear infinite}
@keyframes talera-batch-turn{to{transform:rotate(270deg)}}
@media(prefers-reduced-motion:reduce){.talera-batch-indeterminate svg{animation:none}}
.talera-batch-cancel{width:100%;min-height:48px;border:0;border-radius:15px;background:#eef2f7;color:#071A3D;font:inherit;font-weight:700;cursor:pointer}
.talera-batch-cancel[hidden]{display:none!important}
</style>`;
 once('</head>',css+'</head>','STYLE');
 return html;
}
