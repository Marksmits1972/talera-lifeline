// Explicit protected upload trigger; no runtime changes.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,rmSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {activatePreparedR2Upload,prepareAndUploadExistingR2,verifyExistingR2Recovery,verifyGreenCandidate,WORKER,CANDIDATE_BRANCH} from './f5-whatsapp-r2-release-preflight.mjs';

const e=process.env;
const mode=process.argv[2];
assert.deepEqual(process.argv.slice(2),[mode]);
assert.ok(['--check-only','--upload','--release'].includes(mode));
const candidate={candidateSha:e.F5_TESTED_SOURCE_SHA,archiveSha256:e.F5_TESTED_ARCHIVE_SHA256,zipSha256:e.F5_TESTED_ZIP_SHA256,runId:e.F5_TESTED_RUN_ID,artifactId:e.F5_TESTED_ARTIFACT_ID};
assert.equal(e.GITHUB_REPOSITORY,'Marksmits1972/talera-lifeline');
assert.equal(e.GITHUB_REF_NAME,mode==='--release'?CANDIDATE_BRANCH:'technical/free-f5-release-token-readonly-20261209');
if(mode==='--release'){
 assert.equal(e.GITHUB_EVENT_NAME,'push');
 assert.equal(candidate.candidateSha,e.GITHUB_SHA);
 assert.match(e.GITHUB_RUN_ID,/^[1-9][0-9]*$/);
 candidate.currentReleaseRunId=e.GITHUB_RUN_ID;
}
assert.ok(e.GH_TOKEN);
const get=async(path,raw=false)=>{
 const r=await fetch('https://api.github.com/repos/'+e.GITHUB_REPOSITORY+path,{headers:{Authorization:'Bearer '+e.GH_TOKEN,Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(60000)});
 assert.equal(r.status,200,'GitHub evidence request failed');
 return raw?r.text():r.json();
};
const current=async()=>assert.equal((await get('/git/ref/heads/'+CANDIDATE_BRANCH)).object.sha,candidate.candidateSha,'Candidate branch changed; stop');
await current();
await verifyGreenCandidate(get,candidate);
const cwd=resolve('candidate');
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd,encoding:'utf8'}).trim(),candidate.candidateSha);
const dir=join(cwd,'r20-dev/free-10m-f5');
const source=JSON.parse(readFileSync(join(dir,'wrangler.staging.jsonc'),'utf8'));
const cli=join(cwd,'node_modules/.bin/wrangler');
const help=execFileSync(cli,['versions','upload','--help'],{cwd,encoding:'utf8'});
for(const flag of ['--tag','--message','--config','--dry-run','--keep-vars'])assert.ok(help.includes(flag),'Pinned Wrangler missing '+flag);
if(mode==='--check-only'){
 assert.ok(!e.TALERA_CLOUDFLARE_RELEASE_TOKEN);
 console.log('TALERA_UPLOAD_TRANSPORT_PRECHECK_PASS');
}else{
 assert.equal(e.CLOUDFLARE_ACCOUNT_ID?.trim(),'6a396704721632d6d1889be48213c3a0');
 const token=e.TALERA_CLOUDFLARE_RELEASE_TOKEN;assert.ok(token);
 const active={id:e.F5_EXPECTED_ACTIVE_VERSION,candidateSha:e.F5_EXPECTED_ACTIVE_SOURCE_SHA,archiveSha256:e.F5_EXPECTED_ACTIVE_ARCHIVE_SHA256};
 const recovery={id:e.F5_COMPATIBLE_RECOVERY_VERSION,candidateSha:e.F5_COMPATIBLE_RECOVERY_SOURCE_SHA,archiveSha256:e.F5_COMPATIBLE_RECOVERY_ARCHIVE_SHA256};
 const gate={expectedDeploymentId:e.F5_EXPECTED_DEPLOYMENT_ID,active,recovery};
 const root='/workers/scripts/'+WORKER;
 const api=async(method,path,body)=>{
  if(method==='POST')assert.ok(mode==='--release'&&path===root+'/deployments');
  else {assert.equal(method,'GET');assert.ok(path===root+'/deployments'||path===root+'/subdomain'||path.startsWith(root+'/versions/'));}
  const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+e.CLOUDFLARE_ACCOUNT_ID.trim()+path,{method,redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(25000)});
  assert.ok(r.ok,'Cloudflare '+method+' failed HTTP '+r.status);const j=await r.json();assert.equal(j.success,true);return j.result;
 };
 const upload=async({worker,config,annotations})=>{
  assert.equal(worker,WORKER);await current();
  const file=join(dir,'wrangler.release-generated.json');
  // Wrangler does not recognize previews_enabled; the API gate verifies it remotely.
  const {previews_enabled,...wranglerConfig}=config;
  assert.equal(previews_enabled,false);
  writeFileSync(file,JSON.stringify(wranglerConfig),{flag:'wx',mode:0o600});
  try{
   const args=['versions','upload','--config',file,'--keep-vars','--tag',annotations['workers/tag'],'--message',annotations['workers/message']];
   const env={PATH:e.PATH,HOME:e.HOME,CI:'true',CLOUDFLARE_ACCOUNT_ID:e.CLOUDFLARE_ACCOUNT_ID.trim(),CLOUDFLARE_API_TOKEN:token.trim(),WRANGLER_SEND_METRICS:'false'};
   const out=execFileSync(cli,args,{cwd,env,encoding:'utf8',timeout:600000});
   const ids=[...out.matchAll(/(?:Worker )?Version ID:\s*([a-f0-9-]{36})/gi)].map(m=>m[1]);
   assert.equal(new Set(ids).size,1,'Ambiguous upload ID; do not retry');
   return {id:ids[0]};
  }finally{rmSync(file,{force:true});}
 };
 const prepare=()=>prepareAndUploadExistingR2({get,api,upload,source,candidate,...gate});
 if(mode==='--release'){
  const kept=await prepare();
  console.log('TALERA_RELEASE_VERSIONS',JSON.stringify({previous:active.id,prepared:kept.uploadedVersion}));
  await current();
  const result=await activatePreparedR2Upload(api,{...gate,uploaded:{id:kept.uploadedVersion,candidateSha:candidate.candidateSha,archiveSha256:candidate.archiveSha256}});
  console.log('TALERA_RELEASE_VERIFIED',JSON.stringify(result));
 }else{
  try{console.log('TALERA_INACTIVE_VERSION_UPLOAD_PASS',JSON.stringify(await prepare()));}
  finally{await verifyExistingR2Recovery(api,gate);}
 }
}
