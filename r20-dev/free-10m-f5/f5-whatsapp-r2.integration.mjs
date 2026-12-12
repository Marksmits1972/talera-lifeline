// The same existing F5 Worker, actual local workerd DO and R2 bindings.
// Only disposable synthetic input, no remote deployment or real account.
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {build} from 'esbuild';
import {mkdirSync,rmSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),origin='http://127.0.0.1:8848';
const gate='1'.repeat(64),nonce=randomUUID().slice(0,8),persist=path.join(here,'generated','whatsapp-r2-'+nonce);
const delay=ms=>new Promise(r=>setTimeout(r,ms)),sha=b=>createHash('sha256').update(b).digest('hex');
let worker,requests=0;
mkdirSync(persist,{recursive:true});
const config=JSON.parse(readFileSync(path.join(here,'wrangler.jsonc'),'utf8'));
const bundle=path.join(persist,'f5-worker.mjs');
// Compile the identical Worker entry and serve the prebuilt existing public
// asset directory. All DO/R2 requests use real local workerd bindings.
await build({entryPoints:[path.join(here,'f5-worker.mjs')],bundle:true,format:'esm',external:['cloudflare:workers'],outfile:bundle});
async function start(mode,{configured=true,assetBinding=true}={}){
 worker=new Miniflare(convertV4MiniflareOptions({name:config.name,modules:true,scriptPath:bundle,compatibilityDate:config.compatibility_date,
  resourcePersistencePath:path.join(persist,'state'),...(assetBinding?{assets:{directory:path.resolve(here,config.assets.directory),binding:'ASSETS',run_worker_first:true,routerConfig:{has_user_worker:true}}}:{}),
  durableObjects:Object.fromEntries(config.durable_objects.bindings.map(b=>[b.name,{className:b.class_name,useSQLite:true}])),
  r2Buckets:Object.fromEntries(config.r2_buckets.map(b=>[b.binding,b.bucket_name])),
  bindings:{...config.vars,...(configured?{STAGING_F5_KEY:gate}:{}),STAGING_ACCESS_KEY:'2'.repeat(64),STAGING_SOCIAL_KEY:'3'.repeat(64),
   AUTH_NAMESPACE_KEY:'SYNTHETIC_R2_TEST_ONLY_ACCOUNT_KEY_NOT_PRODUCTION',DEMO_IDENTITY_KEY:'SYNTHETIC_R2_TEST_ONLY_SOCIAL_KEY_NOT_PRODUCTION',WHATSAPP_MEDIA_WRITE_MODE:mode}}));
 const health=await worker.dispatchFetch(origin+'/__f5/health');assert.equal(health.status,200,(await health.text()).slice(0,2000));
}
async function stop(){if(worker){await worker.dispose();worker=null}}
async function req(method,route,{cookie,body,mime='application/json',headers={}}={}){
 requests++;
 return worker.dispatchFetch(origin+route,{method,headers:{origin,'x-talera-f5-key':gate,'cf-connecting-ip':'192.0.2.11',...(cookie?{cookie}:{}),...(body===undefined?{}:{'content-type':mime}),...headers},
  body:body===undefined?undefined:mime==='application/json'?JSON.stringify(body):body,redirect:'manual'});
}
// Synthetic bounded-input regression on the same local Worker. The stream
// deliberately has no declared Content-Length; it contains no account data.
async function oversized(route,max,{cookie,mime='application/json'}={}){
 const body=new ReadableStream({start(controller){controller.enqueue(new Uint8Array(max+1));controller.close()}});
 const r=await worker.dispatchFetch(origin+route,{method:'POST',headers:{origin,'x-talera-f5-key':gate,'cf-connecting-ip':'192.0.2.11','content-type':mime,...(cookie?{cookie}:{})},body,duplex:'half',redirect:'manual'});
 return r.status;
}
async function ok(r){assert.equal(r.status,200,(await r.clone().text()).slice(0,400));return r}
async function account(suffix,birthDate='1974-04-02'){
 const r=await ok(await req('POST','/api/register',{body:{email:'r2-'+nonce+suffix+'@example.invalid',username:'r2'+nonce+suffix,displayName:'Synthetic owner',password:'Synthetic_R2_Test_123456!',birthDate}}));
 const cookie=/talera_sid=[a-f0-9]{64}/.exec(r.headers.get('set-cookie')||'')?.[0];assert.ok(cookie);return cookie;
}
async function create(cookie,local){
 const draft=await (await ok(await req('POST','/api/pwa/memory-link',{cookie,body:{localMemoryId:'synthetic-'+local,title:'Original title',storyText:'Exact original story',eventDate:'2020-03-19',consent:true}}))).json();
 const link=await (await ok(await req('POST','/api/memories/'+draft.memoryId+'/shares',{cookie,body:{consent:true,hours:1}}))).json();
 assert.ok(Math.abs(link.expiresAt-Date.now()-168*3600000)<60000);
 return {...link,route:new URL(link.link).pathname,upload:'/api/shares/'+link.id};
}
const photo=Uint8Array.from([255,216,42,255,217]),audio=Uint8Array.of(3,4,5),poster=Uint8Array.of(8,7,6);
const video=Uint8Array.from({length:1048576},(_,i)=>i&255);
const item=(kind,mime,parts)=>({kind,mime,size:parts.reduce((n,x)=>n+x.length,0),parts:parts.length,hashes:parts.map(sha)});
async function claim(link,probe=false){
 const entry=await ok(await req('GET',link.route));
 const html=await entry.clone().text(),scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
 assert.equal(scripts.length,1,'Claim page contains only the fixed claim script');
 const scriptHash=createHash('sha256').update(scripts[0][1],'utf8').digest('base64');
 const directive=(entry.headers.get('content-security-policy')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('script-src '));
 assert.equal(directive,"script-src 'sha256-"+scriptHash+"'",'Guest claim CSP must authorize exactly the delivered script');
 const cookie=/__Host-talera_g_[a-f0-9]{24}=[a-f0-9]{64}/.exec(entry.headers.get('set-cookie')||'')?.[0];
 assert.ok(cookie);assert.match(entry.headers.get('set-cookie'),/Secure; HttpOnly; SameSite=Lax/);
 if(probe)assert.equal(await oversized(link.route+'/claim',16,{cookie}),413);
 await ok(await req('POST',link.route+'/claim',{cookie,body:{}}));return cookie;
}
async function verifySharedScriptPolicy(link,cookie){
 const response=await ok(await req('GET',link.route,{cookie}));
 const html=await response.text();
 const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
 const inline=scripts.filter(([,attributes])=>!/\bsrc\s*=|type="application\/json"/i.test(attributes));
 const hashes=inline.map(([, ,source])=>"'sha256-"+createHash('sha256').update(source).digest('base64')+"'");
 assert.equal(new Set(hashes).size,37);
 const policy=(response.headers.get('content-security-policy')||'').split(';').map(directive=>directive.trim());
 assert.equal(policy.find(directive=>directive.startsWith('script-src ')),"script-src 'self' "+hashes.join(' '));
}
async function matched(link,part,cookie,bytes){
 const r=await ok(await req('GET',link.route+part,{cookie}));
 assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(sha(new Uint8Array(await r.arrayBuffer())),sha(bytes));
}
async function assertReadiness(expected){
 const response=await req('GET','/__f5/ready');
 assert.equal(response.status,expected?200:503);
 assert.match(response.headers.get('cache-control')||'',/no-store/);
 assert.deepEqual(await response.json(),{ready:expected});
}
try {
 await start('legacy',{configured:false});
 await assertReadiness(false);
 for(const route of ['/mijn-leven','/present','/tell','/manifest.webmanifest','/api/me'])
  assert.equal((await req('GET',route)).status,503);
 await stop();
 await start('legacy',{assetBinding:false});
 await assertReadiness(false);
 await stop();
 await start('legacy');
 await assertReadiness(true);
 for(const route of ['/mijn-leven','/present','/tell','/manifest.webmanifest'])
  await ok(await req('GET',route));
 assert.equal((await req('GET','/api/me')).status,401);
 console.log('TALERA_CORE_READINESS_LOCAL_PASS');
 const owner=await account('a'),other=await account('b','1967-09-11');
 for(const route of ['/mijn-leven','/meldingen','/mijn-leven?published=local-12345678']){
  const responses=await Promise.all([owner,other].map(async cookie=>ok(await req('GET',route,{cookie}))));
  const pages=await Promise.all(responses.map(response=>response.text()));
  const data=pages.map(html=>/<html[^>]+data-talera-birth-year="([0-9]{4})"[^>]+data-talera-database="(talera-free-local-[a-f0-9]{32}-v1)"/.exec(html));
  assert.ok(data.every(Boolean));
  assert.notEqual(data[0][2],data[1][2]);
  assert.deepEqual(data.map(match=>match[1]),['1974','1967']);
  const scripts=html=>[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(match=>match[1]);
  assert.deepEqual(scripts(pages[0]),scripts(pages[1]));
  for(const [index,response] of responses.entries()){
   const inline=[...pages[index].matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(([,attributes])=>!/\bsrc\s*=/i.test(attributes))
    .map(([, ,source])=>"'sha256-"+createHash('sha256').update(source).digest('base64')+"'");
   const policy=(response.headers.get('content-security-policy')||'').split(';').map(directive=>directive.trim());
   const scriptPolicy=policy.find(directive=>directive.startsWith('script-src '));
   assert.equal(new Set(inline).size,route==='/mijn-leven'?21:20);
   assert.deepEqual(new Set(scriptPolicy.split(' ').slice(1)),new Set(["'self'",...inline]));
  }
 }

 // Only the signed-out editor uses the fixed scripts from the packaged shell.
 const tellScripts=[];
 for(const route of ['/tell','/tell?edit=local-12345678']){
  const page=await ok(await req('GET',route));
  const html=await page.text();
  const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  assert.equal(scripts.length,10);
  assert.ok(scripts.every(script=>!(/\bsrc\s*=/i.test(script[1]))));
  const hashes=scripts.map(script=>"'sha256-"+createHash('sha256').update(script[2],'utf8').digest('base64')+"'");
  const policy=(page.headers.get('content-security-policy')||'').split(';').map(directive=>directive.trim());
  assert.equal(policy.find(directive=>directive.startsWith('script-src ')),"script-src "+hashes.join(' '));
  tellScripts.push(hashes);
 }
 assert.deepEqual(tellScripts[0],tellScripts[1]);
 for(const route of ['/mijn-leven','/meldingen','/mijn-leven?published=local-12345678']){
  const page=await ok(await req('GET',route));
  const html=await page.text();
  const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  const inline=scripts.filter(script=>!(/\bsrc\s*=/i.test(script[1])));
  assert.equal(inline.length,route==='/mijn-leven'?20:19);
  const hashes=inline.map(script=>"'sha256-"+createHash('sha256').update(script[2],'utf8').digest('base64')+"'");
  const policy=(page.headers.get('content-security-policy')||'').split(';').map(directive=>directive.trim());
  const scriptPolicy=policy.find(directive=>directive.startsWith('script-src '));
  assert.deepEqual(new Set(scriptPolicy.split(' ').slice(1)),new Set(["'self'",...hashes]));
 }

 // Direct memory IDs remain route data, with identical guard code.
 // Verify the exact same account and runtime have a fixed timeline script
 // when the verified private birth date changes.
 const signedInPresent=async()=>{
  const page=await ok(await req('GET','/present',{cookie:owner}));
  const html=await page.text();
  const date=/<html[^>]+data-talera-birth-date="([^"]+)"/.exec(html)?.[1];
  const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(match=>match[1]);
  return {date,scripts};
 };
 const beforeBirthdate=await signedInPresent();
 await ok(await req('POST','/api/profile/birthdate',{cookie:owner,body:{birthDate:'1974-04-03'}}));
 const afterBirthdate=await signedInPresent();
 assert.equal(beforeBirthdate.date,'1974-04-02');
 assert.equal(afterBirthdate.date,'1974-04-03');
 assert.deepEqual(beforeBirthdate.scripts,afterBirthdate.scripts);
 await ok(await req('POST','/api/profile/birthdate',{cookie:owner,body:{birthDate:beforeBirthdate.date}}));
 const signedInPresentHashes=new Set();
 let signedInPresentPolicy;
 for(const query of ['', '?talera_menu=hub','?talera_menu=tv','?year=2020','?theme=Familie','?memory=42','?memory=1031','?memory=51',
   '?memory=local-12345678','?memory=local-12345678&theme=Familie','?memory=local-12345678&decade=2020','?received='+'a'.repeat(64)]){
  const route='/present'+query;
  const readPresent=async cookie=>{
   const page=await ok(await req('GET',route,{cookie}));
   const html=await page.text();
   const scope=/<html[^>]+data-talera-presentation-scope="([a-f0-9]{64})"/.exec(html)?.[1];
   assert.ok(scope);
   assert.ok(html.includes('data-talera-database="talera-free-local-'+scope.slice(0,32)+'-v1"'));
   assert.ok(html.includes('data-talera-edit-return-key="talera-free-edit-return-'+scope.slice(0,32)+'"'));
   const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
   assert.equal(scripts.filter(([,attributes])=>/\bid="talera-present-photo-text-script"/.test(attributes)).length,1);
   const sources=scripts.map(match=>match[2]);
   assert.ok(sources.every(script=>!script.includes(scope)));
   for(const [,attributes,source] of scripts){
    if(!/\bsrc\s*=/i.test(attributes))signedInPresentHashes.add("'sha256-"+createHash('sha256').update(source).digest('base64')+"'");
   }
   const directives=(page.headers.get('content-security-policy')||'').split(';').map(directive=>directive.trim());
   const policy=directives.find(directive=>directive.startsWith('script-src '));
   signedInPresentPolicy??=policy;
   assert.equal(policy,signedInPresentPolicy);
   return {scope,sources};
  };
  const [one,two]=await Promise.all([owner,other].map(readPresent));
  assert.notEqual(one.scope,two.scope);
  assert.deepEqual(one.sources,two.sources);
 }
 assert.equal(signedInPresentHashes.size,42,'The existing private presentation plus exactly one photo-text script');
 assert.deepEqual(new Set(signedInPresentPolicy.split(' ').slice(1)),new Set(["'self'",...signedInPresentHashes]));
 const presentHashes=new Set();
 let presentPolicy;
 for(const query of ['', '?talera_menu=hub','?talera_menu=tv','?year=2020','?theme=Familie',
   '?memory=42','?memory=1031','?memory=local-12345678','?memory=local-87654321',
   '?memory=local-12345678&decade=2020','?memory=local-12345678&theme=Familie','?received='+'a'.repeat(64)]){
  const page=await ok(await req('GET','/present'+query));
  const html=await page.text();
  for(const [,attrs,script] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
   if(!/\bsrc\s*=/i.test(attrs))presentHashes.add("'sha256-"+createHash('sha256').update(script,'utf8').digest('base64')+"'");
  }
  const policy=(page.headers.get('content-security-policy')||'').split(';').map(directive=>directive.trim());
  const scriptPolicy=policy.find(directive=>directive.startsWith('script-src '));
  presentPolicy??=scriptPolicy;
  assert.equal(scriptPolicy,presentPolicy);
 }
 assert.equal(presentHashes.size,33,'Signed-out presentation has one fewer inline script after obsolete motor removal');
 assert.deepEqual(new Set(presentPolicy.split(' ').slice(1)),new Set(["'self'",...presentHashes]));
 const entryGuards=[];
 for(const id of ['local-12345678','local-87654321','42','1031']){
  const page=await ok(await req('GET','/present?memory='+id));
  const html=await page.text();
  const guard=/<script id="talera-direct-memory-entry-guard" data-memory="([^"]+)">([\s\S]*?)<\/script>/.exec(html);
  assert.ok(guard);
  assert.equal(guard[1],id);
  entryGuards.push(guard[2]);
 }
 assert.ok(entryGuards.every(guard=>guard===entryGuards[0]));
 for(const cookie of [owner,other]){
  for(const route of ['/tell','/tell?edit=local-12345678']){
   const signedInTell=await ok(await req('GET',route,{cookie}));
   assert.equal(signedInTell.headers.get('x-talera-free-f5'),'personalized-durable-account');
   const html=await signedInTell.text();
   const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
   const hashes=scripts.filter(([,attributes])=>!/\bsrc\s*=/i.test(attributes))
    .map(([, ,source])=>"'sha256-"+createHash('sha256').update(source).digest('base64')+"'");
   assert.equal(new Set(hashes).size,11);
   const policy=(signedInTell.headers.get('content-security-policy')||'').split(';').map(directive=>directive.trim());
   assert.equal(policy.find(directive=>directive.startsWith('script-src ')),"script-src 'self' "+hashes.join(' '));
  }
 }

 // The private backup page keeps the existing account-derived DB scope and
 // permits only its two approved fixed inline scripts plus same-origin modules.
 assert.equal((await req('GET','/__f5/backup')).status,401);
 let backupScopes=[];
 for(const cookie of [owner,other]){
  const page=await ok(await req('GET','/__f5/backup',{cookie}));
  assert.equal(page.headers.get('cache-control'),'private, no-store');
  const html=await page.text();
  const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
  const inline=scripts.filter(x=>!(/\bsrc=/.test(x[1])));
  assert.equal(inline.length,2);
  assert.deepEqual(scripts.filter(x=>/\bsrc=/.test(x[1])).map(x=>x[1]),[' type="module" src="/__f5/backup-controller.mjs"',' type="module" src="/__f5/f5-transfer-controller.mjs"']);
  const hashes=inline.map(x=>"'sha256-"+createHash('sha256').update(x[2],'utf8').digest('base64')+"'");
  const policy=(page.headers.get('content-security-policy')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('script-src '));
  assert.equal(policy,"script-src 'self' "+hashes.join(' '));
  assert.doesNotMatch(html,/<[^>]+\son[a-z]+\s*=/i);
  const scope=/data-database="(talera-free-local-[a-f0-9]{32}-v1)"/.exec(html)?.[1];assert.ok(scope);backupScopes.push(scope);
 }
 assert.notEqual(backupScopes[0],backupScopes[1]);
 console.log('TALERA_PRIVATE_BACKUP_SCRIPT_POLICY_PASS');
 for(const mode of ['present','record']){
  const route='/vertelmodus-embed?mode='+mode;
  assert.equal((await req('GET',route)).status,401);
  const page=await ok(await req('GET',route,{cookie:owner}));
  const html=await page.text();
  const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  assert.deepEqual(scripts.map(script=>script[1]),['','']);
  const hashes=scripts.map(script=>"'sha256-"+createHash('sha256').update(script[2],'utf8').digest('base64')+"'");
  const policy=(page.headers.get('content-security-policy')||'').split(';').map(directive=>directive.trim());
  assert.equal(policy.find(directive=>directive.startsWith('script-src ')),"script-src "+hashes.join(' '));
  assert.ok(policy.includes("frame-ancestors 'self'"));
  assert.equal(page.headers.get('x-frame-options'),'SAMEORIGIN');
  assert.equal(page.headers.get('cache-control'),'private, no-store');
 }
 // Historical QA entrypoints remain retired for both signed-out and
 // synthetic authenticated browsers. They cannot issue access cookies.
 for(const route of ['/__f5/start','/__f5/entry'])for(const cookie of [undefined,owner,other]){
  const redirect=await req('GET',route,{cookie});
  assert.equal(redirect.status,302);
  assert.equal(redirect.headers.get('location'),'/mijn-leven');
  assert.equal(redirect.headers.get('cache-control'),'no-store');
  assert.equal(redirect.headers.get('set-cookie'),null);
  for(const method of ['HEAD','POST']){
   const denied=await req(method,route,{cookie,body:method==='POST'?{}:undefined});
   assert.equal(denied.status,410);
   assert.equal(denied.headers.get('location'),null);
   assert.equal(denied.headers.get('set-cookie'),null);
  }
 }
 console.log('TALERA_RETIRED_QA_ACCESS_ROUTES_PASS');
 // The same real local Worker must reject retired cleanup routes before
 // loading either public or private Home, regardless of account or method.
 for(const route of ['/mijn-leven?wis-alle-verhalen=nu',
   '/mijn-leven/opschonen-cfd3450b58ef9410b64a26cc84c2045c',
   '/mijn-leven?wis-alle-verhalen=nu&fbclid=synthetic',
   '/mijn-leven?WIS-ALLE-VERHALEN=nu']){
  for(const cookie of [undefined,owner,other])for(const method of ['GET','HEAD','POST']){
   const denied=await req(method,route,{cookie});
   assert.equal(denied.status,404,'Retired reset route must fail closed');
   assert.equal(denied.headers.get('location'),null);
   assert.ok(!(await denied.text()).includes('talera-owner-delete-on-request'));
  }
 }
 console.log('TALERA_RETIRED_LOCAL_RESET_REAL_WORKER_ROUTES_PASS');
 // Oversized streams fail before valid storage/registration; normal valid
 // requests immediately following them still work.
 assert.equal(await oversized('/api/login',16000),400);
 assert.equal(await oversized('/api/pwa/memory-link',16500,{cookie:owner}),413);
 const old=await create(owner,'old-'+nonce);
 assert.equal(await oversized(old.upload+'/photo-full',1800000,{cookie:owner,mime:'image/jpeg'}),413);
 assert.equal(await oversized(old.upload+'/poster/0',1500000,{cookie:owner,mime:'image/jpeg'}),413);
 assert.equal(await oversized(old.upload+'/media/0/0',1048576,{cookie:owner,mime:'image/jpeg'}),413);
 assert.equal(await oversized(old.upload+'/manifest',30000,{cookie:owner}),413);
 await ok(await req('POST',old.upload+'/media/0/0',{cookie:owner,mime:'image/jpeg',body:photo}));
 await ok(await req('POST',old.upload+'/manifest',{cookie:owner,body:{version:1,items:[item('photo','image/jpeg',[photo])],narrationCues:[],narrationDurationMs:0}}));
 const oldGuest=await claim(old,true);await verifySharedScriptPolicy(old,oldGuest);await matched(old,'/media/0/0',oldGuest,photo);
 assert.equal(await oversized(old.route+'/heart',2400,{cookie:oldGuest}),413);
 console.log('TALERA_LOCAL_STREAM_BYTE_LIMITS_PASS',JSON.stringify({routes:8,normalClaimAndExactMediaPreserved:true,synthetic:true}));
 await stop();await start('r2');
 await matched(old,'/media/0/0',oldGuest,photo);
 const fresh=await create(owner,'r2-'+nonce),t=performance.now(),before=requests;
 assert.equal((await req('POST',fresh.upload+'/media/0/0',{cookie:other,mime:'image/jpeg',body:photo})).status,403);
 assert.equal((await req('GET',fresh.route+'/media/0/0')).status,404);
 await ok(await req('POST',fresh.upload+'/media/0/0',{cookie:owner,mime:'image/jpeg',body:photo}));
 const chunks=Array.from({length:5},()=>video);
 for(let i=0;i<chunks.length;i++)await ok(await req('POST',fresh.upload+'/media/1/'+i,{cookie:owner,mime:'video/mp4',body:chunks[i]}));
 await ok(await req('POST',fresh.upload+'/media/2/0',{cookie:owner,mime:'audio/mp4',body:audio}));
 await ok(await req('POST',fresh.upload+'/poster/1',{cookie:owner,mime:'image/jpeg',body:poster}));
 const doc={version:1,items:[item('photo','image/jpeg',[photo]),item('video','video/mp4',chunks),item('audio','audio/mp4',[audio])],
  posters:[{mediaIndex:1,mime:'image/jpeg',size:poster.length,sha256:sha(poster)}],
  narrationCues:[{t:0,index:0,mediaIndex:0},{t:1000,index:1,mediaIndex:1}],narrationDurationMs:2000,compactPreview:{version:1,title:false,photo:false}};
 await ok(await req('POST',fresh.upload+'/manifest',{cookie:owner,body:doc}));
 // Preserve the existing legacy scalar endpoints and Range contract.
 await ok(await req('POST',fresh.upload+'/video',{cookie:owner,mime:'video/mp4',body:video.subarray(0,1024)}));
 const uploadMs=performance.now()-t,guest=await claim(fresh);
 await verifySharedScriptPolicy(fresh,guest);
 const page=await ok(await req('GET',fresh.route,{cookie:guest}));assert.equal(page.headers.get('x-talera-free-f5'),'original-presentation-one-memory-capability');
 assert.equal((await req('GET',fresh.route+'/media/1/0')).status,404);
 assert.equal((await req('GET','/wa/v1/'+sha(Buffer.from(fresh.id))+'/asset-1-0')).status,404);
 await matched(fresh,'/media/0/0',guest,photo);
 for(let i=0;i<chunks.length;i++)await matched(fresh,'/media/1/'+i,guest,chunks[i]);
 await matched(fresh,'/media/2/0',guest,audio);await matched(fresh,'/poster/1',guest,poster);
 for(const [range,start,end] of [['bytes=0-1',0,1],['bytes=128-159',128,159],['bytes=-16',1008,1023]]){
  const r=await req('GET',fresh.route+'/video',{cookie:guest,headers:{range}});assert.equal(r.status,206);
  assert.equal(r.headers.get('content-range'),'bytes '+start+'-'+end+'/1024');
  assert.equal(sha(new Uint8Array(await r.arrayBuffer())),sha(video.subarray(start,end+1)));
 }
 assert.equal((await req('GET',fresh.route+'/video',{cookie:guest,headers:{range:'bytes=1024-'}})).status,416);
 const head=await req('HEAD',fresh.route+'/video',{cookie:guest});assert.equal(head.status,200);assert.equal(head.headers.get('content-length'),'1024');
 // Simulate process restart and disable NEW R2 writes while keeping dual reads.
 await stop();await start('legacy');await matched(fresh,'/media/1/0',guest,video);await matched(old,'/media/0/0',oldGuest,photo);
 await ok(await req('POST',fresh.upload+'/revoke',{cookie:owner,body:{}}));
 assert.equal((await req('GET',fresh.route+'/media/1/0',{cookie:guest})).status,404);
 assert.equal((await req('GET',fresh.route+'/video',{cookie:guest,headers:{range:'bytes=0-1'}})).status,404);
 await matched(old,'/media/0/0',oldGuest,photo);
 console.log('TALERA_WHATSAPP_R2_ACTUAL_WORKER_ROUTE_PASS',JSON.stringify({mediaBytes:5*video.length+photo.length+audio.length+poster.length+1024,requestCount:requests-before,uploadMs:Math.round(uploadMs),r2Writes:9,legacyAndR2Restart:true,rollbackRead:true,claimAndRange:true,private:true,synthetic:true}));
}finally{await stop();rmSync(persist,{recursive:true,force:true})}
