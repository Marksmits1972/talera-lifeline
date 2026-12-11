import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BUCKET,WORKER,ACTIVE_VERSION,preparePrivateBucket,assertR2ReleaseBindings} from './f5-whatsapp-r2-release-preflight.mjs';
import {prepareR2ReleaseConfig} from './f5-whatsapp-r2-release-preflight.mjs';
const base=Array.from({length:18},(_,i)=>({name:'original'+i,type:'plain_text',text:'old'+i}));
const target=mode=>[...base,{name:'R2_WHATSAPP_MEDIA',type:'r2_bucket',bucket_name:BUCKET,jurisdiction:'eu'},{name:'WHATSAPP_MEDIA_WRITE_MODE',type:'plain_text',text:mode}];
test('both release and compatible rollback preserve every original binding',()=>{
 for(const mode of ['r2','legacy'])assertR2ReleaseBindings(base,target(mode),mode);
 assert.throws(()=>assertR2ReleaseBindings(base,target('legacy'),'r2'));
 assert.throws(()=>assertR2ReleaseBindings(base,target('r2').slice(1),'r2'));
 assert.throws(()=>assertR2ReleaseBindings(base,target('r2').map(b=>b.name==='original0'?{...b,text:'changed'}:b),'r2'));
 assert.throws(()=>assertR2ReleaseBindings(base,target('r2').map(b=>b.name==='R2_WHATSAPP_MEDIA'?{...b,jurisdiction:'default'}:b),'r2'));
});
const stageConfig=JSON.parse(readFileSync(new URL('./wrangler.staging.jsonc',import.meta.url),'utf8'));
const knownLive=[
 {name:'ASSETS',type:'assets'},
 ...stageConfig.durable_objects.bindings.map((b,i)=>({name:b.name,type:'durable_object_namespace',class_name:b.class_name,namespace_id:String(i).padStart(32,'0')})),
 ...['AUTH_NAMESPACE_KEY','DEMO_IDENTITY_KEY','GEONAMES_USERNAME','STAGING_ACCESS_KEY','STAGING_F5_KEY','STAGING_SOCIAL_KEY'].map(name=>({name,type:'secret_text'})),
 ...['AUTH_STORAGE_JURISDICTION','SOCIAL_STORAGE_JURISDICTION','F5_EASY_INVITE_SHA256','F5_EASY_INVITE_EXPIRES'].map(name=>({name,type:'plain_text',text:name.endsWith('JURISDICTION')?'eu':'synthetic-approved-live-value'}))
];
test('prepare two configs of exactly the existing worker with the same EU R2 binding and original variables',()=>{
 const original=JSON.stringify(stageConfig),live=JSON.stringify(knownLive);
 const a=prepareR2ReleaseConfig(stageConfig,knownLive,'legacy'),b=prepareR2ReleaseConfig(stageConfig,knownLive,'r2');
 assert.equal(a.name,WORKER);
 assert.deepEqual(a.r2_buckets,[{binding:'R2_WHATSAPP_MEDIA',bucket_name:BUCKET,jurisdiction:'eu',remote:false}]);
 assert.deepEqual(a.durable_objects,stageConfig.durable_objects);
 assert.equal(a.migrations[0].tag,'free-f5-storage-iphone-qa-20261109-v1');
 assert.deepEqual(a.vars,{...Object.fromEntries(knownLive.filter(x=>x.type==='plain_text').map(x=>[x.name,x.text])),WHATSAPP_MEDIA_WRITE_MODE:'legacy'});
 assert.equal(a.send_email,undefined);assert.equal(a.vars.TALERA_RESET_FROM,undefined);
 assert.equal(a.keep_vars,true);
 assert.deepEqual(b,{...a,vars:{...a.vars,WHATSAPP_MEDIA_WRITE_MODE:'r2'}});
 assert.equal(JSON.stringify(stageConfig),original);assert.equal(JSON.stringify(knownLive),live);
});
test('config preparation refuses changed original identities, missing secret, unknown service, non-EU bucket or unexpected mode',()=>{
 assert.throws(()=>prepareR2ReleaseConfig(stageConfig,knownLive.slice(1),'r2'));
 assert.throws(()=>prepareR2ReleaseConfig(stageConfig,knownLive.map(x=>x.name==='SOCIAL_MEMORY'?{...x,class_name:'wrong'}:x),'r2'));
 assert.throws(()=>prepareR2ReleaseConfig(stageConfig,knownLive.map(x=>x.name==='AUTH_NAMESPACE_KEY'?{...x,type:'plain_text'}:x),'r2'));
 assert.throws(()=>prepareR2ReleaseConfig(stageConfig,knownLive.map(x=>x.name==='SOCIAL_STORAGE_JURISDICTION'?{...x,text:'default'}:x),'r2'));
 assert.throws(()=>prepareR2ReleaseConfig({...stageConfig,d1_databases:[{binding:'wrong'}]},knownLive,'r2'));
 assert.throws(()=>prepareR2ReleaseConfig({...stageConfig,r2_buckets:[{...stageConfig.r2_buckets[0],jurisdiction:'default'}]},knownLive,'r2'));
 assert.throws(()=>prepareR2ReleaseConfig(stageConfig,knownLive,'off'));
});
function fixture({exists=false,publicAccess=false,version=ACTIVE_VERSION,wrongBucket=false}={}){
 const calls=[];let created=exists,rules=[];
 const api=async(method,path,body,jurisdiction)=>{
  calls.push({method,path,jurisdiction});
  if(path==='/workers/scripts/'+WORKER+'/settings')return {bindings:base};
  if(path==='/workers/scripts/'+WORKER+'/deployments')return {deployments:[{id:'unchanged',versions:[{version_id:version,percentage:100}]}]};
  if(path==='/r2/buckets'&&method==='GET')return {buckets:jurisdiction==='eu'&&created?[{name:BUCKET,jurisdiction:'eu'}]:wrongBucket&&jurisdiction==='default'?[{name:BUCKET,jurisdiction:'default'}]:[]};
  if(path==='/r2/buckets'&&method==='POST'){assert.equal(jurisdiction,'eu');assert.deepEqual(body,{name:BUCKET,storageClass:'Standard'});created=true;return {}}
  if(path==='/r2/buckets/'+BUCKET)return {name:BUCKET,jurisdiction:'eu',storage_class:'Standard'};
  if(path.endsWith('/domains/managed'))return {enabled:publicAccess};
  if(path.endsWith('/domains/custom'))return {domains:[]};
  if(path.endsWith('/lifecycle')){if(method==='PUT')rules=body.rules;return {rules}}
  throw Error('Unexpected API '+method+' '+path);
 };return {api,calls};
}
test('create only empty dedicated EU bucket and lifecycle, never deploy',async()=>{
 const {api,calls}=fixture();const r=await preparePrivateBucket(api,{create:true});assert.equal(r.created,true);assert.equal(r.lifecycleDays,7);assert.equal(r.workerDeployed,false);
 assert.deepEqual(calls.filter(c=>c.method!=='GET'),[{method:'POST',path:'/r2/buckets',jurisdiction:'eu'},{method:'PUT',path:'/r2/buckets/'+BUCKET+'/lifecycle',jurisdiction:'eu'}]);
});
test('fail closed for missing authorization, changed live version, non-EU or public existing bucket',async()=>{
 for(const [options,create] of [[{},false],[{version:'other'},true],[{wrongBucket:true},true],[{exists:true,publicAccess:true},true],[{exists:true},true]]){
  const {api,calls}=fixture(options);await assert.rejects(preparePrivateBucket(api,{create}));assert.equal(calls.filter(c=>c.method!=='GET').length,0);
 }
});

const {verifyR2VersionPair,versionEvidence}=await import('./f5-whatsapp-r2-release-preflight.mjs');
const r2Version='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',legacyVersion='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',expectedDeploymentId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const intent={candidateSha:'d'.repeat(40),archiveSha256:'e'.repeat(64),r2Version,legacyVersion,expectedDeploymentId};
function versionsFixture({phase='switch',fault,latest=r2Version}={}){
 const calls=[];let reads=0;
 const legacy={id:legacyVersion,annotations:versionEvidence(intent.candidateSha,intent.archiveSha256,'legacy'),resources:{bindings:target('legacy')}};
 const r2={id:r2Version,annotations:versionEvidence(intent.candidateSha,intent.archiveSha256,'r2'),resources:{bindings:target('r2')}};
 if(fault==='wrong-tag')legacy.annotations['workers/tag']='different';
 if(fault==='missing-binding')legacy.resources.bindings=base;
 if(fault==='wrong-bucket')r2.resources.bindings=r2.resources.bindings.map(b=>b.name==='R2_WHATSAPP_MEDIA'?{...b,jurisdiction:'default'}:b);
 if(fault==='changed-original')r2.resources.bindings=r2.resources.bindings.map(b=>b.name==='original0'?{...b,text:'different'}:b);
 const api=async(method,path)=>{
  calls.push({method,path});assert.equal(method,'GET');
  if(path.endsWith('/deployments'))return {deployments:[{id:fault==='race'&&++reads===2?'changed':expectedDeploymentId,versions:[{version_id:fault==='old-active'?ACTIVE_VERSION:phase==='switch'?ACTIVE_VERSION:r2Version,percentage:fault==='split'?50:100}]}]};
  if(path.endsWith('/versions/'+ACTIVE_VERSION)){assert.equal(phase,'switch','Recovery must not require retained DO-only version');return {id:ACTIVE_VERSION,resources:{bindings:base}}}
  if(path.endsWith('/versions/'+r2Version))return r2;
  if(path.endsWith('/versions/'+legacyVersion)){if(fault==='missing-version')throw Error('Missing version');return legacy}
  if(path.endsWith('/subdomain'))return {enabled:true,previews_enabled:fault==='preview'};
  if(path.endsWith('/versions'))return {items:[{id:fault==='unknown-latest'?ACTIVE_VERSION:latest}]};
  if(path.endsWith('/settings'))return {bindings:fault==='settings-mismatch'?base:(latest===r2Version?r2:legacy).resources.bindings};
  if(path==='/r2/buckets')return {buckets:[{name:BUCKET,jurisdiction:'eu'}]};
  if(path.endsWith('/domains/managed'))return {enabled:fault==='public'};
  if(path.endsWith('/domains/custom'))return {domains:[]};
  if(path.endsWith('/lifecycle'))return {rules:[{id:'wa-expire-v1',enabled:true,conditions:{prefix:'wa/v1/'},deleteObjectsTransition:{condition:{type:'Age',maxAge:fault==='expiry'?3600:7*86400}}}]};
  if(path.endsWith('/r2/buckets/'+BUCKET))return {name:BUCKET,jurisdiction:'eu',storage_class:'Standard'};
  throw Error('Unexpected API '+path);
 };return {api,calls};
}
test('verified actual version pair produces only a guarded switch and compatible recovery plan',async()=>{
 for(const phase of ['switch','recover'])for(const latest of [r2Version,legacyVersion]){
  const {api,calls}=versionsFixture({phase,latest});
  const result=await verifyR2VersionPair(api,{...intent,phase});
  assert.equal(result.workerDeployed,false);assert.equal(result.targetBindings,20);assert.equal(result.latestUploaded,latest);
  assert.deepEqual(result.deployment.versions,[{version_id:phase==='switch'?r2Version:legacyVersion,percentage:100}]);
  assert.deepEqual(result.compatibleRecovery.versions,[{version_id:legacyVersion,percentage:100}]);
  assert.equal(calls.filter(c=>c.path.endsWith('/deployments')).length,2);
  assert.ok(calls.every(c=>c.method==='GET'));
 }
});
test('version gate fails closed on wrong artifact, old rollback, missing or different binding, public bucket and deployment race',async()=>{
 for(const fault of ['wrong-tag','missing-binding','wrong-bucket','changed-original','missing-version','public','expiry','race','split','preview','settings-mismatch','unknown-latest']){
  const {api,calls}=versionsFixture({fault});
  await assert.rejects(verifyR2VersionPair(api,intent),fault);
  assert.ok(calls.every(c=>c.method==='GET'));
 }
 const {api}=versionsFixture({phase:'recover',fault:'old-active'});
 await assert.rejects(verifyR2VersionPair(api,{...intent,phase:'recover'}));
 await assert.rejects(verifyR2VersionPair(api,{...intent,legacyVersion:ACTIVE_VERSION}));
});

const {verifyGreenCandidate,CANDIDATE_BRANCH}=await import('./f5-whatsapp-r2-release-preflight.mjs');
const candidate={candidateSha:'1'.repeat(40),archiveSha256:'2'.repeat(64),zipSha256:'3'.repeat(64),runId:'123',artifactId:'456'};
function githubFixture(fault){
 const checks=['Build and archive the exact TALERA Free candidate once','F5 - real local Worker, seven DOs, existing PWA anonymous shell','Audit original local story delete method in same TALERA code','Diagnose real TALERA account confirmation button in SAME app','Verify exact existing Mine sheet swipe, Chromium and WebKit (no publish)','Verify retired automatic cleanup and guest library isolation on exact TALERA Home','Verify secure guest playback in the same Free package (Chromium and WebKit)'];
 const marker=i=>i===0?'TALERA_CANDIDATE_ARCHIVE_SHA256':i===4?'TALERA_HOME_SHEET_EXACT_CANDIDATE_SHA256':'TALERA_TESTS_USE_EXACT_CANDIDATE_SHA256';
 const steps=['Archive allowlisted anonymous software outputs and bind to exact commit','Retain immutable exact candidate for independent tests and explicit release','Verify exact commit and package SHA256 before independent tests','Verify the exact built archive before actual same-origin Home gestures','Verify same local Worker WhatsApp R2 transition and rollback','Verify same TALERA TV pairing with normal Chromium autoplay and WebKit'];
 const jobs=checks.map((name,i)=>({name,id:i+100,status:'completed',conclusion:fault==='red-job'&&i===2?'failure':'success',steps:steps.map(name=>({name,conclusion:(fault==='no-r2'&&name===steps[4]||fault==='no-tv'&&name===steps[5])?'skipped':'success'}))}));
 jobs.push({name:'Publish exact GREEN Free candidate on SAME approved QA origin',status:'completed',conclusion:fault==='published'?'success':'skipped'});
 jobs.push({name:'Prepare exact green R2 and TV version pair without deploying',status:'completed',conclusion:fault==='uploaded'?'success':'skipped'});
 if(fault==='missing-job')jobs.splice(2,1);
 let n=0;const calls=[];
 const get=async(path,raw=false)=>{
  calls.push(path);
  if(path==='/actions/runs/123')return {id:123,head_sha:fault==='wrong-source'?'9'.repeat(40):candidate.candidateSha,head_branch:CANDIDATE_BRANCH,name:'TALERA Free F5 - isolated single-origin integration tests',path:'.github/workflows/talera-free-f5-integration.yml',status:'completed',conclusion:fault==='red-run'?'failure':'success',run_attempt:fault==='race'?++n:1};
  if(path.includes('/jobs?'))return {jobs,total_count:jobs.length};
  if(path.includes('/artifacts?'))return {total_count:1,artifacts:[{name:'talera-free-f5-candidate-package',id:456,expired:fault==='expired',digest:'sha256:'+(fault==='wrong-zip'?'4'.repeat(64):candidate.zipSha256),workflow_run:{head_sha:candidate.candidateSha,id:123}}]};
  if(raw&&path.endsWith('/logs')){const i=Number(path.split('/')[3])-100;return '2026-12-01T10:00:00.000Z '+(fault==='printed-command'?'echo "':'')+marker(i)+'='+candidate.archiveSha256+' SOURCE='+candidate.candidateSha+(fault==='printed-command'?'"':'')+'\n'}
  throw Error('Unexpected GitHub evidence path '+path);
 };return {get,calls};
}
test('exact seven green jobs and same unexpired artifact allow only read-only verification',async()=>{
 const {get,calls}=githubFixture();const r=await verifyGreenCandidate(get,candidate);
 assert.equal(r.greenJobs,7);assert.equal(r.workerDeployed,false);assert.equal(r.runId,candidate.runId);assert.equal(calls.filter(s=>s.endsWith('/logs')).length,7);
});
test('red or incomplete regression, mismatched artifact, missing R2/TV proof, unintended uploads and rerun race all block a future switch',async()=>{
 for(const fault of ['red-run','red-job','missing-job','wrong-source','wrong-zip','expired','published','uploaded','no-r2','no-tv','printed-command','race']){
  await assert.rejects(verifyGreenCandidate(githubFixture(fault).get,candidate),fault);
 }
});

const {verifyExistingR2Recovery}=await import('./f5-whatsapp-r2-release-preflight.mjs');
const existingRecovery={
 expectedDeploymentId,
 active:{id:r2Version,candidateSha:'1'.repeat(40),archiveSha256:'2'.repeat(64)},
 recovery:{id:legacyVersion,candidateSha:'3'.repeat(40),archiveSha256:'4'.repeat(64)}
};
function existingRecoveryFixture(fault){
 const calls=[];let reads=0;
 const version=intent=>({
  id:intent.id,
  annotations:versionEvidence(intent.candidateSha,intent.archiveSha256,'r2'),
  resources:{bindings:structuredClone(target('r2')),script_runtime:{compatibility_date:'2026-01-01',migration_tag:'unchanged'}}
 });
 const active=version(existingRecovery.active);
 const recovery=version(existingRecovery.recovery);
 if(fault==='provenance')recovery.annotations['workers/message']='unexpected';
 if(fault==='mode')recovery.resources.bindings.find(b=>b.name==='WHATSAPP_MEDIA_WRITE_MODE').text='legacy';
 if(fault==='binding')recovery.resources.bindings[0].text='changed value';
 if(fault==='runtime')recovery.resources.script_runtime.migration_tag='changed migration tag';
 const api=async(method,path)=>{
  calls.push({method,path});
  assert.equal(method,'GET');
  if(path.endsWith('/deployments')){
   reads++;
   return {deployments:[
    {id:fault==='race'&&reads>1?'unexpected':expectedDeploymentId,versions:[{version_id:r2Version,percentage:fault==='split'?50:100}]},
    {id:'earlier',versions:[{version_id:legacyVersion,percentage:fault==='history'?50:100}]}
   ]};
  }
  if(path.endsWith('/versions/'+r2Version))return active;
  if(path.endsWith('/versions/'+legacyVersion))return recovery;
  if(path.endsWith('/subdomain'))return {enabled:true,previews_enabled:fault==='preview'};
  throw Error('Unexpected API request '+path);
 };
 return {api,calls};
}
test('already deployed R2 rollback is verified with every binding and runtime setting, without writing',async()=>{
 const {api,calls}=existingRecoveryFixture();
 assert.deepEqual(await verifyExistingR2Recovery(api,existingRecovery),{
  worker:WORKER,expectedDeploymentId,activeVersion:r2Version,recoveryVersion:legacyVersion,bindings:20,writeMode:'r2',workerDeployed:false
 });
 assert.equal(calls.filter(c=>c.path.endsWith('/deployments')).length,2);
 assert.ok(calls.every(c=>c.method==='GET'));
});
test('existing recovery refuses changed source proof, settings, storage, deployment or prior history',async()=>{
 for(const fault of ['provenance','mode','binding','runtime','race','split','history','preview']){
  const {api,calls}=existingRecoveryFixture(fault);
  await assert.rejects(verifyExistingR2Recovery(api,existingRecovery),fault);
  assert.ok(calls.every(c=>c.method==='GET'));
 }
 const {api,calls}=existingRecoveryFixture();
 await assert.rejects(verifyExistingR2Recovery(api,{...existingRecovery,recovery:existingRecovery.active}),/distinct/);
 assert.equal(calls.length,0);
});

const {prepareExistingR2UploadConfig,verifyPreparedR2Upload}=await import('./f5-whatsapp-r2-release-preflight.mjs');
const currentTwenty=[...knownLive,{name:'R2_WHATSAPP_MEDIA',type:'r2_bucket',bucket_name:BUCKET,jurisdiction:'eu'},{name:'WHATSAPP_MEDIA_WRITE_MODE',type:'plain_text',text:'r2'}];
test('existing twenty-binding upload config preserves original values and disables previews without migrations',()=>{
 const snapshot=JSON.stringify(currentTwenty);
 const c=prepareExistingR2UploadConfig(stageConfig,currentTwenty);
 assert.equal(c.name,WORKER);assert.equal(c.previews_enabled,false);assert.equal(c.migrations,undefined);
 assert.equal(c.keep_vars,true);assert.equal(c.vars.WHATSAPP_MEDIA_WRITE_MODE,'r2');
 assert.deepEqual(c.r2_buckets,stageConfig.r2_buckets);
 assert.deepEqual(c.durable_objects,stageConfig.durable_objects);
 assert.equal(JSON.stringify(currentTwenty),snapshot);
 for(const wrong of [currentTwenty.slice(1),[...currentTwenty,currentTwenty[0]],currentTwenty.map(b=>b.name==='WHATSAPP_MEDIA_WRITE_MODE'?{...b,text:'legacy'}:b),currentTwenty.map(b=>b.name==='R2_WHATSAPP_MEDIA'?{...b,jurisdiction:'default'}:b)])assert.throws(()=>prepareExistingR2UploadConfig(stageConfig,wrong));
});
test('uploaded version gate rejects changed bindings, runtime, provenance, previews or active deployment',async()=>{
 const active={id:'11111111-1111-4111-8111-111111111111',candidateSha:'a'.repeat(40),archiveSha256:'b'.repeat(64)};
 const recovery={id:'22222222-2222-4222-8222-222222222222',candidateSha:'c'.repeat(40),archiveSha256:'d'.repeat(64)};
 const uploaded={id:'33333333-3333-4333-8333-333333333333',candidateSha:'e'.repeat(40),archiveSha256:'f'.repeat(64)};
 const expectedDeploymentId='44444444-4444-4444-8444-444444444444';
 for(const fault of [null,'binding','runtime','tag','preview','race']){
  let deploymentReads=0;
  const api=async(method,path)=>{
   assert.equal(method,'GET');
   if(path.endsWith('/deployments'))return {deployments:[{id:fault==='race'&&++deploymentReads>2?'changed':expectedDeploymentId,versions:[{version_id:active.id,percentage:100}]},{versions:[{version_id:recovery.id,percentage:100}]}]};
   if(path.endsWith('/subdomain'))return {enabled:true,previews_enabled:fault==='preview'};
   const v=[active,recovery,uploaded].find(x=>path.endsWith('/versions/'+x.id));assert.ok(v);
   const result={id:v.id,annotations:versionEvidence(v.candidateSha,v.archiveSha256,'r2'),resources:{bindings:structuredClone(currentTwenty),script_runtime:{compatibility_date:'2026-09-18'}}};
   if(v===uploaded){if(fault==='binding')result.resources.bindings[0].name='WRONG';if(fault==='runtime')result.resources.script_runtime.compatibility_date='2020-01-01';if(fault==='tag')result.annotations['workers/tag']='wrong';}
   return result;
  };
  const task=verifyPreparedR2Upload(api,{expectedDeploymentId,active,recovery,uploaded});
  if(fault)await assert.rejects(task,fault);else assert.equal((await task).activated,false);
 }
});

const {prepareAndUploadExistingR2}=await import('./f5-whatsapp-r2-release-preflight.mjs');
test('version-only orchestration verifies exact package and live state before one upload; never deploys or retries',async()=>{
 const active={id:'11111111-1111-4111-8111-111111111111',candidateSha:'a'.repeat(40),archiveSha256:'b'.repeat(64)};
 const recovery={id:'22222222-2222-4222-8222-222222222222',candidateSha:'c'.repeat(40),archiveSha256:'d'.repeat(64)};
 const uploaded={id:'33333333-3333-4333-8333-333333333333',candidateSha:candidate.candidateSha,archiveSha256:candidate.archiveSha256};
 const expectedDeploymentId='44444444-4444-4444-8444-444444444444';
 for(const fault of [null,'red','preview','runtime','upload-error','bad-id','changed-after']){
  let uploads=0;const api=async(method,path)=>{
   assert.equal(method,'GET');
   if(path.endsWith('/deployments'))return {deployments:[{id:fault==='changed-after'&&uploads?'changed':expectedDeploymentId,versions:[{version_id:active.id,percentage:100}]},{versions:[{version_id:recovery.id,percentage:100}]}]};
   if(path.endsWith('/subdomain'))return {enabled:true,previews_enabled:fault==='preview'};
   const v=[active,recovery,uploaded].find(x=>path.endsWith('/versions/'+x.id));assert.ok(v);
   return {id:v.id,annotations:versionEvidence(v.candidateSha,v.archiveSha256,'r2'),resources:{bindings:structuredClone(currentTwenty),script_runtime:{compatibility_date:fault==='runtime'?'2020-01-01':'2026-09-18'}}};
  };
  const upload=async request=>{
   uploads++;assert.equal(request.worker,WORKER);assert.equal(request.config.previews_enabled,false);
   assert.equal(request.config.migrations,undefined);assert.equal(request.proof.greenJobs,7);
   assert.deepEqual(request.annotations,versionEvidence(candidate.candidateSha,candidate.archiveSha256,'r2'));
   if(fault==='upload-error')throw Error('Ambiguous upload');
   return {id:fault==='bad-id'?active.id:uploaded.id};
  };
  const task=prepareAndUploadExistingR2({get:githubFixture(fault==='red'?'red-run':undefined).get,api,upload,source:stageConfig,candidate,expectedDeploymentId,active,recovery});
  if(fault)await assert.rejects(task,fault);else assert.equal((await task).activated,false);
  assert.equal(uploads,['red','preview','runtime'].includes(fault)?0:1,fault);
 }
});
const {activatePreparedR2Upload}=await import('./f5-whatsapp-r2-release-preflight.mjs');
test('unified release activates exactly one verified version and keeps the previous live version recoverable',async()=>{
 const active={id:'11111111-1111-4111-8111-111111111111',candidateSha:'a'.repeat(40),archiveSha256:'b'.repeat(64)};
 const recovery={id:'22222222-2222-4222-8222-222222222222',candidateSha:'c'.repeat(40),archiveSha256:'d'.repeat(64)};
 const uploaded={id:'33333333-3333-4333-8333-333333333333',candidateSha:'e'.repeat(40),archiveSha256:'f'.repeat(64)};
 const expectedDeploymentId='44444444-4444-4444-8444-444444444444';
 const newId='55555555-5555-4555-8555-555555555555';
 const previous={id:expectedDeploymentId,versions:[{version_id:active.id,percentage:100}]};
 const older={versions:[{version_id:recovery.id,percentage:100}]};
 const next={id:newId,versions:[{version_id:uploaded.id,percentage:100}]};
 for(const fault of [null,'id-only','preflight','write-error','response','wrong-traffic','postflight']){
  let writes=0,live=previous;
  const api=async(method,path,body)=>{
   assert.ok(path.startsWith('/workers/scripts/'+WORKER+'/'));
   if(method==='POST'){
    assert.ok(path.endsWith('/deployments'));
    assert.equal(++writes,1);
    assert.deepEqual(body,{strategy:'percentage',versions:next.versions});
    if(fault==='write-error')throw Error('Connection interrupted');
    if(fault!=='postflight')live=next;
    if(fault==='response')return previous;
    if(fault==='id-only')return {id:newId};
    if(fault==='wrong-traffic')return {...next,versions:previous.versions};
    return next;
   }
   assert.equal(method,'GET');
   if(path.endsWith('/deployments'))return {deployments:live===next?[next,previous,older]:[previous,older]};
   if(path.endsWith('/subdomain'))return {enabled:true,previews_enabled:fault==='preflight'};
   const v=[active,recovery,uploaded].find(x=>path.endsWith('/versions/'+x.id));assert.ok(v);
   return {id:v.id,annotations:versionEvidence(v.candidateSha,v.archiveSha256,'r2'),resources:{bindings:structuredClone(currentTwenty),script_runtime:{compatibility_date:'2026-09-18'}}};
  };
  const task=activatePreparedR2Upload(api,{expectedDeploymentId,active,recovery,uploaded});
  if(fault&&fault!=='id-only')await assert.rejects(task,fault==='preflight'?/previews/:/activation unverified/);
  else {
   const proof=await task;
   assert.equal(proof.activated,true);assert.equal(proof.activeVersion,uploaded.id);
   assert.equal(proof.recoveryVersion,active.id);assert.equal(proof.previousDeploymentId,expectedDeploymentId);
  }
  assert.equal(writes,fault==='preflight'?0:1);
 }
});

test('live approval gates use only the seven completed checks of the exact selected push run',async()=>{
 for(const fault of [null,'different-run','other-job','failed-gate','wrong-intent','red-job']){
  const fixture=githubFixture(fault==='red-job'?'red-job':null);
  const get=async(path,raw)=>{
   const response=await fixture.get(path,raw);
   if(path==='/actions/runs/123')return {...response,status:'in_progress',conclusion:null,event:'push',head_commit:{message:fault==='wrong-intent'?'ordinary push':'Prepare TALERA QA release'}};
   if(path.includes('/jobs?')){
    const jobs=[...response.jobs,
     {name:'Verify the selected green TALERA package for release',status:'in_progress',conclusion:fault==='failed-gate'?'failure':null},
     {name:'Publish the verified TALERA package to the existing test link',status:'queued',conclusion:null}];
    if(fault==='other-job')jobs.push({name:'Other job',status:'in_progress',conclusion:null});
    return {jobs,total_count:jobs.length};
   }
   return response;
  };
  if(!fault)assert.equal((await verifyGreenCandidate(get,{...candidate,currentReleaseRunId:'123'})).greenJobs,7);
  else await assert.rejects(verifyGreenCandidate(get,{...candidate,currentReleaseRunId:fault==='different-run'?'124':'123'}),fault);
 }
});

test('pinned selection accepts only seven exact validated fields',async()=>{
 const {parsePinnedReleaseSelection}=await import('./f5-whatsapp-r2-release-preflight.mjs');
 const activeSha='a'.repeat(40);
 const msg='Prepare TALERA QA pinned release '+[candidate.runId,candidate.candidateSha,candidate.archiveSha256,candidate.zipSha256,candidate.artifactId,expectedDeploymentId,activeSha].join(' ');
 assert.deepEqual(parsePinnedReleaseSelection(msg),{...candidate,expectedDeploymentId,activeSha});
 for(const bad of [msg+' extra',msg+'\n',msg.replace(candidate.archiveSha256,'x'),msg.replace('123','0')])assert.throws(()=>parsePinnedReleaseSelection(bad));
});
test('pinned release permits forward branch advances, never a rollback, divergence or unmerged source',async()=>{
 const {verifySelectedReleaseLineage}=await import('./f5-whatsapp-r2-release-preflight.mjs');
 const activeSha='a'.repeat(40),candidateSha='b'.repeat(40),controlSha='c'.repeat(40),head='d'.repeat(40);
 for(const fault of [null,'rollback','unmerged','rewritten','wrong-base','behind']){
  const get=async path=>{
   if(path.startsWith('/git/ref/'))return {object:{sha:head}};
   const [base,tip]=path.slice('/compare/'.length).split('...');
   const fail=fault==='rollback'&&base===activeSha||fault==='unmerged'&&base===candidateSha||fault==='rewritten'&&base===controlSha;
   return {base_commit:{sha:fault==='wrong-base'?tip:base},merge_base_commit:{sha:fail?tip:base},status:fail?'diverged':'ahead',ahead_by:1,behind_by:fault==='behind'?1:0};
  };
  const task=verifySelectedReleaseLineage(get,{activeSha,candidateSha,controlSha});
  if(!fault)assert.equal((await task).head,head);else await assert.rejects(task,fault);
 }
 await assert.rejects(verifySelectedReleaseLineage(async()=>{throw Error('must not fetch')},{activeSha,candidateSha:activeSha,controlSha}));
});
test('closed prior approval with no runner can retain exact green test evidence; incomplete or executed releases cannot',async()=>{
 for(const fault of [null,'github-cancelled-zero','waiting','runner','steps','missing-runner','zero-with-name','red-job','duplicate','no-explanation','previous-success']){
  const fixture=githubFixture(fault==='red-job'?'red-job':null);
  const get=async(path,raw)=>{
   const response=await fixture.get(path,raw);
   if(path==='/actions/runs/123')return {...response,status:fault==='waiting'?'waiting':'completed',conclusion:fault==='previous-success'?'success':'failure'};
   if(path.includes('/jobs?')){
    const prior={name:'Publish the verified TALERA package to the existing test link',status:'completed',conclusion:fault==='previous-success'?'success':'failure',runner_id:fault==='runner'?42:fault==='missing-runner'?undefined:['github-cancelled-zero','zero-with-name'].includes(fault)?0:null,runner_name:fault==='github-cancelled-zero'?'':fault==='zero-with-name'?'unexpected runner':null,steps:fault==='steps'?[{name:'upload',conclusion:'success'}]:[]};
    const jobs=[...response.jobs,...(fault==='no-explanation'?[]:[prior]),...(fault==='duplicate'?[prior]:[])];
    return {jobs,total_count:jobs.length};
   }
   return response;
  };
  const task=verifyGreenCandidate(get,{...candidate,selectedRelease:true});
  if(!fault||fault==='github-cancelled-zero')assert.equal((await task).greenJobs,7);else await assert.rejects(task,fault);
 }
});
