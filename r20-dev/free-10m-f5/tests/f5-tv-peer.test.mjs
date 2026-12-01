import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startTvReceiver,claimTvReceiver} from '../f5-tv-peer.mjs';
import {storedTvPairing} from '../f5-tv-pairing.mjs';
const description=type=>({type,sdp:[
 'v=0','o=- 123 2 IN IP4 127.0.0.1','s=-','t=0 0','a=group:BUNDLE 0','m=application 9 UDP/DTLS/SCTP webrtc-datachannel','c=IN IP4 0.0.0.0',
 'a=ice-ufrag:abcd','a=ice-pwd:abcdefghijklmno','a=fingerprint:sha-256 '+Array(32).fill(type==='offer'?'AB':'CD').join(':'),
 'a=setup:'+(type==='offer'?'actpass':'active'),'a=mid:0','a=sctp-port:5000','a=candidate:1 1 udp 2122260223 192.168.1.8 54321 typ host','a=end-of-candidates',''
].join('\r\n')});
class Storage{
 data=new Map();alarm=null;
 async transaction(fn){return fn(this)}
 async get(k){return structuredClone(this.data.get(k))}
 async put(k,v){this.data.set(k,structuredClone(v))}
 async delete(k){this.data.delete(k)}
 async setAlarm(v){this.alarm=v}
 async deleteAlarm(){this.alarm=null}
}
function fakeLink(){
 const channels=[];
 const channel=()=>{
  const c={label:'talera-tv-v1',ordered:true,maxRetransmits:null,maxPacketLifeTime:null,bufferedAmount:0,readyState:'connecting',
   send(data){assert.equal(c.readyState,'open');queueMicrotask(()=>channels.find(x=>x!==c)?.onmessage?.({data}))},
   close(){c.readyState='closed';const other=channels.find(x=>x!==c);if(other){other.readyState='closed';queueMicrotask(()=>other.onclose?.())}}
  };channels.push(c);return c;
 };
 const peers=[];
 const peer=()=>{
  const p={iceGatheringState:'complete',connectionState:'new',iceConnectionState:'new',
   createDataChannel(){return channel()},
   async createOffer(){return description('offer')},async createAnswer(){return description('answer')},
   async setLocalDescription(x){p.localDescription=x},
   async setRemoteDescription(x){
    if(x.type==='offer')p.ondatachannel?.({channel:channel()});
    if(x.type==='answer'){for(const c of channels){c.readyState='open';c.onopen?.()}}
   },
   close(){p.connectionState='closed'}
  };peers.push(p);return p;
 };
 return {peer,channels};
}
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
function fixture(){
 const storage=new Storage(),commands=[],link=fakeLink();
 const request=role=>async(locator,command)=>{
  commands.push(command.action);const r=await storedTvPairing(storage,locator,role==='phone'?'a'.repeat(64):null,command);
  if(!r.ok)throw Error('rejected');return r;
 };
 return {storage,commands,link,request};
}
test('session-level protocol: both confirmations required, payload stays off signalling and close reaches receiver', {timeout:10000},async()=>{
 const {storage,commands,link,request}=fixture();
 const verification=deferred(),tvReady=deferred(),phoneReady=deferred(),closed=deferred(),message=deferred();
 let invite,tv;
 try{
  tv=await startTvReceiver({makePeer:link.peer,signalRequest:request('tv'),onInvitation:x=>invite=x,onVerification:verification.resolve,onReady:tvReady.resolve,onMessage:message.resolve,onClosed:closed.resolve});
  const phone=await claimTvReceiver(invite.qr,{makePeer:link.peer,signalRequest:request('phone'),onReady:phoneReady.resolve});
  assert.equal(await verification.promise,phone.verificationCode);
  assert.throws(()=>phone.send('private'));
  phone.confirm();assert.equal(phone.approved,false);
  tv.confirm();await Promise.all([tvReady.promise,phoneReady.promise]);
  const count=commands.length;phone.send('local-frame');assert.equal(await message.promise,'local-frame');
  assert.equal(commands.length,count);assert.equal(storage.data.size,0);
  phone.close();await closed.promise;assert.equal(tv.approved,false);
 }finally{tv?.close()}
});
test('unapproved peer payload is rejected without delivering it to TV', {timeout:10000},async()=>{
 const {link,request}=fixture(),verification=deferred(),closed=deferred();let invite,tv,delivered=0;
 try{
  tv=await startTvReceiver({makePeer:link.peer,signalRequest:request('tv'),onInvitation:x=>invite=x,onVerification:verification.resolve,onClosed:closed.resolve,onMessage:()=>delivered++});
  const phone=await claimTvReceiver(invite.qr,{makePeer:link.peer,signalRequest:request('phone')});
  await verification.promise;
  link.channels[1].send('premature payload');await closed.promise;
  assert.equal(delivered,0);assert.equal(tv.approved,false);phone.close();
 }finally{tv?.close()}
});
test('complete TV session wiring: QR, approval, selection, original bytes, control and cleanup', {timeout:10000},async()=>{
 const {openTvPresentationReceiver,openTvPresentationController}=await import('../f5-tv-session.mjs');
 const {storage,commands,link,request}=fixture();
 const tvVerify=deferred(),tvReady=deferred(),phoneReady=deferred(),selected=deferred(),closed=deferred();
 const cmd=deferred(),revoked=[];
 const original=new Blob([new Uint8Array([0,24,57,255])],{type:'image/jpeg'});
 const row={id:'local-original',source:'pwa-local',date:'2020-05-01',time:'12:00:00',title:'Familie',text:'Verhaal',items:[{key:'original-media-id',kind:'photo'}]};
 let invite,tv,phone,phoneConfirm;
 try{
  tv=await openTvPresentationReceiver({makePeer:link.peer,signalRequest:request('tv'),onInvitation:x=>invite=x,
   onVerification:(code,confirm)=>tvVerify.resolve({code,confirm}),onReady:tvReady.resolve,onSelection:selected.resolve,onCommand:cmd.resolve,onClosed:closed.resolve,
   createUrl:()=> 'blob:temporary',revokeUrl:url=>revoked.push(url)});
  phone=await openTvPresentationController(invite.qr,{makePeer:link.peer,signalRequest:request('phone'),library:{get:async id=>id===row.id?row:null,blob:async key=>key==='original-media-id'?original:null},
   onVerification:(code,confirm)=>phoneConfirm={code,confirm},onReady:phoneReady.resolve});
  const verification=await tvVerify.promise;assert.equal(verification.code,phoneConfirm.code);
  phoneConfirm.confirm();verification.confirm();
  const [library]=await Promise.all([tvReady.promise,phoneReady.promise]);
  const count=commands.length;await phone.select(row.id);
  assert.equal((await selected.promise).id,row.id);
  assert.deepEqual(new Uint8Array(await (await library.blob('original-media-id')).arrayBuffer()),new Uint8Array([0,24,57,255]));
  assert.equal(await library.mediaUrl('original-media-id'),'blob:temporary');
  await phone.command('pause');assert.equal(await cmd.promise,'pause');
  assert.equal(commands.length,count);assert.equal(storage.data.size,0);
  phone.close();await closed.promise;assert.deepEqual(await library.list(),[]);assert.deepEqual(revoked,['blob:temporary']);
 }finally{phone?.close();tv?.close()}
});
