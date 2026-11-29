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
let taleraV61CoverBackgrounded=document.visibilityState==='hidden';
function taleraV61MissingCoverTiles(id){
  return [...document.querySelectorAll('.tile[data-id]')].filter(tile=>{
    const key=tile.dataset.id,file=assets.get(key);
    return (!id||id===key)&&file&&kind(file)==='video'&&!previewBlobs.has(key);
  });
}
function taleraV61RetryCover(id,delay=3500){
  if(document.visibilityState==='hidden'||!taleraV61MissingCoverTiles(id).length)return;
  let retry=taleraV61CoverRetries.get(id);
  if(!retry){retry={timer:null,attempted:false};taleraV61CoverRetries.set(id,retry)}
  if(retry.attempted||retry.timer!==null)return;
  retry.timer=setTimeout(()=>{
    retry.timer=null;
    if(document.visibilityState==='hidden')return;
    const tiles=taleraV61MissingCoverTiles(id);
    if(!tiles.length){taleraV61CoverRetries.delete(id);return}
    retry.attempted=true;
    for(const tile of tiles){
      const v=tile.querySelector('video.talera-v61-native-cover');
      if(!v)continue;
      if(v.readyState>=2&&v.videoWidth&&v.videoHeight){
        // A real decoded frame is already available: do not replace it.
        taleraV61CoverCaptures.get(v)?.();
      }else{
        // Release a stalled decoder; create the SAME muted cover afresh.
        v.remove();v.pause();v.removeAttribute('src');
        try{v.load()}catch(e){}
      }
    }
    taleraV61AttachNativeCovers();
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
window.addEventListener('pagehide',taleraV61SuspendCoverRetries);
window.addEventListener('pageshow',e=>taleraV61ResumeCoverRetries(e.persisted));
window.addEventListener('blur',()=>{taleraV61CoverBackgrounded=true});
window.addEventListener('focus',()=>taleraV61ResumeCoverRetries());
`;
 const anchors=[
  ["function taleraV61AttachNativeCovers(){",recovery+"function taleraV61AttachNativeCovers(){"],
  [" tiles.querySelectorAll('.tile').forEach(enableDrag);taleraV9EditorMediaControls(g);",
   " tiles.querySelectorAll('.tile').forEach(enableDrag);taleraV9EditorMediaControls(g);taleraV61AttachNativeCovers();"],
  ["main.querySelectorAll('.tile').forEach(enableDrag);$('addMore').onclick=",
   "main.querySelectorAll('.tile').forEach(enableDrag);taleraV61AttachNativeCovers();$('addMore').onclick="],
  ["void v.play().then(()=>setTimeout(()=>{if(v.isConnected){v.pause();void capture()}},250)).catch(()=>{});",
   "void v.play().then(()=>setTimeout(()=>{if(v.isConnected){v.pause();void capture()}},250)).catch(()=>{if(v.isConnected&&v.readyState>=2)void capture()});"],
  ["      pending=true;v.style.opacity='1';v.pause();\n      try{\n        const image=await drawnPreview(v,v.videoWidth,v.videoHeight);",
   "      pending=true;v.style.opacity='1';v.pause();\n      try{\n        await new Promise(done=>requestAnimationFrame(()=>done()));\n        if(!v.isConnected||!assets.has(id)||previewBlobs.has(id))return;\n        const image=await drawnPreview(v,v.videoWidth,v.videoHeight);"],
  ["    for(const e of ['loadeddata','seeked','canplay','timeupdate'])v.addEventListener(e,()=>void capture());",
   "    taleraV61CoverCaptures.set(v,capture);\n    for(const e of ['loadeddata','seeked','canplay','timeupdate'])v.addEventListener(e,()=>{if(v.readyState>=2&&v.isConnected&&v.videoWidth&&v.videoHeight){v.pause();v.style.opacity='1';void capture()}});"],
  ["    tile.appendChild(v);v.src=originalUrl(id);v.load();",
   "    tile.appendChild(v);v.src=originalUrl(id);v.load();\n    taleraV61RetryCover(id);"]
 ];
 for(const [before,after] of anchors){
  if(html.split(before).length!==2)throw Error('F5_EDITOR_VIDEO_COVER_SOURCE_CHANGED');
  html=html.replace(before,()=>after);
 }
 return html;
}
