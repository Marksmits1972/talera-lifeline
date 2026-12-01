import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTvInvitation,parseTvInvitation,tvLocator,validTvSDP,storedTvPairing,expireTvPairing,TV_PAIR_TTL_MS} from '../f5-tv-pairing.mjs';
import {tvPairingApi} from '../f5-tv-api.mjs';
import {namespacedHash} from '../../free-10m-auth-pilot/auth-util.mjs';

const sdp=[
 'v=0','o=- 123 2 IN IP4 127.0.0.1','s=-','t=0 0','a=group:BUNDLE 0','m=application 9 UDP/DTLS/SCTP webrtc-datachannel','c=IN IP4 0.0.0.0',
 'a=ice-ufrag:abcd','a=ice-pwd:abcdefghijklmno','a=fingerprint:sha-256 '+Array(32).fill('AB').join(':'),
 'a=setup:actpass','a=mid:0','a=sctp-port:5000','a=candidate:1 1 udp 2122260223 192.168.1.8 54321 typ host','a=end-of-candidates',''
].join('\r\n');
const actor='a'.repeat(64),other='b'.repeat(64),now=100000;
class Storage{
 data=new Map();alarm=null;
 async transaction(fn){return fn(this)}
 async get(k){return structuredClone(this.data.get(k))}
 async put(k,v){this.data.set(k,structuredClone(v))}
 async delete(k){this.data.delete(k)}
 async setAlarm(v){this.alarm=v}
 async deleteAlarm(){this.alarm=null}
}
async function fixture(){
 const inv=await createTvInvitation(),storage=new Storage();
 const call=(cmd,user=null,t=now)=>storedTvPairing(storage,inv.locator,user,cmd,t);
 const create={action:'create',claim:inv.claim,receiver:inv.receiver,offer:sdp};
 return {inv,storage,call,create};
}
test('distinct TV QR, high entropy, no legacy-transfer acceptance',async()=>{
 const a=await createTvInvitation(),b=await createTvInvitation();
 assert.notEqual(a.claim,b.claim);assert.notEqual(a.claim,a.receiver);
 assert.equal(parseTvInvitation(a.qr),a.claim);assert.equal(await tvLocator(a.claim),a.locator);
 assert.throws(()=>parseTvInvitation('TALERA1:'+a.claim));
 assert.throws(()=>parseTvInvitation(a.qr+' '));
});
test('SDP host-only, datachannel only, strict size and identity',()=>{
 assert.equal(validTvSDP(sdp),true);
 for(const bad of [sdp.replace('typ host','typ relay'),sdp.replace('typ host','typ srflx'),sdp.replace('typ host','typ prflx'),sdp.replace('typ host','typ unknown'),sdp.replace(/a=candidate:.*\r\n/,''),sdp+'m=video 9 UDP/TLS/RTP/SAVPF 96\r\n',sdp.replace('sha-256','sha-1'),sdp+'a=personal-memory:secret\r\n',sdp+'x'.repeat(12000)])assert.equal(validTvSDP(bad),false,bad.slice(-100));
});
test('single-use authenticated claim, bound answer, protected polling, deletion on consumption',async()=>{
 const {inv,storage,call,create}=await fixture();
 assert.equal((await call(create)).ok,true);
 assert.equal(storage.alarm,now+TV_PAIR_TTL_MS);
 assert.equal(JSON.stringify([...storage.data]).includes(inv.receiver),false);
 assert.equal(JSON.stringify([...storage.data]).includes(inv.claim),false);
 assert.equal((await call(create)).ok,false);
 assert.equal((await call({action:'claim',claim:inv.claim})).ok,false);
 assert.equal((await call({action:'claim',claim:inv.claim},actor)).offer,sdp);
 assert.equal((await call({action:'claim',claim:inv.claim},other)).ok,false);
 assert.equal((await call({action:'answer',answer:sdp},other)).ok,false);
 assert.equal((await call({action:'poll',receiver:inv.claim})).ok,false);
 assert.equal((await call({action:'poll',receiver:inv.receiver})).pending,true);
 assert.equal((await call({action:'answer',answer:sdp},actor)).ok,true);
 assert.equal((await call({action:'answer',answer:sdp},actor)).ok,false);
 assert.equal((await call({action:'poll',receiver:inv.receiver})).answer,sdp);
 assert.equal(storage.data.size,0);assert.equal(storage.alarm,null);
 assert.equal((await call({action:'poll',receiver:inv.receiver})).ok,false);
});
test('cancel, close and expiry remove all pairing material',async()=>{
 for(const method of ['cancel','close','expiry']){
  const {inv,storage,call,create}=await fixture();await call(create);
  await call({action:'claim',claim:inv.claim},actor);
  if(method==='cancel'){assert.equal((await call({action:'cancel'},other)).ok,false);assert.equal((await call({action:'cancel'},actor)).ok,true)}
  if(method==='close')assert.equal((await call({action:'close',receiver:inv.receiver})).ok,true);
  if(method==='expiry')assert.equal(await expireTvPairing(storage,now+TV_PAIR_TTL_MS),true);
  assert.equal(storage.data.size,0);assert.equal(storage.alarm,null);
 }
});
test('reject arbitrary data and wrong locator; exact deadline is expired',async()=>{
 const {inv,call,create}=await fixture();
 assert.equal((await call({...create,media:'private'})).ok,false);
 assert.equal((await call({...create,claim:other})).ok,false);
 await call(create);
 assert.equal((await call({action:'claim',claim:inv.claim},actor,now+TV_PAIR_TTL_MS)).ok,false);
});
test('API denies cross-origin, unsigned controller and requests beyond rate cap before accessing TV object',async()=>{
 const {inv,create}=await fixture();let accesses=0,allowed=true,loggedIn=false;
 const env={AUTH_NAMESPACE_KEY:'s'.repeat(64)};
 const namespace=(_,name)=>({idFromName:id=>id,get:id=>name==='AUTH_RATES'?{hit:async()=>allowed}:{tvPairing:async()=>{accesses++;assert.match(id,/^talera-free-tv-v1:[a-f0-9]{64}$/);return {ok:true}}}});
 const options={namespace,getAccount:async()=>loggedIn?{id:'account'}:null,sign:namespacedHash};
 const req=(command,origin='https://talera.example')=>new Request('https://talera.example/api/tv-pairing',{method:'POST',headers:{origin,'content-type':'application/json','cf-connecting-ip':'192.0.2.1',cookie:'talera_sid='+actor},body:JSON.stringify({locator:inv.locator,command})});
 assert.equal((await tvPairingApi(req(create,'https://evil.example'),env,options)).status,403);
 assert.equal((await tvPairingApi(req({action:'claim',claim:inv.claim}),env,options)).status,401);
 allowed=false;assert.equal((await tvPairingApi(req(create),env,options)).status,429);
 assert.equal(accesses,0);
 allowed=true;const res=await tvPairingApi(req(create),env,options);assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'private, no-store');assert.equal(accesses,1);
 loggedIn=true;assert.equal((await tvPairingApi(req({action:'claim',claim:inv.claim}),env,options)).status,200);
});
