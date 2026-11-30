// F5 only: preserve the approved recorder and post-narration video soundtrack.
// Safari may not composite a native video cover while opacity is zero;
// show the same existing silent video frame until its JPEG poster is ready.
// The existing editor preview video used to be audible while its recorder
// panel was hidden. Never mute the independent /present original sound round.
const originalVisibility='const mute=!!(panel&&!panel.hidden)';
const silentVisibility='const mute=true';
const originalVideoTag='controls playsinline preload="metadata"></video>';
const originalNativeOpacity='pointer-events:none;opacity:0;z-index:1';
const visibleNativeOpacity='pointer-events:none;opacity:1;z-index:1';
const silentVideoTag='muted controls playsinline preload="metadata"></video>';
export function muteEditorOnlyVideo(html){
 if(typeof html!=='string')throw Error('F5_EDITOR_HTML_MISSING');
 for(const anchor of [originalVisibility,originalVideoTag,originalNativeOpacity]){
  if(html.split(anchor).length!==2)throw Error('F5_EDITOR_VIDEO_MUTE_SOURCE_CHANGED');
 }
 return html.replace(originalVisibility,silentVisibility)
  .replace(originalVideoTag,silentVideoTag)
  .replace(originalNativeOpacity,visibleNativeOpacity);
}
export function undoEditorOnlyMute(html){
 return html.replace(silentVisibility,originalVisibility)
  .replace(silentVideoTag,originalVideoTag)
  .replace(visibleNativeOpacity,originalNativeOpacity);
}


// Reattach the already existing native cover on the first workbench render.
// A rejected autoplay promise on iPhone must not prevent a decoded frame
// from being captured. No presentation/player code is changed.
export function restoreEditorVideoCover(html){
 // Recover only an absent derived editor cover. The existing original file,
 // media ID, poster cache, native decoder and all save/player paths stay intact.
 const recovery=String.raw`
const taleraV61CoverRetries=new Map(),taleraV61CoverCaptures=new WeakMap();
const taleraV61ActiveCovers=new Set(),taleraV61RetiredCovers=new WeakSet();
let taleraV61CoverObserver=null;
// tileHtml runs once per tile, but all those requests need the same
// post-render DOM scan. Keep the direct workbench/overview calls intact.
let taleraV61CoverFramePending=false;
function taleraV61ScheduleNativeCovers(){
  if(taleraV61CoverFramePending)return;
  taleraV61CoverFramePending=true;
  requestAnimationFrame(()=>{
    taleraV61CoverFramePending=false;
    taleraV61AttachNativeCovers();
  });
}
// A removed tile no longer owns a native decoder. Explicitly reset only
// that retired element; its original URL can still belong to the editor.
function taleraV61RetireCover(v){
  if(!v||taleraV61RetiredCovers.has(v))return;
  taleraV61RetiredCovers.add(v);taleraV61ActiveCovers.delete(v);taleraV61CoverCaptures.delete(v);
  try{v.pause()}catch(e){}
  try{v.removeAttribute('src');v.load()}catch(e){}
  v.remove();
  if(!taleraV61ActiveCovers.size&&taleraV61CoverObserver){
    taleraV61CoverObserver.disconnect();taleraV61CoverObserver=null;
  }
}
function taleraV61TrackCover(v){
  taleraV61ActiveCovers.add(v);
  if(!taleraV61CoverObserver&&typeof MutationObserver==='function'){
    taleraV61CoverObserver=new MutationObserver(()=>{
      for(const cover of taleraV61ActiveCovers)if(!cover.isConnected)taleraV61RetireCover(cover);
    });
    taleraV61CoverObserver.observe(document.getElementById('app')||document.body,{childList:true,subtree:true});
  }
}
let taleraV61CoverBackgrounded=document.visibilityState==='hidden';
function taleraV61MissingCoverTiles(id){
  return [...document.querySelectorAll('.tile[data-id]')].filter(tile=>{
    const key=tile.dataset.id,file=assets.get(key);
    return (!id||id===key)&&file&&kind(file)==='video'&&!previewBlobs.has(key);
  });
}
function taleraV61RetryCover(id,delay=10500){
  if(document.visibilityState==='hidden'||!taleraV61MissingCoverTiles(id).length)return;
  let retry=taleraV61CoverRetries.get(id);
  if(!retry){retry={timer:null,attempts:0};taleraV61CoverRetries.set(id,retry)}
  if(retry.attempts>=3||retry.timer!==null)return;
  retry.timer=setTimeout(()=>{
    retry.timer=null;
    if(document.visibilityState==='hidden')return;
    const tiles=taleraV61MissingCoverTiles(id);
    if(!tiles.length){taleraV61CoverRetries.delete(id);return}
    retry.attempts++;
    for(const tile of tiles){
      const v=tile.querySelector('video.talera-v61-native-cover');
      if(!v)continue;
      if(v.readyState>=2&&v.videoWidth&&v.videoHeight){
        taleraV61CoverCaptures.get(v)?.();
      }else{
        // Release a stalled decoder; create the SAME muted cover afresh.
        taleraV61RetireCover(v);
      }
    }
    taleraV61AttachNativeCovers();
    taleraV61RetryCover(id);
  },delay);
}
function taleraV61SuspendCoverRetries(){
  taleraV61CoverBackgrounded=true;
  for(const retry of taleraV61CoverRetries.values())if(retry.timer!==null)clearTimeout(retry.timer);
  taleraV61CoverRetries.clear();
}
function taleraV61ResumeCoverRetries(force=false){
  if(document.visibilityState==='hidden')return;
  if(force||taleraV61CoverBackgrounded){
    taleraV61SuspendCoverRetries();taleraV61CoverBackgrounded=false;
  }
  for(const tile of taleraV61MissingCoverTiles())taleraV61RetryCover(tile.dataset.id,400);
}
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='hidden')taleraV61SuspendCoverRetries();
  else taleraV61ResumeCoverRetries();
});
window.addEventListener('pagehide',event=>{
  taleraV61SuspendCoverRetries();
  // Do not tear down an editor preserved by Safari/camera navigation.
  if(!event.persisted)for(const cover of taleraV61ActiveCovers)taleraV61RetireCover(cover);
});
window.addEventListener('pageshow',e=>taleraV61ResumeCoverRetries(e.persisted));
window.addEventListener('blur',()=>{taleraV61CoverBackgrounded=true});
window.addEventListener('focus',()=>taleraV61ResumeCoverRetries());
`;
 const anchors=[
  ["function taleraV61AttachNativeCovers(){",recovery+"function taleraV61AttachNativeCovers(){"],
  ["if(k==='video'&&!previewBlobs.has(id))requestAnimationFrame(taleraV61AttachNativeCovers);",
   "if(k==='video'&&!previewBlobs.has(id))taleraV61ScheduleNativeCovers();"],
  [" tiles.querySelectorAll('.tile').forEach(enableDrag);taleraV9EditorMediaControls(g);",
   " tiles.querySelectorAll('.tile').forEach(enableDrag);taleraV9EditorMediaControls(g);taleraV61AttachNativeCovers();"],
  ["main.querySelectorAll('.tile').forEach(enableDrag);$('addMore').onclick=",
   "main.querySelectorAll('.tile').forEach(enableDrag);taleraV61AttachNativeCovers();$('addMore').onclick="],
  ["void v.play().then(()=>setTimeout(()=>{if(v.isConnected){v.pause();void capture()}},250)).catch(()=>{});",
   "void v.play().catch(()=>{});void capture();"],
  ["      pending=true;v.style.opacity='1';v.pause();\n      try{\n        const image=await drawnPreview(v,v.videoWidth,v.videoHeight);",
   "      pending=true;v.style.opacity='1';\n      try{\n        const image=await mem.captureVideoPosterFrame?.(v,()=>v.isConnected&&assets.has(id)&&!previewBlobs.has(id));"],
  ["    for(const e of ['loadeddata','seeked','canplay','timeupdate'])v.addEventListener(e,()=>void capture());",
   "    taleraV61CoverCaptures.set(v,capture);\n    for(const e of ['loadeddata','seeked','canplay','playing'])v.addEventListener(e,()=>void capture());"],
  ["if(pending||!v.isConnected||!assets.has(id)||previewBlobs.has(id)||v.readyState<2||!v.videoWidth||!v.videoHeight)return;",
   "if(pending||taleraV61RetiredCovers.has(v)||!v.isConnected||!assets.has(id)||previewBlobs.has(id))return;"],
  ["if(image?.size&&assets.has(id)&&!previewBlobs.has(id)){",
   "if(image?.size&&v.isConnected&&!taleraV61RetiredCovers.has(v)&&assets.has(id)&&!previewBlobs.has(id)){"],
  ["if(native){native.pause();native.removeAttribute('src');native.remove()}",
   "if(native)taleraV61RetireCover(native)"],
  ["try{await writeFiles([['preview:'+id,image]])}catch(e){console.warn('TALERA videominiatuurcache',e)}",
   "try{await writeFiles([['preview:'+id,image]]);const owner=groups.find(g=>g.media?.includes(id));const key=owner?.canonicalByDraft?.[id];if(key)await mem.cacheVideoPoster?.(key,image)}catch(e){console.warn('TALERA videominiatuurcache',e)}"],
  ["v.addEventListener('error',()=>{v.remove();console.warn('TALERA: Safari kon de video niet voorvertonen')},{once:true});",
   "v.addEventListener('error',()=>{if(taleraV61RetiredCovers.has(v))return;taleraV61RetireCover(v);console.warn('TALERA: Safari kon de video niet voorvertonen');taleraV61RetryCover(id,700)},{once:true});"],
  ["    tile.appendChild(v);v.src=originalUrl(id);v.load();",
   "    tile.appendChild(v);taleraV61TrackCover(v);void capture();v.src=originalUrl(id);v.load();\n    taleraV61RetryCover(id);"]
 ];
 for(const [before,after] of anchors){
  if(html.split(before).length!==2)throw Error('F5_EDITOR_VIDEO_COVER_SOURCE_CHANGED');
  html=html.replace(before,()=>after);
 }
 return html;
}
