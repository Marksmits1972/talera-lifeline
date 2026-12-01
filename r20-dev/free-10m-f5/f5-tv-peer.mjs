// The same direct transport primitives as device transfer; never the archive/import
// protocol. UI must compare the displayed transcript code before approving.
import {newDirectPeer,gather,pairingVerificationCode} from './f5-transfer-transport.mjs';
import {createTvInvitation,parseTvInvitation,tvLocator,validTvSDP,TV_PAIR_TTL_MS} from './f5-tv-pairing.mjs';
const LABEL='talera-tv-v1',HELLO='tv-approved-v1',PING='tv-ping-v1',MAX_WAIT=30000;
const fail=()=>Error('TV_CONNECTION_UNAVAILABLE');
async function signal(locator,command,signal){
 const r=await fetch('/api/tv-pairing',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json'},body:JSON.stringify({locator,command}),signal});
 if(!r.ok)throw fail();const x=await r.json();if(!x.ok)throw fail();return x;
}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
function session({role,peer,signalRequest,locator,receiver=null,onClosed=()=>{},onReady=()=>{},onMessage=()=>{}}){
 let channel=null,closed=false,localApproved=false,remoteApproved=false,announced=false,ready=false,code=null,deadlineTimer=null,disconnectTimer=null,heartbeat=null,lastSeen=0;
 let aborter=new AbortController();
 const close=(notify=true)=>{
  if(closed)return;closed=true;ready=false;clearTimeout(deadlineTimer);clearTimeout(disconnectTimer);clearInterval(heartbeat);aborter.abort();
  if(notify&&!announced&&locator){const command=role==='tv'?{action:'close',receiver}:{action:'cancel'};void signalRequest(locator,command).catch(()=>{})}
  if(channel){channel.onopen=channel.onclose=channel.onerror=channel.onmessage=null;channel.close()}
  peer.onconnectionstatechange=peer.oniceconnectionstatechange=peer.ondatachannel=null;peer.close();onClosed();
 };
 function update(){
  if(closed||!channel||channel.readyState!=='open'||!code)return;
  if(localApproved&&!announced){announced=true;channel.send(HELLO)}
  if(localApproved&&remoteApproved&&!ready){ready=true;clearTimeout(deadlineTimer);lastSeen=Date.now();
   heartbeat=setInterval(()=>{
    if(closed)return;
    if(Date.now()-lastSeen>15000){close(false);return}
    try{if(channel.bufferedAmount<512*1024)channel.send(PING)}catch{close(false)}
   },3000);
   onReady()}
 }
 function attach(next){
  if(closed||channel||next.label!==LABEL||!next.ordered||next.maxRetransmits!==null||next.maxPacketLifeTime!==null){next.close();close();return}
  channel=next;channel.binaryType='arraybuffer';
  channel.onopen=update;channel.onclose=channel.onerror=()=>close(false);
  channel.onmessage=event=>{
   if(closed)return;
   if(event.data===HELLO){if(!remoteApproved){remoteApproved=true;update()}return}
   // A malicious or premature frame must not reach the presentation adapter.
   if(!ready){close();return}
   lastSeen=Date.now();if(event.data===PING)return;
   onMessage(event.data);
  };
  update();
 }
 const state=()=>{
  const values=[peer.connectionState,peer.iceConnectionState];
  if(values.some(x=>x==='failed'||x==='closed')){close();return}
  if(values.includes('disconnected')){
   if(!disconnectTimer)disconnectTimer=setTimeout(()=>close(),5000);
  }else{clearTimeout(disconnectTimer);disconnectTimer=null}
 };
 peer.onconnectionstatechange=peer.oniceconnectionstatechange=state;
 deadlineTimer=setTimeout(()=>close(),TV_PAIR_TTL_MS+MAX_WAIT);
 return {
  attach,close,get closed(){return closed},get approved(){return ready},get verificationCode(){return code},get abortSignal(){return aborter.signal},
  setCode(value){if(closed)throw fail();code=value;update()},
  confirm(){if(closed||!code)throw fail();localApproved=true;update()},
  send(data){if(!ready||closed||channel?.readyState!=='open'||data===HELLO||data===PING)throw fail();channel.send(data)},
  get bufferedAmount(){return channel?.bufferedAmount??0}
 };
}
// Receiver starts the only offer; its private receiver credential never goes in QR.
export async function startTvReceiver({onInvitation=()=>{},onVerification=()=>{},onReady,onClosed,onMessage,signalRequest=signal,makePeer=()=>newDirectPeer(0)}={}){
 const inv=await createTvInvitation(),peer=makePeer(),s=session({role:'tv',peer,locator:inv.locator,receiver:inv.receiver,signalRequest,onReady,onClosed,onMessage});
 try{
  s.attach(peer.createDataChannel(LABEL,{ordered:true}));
  const offer=await gather(peer,await peer.createOffer());
  if(s.closed||!validTvSDP(offer))throw fail();
  const created=await signalRequest(inv.locator,{action:'create',claim:inv.claim,receiver:inv.receiver,offer},s.abortSignal);
  if(s.closed)throw fail();
  onInvitation({qr:inv.qr,claim:inv.claim,expires:created.expires,close:s.close});
  // Poll only during pairing. No control, media or heartbeat ever uses server.
  void (async()=>{
   try{
    const until=Date.now()+TV_PAIR_TTL_MS;
    while(!s.closed&&Date.now()<until){
     const x=await signalRequest(inv.locator,{action:'poll',receiver:inv.receiver},s.abortSignal);
     if(x.answer){
      if(!validTvSDP(x.answer)||s.closed)throw fail();
      await peer.setRemoteDescription({type:'answer',sdp:x.answer});
      const code=await pairingVerificationCode(inv.locator,offer,x.answer);
      s.setCode(code);onVerification(code,s);return;
     }
     await pause(1500);
    }
    s.close();
   }catch{s.close()}
  })();
  return s;
 }catch(error){s.close();throw error}
}
export async function claimTvReceiver(qr,{onVerification=()=>{},onClosed,onReady,onMessage,signalRequest=signal,makePeer=()=>newDirectPeer(0)}={}){
 const claim=parseTvInvitation(qr),locator=await tvLocator(claim),peer=makePeer(),s=session({role:'phone',peer,locator,signalRequest,onReady,onClosed,onMessage});
 peer.ondatachannel=event=>s.attach(event.channel);
 try{
  const {offer}=await signalRequest(locator,{action:'claim',claim},s.abortSignal);
  if(!validTvSDP(offer)||s.closed)throw fail();
  await peer.setRemoteDescription({type:'offer',sdp:offer});
  const answer=await gather(peer,await peer.createAnswer());
  if(s.closed||!validTvSDP(answer))throw fail();
  await signalRequest(locator,{action:'answer',answer},s.abortSignal);
  const code=await pairingVerificationCode(locator,offer,answer);
  s.setCode(code);onVerification(code,s);
  return s;
 }catch(error){s.close();throw error}
}
