// TALERA Free F5: protected account-scoped storage connections.
// Original auth transitions and account-local list remain source-exact.
// The only additional UI change connects the EXISTING Storage and back-up
// menu to the existing authenticated same-origin /__f5/backup page.
// A Cloudflare response can never hold personal Free stories/media.
const LOGIN_ANCHOR='setActiveAccount(result.account||null);state.history=[];';
const LOGOUT_ANCHOR="document.documentElement.dataset.taleraAuth='signed-out';setActiveAccount(null);state.history=[];";
const LOGIN_PATCH='setActiveAccount(result.account||null);location.reload();state.history=[];';
const LOGOUT_PATCH="document.documentElement.dataset.taleraAuth='signed-out';setActiveAccount(null);location.reload();state.history=[];";
const TITLES_ANCHOR="state.titles=Object.fromEntries(state.memories.map(row=>[String(row.id),row.title||'Herinnering']));";
const TITLES_PATCH=TITLES_ANCHOR+"\n   state.grants=state.grants.map(row=>({...row,title:state.titles[String(row.memory_id)]||'Herinnering'}));";
const API_ENTRY="async function api(path,method='GET',payload){\n  const requestEpoch=authEpoch;";
const LOCAL_API_PATCH=`async function api(path,method='GET',payload){
  const requestEpoch=authEpoch;
  // F5 Free originals stay on this authenticated device, never in an
  // account server response. Keep the original menu data contract {items}.
  if(path==='/api/memories'&&method==='GET'){
    if(!state.account){const e=new Error('Aanmelden vereist');e.status=401;throw e}
    const rows=await window.TaleraMemories?.list?.();
    if(requestEpoch!==authEpoch)throw Error('Account gewijzigd. Open dit onderdeel opnieuw.');
    if(!Array.isArray(rows))throw Error('De lokale herinneringen konden niet worden gelezen.');
    return {items:rows};
  }`;
function count(source,fragment){return source.split(fragment).length-1}
export function secureAccountMenuTransitions(source){
 if(typeof source!=='string'||count(source,LOGIN_ANCHOR)!==2||
   count(source,LOGOUT_ANCHOR)!==1||count(source,API_ENTRY)!==1||count(source,TITLES_ANCHOR)!==1||
   source.includes(LOGIN_PATCH)||source.includes(LOGOUT_PATCH)||
   source.includes(LOCAL_API_PATCH)||source.includes(TITLES_PATCH))
   throw Error('ORIGINAL_ACCOUNT_MENU_TRANSITION_MARKER_CHANGED');
 const changed=source.replaceAll(LOGIN_ANCHOR,LOGIN_PATCH)
   .replace(LOGOUT_ANCHOR,LOGOUT_PATCH)
   .replace(API_ENTRY,LOCAL_API_PATCH)
   .replace(TITLES_ANCHOR,TITLES_PATCH);
 if(count(changed,LOGIN_PATCH)!==2||count(changed,LOGOUT_PATCH)!==1||
   count(changed,LOCAL_API_PATCH)!==1||count(changed,TITLES_PATCH)!==1||
   changed.replaceAll(LOGIN_PATCH,LOGIN_ANCHOR)
     .replace(LOGOUT_PATCH,LOGOUT_ANCHOR)
     .replace(LOCAL_API_PATCH,API_ENTRY)
     .replace(TITLES_PATCH,TITLES_ANCHOR)!==source)
   throw Error('ACCOUNT_STORAGE_CONNECTION_CHANGE_NOT_MINIMAL');
 return changed;
}

// Link the EXISTING Storage and back-up screen to the already available,
// authenticated local archive page. No account/data/player changes.
const STORAGE_HINT="option('storage','▤','Opslag en back-up','Bekijk opslag; back-up volgt')";
const STORAGE_HINT_NEW="option('storage','▤','Opslag en back-up','Bekijk opslag en reservekopie')";
const STORAGE_NOTICE="Reservekopie en herstel worden nog ontwikkeld. Lokale herinneringen staan in de opslag van deze browser en zijn niet automatisch geback-upt. Iedere TALERA-testlink heeft zijn eigen lokale opslag. Alleen na jouw expliciete toestemming mogen gegevens naar je account worden overgezet. Deze controle wijzigt of uploadt niets.";
const STORAGE_NOTICE_NEW="Je herinneringen blijven lokaal. Via de knop hieronder kun je zelf een reservekopie maken of herstellen. Het bestand bevat originele media en is niet versleuteld: bewaar het privé. Er wordt niets automatisch geüpload.";
const STORAGE_REFRESH="      '<button class=\"secondary\" type=\"button\" data-action=\"storage-refresh\">Opnieuw controleren</button>';";
const STORAGE_ACTION="      (a?'<button class=\"primary\" type=\"button\" data-action=\"open-backup\">Back-up maken of herstellen</button>':'')+\n      '<button class=\"secondary\" type=\"button\" data-action=\"storage-refresh\">Opnieuw controleren</button>';";
const MENU_CLICK=" if(button.dataset.view){go(button.dataset.view);return}";
const MENU_CLICK_NEW=" if(button.dataset.view){go(button.dataset.view);return}\n if(button.dataset.action==='open-backup'&&state.view==='storage'&&state.account){window.location.assign('/__f5/backup');return;}";
export function connectExistingStorageBackup(source){
 if(typeof source!=='string')throw Error('ORIGINAL_STORAGE_BACKUP_MENU_SOURCE_DRIFT');
 const edits=[
  [STORAGE_HINT,STORAGE_HINT_NEW],
  [STORAGE_NOTICE,STORAGE_NOTICE_NEW],
  [STORAGE_REFRESH,STORAGE_ACTION],
  [MENU_CLICK,MENU_CLICK_NEW]
 ];
 let changed=source;
 for(const [before,after] of edits){
  if(count(changed,before)!==1||changed.includes(after))
   throw Error('ORIGINAL_STORAGE_BACKUP_MENU_SOURCE_DRIFT');
  changed=changed.replace(before,after);
 }
 let original=changed;
 for(const [before,after] of edits.slice().reverse()){
  if(count(original,after)!==1)throw Error('STORAGE_BACKUP_MENU_PATCH_NOT_MINIMAL');
  original=original.replace(after,before);
 }
 if(original!==source)throw Error('STORAGE_BACKUP_MENU_PATCH_NOT_MINIMAL');
 return changed;
}


// Remove only the unconfigured Accessibility information entry and its dead
// route. Actual iPhone/OS accessibility support, CSS, media and input handling
// are left untouched. Fail closed if the approved public menu source drifts.
export function removeInactiveAccessibilityMenu(source){
 if(typeof source!=='string'||source.split('accessibility').length-1!==4)
   throw Error('ACCESSIBILITY_MENU_SOURCE_DRIFT');
 const edits=[
  ["language:'Taal',accessibility:'Toegankelijkheid',display:'Weergave'",
   "language:'Taal',display:'Weergave'"],
  ["'Taal, toegankelijkheid en weergave'","'Taal en weergave'"],
  ["  option('accessibility','Aa','Toegankelijkheid','Tekstgrootte, contrast en bediening')+\n",""],
  [" case 'accessibility':\n  html=info('Leesbaarheid en bediening','TALERA volgt op dit moment de toegankelijkheidsvoorkeuren van je apparaat waar dat mogelijk is.')+\n   '<p class=\"meta\">Er worden hier nog geen aparte instellingen bewaard.</p>';break;\n",""],
  ["'language','accessibility','display','storage'",
   "'language','display','storage'"]
 ];
 let updated=source;
 for(const [before,after] of edits){
   if(updated.split(before).length!==2||
      (after&&updated.includes(after)))
     throw Error('ACCESSIBILITY_MENU_SOURCE_DRIFT');
   updated=updated.replace(before,after);
 }
 if(updated.includes('accessibility')||updated.includes("case 'accessibility':")||
    !updated.includes("option('display'")||
    !updated.includes("option('storage'"))
   throw Error('ACCESSIBILITY_REMOVAL_SCOPE_DRIFT');
 return updated;
}

 
// Remove the formerly rejected, information-only Weergave screen. This
// changes no actual accessibility, presentation, playback or stored data.
export function removeInactiveDisplayMenu(source){
 if(typeof source!=='string')throw Error('DISPLAY_MENU_SOURCE_DRIFT');
 const edits=[
  ["language:'Taal',display:'Weergave'","language:'Taal'"],
  ["'Taal en weergave'","'Taal'"],
  ["  option('display','◐','Weergave','Rust, beweging en visuele voorkeuren')+",""],
  [" case 'display':\n  html=info('Presentatie en beweging','De huidige instellingen voor beeld, swipen en het verdwijnen van de sociale balk blijven behouden.')+\n   '<p class=\"meta\">Er is nog geen afzonderlijk profiel met weergavevoorkeuren actief.</p>';break;\n",""],
  ["'language','display','storage'","'language','storage'"]
 ];
 let result=source;
 for(const [before,after] of edits){
  if(result.split(before).length!==2)
   throw Error('DISPLAY_MENU_SOURCE_DRIFT');
  result=result.replace(before,after);
 }
 if(result.includes("option('display'")||result.includes("case 'display':")||
    !result.includes("option('language'")||!result.includes("option('storage'"))
   throw Error('DISPLAY_REMOVAL_SCOPE_DRIFT');
 return result;
}


// Owner-approved Free-menu cleanup (14 Nov 2026):
// Keep the ONE working Hulp / Ontdek TALERA website link unchanged.
// Hide unavailable social discovery, incoming shares, subscriptions and
// password recovery; remove duplicated privacy routes. Do not change the
// original account auth, sharing/revocation, backups, language, audio, UI
// gesture handlers, personal IndexedDB or any server permission.
export function keepOnlyFunctionalFreeMenu(source){
 if(typeof source!=='string')throw Error('FREE_MENU_SOURCE_MISSING');
 const required=[
  "option('people','○','Mijn mensen'",
  "option('shared','⌁','Met mij gedeeld'",
  "option('mine','▣','Door mij gedeeld'",
  "option('subscription','◇','Mijn abonnement'",
  "option('privacy','♢','Privacy en beveiliging'",
  "option('help','?','Hulp en over TALERA'",
  "option('storage','▤','Opslag en back-up'",
  "option('language','NL','Taal'",
  "data-action=",
  "data-form=",
  "option('forgot','◈','Wachtwoord herstellen'",
  "case 'help':",
  "case 'privacy':",
  "body.innerHTML=html+notice();body.scrollTop=0;",
  "https://talera-website.pages.dev/welkom/",
  "function setActiveAccount(account)"
 ];
 for(const fragment of required)if(!source.includes(fragment))
   throw Error('FREE_MENU_APPROVED_SOURCE_DRIFT:'+fragment.slice(0,43));
 const anchor="body.innerHTML=html+notice();body.scrollTop=0;";
 if(count(source,anchor)!==1)throw Error('FREE_MENU_RENDER_DRIFT');
 // Prune only the original currently visible options AFTER the original
 // renderer. This preserves every existing menu action, loader and history.
 // Disabled UI is not mislabeled as working; no 'success' from a fake save.
 const clean=String.raw`
function taleraCleanFreeMenu(){
  const active=state.view;
  const prune=view=>{
    for(const node of body.querySelectorAll('[data-view="'+view+'"]'))node.remove();
  };
  if(active==='hub'){
    prune('people');prune('shared');prune('subscription');
    for(const label of body.querySelectorAll('.section-label')){
      if(label.textContent.trim()==='Contacten en delen')label.textContent='Delen';
    }
  }else if(active==='account'){
    prune('privacy');prune('forgot');
  }else if(active==='login'){
    // Replace the old incomplete password view with real same-origin recovery.
    prune('forgot');
    const recoveryLink=document.createElement('a');
    recoveryLink.href='/wachtwoord-vergeten';
    recoveryLink.textContent='Wachtwoord vergeten?';
    recoveryLink.style.cssText='display:block;text-align:center;padding:12px;margin:12px auto;color:inherit;text-decoration:underline';
    const loginForm=body.querySelector('form[data-form="login"]')||body.querySelector('form');
    if(loginForm)loginForm.insertAdjacentElement('afterend',recoveryLink);
    else body.append(recoveryLink);
  }else if(active==='settings'){
    prune('privacy');
  }else if(active==='help'){
    // Remove only the duplicate Privacy-link. The working introduction
    // website must remain the same original href, DOM element and target.
    prune('privacy');
  }else if(active==='storage'){
    // Only this account's actual LOCAL library is counted; /api/memories is
    // the same browser list, not an extra cloud copy. Incoming social routes
    // are unfinished and do not belong on a local backup status screen.
    const n=storageState.local;
    const amount=n===null?(storageState.error?'Niet beschikbaar':'Controleren…'):
      n+' herinnering'+(n===1?'':'en');
    body.innerHTML=
      info('In deze app',amount)+
      '<p class="meta">Er wordt niet automatisch een back-up gemaakt.</p>'+
      (state.account?
        '<button class="primary" type="button" data-action="open-backup">Back-up maken of terugzetten</button>':
        '<button class="primary" type="button" data-view="login">Aanmelden voor back-up</button>')+
      (storageState.error?
        info('Opslag niet leesbaar',storageState.error)+
        '<button class="secondary" type="button" data-action="storage-refresh">Opnieuw controleren</button>':'')+
      notice();
  }else if(active==='privacy'&&state.account){
    // /api/discovery intentionally rejects writes. Never show a functional
    // save control until account discovery and permission checks exist.
    body.querySelector('form[data-form="privacy"]')?.remove();
    const first=body.querySelector('.info');
    if(first){
      const heading=first.querySelector('strong'),description=first.querySelector('p');
      if(heading)heading.textContent='Privacy in TALERA Free';
      if(description)description.textContent='Je account is niet vindbaar via TALERA-zoeken. Bestaande toegang tot gedeelde herinneringen kun je hieronder bekijken en intrekken.';
    }
    for(const label of body.querySelectorAll('.section-label')){
      if(label.textContent.trim()==='Tijdelijke toegang')
        label.textContent='Bestaande gedeelde toegang';
    }
  }
  // The original section helper would otherwise leave empty card outlines
  // and orphan headings (e.g. "Account en privacy" without real choices).
  for(const options of body.querySelectorAll('.options')){
    if(options.querySelector('button,a,input,textarea'))continue;
    const heading=options.previousElementSibling;
    if(heading?.classList.contains('section-label'))heading.remove();
    options.remove();
  }
}
`;
 const compiled=clean;
 const altered=source.replace(
   anchor,
   "body.innerHTML=html+notice();taleraCleanFreeMenu();body.scrollTop=0;"
 );
 // Insert the small view-specific hook next to the original render function;
 // no new menu controller or alternate screen is introduced.
 const render="function render(){";
 if(count(altered,render)!==1)throw Error('FREE_MENU_RENDER_ENTRY_DRIFT');
 let result=altered.replace(render,compiled+"\n"+render);
 // Avoid duplicate remote/local counts and a known unavailable incoming-share
 // API. The original auth and local IndexedDB checks stay unchanged.
 const loaderStart="   if(view==='storage'){";
 const loaderEnd="\n  if(view==='shared')";
 const i=result.indexOf(loaderStart),j=result.indexOf(loaderEnd,i+loaderStart.length);
 if(i<0||j<=i||result.indexOf(loaderStart,i+1)!==-1)
   throw Error('FREE_STORAGE_ORIGINAL_LOADER_DRIFT');
 const previous=result.slice(i,j);
 if(!previous.includes("api('/api/memories')")||
    !previous.includes("api('/api/shared-with-me')")||
    !previous.includes('window.TaleraMemories?.list?.()'))
   throw Error('FREE_STORAGE_BACKUP_LOCAL_DATA_DRIFT');
 const localOnly=`   if(view==='storage'){
     storageState.local=null;storageState.owned=null;storageState.received=null;
     storageState.error='';
     if(state.open&&state.view===view)render();
     try{
       const rows=await window.TaleraMemories?.list?.();
       if(!Array.isArray(rows))throw Error('LOCAL_STORAGE_UNAVAILABLE');
       storageState.local=rows.length;
     }catch(e){storageState.error='Probeer het opnieuw.';}
   }
`;
 result=result.slice(0,i)+localOnly+result.slice(j);
 if(!result.includes('https://talera-website.pages.dev/welkom/')||
    !result.includes("option('mine','▣','Door mij gedeeld'")||
    !result.includes("option('storage','▤','Opslag en back-up'")||
    !result.includes("option('language','NL','Taal'")||
    count(result,"function taleraCleanFreeMenu()")!==1||
    !result.includes("Back-up maken of terugzetten")||
    !result.includes("if(view==='storage')")||
    !result.includes("const rows=await window.TaleraMemories?.list?.()"))
   throw Error('FREE_MENU_FUNCTIONS_PRESERVATION_FAILED');
 return result;
}


// Optional inbox and contact-list reads must stop before a page is discarded.
// Preserve the existing account/epoch, same-origin and CSRF header checks;
// explicit acknowledgements, shares, media and account mutations are separate.
export function cancelDepartingInboxReads(source){
 const marker="async function taleraInboxRpc(account,epoch,path,input){\n if(!inboxCurrent(account,epoch))throw Error('ACCOUNT_CHANGED');\n const r=await fetch(path,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json','x-talera-expected-account':account},body:JSON.stringify(input)});\n const data=await r.json().catch(()=>null);\n if(!inboxCurrent(account,epoch)||!r.ok||!data?.ok)throw Error('INBOX_UNAVAILABLE');\n return data;\n}\n";
 const lifetime="let taleraInboxReadLifetime=new AbortController();\nconst stopTaleraInboxReads=()=>taleraInboxReadLifetime.abort();\nwindow.addEventListener('beforeunload',stopTaleraInboxReads,{capture:true});\nwindow.addEventListener('pagehide',stopTaleraInboxReads,{capture:true});\nwindow.addEventListener('pageshow',()=>{if(taleraInboxReadLifetime.signal.aborted)taleraInboxReadLifetime=new AbortController()});\nconst INBOX_READ_MS=15000,activeInboxReads=new Map();\nasync function taleraInboxRpc(account,epoch,path,input){\n const lifetime=taleraInboxReadLifetime.signal;\n if(lifetime.aborted)throw Error('INBOX_READ_CANCELLED');\n if(!inboxCurrent(account,epoch))throw Error('ACCOUNT_CHANGED');\n const body=JSON.stringify(input),key=JSON.stringify([account,epoch,path,body]);\n const previous=activeInboxReads.get(key);\n if(previous){\n  if(previous.lifetime!==lifetime)throw Error('INBOX_READ_CANCELLED');\n  return previous.task;\n }\n const entry={lifetime,task:null};activeInboxReads.set(key,entry);\n const controller=new AbortController(),signal=controller.signal;\n let timer=null,retire;\n const deadline=new Promise((_,reject)=>{\n  retire=()=>{\n   reject(Error(lifetime.aborted?'INBOX_READ_CANCELLED':'INBOX_READ_TIMEOUT'));\n   controller.abort();\n  };\n  lifetime.addEventListener('abort',retire,{once:true});\n  timer=setTimeout(retire,INBOX_READ_MS);\n });\n const native=(async()=>{\n  if(signal.aborted)throw Error('INBOX_READ_CANCELLED');\n  const r=await fetch(path,{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'content-type':'application/json','x-talera-expected-account':account},body});\n  const data=await r.json().catch(()=>null);\n  if(signal.aborted||lifetime.aborted)throw Error('INBOX_READ_CANCELLED');\n  if(!inboxCurrent(account,epoch)||!r.ok||!data?.ok)throw Error('INBOX_UNAVAILABLE');\n  return data;\n })();\n // Keep the native request registered until it actually settles, even if\n // its waiter was retired. Do not accumulate hung copies on view reopen.\n const release=()=>{if(activeInboxReads.get(key)===entry)activeInboxReads.delete(key)};\n native.then(release,release);\n entry.task=Promise.race([native,deadline]).finally(()=>{\n  clearTimeout(timer);lifetime.removeEventListener('abort',retire);\n });\n return entry.task;\n}\n";
 if(typeof source!=='string'||count(source,marker)!==1||source.includes(lifetime))
  throw Error('INBOX_READ_LIFETIME_SOURCE_DRIFT');
 const changed=source.replace(marker,()=>lifetime);
 if(count(changed,lifetime)!==1||changed.replace(lifetime,()=>marker)!==source)
  throw Error('INBOX_READ_LIFETIME_NOT_MINIMAL');
 return changed;
}

// A11: the existing verified menu, not a second inbox or account store.
// Keep the original account checks and click/receive workflow.
export function separateInboxLocalRead(source){
 const edits=[
 [
  "async function taleraInboxData(force=false){\n const account=state.account?.id,epoch=authEpoch;\n if(!account)return [];\n if(taleraInboxFlight?.account===account&&taleraInboxFlight.epoch===epoch)return taleraInboxFlight.promise;\n const flow={account,epoch};taleraInboxFlight=flow;\n flow.promise=(async()=>{\n  const local=await taleraInboxLocal(account,epoch,db=>db.list());\n  let pending=taleraInboxCache?.account===account&&taleraInboxCache.epoch===epoch?taleraInboxCache.items:[];\n  if(force||!taleraInboxCache||Date.now()-taleraInboxCache.at>=60000){\n   try{\n    const items=[];let after=null;\n    do{\n     const d=await taleraInboxRpc(account,epoch,'/api/internal-share',{action:'list',direction:'in',after});\n     items.push(...d.items);after=d.next;\n    }while(after);\n    pending=items;\n    if(inboxCurrent(account,epoch))taleraInboxCache={account,epoch,at:Date.now(),items};\n   }catch(e){if(!inboxCurrent(account,epoch))return []}\n  }\n  if(!inboxCurrent(account,epoch))return [];\n  const merged=new Map(pending.filter(x=>x.expiresAt>Date.now()).map(x=>[x.key,{...x,local:false}]));\n  for(const r of local)merged.set(r.key,{key:r.key,sender:r.sender,senderName:r.senderName,createdAt:r.createdAt,expiresAt:r.expiresAt,title:r.content.title,eventDate:r.content.eventDate,unread:r.unread,local:true});\n  return [...merged.values()].sort((a,b)=>b.createdAt-a.createdAt);\n })();\n try{return await flow.promise}finally{if(taleraInboxFlight===flow)taleraInboxFlight=null}\n}\n",
  "// One account-scoped flight; the local catalogue is available before\n// optional server locators or contact names, without a second DB scan.\nfunction taleraInboxMerge(local,pending){\n const merged=new Map(pending.filter(x=>x.expiresAt>Date.now()).map(x=>[x.key,{...x,local:false}]));\n for(const r of local)merged.set(r.key,r);\n return [...merged.values()].sort((a,b)=>b.createdAt-a.createdAt);\n}\nfunction taleraInboxFlow(force=false){\n const account=state.account?.id,epoch=authEpoch;\n if(!account)return {localReady:Promise.resolve([]),promise:Promise.resolve({items:[],complete:false})};\n if(taleraInboxFlight?.account===account&&taleraInboxFlight.epoch===epoch)return taleraInboxFlight;\n const flow={account,epoch};taleraInboxFlight=flow;\n flow.localReady=taleraInboxLocal(account,epoch,db=>db.list()).then(rows=>\n  inboxCurrent(account,epoch)?taleraInboxMerge(rows.map(r=>({key:r.key,sender:r.sender,senderName:r.senderName,createdAt:r.createdAt,expiresAt:r.expiresAt,title:r.content.title,eventDate:r.content.eventDate,unread:r.unread,local:true})),[]):[]);\n flow.promise=(async()=>{\n  const local=await flow.localReady;\n  if(!inboxCurrent(account,epoch))return {items:[],complete:false};\n  const cache=taleraInboxCache?.account===account&&taleraInboxCache.epoch===epoch?taleraInboxCache:null;\n  let pending=cache?.items||[],complete=!!cache&&Date.now()-cache.at<60000;\n  if(force||!complete){\n   complete=false;\n   try{\n    const items=[];let after=null;\n    do{\n     const d=await taleraInboxRpc(account,epoch,'/api/internal-share',{action:'list',direction:'in',after});\n     items.push(...d.items);after=d.next;\n    }while(after);\n    if(!inboxCurrent(account,epoch))return {items:[],complete:false};\n    pending=items;complete=true;\n    taleraInboxCache={account,epoch,at:Date.now(),items};\n   }catch(e){if(!inboxCurrent(account,epoch))return {items:[],complete:false}}\n  }\n  if(!inboxCurrent(account,epoch))return {items:[],complete:false};\n  return {items:taleraInboxMerge(local,pending),complete};\n })().finally(()=>{if(taleraInboxFlight===flow)taleraInboxFlight=null});\n return flow;\n}\nasync function taleraInboxData(force=false){return (await taleraInboxFlow(force).promise).items}\n"
 ],
 [
  " const refresh=async()=>{\n  try{\n   const [items,names]=await Promise.all([taleraInboxData(true),taleraInboxNames(account,epoch)]);\n   if(!current())return;\n   status.textContent=items.length?'':inboxText('inboxEmpty');list.replaceChildren();",
  " let items=[],names=new Map(),loadState='loading',labels=new Map(),dirty=false;\n const draw=()=>{\n   if(!current())return;\n   if(v.busy){dirty=true;return}\n   dirty=false;\n   status.textContent=loadState==='complete'?(items.length?'':inboxText('inboxEmpty')):\n    loadState==='loading'?inboxText('loading'):loadState==='local-error'?t('menu.api.localReadError'):t('menu.storage.checkError1');\n   list.replaceChildren();labels=new Map();"
 ],
 [
  "    heading.append(label);\n    if(unread)",
  "    labels.set(sender,{label,fallback:entries.find(x=>x.senderName)?.senderName||inboxText('unknownSender')});\n    heading.append(label);\n    if(unread)"
 ],
 [
  "      status.textContent=inboxText('receiveProgress');\n      try{",
  "      status.textContent=inboxText('receiveProgress');\n      let failed=false;\n      try{"
 ],
 [
  "{...entry,senderName:name},{store:db,...taleraReceive.receivedTransport",
  "{...entry,senderName:names.get(sender)||name},{store:db,...taleraReceive.receivedTransport"
 ],
 [
  "      }catch(e){if(current()){status.textContent=inboxText('receiveError');root.querySelectorAll('button').forEach(el=>el.disabled=false)}}\n      finally{v.busy=false}",
  "      }catch(e){failed=true}\n      finally{\n       v.busy=false;\n       if(failed&&current()){\n        if(dirty)draw();\n        status.textContent=inboxText('receiveError');root.querySelectorAll('button').forEach(el=>el.disabled=false);\n       }\n      }"
 ],
 [
  "  }catch(e){if(current())status.textContent=inboxText('receiveError')}\n };\n void refresh();",
  " };\n const flow=taleraInboxFlow(true);\n // Names can improve the existing headings, but never block local or remote\n // rows or replace the active receive status.\n void taleraInboxNames(account,epoch).then(next=>{\n  if(!current())return;\n  names=next;\n  for(const [sender,{label,fallback}] of labels)label.textContent=names.get(sender)||fallback;\n }).catch(()=>{});\n void flow.localReady.then(local=>{\n  if(!current()||loadState!=='loading')return;\n  items=local;draw();\n }).catch(()=>{});\n void flow.promise.then(result=>{\n  if(!current())return;\n  items=result.items;loadState=result.complete?'complete':'remote-error';draw();\n }).catch(()=>{\n  if(!current())return;\n  loadState='local-error';draw();\n });"
 ]
];
 let changed=source;
 for(const [before,after] of edits){
  if(typeof changed!=='string'||count(changed,before)!==1||changed.includes(after))
    throw Error('INBOX_LOCAL_READ_SOURCE_DRIFT');
  changed=changed.replace(before,()=>after);
 }
 let original=changed;
 for(const [before,after] of edits.slice().reverse()){
  if(count(original,after)!==1)throw Error('INBOX_LOCAL_READ_NOT_MINIMAL');
  original=original.replace(after,()=>before);
 }
 if(original!==source)throw Error('INBOX_LOCAL_READ_NOT_MINIMAL');
 return changed;
}
