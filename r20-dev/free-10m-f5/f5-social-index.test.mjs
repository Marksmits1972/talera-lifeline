// Fault injection against the actual F5 gateway and its existing social handler.
// No network, customer data, real session or deployed Durable Object is used.
import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {shaHex} from '../free-10m-auth-pilot/auth-util.mjs';
import {GUEST_DURATION_HOURS} from '../free-10m-social-do/guest-preview-policy.mjs';
// Worker imports reference the runtime base class; all exercised RPCs below
// are explicit synthetic bindings. The real local Worker integration remains
// responsible for Cloudflare runtime and storage contract verification.
const hook=registerHooks({resolve(specifier,context,next){
 if(specifier==='cloudflare:workers')return {url:'data:text/javascript,export class DurableObject {}',shortCircuit:true};
 return next(specifier,context);
}});
const {default:worker}=await import('./f5-worker.mjs');
hook.deregister();
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',other='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const story='c'.repeat(64),origin='https://local-test.invalid';
const ownerSession='1'.repeat(64),otherSession='2'.repeat(64);
const sessionIds=new Map([[await shaHex(ownerSession),owner],[await shaHex(otherSession),other]]);
function fixture(fault){
 const calls=[],records=new Map(),index=new Map(),stories=new Set();
 let fail=fault;
 const ns=get=>({idFromName:name=>name,get});
 const verify=actor=>{if(actor!==owner)throw Error('OWNER_REQUIRED');return {owner_id:owner,story_id:story}};
 const account={
  async rememberSocialStory(id){ calls.push('index-story');assert.equal(id,story);
   if(fail==='story-index')throw Error('STORAGE_UNAVAILABLE');
   stories.add(id);return true},
  async rememberSocialShare(hash,id){calls.push('index-share');assert.equal(id,story);assert.match(hash,/^[a-f0-9]{64}$/);
   if(fail==='share-index')throw Error('STORAGE_UNAVAILABLE');
   if(fail==='share-index-false')return false;
   index.set(hash,id);
   if(fail==='share-index-committed')throw Error('STORAGE_UNAVAILABLE');
   return true},
  async socialShareStory(hash){return index.get(hash)||null}
 };
 const activate=(actor,hash,expiresAt,mode)=>{verify(actor);calls.push('activate-'+mode);
  records.set(hash,{expiresAt,revoked:false});return {ok:true,expiresAt}};
 const home={
  async checkOwner(actor){calls.push('authorize');return verify(actor)},
  async readyShare(actor){calls.push('authorize-ready');verify(actor);return {ready:fail!=='expired-draft'}},
  async startShare(actor,hash,expires){return activate(actor,hash,expires,'whatsapp')},
  async addShare(actor,hash,expires){return activate(actor,hash,expires,'legacy')},
  async revokeShare(actor,hash){
   verify(actor);calls.push('revoke');
   if(fail==='pointer-and-revoke')throw Error('STORAGE_UNAVAILABLE');
   const r=records.get(hash);if(!r)return {ok:false};
   r.revoked=true;return {ok:true,revoked:true}
  }
 };
 const env={
  STAGING_F5_KEY:'3'.repeat(64),STAGING_ACCESS_KEY:'4'.repeat(64),STAGING_SOCIAL_KEY:'5'.repeat(64),AUTH_NAMESPACE_KEY:'synthetic-auth-only-for-unit-test'.repeat(2),DEMO_IDENTITY_KEY:'synthetic-signing-only-for-unit-test'.repeat(2),
  AUTH_STORAGE_JURISDICTION:'local-test',SOCIAL_STORAGE_JURISDICTION:'local-test',
  AUTH_SESSIONS:ns(id=>({async check(){const a=sessionIds.get(id.split(':').at(-1));return a?{id:a}:null}})),
  AUTH_ACCOUNTS:ns(id=>{assert.equal(id.split(':').at(-1),owner,'Unexpected account index write');return account}),
  SOCIAL_MEMORY:ns(id=>{assert.equal(id.split(':').at(-1),story);return home}),
  SOCIAL_POINTER:ns(()=>({async point(id,hash){calls.push('pointer');assert.equal(id,story);assert.ok(records.has(hash));
   if(['pointer-error','pointer-and-revoke'].includes(fail))throw Error('STORAGE_UNAVAILABLE');
   if(fail==='pointer-false')return {ok:false};
   return {ok:true}}}))
 };
 async function post(path,payload,session=ownerSession,extra={}){
  return worker.fetch(new Request(origin+path,{method:'POST',
   headers:{origin,'content-type':'application/json',...(session?{cookie:'talera_sid='+session}:{}),...extra},body:JSON.stringify(payload)}),env);
 }
 return {post,calls,records,index,stories,clearFault:()=>{fail=null}};
}
const modern='/api/memories/'+story+'/shares';
const direct='/__social/memory/'+story+'/share';
for(const fault of ['story-index','share-index','share-index-false','share-index-committed']){
 for(const [path,payload] of [[modern,{consent:true,hours:1}],[direct,{mode:'whatsapp',hours:1}],[direct,{}]]){
  test('failed owner index leaves no active capability or pointer: '+fault+' '+(path===modern?'modern':'direct '+(payload.mode||'legacy')),async()=>{
   const f=fixture(fault),r=await f.post(path,payload);
   assert.equal(r.status,503);
   const p=await r.json();assert.equal(p.link,undefined);assert.equal(p.id,undefined);
   assert.equal(f.records.size,0);
   assert.ok(!f.calls.some(c=>c.startsWith('activate')||c==='pointer'||c==='revoke'));
  });
 }
}
test('guest and other-account requests cannot write the owner index',async()=>{
 for(const s of ['',otherSession]){
  const f=fixture(),r=await f.post(direct,{mode:'whatsapp',hours:1},s,{'x-qa-account':owner,'x-qa-signature':'0'.repeat(64)});
  assert.equal(r.status,403);
  assert.equal(f.index.size,0);assert.equal(f.records.size,0);
  assert.ok(!f.calls.some(c=>c.startsWith('index')));
 }
});
test('expired WhatsApp draft never reserves an index or creates a share',async()=>{
 for(const [path,status,payload] of [[modern,409,{consent:true,hours:1}],[direct,503,{mode:'whatsapp',hours:1}]]){
  const f=fixture('expired-draft'),r=await f.post(path,payload);
  assert.equal(r.status,status);
  assert.equal(f.index.size,0);assert.equal(f.records.size,0);
  assert.ok(!f.calls.some(c=>c.startsWith('index')));
 }
});
for(const [path,payload,mode] of [[modern,{consent:true,hours:1},'whatsapp'],[direct,{},'legacy']]){
 test('successful '+mode+' share retains normal token, expiry and revocation index',async()=>{
  const f=fixture(),start=Date.now(),r=await f.post(path,payload);
  assert.equal(r.status,200);
  const p=await r.json(),raw=path===modern?p.id:p.link.split('/').at(-1),hash=await shaHex(raw);
  assert.match(raw,/^[a-f0-9]{64}$/);
  assert.equal(f.index.get(hash),story);
  assert.deepEqual(f.calls,[...(mode==='whatsapp'?['authorize-ready','authorize-ready']:['authorize']),'index-story','index-share','activate-'+mode,'pointer']);
  assert.ok(Math.abs(p.expiresAt-start-(mode==='whatsapp'?GUEST_DURATION_HOURS:1)*3600000)<60000);
  assert.equal(f.records.get(hash).revoked,false);
 });
}
for(const fault of ['pointer-false','pointer-error','pointer-and-revoke']){
 test('pointer failure returns no raw link and retains owner revocation recovery: '+fault,async()=>{
  const f=fixture(fault),r=await f.post(modern,{consent:true,hours:1});
  assert.equal(r.status,503);
  assert.equal((await r.json()).link,undefined);
  assert.equal(f.index.size,1);
  const [hash]=f.index.keys();
  assert.ok(f.calls.includes('revoke'));
  if(fault!=='pointer-and-revoke')assert.equal(f.records.get(hash).revoked,true);
  f.clearFault();
  assert.equal((await f.post('/api/shares/'+hash+'/revoke',{})).status,200);
  assert.equal(f.records.get(hash).revoked,true);
 });
}
