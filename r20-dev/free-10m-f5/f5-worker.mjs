import {publicGuestUrl} from './f5-domain-links.mjs';
import {chooseLanguage,requestLanguage,translate} from './f5-language.mjs';
// TALERA Free F5 - ONE continuous Free acceptance candidate, not a public release approval.
// Normal user registration and login control all personal data; no invitation
// code, temporary browser gate, or automatic account creation is required.
// No TALERA_BASE, D1 or permanent media binding. Private temporary WhatsApp R2 only.
import authPilot from '../free-10m-auth-pilot/auth-pilot-worker.mjs';
import {capturePlaceApi} from './f5-geonames.mjs';
import {peopleLinkApi} from './f5-people-link.mjs';
import {tvPairingApi} from './f5-tv-api.mjs';
import {tvModule,TV_MODULE_PATH,tvReceiverPage,renderTvPresentationFrame,TV_FRAME_CSP,attachTvController} from './f5-tv-page.mjs';
import {internalShareApi} from './f5-internal-share-api.mjs';
import {passwordResetPage} from './f5-password-reset-page.mjs';
import {GUEST_HOURS,GUEST_DURATION_HOURS,PREVIEW_LIMIT,validCompactJPEG} from '../free-10m-social-do/guest-preview-policy.mjs';
import {handleSocialRequest} from '../free-10m-social-do/social-worker.mjs';
import {
  readSessionCookie,sessionCookie,shaHex,json,sameOrigin,body,readBoundedBytes,readBoundedText,
  validatedBirthYear,
} from '../free-10m-auth-pilot/auth-util.mjs';
import {validatedDate} from '../free-10m-delivery/free-account-router.mjs';
import {approvedAssets,anonymousShells} from '../free-10m-delivery/generated/approved-assets.mjs';
import {assetizeHtml} from '../free-10m-delivery/rewrite.mjs';
import {personalizeHome,personalizePresent} from '../free-10m-delivery/free-birthdate-worker.mjs';
import {referencePages,guestPages,verifiedPublicScripts,verifiedPublicSupport,languageAssets,guestPresentScriptHashes} from './generated/public-template-map.mjs';
import {privateAccountScope,scopeLocalMemories} from './f5-local-scope.mjs';
import {alignEditedNarrationCueRefs} from './f5-edit-cue-rebind.mjs';
import {connectCompactPhotoImport,retainEditorCanonicalMediaIds} from './f5-editor-canonical-refs.mjs';
import {installLocationQueueWrites} from './f5-capture-place-enrichment.mjs';
import {preserveOriginalMediaIdsOnEdit} from './f5-library-editor-stable-save.mjs';
import {muteEditorOnlyVideo,restoreEditorVideoCover} from './f5-editor-video-mute-guard.mjs';
import {exposeScopedStorageAsData,patchAuthenticatedEditReturn,returnStorageKey} from './f5-edit-return.mjs';
import {editReturnBrowserSources} from './generated/f5-edit-return-browser.mjs';
import {localBackupPage} from './f5-local-backup-page.mjs';
import {renderOriginalTaleraShare,renderTaleraLanding,guestClientScript} from './f5-guest-experience.mjs';

export {
  FreeAuthAccount,FreeAuthEmail,FreeAuthHandle,FreeAuthSession,FreeAuthRate
} from '../free-10m-auth-pilot/auth-objects.mjs';
export {
  FreeSocialMemory,FreeSocialSharePointer
} from '../free-10m-social-do/social-objects.mjs';

const PUBLIC_PAGES=new Set(['/mijn-leven','/meldingen','/present','/tell']);
 // Offline provision only from an authenticated SAME TALERA page. The worker
 // checks the HttpOnly account session itself: no identity, media or secret
 // travels in a postMessage or moves into a second library.
 const OFFLINE_PREPARE_SNIPPET="<script id=\"talera-f5-offline-prep-v1\">(function(){if(!('serviceWorker' in navigator))return;function prepare(){navigator.serviceWorker.ready.then(function(r){r.active?.postMessage({type:'TALERA_OFFLINE_PREPARE_V1'})}).catch(function(){})}navigator.serviceWorker.addEventListener('controllerchange',prepare);globalThis.addEventListener?.('online',prepare);prepare()})();</script>";
 function scheduleVerifiedOfflineShell(html){
  if(typeof html!=='string'||html.split('</head>').length!==2||
     html.includes('talera-f5-offline-prep-v1'))
   throw Error('TALERA_OFFLINE_VERIFIED_HEAD_CHANGED');
  return html.replace('</head>',OFFLINE_PREPARE_SNIPPET+'</head>');
 }
// The approved V25 menu has exactly three visible destinations; the fourth
// "Gedeeld" destination was retired, but the original home grid stayed four
// columns wide. Adjust ONLY the three-column CSS rule, never the nav nodes,
// labels, URLs, visual theme, or the presentation/recording controls.
const OLD_HOME_NAV_GRID='.flow-nav{grid-template-columns:repeat(4,minmax(0,1fr))!important}';
const THREE_HOME_NAV_GRID='.flow-nav{grid-template-columns:repeat(3,minmax(0,1fr))!important}';
function evenlySpaceThreeHomeTabs(html){
  if(typeof html!=='string'||html.split(OLD_HOME_NAV_GRID).length!==2||
     !html.includes('id="navMine"')||!html.includes('id="navShared"')||
     !html.includes('id="navNotifications"')||!html.includes('id="navMore"'))
    throw Error('TALERA_HOME_NAV_SOURCE_DRIFT');
  return html.replace(OLD_HOME_NAV_GRID,THREE_HOME_NAV_GRID);
}

// Direct memory deep-links originally painted the built-in reference frame
// (memory 50) before R19 selected ?memory=3 or IndexedDB hydrated ?memory=local-*.
// Avoid that unrelated first frame. Only a direct, valid ONE-story selection is
// gated; all ordinary timelines, topic filters, voice, swipe and photos stay
// exactly as before. No image/media copy, URL change or persistent state.
// Prevent the OLD Home photo or narration from remaining painted while iOS
// fetches the ORIGINAL More/menu destination. The earlier destination-only
// guard did not cover this outgoing frame (observed on the real iPhone).
// This touches only the existing #navMore link on /mijn-leven, with exactly
// its approved href. Nothing changes about the regular presentation/player.
function shieldHomeWhileOpeningExistingMenu(html,requestUrl){
 const url=new URL(requestUrl);
 // The existing Meldingen tab reuses Home's exact document. Mount the same
 // account-menu module there, too, so a received story returns to the inbox.
 if(url.pathname==='/meldingen'&&!url.search){
  if(typeof html!=='string'||html.split('<head>').length!==2||!html.includes('id="navNotifications"'))
   throw Error('TALERA_NOTIFICATIONS_MENU_SOURCE_DRIFT');
  return html.replace('<head>','<head><script id="talera-f5-home-original-menu-module" type="module" src="/__clean/menu-integration.mjs"></script>');
 }
 if(url.pathname!=='/mijn-leven'||url.search)return html;
 if(typeof html!=='string'||html.split('<head>').length!==2||
    !html.includes('id="navMore"')||
    !html.includes('/present?talera_menu=hub'))
   throw Error('TALERA_HOME_MORE_OUTGOING_SOURCE_DRIFT');
 const early=String.raw`(function(){
   const target='/present?talera_menu=hub';
   const root=document.documentElement;
   const cssClass='talera-f5-home-leaving-for-original-menu';
   window.addEventListener('pageshow',()=>root.classList.remove(cssClass));
   document.addEventListener('click',event=>{
     if(event.defaultPrevented||event.button!==0||event.metaKey||
        event.ctrlKey||event.shiftKey||event.altKey)return;
     const link=event.target?.closest?.('a#navMore');
     if(!link||link.getAttribute('href')!==target)return;
     // Reuse the SAME approved account menu already mounted on Home.
     // Its original open/render/back/close handlers and local account state
     // remain responsible; never navigate through the presentation engine.
     // Keep the original URL as a safe fallback when its module is unavailable.
     event.preventDefault();
     const native=()=>{
       const controller=window.__taleraMoreMenu;
       if(!controller?.ready||typeof controller.open!=='function'||
          !document.getElementById('talera-more-menu'))return false;
       controller.open('hub');
       return true;
     };
     if(native())return;
     let attempts=0;
     const tryOnceReady=()=>{
       if(native())return;
       if(++attempts<12){setTimeout(tryOnceReady,20);return}
       // The fallback retains the previously iPhone-proven no-photo-flash
       // protection if the approved menu script could not initialize.
       root.classList.add(cssClass);
       let gone=false;
       let fallback;
       const enter=()=>{
         if(gone)return;gone=true;clearTimeout(fallback);
         window.location.assign(target);
       };
       fallback=setTimeout(enter,650);
       requestAnimationFrame(()=>requestAnimationFrame(enter));
     };
     tryOnceReady();
   },true);
 })();`;
 const mask='<style id="talera-f5-home-outgoing-menu-mask">'+
   'html.talera-f5-home-leaving-for-original-menu{background:#f7f5f0!important}'+
   'html.talera-f5-home-leaving-for-original-menu body{visibility:hidden!important}'+
   '</style>';
 const script='<script id="talera-f5-home-outgoing-menu-nav">'+early+'</script>';
 // This is the original /present account-menu module, not a copied menu,
 // player, new route, new app or account binding. ES modules run after HTML
 // parsing, so its existing DOM bootstrap sees the real Home document.
 const nativeMenu='<script id="talera-f5-home-original-menu-module" type="module" src="/__clean/menu-integration.mjs"></script>';
 return html.replace('<head>','<head>'+mask+script+nativeMenu);
}

// The APPROVED Home "Meer" navigates to /present?talera_menu=hub.
// Before the original account menu mounts, the original presentation may
// briefly paint a selected photo/video/narrator. Mask ONLY that intermediate
// first paint, never the menu or the ordinary /present engine. Preserve the
// same original menu DOM, route, click handlers, account and local media.
function preventHomeMenuPresentationFlash(html,requestUrl){
 const url=new URL(requestUrl);
 if(url.pathname!=='/present'||!['?talera_menu=hub','?talera_menu=tv'].includes(url.search))return html;
 if(typeof html!=='string'||html.split('<head>').length!==2||
    !html.includes('id="photoStage"')||!html.includes('</head>'))
   throw Error('TALERA_ORIGINAL_HOME_MENU_ENTRY_SOURCE_DRIFT');
 const early=String.raw`(function(){
   const root=document.documentElement;
   root.classList.add('talera-hub-menu-booting');
   let observer=null;
   const finish=()=>{
     root.classList.remove('talera-hub-menu-booting');
     if(observer)observer.disconnect();
     clearTimeout(fallback);
   };
   const check=()=>{
     const menu=document.getElementById('talera-more-menu');
     // The ORIGINAL menu now owns the screen; reveal body and preserve its
     // existing close/back behavior, without touching the presentation.
     if(menu&&!menu.hidden&&menu.getBoundingClientRect().width>0)finish();
   };
   observer=new MutationObserver(check);
   observer.observe(document,{childList:true,subtree:true,attributes:true,
     attributeFilter:['hidden','class','style']});
   const fallback=setTimeout(finish,8000); // Never strand the app if menu fails.
   document.addEventListener('DOMContentLoaded',check,{once:true});
   check();
   window.addEventListener('pagehide',()=>{observer.disconnect();clearTimeout(fallback)},
     {once:true});
 })();`;
 const markup='<script id="talera-f5-menu-entry-before-paint">'+early+'</script>'+
  '<style id="talera-f5-menu-entry-no-presentation-flash">'+
  'html.talera-hub-menu-booting{background:#f7f5f0!important}'+
  'html.talera-hub-menu-booting body{visibility:hidden!important}'+
  '</style>';
 return html.replace('<head>','<head>'+markup);
}

function hideUnselectedEntryPhoto(html,requestUrl){
 const url=new URL(requestUrl);
 if(url.pathname!=='/present'||!url.searchParams.has('memory')||!allowedLocalUiSearch(url))return html;
 const id=url.searchParams.get('memory');
 // R19 handles original IDs 1..50. Do not gate unsupported numeric navigation.
 const existingRef=/^\d+$/.test(id)&&((Number(id)>=1&&Number(id)<=50)||
   (Number(id)>=1001&&Number(id)<=1450));
 const covered=LOCAL_STORY_ID.test(id)||existingRef;
 if(!covered)return html;
 // The APPROVED Home already links to numeric sample #1031, but its old
 // R19 bridge rejected all IDs >50 and briefly displayed reference #50.
 // Select only an actual existing 450-series reference; no new story or demo.
 if(Number(id)>=1001&&Number(id)<=1450){
   const oldBridge='if(!Number.isInteger(id)||id<1||id>50)return;';
   const updatedBridge='if(!Number.isInteger(id)||!((id>=1&&id<=50)||(id>=1001&&id<=1450)))return;';
   if(html.split(oldBridge).length!==2)
     throw Error('TALERA_EXISTING_REFERENCE_DEEP_LINK_SOURCE_DRIFT');
   html=html.replace(oldBridge,updatedBridge);
 }
 if(typeof html!=='string'||html.split('<head>').length!==2||
    !html.includes('id="photoStage"')||
    !html.includes('id="memoryPhotoA"')||
    !html.includes('id="memoryCaption"')||
    !html.includes('talera-lifeline-r19-bridge')||
    !html.includes('talera-zero-memory-adapter'))
   throw Error('TALERA_DIRECT_MEMORY_ENTRY_SOURCE_DRIFT');
 const js=String.raw`(function(){
   const requested=document.currentScript.dataset.memory;
   const root=document.documentElement;
   root.classList.add('talera-direct-memory-entering');
   const isTarget=m=>m&&(
     String(m.storyId||'')===requested ||
     String(m.id)==='pwa:'+requested ||
     String(m.id)===requested
   );
   let poll=0,settling=false;
   const photoReady=m=>{
     if(m._photoLoading)return false;
     const items=m._zeroItems||[];
     const isTextOnly=!!m._taleraLocal&&!items.some(x=>x.kind==='photo'||x.kind==='video');
     if(isTextOnly)return true;
     // A direct local video may decode before an optional JPEG exists.
     // Only the product player's exact active-original ownership predicate
     // can release the existing anti-flash gate; never a hidden decoder.
     if(window.__taleraF5DirectOrdinaryFrameReady?.(m)===true)return true;
     const front=document.getElementById('memoryPhotoA');
     if(!front||!m.image)return false;
     return front.getAttribute('src')===m.image &&front.complete&&front.naturalWidth>0;
   };
   const reveal=()=>{
     const m=window.__taleraTimelineRuntime?.currentMemory?.();
     if(!isTarget(m)||!photoReady(m))return;
     root.classList.remove('talera-direct-memory-entering');
     clearInterval(poll);
   };
   const tick=()=>{
     const m=window.__taleraTimelineRuntime?.currentMemory?.();
     if(!isTarget(m)||!photoReady(m)||settling)return;
     settling=true;
     // Retain the original two-frame anti-flash handoff. On WebKit, a
     // first local video may start while the nested rAF callback is delayed
     // or suppressed, leaving a fully loaded own image/video HIDDEN.
     // Fallback only after isTarget + decoded original visual readiness.
     const finish=()=>{
       settling=false;
       reveal();
     };
     requestAnimationFrame(()=>requestAnimationFrame(finish));
     setTimeout(finish,180);
   };
   poll=setInterval(tick,40);
   tick();
   window.addEventListener('pagehide',()=>clearInterval(poll),{once:true});
 })();`;
 const markup='<script id="talera-direct-memory-entry-guard" data-memory="'+id+'">'+js+'</script>'+
  '<style id="talera-direct-memory-entry-style">'+
  'html.talera-direct-memory-entering #photoStage,'+
  'html.talera-direct-memory-entering #memoryCaption{visibility:hidden!important}'+
  '</style>';
 return html.replace('<head>','<head>'+markup);
}

const AUTH_PATHS=new Set(['/api/register','/api/login','/api/logout','/api/me','/api/profile',
 '/api/password-reset/request','/api/password-reset/confirm']);
// iOS fetches install icons independently of the browser login cookie.
// These four static install resources are public. Account data remains private.
const PUBLIC_INSTALL_ICON_PATHS=new Set([
 '/apple-touch-icon.png','/pwa-192.png','/pwa-512.png',
 '/manifest.webmanifest'
]);
// Separate opt-in QA page, not linked into original approved TALERA interface.
const BACKUP_MODULES=Object.freeze({
 '/__f5/f5-portable-idb.mjs':'f5-portable-idb.mjs',
 '/__f5/f5-portable-archive.mjs':'f5-portable-archive.mjs',
 '/__f5/f5-library-persistence.mjs':'f5-library-persistence.mjs',
 '/__f5/backup-controller.mjs':'f5-backup-controller.mjs',
 '/__f5/f5-transfer-controller.mjs':'f5-transfer-controller.mjs',
 '/__f5/f5-transfer-library.mjs':'f5-transfer-library.mjs',
 '/__f5/f5-transfer-transport.mjs':'f5-transfer-transport.mjs',
 '/__f5/f5-transfer-diagnostic.mjs':'f5-transfer-diagnostic.mjs',
 '/__f5/f5-transfer-qr.mjs':'f5-transfer-qr.mjs',
 '/__f5/f5-transfer-scan.mjs':'f5-transfer-scan.mjs',
 '/__f5/f5-transfer-jsqr.mjs':'f5-transfer-jsqr.mjs'
});
const HEX64=/^[a-f0-9]{64}$/;
const LOCAL_STORY_ID=/^local-[a-z0-9-]{8,90}$/i;
// Verbatim CURRENT value from the two original approved home/present pages.
// The CI integration test compares both frozen public source snapshots to this.
const APPROVED_UI_VERSION='talera-storage-v37-20261022';
function allowedVersionCheck(url,method){
  if(method!=='GET'||url.pathname!=='/api/version')return false;
  const pairs=[...url.searchParams.entries()];
  return pairs.length===1&&pairs[0][0]==='check'&&/^\d{13}$/.test(pairs[0][1]);
}
function allowedLocalUiSearch(url){
  if(!PUBLIC_PAGES.has(url.pathname))return false;
  const pairs=[...url.searchParams.entries()];
  // One Home tile has one exact opening memory AND its original scope.
  // Only a local story ID and precisely one existing theme/decade selector
  // may be combined. Never accept repeated keys or arbitrary query data.
  if(url.pathname==='/present'&&pairs.length===2&&url.searchParams.getAll('memory').length===1&&LOCAL_STORY_ID.test(url.searchParams.get('memory')||'')){
    const scope=pairs.find(([key])=>key!=='memory');
    if(!scope||!['theme','decade'].includes(scope[0]))return false;
    const single=new URL('/present',url.origin);
    single.searchParams.set(scope[0],scope[1]);
    return allowedLocalUiSearch(single);
  }
  if(pairs.length!==1)return false;
  const [key,id]=pairs[0];
  // The approved Mijn leven bottom-bar "Meer" points to exactly this
  // SAME-ORIGIN original presentation/menu. It was incorrectly rejected
  // by F5's local-memory-only query filter (real iPhone 404). The only
  // additional literal is the Settings-to-TV handoff; no extra parameters.
  if(url.pathname==='/present'&&key==='talera_menu'&&(id==='hub'||id==='tv'))return true;
  // The already-approved home has shortcut URLs for year browsing and its
  // original sample memories. Do not invent a new timeline or open any API:
  // validate ONLY those literal existing first-party presentation selectors.
  if(url.pathname==='/present'&&key==='year')
    return /^\d{4}$/.test(id)&&Number(id)>=1900&&Number(id)<=new Date().getFullYear();
  if(url.pathname==='/present'&&key==='decade')
    return /^\d{4}$/.test(id)&&Number(id)>=1900&&Number(id)<=new Date().getFullYear()&&Number(id)%10===0;
  // Personal story topics are short user-entered labels, never code or an API route.
  if(url.pathname==='/present'&&key==='theme')
    return id.length>0&&id.length<=36&&id===id.trim()&&
      !/[\u0000-\u001f\u007f<>\\]/.test(id);
  if(url.pathname==='/present'&&key==='memory'&&/^\d{1,6}$/.test(id))
    return Number(id)>=1&&Number(id)<=100000;
  if(url.pathname==='/present'&&key==='received')return /^[a-f0-9]{64}$/.test(id);
  // The original local memory and editing routes retain their strict IDs.
  return ((url.pathname==='/mijn-leven'&&key==='published')||
      (url.pathname==='/tell'&&key==='edit')||
      (url.pathname==='/present'&&key==='memory'))&&LOCAL_STORY_ID.test(id);
}
// iPhone/embedded browsers may append passive link-open parameters.
// Canonicalize ONLY GETs for already-existing app pages; NEVER carry extra
// parameters into the signed-in page, account APIs, backup, or share routes.
// A functional page parameter must still pass the original exact route check.
function canonicalReferralUiPath(url,method){
  if(method!=='GET'||!PUBLIC_PAGES.has(url.pathname)||
     url.search.length>1536)return null;
  const pairs=[...url.searchParams.entries()];
  if(!pairs.length||pairs.length>12)return null;
  let functional=null,passive=0;
  const functionKeys=new Set(['talera_menu','published','edit','memory','year','decade','theme','received']);
  const reserved=/^(?:account|user|db|database|scope|story|file|redirect|return|return_url|next|url|token|code|key|auth|session|password|email|birthDate|state|callback|target|share|origin|id|path|wis-alle-verhalen)$/i;
  for(const [key,value] of pairs){
    if(key.length>64||value.length>256||/[\u0000-\u001f\u007f]/.test(key+value))
      return null;
    if(functionKeys.has(key)){
      if(functional)return null; // No duplicates, no conflicting modes.
      functional=[key,value];
    }else{
      // Strip untrusted referral tags from the address before rendering.
      // Sensitive selectors are NOT permitted even when ignored by the UI.
      if(!/^[a-z_][a-z0-9_-]*$/i.test(key)||reserved.test(key)||
         key.startsWith('__'))return null;
      passive++;
    }
  }
  if(!passive)return null;
  if(!functional)return url.pathname;
  const canonical=new URL(url.pathname,url.origin);
  canonical.searchParams.set(functional[0],functional[1]);
  return allowedLocalUiSearch(canonical)?canonical.pathname+canonical.search:null;
}
const F5_BROWSER_CSP=[
  "default-src 'self' blob: data:",
  "base-uri 'self'","object-src 'none'","frame-ancestors 'none'",
  // Local IndexedDB media previews can use fetch(blob:...), never Cloudflare.
  "connect-src 'self' blob:","form-action 'self'",
  "img-src 'self' https: blob: data:",
  "media-src 'self' blob: data: https:",
  "font-src 'self' https: data:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self' 'unsafe-inline' blob:",
  "worker-src 'self' blob:"
].join('; ');
// Reviewed fixed inline scripts for the existing private backup page; preserve its pinned UI source.
const SHARED_PRESENT_SCRIPT_SRC=[
  "script-src 'self'",
  "'sha256-z+7fiNTq/TDxsAC+1Qn5KrtWmjJcyB85WjmP7ncLfB0='",
  "'sha256-lA1E9cRwIoU8t40tKL8HwUgFq+DCXv8FKIgdaVXe1EI='",
  "'sha256-V1OZILZ9zB0XUlRSIJZDsxl+nvIXP7R0nB4xANzWAZU='",
  "'sha256-Qjku7dJOf3nEpy1xsqcp037PLZcXuVQc/B1/hhePTS0='",
  "'sha256-a6mbwTCV2DmwY6+2v9PqRmiWo2uVo7DpAw0xxpSYnSU='",
  "'sha256-ON0e5brh/B2xYPnQYuEx4GnqrZ19ouEmUQbhR3JtEag='",
  "'sha256-D3hKNVhPRNQgqWghXyoc7Bmq/pDaC8/akfkhSa83Hao='",
  "'sha256-tvv4MWxcnCwlQbjalrySJaI/WHFtCbyfPomOJKuw2us='",
  "'sha256-5552kTdX/EENcF0KJyh0SUER6CJvp3TPof6OVji1Kz0='",
  "'sha256-cAvkMI7cnbWeE5QSMwySMtk1F3ezrx7td0xHCEDJpFc='",
  "'sha256-UCGPlstFYVTrO1KKC3rdWn5nYRRVmQc+0TmxtUIseFI='",
  "'sha256-+RWyCQK+vCd695TPFPXzSh2OOLLdUcwzW9YBzfhL7dY='",
  "'sha256-xIo1c4S9Ec3RBI8tYpFlG7oFvN2BTZ/v/EXl0KzXm4Y='",
  "'sha256-VQegSBkPWuaMPz2J5B0VVXarhuloc8hFpAnSef7WwmE='",
  "'sha256-B9zNv1JHwQyKCctFb8LZgZ4N+ifpH4vEU2qQqfxgIeM='",
  "'sha256-TPbdRzcUMWUNVIP08yTAo9bu2AQ7IzStMbF6lEOcoVw='",
  "'sha256-Qh30OMtUyzfd1giOWPjpuf6n1lBS9dRCdYTNKoyq/KY='",
  "'sha256-x6DPH9y1KC/4QUelSHMOlbNegwYYPqBgV2VRdVdTvCA='",
  "'sha256-zrF93R6PWPkXyfSr3Lj+tjWOlj62tw2+50WFiRihZAU='",
  "'sha256-rUuLt5kjpVCzBt6X6P/l5rCvi7Cj0/FU1QW3rdL7fiU='",
  "'sha256-37zW6Rv9lRYEaZ4zb8kYKZEBn/UubfHDaH6+/7FhRkg='",
  "'sha256-mabKZQMSW++kV57P1fjchQA99FWMlUs7rrNVPtxga6w='",
  "'sha256-thPcxa+HXwwgRIUMZBxETFCFz9D8Z9PRzCjRmxgYIhg='",
  "'sha256-vRv2vfYvFISjMUAk2O30XiTix6UYWHCMpHcKxqkuUPs='",
  "'sha256-+HELwel54Hg/FC+1fOkIAOy7FNKwoatqpiwwZRiofz8='",
  "'sha256-IewXCKDmQX2iJtXbyPa1f1o5GpZY1AxBnZf0n3mzO4A='",
  "'sha256-xwnrSzc+rZshwQS0pBzDES6at7HBrro+/U9v7hGhAEo='",
  "'sha256-Kr7gPuWnVonXtjNhKWZfbtqV2scHW/K8Eoux4wrIcXo='",
  "'sha256-gdbA197ahFR0sAXl/L9YOF9qEfBl9m7lgH7KzRjkQaM='",
  "'sha256-MHfi0StXJrf3cWrZS283CsCCk9T4i/BVckUa++m083g='",
  "'sha256-XpDXRa2pZZke6Ga0n6XE0CNQJjl9e5PESDJGwzjS7xI='",
  "'sha256-UgH/Tlh11cKMBmmbuze5QShLGeFQJ36IS3UhxFBOUIg='",
  "'sha256-lmOnQaTPPJKINNhlO0LkzybDXCu1sCDaj/nNUm6UvU0='",
  "'sha256-IxJ39GgrJPpIN6Lpzg+1Zks3lYF3XTRvFV0T64Z7T08='",
  "'sha256-vidJexsWbmJW6N5w0Cqbz0pZX3My4HxcFEbzvJrzsyM='",
  "'sha256-X/gecLuwmi6fWwaM1n+E1A+BNuq0FxPmoGzbno6Td3E='",
  "'sha256-TbK+lPj/oDeQy3cShxnwF+13xApiZ1zD7fcNL8gWKvo='",
].join(' ');
const ANONYMOUS_HOME_SCRIPT_SRC=[
  "script-src 'self'",
  "'sha256-ZYzsrelLRx3vI08k8ljd/bzSJabZn1R7q5b2NLFskD8='",
  "'sha256-V1OZILZ9zB0XUlRSIJZDsxl+nvIXP7R0nB4xANzWAZU='",
  "'sha256-FYDSRSx0edsszYJor3VbGNG4KmKHnrQ2Myz6Pr3CGi0='",
  "'sha256-WuptdB9ILYDlqx7u9d0aHfoazAg5qKxLHmxtF4/OLj0='",
  "'sha256-WLwvKbuE2m37uv3gxxjkgg44BkA73AbhHJ8YpKfI2BE='",
  "'sha256-RVikeBJzEUliApALJ3EAjxBVwPortDrbHjoqGk6m8+0='",
  "'sha256-Q7YN54FSO+dSehM9CZqnAfGeTaFrdYA8Zn3s48jITyQ='",
  "'sha256-FCbc6rhPnb/excLeaQ6Dy/bX3iqycCWaJmFvTHOOvWU='",
  "'sha256-NCtVIcocKiCNiSWvcTP3dWVNIsJ9JcXokgcXHkReJ74='",
  "'sha256-Bc53SqZWNxtCuRpfP8tvRiVS8IGDgScbJ3z6NJKduPU='",
  "'sha256-zdgg/niNYXCqn2VwWLLCOcakvb4CxPTpNf2BSZrfIQw='",
  "'sha256-KC3e1AM1XaIUbf4J+BgffSuNovt2PPdx9eBZdQ7q6nY='",
  "'sha256-+aCFzzJsiegRSi1FA4tIfZ5mOzQJh90094iMS86nUsU='",
  "'sha256-2q3eR9yfk2HRivZLG8g0pyWutvUlF0uNnxvE/wqP07E='",
  "'sha256-gdbA197ahFR0sAXl/L9YOF9qEfBl9m7lgH7KzRjkQaM='",
  "'sha256-4D4WIM33hS3lJf/za9BVzJHZK2OGdypVKcUsdYGl188='",
  "'sha256-XpDXRa2pZZke6Ga0n6XE0CNQJjl9e5PESDJGwzjS7xI='",
  "'sha256-lmOnQaTPPJKINNhlO0LkzybDXCu1sCDaj/nNUm6UvU0='",
  "'sha256-IxJ39GgrJPpIN6Lpzg+1Zks3lYF3XTRvFV0T64Z7T08='",
  // Exact pinned build fingerprints verified by NL acceptance run 48942700407.
  "'sha256-gYCh2uiQS6pi9aihQQSiNHlnT7Suza81QJiV7cgcvRQ='",
  "'sha256-hbowSp/0r3bxnwQQSJ00p6++WQqgtGHHCVSty0wDE6U='",
  "'sha256-J0l8xK6PUy0lZKdYy+8wu2qwpFW1CYpNsz7IitpKC2w='",
  "'sha256-sO/aywkllzlUtSI7/RvlsijNuFqw8TE5xfDP7wh07Hw='",
  "'sha256-M+RSIzsjPVv0LWtVvWeeL0f2lGaAkcyBnM2p2z2kyCU='",
  "'sha256-/ldwn+coNTHjngr+t/gT2lA5QlDzEd22hX0AagvVwTM='",
  "'sha256-Ty0JKwCJBwkkqmxED6EH0U8V4flD2412PNEJ37TBY88='",
].join(' ');
const HOME_MENU_SCRIPT="'sha256-46alyAOGg3JXCT9H+CkSyn02UoART5MMpHghG6bsg/I='";
const ANONYMOUS_PRESENT_SCRIPT_SRC=[
  "script-src 'self'",
  "'sha256-ZYzsrelLRx3vI08k8ljd/bzSJabZn1R7q5b2NLFskD8='",
  "'sha256-V1OZILZ9zB0XUlRSIJZDsxl+nvIXP7R0nB4xANzWAZU='",
  "'sha256-kofVytvyfdn1bbugqd15OUWkGZT42AovMwWY6mtG1WE='",
  "'sha256-K9uB4JVBYmHo0fUuYnK4GfUnRBroAgnwnVL+gM6vPDU='",
  "'sha256-ON0e5brh/B2xYPnQYuEx4GnqrZ19ouEmUQbhR3JtEag='",
  "'sha256-D3hKNVhPRNQgqWghXyoc7Bmq/pDaC8/akfkhSa83Hao='",
  "'sha256-tvv4MWxcnCwlQbjalrySJaI/WHFtCbyfPomOJKuw2us='",
  "'sha256-qZ+3NYBVvlzJjmk1+4LTM7WuMDDAa/V8S5CrN/Yw9oY='",
  "'sha256-Sro7x1bv4COS+7BUw9K+czcrmwB/XtePoaUu0XsXXQE='",
  "'sha256-xIo1c4S9Ec3RBI8tYpFlG7oFvN2BTZ/v/EXl0KzXm4Y='",
  "'sha256-cFeV1aDluYfHRPke+tIjySk2TjhMERPXSAi6ZVp/veM='",
  "'sha256-dWzJDEtTjZ3wrG1MlV4cBHHiZFJiotGQYfCdljueh5c='",
  "'sha256-TPbdRzcUMWUNVIP08yTAo9bu2AQ7IzStMbF6lEOcoVw='",
  "'sha256-Qh30OMtUyzfd1giOWPjpuf6n1lBS9dRCdYTNKoyq/KY='",
  "'sha256-x6DPH9y1KC/4QUelSHMOlbNegwYYPqBgV2VRdVdTvCA='",
  "'sha256-zrF93R6PWPkXyfSr3Lj+tjWOlj62tw2+50WFiRihZAU='",
  "'sha256-rUuLt5kjpVCzBt6X6P/l5rCvi7Cj0/FU1QW3rdL7fiU='",
  "'sha256-37zW6Rv9lRYEaZ4zb8kYKZEBn/UubfHDaH6+/7FhRkg='",
  "'sha256-Q7YN54FSO+dSehM9CZqnAfGeTaFrdYA8Zn3s48jITyQ='",
  "'sha256-1EUXNmzEvlbJwVDj8FjIEEM+6tFsWAHDUaR+cSdrJR0='",
  "'sha256-+aCFzzJsiegRSi1FA4tIfZ5mOzQJh90094iMS86nUsU='",
  "'sha256-LpRXvHeZtfg7dliORctYPiHpOVEmdqZapWX3W50iX+g='",
  "'sha256-IewXCKDmQX2iJtXbyPa1f1o5GpZY1AxBnZf0n3mzO4A='",
  "'sha256-xwnrSzc+rZshwQS0pBzDES6at7HBrro+/U9v7hGhAEo='",
  "'sha256-Kr7gPuWnVonXtjNhKWZfbtqV2scHW/K8Eoux4wrIcXo='",
  "'sha256-gdbA197ahFR0sAXl/L9YOF9qEfBl9m7lgH7KzRjkQaM='",
  "'sha256-MHfi0StXJrf3cWrZS283CsCCk9T4i/BVckUa++m083g='",
  "'sha256-XpDXRa2pZZke6Ga0n6XE0CNQJjl9e5PESDJGwzjS7xI='",
  "'sha256-aaJTNSRdTwMjyFUOqAkZaSjilF3TGhastHwbcknSInY='",
  "'sha256-lmOnQaTPPJKINNhlO0LkzybDXCu1sCDaj/nNUm6UvU0='",
  "'sha256-IxJ39GgrJPpIN6Lpzg+1Zks3lYF3XTRvFV0T64Z7T08='",
  "'sha256-jLsDeeeuNR5ROnEm0NO5OAss3eh5ZU1qJsHkAbVq5Lw='",
  "'sha256-7mszhi1Ay8c8YB6wxr3rhP58TaS5CsbbyqIbRw9d0oI='",
  "'sha256-nQzsFQMu/5C7jFSOkfavtp2M3ZKTYkqHr8ZS0jHaY1k='",
].join(' ');
const AUTHENTICATED_HOME_SCRIPT_SRC=[
  "script-src 'self'",
  "'sha256-z+7fiNTq/TDxsAC+1Qn5KrtWmjJcyB85WjmP7ncLfB0='",
  "'sha256-V1OZILZ9zB0XUlRSIJZDsxl+nvIXP7R0nB4xANzWAZU='",
  "'sha256-YYxIeWdr4hTwEeEyCA0AxCEk83xEDyxS11ddNMn2Afc='",
  "'sha256-WuptdB9ILYDlqx7u9d0aHfoazAg5qKxLHmxtF4/OLj0='",
  "'sha256-WLwvKbuE2m37uv3gxxjkgg44BkA73AbhHJ8YpKfI2BE='",
  "'sha256-TlnKlZSDP7hlk/KYt76PD8zwhi8a89BYXd1YskWb76g='",
  "'sha256-RVikeBJzEUliApALJ3EAjxBVwPortDrbHjoqGk6m8+0='",
  "'sha256-O0LD0OI9Tnn/oB0zhGS8cdWlZVmywLqqMuD+loudX8M='",
  "'sha256-pWUt63vVJHuG642vEgqh2DJITcb942w7iHhTVvexLJQ='",
  "'sha256-kK2Ue2c4VAOjuQcM9dkfowfgkB0W2LVXanCNuezL+r4='",
  "'sha256-Bc53SqZWNxtCuRpfP8tvRiVS8IGDgScbJ3z6NJKduPU='",
  "'sha256-sOe7rtpizsjAQs+EdUyyIiiEri9Yzj5Agku+02VhRrI='",
  "'sha256-KC3e1AM1XaIUbf4J+BgffSuNovt2PPdx9eBZdQ7q6nY='",
  "'sha256-+aCFzzJsiegRSi1FA4tIfZ5mOzQJh90094iMS86nUsU='",
  "'sha256-2q3eR9yfk2HRivZLG8g0pyWutvUlF0uNnxvE/wqP07E='",
  "'sha256-gdbA197ahFR0sAXl/L9YOF9qEfBl9m7lgH7KzRjkQaM='",
  "'sha256-sjt2MbPW1HFWbRv3uHmfROoIr1WXhPBho1E2CU+h8r8='",
  "'sha256-XpDXRa2pZZke6Ga0n6XE0CNQJjl9e5PESDJGwzjS7xI='",
  "'sha256-lmOnQaTPPJKINNhlO0LkzybDXCu1sCDaj/nNUm6UvU0='",
  "'sha256-IxJ39GgrJPpIN6Lpzg+1Zks3lYF3XTRvFV0T64Z7T08='",
  // Exact pinned build fingerprints verified by NL acceptance run 48942700407.
  "'sha256-1rKFWrItqynWrWV8lIi8WCm/Ewspl0nakfIByjDSU1k='",
  "'sha256-Aa5jOzWxBGjzcHb3DAkLzBNXSPvvyuqfZWzs/B1xRB8='",
  "'sha256-nFYN/lIV/gH7PBJUszNnWEs7eNB4vASV7CDmfCKE7gc='",
  "'sha256-sO/aywkllzlUtSI7/RvlsijNuFqw8TE5xfDP7wh07Hw='",
  "'sha256-M+RSIzsjPVv0LWtVvWeeL0f2lGaAkcyBnM2p2z2kyCU='",
  "'sha256-/ldwn+coNTHjngr+t/gT2lA5QlDzEd22hX0AagvVwTM='",
  "'sha256-Ty0JKwCJBwkkqmxED6EH0U8V4flD2412PNEJ37TBY88='",
].join(' ');
const AUTHENTICATED_PRESENT_SCRIPT_SRC=[
  "script-src 'self'",
  "'sha256-z+7fiNTq/TDxsAC+1Qn5KrtWmjJcyB85WjmP7ncLfB0='",
  "'sha256-lA1E9cRwIoU8t40tKL8HwUgFq+DCXv8FKIgdaVXe1EI='",
  "'sha256-V1OZILZ9zB0XUlRSIJZDsxl+nvIXP7R0nB4xANzWAZU='",
  "'sha256-kofVytvyfdn1bbugqd15OUWkGZT42AovMwWY6mtG1WE='",
  "'sha256-a6mbwTCV2DmwY6+2v9PqRmiWo2uVo7DpAw0xxpSYnSU='",
  "'sha256-ON0e5brh/B2xYPnQYuEx4GnqrZ19ouEmUQbhR3JtEag='",
  "'sha256-D3hKNVhPRNQgqWghXyoc7Bmq/pDaC8/akfkhSa83Hao='",
  "'sha256-tvv4MWxcnCwlQbjalrySJaI/WHFtCbyfPomOJKuw2us='",
  "'sha256-5552kTdX/EENcF0KJyh0SUER6CJvp3TPof6OVji1Kz0='",
  "'sha256-cAvkMI7cnbWeE5QSMwySMtk1F3ezrx7td0xHCEDJpFc='",
  "'sha256-TlnKlZSDP7hlk/KYt76PD8zwhi8a89BYXd1YskWb76g='",
  "'sha256-WsungwaVwT7K2T1LlZ5BHlYUc1raQBlqTeE5XROkrAE='",
  "'sha256-+RWyCQK+vCd695TPFPXzSh2OOLLdUcwzW9YBzfhL7dY='",
  "'sha256-xIo1c4S9Ec3RBI8tYpFlG7oFvN2BTZ/v/EXl0KzXm4Y='",
  "'sha256-VQegSBkPWuaMPz2J5B0VVXarhuloc8hFpAnSef7WwmE='",
  "'sha256-B9zNv1JHwQyKCctFb8LZgZ4N+ifpH4vEU2qQqfxgIeM='",
  "'sha256-TPbdRzcUMWUNVIP08yTAo9bu2AQ7IzStMbF6lEOcoVw='",
  "'sha256-Qh30OMtUyzfd1giOWPjpuf6n1lBS9dRCdYTNKoyq/KY='",
  "'sha256-x6DPH9y1KC/4QUelSHMOlbNegwYYPqBgV2VRdVdTvCA='",
  "'sha256-zrF93R6PWPkXyfSr3Lj+tjWOlj62tw2+50WFiRihZAU='",
  "'sha256-rUuLt5kjpVCzBt6X6P/l5rCvi7Cj0/FU1QW3rdL7fiU='",
  "'sha256-37zW6Rv9lRYEaZ4zb8kYKZEBn/UubfHDaH6+/7FhRkg='",
  "'sha256-18nNHsk8nGx7TQjC7ewpabHRv4XNt/qica8WXpH0aqs='",
  "'sha256-z2fx+weLHEVPTnAER/htkpROJjRjyGJAVf4jNe1yJ2c='",
  "'sha256-vRv2vfYvFISjMUAk2O30XiTix6UYWHCMpHcKxqkuUPs='",
  "'sha256-+HELwel54Hg/FC+1fOkIAOy7FNKwoatqpiwwZRiofz8='",
  "'sha256-IewXCKDmQX2iJtXbyPa1f1o5GpZY1AxBnZf0n3mzO4A='",
  "'sha256-xwnrSzc+rZshwQS0pBzDES6at7HBrro+/U9v7hGhAEo='",
  "'sha256-Kr7gPuWnVonXtjNhKWZfbtqV2scHW/K8Eoux4wrIcXo='",
  "'sha256-gdbA197ahFR0sAXl/L9YOF9qEfBl9m7lgH7KzRjkQaM='",
  "'sha256-MHfi0StXJrf3cWrZS283CsCCk9T4i/BVckUa++m083g='",
  "'sha256-XpDXRa2pZZke6Ga0n6XE0CNQJjl9e5PESDJGwzjS7xI='",
  "'sha256-UgH/Tlh11cKMBmmbuze5QShLGeFQJ36IS3UhxFBOUIg='",
  "'sha256-6ywm1o3pdPXV1FTLaW9p3OdYWv5/HtxMTuvKgGEeKK8='",
  "'sha256-IxJ39GgrJPpIN6Lpzg+1Zks3lYF3XTRvFV0T64Z7T08='",
  "'sha256-vidJexsWbmJW6N5w0Cqbz0pZX3My4HxcFEbzvJrzsyM='",
  "'sha256-X/gecLuwmi6fWwaM1n+E1A+BNuq0FxPmoGzbno6Td3E='",
  "'sha256-VaA7o/akBVqyzeIz0lY6RbMqPSxL0VBGcHxyz0iHxoU='",
  "'sha256-jLsDeeeuNR5ROnEm0NO5OAss3eh5ZU1qJsHkAbVq5Lw='",
  "'sha256-7mszhi1Ay8c8YB6wxr3rhP58TaS5CsbbyqIbRw9d0oI='",
  "'sha256-nQzsFQMu/5C7jFSOkfavtp2M3ZKTYkqHr8ZS0jHaY1k='",
  "'sha256-QchUu0TkpoJAvlGXMVq9wRjgPVoZdogr3czVXSIPejQ='",
  // Exact pinned build fingerprints verified by NL acceptance run 48942700407.
  "'sha256-1rKFWrItqynWrWV8lIi8WCm/Ewspl0nakfIByjDSU1k='",
  "'sha256-ZPXfCvpVXNBjAUufEGsVSzlmZPRDHw20CX/g5wZkaTM='",
  "'sha256-4oZcmQasAKXfYvXsxK2RO1p6ChQNemwjGRTaXgXdVyY='",
  "'sha256-lh7LKzKp/gt3i/PGQkKD57uBR+s9y26sgHXyTHXK7FM='",
  "'sha256-Xubs+c+2r8vSfRG5Wx6t4yTj7vGxrd5DKoX2gLC4BDQ='",
  "'sha256-WIQCoGXbHiPlNnc4qjodNdjeP84tMLlXHrTwgaggE/Q='",
  "'sha256-Djfo355FOmblnaZ7xgID5wKUJSArZTFK/9I7Uk325UM='",
  "'sha256-/B/xE1ZvoFHqWLq3z5p/Pin+60SO3LHJkpp35MR5IZc='",
  // Verified pinned source + existing server transformations; two synthetic scopes and birth profiles (run 48943090901).
  "'sha256-fpo0lVF1TH9blWTjv0uvh/z5dltnz8TcEoQD2+dpTvQ='",
  "'sha256-U9+ZV3Dxvqd0Z7MQhM6oKyJaF9MgQeIpIURtZ4XETW4='",
  "'sha256-TsrVx7Gl+SX7mK8iwsRXFl0rtrYdDrX0G5rAX8dGva4='",
].join(' ');
const AUTHENTICATED_TELL_SCRIPT_SRC=[
  "script-src 'self'",
  "'sha256-V1OZILZ9zB0XUlRSIJZDsxl+nvIXP7R0nB4xANzWAZU='",
  "'sha256-J27Yz4fQtm9fmNfGRgAkGf2CLlFUijFPFRQqdPxPi2s='",
  "'sha256-5552kTdX/EENcF0KJyh0SUER6CJvp3TPof6OVji1Kz0='",
  "'sha256-TlnKlZSDP7hlk/KYt76PD8zwhi8a89BYXd1YskWb76g='",
  "'sha256-tF8JXzC6K1wrdaMnqbC4MFQq0JmI1WicMtlQq/J8CsY='",
  "'sha256-r+HaTSbdc6LLJY8hV0SMQGoKgoDjGxcKwwBVC5LNr9M='",
  "'sha256-bQpEIbOqAx01PUq8FSsK/NM5hMZyMBBN8rx3lIYVcTI='",
  "'sha256-14sz73KUW/3/ACUfXWuQQCi1Kgb4ClrInq8fcWjGyu0='",
  "'sha256-Y39ZQaLwDV2nlNSdQGZvPe0SXsaKy4nTqXtCkneB89w='",
  "'sha256-3yFnrxqo6ZBNx4NFzK3Y3c//k9qiWU9d9J6J+T79hB0='",
  "'sha256-u34OFRnhOiHOB8mQIlu1BsH7POo++6/Oi1uPeYOyTrk='",
  // Verified pinned source + existing server transformations; two synthetic scopes and birth profiles (run 48943090901).
  "'sha256-Tx2rGpCUx37w6pNj5L/FrJAgVZW/s/5RpAUqYeVvXVs='",
].join(' ');
const ANONYMOUS_TELL_SCRIPT_SRC=[
  "script-src",
  "'sha256-ZYzsrelLRx3vI08k8ljd/bzSJabZn1R7q5b2NLFskD8='",
  "'sha256-V1OZILZ9zB0XUlRSIJZDsxl+nvIXP7R0nB4xANzWAZU='",
  "'sha256-FYDSRSx0edsszYJor3VbGNG4KmKHnrQ2Myz6Pr3CGi0='",
  "'sha256-Q7YN54FSO+dSehM9CZqnAfGeTaFrdYA8Zn3s48jITyQ='",
  "'sha256-6xi/K2vjFwmmrM5LBO48++k9m4caP7BWl5pxVrGyda8='",
  "'sha256-bQpEIbOqAx01PUq8FSsK/NM5hMZyMBBN8rx3lIYVcTI='",
  "'sha256-Hxmhb3/4tDUCYdkI6H7vy/J5U2FIm/PIIpC9b5ui518='",
  "'sha256-Y39ZQaLwDV2nlNSdQGZvPe0SXsaKy4nTqXtCkneB89w='",
  "'sha256-3yFnrxqo6ZBNx4NFzK3Y3c//k9qiWU9d9J6J+T79hB0='",
  "'sha256-u34OFRnhOiHOB8mQIlu1BsH7POo++6/Oi1uPeYOyTrk='",
  // Exact pinned build fingerprints verified by NL acceptance run 48942700407.
  "'sha256-gYCh2uiQS6pi9aihQQSiNHlnT7Suza81QJiV7cgcvRQ='",
  "'sha256-oDmw/HnCg8RPc6fgLQ4R/ISgXYBVX1mR41XQpDvjmas='",
].join(' ');
const BACKUP_SCRIPT_SRC="script-src 'self' 'sha256-TlnKlZSDP7hlk/KYt76PD8zwhi8a89BYXd1YskWb76g=' 'sha256-VDEUZOEuyMqZw0TEeV+NIwSJWhNVP6XcxroLu+0td0k='";
const encoder=new TextEncoder();
function deny(status=403,message=translate('nl','pwa.api.router.defaultDenied')){
  return json({ok:false,error:message},status);
}
function ns(env,name){
  const b=env[name];
  if(!b?.get||!b?.idFromName)throw Error('F5_AUTH_BINDING_MISSING');
  if(env.AUTH_STORAGE_JURISDICTION==='eu')return b.jurisdiction('eu');
  if(env.AUTH_STORAGE_JURISDICTION==='local-test')return b;
  throw Error('F5_AUTH_JURISDICTION_NOT_EXPLICIT');
}
function accountHome(env,id){
  const b=ns(env,'AUTH_ACCOUNTS');
  return b.get(b.idFromName('talera-free-account-v1:'+id));
}
async function sessionAccount(request,env){
  const token=readSessionCookie(request);
  if(!token)return null;
  const hash=await shaHex(token),b=ns(env,'AUTH_SESSIONS');
  const account=await b.get(b.idFromName('talera-free-auth-session-v1:'+hash)).check();
  return account?.id?account:null;
}
async function signActor(key,actor){
  const secret=await crypto.subtle.importKey(
    'raw',encoder.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign(
    'HMAC',secret,encoder.encode(actor))),b=>b.toString(16).padStart(2,'0')).join('');
}
function delegatedRequest(request,name,key){
  const h=new Headers(request.headers);
  // Reject user-supplied internal identities and keys: the gateway owns them.
  for(const k of ['x-qa-account','x-qa-signature','x-qa-staging-key','x-talera-staging-key'])
    h.delete(k);
  h.set(name,key);
  return new Request(request,{headers:h});
}
async function accountApi(request,env){
  const path=new URL(request.url).pathname;
  if(path==='/api/register'&&request.method==='POST'){
    // Validate the private timeline input before creating the account.
    let birthDate=null,birthYear=null;
    try{
      const input=await body(request.clone());
      if(Object.hasOwn(input,'birthYear')){
        if(Object.hasOwn(input,'birthDate'))return deny(400,translate('nl','account.register.birthInputConflict'));
        birthYear=validatedBirthYear(input.birthYear);
      }else birthDate=validatedDate(input.birthDate);
    }catch{return deny(400,translate('nl','account.register.birthInputInvalid'))}
    const result=await authPilot.fetch(
      delegatedRequest(request,'x-talera-staging-key',env.STAGING_ACCESS_KEY),env);
    if(!result.ok)return result;
    let data;
    try{data=await result.clone().json()}
    catch{return deny(503,translate('nl','account.register.verificationMissing'))}
    if(!data?.account?.id)return deny(503,translate('nl','account.register.accountIdMissing'));
    try{
      const home=accountHome(env,data.account.id);
      if(birthDate)await home.setBirthDate(birthDate);
      else if(!(await home.setBirthYear(birthYear)).saved)throw Error('BIRTH_PROFILE_CONFLICT');
    }catch{return deny(503,translate('nl','account.register.birthSavePending'))}
    data.account.birthDate=birthDate;
    if(!birthDate)data.account.birthYear=birthYear;
    const headers=new Headers(result.headers);
    headers.delete('content-length');headers.delete('content-encoding');
    headers.set('cache-control','private, no-store');
    return new Response(JSON.stringify(data),{status:result.status,headers});
  }
  const response=await authPilot.fetch(
    delegatedRequest(request,'x-talera-staging-key',env.STAGING_ACCESS_KEY),env);
  if(path!=='/api/me'||request.method!=='GET'||!response.ok)return response;
  const data=await response.clone().json();
  if(!data?.account?.id)return deny(503,translate('nl','account.identity.responseInvalid'));
  const profile=await accountHome(env,data.account.id).getBirthProfile();
  data.account.birthDate=profile.birthDate;
  if(!profile.birthDate&&profile.birthYear!==null)data.account.birthYear=profile.birthYear;
  const headers=new Headers(response.headers);
  headers.delete('content-length');headers.delete('content-encoding');
  headers.set('cache-control','private, no-store');
  return new Response(JSON.stringify(data),{status:response.status,headers});
}
async function birthdateApi(request,env){
  if(!['GET','POST'].includes(request.method))return deny(405,translate('nl','account.profile.method'));
  const actor=await sessionAccount(request,env);
  if(!actor)return deny(401,translate('nl','account.profile.signInRequired'));
  const home=accountHome(env,actor.id);
  if(request.method==='GET'){
    const {birthDate,birthYear}=await home.getBirthProfile();
    return json(!birthDate&&birthYear!==null?{birthDate,birthYear}:{birthDate});
  }
  if(!sameOrigin(request))return deny(403,translate('nl','account.profile.origin'));
  let input;
  try{input=await body(request)}
  catch{return deny(400,translate('nl','account.profile.birthInputInvalid'))}
  if(input&&Object.hasOwn(input,'birthYear')){
    if(Object.hasOwn(input,'birthDate'))return deny(400,translate('nl','account.profile.birthInputConflict'));
    let year;
    try{year=validatedBirthYear(input.birthYear)}
    catch{return deny(400,translate('nl','account.profile.birthYearInvalid'))}
    const result=await home.setBirthYear(year);
    return result.saved?json(result):deny(409,translate('nl','account.profile.birthYearConflict'));
  }
  let value;
  try{value=validatedDate(input?.birthDate)}
  catch{return deny(400,translate('nl','account.profile.birthDateInvalid'))}
  return json(await home.setBirthDate(value));
}
// The original 'Mijn TALERA' menu always loads /api/discovery after sign-in.
// Read-only identity metadata is required just to open the account/settings
// screen. We must not falsely enable discoverability before search and privacy
// permissions are actually backed by a verified account index.
async function discoveryApi(request,env){
  const actor=await sessionAccount(request,env);
  if(!actor)return deny(401,translate('nl','account.discovery.signInRequired'));
  if(request.method!=='GET')
    return deny(409,translate('nl','account.discovery.unavailable'));
  return json({publicHandle:actor.publicHandle||'',discoverable:false});
}
async function socialApi(request,env){
  // DO social code retains its own authorization, pointer and revocation checks.
  // The browser can NEVER claim an actor ID or provide its own HMAC signature.
  const actor=await sessionAccount(request,env);
  const headers=new Headers(request.headers);
  for(const k of ['x-qa-account','x-qa-signature','x-qa-staging-key','x-talera-staging-key'])
    headers.delete(k);
  headers.set('x-qa-staging-key',env.STAGING_SOCIAL_KEY);
  if(actor){
    headers.set('x-qa-account',actor.id);
    headers.set('x-qa-signature',await signActor(env.DEMO_IDENTITY_KEY,actor.id));
  }
  const response=await handleSocialRequest(new Request(request,{headers}),env,{
    indexShare:async({actorId,storyId,tokenHash})=>{
      if(!actor||actorId!==actor.id)throw Error('AUTH_REQUIRED');
      const account=accountHome(env,actor.id);
      if(await account.rememberSocialStory(storyId)!==true)throw Error('SOCIAL_INDEX_UNAVAILABLE');
      if(await account.rememberSocialShare(tokenHash,storyId)!==true)throw Error('SOCIAL_INDEX_UNAVAILABLE');
    }
  });
  // Initialization still indexes only a successfully authorized story. A
  // share itself is indexed before activation by the internal handler above.
  if(actor&&request.method==='POST'&&response.ok){
    const match=/^\/__social\/memory\/([A-Za-z0-9_-]{8,80})\/init$/
      .exec(new URL(request.url).pathname);
    if(match)await accountHome(env,actor.id).rememberSocialStory(match[1]);
  }
  return response;
}
// The social index stores only story IDs inside the same account DO; it is
// NOT a second story database and is never the authority for access rights.
function socialMemoryHome(env,storyId){
  if(!/^[A-Za-z0-9_-]{8,80}$/.test(storyId))
    throw Error('INVALID_SOCIAL_STORY');
  const binding=env.SOCIAL_MEMORY;
  if(!binding?.get||!binding?.idFromName)throw Error('MISSING_SOCIAL_NAMESPACE');
  const place=env.SOCIAL_STORAGE_JURISDICTION==='eu'?binding.jurisdiction('eu'):
    env.SOCIAL_STORAGE_JURISDICTION==='local-test'?binding:null;
  if(!place)throw Error('SOCIAL_JURISDICTION_NOT_EXPLICIT');
  return place.get(place.idFromName('talera-free-social-v1:'+storyId));
}
async function accountSocialLists(request,env){
  if(request.method!=='GET')return deny(405,translate('nl','account.socialLists.method'));
  const actor=await sessionAccount(request,env);
  if(!actor)return deny(401,translate('nl','account.socialLists.signInRequired'));
  const p=new URL(request.url).pathname;
  const ids=await accountHome(env,actor.id).socialStoryIds();
  if(!Array.isArray(ids)||ids.length>10000)throw Error('INVALID_SOCIAL_OWNER_INDEX');
  const result=[];
  // Bound fan-out: one social DO per actual shared story, no global index.
  for(let start=0;start<ids.length;start+=20){
    const overviews=await Promise.all(ids.slice(start,start+20).map(
      id=>socialMemoryHome(env,id).ownerOverview(actor.id)));
    for(const info of overviews){
      if(p==='/api/shares'){
        for(const entry of info.shares)result.push({
          id:entry.token_hash,memory_id:info.storyId,
          expires_at:Number(entry.expires_at),
          revoked_at:entry.revoked_at===null?null:Number(entry.revoked_at)
        });
      }else{
        for(const entry of info.grants){
          if(entry.revoked_at!==null)continue;
          const profile=await accountHome(env,entry.recipient_id).getProfile();
          result.push({memory_id:info.storyId,
            recipient_account_id:entry.recipient_id,
            recipient_name:profile?.displayName||translate('nl','account.socialLists.recipientFallback')});
        }
      }
    }
  }
  return json({items:result});
}
async function revokeAccountShare(request,env,shareHash){
  if(request.method!=='POST'&&request.method!=='DELETE')
    return deny(405,translate('nl','account.revokeShare.method'));
  if(!sameOrigin(request))return deny(403,translate('nl','account.revokeShare.origin'));
  const actor=await sessionAccount(request,env);
  if(!actor)return deny(401,translate('nl','account.revokeShare.signInRequired'));
  const home=accountHome(env,actor.id),storyId=await home.socialShareStory(shareHash);
  if(!storyId)return deny(404,translate('nl','account.revokeShare.owner'));
  const result=await socialMemoryHome(env,storyId).revokeShare(actor.id,shareHash);
  return json(result,result.ok?200:404);
}
// Revoking an EXISTING direct grant is safe and does not publish local
// photos/stories. Creating cross-device access remains deliberately gated
// until its actual recipient media flow can be proven end-to-end.
async function revokeAccountGrant(request,env,storyId,recipientId){
  if(request.method!=='POST')return deny(405,translate('nl','account.revokeGrant.method'));
  if(!sameOrigin(request))return deny(403,translate('nl','account.revokeGrant.origin'));
  const actor=await sessionAccount(request,env);
  if(!actor)return deny(401,translate('nl','account.revokeGrant.signInRequired'));
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(recipientId||''))
    return deny(400,translate('nl','account.revokeGrant.recipient'));
  const ids=await accountHome(env,actor.id).socialStoryIds();
  if(!ids.includes(storyId))return deny(404,translate('nl','account.revokeGrant.owner'));
  if(Number(request.headers.get('content-length')||0)>4096)
    return deny(413,translate('nl','account.revokeGrant.size'));
  // The original approved menu posts {} and puts the recipient in the path.
  // No new grant or cloud media is created by this revocation.
  const result=await socialMemoryHome(env,storyId).revokeGrant(actor.id,recipientId);
  return json(result,result.ok?200:409);
}
// The original, iPhone-approved WhatsApp sheet already calls these exact
// routes. Implement them within the SAME authenticated F5 Worker using the
// EXISTING EU per-memory social DO and private temporary R2, never another app.
// The local Free library and original media never leave the device except
// for a specific, consented, short-lived share snapshot.
const FREE_SHARE_ID=/^[A-Za-z0-9_.:-]{8,160}$/;
const FREE_SHARE_TOKEN=/^[a-f0-9]{64}$/;
async function scopedShareId(accountId,localMemoryId){
 if(!FREE_SHARE_ID.test(localMemoryId||''))throw Error('INVALID_LOCAL_SHARE_ID');
 return shaHex('talera-free-whatsapp-v1:'+accountId+':'+localMemoryId);
}
// Reversible compact spelling of the EXISTING cryptographically-random
// 256-bit share token. No shortened capability, no database, no new origin.
// Old /__social/shared/<hex> URLs continue to work and revoke unchanged.
function compactWhatsAppToken(hex){
 if(!/^[a-f0-9]{64}$/.test(hex))throw Error('INVALID_SHARE_TOKEN');
 const binary=String.fromCharCode(...(hex.match(/../g)||[]).map(h=>parseInt(h,16)));
 return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function expandWhatsAppToken(short){
 if(!/^[A-Za-z0-9_-]{43}$/.test(short||''))return null;
 try{
  const binary=atob(short.replace(/-/g,'+').replace(/_/g,'/')+'=');
  const hex=Array.from(binary,c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('');
  return compactWhatsAppToken(hex)===short?hex:null;
 }catch{return null}
}
async function legacyShareApi(request,env){
 const u=new URL(request.url),p=u.pathname,m=request.method;
 const actor=await sessionAccount(request,env);
 if(!actor)return deny(401,translate('nl','account.legacyShare.signInRequired'));
 if(m!=='GET'&&!sameOrigin(request))return deny(403,translate('nl','share.api.origin'));
 const link=/^\/api\/pwa\/memory-link$/.test(p);
 if(link){
  let local;
  if(m==='GET'){
   if(u.searchParams.size!==1)return deny(400,translate('nl','share.api.lookupQuery'));
   local=u.searchParams.get('localMemoryId');
   if(!FREE_SHARE_ID.test(local||''))return deny(400,translate('nl','share.api.lookupMemory'));
   const id=await scopedShareId(actor.id,local);
   try{
    const state=await socialMemoryHome(env,id).readyShare(actor.id);
    return state.ready?json({memoryId:id}):deny(404,translate('nl','share.api.lookupNotReady'));
   }catch{return deny(404,translate('nl','share.api.lookupFailure'))}
  }
  if(m!=='POST')return deny(405,translate('nl','share.api.linkMethod'));
  if(Number(request.headers.get('content-length')||0)>16500)
   return deny(413,translate('nl','share.api.linkSizeHeader'));
  let raw;try{raw=await readBoundedText(request,16500)}
  catch(e){if(e.message==='BODY_TOO_LARGE')return deny(413,translate('nl','share.api.linkSizeBody'));throw e}
  let info;
  try{info=JSON.parse(raw)}catch{return deny(400,translate('nl','share.api.linkInvalidJson'))}
  if(!info||info.consent!==true||!FREE_SHARE_ID.test(info.localMemoryId||''))
   return deny(400,translate('nl','share.api.linkConsent'));
  local=info.localMemoryId;
  const id=await scopedShareId(actor.id,local);
  const home=socialMemoryHome(env,id);
  const initial=await home.initialize(id,actor.id);
  if(!initial.ok)return deny(409,translate('nl','share.api.linkOwner'));
  try{
   await home.stageShare(actor.id,{title:info.title,storyText:info.storyText,
     eventDate:info.eventDate||''});
  }catch{return deny(400,translate('nl','share.api.linkTextDate'))}
  await accountHome(env,actor.id).rememberSocialStory(id);
  return json({memoryId:id});
 }
 const create=/^\/api\/memories\/([a-f0-9]{64})\/shares$/.exec(p);
 if(create){
  if(m!=='POST')return deny(405,translate('nl','share.api.createMethod'));
  if(Number(request.headers.get('content-length')||0)>1000)
   return deny(413,translate('nl','share.api.createSize'));
  let payload;
  try{const raw=await readBoundedText(request,1000);
    payload=JSON.parse(raw)}catch{return deny(400,translate('nl','share.api.createInvalidJson'))}
  if(!payload||payload.consent!==true||!GUEST_HOURS.includes(Number(payload.hours)))
   return deny(400,translate('nl','share.api.createConsent'));
  const home=socialMemoryHome(env,create[1]);
  let ready;
  try{ready=await home.readyShare(actor.id)}catch{return deny(403,translate('nl','share.api.createOwner'))}
  if(!ready.ready)return deny(409,translate('nl','share.api.createExpired'));
  const forward=new URL('/__social/memory/'+create[1]+'/share',u);
  const headers=new Headers(request.headers);
  headers.set('content-type','application/json');
  const forwarded=new Request(forward,{method:'POST',headers,
    body:JSON.stringify({mode:'whatsapp',hours:GUEST_DURATION_HOURS})});
  const response=await socialApi(forwarded,env);
  if(!response.ok)return response;
  const d=await response.json();
  const token=/^\/__social\/shared\/([a-f0-9]{64})$/.exec(d.link||'')?.[1];
  if(!token)return deny(503,translate('nl','share.api.createToken'));
  return json({id:token,link:u.origin+'/s/'+compactWhatsAppToken(token),expiresAt:d.expiresAt});
 }
 const upload=/^\/api\/shares\/([a-f0-9]{64})\/(photo|photo-full|audio|video|preview)$/.exec(p);
 if(upload){
  if(m!=='POST')return deny(405,translate('nl','share.api.uploadMethod'));
  const limit=upload[2]==='preview'?PREVIEW_LIMIT:1800000;
  const bytesHint=Number(request.headers.get('content-length')||0);
  if(bytesHint>limit)return deny(413,translate('nl','share.api.uploadHeaderSize'));
  const hash=await shaHex(upload[1]);
  const storyId=await accountHome(env,actor.id).socialShareStory(hash);
  if(!storyId)return deny(403,translate('nl','share.api.uploadOwner'));
  let bytes;try{bytes=await readBoundedBytes(request,limit)}
  catch(e){if(e.message==='BODY_TOO_LARGE')return deny(413,translate('nl','share.api.uploadBodySize'));throw e}
  if(!bytes.byteLength||bytes.byteLength>limit)
   return deny(413,translate('nl','share.api.uploadActualSize'));
  const mime=(request.headers.get('content-type')||'').split(';')[0].toLowerCase();
  if(upload[2]==='preview'&&request.headers.get('x-talera-preview-consent')==='1'&&
     (mime!=='image/jpeg'||!validCompactJPEG(bytes)))
   return json({ok:false,error:translate('nl','share.api.uploadPreviewFormat'),code:'INVALID_COMPACT_PREVIEW'},400);
  try{await socialMemoryHome(env,storyId).saveShareMedia(actor.id,hash,upload[2],mime,bytes,['photo','preview'].includes(upload[2])&&request.headers.get('x-talera-preview-consent')==='1')}
  catch{return deny(400,translate('nl','share.api.uploadMediaFormat'))}
  return json({ok:true});
 }


 const posterUpload=/^\/api\/shares\/([a-f0-9]{64})\/poster\/(\d{1,2})$/.exec(p);
 if(posterUpload){
  if(m!=='POST')return deny(405,translate('nl','share.api.posterMethod'));
  if(Number(request.headers.get('content-length')||0)>1500000)
   return deny(413,translate('nl','share.api.posterHeaderSize'));
  const hash=await shaHex(posterUpload[1]);
  const storyId=await accountHome(env,actor.id).socialShareStory(hash);
  if(!storyId)return deny(403,translate('nl','share.api.posterOwner'));
  let bytes;try{bytes=await readBoundedBytes(request,1500000)}
  catch(e){if(e.message==='BODY_TOO_LARGE')return deny(413,translate('nl','share.api.posterBodySize'));throw e}
  const mime=(request.headers.get('content-type')||'').split(';')[0].toLowerCase();
  try{await socialMemoryHome(env,storyId).saveSharePoster(actor.id,hash,
    Number(posterUpload[2]),mime,bytes)}
  catch{return deny(400,translate('nl','share.api.posterFormat'))}
  return json({ok:true});
 }
 const partUpload=/^\/api\/shares\/([a-f0-9]{64})\/media\/(\d{1,2})\/(\d{1,2})$/.exec(p);
 if(partUpload){
  if(m!=='POST')return deny(405,translate('nl','share.api.partMethod'));
  if(Number(request.headers.get('content-length')||0)>1048576)
   return deny(413,translate('nl','share.api.partHeaderSize'));
  const hash=await shaHex(partUpload[1]);
  const storyId=await accountHome(env,actor.id).socialShareStory(hash);
  if(!storyId)return deny(403,translate('nl','share.api.partOwner'));
  let bytes;try{bytes=await readBoundedBytes(request,1048576)}
  catch(e){if(e.message==='BODY_TOO_LARGE')return deny(413,translate('nl','share.api.partBodySize'));throw e}
  const mime=(request.headers.get('content-type')||'').split(';')[0].toLowerCase();
  try{
   await socialMemoryHome(env,storyId).saveSharePart(actor.id,hash,
    Number(partUpload[2]),Number(partUpload[3]),mime,bytes);
  }catch{return deny(400,translate('nl','share.api.partSave'))}
  return json({ok:true});
 }
 const finalize=/^\/api\/shares\/([a-f0-9]{64})\/manifest$/.exec(p);
 if(finalize){
  if(m!=='POST')return deny(405,translate('nl','share.api.manifestMethod'));
  if(Number(request.headers.get('content-length')||0)>30000)
   return deny(413,translate('nl','share.api.manifestHeaderSize'));
  let raw;try{raw=await readBoundedText(request,30000)}
  catch(e){if(e.message==='BODY_TOO_LARGE')return deny(413,translate('nl','share.api.manifestBodySize'));throw e}
  const hash=await shaHex(finalize[1]);
  const storyId=await accountHome(env,actor.id).socialShareStory(hash);
  if(!storyId)return deny(403,translate('nl','share.api.manifestOwner'));
  let document;
  try{document=JSON.parse(raw)}catch{return deny(400,translate('nl','share.api.manifestJson'))}
  try{await socialMemoryHome(env,storyId).completeShareManifest(actor.id,hash,document)}
  catch{return deny(409,translate('nl','share.api.manifestIncomplete'))}
  return json({ok:true,complete:true});
 }

 const revoke=/^\/api\/shares\/([a-f0-9]{64})\/revoke$/.exec(p);
 if(revoke){
  if(m!=='POST')return deny(405,translate('nl','share.api.revokeMethod'));
  const rawHash=await shaHex(revoke[1]);
  const ownerShare=await accountHome(env,actor.id).socialShareStory(rawHash);
  if(!ownerShare)return revokeAccountShare(request,env,revoke[1]);
  const revoked=await socialMemoryHome(env,ownerShare).revokeShare(actor.id,rawHash);
  return json(revoked,revoked.ok?200:404);
 }
 return deny(404,translate('nl','share.api.routeMissing'));
}
function safeShareHtml(value){
 return String(value??'').replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
 }[c]));
}
// Keep the same pointer namespace, story DO and origin. Do not use the
// old public social view as a locator: protected shares deny token-only view.
async function guestShareLookup(env,token){
 const hash=await shaHex(token);
 const base=env.SOCIAL_POINTER;
 const ns=env.SOCIAL_STORAGE_JURISDICTION==='eu'?base?.jurisdiction('eu'):
   env.SOCIAL_STORAGE_JURISDICTION==='local-test'?base:null;
 if(!ns)throw Error('SOCIAL_JURISDICTION_NOT_EXPLICIT');
 const storyId=await ns.get(ns.idFromName('talera-free-share-pointer-v1:'+hash)).locate(hash);
 return storyId&&FREE_SHARE_ID.test(storyId)?{home:socialMemoryHome(env,storyId),hash,storyId}:null;
}
function guestCookieName(hash){return '__Host-talera_g_'+hash.slice(0,24)}
function guestBrowserToken(request,hash){
 const name=guestCookieName(hash),cookie=request.headers.get('cookie')||'';
 const parts=cookie.split(';').map(p=>p.trim()).filter(p=>p.startsWith(name+'='));
 return parts.length===1&&FREE_SHARE_TOKEN.test(parts[0].slice(name.length+1))?parts[0].slice(name.length+1):null;
}
async function guestBrowserHash(request,hash){
 const value=guestBrowserToken(request,hash);
 return value?shaHex('talera-guest-browser-v1:'+hash+':'+value):null;
}
function guestCookie(hash,value,expiresAt){
 const age=Math.max(0,Math.min(2592000,Math.floor((expiresAt-Date.now())/1000)));
 return guestCookieName(hash)+'='+value+'; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age='+age;
}
function guestPreviewMeta(request,basePath,gate){
 const u=new URL(request.url),lang=requestLanguage(request),hasPreview=gate.hasPreview;
 if(gate.compact){
  return '<meta property="og:type" content="article">'+
   '<meta property="og:site_name" content="TALERA">'+
   '<meta property="og:title" content="'+safeShareHtml(gate.previewTitle||translate(lang,'guest.preview.title'))+'">'+
   '<meta name="twitter:card" content="summary">'+
   '<meta property="og:url" content="'+safeShareHtml(publicGuestUrl(u.origin,basePath))+'">'+
   '<meta property="og:image" content="'+safeShareHtml(u.origin+(hasPreview?basePath+'/preview':'/pwa-512.png'))+'">'+
   '<meta property="og:image:width" content="512"><meta property="og:image:height" content="512">';
 }
 return '<meta property="og:type" content="article">'+
  '<meta property="og:site_name" content="TALERA">'+
  '<meta property="og:title" content="'+safeShareHtml(translate(lang,'guest.preview.title'))+'">'+
  '<meta property="og:description" content="'+safeShareHtml(translate(lang,'guest.preview.description'))+'">'+
  '<meta name="twitter:card" content="summary_large_image">'+
  '<meta property="og:url" content="'+safeShareHtml(publicGuestUrl(u.origin,basePath))+'">'+
  '<meta property="og:image" content="'+safeShareHtml(u.origin+(hasPreview?basePath+'/preview':'/pwa-512.png'))+'">';
}
function guestClaimPage(request,hash,gate,basePath){
 const lang=requestLanguage(request);
 const title=safeShareHtml(translate(lang,'guest.preview.title'));
 const message=safeShareHtml(translate(lang,gate.claimed?'guest.claim.used':gate.ready?'guest.claim.opening':'guest.claim.waiting'));
 // A plain GET or HEAD, including WhatsApp link previews, does not claim.
 // Only a visible executing browser submits the same-origin POST. A scanner
 // that actually executes the full page can still be a first opener.
 const script=gate.ready&&!gate.claimed?'<script>(function(){let busy=false;async function open(){if(busy||document.hidden||document.prerendering)return;busy=true;try{const r=await fetch(location.pathname+"/claim",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:"{}"});if(r.ok){location.reload();return}if(r.status===409){location.reload();return}}catch{}busy=false;document.getElementById("retry").hidden=false}document.addEventListener("visibilitychange",open);document.addEventListener("prerenderingchange",open);document.getElementById("retry").addEventListener("click",open);open()})();</script>':'';
 const headers=new Headers({'content-type':'text/html; charset=utf-8','cache-control':'private, no-store',
  'referrer-policy':'no-referrer','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow',
  'content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-0rfNbWoKbiu+UQxhAphkl0XTJprpGmSfB6b4oDWQDew='; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});
 if(gate.ready&&!gate.claimed&&!guestBrowserToken(request,hash)){
  const value=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
  headers.set('set-cookie',guestCookie(hash,value,gate.expiresAt));
 }
 return new Response('<!doctype html><html lang="'+lang+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+guestPreviewMeta(request,basePath,gate)+'<title>'+title+'</title><style>body{font:17px system-ui;background:#f7f5f0;color:#071a3d;margin:0;min-height:100vh;display:grid;place-items:center;text-align:center}main{padding:24px;max-width:340px}button{font:inherit;padding:12px;border-radius:12px;border:1px solid #071a3d;background:#fff}</style></head><body><main><p>'+message+'</p><button id="retry" hidden>'+safeShareHtml(translate(lang,'guest.claim.retry'))+'</button></main>'+script+'</body></html>',{status:gate.claimed?403:gate.ready?200:409,headers});
}
async function publicWhatsAppMemory(request,env){
 const u=new URL(request.url);
 const legacy=/^\/__social\/shared\/([a-f0-9]{64})(?:\/(claim|preview|photo|photo-full|audio|video|poster\/\d{1,2}|media\/\d{1,2}\/\d{1,2}))?$/.exec(u.pathname);
 const short=/^\/s\/([A-Za-z0-9_-]{43})(?:\/(claim|preview|photo|photo-full|audio|video|poster\/\d{1,2}|media\/\d{1,2}\/\d{1,2}))?$/.exec(u.pathname);
 const decoded=short?expandWhatsAppToken(short[1]):null;
 const m=legacy||(decoded?[short[0],decoded,short[2]]:null);
 if(!m||!(request.method==='GET'||request.method==='HEAD'||request.method==='POST'&&m[2]==='claim'))
  return deny(404,translate('nl','guest.api.whatsapp.routeMissing'));
 const located=await guestShareLookup(env,m[1]);
 if(!located)return deny(404,translate('nl','guest.api.whatsapp.lookupExpired'));
 const {home,hash}=located,sessionHash=await guestBrowserHash(request,hash);
 const gate=await home.browserGate(hash,sessionHash,false);
 if(!gate.active)return deny(404,translate('nl','guest.api.whatsapp.gateExpired'));
 if(m[2]==='preview'){
  if(!gate.protected||!gate.ready||!gate.hasPreview||!['GET','HEAD'].includes(request.method))return deny(404,translate('nl','guest.api.whatsapp.previewGateMissing'));
  const media=await home.browserPreview(hash);
  if(!media)return deny(404,translate('nl','guest.api.whatsapp.previewMediaMissing'));
  return new Response(request.method==='HEAD'?null:media.bytes,{headers:{
   'content-type':media.mime,'content-length':String(media.bytes.byteLength),'cache-control':'private, no-store',
   'referrer-policy':'no-referrer','x-content-type-options':'nosniff'}});
 }
 if(m[2]==='claim'){
  if(!gate.protected||request.method!=='POST'||!sameOrigin(request)||
     request.headers.get('content-type')!=='application/json'||!sessionHash)return deny(403,translate('nl','guest.api.whatsapp.claimAccess'));
  if(Number(request.headers.get('content-length')||0)>16)return deny(413,translate('nl','guest.api.whatsapp.claimHeaderSize'));
  let raw;try{raw=await readBoundedText(request,16)}
  catch(e){if(e.message==='BODY_TOO_LARGE')return deny(413,translate('nl','guest.api.whatsapp.claimBodySize'));throw e}
  if(raw!=='{}')return deny(400,translate('nl','guest.api.whatsapp.claimJson'));
  const claimed=await home.browserGate(hash,sessionHash,true);
  return json({ok:claimed.allowed===true},claimed.allowed?200:409);
 }
 if(request.method==='HEAD'&&!m[2])return new Response(null,{status:200,headers:{'cache-control':'private, no-store'}});
 if(gate.protected&&!gate.allowed){
  if(m[2])return deny(404,translate('nl','guest.api.whatsapp.mediaAccess'));
  return guestClaimPage(request,hash,gate,u.pathname);
 }
 if(m[2]&&/^poster\/\d{1,2}$/.test(m[2])){
  const stored=await home.sharedPoster(hash,Number(m[2].slice(7)),sessionHash);
  if(!stored)return deny(404,translate('nl','guest.api.whatsapp.posterMissing'));
  return new Response(request.method==='HEAD'?null:stored.bytes,{
   status:200,headers:{
    'content-type':stored.mime,
    'content-length':String(stored.bytes.byteLength),
    'cache-control':'private, no-store',
    'x-content-type-options':'nosniff',
    'referrer-policy':'no-referrer',
    'cross-origin-resource-policy':'same-origin'
   }
  });
 }
 if(m[2]&&/^media\/\d{1,2}\/\d{1,2}$/.test(m[2])){
  const [_,asset,part]=m[2].split('/');
  const stored=await home.sharedPart(hash,Number(asset),Number(part),sessionHash);
  if(!stored)return deny(404,translate('nl','guest.api.whatsapp.partMissing'));
  return new Response(request.method==='HEAD'?null:stored.bytes,{
   status:200,headers:{
    'content-type':stored.mime,'content-length':String(stored.bytes.byteLength),
    'cache-control':'private, no-store','x-content-type-options':'nosniff',
    'referrer-policy':'no-referrer','cross-origin-resource-policy':'same-origin'
   }
  });
 }
 if(m[2]){
  const media=await home.sharedMedia(hash,m[2],sessionHash);
  if(!media)return deny(404,translate('nl','guest.api.whatsapp.mediaMissing'));
  const length=media.bytes.byteLength;
  const isStream=m[2]==='video'||m[2]==='audio';
  const headers=new Headers({
   'content-type':media.mime,
   'cache-control':'private, no-store',
   'x-content-type-options':'nosniff',
   'referrer-policy':'no-referrer',
   'cross-origin-resource-policy':'same-origin'
  });
  if(isStream)headers.set('accept-ranges','bytes');
  const range=isStream?request.headers.get('range'):null;
  if(range){
   // iPhone Safari may ask for 0-1 bytes to detect a video, then seek.
   // Only one explicit byte range is supported, never multipart or negative spans.
   const match=/^bytes=(\d*)-(\d*)$/.exec(range);
   const startRaw=match?.[1],endRaw=match?.[2];
   let first=NaN,last=NaN;
   if(match&&(startRaw||endRaw)){
    if(startRaw){
     first=Number(startRaw);
     // RFC 9110: a requested final byte beyond EOF is clipped, not 416.
     const wantedEnd=endRaw?Number(endRaw):length-1;
     last=Number.isSafeInteger(wantedEnd)?Math.min(wantedEnd,length-1):NaN;
    }else{
     const suffix=Number(endRaw);
     if(Number.isSafeInteger(suffix)&&suffix>0){
      first=Math.max(0,length-suffix);
      last=length-1;
     }
    }
   }
   if(!Number.isSafeInteger(first)||!Number.isSafeInteger(last)||
      first<0||first>=length||last<first||last>=length){
    headers.set('content-range','bytes */'+length);
    headers.set('content-length','0');
    return new Response(null,{status:416,headers});
   }
   headers.set('content-range','bytes '+first+'-'+last+'/'+length);
   headers.set('content-length',String(last-first+1));
   return new Response(request.method==='HEAD'?null:media.bytes.slice(first,last+1),
    {status:206,headers});
  }
  headers.set('content-length',String(length));
  return new Response(request.method==='HEAD'?null:media.bytes,{status:200,headers});
 }
 const content=await home.shareContent(hash,sessionHash);
 if(!content)return deny(404,translate('nl','guest.api.whatsapp.contentExpired'));
 const title=safeShareHtml(content.title),story=safeShareHtml(content.storyText);
 const date=safeShareHtml(content.eventDate);
 const photo=content.hasPhoto?'<img src="'+u.pathname+'/photo" alt="Foto bij deze herinnering">':'';
 const video=content.hasVideo?'<video controls playsinline preload="none" src="'+u.pathname+'/video"></video>':'';
 const audio=content.hasAudio?'<audio controls preload="none" src="'+u.pathname+'/audio"></audio>':'';
 const previewLanguage=requestLanguage(request);
 const previewMeta=gate.compact?guestPreviewMeta(request,u.pathname,gate):'<meta property="og:type" content="article">'+
  '<meta property="og:site_name" content="TALERA">'+
  '<meta property="og:title" content="'+safeShareHtml(translate(previewLanguage,'guest.preview.title'))+'">'+
  '<meta property="og:description" content="'+safeShareHtml(translate(previewLanguage,'guest.preview.description'))+'">'+
  '<meta name="twitter:card" content="summary_large_image">'+
  '<meta property="og:url" content="'+safeShareHtml(publicGuestUrl(u.origin,u.pathname))+'">'+
  (gate.protected?'<meta property="og:image" content="'+safeShareHtml(u.origin+(gate.hasPreview?u.pathname+'/preview':'/pwa-512.png'))+'">':
    content.hasPhoto?'<meta property="og:image" content="'+safeShareHtml(u.origin+u.pathname+'/photo')+'">':'');
 // Use the SAME packaged original TALERA presenter as authenticated /present.
 // Never modify its timeline, story lift gesture, original player or narrator.
 // Only this one /s/<capability> response receives an anonymous read adapter.
 const asset=referencePages['/present'];
 if(!asset||!env.ASSETS)return deny(503,translate('nl','guest.api.whatsapp.presentationMissing'));
 const original=await env.ASSETS.fetch(new Request(new URL(asset,u.origin)));
 if(!original.ok)return deny(503,translate('nl','guest.api.whatsapp.presentationUnavailable'));
 const guestSource=(await original.text()).replace(/<script id="talera-present-photo-text-script">[\s\S]*?<\/script>/,'');
 const guest=renderOriginalTaleraShare(guestSource,content,u.pathname,m[1],previewMeta);
 const prepared=await assetizeHtml(guest,new Set([...approvedAssets,...languageAssets]));
 return new Response(prepared.html,{status:200,headers:{
  'content-type':'text/html; charset=utf-8',
  'cache-control':'private, no-store','referrer-policy':'no-referrer',
  'x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow',
  'content-security-policy':F5_BROWSER_CSP.replace("script-src 'self' 'unsafe-inline' blob:",SHARED_PRESENT_SCRIPT_SRC),
  'x-talera-free-f5':'original-presentation-one-memory-capability'
 }});

}
// One revocable token, one existing social Durable Object, no separate account
// or outside destination. Social actions cannot query another memory.
async function publicGuestFeedback(request,env){
 const lang=chooseLanguage(request.headers.get('x-talera-language'),[requestLanguage(request)]);
 const guestDeny=(status,key)=>json({ok:false,error:translate(lang,key),messageKey:key},status);
 const u=new URL(request.url),path=u.pathname,method=request.method;
 const route=/^\/(s\/[A-Za-z0-9_-]{43}|__social\/shared\/[a-f0-9]{64})\/(feedback|heart|comment)$/.exec(path);
 if(!route||u.search)return guestDeny(404,'guest.api.route');
 const action=route[2];
 if(method!==(action==='feedback'?'GET':'POST'))
  return guestDeny(405,'guest.api.method');
 const encoded=route[1].split('/')[1];
 const token=route[1].startsWith('s/')?expandWhatsAppToken(encoded):encoded;
 if(!token)return guestDeny(404,'guest.api.token');
 if(action!=='feedback'&&
    (!sameOrigin(request)||!(request.headers.get('content-type')||'').toLowerCase().startsWith('application/json')))
  return guestDeny(403,'guest.api.origin');
 const located=await guestShareLookup(env,token);
 if(!located)return guestDeny(404,'guest.api.lookup');
 const {home,hash}=located,sessionHash=await guestBrowserHash(request,hash);
 const gate=await home.browserGate(hash,sessionHash,false);
 if(!gate.active||!gate.allowed)return guestDeny(404,'guest.api.denied');
 let payload={};
 if(action!=='feedback'){
  if(Number(request.headers.get('content-length')||0)>2400)return guestDeny(413,'guest.api.headerTooLarge');
  let raw;try{raw=await readBoundedText(request,2400)}
  catch(e){if(e.message==='BODY_TOO_LARGE')return guestDeny(413,'guest.api.bodyTooLarge');throw e}
  try{payload=JSON.parse(raw)}catch{return guestDeny(400,'guest.api.invalidJson')}
  if(!payload||typeof payload!=='object'||Array.isArray(payload))
   return guestDeny(400,'guest.api.invalidObject');
 }
 const actor=await sessionAccount(request,env);
 const guestId=action==='feedback'?request.headers.get('x-talera-guest-id'):payload.guestId;
 try{
  const result=await home.guestFeedback(hash,{
   action,guestId,sessionHash,actorId:actor?.id||null,
   name:actor?.displayName||payload.firstName||'',body:payload.body||''
  });
  return json(result);
 }catch(e){
  const code=String(e?.message||'');
  if(code.startsWith('INVALID_'))return guestDeny(400,'guest.api.invalidInput');
  if(code==='GUEST_RATE_LIMIT')return guestDeny(429,'guest.api.rate');
  if(code==='GUEST_FEEDBACK_FULL')return guestDeny(429,'guest.api.full');
  if(code==='ACCESS_DENIED')return guestDeny(404,'guest.api.denied');
  return guestDeny(503,'guest.api.unavailable');
 }
}
// Keep the verified birth year in document data while preserving the original
// Home timeline expressions and their numeric behavior.
function exposeHomeBirthYearAsData(html,born){
  const tag='<script id="talera-flow-v17-time">';
  const start=html.indexOf(tag)+tag.length,end=html.indexOf('</script>',start);
  const openingTag=/<html\b[^>]*>/i.exec(html)?.[0];
  if(!openingTag||html.split(tag).length!==2||end<start||!Number.isInteger(born)||born<1900||born>new Date().getUTCFullYear())
    throw Error('HOME_BIRTH_YEAR_DATA_SOURCE_DRIFT');
  let script=html.slice(start,end);
  const year='Number(document.documentElement.dataset.taleraBirthYear)';
  for(const [oldCode,newCode] of [
    ['year<'+born,'year<'+year],
    ['let current='+born+';','let current='+year+';'],
    ['Number(year)||'+born,'Number(year)||'+year],
    ['const min='+born+',max=Math.max(now,...years,'+born+');','const min='+year+',max=Math.max(now,...years,'+year+');']
  ]){
    if(script.split(oldCode).length!==2)throw Error('HOME_BIRTH_YEAR_SCRIPT_SOURCE_DRIFT');
    script=script.replace(oldCode,()=>newCode);
  }
  return (html.slice(0,start)+script+html.slice(end)).replace(openingTag,
    value=>value.slice(0,-1)+' data-talera-birth-year="'+born+'">');
}
// Carry the verified date as document data and keep the original local-time
// Date constructor, including its zero-based month, for the timeline start.
function exposePresentBirthDateAsData(html,date,yearOnly=false){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('PRESENT_BIRTH_DATE_DATA_SOURCE_DRIFT');
  const [year,month,day]=date.split('-').map(Number);
  const marker='const LIFE_START = new Date('+year+','+(month-1)+','+day+').getTime();';
  const [openingTag,...extraTags]=html.match(/<html\b[^>]*>/gi)||[];
  if(!openingTag||extraTags.length||html.split(marker).length!==2)
    throw Error('PRESENT_BIRTH_DATE_SCRIPT_SOURCE_DRIFT');
  if(yearOnly)return html.replace(marker,()=>
    'const LIFE_START = new Date(Number(document.documentElement.dataset.taleraBirthYear),0,1).getTime();'
  ).replace(openingTag,tag=>tag.slice(0,-1)+' data-talera-birth-year="'+year+'">');
  return html.replace(marker,()=>
    'const taleraLifeStartParts=document.documentElement.dataset.taleraBirthDate.split("-").map(Number);\n'+
    'const LIFE_START = new Date(taleraLifeStartParts[0],taleraLifeStartParts[1]-1,taleraLifeStartParts[2]).getTime();'
  ).replace(openingTag,tag=>tag.slice(0,-1)+' data-talera-birth-date="'+date+'">');
}
// The received-library guard and edit-return handlers use the exact same
// verified scope and storage key without embedding them in executable code.
function exposePresentScopeAsData(html,scope){
  if(!/^[a-f0-9]{64}$/.test(scope))throw Error('INVALID_PRIVATE_LOCAL_SCOPE');
  const returnKey=returnStorageKey(scope);
  const dataset='document.documentElement.dataset';
  const [openingTag,...extraTags]=html.match(/<html\b[^>]*>/gi)||[];
  if(!openingTag||extraTags.length)throw Error('PRESENT_SCOPE_DATA_SOURCE_DRIFT');
  let rewritten=html;
  for(const [oldCode,newCode] of [
    ["'"+scope+"'",dataset+'.taleraPresentationScope'],
    [JSON.stringify(scope),dataset+'.taleraPresentationScope'],
    [JSON.stringify(returnKey),dataset+'.taleraEditReturnKey']
  ]){
    if(rewritten.split(oldCode).length!==2)throw Error('PRESENT_SCOPE_SCRIPT_SOURCE_DRIFT');
    rewritten=rewritten.replace(oldCode,()=>newCode);
  }
  return rewritten.replace(openingTag,tag=>tag.slice(0,-1)+
    ' data-talera-presentation-scope="'+scope+'" data-talera-edit-return-key="'+returnKey+'">');
}
const urlHasReceived=url=>new URL(url).searchParams.has('received');
async function publicPage(request,env){
  const pathname=new URL(request.url).pathname,origin=new URL(request.url).origin;
  // Notifications is an existing tab in the approved Home markup/CSS.
  // Reuse its EXACT Home shell; the original route-aware JS selects the tab.
  const homeScreen=pathname==='/mijn-leven'||pathname==='/meldingen';
  const opensHomeMenu=pathname==='/mijn-leven'&&!new URL(request.url).search;
  const sourcePath=pathname==='/meldingen'?'/mijn-leven':pathname;
  if(!env.ASSETS)return deny(503,translate('nl','pwa.api.page.assetsMissing'));
  const sessionToken=readSessionCookie(request);
  const actor=sessionToken?await sessionAccount(request,env):null;
  if(actor){
    // Only a verified current account may load its private date and local
    // account-scoped storage. An expired cookie instead gets the sign-in UI.
    const {birthDate,birthYear}=await accountHome(env,actor.id).getBirthProfile();
    if((homeScreen||pathname==='/present')&&birthYear===null)
      return deny(503,translate('nl','account.timeline.birthDateMissing'));
    const originalRef=referencePages[sourcePath];
    if(!originalRef)return deny(503,translate('nl','pwa.api.page.sourceMissing'));
    const response=await env.ASSETS.fetch(new Request(new URL(originalRef,origin)));
    if(!response.ok)return deny(503,translate('nl','pwa.api.page.sourceUnavailable'));
    const original=await response.text();
    // A year-only profile starts the timeline at the calendar boundary.
    // The boundary is never written to the profile as a birth date.
    const timelineStart=birthDate??birthYear+'-01-01';
    const privateHtml=homeScreen?personalizeHome(original,String(birthYear)):
      pathname==='/present'?personalizePresent(original,timelineStart):original;
    // Refuse to show a wrong or default timeline if source markers changed.
    if((homeScreen||pathname==='/present')&&privateHtml===original)
      return deny(503,translate('nl','pwa.api.page.timelineFailed'));
    // Isolate *local* originals, audio, video, photo and cue records by
    // verified account, without changing recorder, swipe or presentation logic.
    // If the upstream memory-store script ever changes, fail closed.
    const editReturnAccountScope=await privateAccountScope(actor.id);
    let scoped=scopeLocalMemories(privateHtml,editReturnAccountScope);
    if(pathname==='/tell')scoped=connectCompactPhotoImport(scoped);
    if(pathname==='/present'){
      if(scoped.split('__TALERA_RECEIVED_SCOPE__').length!==2)return deny(503,translate('nl','pwa.api.page.receivedUnavailable'));
      scoped=scoped.replace('__TALERA_RECEIVED_SCOPE__',editReturnAccountScope);
    }
    // Only an explicitly configured existing Worker enables online enrichment.
    // The browser receives a boolean, never the provider username.
    if(['/mijn-leven','/meldingen','/present','/tell'].includes(pathname)&&typeof env.GEONAMES_USERNAME==='string'&&
       /^[A-Za-z0-9_.-]{1,80}$/.test(env.GEONAMES_USERNAME)&&env.GEONAMES_USERNAME.toLowerCase()!=='demo'){
      const marker='/*TALERA_GEONAMES_ENABLED*/false';
      if(scoped.split(marker).length===2)scoped=scoped.replace(marker,'/*TALERA_GEONAMES_ENABLED*/true');
    }
    // Locked WhatsApp design-cleanup baseline: no visible UI or presentation
    // amendments. Only server-verified private local storage and saved cue
    // media-ID reconciliation may rewrite the original approved markup.
    const stableEditedCues=installLocationQueueWrites(pathname==='/tell'?preserveOriginalMediaIdsOnEdit(retainEditorCanonicalMediaIds(alignEditedNarrationCueRefs(scoped),editReturnBrowserSources.editorLibrary.poster),editReturnBrowserSources.editorLibrary):scoped);
    // Keep the editor's preview silent from the FIRST frame, even before
    // the record panel is visible. The original present/player video round
    // with sound after narration is untouched.
    const silenced=pathname==='/tell'?restoreEditorVideoCover(muteEditorOnlyVideo(stableEditedCues)):stableEditedCues;
    const editReturnHtml=patchAuthenticatedEditReturn(silenced,pathname,editReturnAccountScope,editReturnBrowserSources);
    const threeTabHome=homeScreen?evenlySpaceThreeHomeTabs(editReturnHtml):editReturnHtml;
    const birthYearHtml=homeScreen?exposeHomeBirthYearAsData(threeTabHome,birthYear):
      pathname==='/present'?exposePresentBirthDateAsData(threeTabHome,timelineStart,!birthDate):threeTabHome;
    const presentation=pathname==='/present';
    const storageHtml=homeScreen||presentation||pathname==='/tell'
      ? exposeScopedStorageAsData(birthYearHtml,editReturnAccountScope,{homeScreen,presentation})
      : birthYearHtml;
    const scopedHtml=presentation?exposePresentScopeAsData(storageHtml,editReturnAccountScope):storageHtml;
    const converted=await assetizeHtml(scopedHtml,new Set([...approvedAssets,...languageAssets]));
    const storyEntryHtml=hideUnselectedEntryPhoto(converted.html,request.url);
    const menuEntryHtml=preventHomeMenuPresentationFlash(storyEntryHtml,request.url);
    const outgoingHomeHtml=shieldHomeWhileOpeningExistingMenu(menuEntryHtml,request.url);
    let scriptPolicy=pathname==='/tell'?AUTHENTICATED_TELL_SCRIPT_SRC:null;
    if(presentation)scriptPolicy=AUTHENTICATED_PRESENT_SCRIPT_SRC;
    if(homeScreen)scriptPolicy=opensHomeMenu?AUTHENTICATED_HOME_SCRIPT_SRC+' '+HOME_MENU_SCRIPT:AUTHENTICATED_HOME_SCRIPT_SRC;
    return new Response(scheduleVerifiedOfflineShell(pathname==='/present'&&!urlHasReceived(request.url)?attachTvController(outgoingHomeHtml):outgoingHomeHtml),{
      status:200,headers:{
        'content-type':'text/html; charset=utf-8','cache-control':'private, no-store',
        'x-content-type-options':'nosniff','x-talera-free-f5':'personalized-durable-account',
        'x-talera-offline-account':actor.id,
        'content-security-policy':scriptPolicy
          ? F5_BROWSER_CSP.replace("script-src 'self' 'unsafe-inline' blob:",scriptPolicy)
          : F5_BROWSER_CSP
      }
    });
  }
  // No session must NEVER return the old 7-Nov anonymous shell containing
  // bundled example memories. Use the zero-example guest variant of the
  // SAME TALERA page; real account records are not read without sign-in.
  const asset=guestPages[sourcePath];
  if(!asset)return deny(503,translate('nl','pwa.api.page.anonymousMissing'));
  const r=await env.ASSETS.fetch(new Request(new URL(asset,origin)));
  if(!r.ok)return deny(503,translate('nl','pwa.api.page.anonymousUnavailable'));
  const headers=new Headers(r.headers);
  for(const key of ['content-length','etag','content-encoding','cf-cache-status','age'])headers.delete(key);
  headers.set('cache-control','private, no-store');
  headers.set('x-talera-free-f5','anonymous-snapshot-only');
  let scriptPolicy=pathname==='/tell'?ANONYMOUS_TELL_SCRIPT_SRC:null;
  if(pathname==='/present')scriptPolicy=[...new Set([...ANONYMOUS_PRESENT_SCRIPT_SRC.split(' ').filter(Boolean),...guestPresentScriptHashes])].join(' ');
  if(homeScreen){
    scriptPolicy=opensHomeMenu
      ? ANONYMOUS_HOME_SCRIPT_SRC+' '+HOME_MENU_SCRIPT
      : ANONYMOUS_HOME_SCRIPT_SRC;
  }
  headers.set('content-security-policy',scriptPolicy
    ? F5_BROWSER_CSP.replace("script-src 'self' 'unsafe-inline' blob:",scriptPolicy)
    : F5_BROWSER_CSP);
  headers.set('x-content-type-options','nosniff');
  if(sessionToken&&!actor)headers.set('set-cookie',sessionCookie('',0));
  if(homeScreen){
    // Logged-out Home and its existing Notifications tab share the same bar.
    return new Response(shieldHomeWhileOpeningExistingMenu(
      evenlySpaceThreeHomeTabs(await r.text()),request.url),{status:200,headers});
  }
  if(pathname==='/present'){
    const entry=hideUnselectedEntryPhoto(await r.text(),request.url);
    return new Response(preventHomeMenuPresentationFlash(entry,request.url),{status:200,headers});
  }
  return new Response(r.body,{status:200,headers});
}
// Strictly session-bound, same-origin, NO personal-media network endpoint.
// This is opt-in and separate from every approved TALERA screen. It is built
// only in the isolated branch; do not deploy to existing F5 QA without approval.
async function privateBackupPage(request,env){
 const actor=await sessionAccount(request,env);
 if(!actor)return deny(401,translate('nl','account.backup.pageSignInRequired'));
 const scope=await privateAccountScope(actor.id);
 const name='talera-free-local-'+scope.slice(0,32)+'-v1';
 return new Response(scheduleVerifiedOfflineShell(localBackupPage(name)),{status:200,headers:{
  'content-type':'text/html; charset=utf-8',
  'cache-control':'private, no-store','x-content-type-options':'nosniff',
  'referrer-policy':'no-referrer','content-security-policy':F5_BROWSER_CSP.replace("script-src 'self' 'unsafe-inline' blob:",BACKUP_SCRIPT_SRC),
  'x-talera-offline-account':actor.id
 }});
}
async function tvPage(request,env){
 const path=new URL(request.url).pathname;
 const headers={'cache-control':'private, no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-robots-tag':'noindex, nofollow'};
 if(tvModule(path)){
  const asset='/__talera_free/f5tv/'+path.slice(TV_MODULE_PATH.length);
  const result=await env.ASSETS.fetch(new Request(new URL(asset,request.url)));
  if(!result.ok)return deny(404,translate('nl','tv.api.codeMissing'));
  return new Response(result.body,{headers:{...headers,'content-type':'text/javascript; charset=utf-8'}});
 }
 if(path==='/tv')return new Response(tvReceiverPage(requestLanguage(request)),{headers:{...headers,'content-type':'text/html; charset=utf-8',
  'content-security-policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; media-src blob:; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
 if(path==='/tv/present'){
  // No account/session lookup, no private scope, no offline preparation.
  // Read only the same verified public presentation template as /present.
  const ref=referencePages['/present'];
  if(!ref||!env.ASSETS)return deny(503,translate('nl','tv.api.presentationMissing'));
  const original=await env.ASSETS.fetch(new Request(new URL(ref,request.url)));
  if(!original.ok)return deny(503,translate('nl','tv.api.presentationUnavailable'));
  const prepared=await assetizeHtml(renderTvPresentationFrame(await original.text()),new Set([...approvedAssets,...languageAssets]));
  return new Response(prepared.html,{headers:{...headers,'content-type':'text/html; charset=utf-8','content-security-policy':TV_FRAME_CSP}});
 }
 return deny(404,translate('nl','tv.api.routeMissing'));
}
async function privateBackupModule(request,env,pathname){
 const actor=await sessionAccount(request,env);
 if(!actor)return deny(401,translate('nl','account.backup.moduleSignInRequired'));
 if(!env.ASSETS)return deny(503,translate('nl','pwa.api.backup.codeUnavailable'));
 const asset='/__talera_free/f5backup/'+BACKUP_MODULES[pathname];
 const res=await env.ASSETS.fetch(new Request(new URL(asset,request.url)));
 if(!res.ok)return deny(503,translate('nl','pwa.api.backup.codeMissing'));
 return new Response(res.body,{status:200,headers:{
  'content-type':'text/javascript; charset=utf-8',
  'cache-control':'private, no-store','x-content-type-options':'nosniff',
  'referrer-policy':'no-referrer','content-security-policy':F5_BROWSER_CSP
 }});
}
// The original narrator/video player is an isolated SAME-ORIGIN iframe,
// not another photo stage. Both /tell and /present reference this URL.
// Authentication, QA, MIME and framing are explicit; DO/media never leaves
// the account's own browser; absolutely no live TALERA backend fallback.
const EMBEDDED_PLAYER_SCRIPT_SRC={
  present:"script-src 'sha256-d1RQLpsBaIKQHG74/UvlXee0QAcQL7OV4qgSovqJ6MY=' 'sha256-qgvWP3nCDSj7XRcRCM2VWfRf0g2D60c9ASJia79j7MY='",
  record:"script-src 'sha256-jsUQOhAdhfe/yLmGNLJOMAbqS/4+Ezk/thajyebOElY=' 'sha256-ujjzKjZvnSG5qWiTLi/1AZyJ3kiVeDeQaCLETCxm4sc='"
};
async function privateEmbeddedPlayer(request,env){
  const url=new URL(request.url);
  const params=[...url.searchParams.entries()];
  if(request.method!=='GET'||params.length!==1||
    params[0][0]!=='mode'||!['present','record'].includes(params[0][1]))
    return deny(404,translate('nl','pwa.api.player.routeInvalid'));
  const actor=await sessionAccount(request,env);
  if(!actor)return deny(401,translate('nl','pwa.api.player.sessionExpired'));
  const reference=referencePages[params[0][1]==='record'?
    '/vertelmodus-embed-record':'/vertelmodus-embed'];
  if(!reference||!env.ASSETS)return deny(503,translate('nl','pwa.api.player.sourceMissing'));
  const r=await env.ASSETS.fetch(new Request(new URL(reference,url.origin)));
  if(!r.ok)return deny(503,translate('nl','pwa.api.player.sourceUnavailable'));
  const source=await r.text();
  if(!source.includes('taleraZero')||!source.includes('postMessage'))
    return deny(503,translate('nl','pwa.api.player.sourceUnverified'));
  // The top-level app pages are unframeable; this ONE authenticated
  // same-origin player MUST permit framing or iPhone keeps its first image.
  const csp=F5_BROWSER_CSP
    .replace("script-src 'self' 'unsafe-inline' blob:",EMBEDDED_PLAYER_SCRIPT_SRC[params[0][1]])
    .replace("frame-ancestors 'none'","frame-ancestors 'self'");
  return new Response(source,{status:200,headers:{
    'content-type':'text/html; charset=utf-8',
    'cache-control':'private, no-store',
    'x-content-type-options':'nosniff',
    'x-frame-options':'SAMEORIGIN',
    'referrer-policy':'same-origin',
    'content-security-policy':csp,
    'x-talera-free-f5':'original-iframe-zero-player',
    'x-talera-offline-account':actor.id
  }});
}
async function publicPwaSupport(request,env){
 const pathname=new URL(request.url).pathname;
 const asset=verifiedPublicSupport[pathname];
 if(!asset||request.method!=='GET'||!env.ASSETS)return deny(404,translate('nl','pwa.api.asset.unavailable'));
 const source=await env.ASSETS.fetch(new Request(new URL(asset,new URL(request.url).origin)));
 if(!source.ok)return deny(503,translate('nl','pwa.api.asset.loadFailed'));
 const locality=/^\/__talera_free\/places-[a-f0-9]{64}\.(bin|json)$/.test(pathname);
 if(locality&&new URL(request.url).search)return deny(404,translate('nl','pwa.api.asset.localityUnknown'));
 const contentType=locality?(pathname.endsWith('.bin')?'application/octet-stream':'application/json; charset=utf-8'):pathname==='/sw.js'?'text/javascript; charset=utf-8':
   pathname==='/manifest.webmanifest'?'application/manifest+json; charset=utf-8':
   pathname.endsWith('.svg')?'image/svg+xml':'image/png';
 const headers=new Headers({
   'content-type':contentType,'cache-control':locality?'public, max-age=31536000, immutable':'private, no-store',
   'x-content-type-options':'nosniff'
 });
 if(pathname==='/sw.js')headers.set('service-worker-allowed','/');
 if(pathname==='/manifest.webmanifest'){
  const manifest=await source.json();
  const language=chooseLanguage(new URL(request.url).searchParams.get('lang'),[requestLanguage(request)]);
  manifest.name=translate(language,'pwa.manifest.name');
  manifest.description=translate(language,'pwa.manifest.description');
  manifest.lang=language;
  headers.set('vary','Accept-Language');
  return new Response(JSON.stringify(manifest),{status:200,headers});
 }
 return new Response(source.body,{status:200,headers});
}
async function publicScript(request,env){
  const pathname=new URL(request.url).pathname;
  const file=verifiedPublicScripts[pathname];
  if(!file||request.method!=='GET'||!env.ASSETS)
    return deny(404,translate('nl','pwa.api.script.unavailable'));
  const r=await env.ASSETS.fetch(new Request(new URL(file,new URL(request.url).origin)));
  if(!r.ok)return deny(503,translate('nl','pwa.api.script.unreachable'));
  return new Response(r.body,{status:200,headers:{
    'content-type':'text/javascript; charset=utf-8','cache-control':'private, no-store',
    'x-content-type-options':'nosniff'
  }});
}
function hasRequiredConfiguration(env){
 return HEX64.test(env.STAGING_F5_KEY||'')&&
  HEX64.test(env.STAGING_ACCESS_KEY||'')&&
  HEX64.test(env.STAGING_SOCIAL_KEY||'')&&
  typeof env.AUTH_NAMESPACE_KEY==='string'&&env.AUTH_NAMESPACE_KEY.length>=40&&
  typeof env.DEMO_IDENTITY_KEY==='string'&&env.DEMO_IDENTITY_KEY.length>=40;
}

async function readiness(origin,env){
 let ready=false;
 if(hasRequiredConfiguration(env)&&typeof env.ASSETS?.fetch==='function'){
  try{
   // Check binding shape and jurisdiction without opening an account or writing data.
   for(const name of ['AUTH_ACCOUNTS','AUTH_EMAILS','AUTH_HANDLES','AUTH_SESSIONS','AUTH_RATES'])
    ns(env,name);
   const paths=[referencePages['/mijn-leven'],referencePages['/present'],referencePages['/tell'],
    verifiedPublicSupport['/manifest.webmanifest'],verifiedPublicSupport['/sw.js']];
   if(paths.every(Boolean)){
    const responses=await Promise.all(paths.map(path=>env.ASSETS.fetch(new Request(new URL(path,origin),{
     method:'HEAD',signal:AbortSignal.timeout(3000)
    }))));
    ready=responses.every(response=>response.status===200);
   }
  }catch{}
 }
 return json({ready},ready?200:503);
}
export default {
  async fetch(request,env){
    const url=new URL(request.url),p=url.pathname,m=request.method;
    if(p==='/__f5/health'&&m==='GET')
      return json({ok:true,stage:'Free-continuous-acceptance',closedQa:false,
        personalRegistrationPilot:true,realAccountsCertified:false,
        officialTaleraConnected:false,loggedInPwaCertified:false,tenMillionProven:false});
    // Internal backing bindings remain private; only normal account sessions
    // authorize personal content. Retain missing-secret fail-closed checks.
    if(p==='/__f5/ready'&&m==='GET'&&!url.search)
      return readiness(url.origin,env);
    if(!hasRequiredConfiguration(env))
      return deny(503,translate('nl','pwa.api.router.setupInvalid'));
    // Legacy private invitation paths are retired, not another app/version.
    // Users arrive by the single normal app URL and authenticate themselves.
    if(p==='/__f5/start'||p==='/__f5/entry'){
      if(m!=='GET')return deny(410,translate('nl','pwa.api.router.invitationRetired'));
      return new Response(null,{status:302,headers:{
        location:'/mijn-leven','cache-control':'no-store'
      }});
    }
    if(m==='GET'&&!url.search&&(p==='/wachtwoord-vergeten'||p==='/wachtwoord-instellen'))
      return passwordResetPage(p==='/wachtwoord-vergeten'?'request':'confirm');
    if(m==='GET'&&(PUBLIC_INSTALL_ICON_PATHS.has(p)||/^\/__talera_free\/places-[a-f0-9]{64}\.(bin|json)$/.test(p)&&Object.hasOwn(verifiedPublicSupport,p)))
      return publicPwaSupport(request,env);
    // Preserve the ALREADY iPhone-approved 9-November original back route.
    // It must never regress when the separate local-backup branch is merged.
    if(p==='/'&&m==='GET'&&!url.search)
      return new Response(null,{status:302,headers:{
        location:'/mijn-leven','cache-control':'private, no-store',
        'x-content-type-options':'nosniff'
      }});
    // Private pages, memories and backup require the real account session.
    // Some iPhone in-app browsers append harmless link-opening query tags.
    // They must not prevent the standalone backup page from opening. Ignore
    // such tags: the private database name is ALWAYS derived from session
    // identity, never from the URL. Explicit data selectors still fail closed.
    if(p==='/__f5/backup'&&m==='GET'){
      if(url.search.length>2048||
         [...url.searchParams.keys()].some(k=>/^(?:db|database|scope|account|user|target|story|file|redirect|url|token)$/i.test(k)))
        return deny(404,translate('nl','pwa.api.router.routeMissing'));
      return privateBackupPage(request,env);
    }
    if(Object.hasOwn(BACKUP_MODULES,p)&&m==='GET'&&!url.search)
      return privateBackupModule(request,env,p);
    // Exact original embedded player route is allowed before the normal
    // strict search-param gate, which intentionally covers only top pages.
    if(p==='/vertelmodus-embed')return privateEmbeddedPlayer(request,env);
    const exactLegacyShareLookup=p==='/api/pwa/memory-link'&&m==='GET'&&
      url.searchParams.size===1&&url.searchParams.has('localMemoryId')&&
      FREE_SHARE_ID.test(url.searchParams.get('localMemoryId')||'');
    if(url.search&&!exactLegacyShareLookup&&!allowedLocalUiSearch(url)&&!allowedVersionCheck(url,m)){
      const canonical=canonicalReferralUiPath(url,m);
      if(!canonical)return deny(404,translate('nl','pwa.api.router.canonicalMissing'));
      return new Response(null,{status:302,headers:{
        location:canonical,'cache-control':'private, no-store',
        'x-content-type-options':'nosniff','referrer-policy':'no-referrer'
      }});
    }
    try{
      // Original app periodically asks for its own version. Answer on this
      // isolated origin; never proxy to the old customer/production Worker.
      if(p==='/api/version'&&m==='GET')return json({version:APPROVED_UI_VERSION});
      if(p==='/api/tv-pairing')return tvPairingApi(request,env,{namespace:ns,getAccount:()=>sessionAccount(request,env),sign:signActor});
      if(m==='GET'&&!url.search&&(p==='/tv'||p==='/tv/present'||tvModule(p)))return tvPage(request,env);
      if(p==='/api/device-transfer'){
        if(m!=='POST'||!sameOrigin(request)||!(request.headers.get('content-type')||'').startsWith('application/json'))return deny(403,translate('nl','account.deviceTransfer.connectionInvalid'));
        const actor=await sessionAccount(request,env);
        if(!actor)return deny(401,translate('nl','account.deviceTransfer.signInRequired'));
        try{
          const command=await body(request);
          if(command?.action==='offer'&&Object.keys(command).sort().join()!=='action,code')return deny(400,translate('nl','account.deviceTransfer.offerInvalid'));
          // Account-discoverable invitations use an ephemeral secret only in
          // authenticated JSON (never URL/query/logs); bind it to the locator.
          if(command?.action==='create'&&Object.hasOwn(command,'secret')){
            if(typeof command.secret!=='string'||!/^[a-f0-9]{20}$/.test(command.secret)||
               command.code!==(await shaHex('talera-transfer-v1:'+command.secret)).slice(0,32))
              return deny(400,translate('nl','account.deviceTransfer.secretInvalid'));
          }
          const sid=await shaHex(readSessionCookie(request));
          const result=await accountHome(env,actor.id).transferSignal(sid,command);
          return json(result,command?.action==='create'&&result?.reason==='PAIR_BUSY'?409:200);
        }catch{return deny(409,translate('nl','account.deviceTransfer.commandFailed'));}
      }
      if(p==='/api/capture-place')return capturePlaceApi(request,env,{getAccount:()=>sessionAccount(request,env),getScope:privateAccountScope});
      if(AUTH_PATHS.has(p))return accountApi(request,env);
      if(p==='/api/profile/birthdate')return birthdateApi(request,env);
      if(p==='/api/discovery')return discoveryApi(request,env);
      if(p==='/api/people/link')return peopleLinkApi(request,env,{getAccount:()=>sessionAccount(request,env),getHome:id=>accountHome(env,id)});
      if(p==='/api/internal-share'||p.startsWith('/api/internal-share/'))return internalShareApi(request,env,{getAccount:()=>sessionAccount(request,env),getHome:id=>accountHome(env,id),getMemory:id=>socialMemoryHome(env,id),scopedStoryId:scopedShareId});
      // The original menu consumes local IndexedDB for /api/memories;
      // a network request can never retrieve Free originals from this Worker.
      if(p==='/api/memories'){
        const actor=await sessionAccount(request,env);
        return actor?deny(409,translate('nl','account.localMemories.localOnly')):
          deny(401,translate('nl','account.localMemories.signInRequired'));
      }
      if(p==='/api/pwa/memory-link'||/^\/api\/memories\/[a-f0-9]{64}\/shares$/.test(p)||
         /^\/api\/shares\/[a-f0-9]{64}\/(?:photo|photo-full|audio|video|preview|revoke|manifest|poster\/\d{1,2}|media\/\d{1,2}\/\d{1,2})$/.test(p))
        return legacyShareApi(request,env);
      if(p==='/api/shares'||p==='/api/my-grants')
        return accountSocialLists(request,env);
      const revoke=/^\/api\/shares\/([a-f0-9]{64})(?:\/revoke)?$/.exec(p);
      if(revoke)return revokeAccountShare(request,env,revoke[1]);
      const grantRevoke=/^\/api\/memories\/([A-Za-z0-9_-]{8,80})\/grants\/([0-9a-fA-F-]{36})\/revoke$/.exec(p);
      if(grantRevoke)return revokeAccountGrant(request,env,grantRevoke[1],grantRevoke[2]);
      if(/^\/(?:s\/[A-Za-z0-9_-]{43}|__social\/shared\/[a-f0-9]{64})\/(?:claim|preview)$/.test(p))
        return publicWhatsAppMemory(request,env);
      if((m==='GET'||m==='HEAD')&&/^\/__social\/shared\/[a-f0-9]{64}(?:\/(?:photo|photo-full|audio|video|poster\/\d{1,2}|media\/\d{1,2}\/\d{1,2}))?$/.test(p)&&
         (p.endsWith('/photo')||p.endsWith('/photo-full')||p.endsWith('/audio')||
          p.endsWith('/video')||/\/poster\/\d{1,2}$/.test(p)||/\/media\/\d{1,2}\/\d{1,2}$/.test(p)||(request.headers.get('accept')||'').includes('text/html')))
        return publicWhatsAppMemory(request,env);
      if((m==='GET'||m==='HEAD')&&/^\/s\/[A-Za-z0-9_-]{43}(?:\/(?:photo|photo-full|audio|video|poster\/\d{1,2}|media\/\d{1,2}\/\d{1,2}))?$/.test(p))
        return publicWhatsAppMemory(request,env);
      if(m==='GET'&&p==='/ontdek-talera'&&!url.search)
        return new Response(renderTaleraLanding(),{status:200,headers:{
         'content-type':'text/html; charset=utf-8','cache-control':'public, max-age=300',
         'referrer-policy':'no-referrer','x-content-type-options':'nosniff',
         'content-security-policy':"default-src 'none'; img-src 'self'; script-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
        }});
      if(m==='GET'&&p==='/__f5/guest-ui.js'&&!url.search)
        return new Response(guestClientScript,{status:200,headers:{
         'content-type':'text/javascript; charset=utf-8',
         'cache-control':'public, max-age=300','x-content-type-options':'nosniff'
        }});
      if(/^\/(?:s\/[A-Za-z0-9_-]{43}|__social\/shared\/[a-f0-9]{64})\/(?:feedback|heart|comment)$/.test(p))
        return publicGuestFeedback(request,env);
      if(p.startsWith('/__social/'))return socialApi(request,env);
      // The original decade shortcut linked to ?decade=N, but the existing
      // presentation only has a working ?year=N selector. Reuse that approved
      // year navigation at the centre of the chosen decade; no second player.
      if(p==='/present'&&m==='GET'&&url.searchParams.size===1&&
         url.searchParams.has('decade')&&allowedLocalUiSearch(url)){
        const year=Math.min(Number(url.searchParams.get('decade'))+5,new Date().getFullYear());
        return new Response(null,{status:302,headers:{
          location:'/present?year='+year,'cache-control':'private, no-store'
        }});
      }
      // The V25 design retired Gedeeld in favor of the existing Meldingen tab.
      if(p==='/gedeeld'&&m==='GET'&&!url.search)
        return new Response(null,{status:302,headers:{location:'/meldingen','cache-control':'no-store'}});
      if(m==='GET'&&PUBLIC_PAGES.has(p))return publicPage(request,env);
      if(p.startsWith('/__clean/'))return publicScript(request,env);
      if(Object.hasOwn(verifiedPublicSupport,p))return publicPwaSupport(request,env);
      // No fallback to the live TALERA services; unported routes fail closed.
      return deny(404,translate('nl','pwa.api.router.isolatedUnavailable'));
    }catch(error){
      // Never log cookies, account names, passwords, signatures or tokens.
      console.error('TALERA_F5_INTERNAL_FAILURE');
      return deny(503,translate('nl','pwa.api.router.serviceUnavailable'));
    }
  }
};

