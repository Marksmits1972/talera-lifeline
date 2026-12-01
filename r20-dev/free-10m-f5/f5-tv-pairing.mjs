// Temporary signalling for local TV presentation. No media or account records.
// Separate from device transfer: a receiver cannot request a library or import.
import {checkDirectSDP,assertSameFingerprint} from './f5-transfer-transport.mjs';

export const TV_PAIR_TTL_MS=120_000;
const HEX64=/^[a-f0-9]{64}$/;
const HEX32=/^[a-f0-9]{32}$/;
const key='tv-pairing-v1';
const invalid=()=>({ok:false,reason:'TV_PAIR_UNAVAILABLE'});
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const digest=async (purpose,secret)=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('talera-tv-v1:'+purpose+':'+secret)));
const same=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
const exact=(x,fields)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===fields.split(',').sort().join(',');
export async function tvLocator(secret){
 if(typeof secret!=='string'||!HEX64.test(secret))throw Error('TV_PAIR_INVALID');
 return (await digest('locator',secret)).slice(0,32);
}
export async function createTvInvitation(){
 const claim=random(),receiver=random(),locator=await tvLocator(claim);
 return {locator,claim,receiver,qr:'TALERA-TV1:'+claim.toUpperCase()};
}
export function parseTvInvitation(text){
 const match=typeof text==='string'&&/^TALERA-TV1:([A-F0-9]{64})$/.exec(text);
 if(!match)throw Error('TV_PAIR_INVALID');
 return match[1].toLowerCase();
}
// Only a data-channel SDP, with host candidates and one SHA-256 identity.
// No audio/video tracks, relay candidates, custom payload fields or large JSON.
export function validTvSDP(sdp){
 if(typeof sdp!=='string'||sdp.length<1||sdp.length>12000||/[\x00-\x09\x0b\x0c\x0e-\x1f\x7f]/.test(sdp))return false;
 const lines=sdp.split(/\r?\n/).filter(Boolean);
 if(lines.length>128||lines.some(l=>l.length>1024||! /^(?:[vostcib]=|m=application |a=(?:group:BUNDLE |msid-semantic:|ice-options:|ice-ufrag:|ice-pwd:|fingerprint:|setup:|mid:|sctp-port:|max-message-size:|sctpmap:|candidate:|end-of-candidates$|ice-lite$|extmap-allow-mixed$))/.test(l)))return false;
 if(lines.filter(l=>l.startsWith('m=')).length!==1||!lines.some(l=>/^m=application \d+ (?:UDP\/DTLS\/SCTP webrtc-datachannel|DTLS\/SCTP \d+)$/.test(l)))return false;
 try{assertSameFingerprint(sdp,sdp);return checkDirectSDP(sdp,0).host>0}catch{return false}
}
// Storage transaction is supplied by the existing isolated Durable Object.
// External request input never becomes a storage key.
export async function storedTvPairing(storage,locator,actor,command,now=Date.now()){
 if(typeof locator!=='string'||!HEX32.test(locator)||!command||typeof command!=='object')return invalid();
 const action=command.action;
 if(!['create','claim','answer','poll','close','cancel'].includes(action))return invalid();
 if(action==='create'){
  if(!exact(command,'action,claim,receiver,offer')||!HEX64.test(command.claim)||!HEX64.test(command.receiver)||same(command.claim,command.receiver)||await tvLocator(command.claim)!==locator||!validTvSDP(command.offer))return invalid();
 }else if(action==='claim'){
  if(!exact(command,'action,claim')||!HEX64.test(command.claim)||!HEX64.test(actor||'')||await tvLocator(command.claim)!==locator)return invalid();
 }else if(action==='answer'){
  if(!exact(command,'action,answer')||!HEX64.test(actor||'')||!validTvSDP(command.answer))return invalid();
 }else if(action==='cancel'){
  if(!exact(command,'action')||!HEX64.test(actor||''))return invalid();
 }else if(!exact(command,'action,receiver')||!HEX64.test(command.receiver||''))return invalid();
 const claimHash=command.claim?await digest('claim',command.claim):null;
 const receiverHash=command.receiver?await digest('receiver',command.receiver):null;
 return storage.transaction(async txn=>{
  let row=await txn.get(key);
  if(row&&row.expires<=now){await txn.delete(key);await txn.deleteAlarm();row=null}
  if(action==='create'){
   if(row)return invalid();
   const expires=now+TV_PAIR_TTL_MS;
   await txn.put(key,{claimHash,receiverHash,offer:command.offer,expires,controller:null,answer:null});
   await txn.setAlarm(expires);
   return {ok:true,expires};
  }
  if(!row)return invalid();
  if(action==='claim'){
   if(row.controller||!same(row.claimHash,claimHash))return invalid();
   row={...row,claimHash:null,controller:actor};await txn.put(key,row);
   return {ok:true,offer:row.offer,expires:row.expires};
  }
  if(action==='answer'){
   if(!same(row.controller,actor)||row.answer)return invalid();
   await txn.put(key,{...row,answer:command.answer,offer:null});
   return {ok:true};
  }
  if(action==='cancel'){
   if(!same(row.controller,actor))return invalid();
   await txn.delete(key);await txn.deleteAlarm();return {ok:true};
  }
  if(!same(row.receiverHash,receiverHash))return invalid();
  if(action==='close'||row.answer){
   await txn.delete(key);await txn.deleteAlarm();
   return action==='close'?{ok:true}:{ok:true,answer:row.answer};
  }
  return {ok:true,pending:true,expires:row.expires};
 });
}
export async function expireTvPairing(storage,now=Date.now()){
 return storage.transaction(async txn=>{
  const row=await txn.get(key);
  if(!row)return false;
  if(row.expires>now){await txn.setAlarm(row.expires);return true}
  await txn.delete(key);await txn.deleteAlarm();return true;
 });
}
