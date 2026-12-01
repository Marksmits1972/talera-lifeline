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
