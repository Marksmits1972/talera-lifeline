// Existing Free Worker / existing auth bindings. No new namespace or service.
// A TV object uses a dedicated name prefix and never addresses an account.
import {sameOrigin,shaHex,readSessionCookie} from '../free-10m-auth-pilot/auth-util.mjs';

const response=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{
 'content-type':'application/json; charset=utf-8','cache-control':'private, no-store',
 'x-content-type-options':'nosniff','referrer-policy':'no-referrer'
}});
const unavailable=(status=400)=>response({ok:false,reason:'TV_PAIR_UNAVAILABLE'},status);
async function readBoundedBody(request){
 const limit=16000;
 if(Number(request.headers.get('content-length')||0)>limit||!request.body)throw Error('TV_PAIR_BODY');
 const reader=request.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let total=0,text='';
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   total+=value.byteLength;
   if(total>limit){await reader.cancel();throw Error('TV_PAIR_BODY')}
   text+=decoder.decode(value,{stream:true});
  }
  return JSON.parse(text+decoder.decode());
 }finally{reader.releaseLock()}
}
export async function tvPairingApi(request,env,{namespace,getAccount,sign}){
 if(request.method!=='POST'||!sameOrigin(request)||!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))return unavailable(403);
 try{
  const input=await readBoundedBody(request);
  if(!input||Object.keys(input).sort().join(',')!=='command,locator'||typeof input.locator!=='string'||! /^[a-f0-9]{32}$/.test(input.locator)||!input.command||typeof input.command!=='object')return unavailable();
  const action=input.command.action;
  if(!['create','claim','answer','poll','close','cancel'].includes(action))return unavailable();
  // Authenticated phone actions require a current real TALERA account.
  let actor=null;
  if(['claim','answer','cancel'].includes(action)){
   if(!await getAccount())return unavailable(401);
   actor=await shaHex(readSessionCookie(request));
  }
  // Existing rate object: bound anonymous pairing and polling attempts.
  // Never store/log raw IP or raw pairing credentials as a routing name.
  const ip=request.headers.get('cf-connecting-ip');
  if(!ip||ip.length>80)return unavailable(403);
  const rates=namespace(env,'AUTH_RATES');
  const bucket=await sign(env.AUTH_NAMESPACE_KEY,'tv-pair-rate-v1:'+ip+':'+(action==='create'?'create':'other'));
  if(!await rates.get(rates.idFromName('talera-tv-rate-v1:'+bucket)).hit({limit:action==='create'?6:240,windowMs:60000}))return unavailable(429);
  const accounts=namespace(env,'AUTH_ACCOUNTS');
  const route=await sign(env.AUTH_NAMESPACE_KEY,'tv-pair-object-v1:'+input.locator);
  const result=await accounts.get(accounts.idFromName('talera-free-tv-v1:'+route)).tvPairing(input.locator,actor,input.command);
  return response(result,result.ok?200:409);
 }catch{return unavailable(409)}
}
