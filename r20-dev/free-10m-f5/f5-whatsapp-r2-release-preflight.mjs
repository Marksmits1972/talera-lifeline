// No Worker upload, deployment, settings mutation, object writes, or rollback.
// This narrowly scoped preparation can create ONLY the empty private EU R2
// temporary bucket explicitly requested by the owner. Existing buckets are
// read-only, including on retries. Future releases must call assertR2ReleaseBindings
// on actual version resources before traffic is switched, in both write modes.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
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
// Pure configuration preparation for both versions of the SAME immutable
// package. No deployment, network call, or secret value. The final API
// resources must still pass assertR2ReleaseBindings before any traffic switch.
export function prepareR2ReleaseConfig(source,original,mode){
 assert.ok(['legacy','r2'].includes(mode),'Unsupported WhatsApp write mode');
 const c=structuredClone(source);
 assert.deepEqual(Object.keys(c).sort(),['name','main','compatibility_date','workers_dev','send_email','assets','r2_buckets','durable_objects','migrations','vars'].sort(),'Unexpected staging configuration change');
 assert.equal(c.name,'talera-free-f5-combined-stage-20261108');
 assert.equal(c.main,'./f5-worker.mjs');
 assert.equal(c.assets?.binding,'ASSETS');
 assert.equal(c.assets.directory,'../free-10m-delivery/public');
 assert.ok(!c.d1_databases?.length&&!c.services?.length,'Unexpected data service');
 const classes={AUTH_ACCOUNTS:'FreeAuthAccount',AUTH_EMAILS:'FreeAuthEmail',
  AUTH_HANDLES:'FreeAuthHandle',AUTH_SESSIONS:'FreeAuthSession',AUTH_RATES:'FreeAuthRate',
  SOCIAL_MEMORY:'FreeSocialMemory',SOCIAL_POINTER:'FreeSocialSharePointer'};
 const vars=['AUTH_STORAGE_JURISDICTION','SOCIAL_STORAGE_JURISDICTION','F5_EASY_INVITE_SHA256','F5_EASY_INVITE_EXPIRES'];
 const secrets=['AUTH_NAMESPACE_KEY','DEMO_IDENTITY_KEY','GEONAMES_USERNAME','STAGING_ACCESS_KEY','STAGING_F5_KEY','STAGING_SOCIAL_KEY'];
 const schema={ASSETS:'assets',...Object.fromEntries(Object.keys(classes).map(n=>[n,'durable_object_namespace'])),
  ...Object.fromEntries(vars.map(n=>[n,'plain_text'])),...Object.fromEntries(secrets.map(n=>[n,'secret_text']))};
 assert.equal(original.length,18);
 assert.equal(new Set(original.map(x=>x.name)).size,18);
 assert.deepEqual(original.map(x=>[x.name,x.type]).sort(),Object.entries(schema).sort());
 const by=Object.fromEntries(original.map(x=>[x.name,x]));
 assert.deepEqual(c.durable_objects?.bindings?.map(x=>[x.name,x.class_name]).sort(),Object.entries(classes).sort());
 for(const [name,className] of Object.entries(classes)){
  assert.equal(by[name].class_name,className);
  assert.ok(by[name].namespace_id,'Missing original Durable Object namespace');
 }
 for(const name of vars)assert.ok(typeof by[name].text==='string'&&by[name].text.length,'Missing approved live variable');
 assert.equal(by.AUTH_STORAGE_JURISDICTION.text,'eu');
 assert.equal(by.SOCIAL_STORAGE_JURISDICTION.text,'eu');
 assert.deepEqual(Object.keys(c.vars).sort(),[...vars,'WHATSAPP_MEDIA_WRITE_MODE','TALERA_RESET_FROM'].sort());
 assert.deepEqual(c.send_email?.map(x=>x.name),['EMAIL']);
 assert.equal(c.r2_buckets?.length,1);
 const bucket=c.r2_buckets[0];
 assert.equal(bucket.binding,'R2_WHATSAPP_MEDIA');
 assert.equal(bucket.bucket_name,BUCKET);
 assert.equal(bucket.jurisdiction,'eu');
 // The existing QA Worker already owns its DO namespaces and migration tag.
 c.name=WORKER;delete c.send_email;
 c.vars={...Object.fromEntries(vars.map(n=>[n,by[n].text])),WHATSAPP_MEDIA_WRITE_MODE:mode};
 c.migrations=[{tag:'free-f5-storage-iphone-qa-20261109-v1',new_sqlite_classes:Object.values(classes)}];
 c.keep_vars=true;
 assertR2ReleaseBindings(original,[...original,...expectedExtras(mode)],mode);
 return c;
}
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
// Read-only existing bucket verification is also used after a version upload.
// The initial creation guard above intentionally remains restricted to an
// untouched Worker with its original 18 settings.
export async function verifyExistingPrivateBucket(api){
 const root='/r2/buckets',bucketPath=root+'/'+BUCKET;
 const [def,eu,bucket,managed,custom,lifecycle]=await Promise.all([
  api('GET',root,undefined,'default'),api('GET',root,undefined,'eu'),
  api('GET',bucketPath,undefined,'eu'),api('GET',bucketPath+'/domains/managed',undefined,'eu'),
  api('GET',bucketPath+'/domains/custom',undefined,'eu'),api('GET',bucketPath+'/lifecycle',undefined,'eu')
 ]);
 assert.ok(Array.isArray(def.buckets)&&Array.isArray(eu.buckets));
 assert.ok(!def.buckets.some(b=>b.name===BUCKET&&b.jurisdiction!=='eu'),'Conflicting non-EU bucket');
 assert.ok(eu.buckets.some(b=>b.name===BUCKET),'Dedicated EU bucket missing');
 assert.equal(bucket.name,BUCKET);assert.equal(bucket.jurisdiction,'eu');assert.equal(bucket.storage_class,'Standard');
 assert.equal(managed.enabled,false,'Private bucket required');assert.deepEqual(custom.domains,[]);
 const rule=lifecycle.rules?.find(r=>r.id===RULE.id);
 assert.equal(rule?.enabled,true);assert.equal(rule.conditions?.prefix,PREFIX);
 assert.deepEqual(rule.deleteObjectsTransition?.condition,RULE.deleteObjectsTransition.condition);
 assert.ok(lifecycle.rules.every(r=>!r.storageClassTransitions?.length),'No transition to infrequent access');
 return {bucket:BUCKET,jurisdiction:'eu',storageClass:'Standard',publicAccess:false,lifecycleDays:7,workerDeployed:false};
}
export async function verifyR2VersionPair(api,{candidateSha,archiveSha256,r2Version,legacyVersion,expectedDeploymentId,phase='switch'}){
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
 for(const id of [r2Version,legacyVersion,expectedDeploymentId])assert.match(id,uuid);
 assert.equal(new Set([ACTIVE_VERSION,r2Version,legacyVersion]).size,3,'Two distinct R2-aware versions required');
 assert.ok(['switch','recover'].includes(phase));
 const worker='/workers/scripts/'+WORKER;
 const expectedActive=phase==='switch'?ACTIVE_VERSION:r2Version;
 const target=phase==='switch'?r2Version:legacyVersion;
 async function live(){
  const [deployment,sub,versions]=await Promise.all([api('GET',worker+'/deployments'),api('GET',worker+'/subdomain'),api('GET',worker+'/versions')]);
  const d=deployment.deployments?.[0];
  assert.equal(d?.id,expectedDeploymentId,'Live deployment changed; stop');
  assert.deepEqual(d.versions,[{version_id:expectedActive,percentage:100}],'Unexpected active version or traffic split');
  assert.equal(sub.enabled,true);assert.equal(sub.previews_enabled,false,'Extra version URLs must remain disabled');
  const latest=versions.items?.[0]?.id;
  assert.ok([r2Version,legacyVersion].includes(latest),'Unrecognized latest uploaded version');
  return latest;
 }
 const latest=await live();
 const [base,r2,legacy,settings]=await Promise.all([
  phase==='switch'?api('GET',worker+'/versions/'+ACTIVE_VERSION):Promise.resolve(null),api('GET',worker+'/versions/'+r2Version),
  api('GET',worker+'/versions/'+legacyVersion),api('GET',worker+'/settings')
 ]);
 if(phase==='switch')assert.equal(base?.id,ACTIVE_VERSION);
 assert.equal(r2.id,r2Version);assert.equal(legacy.id,legacyVersion);
 // Deployment determines active software, not the general settings endpoint.
 // That endpoint reflected the most recently uploaded (inactive) version
 // in the actual Cloudflare preparation on 02-12-2026.
 const original=phase==='switch'?base?.resources?.bindings:r2.resources?.bindings?.filter(b=>!['R2_WHATSAPP_MEDIA','WHATSAPP_MEDIA_WRITE_MODE'].includes(b.name));
 assert.ok(Array.isArray(original),'Original version bindings unavailable');
 for(const [mode,version] of [['legacy',legacy],['r2',r2]]){
  const wanted=versionEvidence(candidateSha,archiveSha256,mode);
  for(const [key,value] of Object.entries(wanted))assert.equal(version.annotations?.[key],value,'Artifact tag/message mismatch');
  assertR2ReleaseBindings(original,version.resources?.bindings,mode);
 }
 assert.deepEqual(sorted(settings.bindings),sorted((latest===r2Version?r2:legacy).resources.bindings),'Latest uploaded version settings changed');
 await verifyExistingPrivateBucket(api);
 assert.equal(await live(),latest,'New version appeared during verification');
 // Only a plan, no POST/PUT/rollback. The authorized release must re-run
 // this gate immediately before its existing deployment call.
 return {phase,worker:WORKER,expectedDeploymentId,expectedActive,latestUploaded:latest,verifiedVersions:{r2:r2Version,legacy:legacyVersion},
  deployment:{strategy:'percentage',versions:[{version_id:target,percentage:100}]},
  compatibleRecovery:{strategy:'percentage',versions:[{version_id:legacyVersion,percentage:100}]},
  originalBindings:18,targetBindings:20,workerDeployed:false};
}
// Gate the future release against the existing exact-candidate workflow. No
// release, upload or rerun is performed here. Recovery deliberately does not
// depend on GitHub Actions availability or artifact retention.

// Inspect a previously deployed R2 version on the existing Worker before a
// separate approval. This function never changes traffic or storage.
export async function verifyExistingR2Recovery(api,{expectedDeploymentId,active,recovery}){
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
 for(const id of [expectedDeploymentId,active.id,recovery.id])assert.match(id,uuid);
 assert.notEqual(active.id,recovery.id,'Recovery must target a distinct version');
 const worker='/workers/scripts/'+WORKER;
 const traffic=id=>[{version_id:id,percentage:100}];
 const matchesTraffic=(deployment,id)=>isDeepStrictEqual(deployment?.versions,traffic(id));
 async function verifyDeployments(){
  const {deployments}=await api('GET',worker+'/deployments');
  const current=deployments?.[0];
  assert.equal(current?.id,expectedDeploymentId,'Live deployment changed; stop');
  assert.ok(matchesTraffic(current,active.id),'Unexpected active version or traffic split');
  assert.ok(deployments.slice(1).some(d=>matchesTraffic(d,recovery.id)),'Recovery version was not found in prior full deployments');
 }
 await verifyDeployments();
 const [live,previous,subdomain]=await Promise.all([
  api('GET',worker+'/versions/'+active.id),
  api('GET',worker+'/versions/'+recovery.id),
  api('GET',worker+'/subdomain')
 ]);
 assert.equal(subdomain.enabled,true,'Existing Worker origin must be enabled');
 assert.equal(subdomain.previews_enabled,false,'Worker previews must remain disabled');
 for(const [intent,version] of [[active,live],[recovery,previous]]){
  assert.equal(version.id,intent.id,'Unexpected Worker version');
  const expected=versionEvidence(intent.candidateSha,intent.archiveSha256,'r2');
  for(const [name,value] of Object.entries(expected))assert.ok(version.annotations?.[name]===value,'Version provenance does not match');
  const bindings=version.resources?.bindings;
  assert.equal(bindings?.length,20,'Original bindings missing');
  assert.equal(new Set(bindings.map(binding=>binding.name)).size,20,'Duplicate binding');
  const bucket=bindings.find(binding=>binding.name==='R2_WHATSAPP_MEDIA');
  assert.ok(bucket?.type==='r2_bucket'&&bucket.bucket_name===BUCKET&&bucket.jurisdiction==='eu','Incorrect private media storage binding');
  const mode=bindings.find(binding=>binding.name==='WHATSAPP_MEDIA_WRITE_MODE');
  assert.ok(mode?.type==='plain_text'&&mode.text==='r2','Recovery must preserve the R2 write mode');
  assert.ok(version.resources?.script_runtime,'Missing Worker runtime settings');
 }
 assert.ok(isDeepStrictEqual(sorted(live.resources.bindings),sorted(previous.resources.bindings)),'Recovery changes a Worker binding');
 assert.ok(isDeepStrictEqual(live.resources.script_runtime,previous.resources.script_runtime),'Recovery changes Worker runtime settings');
 await verifyDeployments();
 return {worker:WORKER,expectedDeploymentId,activeVersion:active.id,recoveryVersion:recovery.id,bindings:20,writeMode:'r2',workerDeployed:false};
}

export const CANDIDATE_BRANCH='feature/free-f5-library-boundary-20261117';
const CANDIDATE_WORKFLOW='TALERA Free F5 - isolated single-origin integration tests';
const PACKAGE_JOB='Build and archive the exact TALERA Free candidate once';
const HOME_JOB='Verify exact existing Mine sheet swipe, Chromium and WebKit (no publish)';
const PRIMARY_JOB='F5 - real local Worker, seven DOs, existing PWA anonymous shell';
const VERIFY_STEP='Verify exact commit and package SHA256 before independent tests';
const REQUIRED_JOBS=[
 [PACKAGE_JOB,'Archive allowlisted anonymous software outputs and bind to exact commit','TALERA_CANDIDATE_ARCHIVE_SHA256'],
 [PRIMARY_JOB,VERIFY_STEP,'TALERA_TESTS_USE_EXACT_CANDIDATE_SHA256'],
 ['Audit original local story delete method in same TALERA code',VERIFY_STEP,'TALERA_TESTS_USE_EXACT_CANDIDATE_SHA256'],
 ['Diagnose real TALERA account confirmation button in SAME app',VERIFY_STEP,'TALERA_TESTS_USE_EXACT_CANDIDATE_SHA256'],
 [HOME_JOB,'Verify the exact built archive before actual same-origin Home gestures','TALERA_HOME_SHEET_EXACT_CANDIDATE_SHA256'],
 ['Verify retired automatic cleanup and guest library isolation on exact TALERA Home',VERIFY_STEP,'TALERA_TESTS_USE_EXACT_CANDIDATE_SHA256'],
 ['Verify secure guest playback in the same Free package (Chromium and WebKit)',VERIFY_STEP,'TALERA_TESTS_USE_EXACT_CANDIDATE_SHA256']
];
const CURRENT_RELEASE_JOBS=new Set(['Verify the selected green TALERA package for release','Publish the verified TALERA package to the existing test link']);
const SELECTED_RELEASE_PREFIX='Prepare TALERA QA pinned release ';
export function parsePinnedReleaseSelection(message){
 const fields=String(message).split(' ');
 assert.ok(String(message).startsWith(SELECTED_RELEASE_PREFIX));
 const m=/^Prepare TALERA QA pinned release ([1-9][0-9]*) ([a-f0-9]{40}) ([a-f0-9]{64}) ([a-f0-9]{64}) ([1-9][0-9]*) ([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}) ([a-f0-9]{40})$/.exec(message);
 assert.ok(m&&m[0]===message&&fields.length===12,'Invalid exact release selection');
 const [,runId,candidateSha,archiveSha256,zipSha256,artifactId,expectedDeploymentId,activeSha]=m;
 return {runId,candidateSha,archiveSha256,zipSha256,artifactId,expectedDeploymentId,activeSha};
}
// Require forward-only ancestry from the exact live source through the selected
// source and approved controller to the current branch; no ref mutation.
export async function verifySelectedReleaseLineage(get,{candidateSha,activeSha,controlSha}){
 for(const sha of [candidateSha,activeSha,controlSha])assert.match(sha,/^[a-f0-9]{40}$/);
 assert.notEqual(activeSha,candidateSha,'Selected source is already active');
 const ref=await get('/git/ref/heads/'+CANDIDATE_BRANCH);
 const head=ref.object.sha;assert.match(head,/^[a-f0-9]{40}$/);
 const ancestor=async(base,tip)=>{
  if(base===tip)return;
  const c=await get('/compare/'+base+'...'+tip);
  assert.equal(c.base_commit?.sha,base,'Unexpected comparison base');
  assert.equal(c.merge_base_commit?.sha,base,'Selected release is not on the forward development lineage');
  assert.equal(c.status,'ahead');assert.equal(c.behind_by,0);assert.ok(c.ahead_by>0);
 };
 await ancestor(activeSha,candidateSha);
 await ancestor(candidateSha,controlSha);
 await ancestor(controlSha,head);
 return {candidateSha,activeSha,controlSha,head};
}
// A prior protected release may be denied/cancelled before a runner starts.
// Accept only explicit evidence of no runner and no executed steps; never a
// failed or partially executed deployment, and never an unfinished run.
const neverStartedProtectedRelease=j=>j.name==='Publish the verified TALERA package to the existing test link'&&j.status==='completed'&&['cancelled','failure','skipped'].includes(j.conclusion)&&(j.runner_id===null&&j.runner_name===null||j.runner_id===0&&j.runner_name==='')&&Array.isArray(j.steps)&&j.steps.length===0;
export async function verifyGreenCandidate(get,{candidateSha,archiveSha256,zipSha256,runId,artifactId,currentReleaseRunId,selectedRelease=false}){
 const sameRun=currentReleaseRunId!==undefined;
 assert.ok(!sameRun||!selectedRelease,'Conflicting release modes');
 let selectedConclusion;
 if(sameRun)assert.equal(String(runId),String(currentReleaseRunId),'Release must use its own exact run');
 assert.match(candidateSha,/^[a-f0-9]{40}$/);assert.match(archiveSha256,/^[a-f0-9]{64}$/);assert.match(zipSha256,/^[a-f0-9]{64}$/);
 for(const id of [runId,artifactId])assert.match(String(id),/^[1-9][0-9]*$/);
 const root='/actions/runs/'+runId;
 async function run(){
  const r=await get(root);
  assert.equal(String(r.id),String(runId));assert.equal(r.head_sha,candidateSha);
  assert.equal(r.head_branch,CANDIDATE_BRANCH);assert.equal(r.name,CANDIDATE_WORKFLOW);
  assert.equal(r.path,'.github/workflows/talera-free-f5-integration.yml');
  if(sameRun){
   assert.equal(r.event,'push');
   assert.equal(r.head_commit?.message,'Prepare TALERA QA release');
   assert.equal(r.status,'in_progress');
  }else{
   assert.equal(r.status,'completed');
   if(selectedRelease){
    assert.ok(['success','failure','cancelled'].includes(r.conclusion),'Selected candidate run is not closed');
    if(selectedConclusion!==undefined)assert.equal(r.conclusion,selectedConclusion,'Selected run conclusion changed');
    selectedConclusion=r.conclusion;
   }else assert.equal(r.conclusion,'success','Exact candidate is not fully green');
  }
  assert.ok(Number.isInteger(r.run_attempt)&&r.run_attempt>0);
  return r.run_attempt;
 }
 const attempt=await run();
 const [{jobs,total_count:jobCount},{artifacts,total_count:artifactCount}]=await Promise.all([
  get(root+'/jobs?filter=latest&per_page=100'),get(root+'/artifacts?name=talera-free-f5-candidate-package&per_page=100')
 ]);
 assert.equal(jobs.length,jobCount,'Incomplete job evidence');assert.equal(artifactCount,1);assert.equal(artifacts.length,1);
 const closedWithoutRunner=selectedRelease?jobs.filter(neverStartedProtectedRelease):[];
 if(selectedRelease&&selectedConclusion!=='success')assert.equal(closedWithoutRunner.filter(j=>j.conclusion!=='skipped').length,1,'Only a never-started protected release may explain a non-green run');
 assert.ok(closedWithoutRunner.length<=1,'Duplicate protected release jobs');
 const judged=sameRun?jobs.filter(j=>!CURRENT_RELEASE_JOBS.has(j.name)):jobs.filter(j=>!closedWithoutRunner.includes(j));
 if(sameRun)assert.ok(jobs.filter(j=>CURRENT_RELEASE_JOBS.has(j.name)).every(j=>!j.conclusion||['success','skipped'].includes(j.conclusion)),'Release job previously failed');
 assert.ok(judged.every(j=>j.status==='completed'&&['success','skipped'].includes(j.conclusion)),'Red or incomplete job');
 assert.ok(judged.filter(j=>/^(Publish|Restore|Prepare only the empty private|Complete exact green R2|Prepare exact green R2 and TV)/.test(j.name)).every(j=>j.conclusion==='skipped'),'Candidate run must not mutate infrastructure');
 const artifact=artifacts[0];
 assert.equal(artifact.name,'talera-free-f5-candidate-package');assert.equal(String(artifact.id),String(artifactId));
 assert.equal(artifact.expired,false);assert.equal(artifact.digest,'sha256:'+zipSha256);
 assert.equal(artifact.workflow_run?.head_sha,candidateSha);assert.equal(String(artifact.workflow_run?.id),String(runId));
 for(const [name,step,marker] of REQUIRED_JOBS){
  const found=jobs.filter(j=>j.name===name);assert.equal(found.length,1,'Missing or duplicate job: '+name);
  const j=found[0];assert.equal(j.conclusion,'success',name);
  assert.equal(j.steps?.find(s=>s.name===step)?.conclusion,'success',name+' exact archive verification');
  if(name===PRIMARY_JOB){
   assert.equal(j.steps?.find(s=>s.name==='Verify same local Worker WhatsApp R2 transition and rollback')?.conclusion,'success','Missing R2 integration');
   assert.equal(j.steps?.find(s=>s.name==='Verify same TALERA TV pairing with normal Chromium autoplay and WebKit')?.conclusion,'success','Missing TV integration');
  }
  if(name===PACKAGE_JOB)assert.equal(j.steps?.find(s=>s.name==='Retain immutable exact candidate for independent tests and explicit release')?.conclusion,'success');
  const log=await get('/actions/jobs/'+j.id+'/logs',true);
  // Match actual emitted log output, not the shell command printed beforehand.
  assert.ok(log.split('\n').some(line=>line.endsWith('Z '+marker+'='+archiveSha256+' SOURCE='+candidateSha)),'Missing exact archive evidence: '+name);
 }
 assert.equal(await run(),attempt,'CI rerun started while verifying; recheck first');
 return {candidateSha,archiveSha256,zipSha256,runId:String(runId),artifactId:String(artifactId),attempt,greenJobs:REQUIRED_JOBS.length,workerDeployed:false};
}
async function githubCandidateGate(currentReleaseRunId){
 const token=process.env.GH_TOKEN;assert.ok(token,'GitHub read token required');
 const get=async(path,raw=false)=>{
  const response=await fetch('https://api.github.com/repos/Marksmits1972/talera-lifeline'+path,{
   headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(60000)
  });
  assert.equal(response.status,200,'GitHub evidence read failed');return raw?response.text():response.json();
 };
 return verifyGreenCandidate(get,{candidateSha:process.env.F5_TESTED_SOURCE_SHA,archiveSha256:process.env.F5_TESTED_ARCHIVE_SHA256,
  zipSha256:process.env.F5_TESTED_ZIP_SHA256,runId:process.env.F5_TESTED_RUN_ID,artifactId:process.env.F5_TESTED_ARTIFACT_ID,currentReleaseRunId});
}
async function cloudflareRecoveryGate(){
 const account=String(process.env.CLOUDFLARE_ACCOUNT_ID||'').trim();
 const token=process.env.TALERA_CLOUDFLARE_PREFLIGHT_TOKEN;
 assert.equal(account,'6a396704721632d6d1889be48213c3a0','Wrong Cloudflare account');
 assert.ok(token,'Scoped Cloudflare preflight token required');
 assert.equal(process.env.GITHUB_REF_NAME,CANDIDATE_BRANCH,'Unexpected workflow branch');
 const api=async(method,path)=>{
  assert.equal(method,'GET','Recovery preflight is read-only');
  const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+path,{
   method,headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(25000)
  });
  const result=await response.json();
  assert.ok(response.ok&&result.success,'Cloudflare recovery metadata could not be verified');
  return result.result;
 };
 return verifyExistingR2Recovery(api,{
  expectedDeploymentId:process.env.F5_EXPECTED_DEPLOYMENT_ID,
  active:{
   id:process.env.F5_EXPECTED_ACTIVE_VERSION,
   candidateSha:process.env.F5_EXPECTED_ACTIVE_SOURCE_SHA,
   archiveSha256:process.env.F5_EXPECTED_ACTIVE_ARCHIVE_SHA256
  },
  recovery:{
   id:process.env.F5_COMPATIBLE_RECOVERY_VERSION,
   candidateSha:process.env.F5_COMPATIBLE_RECOVERY_SOURCE_SHA,
   archiveSha256:process.env.F5_COMPATIBLE_RECOVERY_ARCHIVE_SHA256
  }
 });
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(process.argv.includes('--verify-existing-r2-recovery')){
  assert.deepEqual(process.argv.slice(2),['--verify-existing-r2-recovery'],'Recovery preflight cannot be combined with other options');
  console.log('TALERA_EXISTING_R2_RECOVERY_READ_ONLY_PASS',JSON.stringify(await cloudflareRecoveryGate()));
 }else if(process.argv.includes('--verify-current-release-candidate')){
  assert.deepEqual(process.argv.slice(2),['--verify-current-release-candidate']);
  assert.equal(process.env.GITHUB_EVENT_NAME,'push');
  assert.equal(process.env.F5_TESTED_SOURCE_SHA,process.env.GITHUB_SHA);
  assert.match(process.env.GITHUB_RUN_ID,/^[1-9][0-9]*$/);
  console.log('TALERA_EXACT_RELEASE_CANDIDATE_PASS',JSON.stringify(await githubCandidateGate(process.env.GITHUB_RUN_ID)));
 }else if(process.argv.includes('--verify-candidate')){
  assert.ok(!process.argv.includes('--create-empty-bucket')&&!process.argv.includes('--verify-version-pair'));
  console.log('TALERA_R2_EXACT_GREEN_CANDIDATE_READ_ONLY_PASS',JSON.stringify(await githubCandidateGate()));
 }else{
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
  if((process.env.F5_R2_RELEASE_PHASE||'switch')==='switch')await githubCandidateGate();
  const plan=await verifyR2VersionPair(api,{
   candidateSha:process.env.F5_TESTED_SOURCE_SHA,archiveSha256:process.env.F5_TESTED_ARCHIVE_SHA256,
   r2Version:process.env.F5_R2_VERSION,legacyVersion:process.env.F5_R2_COMPATIBLE_RECOVERY_VERSION,
   expectedDeploymentId:process.env.F5_EXPECTED_DEPLOYMENT_ID,phase:process.env.F5_R2_RELEASE_PHASE||'switch'
  });
  console.log('TALERA_R2_VERSION_PAIR_READ_ONLY_PASS',JSON.stringify(plan));
 }else console.log('TALERA_PRIVATE_R2_PREPARATION_PASS',JSON.stringify(await preparePrivateBucket(api,{create})));
}
}

// Existing R2 Worker: prepare the same configuration without introducing a
// migration, preview origin, or change of storage identity. Pure, no API calls.
export function prepareExistingR2UploadConfig(source,bindings){
 assert.equal(bindings.length,20,'Expected all twenty current bindings');
 assert.equal(new Set(bindings.map(b=>b.name)).size,20,'Duplicate binding');
 const original=bindings.filter(b=>!['R2_WHATSAPP_MEDIA','WHATSAPP_MEDIA_WRITE_MODE'].includes(b.name));
 assertR2ReleaseBindings(original,bindings,'r2');
 const c=prepareR2ReleaseConfig(source,original,'r2');
 delete c.migrations;
 c.previews_enabled=false;
 return c;
}
// Actual uploaded version must match the approved existing resource identities.
// This is a read-only check, never an activation or a rollback.
export async function verifyPreparedR2Upload(api,{expectedDeploymentId,active,recovery,uploaded}){
 const before=await verifyExistingR2Recovery(api,{expectedDeploymentId,active,recovery});
 assert.match(uploaded.id,/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
 assert.ok(![active.id,recovery.id].includes(uploaded.id),'Expected a distinct uploaded version');
 const root='/workers/scripts/'+WORKER;
 const [current,next]=await Promise.all([api('GET',root+'/versions/'+active.id),api('GET',root+'/versions/'+uploaded.id)]);
 assert.equal(current.id,active.id);
 assert.equal(next.id,uploaded.id);
 for(const [k,v] of Object.entries(versionEvidence(uploaded.candidateSha,uploaded.archiveSha256,'r2')))assert.equal(next.annotations?.[k],v,'Uploaded provenance mismatch');
 assert.ok(isDeepStrictEqual(sorted(current.resources.bindings),sorted(next.resources.bindings)),'Uploaded bindings changed');
 assert.ok(isDeepStrictEqual(current.resources.script_runtime,next.resources.script_runtime),'Uploaded runtime changed');
 assert.deepEqual(await verifyExistingR2Recovery(api,{expectedDeploymentId,active,recovery}),before);
 return {...before,uploadedVersion:uploaded.id,activated:false};
}

// Orchestrate one version-only upload. Transport is injected so the contract
// can be tested without credentials. A failed/ambiguous upload is never retried
// and never triggers rollback, deployment, or deletion of an uploaded version.
export async function prepareAndUploadExistingR2({get,api,upload,source,candidate,expectedDeploymentId,active,recovery}){
 const proof=await verifyGreenCandidate(get,candidate);
 const gate={expectedDeploymentId,active,recovery};
 await verifyExistingR2Recovery(api,gate);
 const root='/workers/scripts/'+WORKER;
 const current=await api('GET',root+'/versions/'+active.id);
 assert.equal(current.id,active.id);
 const config=prepareExistingR2UploadConfig(source,current.resources.bindings);
 assert.equal(config.compatibility_date,current.resources.script_runtime?.compatibility_date,'Runtime compatibility differs');
 assert.equal(config.previews_enabled,false);
 const annotations=versionEvidence(candidate.candidateSha,candidate.archiveSha256,'r2');
 // Recheck immediately before the single upload; no activation callback exists.
 await verifyExistingR2Recovery(api,gate);
 const result=await upload({worker:WORKER,config,annotations,proof});
 assert.ok(result?.id,'Upload result missing version ID; inspect remotely, do not retry');
 return verifyPreparedR2Upload(api,{...gate,uploaded:{id:result.id,candidateSha:candidate.candidateSha,archiveSha256:candidate.archiveSha256}});
}
// Switch one verified inactive version on the existing Worker. If a write
// has an uncertain outcome, stop and preserve both version IDs for inspection.
export async function activatePreparedR2Upload(api,{expectedDeploymentId,active,recovery,uploaded}){
 await verifyPreparedR2Upload(api,{expectedDeploymentId,active,recovery,uploaded});
 const root='/workers/scripts/'+WORKER+'/deployments';
 const versions=[{version_id:uploaded.id,percentage:100}];
 const previous={previousDeploymentId:expectedDeploymentId,previousVersion:active.id,uploadedVersion:uploaded.id};
 let deployment;
 try{
  deployment=await api('POST',root,{strategy:'percentage',versions});
  assert.match(deployment.id,/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
  assert.notEqual(deployment.id,expectedDeploymentId);
  // Cloudflare may acknowledge creation with only the deployment ID.
  // The readback below always verifies the precise 100% traffic assignment.
  if(deployment.versions!==undefined)assert.deepEqual(deployment.versions,versions);
  const proof=await verifyExistingR2Recovery(api,{
   expectedDeploymentId:deployment.id,active:uploaded,recovery:active
  });
  return {...proof,...previous,activated:true,workerDeployed:true};
 }catch(cause){
  const observed=await api('GET',root).then(x=>x.deployments?.[0],()=>null);
  const evidence={...previous,attemptedDeploymentId:deployment?.id,observedDeploymentId:observed?.id,observedVersions:observed?.versions};
  throw new Error('TALERA activation unverified; inspect before retrying: '+JSON.stringify(evidence),{cause});
 }
}
