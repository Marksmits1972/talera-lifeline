// No Worker upload, deployment, settings mutation, object writes, or rollback.
// This narrowly scoped preparation can create ONLY the empty private EU R2
// temporary bucket explicitly requested by the owner. Existing buckets are
// read-only, including on retries. Future releases must call assertR2ReleaseBindings
// on actual version resources before traffic is switched, in both write modes.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
export const BUCKET='talera-free-whatsapp-temporary';
export const WORKER='talera-free-f5-storage-qa-20261109';
export const ACTIVE_VERSION='a362b6c6-b8db-4ae6-90a6-e61eb132d9e9';
const PREFIX='wa/v1/';
const RULE={id:'wa-expire-v1',enabled:true,conditions:{prefix:PREFIX},deleteObjectsTransition:{condition:{type:'Age',maxAge:7*86400}}};
const sorted=bindings=>[...bindings].sort((a,b)=>a.name.localeCompare(b.name));
export function assertR2ReleaseBindings(before,after,mode){
 assert.ok(['legacy','r2'].includes(mode),'Unsupported WhatsApp write mode');
 assert.equal(before.length,18,'Existing live binding set must contain all 18 original bindings');
 assert.ok(!before.some(b=>['R2_WHATSAPP_MEDIA','WHATSAPP_MEDIA_WRITE_MODE'].includes(b.name)));
 assert.equal(new Set(after.map(b=>b.name)).size,after.length,'Duplicate binding');
 const extra=after.filter(b=>['R2_WHATSAPP_MEDIA','WHATSAPP_MEDIA_WRITE_MODE'].includes(b.name));
 assert.equal(extra.length,2,'Exactly one bucket and one write-mode setting required');
 const bucket=extra.find(b=>b.name==='R2_WHATSAPP_MEDIA');
 assert.equal(bucket?.type,'r2_bucket');assert.equal(bucket.bucket_name,BUCKET);assert.equal(bucket.jurisdiction,'eu');
 const write=extra.find(b=>b.name==='WHATSAPP_MEDIA_WRITE_MODE');
 assert.equal(write?.type,'plain_text');assert.equal(write.text,mode);
 assert.deepEqual(sorted(after.filter(b=>!extra.includes(b))),sorted(before),'Every original binding must be preserved exactly');
}
const expectedExtras=mode=>[{type:'r2_bucket',name:'R2_WHATSAPP_MEDIA',bucket_name:BUCKET,jurisdiction:'eu'},{type:'plain_text',name:'WHATSAPP_MEDIA_WRITE_MODE',text:mode}];
export async function preparePrivateBucket(api,{create=false}={}){
 const worker='/workers/scripts/'+WORKER,root='/r2/buckets',bucket=root+'/'+BUCKET;
 async function state(){
  const [settings,deployment]=await Promise.all([api('GET',worker+'/settings'),api('GET',worker+'/deployments')]);
  const versions=deployment.deployments?.[0]?.versions;
  assert.deepEqual(versions,[{version_id:ACTIVE_VERSION,percentage:100}],'Unexpected live deployment; stop before changing anything');
  assert.equal(settings.bindings?.length,18);
  assert.ok(!settings.bindings.some(b=>b.type==='r2_bucket'));
  for(const mode of ['legacy','r2'])assertR2ReleaseBindings(settings.bindings,[...settings.bindings,...expectedExtras(mode)],mode);
  return {bindings:sorted(settings.bindings),deployment:deployment.deployments[0].id,versions};
 }
 const before=await state();
 const def=await api('GET',root,undefined,'default'),eu=await api('GET',root,undefined,'eu');
 assert.ok(Array.isArray(def.buckets)&&Array.isArray(eu.buckets),'Invalid bucket list');
 assert.ok(!def.buckets.some(b=>b.name===BUCKET&&b.jurisdiction!=='eu'),'Conflicting non-EU bucket: stop');
 let created=false;
 if(!eu.buckets.some(b=>b.name===BUCKET)){
  assert.ok(create,'Target bucket absent; no write authorization');
  await api('POST',root,{name:BUCKET,storageClass:'Standard'},'eu');created=true;
 }
 const verify=await api('GET',bucket,undefined,'eu');
 assert.equal(verify.name,BUCKET);assert.equal(verify.jurisdiction,'eu');assert.equal(verify.storage_class,'Standard');
 const managed=await api('GET',bucket+'/domains/managed',undefined,'eu');
 const custom=await api('GET',bucket+'/domains/custom',undefined,'eu');
 assert.equal(managed.enabled,false,'Public r2.dev access must be disabled');
 assert.deepEqual(custom.domains,[],'No custom domain may be attached');
 let lifecycle=await api('GET',bucket+'/lifecycle',undefined,'eu');
 assert.ok(Array.isArray(lifecycle.rules));
 if(created&&!lifecycle.rules.some(r=>r.id===RULE.id)){
  // New empty dedicated bucket only; preserve any platform default rules.
  await api('PUT',bucket+'/lifecycle',{rules:[...lifecycle.rules,RULE]},'eu');
  lifecycle=await api('GET',bucket+'/lifecycle',undefined,'eu');
 }
 const rule=lifecycle.rules.find(r=>r.id===RULE.id);
 assert.equal(rule?.enabled,true);assert.equal(rule.conditions?.prefix,PREFIX);
 assert.deepEqual(rule.deleteObjectsTransition?.condition,RULE.deleteObjectsTransition.condition);
 assert.ok(lifecycle.rules.every(r=>!r.storageClassTransitions?.length),'No transition to infrequent access');
 assert.deepEqual(await state(),before,'Active Worker must remain exactly unchanged');
 return {created,bucket:BUCKET,jurisdiction:'eu',storageClass:'Standard',publicAccess:false,customDomains:0,lifecycleDays:7,activeVersion:ACTIVE_VERSION,originalBindings:18,workerDeployed:false};
}
// Read-only gate for the later separately approved deployment. The version
// IDs must come from uploads of the SAME immutable green artifact, one per
// write mode. Tags/message bind that upload procedure to its artifact; they
// are not a cryptographic proof of Cloudflare's uploaded bytes in isolation.
export function versionEvidence(candidateSha,archiveSha256,mode){
 assert.match(candidateSha,/^[a-f0-9]{40}$/);assert.match(archiveSha256,/^[a-f0-9]{64}$/);
 assert.ok(['legacy','r2'].includes(mode));
 return {'workers/tag':'talera-r2-'+candidateSha+'-'+mode,'workers/message':'talera-archive-sha256='+archiveSha256};
}
export async function verifyR2VersionPair(api,{candidateSha,archiveSha256,r2Version,legacyVersion,expectedDeploymentId,phase='switch'}){
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
 for(const id of [r2Version,legacyVersion,expectedDeploymentId])assert.match(id,uuid);
 assert.equal(new Set([ACTIVE_VERSION,r2Version,legacyVersion]).size,3,'Two distinct R2-aware versions required');
 assert.ok(['switch','recover'].includes(phase));
 const worker='/workers/scripts/'+WORKER,root='/r2/buckets/'+BUCKET;
 const expectedActive=phase==='switch'?ACTIVE_VERSION:r2Version;
 const target=phase==='switch'?r2Version:legacyVersion;
 async function live(){
  const d=(await api('GET',worker+'/deployments')).deployments?.[0];
  assert.equal(d?.id,expectedDeploymentId,'Live deployment changed; stop');
  assert.deepEqual(d.versions,[{version_id:expectedActive,percentage:100}],'Unexpected active version or traffic split');
 }
 await live();
 const [base,r2,legacy,settings,bucket,managed,custom,lifecycle]=await Promise.all([
  phase==='switch'?api('GET',worker+'/versions/'+ACTIVE_VERSION):Promise.resolve(null),api('GET',worker+'/versions/'+r2Version),
  api('GET',worker+'/versions/'+legacyVersion),api('GET',worker+'/settings'),
  api('GET',root,undefined,'eu'),api('GET',root+'/domains/managed',undefined,'eu'),
  api('GET',root+'/domains/custom',undefined,'eu'),api('GET',root+'/lifecycle',undefined,'eu')
 ]);
 if(phase==='switch')assert.equal(base?.id,ACTIVE_VERSION);
 assert.equal(r2.id,r2Version);assert.equal(legacy.id,legacyVersion);
 // A later recovery must not depend on retention of the old DO-only
 // software version. The currently active verified R2 version is its anchor.
 const original=phase==='switch'?base?.resources?.bindings:settings.bindings?.filter(b=>!['R2_WHATSAPP_MEDIA','WHATSAPP_MEDIA_WRITE_MODE'].includes(b.name));
 assert.ok(Array.isArray(original),'Original version bindings unavailable');
 for(const [mode,version] of [['legacy',legacy],['r2',r2]]){
  const wanted=versionEvidence(candidateSha,archiveSha256,mode);
  for(const [key,value] of Object.entries(wanted))assert.equal(version.annotations?.[key],value,'Artifact tag/message mismatch');
  assertR2ReleaseBindings(original,version.resources?.bindings,mode);
 }
 if(phase==='switch')assert.deepEqual(sorted(settings.bindings),sorted(original),'Original live settings changed');
 else assertR2ReleaseBindings(original,settings.bindings,'r2');
 assert.equal(bucket.name,BUCKET);assert.equal(bucket.jurisdiction,'eu');assert.equal(bucket.storage_class,'Standard');
 assert.equal(managed.enabled,false,'Private bucket required');assert.deepEqual(custom.domains,[]);
 const rule=lifecycle.rules?.find(r=>r.id===RULE.id);
 assert.equal(rule?.enabled,true);assert.equal(rule.conditions?.prefix,PREFIX);
 assert.deepEqual(rule.deleteObjectsTransition?.condition,RULE.deleteObjectsTransition.condition);
 assert.ok(lifecycle.rules.every(r=>!r.storageClassTransitions?.length),'No transition to infrequent access');
 await live();
 // Only a plan, no POST/PUT/rollback. The authorized release must re-run
 // this gate immediately before its existing deployment call.
 return {phase,worker:WORKER,expectedDeploymentId,expectedActive,verifiedVersions:{r2:r2Version,legacy:legacyVersion},
  deployment:{strategy:'percentage',versions:[{version_id:target,percentage:100}]},
  compatibleRecovery:{strategy:'percentage',versions:[{version_id:legacyVersion,percentage:100}]},
  originalBindings:18,targetBindings:20,workerDeployed:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const account=String(process.env.CLOUDFLARE_ACCOUNT_ID||'').trim();
 const token=process.env.CLOUDFLARE_API_TOKEN;
 assert.match(account,/^[a-f0-9]{32}$/i);assert.equal(account,'6a396704721632d6d1889be48213c3a0','Wrong Cloudflare account');assert.ok(token);
 assert.ok(process.env.GITHUB_REF_NAME==='feature/free-f5-library-boundary-20261117');
 const create=process.argv.includes('--create-empty-bucket');
 const verifyPair=process.argv.includes('--verify-version-pair');
 assert.ok(!(create&&verifyPair),'Version verification is strictly read-only');
 const api=async(method,path,body,jurisdiction)=>{
  // In addition to the function-level constraints, fail closed for any mutating API call outside the exact empty bucket.
  if(method!=='GET')assert.ok(create&&((method==='POST'&&path==='/r2/buckets'&&body?.name===BUCKET&&body?.storageClass==='Standard')||(method==='PUT'&&path==='/r2/buckets/'+BUCKET+'/lifecycle'))&&jurisdiction==='eu','Disallowed remote mutation');
  const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...(jurisdiction?{'cf-r2-jurisdiction':jurisdiction}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const j=await r.json();if(!r.ok||!j.success)throw Error(method+' '+path+' HTTP '+r.status+' codes '+(j.errors||[]).map(e=>e.code).join(','));return j.result;
 };
 if(verifyPair){
  const plan=await verifyR2VersionPair(api,{
   candidateSha:process.env.F5_TESTED_SOURCE_SHA,archiveSha256:process.env.F5_TESTED_ARCHIVE_SHA256,
   r2Version:process.env.F5_R2_VERSION,legacyVersion:process.env.F5_R2_COMPATIBLE_RECOVERY_VERSION,
   expectedDeploymentId:process.env.F5_EXPECTED_DEPLOYMENT_ID,phase:process.env.F5_R2_RELEASE_PHASE||'switch'
  });
  console.log('TALERA_R2_VERSION_PAIR_READ_ONLY_PASS',JSON.stringify(plan));
 }else console.log('TALERA_PRIVATE_R2_PREPARATION_PASS',JSON.stringify(await preparePrivateBucket(api,{create})));
}
