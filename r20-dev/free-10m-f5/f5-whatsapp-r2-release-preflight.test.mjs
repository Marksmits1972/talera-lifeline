import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BUCKET,WORKER,ACTIVE_VERSION,preparePrivateBucket,assertR2ReleaseBindings} from './f5-whatsapp-r2-release-preflight.mjs';
const base=Array.from({length:18},(_,i)=>({name:'original'+i,type:'plain_text',text:'old'+i}));
const target=mode=>[...base,{name:'R2_WHATSAPP_MEDIA',type:'r2_bucket',bucket_name:BUCKET,jurisdiction:'eu'},{name:'WHATSAPP_MEDIA_WRITE_MODE',type:'plain_text',text:mode}];
test('both release and compatible rollback preserve every original binding',()=>{
 for(const mode of ['r2','legacy'])assertR2ReleaseBindings(base,target(mode),mode);
 assert.throws(()=>assertR2ReleaseBindings(base,target('legacy'),'r2'));
 assert.throws(()=>assertR2ReleaseBindings(base,target('r2').slice(1),'r2'));
 assert.throws(()=>assertR2ReleaseBindings(base,target('r2').map(b=>b.name==='original0'?{...b,text:'changed'}:b),'r2'));
 assert.throws(()=>assertR2ReleaseBindings(base,target('r2').map(b=>b.name==='R2_WHATSAPP_MEDIA'?{...b,jurisdiction:'default'}:b),'r2'));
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
function versionsFixture({phase='switch',fault}={}){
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
  if(path.endsWith('/settings'))return {bindings:phase==='switch'?base:target('r2')};
  if(path.endsWith('/domains/managed'))return {enabled:fault==='public'};
  if(path.endsWith('/domains/custom'))return {domains:[]};
  if(path.endsWith('/lifecycle'))return {rules:[{id:'wa-expire-v1',enabled:true,conditions:{prefix:'wa/v1/'},deleteObjectsTransition:{condition:{type:'Age',maxAge:fault==='expiry'?3600:7*86400}}}]};
  if(path.endsWith('/r2/buckets/'+BUCKET))return {name:BUCKET,jurisdiction:'eu',storage_class:'Standard'};
  throw Error('Unexpected API '+path);
 };return {api,calls};
}
test('verified actual version pair produces only a guarded switch and compatible recovery plan',async()=>{
 for(const phase of ['switch','recover']){
  const {api,calls}=versionsFixture({phase});
  const result=await verifyR2VersionPair(api,{...intent,phase});
  assert.equal(result.workerDeployed,false);assert.equal(result.targetBindings,20);
  assert.deepEqual(result.deployment.versions,[{version_id:phase==='switch'?r2Version:legacyVersion,percentage:100}]);
  assert.deepEqual(result.compatibleRecovery.versions,[{version_id:legacyVersion,percentage:100}]);
  assert.equal(calls.filter(c=>c.path.endsWith('/deployments')).length,2);
  assert.ok(calls.every(c=>c.method==='GET'));
 }
});
test('version gate fails closed on wrong artifact, old rollback, missing or different binding, public bucket and deployment race',async()=>{
 for(const fault of ['wrong-tag','missing-binding','wrong-bucket','changed-original','missing-version','public','expiry','race','split']){
  const {api,calls}=versionsFixture({fault});
  await assert.rejects(verifyR2VersionPair(api,intent),fault);
  assert.ok(calls.every(c=>c.method==='GET'));
 }
 const {api}=versionsFixture({phase:'recover',fault:'old-active'});
 await assert.rejects(verifyR2VersionPair(api,{...intent,phase:'recover'}));
 await assert.rejects(verifyR2VersionPair(api,{...intent,legacyVersion:ACTIVE_VERSION}));
});
