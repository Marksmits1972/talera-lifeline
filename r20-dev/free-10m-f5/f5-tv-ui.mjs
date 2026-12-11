import {openTvPresentationReceiver,openTvPresentationController} from './f5-tv-session.mjs';
import {drawTvPairingQR,readTvPairingPayload} from './f5-transfer-qr.mjs';
import {pairingScanner} from './f5-transfer-scan.mjs';

import {languageCatalog} from './f5-language-catalog.mjs';
const labels=()=>{
 const language=(window.TaleraI18n?.language||navigator.language||'en').slice(0,2);
 const pack=languageCatalog[language]||languageCatalog.en;
 return (key,params={})=>{
  const master=languageCatalog.nl[key];
  if(typeof master!=='string')throw Error('TALERA_MISSING_LANGUAGE_KEY: '+key);
  if(!master.trim())return '';
  const value=pack[key]??languageCatalog.en[key];
  if(typeof value!=='string')throw Error('TALERA_MISSING_LANGUAGE_KEY: '+key);
  return value.replace(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g,(whole,name)=>Object.hasOwn(params,name)?String(params[name]):whole);
 };
};
const el=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a};
const button=(text,action)=>{const b=el('button',text);b.type='button';b.addEventListener('click',action);return b};
const by=id=>document.getElementById(id);
function receiverUi(){
 const t=labels(),status=by('talera-tv-status'),canvas=by('talera-tv-qr'),code=by('talera-tv-code'),confirm=by('talera-tv-confirm'),start=by('talera-tv-start'),stop=by('talera-tv-stop'),stage=by('talera-tv-stage'),wait=by('talera-tv-wait');
 let session=null,library=null,frame=null,epoch=0,confirmation=null,paused=[],photoTimer=null,photoNotice=null;
 // The receiver retains one native output per motor across projection frames.
 const audioIds=['talera-f5-present-audio','talera-f5-narrator-audio'];
 const audioByMotor=new Map();
 function ensureAudible(id){
  if(!audioByMotor.has(id)){
   const audio=el('audio');audio.id=id;audio.preload='auto';audio.playsInline=true;
   audio.style.cssText='position:fixed;width:1px;height:1px;opacity:0;pointer-events:none';
   document.body.appendChild(audio);
   audioByMotor.set(id,audio);
  }
  return audioByMotor.get(id);
 }
 function clearAudioOutput(audible){
  // Do not rely on currentSrc becoming empty in every browser after load().
  // Revoke the exact old Blob URLs before dropping the native resource.
  const urls=new Set([audible.getAttribute('src'),audible.currentSrc]);
  audible.onplay=audible.onpause=audible.onended=audible.ontimeupdate=audible.onloadedmetadata=
   audible.onplaying=audible.onseeking=audible.onseeked=audible.onerror=null;
  audible.pause();audible.removeAttribute('src');audible.load();
  for(const url of urls)if(typeof url==='string'&&url.startsWith('blob:'))URL.revokeObjectURL(url);
 }
 const clearAudible=()=>{for(const audio of audioByMotor.values())clearAudioOutput(audio)};
 const stopPhotoWatch=()=>{clearInterval(photoTimer);photoTimer=null;photoNotice?.remove();photoNotice=null};
 const clearFrame=()=>{paused=[];stopPhotoWatch();const previous=frame;frame=null;clearAudible();
  try{previous?.contentWindow?.__taleraTvReleaseDisplayUrls?.()}catch{}
  previous?.remove();stage.hidden=true;wait.hidden=false};
 const retireAudible=()=>{for(const audio of audioByMotor.values())audio.remove();audioByMotor.clear()};
 // A short zero-amplitude PCM WAV allows the actual receiver confirmation
 // click to request playback of this element, without user data or sound.
 function primeAudible(audible){
  const samples=800,buf=new ArrayBuffer(44+samples*2),view=new DataView(buf);
  const ascii=(at,value)=>{for(let i=0;i<value.length;i++)view.setUint8(at+i,value.charCodeAt(i))};
  ascii(0,'RIFF');view.setUint32(4,buf.byteLength-8,true);ascii(8,'WAVE');ascii(12,'fmt ');
  view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
  view.setUint32(24,8000,true);view.setUint32(28,16000,true);view.setUint16(32,2,true);view.setUint16(34,16,true);
  ascii(36,'data');view.setUint32(40,samples*2,true);
  const url=URL.createObjectURL(new Blob([buf],{type:'audio/wav'}));
  audible.src=url;audible.muted=false;audible.defaultMuted=false;audible.volume=1;
  let play;try{play=Promise.resolve(audible.play())}catch(error){play=Promise.reject(error)}
  let timer;
  // Always allow the approved pairing to continue if this device refuses
  // priming; the unchanged existing media-surface gesture recovery can act.
  return {url,done:Promise.race([play,new Promise(resolve=>{timer=setTimeout(resolve,1500)})]).catch(()=>{}).finally(()=>clearTimeout(timer))};
 }
 const reset=(message=t('tv.receiver.waitStatus'))=>{library=null;confirmation=null;clearFrame();retireAudible();canvas.hidden=code.hidden=confirm.hidden=stop.hidden=true;start.hidden=false;status.textContent=message};
 // Only this one currently attached presentation iframe gets the active
 // read-only projection. A standalone visit has no authorized library.
 Object.defineProperty(window,'__taleraTvTakeLibrary',{value:caller=>session?.approved&&frame?.contentWindow===caller&&library?library:null});
 Object.defineProperty(window,'__taleraTvTakeAudible',{value:(caller,id)=>session?.approved&&frame?.contentWindow===caller&&library?(audioByMotor.get(id)??null):null});
 // For an ordinary photo memory, distinguish receipt, receiver startup,
 // native image decode and visible layout. Do not equate an open iframe
 // with a picture. No private data is logged or sent; there is no new route.
 function photoReadiness(presentation,id){
  try{
   const w=presentation.contentWindow,d=presentation.contentDocument;
   if(w?.__taleraTvFrameAuthorized!==true)return 16;
   const m=w.__taleraTimelineRuntime?.currentMemory?.();
   if(m?.storyId!==id){
    const state=w.__taleraTvPictureState?.();
    return state==='receiving'?18:state==='missing'||state==='failed'?19:17;
   }
   const images=d?.getElementById('photoStage')?.querySelectorAll('img')||[];
   const current=m.image;
   if(typeof current==='string'&&current.startsWith('blob:')){
    for(const image of images){
     if(image.src!==current||!image.complete||!image.naturalWidth||!image.naturalHeight)continue;
     const box=image.getBoundingClientRect();if(box.width<=0||box.height<=0)continue;
     let visible=true;
     for(let node=image;node;node=node.parentElement){
      const style=w.getComputedStyle(node);
      if(style.display==='none'||style.visibility!=='visible'||Number(style.opacity)===0){visible=false;break}
     }
     if(visible)return 0;
    }
   }
   const state=w.__taleraTvPictureState?.();
   return state==='missing'||state==='failed'?19:state==='received'?20:18;
  }catch{return 16}
 }
 function watchFirstPhoto(presentation,row){
  if(!row?.items?.length||!row.items.every(item=>item.kind==='photo'))return;
  const started=Date.now();
  photoTimer=setInterval(()=>{
   if(frame!==presentation||!session?.approved){stopPhotoWatch();return}
   const problem=photoReadiness(presentation,row.id);
   if(!problem){stopPhotoWatch();return}
   if(Date.now()-started<12000)return;
   if(!photoNotice){
    photoNotice=el('p');photoNotice.setAttribute('role','status');photoNotice.id='talera-tv-photo-status';
    photoNotice.style.cssText='position:fixed;z-index:2;left:8%;right:8%;bottom:64px;margin:0;padding:16px;background:#102d49;color:white;border-radius:12px;text-align:center;pointer-events:none';
    stage.append(photoNotice);
   }
   photoNotice.textContent=t(({16:'tv.receiver.presentationNotOpen',17:'tv.receiver.memoryNotOpen',18:'tv.receiver.photoNotReceived',19:'tv.receiver.photoCannotOpen',20:'tv.receiver.photoNotVisible'})[problem])+' (TV-'+(problem-15)+')';
  },500);
 }
 const render=row=>{
  clearFrame();if(!library||!session?.approved)return;
  frame=el('iframe');frame.title='TALERA';frame.allow='autoplay';
  frame.src='/tv/present';stage.append(frame);stage.hidden=false;wait.hidden=true;stop.hidden=false;
  watchFirstPhoto(frame,row);
 };
 function command(name){
  try{
   const w=frame?.contentWindow,d=frame?.contentDocument,m=w?.__taleraTimelineRuntime?.currentMemory?.();
   if(!w||!d||!m||m._photoLoading)return;
   const narrated=m._zeroItems?.some(x=>x.kind==='audio');
   if(name==='next-frame'||name==='previous-frame'){
    if(narrated||!m.photos?.length)return;const delta=name==='next-frame'?1:-1;
    w.__taleraTvOrdinaryControl?.select(m.id,(m._photoIndex||0)+delta);return;
   }
   if(name==='pause'){
    if(!narrated&&m._zeroFrames?.[m._photoIndex||0]?.kind==='photo'){
     const gesture=w.__taleraOrdinaryPhotoGesture;if(gesture?.begin(m.id)){gesture.pause(m.id);gesture.end(m.id)}
    }
    paused=[...d.querySelectorAll('audio,video'),audioByMotor.get(audioIds[narrated?1:0])].filter(v=>v&&!v.paused&&!v.ended);
    for(const media of paused)media.pause();
   }else if(name==='resume'){
    if(!narrated&&m._zeroFrames?.[m._photoIndex||0]?.kind==='photo')w.__taleraTvOrdinaryControl?.resume(m.id);
    for(const media of paused)if(media.isConnected)void media.play().catch(()=>{});paused=[];
   }
  }catch{}
 }
 const disconnect=()=>{epoch++;const old=session;session=null;old?.close();reset()};
 start.textContent=t('tv.receiver.connectButton');confirm.textContent=t('tv.receiver.confirmButton');stop.textContent=t('tv.receiver.stopButton');status.textContent=t('tv.receiver.waitStatus');
 start.addEventListener('click',async()=>{
  disconnect();const run=epoch;start.hidden=true;status.textContent=t('tv.receiver.connectingStatus');stop.hidden=false;
  try{
   const next=await openTvPresentationReceiver({
    onInvitation:x=>{if(run!==epoch){x.close();return}drawTvPairingQR(canvas,x.claim);canvas.hidden=false;status.textContent=t('tv.receiver.waitStatus')},
    onVerification:(value,approve)=>{if(run!==epoch)return;canvas.hidden=true;code.textContent=value;code.hidden=confirm.hidden=false;status.textContent=t('tv.receiver.verificationStatus');confirmation=approve},
    onReady:lib=>{if(run!==epoch)return;library=lib;canvas.hidden=code.hidden=confirm.hidden=true;status.textContent=t('tv.receiver.connectedStatus')},
    onSelection:row=>{if(run===epoch)render(row)},onClear:()=>{if(run===epoch)clearFrame()},
    onCommand:name=>{if(run===epoch)command(name)},
    onClosed:()=>{if(run===epoch){session=null;reset(t('tv.receiver.connectionError'))}}
   });
   if(run!==epoch)next.close();else session=next;
  }catch{if(run===epoch)reset(t('tv.receiver.connectionError'))}
 });
 confirm.addEventListener('click',()=>{
  if(!confirmation)return;
  const approve=confirmation,run=epoch,expected=session;confirmation=null;confirm.hidden=true;
  let primes;try{primes=audioIds.map(id=>primeAudible(ensureAudible(id)))}catch{clearAudible();approve();return} // play() executes synchronously inside the genuine click.
  void Promise.all(primes.map(prime=>prime.done)).then(()=>{
   if(run===epoch&&session===expected){clearAudible();approve()}
  }).finally(()=>{for(const prime of primes)URL.revokeObjectURL(prime.url)});
 });
 stop.addEventListener('click',disconnect);window.addEventListener('pagehide',disconnect);
 window.addEventListener('pageshow',event=>{if(event.persisted)disconnect()});
}
function controllerUi(){
 const state=()=>window.__taleraMoreMenu?.state?.();
 const account=()=>state()?.accountId;
 let session=null,scanner=null,overlay=null,bar=null,timer=null,epoch=0,owner=null,lastId=null,autoPaused=false;
 const selected=()=>{const rt=window.__taleraTimelineRuntime;if(!rt||rt.isMoving?.())return null;const m=rt.currentMemory?.();return m?._taleraLocal&&!m._taleraReceived&&typeof m.storyId==='string'?m.storyId:null};
 function disconnect(){
  epoch++;scanner?.stop();scanner=null;clearInterval(timer);timer=null;
  const old=session;session=null;old?.close();overlay?.remove();bar?.remove();overlay=bar=null;owner=null;lastId=null;
  if(autoPaused){autoPaused=false;window.__taleraFreePauseForShare?.(false)}
 }
 const current=()=>Boolean(owner&&account()===owner);
 const sync=()=>{
  if(!current()){disconnect();return}
  if(!session?.approved)return;
  const id=selected();if(id===lastId)return;lastId=id;
  const run=epoch;
  void (id?session.select(id):session.clear()).catch(()=>{if(run===epoch)disconnect()});
 };
 const send=name=>{try{void session?.command(name).catch(()=>{})}catch{}};
 const showBar=()=>{
  const t=labels();overlay?.remove();overlay=null;bar=el('div');bar.id='talera-tv-controller-bar';
  bar.style.cssText='position:fixed;z-index:2147482000;left:8px;right:8px;top:calc(env(safe-area-inset-top,0px) + 10px);display:flex;flex-wrap:wrap;gap:6px;justify-content:center;padding:8px;background:#102d49;color:white;border-radius:12px';
  for(const [label,name] of [[t('tv.controller.previousButton'),'previous-frame'],[t('tv.controller.nextButton'),'next-frame'],[t('tv.controller.pauseButton'),'pause'],[t('tv.controller.resumeButton'),'resume']])bar.append(button(label,()=>send(name)));
  bar.append(button(t('tv.controller.stopButton'),disconnect));document.body.append(bar);
 };
 function open(){
  disconnect();owner=account();if(!owner||!window.TaleraLibrary)return;
  const t=labels(),run=epoch;
  overlay=el('section');overlay.id='talera-tv-controller';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');
  overlay.style.cssText='position:fixed;inset:0;z-index:2147482001;background:#102d49ed;color:white;display:grid;place-items:center;padding:16px';
  const panel=el('div');panel.style.cssText='width:min(100%,420px);text-align:center;max-height:90vh;overflow:auto';
  const heading=el('h2',t('tv.controller.heading')),hint=el('p',t('tv.controller.instructions')),address=el('p','talera.app/tv'),status=el('p',''),video=el('video');
  status.setAttribute('role','status');video.hidden=true;video.playsInline=true;video.muted=true;video.style.cssText='width:100%;max-height:45vh;object-fit:contain';
  const approve=button(t('tv.controller.confirmButton'),()=>{});approve.hidden=true;
  const scan=button(t('tv.controller.scanButton'),()=>scanner.start());
  scanner=pairingScanner({video,readCode:readTvPairingPayload,translate:()=>t('tv.controller.scanError'),report:message=>status.textContent=message,
   onCode:async qr=>{
    if(run!==epoch)return;scan.hidden=true;status.textContent=t('tv.controller.connectingStatus');
    try{
     const next=await openTvPresentationController(qr,{library:window.TaleraLibrary,isCurrent:current,
      onVerification:(value,confirm)=>{if(run!==epoch)return;status.textContent=t('tv.controller.verificationStatus',{code:value});approve.hidden=false;approve.onclick=()=>{approve.hidden=true;confirm()}},
      onReady:()=>{if(run!==epoch||!current())return;autoPaused=true;window.__taleraFreePauseForShare?.(true);showBar();timer=setInterval(sync,200);sync()},
      onClosed:()=>{if(run===epoch)disconnect()}
     });
     if(run!==epoch)next.close();else session=next;
    }catch{if(run===epoch){status.textContent=t('tv.controller.connectionError');scan.hidden=false}}
   }
  });
  panel.append(heading,hint,address,status,video,scan,approve,button(t('tv.controller.closeButton'),disconnect));overlay.append(panel);document.body.append(overlay);
 }
 window.__taleraTvMenuText=()=>labels()('tv.controller.menuHeading');
 window.__taleraTvControllerOpen=open;
 document.dispatchEvent(new Event('talera:tv-controller-ready'));
 window.addEventListener('pagehide',disconnect);
 window.addEventListener('pageshow',event=>{if(event.persisted)disconnect()});
 document.addEventListener('talera:auth-ready',()=>{if(owner&&!current())disconnect()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&owner)disconnect()});
}
if(location.pathname==='/tv')receiverUi();
else if(location.pathname==='/present')controllerUi();

