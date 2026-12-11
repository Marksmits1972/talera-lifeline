import test from 'node:test';
import assert from 'node:assert/strict';
import {newDiagnostic,safeCandidateKinds,validDiagnosticEvents,diagnosticError,INVITATION_TTL,PAIR_STALE_MS} from './f5-transfer-diagnostic.mjs';
import {TransferSignaling,storedTransferSignal,expireTransferSignaling,TRANSFER_STORAGE_KEY} from './f5-transfer-signal.mjs';
import {inventory,planTransfer,makeTransfer,reviewTransfer} from './f5-transfer-library.mjs';
import {sendFrame,frameReceiver,pairingVerificationCode} from './f5-transfer-transport.mjs';
const code='a'.repeat(32),sid='a'.repeat(64),other='b'.repeat(64),proof='c'.repeat(64);
const sdp='v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n';
test('pairing bound to separate sessions, one join, expiry and cancel',()=>{
 let now=0;const signal=new TransferSignaling(()=>now);
 assert.deepEqual(signal.handle(sid,{action:'create',code,sdp,proof}),{ok:true});
 assert.throws(()=>signal.offer(sid,code));assert.throws(()=>signal.offer(other,'b'.repeat(32)));
 assert.deepEqual(signal.offer(other,code).offer,{sdp,proof});
 assert.throws(()=>signal.handle(other,{action:'poll',code}));
 assert.throws(()=>signal.handle(other,{action:'cancel',code}));
 assert.throws(()=>signal.handle(other,{action:'join',code,sdp,proof,media:'private'}));
 signal.handle(other,{action:'join',code,sdp,proof});
 assert.deepEqual(signal.handle(sid,{action:'poll',code}).answer,{sdp,proof});
 assert.throws(()=>signal.handle('d'.repeat(64),{action:'join',code,sdp,proof}));
 signal.handle(other,{action:'cancel',code});assert.throws(()=>signal.handle(sid,{action:'poll',code}));
 now=4000;signal.handle(sid,{action:'create',code,sdp,proof});now+=INVITATION_TTL+1;
 assert.throws(()=>signal.offer(other,code));assert.throws(()=>signal.handle(sid,{action:'poll',code}));
});
test('pairing rejects media SDP and oversized messages',()=>{
 const s=new TransferSignaling();
 assert.throws(()=>s.handle(sid,{action:'create',code,proof,sdp:sdp+'m=video 9 UDP\r\n'}));
 assert.throws(()=>s.handle(sid,{action:'create',code,proof,sdp:sdp+'x'.repeat(12000)}));
});
test('automatic discovery is temporary, account-local, invisible to its owner and after joining',()=>{
 let now=0;const signal=new TransferSignaling(()=>now),unrelatedAccount=new TransferSignaling(()=>now);
 const secret='f'.repeat(20),invitation={code,secret},search={action:'discover'};
 assert.deepEqual(signal.handle(other,search),{ok:true,invitation:null});
 assert.throws(()=>signal.handle(sid,{action:'create',code,sdp,proof,secret:[secret]}));
 assert.throws(()=>signal.handle(sid,{action:'create',code,sdp,proof,secret:'invalid'}));
 signal.handle(sid,{action:'create',code,sdp,proof,secret});
 assert.deepEqual(signal.handle(sid,search),{ok:true,invitation:null});
 assert.deepEqual(signal.handle(other,search),{ok:true,invitation});
 assert.deepEqual(unrelatedAccount.handle(other,search),{ok:true,invitation:null});
 assert.throws(()=>signal.handle(other,{action:'discover',code}));
 assert.throws(()=>signal.handle(other,{action:'cancel',code}));
 signal.handle(other,{action:'join',code,sdp,proof});
 assert.deepEqual(signal.handle('d'.repeat(64),search),{ok:true,invitation:null});
 assert.equal(signal.state.secret,null);
 signal.handle(sid,{action:'cancel',code});
 assert.deepEqual(signal.handle(other,search),{ok:true,invitation:null});
 now=4000;signal.handle(sid,{action:'create',code,sdp,proof,secret});
 now+=INVITATION_TTL;assert.deepEqual(signal.handle(other,search),{ok:true,invitation:null});
 now+=4000;signal.handle(sid,{action:'create',code,sdp,proof});
 assert.deepEqual(signal.handle(other,search),{ok:true,invitation:null});
 assert.deepEqual(signal.offer(other,code).offer,{sdp,proof});
});
test('diagnostic report is bounded, sanitized, temporary and account/session isolated',()=>{
 let now=0;const signal=new TransferSignaling(()=>now),unrelated=new TransferSignaling(()=>now);
 const events=[[0,'START',0],[100,'CREATE_HTTP',200]],sendEvents=[[0,'START',0],[110,'JOIN_HTTP',200]];
 const cmd=(role,events)=>({action:'diagnostic',code,role,events});
 assert.throws(()=>signal.handle(sid,cmd('receive',events))); // no pairing
 signal.handle(sid,{action:'create',code,sdp,proof,secret:'f'.repeat(20)});
 assert.throws(()=>signal.handle(other,cmd('receive',events)));
 assert.throws(()=>signal.handle(sid,cmd('send',events)));
 assert.throws(()=>signal.handle(sid,cmd('receive',[[0,'local IP: 10.1.1.2',0]])));
 assert.throws(()=>signal.handle(sid,cmd('receive',[[0,'START','private']])));
 assert.throws(()=>signal.handle(sid,cmd('receive',Array(65).fill([0,'START',0]))));
 assert.deepEqual(signal.handle(sid,cmd('receive',events)).reports,{receive:events,send:[]});
 assert.deepEqual(signal.handle(other,cmd('send',sendEvents)).reports,{receive:events,send:sendEvents});
 assert.throws(()=>unrelated.handle(other,cmd('send',sendEvents)));
 assert.throws(()=>signal.handle('d'.repeat(64),cmd('send',sendEvents)));
 signal.handle(other,{action:'join',code,sdp,proof});
 signal.handle(sid,{action:'cancel',code});
 assert.deepEqual(signal.handle(sid,cmd('receive',[])).reports,{receive:events,send:sendEvents});
 now=300001;assert.throws(()=>signal.handle(sid,cmd('receive',[])));
});
test('local diagnostics omit addresses, ICE strings, raw errors, and cap trace length',()=>{
 let t=0;const d=newDiagnostic('send',()=>t++);
 d.mark('START');d.mark('NOT_VALID');d.mark('ACCOUNT_HTTP','secret');
 const kinds=safeCandidateKinds({candidate:'candidate:123 1 UDP 100 192.0.2.1 1234 typ host'});
 assert.deepEqual(kinds,['CANDIDATE_HOST','CANDIDATE_IPV4','CANDIDATE_UDP']);
 assert.deepEqual(safeCandidateKinds({type:'host',address:'private-address.local',protocol:'tcp'}),['CANDIDATE_HOST','CANDIDATE_MDNS','CANDIDATE_TCP']);
 assert.equal(diagnosticError(new Error('private diagnostic text')),'ERROR_OTHER');
 for(let i=0;i<100;i++)d.mark(i%2?'ICE_NEW':'ICE_CHECKING');
 assert.equal(d.events.length,64);assert.equal(d.events[0][1],'START');assert.ok(validDiagnosticEvents(d.events));
 assert.ok(!JSON.stringify(d.events).includes('secret'));
});
test('confirmation code binds both SDP messages and locator',async()=>{
 const a=await pairingVerificationCode(code,sdp,sdp+'answer');
 assert.match(a,/^\d{4} \d{4}$/);
 assert.equal(a,await pairingVerificationCode(code,sdp,sdp+'answer'));
 assert.notEqual(a,await pairingVerificationCode(code,sdp+'changed',sdp+'answer'));
 assert.notEqual(a,await pairingVerificationCode(code,sdp,sdp+'changed'));
 assert.notEqual(a,await pairingVerificationCode('b'.repeat(32),sdp,sdp+'answer'));
 await assert.rejects(pairingVerificationCode('',sdp,sdp));
});
const scope='talera-free-local-'+('a'.repeat(32))+'-v1',origin='https://example.test';
const photo={key:'local-test:0',blob:new File([new Uint8Array([0,1,2,3])],'a.jpg',{type:'image/jpeg',lastModified:10})};
const video={key:'local-test:1',blob:new File([new Uint8Array([4,5,6,7])],'b.mov',{type:'video/quicktime',lastModified:20})};
const a={id:'local-a',items:[{key:photo.key,kind:'photo'}],narrationCues:[{t:0,index:0}],title:'A'};
const b={id:'local-b',items:[{key:photo.key,kind:'photo'},{key:video.key,kind:'video'}],narrationCues:[{t:0,mediaId:photo.key}],title:'B'};
const full={stories:[a,b],files:[photo,video,{key:'talera-v4-work:manifest',blob:['private draft']}]};
const empty={stories:[],files:[]},partial={stories:[a],files:[photo]};
test('first copy keeps original story metadata and file bytes, excludes drafts',async()=>{
 const result=await makeTransfer(full,await inventory(empty),scope,origin);
 assert.equal(result.count,2);assert.deepEqual(result.reuse,[]);
 const checked=await reviewTransfer(result.archive,result.reuse,empty,scope,origin);
 assert.deepEqual(checked.stories,[a,b]);assert.deepEqual(checked.files.map(x=>x.key),[photo.key,video.key]);
 assert.equal(checked.files[0].blob.name,'a.jpg');
 assert.deepEqual(new Uint8Array(await checked.files[0].blob.arrayBuffer()),new Uint8Array([0,1,2,3]));
});
test('repeat transfer sends only new stories and absent media; reconstructs identical shared media locally',async()=>{
 const result=await makeTransfer(full,await inventory(partial),scope,origin);
 assert.equal(result.count,1);assert.equal(result.duplicates,1);assert.equal(result.reuse[0][0],photo.key);
 const checked=await reviewTransfer(result.archive,result.reuse,partial,scope,origin);
 assert.deepEqual(checked.stories,[b]);assert.equal(checked.files.length,2);
 const again=await makeTransfer(full,await inventory(full),scope,origin);
 assert.equal(again.count,0);assert.equal(again.archive,null);
});
test('large transfer batches contain whole memories and repeat skips verified IDs',async()=>{
 const one={key:'first',blob:new Blob([new Uint8Array(6000)],{type:'video/mp4'})};
 const two={key:'second',blob:new Blob([new Uint8Array(6000).fill(3)],{type:'video/mp4'})};
 const s1={id:'local-one',items:[{key:'first',kind:'video'}]};
 const s2={id:'local-two',items:[{key:'second',kind:'video'}]};
 const all={stories:[s1,s2],files:[one,two]};
 const options={maxArchiveBytes:10000};
 const first=await makeTransfer(all,await inventory(empty),scope,origin,options);
 assert.equal(first.count,1);assert.equal(first.remaining,1);assert.ok(first.archive.size<=10000);
 const saved=await reviewTransfer(first.archive,first.reuse,empty,scope,origin);
 const second=await makeTransfer(all,await inventory(saved),scope,origin,options);
 assert.equal(second.count,1);assert.equal(second.remaining,0);
 const rest=await reviewTransfer(second.archive,second.reuse,saved,scope,origin);
 assert.deepEqual([...saved.stories,...rest.stories],all.stories);
 assert.deepEqual(new Uint8Array(await rest.files[0].blob.arrayBuffer()),new Uint8Array(await two.blob.arrayBuffer()));
 await assert.rejects(makeTransfer(all,await inventory(empty),scope,origin,{maxArchiveBytes:1000}),/ARCHIVE_TOO_LARGE/);
});
test('changed story and changed original bytes block instead of overwrite',async()=>{
 await assert.rejects(planTransfer(full,await inventory({stories:[{...a,title:'modified'}],files:[photo]})),/CONFLICT/);
 await assert.rejects(planTransfer(full,await inventory({stories:[a],files:[{...photo,blob:new File(['diff'],'a.jpg',{type:'image/jpeg',lastModified:10})}]})),/CONFLICT/);
});
test('wrong account/origin, corrupt archives and target changed since preview fail',async()=>{
 const result=await makeTransfer(full,await inventory(partial),scope,origin);
 await assert.rejects(reviewTransfer(result.archive,result.reuse,partial,'different',origin),/CONFLICT/);
 await assert.rejects(reviewTransfer(result.archive,result.reuse,partial,scope,'https://other.test'),/CONFLICT/);
 await assert.rejects(reviewTransfer(result.archive,result.reuse,full,scope,origin),/CONFLICT/);
 const changed={stories:[a],files:[{...photo,blob:new File(['diff'],'a.jpg',{type:'image/jpeg',lastModified:10})}]};
 await assert.rejects(reviewTransfer(result.archive,result.reuse,changed,scope,origin),/CONFLICT/);
 const corrupt=new Uint8Array(await result.archive.arrayBuffer());corrupt[corrupt.length-1]^=1;
 await assert.rejects(reviewTransfer(new Blob([corrupt]),result.reuse,partial,scope,origin));
});
class Channel extends EventTarget{
 readyState='open';bufferedAmount=0;
 send(data){queueMicrotask(()=>this.other.dispatchEvent(new MessageEvent('message',{data})))}
}
test('ordered binary frames with flow control preserve data',async()=>{
 const a=new Channel(),b=new Channel();a.other=b;b.other=a;
 const data=new Uint8Array(600000);for(let i=0;i<data.length;i++)data[i]=i%251;
 let received;const receiver=frameReceiver(b,async(kind,blob)=>{assert.equal(kind,'archive');received=new Uint8Array(await blob.arrayBuffer())},e=>{throw e});
 await sendFrame(a,'archive',new Blob([data]));await receiver.dispose();
 assert.deepEqual(received,data);
});
test('reject invalid frame length before accepting data',async()=>{
 const c=new Channel();let error;
 const receiver=frameReceiver(c,()=>assert.fail('must not accept'),e=>{error=e});
 c.dispatchEvent(new MessageEvent('message',{data:JSON.stringify({kind:'archive',bytes:99999999999})}));
 await new Promise(r=>setTimeout(r,5));assert.match(error.message,/PROTOCOL/);await receiver.dispose();
});
test('unexpected archive headers are rejected before allocating a receive sink',async()=>{
 const c=new Channel();let error,checked=0;
 const receiver=frameReceiver(c,()=>assert.fail('unexpected frame'),e=>{error=e},()=>{},(kind,bytes)=>{
  assert.equal(kind,'archive');assert.equal(bytes,1024*1024*100);checked++;return false;
 });
 c.dispatchEvent(new MessageEvent('message',{data:JSON.stringify({kind:'archive',bytes:1024*1024*100})}));
 await new Promise(r=>setTimeout(r,5));assert.equal(checked,1);assert.match(error.message,/PROTOCOL/);await receiver.dispose();
});

test('one STUN retry stays bound to original authenticated pair, cannot become relay or be replayed',()=>{
 let now=0;const signal=new TransferSignaling(()=>now),third='d'.repeat(64);
 signal.handle(sid,{action:'create',code,sdp,proof});
 assert.throws(()=>signal.handle(sid,{action:'retry',code,sdp,proof}));
 signal.handle(other,{action:'join',code,sdp,proof});
 assert.deepEqual(signal.handle(other,{action:'retryOffer',code}),{ok:true,offer:null});
 assert.throws(()=>signal.handle(third,{action:'retryOffer',code}));
 assert.throws(()=>signal.handle(other,{action:'retry',code,sdp,proof}));
 const retrySDP=sdp+'a=ice-ufrag:new\r\n';
 signal.handle(sid,{action:'retry',code,sdp:retrySDP,proof});
 assert.equal(signal.handle(sid,{action:'poll',code}).answer,null);
 assert.deepEqual(signal.handle(other,{action:'retryOffer',code}).offer,{sdp:retrySDP,proof});
 assert.throws(()=>signal.handle(third,{action:'retryJoin',code,sdp,proof}));
 assert.throws(()=>signal.handle(other,{action:'join',code,sdp,proof}));
 signal.handle(other,{action:'retryJoin',code,sdp:retrySDP,proof});
 assert.deepEqual(signal.handle(sid,{action:'poll',code}).answer,{sdp:retrySDP,proof});
 assert.throws(()=>signal.handle(sid,{action:'retry',code,sdp,proof}));
 assert.throws(()=>signal.handle(other,{action:'retryJoin',code,sdp,proof}));
 now+=60001;assert.ok(signal.handle(other,{action:'retryOffer',code}).offer);
 now=600000;assert.throws(()=>signal.handle(other,{action:'retryOffer',code}));
});
test('local then STUN configuration never creates a TURN peer; datachannel candidate counts omit addresses',async()=>{
 const {newDirectPeer,checkDirectSDP}=await import('./f5-transfer-transport.mjs');
 const before=globalThis.RTCPeerConnection;
 globalThis.RTCPeerConnection=class{constructor(config){this.config=config}};
 try{
  assert.deepEqual(newDirectPeer(0).config.iceServers,[]);
  assert.deepEqual(newDirectPeer(1).config.iceServers,[{urls:'stun:stun.cloudflare.com:3478'}]);
  assert.throws(()=>newDirectPeer(2));
 }finally{if(before)globalThis.RTCPeerConnection=before;else delete globalThis.RTCPeerConnection}
 const host='a=candidate:1 1 UDP 100 private.local 1234 typ host\r\n';
 const srflx='a=candidate:2 1 UDP 100 192.0.2.1 1234 typ srflx\r\n';
 const relay='a=candidate:3 1 UDP 100 192.0.2.2 1234 typ relay\r\n';
 assert.deepEqual(checkDirectSDP(sdp+host,0),{host:1,srflx:0,prflx:0,relay:0,unknown:0});
 assert.throws(()=>checkDirectSDP(sdp+host+srflx,0));
 assert.equal(checkDirectSDP(sdp+host+srflx,1).srflx,1);
 assert.throws(()=>checkDirectSDP(sdp+relay,1));
});

// Execute the actual controller in two isolated JavaScript contexts, with
// shared production signaling and simulated browser APIs. This demonstrates
// orchestration, not ICE/NAT behavior or real iPhone acceptance.
async function controllerFixture(successRoute,options={}){
 const vm=await import('node:vm'),{readFile}=await import('node:fs/promises');
 const transport=await import('./f5-transfer-transport.mjs');
 const diagnostic=await import('./f5-transfer-diagnostic.mjs');
 const library=await import('./f5-transfer-library.mjs');
 const {pairingScanner}=await import('./f5-transfer-scan.mjs');
 const {drawPairingQR}=await import('./f5-transfer-qr.mjs');
 const {localBackupPage}=await import('./f5-local-backup-page.mjs');
 const raw=await readFile(new URL('./f5-transfer-controller.mjs',import.meta.url),'utf8');
 const controller=raw.replace(/^import .*;$/gm,'');
 const account='12345678-1234-4123-8123-123456789abc';
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('TALERA_FREE_BROWSER_MEMORY_V1:'+account));
 const db='talera-free-local-'+Buffer.from(bytes).toString('hex').slice(0,32)+'-v1';
 const clockStart=Date.now(),clock=()=>clockStart+(Date.now()-clockStart)*25,timers=new Set();
 const schedule=(fn,ms)=>{const id=setTimeout(()=>{timers.delete(id);fn()},Math.max(1,Math.ceil(ms/25)));timers.add(id);return id};
 const clear=id=>{clearTimeout(id);timers.delete(id)};
 const signaling=new TransferSignaling(clock),actions=[],peers=[],frames=[];
 if(options.abandoned){
  const old='d'.repeat(32);
  signaling.handle(sid,{action:'create',code:old,sdp,proof});
  signaling.handle(other,{action:'join',code:old,sdp,proof});
  signaling.handle(sid,{action:'opened',code:old});signaling.handle(other,{action:'opened',code:old});
  signaling.handle(sid,{action:'active',code:old});signaling.handle(other,{action:'active',code:old});
  signaling.state.activityAt=clock()-PAIR_STALE_MS+20000;
 }
 let rejectDiagnostics=false,oldArchiveBytes=0,newArchiveBytes=0,reviewed=0,committed=0;
 class Element extends EventTarget{
  constructor(hidden){super();this.hidden=hidden;this.disabled=false;this.checked=false;this.textContent='';this.value='';this.dataset={database:db};}
  pause(){} focus(){}
  click(){assert.equal(this.disabled,false,'button unexpectedly disabled');this.dispatchEvent(new Event('click'))}
 }
 class Wire extends EventTarget{
  readyState='connecting';bufferedAmount=0;label='talera-transfer-v2';
  send(data){
   assert.equal(this.readyState,'open');frames.push(data);queueMicrotask(()=>this.other.dispatchEvent(new MessageEvent('message',{data})));
   if(options.dropArchive&&this.role==='send'){
    if(typeof data==='string'&&data.includes('"kind":"archive"'))this.archive=true;
    if(typeof data==='string'&&data.startsWith('resume?:'))this.archive=true;
    if(this.archive&&data instanceof ArrayBuffer){
     if(this.replacement)newArchiveBytes+=data.byteLength;
     else{oldArchiveBytes+=data.byteLength;if(oldArchiveBytes>=262144+32768)this.close()}
    }
   }
  }
  close(){if(this.readyState==='closed')return;this.readyState='closed';this.dispatchEvent(new Event('close'));this.other?.close()}
 }
 class Peer extends EventTarget{
  iceGatheringState='complete';iceConnectionState='new';connectionState='new';
  constructor(role,route){super();this.role=role;this.route=route;peers.push(this)}
  createDataChannel(){return this.channel=new Wire()}
  description(type){return {type,sdp:sdp+'a=ice-ufrag:'+this.role+this.route+'\r\n'+'a=fingerprint:sha-256 '+Array(32).fill(this.role==='send'?'AB':'CD').join(':')+'\r\n'+'a=candidate:1 1 UDP 100 private.local 1234 typ host\r\n'}}
  async createOffer(options){if(options?.iceRestart){this.restart=true;this.iceConnectionState='checking';this.connectionState='connecting';this.dispatchEvent(new Event('iceconnectionstatechange'))}return this.description('offer')}
  async createAnswer(){return this.description('answer')}
  async setLocalDescription(desc){this.localDescription=desc}
  async setRemoteDescription(desc){
   this.remoteDescription=desc;
   if(this.role!=='receive'||this.route!==successRoute)return;
   const sender=peers.findLast(p=>p.role==='send'&&p.route===this.route);
   assert.ok(sender);
   if(this.restart){
    for(const p of [this,sender]){p.connectionState='connected';p.iceConnectionState='connected';p.dispatchEvent(new Event('iceconnectionstatechange'))}
    return;
   }
   const receiverChannel=this.channel,senderChannel=sender.channel=new Wire();
   receiverChannel.other=senderChannel;senderChannel.other=receiverChannel;
   senderChannel.role='send';senderChannel.replacement=peers.filter(p=>p.role==='receive'&&p.route===this.route).length>1;
   const incoming=new Event('datachannel');incoming.channel=senderChannel;sender.dispatchEvent(incoming);
   schedule(()=>{if(this.connectionState==='closed'||sender.connectionState==='closed')return;
    for(const p of [this,sender]){p.connectionState='connected';p.iceConnectionState='connected';p.channel.readyState='open';p.channel.dispatchEvent(new Event('open'))}
   },100);
  }
  close(){this.connectionState='closed';this.channel?.close()}
  async getStats(){return new Map()}
 }
 function page(role,session){
  const html=localBackupPage(db),nodes=new Map([...html.matchAll(/<[^>]+ id="([^"]+)"[^>]*>/g)].map(m=>[m[1],new Element(/\shidden(?:\s|>)/.test(m[0]))]));
  const document=new EventTarget();document.getElementById=id=>nodes.get(id);
  const window=new EventTarget();window.TaleraLanguage={t:(key,params)=>key==='transfer.status.diagReport'?params.own+'\nANDER APPARAAT\n'+params.other:key};
  const fetch=async(url,opts)=>{
   if(url==='/api/me')return {ok:true,status:200,json:async()=>({account:{id:account}})};
   const cmd=JSON.parse(opts.body);actions.push([role,cmd.action]);
   if(rejectDiagnostics&&cmd.action==='diagnostic')return {ok:false,status:409};
   try{const result=cmd.action==='offer'?signaling.offer(session,cmd.code):signaling.handle(session,cmd);
    const busy=cmd.action==='create'&&result.reason==='PAIR_BUSY';
    return {ok:!busy,status:busy?409:200,json:async()=>result};
   }catch{return {ok:false,status:409}}
  };
  const context=vm.createContext({document,window,crypto,TextEncoder,ArrayBuffer,Uint8Array,Blob,AbortController,AbortSignal,
   Date:class extends Date{static now(){return clock()}},performance:{now:clock},setTimeout:schedule,clearTimeout:clear,fetch,
   ...transport,...diagnostic,...library,newDirectPeer:route=>new Peer(role,route),createTransferCertificate:async()=>options.dropArchive?{}:null,pairingScanner,drawPairingQR,
   ...((options.dropArchive||options.flow)?{readTransferLibrary:async()=>role==='send'?options.full:empty,
    ...(options.flow?{commitTransfer:async(...args)=>{assert.equal(args[4].confirmed,true);committed++;return {count:options.full.stories.length}}}:{}),
    reviewTransfer:async(...args)=>{const result=await library.reviewTransfer(...args);reviewed++;return result}}:{}),
   location:{origin},console});
  vm.runInContext(controller,context,{filename:'f5-transfer-controller.mjs'});
  nodes.get('transfer-diagnostic-enable').checked=true;
  nodes.get('transfer-diagnostic-enable').dispatchEvent(new Event('change'));
  return nodes;
 }
 const receiver=page('receive',sid),sender=page('send',other);
 const waitFor=async predicate=>{const deadline=Date.now()+4000;while(!predicate()){if(Date.now()>deadline)throw Error('FIXTURE_TIMEOUT '+receiver.get('transfer-status').textContent+' / '+sender.get('transfer-status').textContent);await new Promise(r=>setTimeout(r,5))}};
 const click=(nodes,id)=>nodes.get(id).click(),visible=(nodes,id)=>!nodes.get(id).hidden;
 const start=async()=>{click(receiver,'transfer-receive');await waitFor(()=>visible(receiver,'transfer-pair'));
  click(sender,'transfer-send');await waitFor(()=>actions.some(a=>a[0]==='send'&&a[1]==='offer'))};
 const cancel=()=>{for(const page of [receiver,sender])if(visible(page,'transfer-cancel'))click(page,'transfer-cancel');for(const timer of timers)clearTimeout(timer)};
 return {receiver,sender,waitFor,visible,click,start,cancel,actions,peers,frames,signaling,metrics:()=>({oldArchiveBytes,newArchiveBytes,reviewed,committed}),rejectDiagnostics:()=>{rejectDiagnostics=true}};
}
for(const route of [0,1,null])test('controller orchestration: '+(route===null?'both routes fail safely':route?'local fails, one STUN attempt':'local succeeds without STUN'),async()=>{
 const f=await controllerFixture(route);
 try{
  await f.start();
  if(route===null){
   await f.waitFor(()=>!f.receiver.get('transfer-receive').disabled&&!f.sender.get('transfer-send').disabled);
   assert.equal(f.visible(f.receiver,'transfer-approve'),false);
   assert.equal(f.visible(f.sender,'transfer-approve'),false);
  }else{
   await f.waitFor(()=>f.visible(f.receiver,'transfer-approve')&&f.visible(f.sender,'transfer-approve'));
   assert.match(f.receiver.get('transfer-verify-code').textContent,/^\d{4} \d{4}$/);
   assert.equal(f.receiver.get('transfer-verify-code').textContent,f.sender.get('transfer-verify-code').textContent);
  }
  assert.equal(f.actions.filter(x=>x[1]==='retry').length,route===0?0:1);
  assert.equal(f.actions.filter(x=>x[1]==='retryJoin').length,route===0?0:1);
  assert.deepEqual(f.peers.map(p=>p.route).sort(),route===0?[0,0]:[0,0,1,1]);
  assert.equal(f.frames.length,0,'no data before mutual confirmation');
 }finally{f.cancel()}
});

test('send first automatically retries discovery and connects without manual action',async()=>{
 const f=await controllerFixture(0);
 try{
  f.click(f.sender,'transfer-send');
  await f.waitFor(()=>f.actions.some(a=>a[0]==='send'&&a[1]==='discover'));
  f.click(f.receiver,'transfer-receive');
  await f.waitFor(()=>f.visible(f.receiver,'transfer-approve')&&f.visible(f.sender,'transfer-approve'));
  assert.ok(f.actions.filter(a=>a[1]==='discover').length>=2);
  assert.equal(f.frames.length,0);
 }finally{f.cancel()}
});
test('invitation remains valid at nine minutes but cannot be discovered after ten',()=>{
 let now=0;const signal=new TransferSignaling(()=>now),secret='f'.repeat(20);
 signal.handle(sid,{action:'create',code,sdp,proof,secret});
 now=540000;assert.deepEqual(signal.handle(other,{action:'discover'}).invitation,{code,secret});
 assert.deepEqual(signal.offer(other,code).offer,{sdp,proof});
 now=600000;assert.equal(signal.handle(other,{action:'discover'}).invitation,null);
 assert.throws(()=>signal.offer(other,code));
});
test('diagnosis is retained during a long active invitation, and expires after cancellation',()=>{
 let now=0;const signal=new TransferSignaling(()=>now),secret='f'.repeat(20);
 const start=[[0,'START',0]],end=[[0,'START',0],[540000,'ERROR_TIMEOUT',0]];
 const cmd=(role,events)=>({action:'diagnostic',code,role,events});
 signal.handle(sid,{action:'create',code,sdp,proof,secret});
 signal.handle(sid,cmd('receive',start));
 now=540000;signal.handle(sid,cmd('receive',end));
 assert.deepEqual(signal.handle(other,cmd('send',start)).reports,{receive:end,send:start});
 signal.handle(sid,{action:'cancel',code});
 now+=1000;assert.deepEqual(signal.handle(sid,cmd('receive',[])).reports,{receive:end,send:start});
 now+=300000;assert.throws(()=>signal.handle(sid,cmd('receive',[])));
});

test('opened channel keeps confirmation available beyond previous two-minute limit',async()=>{
 const f=await controllerFixture(0);
 try{
  await f.start();
  await f.waitFor(()=>f.visible(f.receiver,'transfer-approve')&&f.visible(f.sender,'transfer-approve'));
  await new Promise(r=>setTimeout(r,6500)); // simulated 162.5 seconds
  assert.ok(f.visible(f.receiver,'transfer-approve')&&f.visible(f.sender,'transfer-approve'));
  assert.equal(f.frames.length,0);
 }finally{f.cancel()}
});
test('abandoned active pairing no longer blocks a new receive attempt for thirty minutes',()=>{
 let now=10000;const signal=new TransferSignaling(()=>now),next='b'.repeat(32),third='d'.repeat(64);
 const call=(session,action,extra={})=>signal.handle(session,{action,code,...extra});
 call(sid,'create',{sdp,proof});call(other,'join',{sdp,proof});
 call(sid,'opened');call(other,'opened');call(sid,'active');call(other,'active');
 const report=[[0,'START',0],[50,'CHANNEL_OPEN',0]];
 call(sid,'diagnostic',{role:'receive',events:report});
 now+=PAIR_STALE_MS-1000;
 assert.deepEqual(call(sid,'create',{code:next,sdp,proof}),{ok:false,reason:'PAIR_BUSY',retryAfterMs:1000});
 assert.equal(signal.state.code,code);
 // Only a valid participant request refreshes the lease; diagnostic reads
 // and a third session cannot cause an abandoned attempt to remain reserved.
 call(sid,'diagnostic',{role:'receive',events:[]});
 assert.throws(()=>call(third,'keep'));
 now+=1000;
 assert.throws(()=>call(sid,'create',{code:next,sdp:sdp+'m=video 9 UDP\r\n',proof}));
 assert.equal(signal.state.code,code);
 assert.deepEqual(call(sid,'create',{code:next,sdp,proof,secret:'f'.repeat(20)}),{ok:true,retired:true});
 assert.equal(signal.state.code,next);assert.equal(signal.state.expires,now+INVITATION_TTL);
 assert.throws(()=>call(other,'cancel'));assert.throws(()=>call(sid,'repairPoll'));
 assert.deepEqual(call(sid,'diagnostic',{role:'receive',events:[]}).reports.receive,report);
 assert.equal(signal.diagnostic.expires,now+300000);
 assert.deepEqual(signal.handle(other,{action:'discover'}).invitation,{code:next,secret:'f'.repeat(20)});
});
test('a live pairing, including one kept alive by only one current participant, cannot be replaced',()=>{
 let now=10000;const signal=new TransferSignaling(()=>now),next='b'.repeat(32),third='d'.repeat(64);
 const call=(session,action,extra={})=>signal.handle(session,{action,code,...extra});
 call(sid,'create',{sdp,proof});call(other,'join',{sdp,proof});
 call(sid,'opened');call(other,'opened');call(sid,'active');call(other,'active');
 const expiry=signal.state.expires;
 for(let i=0;i<8;i++){
  now+=30000;call(i%2?sid:other,'keep');
  const busy=call(third,'create',{code:next,sdp,proof});
  assert.equal(busy.reason,'PAIR_BUSY');assert.equal(signal.state.code,code);
 }
 assert.equal(signal.state.expires,expiry,'liveness never extends the hard deadline');
 now+=90000;call(other,'repairPoll');now+=100000;
 assert.equal(call(sid,'create',{code:next,sdp,proof}).reason,'PAIR_BUSY');
 call(other,'cancel');assert.deepEqual(call(sid,'create',{code:next,sdp,proof}),{ok:true});
});
test('persisted pre-upgrade pairing receives a full grace period instead of being overwritten',async()=>{
 let now=10000,alarm=null;
 const data=new Map([['account',{id:'unchanged'}]]);
 const storage={transaction:async fn=>fn({get:async k=>structuredClone(data.get(k)),put:async(k,v)=>data.set(k,structuredClone(v)),delete:async k=>data.delete(k),getAlarm:async()=>alarm,setAlarm:async n=>{alarm=n},deleteAlarm:async()=>{alarm=null}})};
 const call=(session,command)=>storedTransferSignal(storage,session,command,now);
 await call(sid,{action:'create',code,sdp,proof});await call(other,{action:'join',code,sdp,proof});
 delete data.get(TRANSFER_STORAGE_KEY).state.activityAt;
 now+=200000;const next='b'.repeat(32);
 const req={action:'create',code:next,sdp,proof};
 assert.equal((await call(sid,req)).retryAfterMs,PAIR_STALE_MS);
 assert.equal(data.get(TRANSFER_STORAGE_KEY).state.activityAt,now);
 now+=PAIR_STALE_MS-1;assert.equal((await call(sid,req)).reason,'PAIR_BUSY');
 now+=1;assert.deepEqual(await call(sid,req),{ok:true,retired:true});
 assert.equal(data.get(TRANSFER_STORAGE_KEY).state.code,next);
 assert.deepEqual(data.get('account'),{id:'unchanged'});
});
test('controller waits on explicit busy response, then creates and connects the same attempt automatically',async()=>{
 const f=await controllerFixture(0,{abandoned:true});
 try{
  f.click(f.receiver,'transfer-receive');
  await f.waitFor(()=>f.receiver.get('transfer-diagnostic-report').textContent.includes('CREATE_BUSY'));
  f.click(f.sender,'transfer-send');
  await f.waitFor(()=>f.visible(f.receiver,'transfer-approve')&&f.visible(f.sender,'transfer-approve'));
  assert.ok(f.actions.filter(x=>x[1]==='create').length>=2);
  assert.ok(f.receiver.get('transfer-diagnostic-report').textContent.includes('CREATE_STALE_RETIRED'));
  assert.equal(f.frames.length,0,'the new pair still requires both explicit confirmations');
 }finally{f.cancel()}
});
test('user can stop waiting on a blocked invitation without canceling the old pair',async()=>{
 const f=await controllerFixture(0,{abandoned:true});
 try{
  f.click(f.receiver,'transfer-receive');
  await f.waitFor(()=>f.receiver.get('transfer-diagnostic-report').textContent.includes('CREATE_BUSY'));
  f.click(f.receiver,'transfer-cancel');
  const attempts=f.actions.filter(x=>x[1]==='create').length;
  await new Promise(r=>setTimeout(r,1000));
  assert.equal(f.actions.filter(x=>x[1]==='create').length,attempts);
  assert.equal(f.signaling.state.code,'d'.repeat(32));
  assert.equal(f.receiver.get('transfer-receive').disabled,false);
 }finally{f.cancel()}
});
test('both failed routes leave the remote diagnostic accessible after cancellation',async()=>{
 const f=await controllerFixture(null);
 try{
  await f.start();
  await f.waitFor(()=>!f.receiver.get('transfer-receive').disabled&&!f.sender.get('transfer-send').disabled);
  await new Promise(r=>setTimeout(r,160));
  f.click(f.receiver,'transfer-diagnostic-refresh');
  await f.waitFor(()=>f.receiver.get('transfer-diagnostic-report').textContent.split('ANDER APPARAAT')[1]?.includes('ERROR_'));
  assert.equal(f.frames.length,0);
 }finally{f.cancel()}
});

test('temporary pairing survives isolate recreation, respects ten minutes, and alarm removes only transfer data',async()=>{
 let now=10000,alarm=null;
 const data=new Map([['account',{id:'unchanged'}]]);
 const storage={transaction:async fn=>fn({get:async k=>structuredClone(data.get(k)),put:async(k,v)=>data.set(k,structuredClone(v)),delete:async k=>data.delete(k),getAlarm:async()=>alarm,setAlarm:async n=>{alarm=n},deleteAlarm:async()=>{alarm=null}})};
 const call=(session,command)=>storedTransferSignal(storage,session,command,now);
 const cmd=(role,events)=>({action:'diagnostic',code,role,events});
 const events=[[0,'START',0],[100,'CHANNEL_OPEN',0]];
 await call(sid,{action:'create',code,sdp,proof,secret:'f'.repeat(20)});
 await call(other,{action:'join',code,sdp,proof});now+=15000;
 await call(sid,{action:'retry',code,sdp,proof});
 await call(other,{action:'retryJoin',code,sdp,proof});
 assert.equal(data.get(TRANSFER_STORAGE_KEY).state.secret,null);
 await call(sid,cmd('receive',events));await call(other,cmd('send',events));
 now+=61000;assert.deepEqual((await call(sid,cmd('receive',[]))).reports,{receive:events,send:events});
 now+=300000;assert.deepEqual((await call(sid,cmd('receive',[]))).reports,{receive:events,send:events});
 await assert.rejects(call('d'.repeat(64),cmd('send',[])));
 await call(sid,{action:'cancel',code});assert.equal(data.get(TRANSFER_STORAGE_KEY).state,null);
 assert.equal(alarm,now+300000);
 now+=300000;await expireTransferSignaling(storage,now);
 assert.equal(data.has(TRANSFER_STORAGE_KEY),false);assert.equal(alarm,null);
 assert.deepEqual(data.get('account'),{id:'unchanged'});
});
test('diagnostic milestone survives repeated network state changes',()=>{
 const d=newDiagnostic('receive');d.mark('START');d.mark('ROUTE_STUN');d.mark('CHANNEL_OPEN');d.mark('VERIFICATION_READY');d.mark('TRANSFER_START');
 for(let i=0;i<100;i++)d.mark(i%2?'ICE_DISCONNECTED':'ICE_CONNECTED');
 for(const phase of ['START','ROUTE_STUN','CHANNEL_OPEN','VERIFICATION_READY','TRANSFER_START'])assert.ok(d.events.some(e=>e[1]===phase));
 assert.equal(d.events.length,64);
});

test('recovering same channel pauses bytes, retains local sink and progress means acknowledged bytes',async()=>{
 const a=new Channel(),b=new Channel();a.other=b;b.other=a;
 const data=new Uint8Array(600000);for(let i=0;i<data.length;i++)data[i]=i%251;
 let received,release,paused=false,seen=0;
 const gate=new Promise(r=>{release=r});
 const receiver=frameReceiver(b,async(kind,blob)=>{received=new Uint8Array(await blob.arrayBuffer())},e=>{throw e},(kind,n)=>{seen=n});
 const progress=[];
 const run=sendFrame(a,'archive',new Blob([data]),(n,total)=>{
  assert.ok(seen>=n);progress.push(n);if(n===262144)paused=true;
 },async()=>{if(!paused)return 0;const start=Date.now();await gate;return Date.now()-start});
 while(!paused)await new Promise(r=>setTimeout(r,5));
 await new Promise(r=>setTimeout(r,100));assert.equal(seen,262144);assert.equal(received,undefined);
 release();await run;await receiver.dispose();
 assert.deepEqual(received,data);assert.equal(progress.at(-1),data.length);
});
test('controller holds original open peer through a transient disconnect without removing confirmation',async()=>{
 const f=await controllerFixture(1);
 try{
  await f.start();await f.waitFor(()=>f.visible(f.receiver,'transfer-approve')&&f.visible(f.sender,'transfer-approve'));
  const p=f.peers.find(x=>x.role==='receive'&&x.route===1),channel=p.channel;
  const before=f.receiver.get('transfer-verify-code').textContent;
  p.iceConnectionState='disconnected';p.connectionState='disconnected';p.dispatchEvent(new Event('iceconnectionstatechange'));
  await f.waitFor(()=>f.receiver.get('transfer-diagnostic-report').textContent.includes('RECOVERY_WAIT'));
  assert.equal(f.receiver.get('transfer-status').textContent,'transfer.status.verify');
  assert.equal(f.receiver.get('transfer-connection-status').textContent,'transfer.flow.reconnecting');
  assert.equal(f.visible(f.receiver,'transfer-connection-status'),true);
  assert.equal(f.visible(f.receiver,'transfer-approve'),true);
  p.iceConnectionState='connected';p.connectionState='connected';p.dispatchEvent(new Event('iceconnectionstatechange'));
  await f.waitFor(()=>f.receiver.get('transfer-diagnostic-report').textContent.includes('RECOVERY_OK'));
  assert.equal(p.channel,channel);assert.equal(f.receiver.get('transfer-verify-code').textContent,before);
  assert.equal(f.visible(f.receiver,'transfer-connection-status'),false);
  assert.equal(f.frames.length,0);
 }finally{f.cancel()}
});
test('failed diagnostic refresh preserves previously retrieved remote report',async()=>{
 const f=await controllerFixture(0);
 try{
  await f.start();await f.waitFor(()=>f.visible(f.receiver,'transfer-approve')&&f.visible(f.sender,'transfer-approve'));
  await new Promise(r=>setTimeout(r,200));f.click(f.receiver,'transfer-diagnostic-refresh');
  await f.waitFor(()=>f.receiver.get('transfer-diagnostic-report').textContent.split('ANDER APPARAAT')[1]?.includes('JOIN_OK'));
  f.rejectDiagnostics();f.click(f.receiver,'transfer-diagnostic-refresh');
  await f.waitFor(()=>f.receiver.get('transfer-diagnostic-report').textContent.includes('DIAG_HTTP 409'));
  assert.ok(f.receiver.get('transfer-diagnostic-report').textContent.split('ANDER APPARAAT')[1].includes('JOIN_OK'));
 }finally{f.cancel()}
});

test('repair signaling is one-time, session-bound and expires without retaining repair SDP',()=>{
 let now=1000;const s=new TransferSignaling(()=>now),third='d'.repeat(64);
 const call=(session,action,extra={})=>s.handle(session,{action,code,...extra});
 call(sid,'create',{sdp,proof});call(other,'join',{sdp,proof});
 assert.throws(()=>call(other,'repairRequest'));
 now+=40000;call(sid,'opened');call(other,'opened');assert.equal(s.state.expires,now+600000);
 call(sid,'active');call(other,'active');assert.equal(s.state.expires,now+1800000);assert.equal(s.state.offer,null);assert.equal(s.state.answer,null);
 now+=610000;assert.throws(()=>call(third,'repairRequest'));
 call(other,'repairRequest');assert.throws(()=>call(other,'repairOffer',{sdp,proof}));
 call(sid,'repairOffer',{sdp,proof});assert.throws(()=>call(sid,'repairOffer',{sdp,proof}));
 call(other,'repairAnswer',{sdp,proof});assert.throws(()=>call(other,'repairAnswer',{sdp,proof}));
 assert.deepEqual(call(sid,'repairPoll').repair.answer,{sdp,proof});
 now+=90000;assert.equal(call(sid,'repairPoll').repair,null);assert.equal(s.state.repair.offer,undefined);
 assert.throws(()=>call(sid,'repairRequest'));
});
test('ICE restart must preserve the original DTLS fingerprint',async()=>{
 const {assertSameFingerprint}=await import('./f5-transfer-transport.mjs');
 const a=sdp+'a=fingerprint:sha-256 '+Array(32).fill('AB').join(':')+'\r\n';
 assert.equal(assertSameFingerprint(a,a+'a=ice-ufrag:new\r\n'),a+'a=ice-ufrag:new\r\n');
 assert.throws(()=>assertSameFingerprint(a,a.replace('AB:AB','CD:AB')),/SECURITY/);
 assert.throws(()=>assertSameFingerprint(sdp,sdp),/SECURITY/);
});
test('sender-only connection failure triggers one authenticated ICE restart with original channel and confirmation',async()=>{
 const f=await controllerFixture(1);
 try{
  await f.start();await f.waitFor(()=>f.visible(f.receiver,'transfer-approve')&&f.visible(f.sender,'transfer-approve'));
  const a=f.peers.find(x=>x.role==='receive'&&x.route===1),b=f.peers.find(x=>x.role==='send'&&x.route===1);
  const original=a.channel,codeBefore=f.receiver.get('transfer-verify-code').textContent;
  b.iceConnectionState='failed';b.connectionState='failed';b.dispatchEvent(new Event('iceconnectionstatechange'));
  await f.waitFor(()=>f.receiver.get('transfer-diagnostic-report').textContent.includes('REPAIR_APPLIED')&&f.sender.get('transfer-diagnostic-report').textContent.includes('REPAIR_APPLIED'));
  assert.equal(a.channel,original);assert.equal(f.receiver.get('transfer-verify-code').textContent,codeBefore);
  assert.equal(f.actions.filter(x=>x[1]==='repairOffer').length,1);
  assert.equal(f.actions.filter(x=>x[1]==='repairAnswer').length,1);
  assert.equal(f.frames.length,0);assert.equal(f.peers.length,4);
 }finally{f.cancel()}
});

test('partial archive bytes are not a checkpoint until block hash verified; corrupted block cannot import',async()=>{
 const channel=new Channel(),data=new Uint8Array(16384).fill(7);
 let error,frames=0;const receiver=frameReceiver(channel,()=>{frames++},e=>{error=e});
 const event=data=>channel.dispatchEvent(new MessageEvent('message',{data}));
 event(JSON.stringify({kind:'archive',bytes:data.length}));event(data.buffer);
 await new Promise(r=>setTimeout(r,10));assert.equal(receiver.checkpoint(),null);
 event('block:'+data.length+':'+('0'.repeat(64)));
 await new Promise(r=>setTimeout(r,10));assert.match(error.message,/CHECKSUM/);assert.equal(receiver.checkpoint(),null);assert.equal(frames,0);
 await receiver.dispose();
});
test('archive checkpoint is local and proves exact verified bytes before progress',async()=>{
 const a=new Channel(),b=new Channel();a.other=b;b.other=a;
 const data=new Uint8Array(600000).fill(23),seen=[];let received;
 const receiver=frameReceiver(b,async(kind,blob)=>{received=new Uint8Array(await blob.arrayBuffer())},e=>{throw e});
 await sendFrame(a,'archive',new Blob([data]),(n,total)=>{
  const last=receiver.checkpoint();assert.equal(last.offset,n);assert.match(last.digest,/^[a-f0-9]{64}$/);seen.push(n);
 });
 assert.deepEqual(seen,[262144,524288,600000]);assert.deepEqual(received,data);await receiver.dispose();
});

test('archive resumes after closed channel from last verified local block, discarding only unverified bytes',async()=>{
 const a=new Channel(),b=new Channel(),c=new Channel(),d=new Channel();a.other=b;b.other=a;c.other=d;d.other=c;
 const data=new Uint8Array(760000);for(let i=0;i<data.length;i++)data[i]=i%251;
 let received,oldBytes=0,newBytes=0,recoveries=0,finalFrames=0;
 const receiver=frameReceiver(b,async(kind,blob)=>{finalFrames++;received=new Uint8Array(await blob.arrayBuffer())},e=>{throw e});
 const oldSend=a.send.bind(a),newSend=c.send.bind(c);
 a.send=value=>{if(value instanceof ArrayBuffer)oldBytes+=value.byteLength;oldSend(value);
  if(oldBytes>=262144+32768){a.readyState=b.readyState='closed'}};
 c.send=value=>{if(value instanceof ArrayBuffer)newBytes+=value.byteLength;newSend(value)};
 await sendFrame(a,'archive',new Blob([data]),()=>{},async()=>0,async()=>{
  recoveries++;await receiver.replaceChannel(d);return c;
 });
 assert.equal(recoveries,1);assert.equal(oldBytes,262144+32768);assert.equal(newBytes,data.length-262144);
 assert.equal(finalFrames,1);assert.deepEqual(received,data);await receiver.dispose();
});
test('replacement rejects a forged checkpoint instead of skipping archive bytes',async()=>{
 const a=new Channel(),b=new Channel(),c=new Channel();a.other=b;b.other=a;
 const receiver=frameReceiver(b,()=>{throw Error('unexpected import')},e=>{throw e});
 const oldSend=a.send.bind(a);let oldBytes=0;
 a.send=value=>{if(value instanceof ArrayBuffer)oldBytes+=value.byteLength;oldSend(value);
  if(oldBytes>262144)a.readyState=b.readyState='closed'};
 c.send=value=>{if(typeof value==='string'&&value.startsWith('resume?:'))queueMicrotask(()=>c.dispatchEvent(new MessageEvent('message',{data:'resume!:524288:'+('0'.repeat(64))})))};
 await assert.rejects(sendFrame(a,'archive',new Blob([new Uint8Array(760000)]),()=>{},async()=>0,async()=>c),/SECURITY_CHECKPOINT/);
 await receiver.dispose();
});

test('replacement signaling requires both active participants, bounds one replacement, and rejects unrelated sessions',()=>{
 let now=1;const s=new TransferSignaling(()=>now),third='d'.repeat(64);
 const call=(session,action,extra={})=>s.handle(session,{action,code,...extra});
 call(sid,'create',{sdp,proof});call(other,'join',{sdp,proof});call(sid,'opened');call(other,'opened');
 assert.throws(()=>call(sid,'replaceRequest'));call(sid,'active');assert.throws(()=>call(sid,'replaceRequest'));call(other,'active');
 assert.throws(()=>call(third,'replaceRequest'));call(other,'replaceRequest');
 assert.throws(()=>call(other,'replaceOffer',{sdp,proof}));call(sid,'replaceOffer',{sdp,proof});call(other,'replaceAnswer',{sdp,proof});
 assert.deepEqual(call(sid,'repairPoll').replacement.answer,{sdp,proof});
 now+=90000;assert.equal(call(sid,'repairPoll').replacement,null);assert.throws(()=>call(sid,'replaceRequest'));
});
test('controller resumes actual archive on a fresh same-identity peer after channel closes, keeps explicit import',async()=>{
 const large=new File([new Uint8Array(760000).fill(71)],'large.jpg',{type:'image/jpeg',lastModified:10});
 const data={stories:[a],files:[{key:photo.key,blob:large}]};
 const f=await controllerFixture(1,{dropArchive:true,full:data});
 try{
  await f.start();await f.waitFor(()=>f.visible(f.receiver,'transfer-approve')&&f.visible(f.sender,'transfer-approve'));
  const original=f.receiver.get('transfer-verify-code').textContent;
  f.click(f.receiver,'transfer-approve');f.click(f.sender,'transfer-approve');
  await f.waitFor(()=>f.visible(f.receiver,'transfer-import'));
  assert.equal(f.receiver.get('transfer-verify-code').textContent,original);
  const m=f.metrics();assert.equal(m.reviewed,1);assert.equal(m.oldArchiveBytes,262144+32768);const size=JSON.parse(f.frames.find(x=>typeof x==='string'&&x.includes('"kind":"archive"'))).bytes;assert.equal(m.newArchiveBytes,size-262144);
  assert.equal(f.actions.filter(a=>a[1]==='replaceOffer').length,1);
  assert.equal(f.actions.filter(a=>a[1]==='replaceAnswer').length,1);
  assert.equal(f.peers.length,6); // local pair, STUN pair, authenticated replacement pair
 }finally{f.cancel()}
});

test('step-by-step transfer exposes only relevant actions and confirmed success',async()=>{
 const data={stories:[a],files:[{key:photo.key,blob:new File([new Uint8Array(1024).fill(71)],'photo.jpg',{type:'image/jpeg'})}]};
 const f=await controllerFixture(0,{flow:true,full:data});
 const step=(page,key)=>assert.equal(page.get('transfer-step').textContent,'transfer.flow.'+key);
 try{
  assert.equal(f.visible(f.receiver,'transfer-choice'),true);
  assert.equal(f.visible(f.receiver,'backup-file-actions'),true);
  assert.equal(f.visible(f.receiver,'transfer-import'),false);
  await f.start();
  await f.waitFor(()=>f.visible(f.receiver,'transfer-approve')&&f.visible(f.sender,'transfer-approve'));
  for(const page of [f.receiver,f.sender]){
   step(page,'verify');
   assert.equal(f.visible(page,'transfer-choice'),false);
   assert.equal(f.visible(page,'backup-file-actions'),false);
   assert.equal(f.visible(page,'transfer-verify'),true);
   assert.equal(f.visible(page,'transfer-import'),false);
  }
  f.click(f.sender,'transfer-approve');
  await f.waitFor(()=>!f.visible(f.sender,'transfer-approve'));
  step(f.sender,'verify');
  assert.equal(f.sender.get('transfer-status').textContent,'transfer.status.waitConfirm');
  assert.equal(f.visible(f.receiver,'transfer-approve'),true);
  assert.equal(f.metrics().committed,0);
  f.click(f.receiver,'transfer-approve');
  await f.waitFor(()=>f.visible(f.receiver,'transfer-import')&&f.sender.get('transfer-step').textContent==='transfer.flow.import');
  for(const page of [f.receiver,f.sender]){
   step(page,'import');
   assert.equal(f.visible(page,'transfer-verify'),false);
   assert.equal(f.visible(page,'transfer-approve'),false);
   assert.equal(f.visible(page,'transfer-return'),false);
  }
  assert.equal(f.visible(f.sender,'transfer-import'),false);
  assert.equal(f.sender.get('transfer-status').textContent,'transfer.flow.waitForImport');
  assert.equal(f.metrics().committed,0);
  const peer=f.peers.find(p=>p.role==='receive');
  peer.iceConnectionState='disconnected';peer.connectionState='disconnected';peer.dispatchEvent(new Event('iceconnectionstatechange'));
  assert.equal(f.receiver.get('transfer-status').textContent,'transfer.status.review');
  assert.equal(f.visible(f.receiver,'transfer-connection-status'),true);
  peer.iceConnectionState='connected';peer.connectionState='connected';peer.dispatchEvent(new Event('iceconnectionstatechange'));
  assert.equal(f.visible(f.receiver,'transfer-connection-status'),false);
  assert.equal(f.receiver.get('transfer-status').textContent,'transfer.status.review');
  f.click(f.receiver,'transfer-import');
  await f.waitFor(()=>f.visible(f.receiver,'transfer-return')&&f.visible(f.sender,'transfer-return'));
  assert.equal(f.metrics().committed,1);
  for(const page of [f.receiver,f.sender]){
   step(page,'done');
   assert.equal(f.visible(page,'transfer-import'),false);
   assert.equal(f.visible(page,'transfer-cancel'),false);
   assert.equal(f.visible(page,'transfer-choice'),false);
   f.click(page,'transfer-restart');
   step(page,'choose');
   assert.equal(f.visible(page,'transfer-choice'),true);
   assert.equal(f.visible(page,'backup-file-actions'),true);
  }
 }finally{f.cancel()}
});

async function provePreSession(source,check,AbortController){
 const start=source.indexOf('// A20: a pre-session wait'),end=source.indexOf('async function api(',start);
 check(start>=0&&end>start,'exact production helper');
 const helper=source.slice(start,end);
 const tick=async()=>{for(let i=0;i<30;i++)await Promise.resolve()};
 for(const phase of ['account','certificate'])for(const action of ['timeout','stop']){
  let seq=0,resolveOld,attempts=0,certificates=0,accountOptions;
  const timers=new Map(),held=new Promise(r=>resolveOld=r);
  const account=async options=>{accountOptions=options;attempts++;if(phase==='account'&&attempts===1)await held};
  const cert=async()=>{certificates++;if(phase==='certificate'&&certificates===1)return held;return 'fresh-cert'};
  const factory=new Function('account','createTransferCertificate','AbortController','setTimeout','clearTimeout',
   'let flow=1;'+helper+';return {prepareSession,retirePreSession,advance:()=>++flow};');
  const fixture=factory(account,cert,AbortController,(fn,ms)=>{check(ms===15000,'deadline');timers.set(++seq,fn);return seq},id=>timers.delete(id));
  const pending=fixture.prepareSession(1).then(value=>({value}),error=>({error}));
  await tick();check(attempts===1&&timers.size===1,'one bounded preparation');
  if(action==='timeout')[...timers.values()][0]();else fixture.retirePreSession();
  const result=await pending;check(!!result.error,'no session certificate on failed preflight');
  check(timers.size===0&&accountOptions.signal.aborted,'deadline removed and signal aborted');
  check(!accountOptions.isCurrent(),'retired account guard');
  const run=fixture.advance();
  const blocked=await fixture.prepareSession(run).then(()=>false,()=>true);
  check(blocked&&attempts===1,'no duplicate native work');
  resolveOld('retired-cert');await tick();
  check(certificates===(phase==='certificate'?1:0),'late account cannot start certificate');
  check(await fixture.prepareSession(run)==='fresh-cert','retry gets a fresh certificate');
  check(await fixture.prepareSession(run,false)===null,'discovery verifies account without certificate');
  check(timers.size===0,'no leftover deadline');
 }
}

test('A20: pre-session account/certificate wait expires and retires without adopting old work',async()=>{
 const {readFile}=await import('node:fs/promises');
 const source=await readFile(new URL('./f5-transfer-controller.mjs',import.meta.url),'utf8');
 await provePreSession(source,(value,message)=>assert.ok(value,message),AbortController);
});
