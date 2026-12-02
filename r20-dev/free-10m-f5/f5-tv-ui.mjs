import {openTvPresentationReceiver,openTvPresentationController} from './f5-tv-session.mjs';
import {drawTvPairingQR,readTvPairingPayload} from './f5-transfer-qr.mjs';
import {pairingScanner} from './f5-transfer-scan.mjs';

const words={
 nl:['Presenteren op TV','Open op je televisie','Scan de QR-code','Vergelijk de code op beide schermen en bevestig','Verbinden','Verbonden. Kies een herinnering op je telefoon.','Stoppen','Opnieuw proberen','Geen verbinding. Controleer of beide apparaten op dezelfde wifi zitten.','Bevestigen','Vorige foto','Volgende foto','Pauzeren','Hervatten','Sluiten','Open TALERA op je telefoon'],
 en:['Present on TV','Open on your television','Scan the QR code','Compare the code on both screens and confirm','Connect','Connected. Choose a memory on your phone.','Stop','Try again','Connection unavailable. Check that both devices use the same Wi-Fi.','Confirm','Previous photo','Next photo','Pause','Resume','Close','Open TALERA on your phone'],
 de:['Auf dem TV präsentieren','Auf dem Fernseher öffnen','QR-Code scannen','Code auf beiden Bildschirmen vergleichen und bestätigen','Verbinden','Verbunden. Wähle eine Erinnerung auf dem Telefon.','Beenden','Erneut versuchen','Keine Verbindung. Prüfe, ob beide Geräte im selben WLAN sind.','Bestätigen','Vorheriges Foto','Nächstes Foto','Pause','Fortsetzen','Schließen','TALERA auf dem Telefon öffnen'],
 fr:['Présenter sur la TV','Ouvrir sur le téléviseur','Scanner le QR code','Comparer le code sur les deux écrans et confirmer','Connecter','Connecté. Choisis un souvenir sur le téléphone.','Arrêter','Réessayer','Connexion indisponible. Vérifie que les deux appareils utilisent le même Wi-Fi.','Confirmer','Photo précédente','Photo suivante','Pause','Reprendre','Fermer','Ouvrir TALERA sur le téléphone'],
 es:['Presentar en TV','Abrir en el televisor','Escanear el código QR','Compara el código en ambas pantallas y confirma','Conectar','Conectado. Elige un recuerdo en el teléfono.','Detener','Reintentar','No hay conexión. Comprueba que ambos dispositivos usan la misma red wifi.','Confirmar','Foto anterior','Foto siguiente','Pausar','Reanudar','Cerrar','Abre TALERA en el teléfono']
};
const labels=()=>words[(window.TaleraI18n?.language||navigator.language||'en').slice(0,2)]||words.en;
const el=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a};
const button=(text,action)=>{const b=el('button',text);b.type='button';b.addEventListener('click',action);return b};
const by=id=>document.getElementById(id);
function receiverUi(){
 const t=labels(),status=by('talera-tv-status'),canvas=by('talera-tv-qr'),code=by('talera-tv-code'),confirm=by('talera-tv-confirm'),start=by('talera-tv-start'),stop=by('talera-tv-stop'),stage=by('talera-tv-stage'),wait=by('talera-tv-wait');
 let session=null,library=null,frame=null,epoch=0,confirmation=null,paused=[];
 // WebKit grants audible playback per native media element. Keep the one
 // existing shared output in this receiver document for the whole approved
 // session, even though each private projection frame is replaced.
 let audible=null;
 function ensureAudible(){
  if(!audible){
   audible=el('audio');audible.id='talera-f5-shared-audio';audible.preload='auto';audible.playsInline=true;
   audible.style.cssText='position:fixed;width:1px;height:1px;opacity:0;pointer-events:none';
   document.body.appendChild(audible);
  }
  return audible;
 }
 const clearAudible=()=>{
  if(!audible)return;
  // Do not rely on currentSrc becoming empty in every browser after load().
  // Revoke the exact old Blob URLs before dropping the native resource.
  const urls=new Set([audible.getAttribute('src'),audible.currentSrc]);
  audible.onplay=audible.onpause=audible.onended=audible.ontimeupdate=audible.onloadedmetadata=
   audible.onplaying=audible.onseeking=audible.onseeked=audible.onerror=null;
  audible.pause();audible.removeAttribute('src');audible.load();
  for(const url of urls)if(typeof url==='string'&&url.startsWith('blob:'))URL.revokeObjectURL(url);
 };
 const clearFrame=()=>{paused=[];const previous=frame;frame=null;clearAudible();previous?.remove();stage.hidden=true;wait.hidden=false};
 const retireAudible=()=>{const previous=audible;audible=null;previous?.remove()};
 // A short zero-amplitude PCM WAV allows the actual receiver confirmation
 // click to request playback of this element, without user data or sound.
 function primeAudible(){
  ensureAudible();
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
 const reset=(message=t[15])=>{library=null;confirmation=null;clearFrame();retireAudible();canvas.hidden=code.hidden=confirm.hidden=stop.hidden=true;start.hidden=false;status.textContent=message};
 // Only this one currently attached presentation iframe gets the active
 // read-only projection. A standalone visit has no authorized library.
 Object.defineProperty(window,'__taleraTvTakeLibrary',{value:caller=>session?.approved&&frame?.contentWindow===caller&&library?library:null});
 Object.defineProperty(window,'__taleraTvTakeAudible',{value:caller=>session?.approved&&frame?.contentWindow===caller&&library?audible:null});
 const render=()=>{
  clearFrame();if(!library||!session?.approved)return;
  frame=el('iframe');frame.title='TALERA';frame.allow='autoplay';
  frame.src='/tv/present';stage.append(frame);stage.hidden=false;wait.hidden=true;stop.hidden=false;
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
    paused=[...d.querySelectorAll('audio,video'),audible].filter(v=>v&&!v.paused&&!v.ended);
    for(const media of paused)media.pause();
   }else if(name==='resume'){
    if(!narrated&&m._zeroFrames?.[m._photoIndex||0]?.kind==='photo')w.__taleraTvOrdinaryControl?.resume(m.id);
    for(const media of paused)if(media.isConnected)void media.play().catch(()=>{});paused=[];
   }
  }catch{}
 }
 const disconnect=()=>{epoch++;const old=session;session=null;old?.close();reset()};
 start.textContent=t[4];confirm.textContent=t[9];stop.textContent=t[6];status.textContent=t[15];
 start.addEventListener('click',async()=>{
  disconnect();const run=epoch;start.hidden=true;status.textContent=t[4]+'…';stop.hidden=false;
  try{
   const next=await openTvPresentationReceiver({
    onInvitation:x=>{if(run!==epoch){x.close();return}drawTvPairingQR(canvas,x.claim);canvas.hidden=false;status.textContent=t[15]},
    onVerification:(value,approve)=>{if(run!==epoch)return;canvas.hidden=true;code.textContent=value;code.hidden=confirm.hidden=false;status.textContent=t[3];confirmation=approve},
    onReady:lib=>{if(run!==epoch)return;library=lib;canvas.hidden=code.hidden=confirm.hidden=true;status.textContent=t[5]},
    onSelection:()=>{if(run===epoch)render()},onClear:()=>{if(run===epoch)clearFrame()},
    onCommand:name=>{if(run===epoch)command(name)},
    onClosed:()=>{if(run===epoch){session=null;reset(t[8])}}
   });
   if(run!==epoch)next.close();else session=next;
  }catch{if(run===epoch)reset(t[8])}
 });
 confirm.addEventListener('click',()=>{
  if(!confirmation)return;
  const approve=confirmation,run=epoch,expected=session;confirmation=null;confirm.hidden=true;
  let prime;try{prime=primeAudible()}catch{approve();return} // play() executes synchronously inside the genuine click.
  void prime.done.then(()=>{
   if(run===epoch&&session===expected){clearAudible();approve()}
  }).finally(()=>URL.revokeObjectURL(prime.url));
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
  for(const [label,name] of [[t[10],'previous-frame'],[t[11],'next-frame'],[t[12],'pause'],[t[13],'resume']])bar.append(button(label,()=>send(name)));
  bar.append(button(t[6],disconnect));document.body.append(bar);
 };
 function open(){
  disconnect();owner=account();if(!owner||!window.TaleraLibrary)return;
  const t=labels(),run=epoch;
  overlay=el('section');overlay.id='talera-tv-controller';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');
  overlay.style.cssText='position:fixed;inset:0;z-index:2147482001;background:#102d49ed;color:white;display:grid;place-items:center;padding:16px';
  const panel=el('div');panel.style.cssText='width:min(100%,420px);text-align:center;max-height:90vh;overflow:auto';
  const heading=el('h2',t[0]),hint=el('p',t[1]),address=el('p','talera.app/tv'),status=el('p',''),video=el('video');
  status.setAttribute('role','status');video.hidden=true;video.playsInline=true;video.muted=true;video.style.cssText='width:100%;max-height:45vh;object-fit:contain';
  const approve=button(t[9],()=>{});approve.hidden=true;
  const scan=button(t[2],()=>scanner.start());
  scanner=pairingScanner({video,readCode:readTvPairingPayload,translate:()=>t[8],report:message=>status.textContent=message,
   onCode:async qr=>{
    if(run!==epoch)return;scan.hidden=true;status.textContent=t[4]+'…';
    try{
     const next=await openTvPresentationController(qr,{library:window.TaleraLibrary,isCurrent:current,
      onVerification:(value,confirm)=>{if(run!==epoch)return;status.textContent=t[3]+' — '+value;approve.hidden=false;approve.onclick=()=>{approve.hidden=true;confirm()}},
      onReady:()=>{if(run!==epoch||!current())return;autoPaused=true;window.__taleraFreePauseForShare?.(true);showBar();timer=setInterval(sync,200);sync()},
      onClosed:()=>{if(run===epoch)disconnect()}
     });
     if(run!==epoch)next.close();else session=next;
    }catch{if(run===epoch){status.textContent=t[8];scan.hidden=false}}
   }
  });
  panel.append(heading,hint,address,status,video,scan,approve,button(t[14],disconnect));overlay.append(panel);document.body.append(overlay);
 }
 window.__taleraTvMenuText=()=>labels()[0];
 window.__taleraTvControllerOpen=open;
 document.dispatchEvent(new Event('talera:tv-controller-ready'));
 window.addEventListener('pagehide',disconnect);
 window.addEventListener('pageshow',event=>{if(event.persisted)disconnect()});
 document.addEventListener('talera:auth-ready',()=>{if(owner&&!current())disconnect()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&owner)disconnect()});
}
if(location.pathname==='/tv')receiverUi();
else if(location.pathname==='/present')controllerUi();

