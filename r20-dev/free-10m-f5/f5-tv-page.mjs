// One receiver route on the existing Free Worker. The frame uses the SAME
// packaged /present HTML; no new timeline, photo, video or narrator motor.
import {languageCatalog} from './f5-language-catalog.mjs';
import {chooseLanguage,translate} from './f5-language.mjs';
export const TV_MODULE_NAMES=Object.freeze([
 'f5-language-catalog.mjs',
 'f5-tv-ui.mjs','f5-tv-session.mjs','f5-tv-presentation.mjs','f5-tv-peer.mjs',
 'f5-tv-pairing.mjs','f5-transfer-transport.mjs','f5-transfer-qr.mjs',
 'f5-transfer-scan.mjs','f5-transfer-jsqr.mjs'
]);
export const TV_MODULE_PATH='/__f5/tv/';
export const tvModule=C=>typeof C==='string'&&C.startsWith(TV_MODULE_PATH)&&TV_MODULE_NAMES.includes(C.slice(TV_MODULE_PATH.length));
export function tvLanguageModule(){
 const packs=Object.fromEntries(Object.entries(languageCatalog).map(([lang,pack])=>[lang,Object.fromEntries(Object.entries(pack).filter(([key])=>key.startsWith('tv.')))]));
 return 'export const languageCatalog=Object.freeze('+JSON.stringify(packs)+');\n';
}
export function tvReceiverPage(language='en'){
 const lang=chooseLanguage(language);
 const label=key=>translate(lang,key).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 return '<!doctype html><html lang="'+lang+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><title>TALERA TV</title><style>'+
 'html,body{margin:0;width:100%;height:100%;background:#102d49;color:#fff;font:20px system-ui,sans-serif}body{display:grid;place-items:center}#talera-tv-wait{max-width:90vw;text-align:center;padding:24px}#talera-tv-wait canvas{width:min(36vw,360px);height:auto;display:block;margin:20px auto;background:#fff}button{font:inherit;padding:.65em 1.3em;border-radius:12px;border:0;background:#fff;color:#102d49;margin:.35em}button:focus{outline:3px solid #ffbd62}#talera-tv-code{font-size:clamp(24px,5vw,60px);letter-spacing:.1em}#talera-tv-stage{position:fixed;inset:0;background:#102d49}#talera-tv-stage iframe{border:0;width:100%;height:100%}#talera-tv-stop{position:fixed;z-index:3;right:12px;bottom:12px;font-size:16px}[hidden]{display:none!important}</style></head>'+
 '<body><main id="talera-tv-wait"><h1>TALERA</h1><p id="talera-tv-status" role="status">'+label('tv.receiver.waitStatus')+'</p><canvas id="talera-tv-qr" hidden></canvas><p id="talera-tv-code" hidden></p><button id="talera-tv-confirm" hidden>'+label('tv.receiver.confirmButton')+'</button><button id="talera-tv-start">'+label('tv.receiver.connectButton')+'</button></main><div id="talera-tv-stage" hidden></div><button id="talera-tv-stop" hidden>'+label('tv.receiver.stopButton')+'</button><script type="module" src="/__f5/tv/f5-tv-ui.mjs"></script></body></html>';
}
export const TV_FRAME_CSP=[
 "default-src 'none'","base-uri 'none'","object-src 'none'","form-action 'none'","frame-ancestors 'self'",
 "connect-src blob:","img-src 'self' blob: data:","media-src blob: data:","font-src 'self' data:",
 "style-src 'self' 'unsafe-inline'","script-src 'self' 'unsafe-inline' blob:","worker-src 'none'","frame-src 'none'"
].join('; ');
export function renderTvPresentationFrame(original){
 if(typeof original!=='string'||!original.includes('id="photoStage"')||!original.includes('id="memoryStoryScroll"')||
    !original.includes('TaleraLibraryFactory.create(')||original.includes('TALERA_STRESS_MEMORIES'))throw Error('TV_ORIGINAL_PRESENTER_DRIFT');
 const marker=/window\.TaleraMemories=\{[^\n;]*localOnly:true\};/g;
 const matches=[...original.matchAll(marker)];
 if(matches.length!==1||original.split('<head>').length!==2||original.split('</body>').length!==2)throw Error('TV_ORIGINAL_BRIDGE_DRIFT');
 // No personal payload is embedded by the Worker. Only the already-paired
 // parent frame can provide a scoped, read-only library reference in RAM.
 const bridge=String.raw`window.TaleraMemories=(()=>{
  let library=null;
  try{if(window.parent!==window&&window.__taleraTvStorageBlocked===true)library=window.parent.__taleraTvTakeLibrary?.(window)||null}catch{}
  const deny=async()=>{throw Error('TV_READ_ONLY')};
  const empty={list:async()=>[],get:async()=>null,blob:async()=>null,mediaUrl:async()=>null,displayUrl:async()=>null};
  const read=library||empty;
  // The receiving parent and the original presenter run in different realms.
  // Rewrap the same immutable bytes so native Blob checks in both unchanged
  // presentation motors succeed; no persistence or extra network read.
  const frameBlob=async key=>{const blob=await read.blob(key);return blob==null?null:new Blob([blob],{type:blob.type})};
  // The actual photo element lives in THIS document. Create its object URL
  // here as well, instead of depending on cross-document Blob URL loading
  // in embedded TV browsers. Keep the original media/audio path unchanged.
  const pictureUrls=new Set();let departed=false,pictureState='not-requested';
  const current=()=>{try{return !departed&&!!library&&window.parent.__taleraTvTakeLibrary?.(window)===library}catch{return false}};
  const releasePictures=()=>{departed=true;for(const url of pictureUrls)URL.revokeObjectURL(url);pictureUrls.clear()};
  const frameDisplayUrl=async key=>{
   if(!current())return null;
   pictureState='receiving';
   try{
    const blob=await frameBlob(key);
    if(!current())return null;
    if(!blob?.size){pictureState='missing';return null}
    const url=URL.createObjectURL(blob);pictureUrls.add(url);pictureState='received';return url;
   }catch(error){if(current())pictureState='failed';throw error}
  };
  Object.defineProperty(window,'__taleraTvPictureState',{value:()=>pictureState});
  Object.defineProperty(window,'__taleraTvReleaseDisplayUrls',{value:releasePictures});
  window.addEventListener('pagehide',releasePictures,{once:true});
  window.TaleraGuestOneMemory={list:read.list,get:read.get};
  window.__taleraTvFrameAuthorized=Boolean(library);
  return Object.freeze({localOnly:true,list:read.list,get:read.get,blob:frameBlob,mediaUrl:read.mediaUrl,displayUrl:frameDisplayUrl,
   save:deny,remove:deny,retime:deny,setTags:deny,setBirthday:deny,birthday:()=>null,audit:deny});
 })();`;
 // Expose only a TV-specific adapter to the existing ordinary motor. The
 // normal presentation's code and pause semantics remain untouched.
 const controlMarker='  function ordinarySoundHint(show){';
 if(original.split(controlMarker).length!==2)throw Error('TV_ORDINARY_CONTROL_DRIFT');
 const tvControl=String.raw`  window.__taleraTvOrdinaryControl=Object.freeze({
    select(id,index){
      const memory=currentMemory();
      if(!window.__taleraTvFrameAuthorized||memory?.id!==id||!ordinaryMemory(memory))return;
      clearOrdinaryUserPause();showPhoto(memory,index,true);
    },
    resume(id){
      const memory=currentMemory();
      if(!window.__taleraTvFrameAuthorized||memory?.id!==id||!ordinaryPhotoEligible(memory))return;
      clearOrdinaryUserPause();scheduleAuto(memory);
    }
  });
`;
 const storageGuard=String.raw`<script id="talera-tv-storage-guard">
 (()=>{try{
  const blocked=()=>{throw Error('TV_PERSISTENCE_DISABLED')};
  const memoryStorage=()=>{const values=new Map();return Object.freeze({getItem:k=>values.get(String(k))??null,setItem:(k,v)=>values.set(String(k),String(v)),removeItem:k=>values.delete(String(k)),clear:()=>values.clear()})};
  for(const [key,value] of [['indexedDB',Object.freeze({open:blocked,deleteDatabase:blocked,databases:blocked})],['localStorage',memoryStorage()],['sessionStorage',memoryStorage()],['caches',Object.freeze({open:blocked,match:blocked,delete:blocked})]]){
   Object.defineProperty(window,key,{value,writable:false,configurable:false});
  }
  if(navigator.storage)Object.defineProperty(navigator.storage,'getDirectory',{value:blocked,configurable:false});
  if(navigator.serviceWorker)Object.defineProperty(navigator.serviceWorker,'register',{value:blocked,configurable:false});
  window.__taleraTvStorageBlocked=true;
 }catch{window.__taleraTvStorageBlocked=false}})();
 </script>`;
 // Keep the original ordinary and independent narration engines. Only the
 // TV-generated derivative borrows the receiver's explicitly activated
 // single audio element; it is never adopted into a short-lived iframe.
 const audibleNode="    const node=()=>{\n      if(!media){";
 const audibleClear="    const clear=()=>{if(!media)return;";
 const audibleOwner="      isOwner(who){return owner===who},";
 const ordinaryCurrent="  const ordinaryMemory=m=>!!(!document.hidden&&m&&!m._photoLoading&&";
 const narratorCurrent="  const isCurrent=s=>active===s&&s.generation===generation&&";
 const narratorStop="    if(s.interruptedRetryTimer)clearTimeout(s.interruptedRetryTimer);\n    if(s.audio){\n      s.audio.onplay=s.audio.onpause=s.audio.onended=null;";
 const narratorAttach='layer.appendChild(audio);s.audio=audio;';
 const narratorDetach='if(s.audio.parentElement!==document.body)document.body.appendChild(s.audio);';
 const frameCurrent='(!window.__taleraTvFrameAuthorized||!!window.parent.__taleraTvTakeAudible?.(window))';
 for(const boundary of [audibleNode,audibleClear,audibleOwner,ordinaryCurrent,narratorCurrent,narratorStop,narratorAttach,narratorDetach])
  if(original.split(boundary).length!==2)throw Error('TV_SHARED_AUDIBLE_SOURCE_DRIFT');
 const borrowedNode=String.raw`    const node=()=>{
      if(window.__taleraTvFrameAuthorized){
        media=window.parent.__taleraTvTakeAudible?.(window);
        if(!media)throw Error('TV_SHARED_AUDIBLE_UNAVAILABLE');
        return media;
      }
      if(!media){`;
 // The existing one-memory path must select the only active projection,
 // never a default timeline date or a prior owner selection.
 const selected="const selected=receivedProjection?memories[0]:isLocalId(wanted)?map.get('pwa:'+wanted):";
 if(original.split(selected).length!==2)throw Error('TV_ORIGINAL_SELECTION_DRIFT');
 // Defence in depth: no unscoped historical owner DB name remains in the
 // receiver, even on a browser that refuses a storage API override.
 // The original presenter also contains the private phone/desktop editor.
 // The TV only receives the scoped read-only projection.
 const tvSource=original
  .replace(/\nfunction photoTextChange\(story,manifest,storyId,mediaId,expected,value\)\{[\s\S]*?\nwindow\.TaleraMemories\.updatePhotoText=async\(storyId,mediaId,expected,value\)=>\{[\s\S]*?\n\};\n/,'\n')
  .replace(/<script id="talera-present-photo-text-script">[\s\S]*?<\/script>/,'')
  .replace(/<style id="talera-present-photo-text-css">[\s\S]*?<\/style>/,'');
 if(tvSource.includes('window.TaleraMemories.updatePhotoText=')||tvSource.includes('id="talera-present-photo-text-script"'))
  throw Error('TV_PRIVATE_PHOTO_EDITOR_DRIFT');
 let html=tvSource.replaceAll('talera-lifeline-dev-local-v1','talera-free-tv-denied-v1')
  .replaceAll('talera-dev-birthyear-v1','talera-free-tv-denied-birthyear-v1')
  .replace(marker,()=>bridge).replace(controlMarker,()=>tvControl+controlMarker)
  .replace(audibleNode,()=>borrowedNode)
  .replace(audibleClear,"    const clear=()=>{if(!media||!"+frameCurrent+")return;")
  .replace(audibleOwner,"      isOwner(who){return owner===who&&"+frameCurrent+"},")
  .replace(ordinaryCurrent,ordinaryCurrent+frameCurrent+"&&")
  .replace(narratorCurrent,narratorCurrent+frameCurrent+"&&")
  .replace(narratorStop,"    if(s.interruptedRetryTimer)clearTimeout(s.interruptedRetryTimer);\n    if(s.audio&&"+frameCurrent+"){\n      s.audio.onplay=s.audio.onpause=s.audio.onended=null;")
  .replace(narratorAttach,'if(!window.__taleraTvFrameAuthorized)layer.appendChild(audio);s.audio=audio;')
  .replace(narratorDetach,'if(!window.__taleraTvFrameAuthorized&&s.audio.parentElement!==document.body)document.body.appendChild(s.audio);')
  .replace(selected,
  "const selected=(receivedProjection||window.__taleraTvFrameAuthorized)?memories[0]:isLocalId(wanted)?map.get('pwa:'+wanted):");
 html=html.replace('<head>',()=>'<head>'+storageGuard+'<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><style>html{background:#102d49}body{visibility:hidden!important}html.talera-tv-visible body{visibility:visible!important}#talera-clean-social,#talera-clean-panel,#talera-clean-overlay,#talera-flow-home,#talera-more-menu,#talera-v5-editor-pencil,#talera-v21-pencil,#talera-capture-place,nav,.talera-context-share,.talera-memory-edit{display:none!important}</style>');
 html=html.replace('</body>',()=>String.raw`<script id="talera-tv-frame-ready">
 if(window.__taleraTvFrameAuthorized===true){
  document.documentElement.classList.add('talera-tv-visible');
  document.addEventListener('click',event=>{if(event.target?.closest?.('a,form,button[data-action=edit],button[data-action=share]')){event.preventDefault();event.stopImmediatePropagation()}},true);
  document.addEventListener('submit',event=>{event.preventDefault();event.stopImmediatePropagation()},true);
 }
 </script></body>`);
 return html;
}
// Keep the existing More/Settings menu and presenter. Home has the same
// menu, but not the presentation engine; enter the existing /present route
// only after the user deliberately chooses Presenteren in Settings.
export function installTvMenu(source){
 const mount="body.innerHTML=html+notice();taleraCleanFreeMenu();taleraRenderPeopleView();taleraRenderInbox();body.scrollTop=0;";
 const click="if(button.dataset.view){go(button.dataset.view);return}";
 const boot="document.documentElement.dataset.taleraMoreMenu='mounted';";
 const requested="if(['hub','account','login','privacy','messages','settings','people','mine','shared','subscription','help','language','storage'].includes(requestedMenu))open(requestedMenu);";
 if(typeof source!=='string'||[mount,click,boot,requested].some(marker=>source.split(marker).length!==2))throw Error('TV_MENU_SOURCE_DRIFT');
 return source.replace(mount,()=>mount+`
 if(state.view==='settings'&&taleraTvMenuEligible()&&(location.pathname!=='/present'||typeof window.__taleraTvControllerOpen==='function')){
  const storage=body.querySelector('[data-view="storage"]');
  if(storage){
   const icon='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="14" rx="2"/><path d="M8 21h8M12 17v4M10 7l5 3-5 3z"/></svg>';
   const template=document.createElement('template');template.innerHTML=option('tv',icon,t('menu.tv.settingsEntry'),'');
   if(template.content.firstElementChild)storage.after(template.content.firstElementChild);
  }
  taleraTvMaybeEnter();
 }`).replace(click,()=>`if(button.dataset.view==='tv'){
  if(state.view==='settings'&&taleraTvMenuEligible()){
   if(location.pathname==='/present'){
    if(typeof window.__taleraTvControllerOpen==='function'){close();window.__taleraTvControllerOpen()}
   }else location.assign('/present?talera_menu=tv');
  }
  return;
 }
 `+click).replace(requested,()=>requested+`
 // Show the existing Settings screen during an explicit Home-to-TV handoff.
 if(location.pathname==='/present'&&location.search==='?talera_menu=tv')open('settings');
 `).replace(boot,()=>boot+`
 function taleraTvMenuEligible(){
  return Boolean(state.account&&['/mijn-leven','/meldingen','/present'].includes(location.pathname)&&!new URLSearchParams(location.search).has('received'));
 }
 function taleraTvMaybeEnter(){
  if(!state.open||state.view!=='settings'||location.pathname!=='/present'||location.search!=='?talera_menu=tv'||!taleraTvMenuEligible()||
     typeof window.__taleraTvControllerOpen!=='function'||!window.TaleraLibrary||
     window.__taleraMoreMenu?.state?.()?.accountId!==state.account.id)return;
  // Consume the navigation intent; reload/back never starts a second session.
  history.replaceState(history.state,'','/present');
  if(state.open)close();
  window.__taleraTvControllerOpen();
 }
 function taleraTvEntryReady(){
  if(state.open&&state.view==='settings')render();
 }
 document.addEventListener('talera:tv-controller-ready',taleraTvEntryReady);
 document.addEventListener('talera:auth-ready',taleraTvEntryReady);
 taleraTvEntryReady();
 `);
}
export function attachTvController(html){
 if(typeof html!=='string'||html.split('</body>').length!==2)throw Error('TV_CONTROLLER_SHELL_DRIFT');
 return html.replace('</body>','<script type="module" src="/__f5/tv/f5-tv-ui.mjs"></script></body>');
}

