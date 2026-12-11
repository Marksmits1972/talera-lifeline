// F5 real local Cloudflare runtime: bounded synthetic end-to-end integration.
// No live TALERA database, account, media, service or production deployment.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {renderGuestPresentation,renderTaleraLanding,guestClientScript} from './f5-guest-experience.mjs';
import {spawn} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const generated=path.join(here,'generated');
mkdirSync(generated,{recursive:true});
const executable=path.resolve('node_modules/.bin/wrangler');
const port=8799,origin='http://127.0.0.1:'+port;
const f5='1'.repeat(64),auth='2'.repeat(64),social='3'.repeat(64);
const authNamespace='SYNTHETIC_F5_AUTH_NAMESPACE_NOT_PRODUCTION_20261108';
const signatureSecret='SYNTHETIC_F5_SOCIAL_IDENTITY_NOT_PRODUCTION_20261108';
const users=[
 {email:'f5-owner@example.invalid',username:'f5-owner',displayName:'F5 fictieve eigenaar',password:'Fake_Test_Password_1001',birthDate:'1974-04-02'},
 {email:'f5-reader@example.invalid',username:'f5-reader',displayName:'F5 fictieve lezer',password:'Fake_Test_Password_1002',birthDate:'1980-01-03'},
 {email:'f5-other@example.invalid',username:'f5-other',displayName:'F5 fictieve derde',password:'Fake_Test_Password_1003',birthDate:'1995-12-31'}
];
let proc=null,exited=false,logs='',calls=0;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
function start(){
  exited=false;logs='';
  proc=spawn(executable,[
    'dev','--local','--ip','127.0.0.1','--port',String(port),
    '--config',path.join(here,'wrangler.jsonc'),
    '--persist-to',path.join(generated,'durable'),
    '--var','STAGING_F5_KEY:'+f5,
    '--var','STAGING_ACCESS_KEY:'+auth,
    '--var','STAGING_SOCIAL_KEY:'+social,
    '--var','AUTH_NAMESPACE_KEY:'+authNamespace,
    '--var','DEMO_IDENTITY_KEY:'+signatureSecret,
    '--log-level','error'
  ],{env:{...process.env,CI:'true',BROWSER:'none',NO_COLOR:'1'},stdio:['ignore','pipe','pipe']});
  proc.on('exit',()=>{exited=true});
  for(const stream of [proc.stdout,proc.stderr])
    stream.on('data',v=>logs=(logs+v.toString()).slice(-7500));
}
async function stop(){
  if(!proc||exited)return;
  proc.kill('SIGTERM');
  await Promise.race([new Promise(r=>proc.once('exit',r)),pause(4000)]);
}
async function request(method,route,{body,cookie,ip='192.0.2.11',gate=true,extra={}}={}){
  calls++;
  const headers={origin,'cf-connecting-ip':ip,accept:'application/json',...extra};
  if(gate)headers['x-talera-f5-key']=f5;
  if(cookie)headers.cookie=cookie;
  if(body)headers['content-type']='application/json';
  const response=await fetch(origin+route,{method,headers,
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(17000)});
  let data;
  const raw=await response.text();
  try{data=JSON.parse(raw)}catch{data=raw}
  return {status:response.status,data,cookie:response.headers.get('set-cookie'),
    cache:response.headers.get('cache-control'),stage:response.headers.get('x-talera-free-f5')};
}
async function ready(){
  for(let i=0;i<120;i++){
    if(exited)throw Error('F5 Cloudflare runtime exited: '+logs);
    try{
      const health=await request('GET','/__f5/health',{gate:false});
      if(health.status===200&&health.data.closedQa===true&&
         health.data.realAccountsCertified===false)return;
    }catch{}
    await pause(350);
  }
  throw Error('F5 runtime not ready: '+logs);
}
function cookieOf(r){
  assert.match(r.cookie||'',/HttpOnly; Secure/);
  const match=/talera_sid=([a-f0-9]{64})/.exec(r.cookie);
  assert.ok(match,'Session cookie expected');
  return 'talera_sid='+match[1];
}
const storyId='f5-synthetic-memory-001';
const route=op=>'/__social/memory/'+storyId+'/'+op;
async function run(){
  start();await ready();
  const noGate=await request('GET','/mijn-leven',{gate:false});
  assert.equal(noGate.status,403,'No public staging HTML without F5 gate');
  assert.equal((await request('GET','/api/me',{gate:false})).status,403);
  const entry=await request('GET','/__f5/entry',{gate:false});
  assert.equal(entry.status,200);
  assert.match(String(entry.data),/TALERA Free — beveiligde ontwikkeltoegang/);
  const challenge=await fetch(origin+'/__f5/entry',{
    method:'GET',signal:AbortSignal.timeout(15000)
  });
  assert.equal(challenge.status,200);
  const csrfCookie=/talera_f5_entry=[^;]+/.exec(
    challenge.headers.get('set-cookie')||'')?.[0];
  const csrfToken=/name="csrf" value="([0-9a-f.]+)"/.exec(await challenge.text())?.[1];
  assert.ok(csrfCookie&&csrfToken,'Signed Safari form token and cookie required');
  const openOptions={
    method:'POST',
    headers:{'content-type':'application/x-www-form-urlencoded',cookie:csrfCookie},
    body:new URLSearchParams({key:f5,csrf:csrfToken}),
    redirect:'manual',signal:AbortSignal.timeout(15000)
  };
  const noCsrf=await fetch(origin+'/__f5/entry',{...openOptions,
    body:new URLSearchParams({key:f5})});
  assert.equal(noCsrf.status,403,'Forged form without CSRF proof must be rejected');
  const foreign=await fetch(origin+'/__f5/entry',{...openOptions,
    headers:{...openOptions.headers,origin:'https://attacker.example'}});
  assert.equal(foreign.status,403,'Foreign Origin must still be rejected');
  // Safari native form can omit Origin entirely: keep accepting it only
  // when the signed same-origin double-submit challenge is present.
  const browserOpen=await fetch(origin+'/__f5/entry',openOptions);
  assert.equal(browserOpen.status,303,'Private browser testing gets signed QA cookie');
  const qaCookie=/talera_f5_access=[^;]+/.exec(browserOpen.headers.get('set-cookie')||'')?.[0];
  assert.ok(qaCookie,'QA authorization must be HttpOnly browser cookie');
  assert.match(browserOpen.headers.get('set-cookie')||'',/HttpOnly; Secure/);
  assert.equal((await request('GET','/mijn-leven',{gate:false,cookie:qaCookie})).status,200,
    'Original PWA accessible to authorized browser without injecting headers into JS');
  const fakeQa=qaCookie.slice(0,-1)+(qaCookie.endsWith('0')?'1':'0');
  assert.equal((await request('GET','/mijn-leven',{gate:false,cookie:fakeQa})).status,403,
    'A modified QA cookie must not unlock test PWA');
  const shell=await request('GET','/mijn-leven');
  assert.equal(shell.status,200,'Real approved anonymous shell served locally');
  assert.equal(shell.stage,'anonymous-snapshot-only');
  assert.equal(shell.cache,'private, no-store');
  assert.ok(String(shell.data).length>10000,'Real copied TALERA anonymous HTML expected');
  // Protect the already iPhone-accepted original present back button:
  // original href='/' must retain its private same-origin home redirect.
  const backDenied=await fetch(origin+'/',{redirect:'manual'});
  assert.equal(backDenied.status,403,'Root must never bypass private F5 gate');
  const backOk=await fetch(origin+'/',{redirect:'manual',headers:{'x-talera-f5-key':f5}});
  assert.equal(backOk.status,302,'Original back navigation must remain enabled');
  assert.equal(backOk.headers.get('location'),'/mijn-leven');
  const identities=[];
  for(let i=0;i<users.length;i++){
    const r=await request('POST','/api/register',{
      body:users[i],ip:'192.0.2.'+(11+i)});
    assert.equal(r.status,200,'Synthetic register '+i);
    assert.equal(r.data.account.birthDate,users[i].birthDate);
    identities.push({id:r.data.account.id,cookie:cookieOf(r)});
  }
  assert.equal(new Set(identities.map(x=>x.id)).size,3);
  const yearAccount=await request('POST','/api/register',{
    body:{email:'f5-year@example.invalid',username:'f5-year',displayName:'F5 geboortejaar',
      password:'Fake_Test_Password_1004',birthYear:1987},ip:'192.0.2.14'
  });
  assert.equal(yearAccount.status,200);
  assert.equal(yearAccount.data.account.birthDate,null);
  assert.equal(yearAccount.data.account.birthYear,1987);
  const yearCookie=cookieOf(yearAccount);
  const yearProfile=await request('GET','/api/profile/birthdate',{cookie:yearCookie});
  assert.deepEqual(yearProfile.data,{birthDate:null,birthYear:1987});
  const yearMe=await request('GET','/api/me',{cookie:yearCookie});
  assert.equal(yearMe.data.account.birthDate,null);
  assert.equal(yearMe.data.account.birthYear,1987);
  for(const path of ['/mijn-leven','/present']){
    const page=await request('GET',path,{cookie:yearCookie});
    assert.equal(page.status,200);
    assert.match(String(page.data),/data-talera-birth-year="1987"/);
    assert.doesNotMatch(String(page.data),/data-talera-birth-date=/);
  }
  const exactCookie=identities[0].cookie;
  assert.equal((await request('POST','/api/profile/birthdate',{
    cookie:exactCookie,body:{birthYear:1987}
  })).status,409);
  assert.deepEqual((await request('GET','/api/profile/birthdate',{
    cookie:exactCookie
  })).data,{birthDate:users[0].birthDate});
  // A separate Free backup screen must remain closed without QA/session,
  // scoped to the verified account, and never alter approved TALERA pages.
  assert.equal((await request('GET','/__f5/backup',{gate:false})).status,403);
  assert.equal((await request('GET','/__f5/backup')).status,401);
  const backupOwner=await request('GET','/__f5/backup',{
    gate:false,cookie:qaCookie+'; '+identities[0].cookie});
  assert.equal(backupOwner.status,200);
  assert.equal(backupOwner.cache,'private, no-store');
  assert.match(String(backupOwner.data),/Lokale back-up en herstel/);
  assert.match(String(backupOwner.data),/niet versleuteld/);
  const matchedDb=/data-database="(talera-free-local-[a-f0-9]{32}-v1)"/.exec(String(backupOwner.data));
  assert.ok(matchedDb,'Backup scope must be derived by server from verified session');
  // iOS in-app browsers may attach link-opening query tags. Such tags
  // cannot select another private library or bypass QA/account security.
  const annotatedRoute='/__f5/backup?utm_source=chatgpt&openExternalBrowser=1';
  assert.equal((await request('GET',annotatedRoute,{gate:false})).status,403,
    'Tracking tags must never bypass private QA gate');
  assert.equal((await request('GET',annotatedRoute)).status,401,
    'Authenticated account is still required with navigation tags');
  const taggedBackup=await request('GET',annotatedRoute,{cookie:identities[0].cookie});
  assert.equal(taggedBackup.status,200,'iPhone annotated backup URL should open');
  assert.equal(taggedBackup.cache,'private, no-store');
  assert.ok(String(taggedBackup.data).includes('data-database="'+matchedDb[1]+'"'),
    'Tracking params must never alter the verified local database name');
  assert.equal((await request('GET','/mijn-leven?utm_source=chatgpt',
    {cookie:identities[0].cookie})).status,404,
    'Do not expand existing official home page query allowlist');

  const backupOther=await request('GET','/__f5/backup',{cookie:identities[1].cookie});
  assert.equal(backupOther.status,200);
  const otherDb=/data-database="(talera-free-local-[a-f0-9]{32}-v1)"/.exec(String(backupOther.data));
  assert.ok(otherDb);
  assert.notEqual(otherDb[1],matchedDb[1],'Two accounts must never share same local backup namespace');
  assert.equal((await request('GET','/__f5/backup?db='+matchedDb[1],
    {cookie:identities[0].cookie})).status,404,'Never accept client-chosen DB namespace');
  for(const modulePath of ['/__f5/backup-controller.mjs',
   '/__f5/f5-portable-idb.mjs','/__f5/f5-portable-archive.mjs',
   '/__f5/f5-library-persistence.mjs']){
    assert.equal((await request('GET',modulePath,{gate:false})).status,403);
    assert.equal((await request('GET',modulePath)).status,401);
    const moduleOk=await request('GET',modulePath,{cookie:identities[0].cookie});
    assert.equal(moduleOk.status,200,'Authenticated backup module missing: '+modulePath);
    assert.equal(moduleOk.cache,'private, no-store');
    assert.ok(String(moduleOk.data).length>900);
  }

  // F5 may not silently proxy legacy share/media routes to the customer's
  // older Cloudflare backend. The original UI still references some of them,
  // but Free personal originals MUST stay in the phone's IndexedDB.
  const legacyPrivateRoutes=[
    ['POST','/api/account-social/stories'],
    ['POST','/api/account-social/stories/local-f5-test-story-001/media'],
    ['GET','/api/linked/stories/local-f5-test-story-001'],
    ['GET','/api/integration/stories/local-f5-test-story-001'],
    ['POST','/api/v12-invites/story'],
    ['POST','/api/v12-invites/revoke'],
    ['GET','/api/share-preview/meta/'+('b'.repeat(64))],
    ['GET','/api/v25/social/memory/v25-demo-1450']
  ];
  for(const [verb,path] of legacyPrivateRoutes){
    const response=await request(verb,path,{
      cookie:identities[0].cookie,
      body:verb==='POST'?{storyId:'local-f5-test-story-001',
        syntheticOnly:true,neverUploadLocalMedia:true}:undefined
    });
    assert.equal(response.status,404,
      'Legacy share/media endpoint must NOT write local Free originals to cloud: '+path);
  }

  // Test final simple one-tap iPhone link without any Cloudflare setup,
  // manually typed test code, real account, or leaked live bearer token.
  const easyHtml=await request('GET','/__f5/start',{gate:false});
  assert.equal(easyHtml.status,200,'Public invitation landing works without QA cookie');
  assert.match(String(easyHtml.data),/location\.hash/,'Fragment is read in browser');
  assert.ok(!String(easyHtml.data).includes('b'.repeat(64)),
    'Even the LOCAL example invite must not appear in HTML');
  const unauthorized=await fetch(origin+'/__f5/start',{
    method:'POST',
    headers:{origin,'cf-connecting-ip':'192.0.2.77','content-type':'application/json'},
    body:JSON.stringify({invite:'0'.repeat(64)}),
    redirect:'manual'
  });
  assert.equal(unauthorized.status,403,'A made-up shortcut must not create an account');
  const outside=await fetch(origin+'/__f5/start',{
    method:'POST',
    headers:{origin:'https://attacker.example','cf-connecting-ip':'192.0.2.77','content-type':'application/json'},
    body:JSON.stringify({invite:'b'.repeat(64)}),
    redirect:'manual'
  });
  assert.equal(outside.status,403,'Foreign form request with a known invite still rejected');
  const fast=await fetch(origin+'/__f5/start',{
    method:'POST',
    headers:{origin,'cf-connecting-ip':'192.0.2.77','content-type':'application/json'},
    body:JSON.stringify({invite:'b'.repeat(64)}),
    redirect:'manual'
  });
  const easyResult=await fast.json();
  assert.equal(fast.status,200,'One-click browser authorization must succeed');
  assert.equal(easyResult.accountCreated,false,
    'Private access must NEVER invent an identity');
  assert.equal(easyResult.reusedExistingSession,false);
  const easyCookies=(typeof fast.headers.getSetCookie==='function'?
    fast.headers.getSetCookie():[fast.headers.get('set-cookie')||'']).join('; ');
  const quickQa=/talera_f5_access=([0-9.]+[a-f0-9.]+)/.exec(easyCookies)?.[0];
  assert.ok(quickQa,'Invitation grants only signed QA browser access');
  assert.ok(!easyCookies.includes('talera_sid='),
    'Invitation must never set an account session cookie');
  const visitor=await request('GET','/mijn-leven',{gate:false,cookie:quickQa});
  assert.equal(visitor.status,200,'After invitation original Free signup/login remains available');
  assert.equal(visitor.stage,'anonymous-snapshot-only');
  assert.equal((await request('GET','/api/me',{gate:false,cookie:quickQa})).status,401,
    'Visitor is not secretly registered as a fictitious user');
  // Registration happens in the EXISTING same-origin UI/API after authorization.
  // Synthetic values are only integration-test INPUT, not a test account
  // auto-created for a real iPhone visitor.
  const registered=await request('POST','/api/register',{
    gate:false,cookie:quickQa,ip:'192.0.2.77',
    body:{email:'f5-qa-manual@example.invalid',username:'f5-qa-manual',
      displayName:'F5 vrijwillige registratie',password:'Fake_Test_Password_1011',
      birthDate:'1974-04-02'}
  });
  assert.equal(registered.status,200,'Owner can voluntarily register using original API');
  const quickSession=cookieOf(registered);
  assert.equal(registered.data.account.birthDate,'1974-04-02');
  const personal=await request('GET','/mijn-leven',{gate:false,
    cookie:quickSession+'; '+quickQa});
  assert.equal(personal.status,200,'Manual registration opens original personal Free timeline');
  assert.equal(personal.stage,'personalized-durable-account');
  const manualId=registered.data.account.id;
  assert.equal((await request('GET','/api/me',{gate:false,
    cookie:quickSession+'; '+quickQa})).data.account.id,manualId);
  const revisit=await fetch(origin+'/__f5/start',{
    method:'POST',
    headers:{origin,'cf-connecting-ip':'192.0.2.77',
      'content-type':'application/json',cookie:quickSession+'; '+quickQa},
    body:JSON.stringify({invite:'b'.repeat(64)}),redirect:'manual'
  });
  const reopened=await revisit.json();
  assert.equal(revisit.status,200,'Invitation can be reopened without another account');
  assert.equal(reopened.reusedExistingSession,true,
    'Reopening invitation preserves independently registered account');
  assert.equal(reopened.accountCreated,false);
  assert.ok(!(revisit.headers.get('set-cookie')||'').includes('talera_sid='),
    'Invitations must never replace original personal login');
  assert.equal((await request('GET','/api/me',{
    gate:false,cookie:quickSession+'; '+quickQa})).data.account.id,manualId);

  const signedHome=await request('GET','/mijn-leven',{
    gate:false,cookie:identities[0].cookie+'; '+qaCookie});
  assert.equal(signedHome.status,200,'Registered user gets a separate private timeline');
  assert.equal(signedHome.stage,'personalized-durable-account');
  // Original editor redirects here *after* a successful local save.
  const fixedPublished=await request('GET',
    '/mijn-leven?published=local-f5-test-story-001',{cookie:identities[0].cookie});
  assert.equal(fixedPublished.status,200,
    'Successful Free publish must return to Mijn leven, not a 404');
  // User-observed 404: the original "Bekijk herinnering" link is
  // /present?memory=local-<id>, not a bare /present URL.
  const viewed=await request('GET',
    '/present?memory=local-f5-test-story-001',{cookie:identities[0].cookie});
  assert.equal(viewed.status,200,
    'Published personal memory MUST open the original presentation player');
  assert.equal(viewed.stage,'personalized-durable-account');
  // A cover opens its actual story without dropping the original topic or decade.
  for(const scope of ['theme=Familie','decade=2020']){
    const selected=await request('GET','/present?'+scope+'&memory=local-f5-test-story-001',{cookie:identities[0].cookie});
    assert.equal(selected.status,200,'Exact scoped local opening must be supported');
    assert.equal(selected.stage,'personalized-durable-account');
    assert.ok(String(selected.data).includes('talera-direct-memory-entering'));
  }
  for(const query of ['theme=Familie&memory=1','decade=2021&memory=local-f5-test-story-001',
    'theme=Familie&memory=local-f5-test-story-001&other=yes','memory=local-f5-test-story-001&memory=local-f5-test-story-002',
    'theme=Familie&decade=2020'])
    assert.equal((await request('GET','/present?'+query,{cookie:identities[0].cookie})).status,404,'Refuse nonexact scoped memory entry: '+query);

  // Exactly the approved bottom navigation href of "Meer" on Mijn leven.
  // This does NOT create a new menu or change the source interface.
  const originalMore=await request('GET','/present?talera_menu=hub',{
    cookie:identities[0].cookie
  });
  assert.equal(originalMore.status,200,
    'Original Mijn leven Meer button must open the existing account hub');
  assert.equal(originalMore.stage,'personalized-durable-account');
  assert.equal((await request('GET','/present?talera_menu=hub',{
    gate:false
  })).status,403,'Meer must never bypass the QA protection');
  assert.equal((await request('GET','/present?talera_menu=admin',{
    cookie:identities[0].cookie
  })).status,404,'Only the exact original menu view is permitted');
  assert.equal((await request('GET','/present?talera_menu=hub&other=1',{
    cookie:identities[0].cookie
  })).status,404,'Do not widen the existing original menu query contract');

  const embed=await fetch(origin+'/vertelmodus-embed?mode=present',{
    headers:{cookie:identities[0].cookie,'x-talera-f5-key':f5},
    signal:AbortSignal.timeout(17000)
  });
  const embedHtml=await embed.text();
  assert.equal(embed.status,200,
    'Local story presentation MUST load the actual original iframe player');
  assert.match(embed.headers.get('content-type')||'',/text\/html/i);
  assert.match(embed.headers.get('content-security-policy')||'',
    /frame-ancestors 'self'/,
    'The original same-origin narrator must be embeddable');
  assert.equal(embed.headers.get('x-frame-options'),'SAMEORIGIN');
  assert.equal(embed.headers.get('x-talera-free-f5'),'original-iframe-zero-player');
  for(const marker of ['taleraZero','INIT','READY','postMessage','syncVideo','videoAtMs','follow()']){
    assert.ok(embedHtml.includes(marker),'Original zero narrator/player missing '+marker);
  }
  const recordPlayer=await request('GET','/vertelmodus-embed?mode=record',{
    cookie:identities[0].cookie
  });
  assert.equal(recordPlayer.status,200);
  assert.equal(recordPlayer.data,embedHtml,
    'Recording and presentation MUST use identical byte-for-byte player');
  assert.equal((await request('GET','/vertelmodus-embed?mode=present&debug=1',{
    cookie:identities[0].cookie
  })).status,404,'No extraneous iframe player parameters');
  assert.equal((await request('GET','/vertelmodus-embed?mode=admin',{
    cookie:identities[0].cookie
  })).status,404,'No unsupported player modes');
  assert.equal((await request('GET','/vertelmodus-embed?mode=present',{
    gate:false
  })).status,403,'Unauthorized viewer must not load private narrator');

  assert.ok(String(viewed.data).includes('talera-free-local-'),
    'Memory player must read current account\'s private local media store');
  assert.equal((await request('GET',
    '/present?memory=https%3A%2F%2Fexample.com',
    {cookie:identities[0].cookie})).status,404,
    'No external URL permitted as a memory identifier');
  assert.equal((await request('GET',
    '/present?memory=local-f5-test-story-001&other=yes',
    {cookie:identities[0].cookie})).status,404,
    'No unrecognized parameters for the memory player');
  assert.equal((await request('GET',
    '/present?evil=local-f5-test-story-001',
    {cookie:identities[0].cookie})).status,404,
    'No unrecognized query names permitted');
  const editLocal=await request('GET',
    '/tell?edit=local-f5-test-story-001',{cookie:identities[0].cookie});
  assert.equal(editLocal.status,200,
    'Original editor must allow opening an existing account-local story');
  assert.equal((await request('GET',
    '/mijn-leven?published=https%3A%2F%2Fevil.example',
    {cookie:identities[0].cookie})).status,404,
    'Remote/nonlocal story IDs must remain forbidden');
  assert.equal((await request('GET',
    '/mijn-leven?other=local-f5-test-story-001',
    {cookie:identities[0].cookie})).status,404,
    'Unknown query parameters must remain forbidden');

  const scopedName=/talera-free-local-([a-f0-9]{32})-v1/.exec(String(signedHome.data))?.[0];
  assert.ok(scopedName,'The existing IndexedDB media store must be scoped to current account');
  // Free re-login must reopen exactly the same private local library namespace.
  const rejectedLogin=await request('POST','/api/login',{
    body:{email:users[0].email,password:'wrong-synthetic-password'}
  });
  assert.equal(rejectedLogin.status,401,'Wrong password cannot expose local originals');
  const renewedLogin=await request('POST','/api/login',{
    body:{email:users[0].email,password:users[0].password}
  });
  assert.equal(renewedLogin.status,200,'Original menu login must work');
  assert.equal(renewedLogin.data.account.id,identities[0].id,
    'Re-login cannot create a fresh account with an empty library');
  const renewedCookie=cookieOf(renewedLogin);
  const discovery=await request('GET','/api/discovery',{cookie:renewedCookie});
  assert.equal(discovery.status,200,'Original account menu needs safe discovery GET');
  assert.deepEqual(discovery.data,{publicHandle:users[0].username,discoverable:false},
    'Never expose another account or claim live people search');
  assert.equal((await request('GET','/api/discovery')).status,401,
    'Signed-out user cannot read another persons account preference');
  assert.equal((await request('GET','/api/discovery',{cookie:identities[1].cookie}))
    .data.publicHandle,users[1].username,
    'Another account only sees its own verified username');
  assert.equal((await request('POST','/api/discovery',{
    cookie:renewedCookie,body:{discoverable:true,username:'different-handle'}
  })).status,409,'Do not pretend discoverability was saved or reserve an invalid handle');
  assert.equal((await request('GET','/api/discovery',{cookie:renewedCookie}))
    .data.discoverable,false,'Unsupported privacy setting must remain inactive');
  assert.equal((await request('GET','/api/discovery?all=1',{cookie:renewedCookie}))
    .status,404,'No account discovery or enumeration via query strings');
  const reopenedHome=await request('GET','/mijn-leven',{cookie:renewedCookie});
  assert.equal(reopenedHome.status,200);
  assert.ok(String(reopenedHome.data).includes(scopedName),
    'Re-login must use same IndexedDB for photos, video, audio and cues');
  assert.equal((await request('GET','/api/me',{cookie:renewedCookie})).data.account.birthDate,
    '1974-04-02','Birthdate must remain linked to the original person');

  assert.ok(!String(signedHome.data).includes("DB_NAME='talera-lifeline-dev-local-v1'"),
    'A signed-in user must never write to the shared legacy local database');
  const otherHome=await request('GET','/mijn-leven',{cookie:identities[1].cookie});
  assert.equal(otherHome.status,200);
  const otherName=/talera-free-local-([a-f0-9]{32})-v1/.exec(String(otherHome.data))?.[0];
  assert.ok(otherName&&otherName!==scopedName,
    'Different accounts on the same iPhone must use separate local memories');
  const storyEditor=await request('GET','/tell',{cookie:identities[0].cookie});
  assert.equal(storyEditor.status,200);
  assert.ok(String(storyEditor.data).includes(scopedName),
    'The storyteller must use the same individual local media store as Mijn leven');
  assert.ok(!String(storyEditor.data).includes('talera-lifeline-dev-local-v1'),
    'Editor must not write its media-ID timeline to the old global database');
  assert.equal(String(storyEditor.data).split(scopedName).length-1,3,
    'Editor, story store and deletion tool must all use the same private DB');
  // Validate the ACTUAL signed-in editor response, not just isolated
  // patch-function tests. Original files stay in the one private library.
  for(const marker of [
    'async function save(input,uploads,editId,canonicalIds){',
    'g.canonicalByDraft=Object.fromEntries(',
    'canonicalByDraft:g.canonicalByDraft?{...g.canonicalByDraft}:null',
    'if(existing&&canonicalIds===undefined)for(',
    "taleraPayload.writePlans(tx.objectStore('files'),fresh",
    'await mem.updateCues(persisted.id,mapped);',
    'draftWriteRows:writeDraftRows,draftDeleteKeys:deleteDraftKeys,',
    'async function writeFiles(entries){return mem.draftWriteRows(',
    'async function deleteFiles(ids){return mem.draftDeleteKeys(',
    'draftReadPayload:readDraftPayload,',
    'const {catalog,originals,previews}=await mem.draftReadPayload(MANIFEST,PREFIX);',
    "const cached=await mem.blob(PREFIX+'duplicate-index-v7');"
  ]){
    assert.ok(String(storyEditor.data).includes(marker),
      'Signed-in editor lost permanent-ID library contract: '+marker);
  }
  assert.ok(!String(signedPresent.data).includes('g.canonicalByDraft=Object.fromEntries('),
    'Do not inject editor writes into the approved presentation motor');


  assert.match(String(signedHome.data),/let current=1974;/,
    'Birth-year must come from the individual account DO, not the demo shell');
  const signedPresent=await request('GET','/present',{cookie:identities[0].cookie});
  assert.equal(signedPresent.status,200,'Presentation must get its own private timeline');
  assert.equal(signedPresent.stage,'personalized-durable-account');
  assert.ok(String(signedPresent.data).includes(scopedName),
    'Presentation must access the very same private local story and media store');
  assert.match(String(signedPresent.data),/const LIFE_START = new Date\(1974,3,2\)\.getTime\(\);/,
    'Presentation start must match account private birthdate');
  // HARD CONTRACT: chosen WhatsApp CSS-cleanup origin is the complete UI.
  // Storage-only integration must never introduce its own controls or RH19 CSS.
  const protectedPages=[String(signedHome.data),String(signedPresent.data),
    String(storyEditor.data)];
  for(const html of protectedPages){
    for(const forbidden of ['taleraF5AddVideoButton','talera-f5-narrated-swipe-band',
      'f5PrewarmFirstAdjacent','talera-f5-media-status']){
      assert.ok(!html.includes(forbidden),
        'Free storage integration must not mutate approved UX: '+forbidden);
    }
  }
  const publicScript=await request('GET','/__clean/menu-integration.mjs');
  assert.equal(publicScript.status,200,'Original TALERA menu script must load from approved snapshot');
  assert.ok(String(publicScript.data).length>100,'Actual menu integration JavaScript is expected');
  assert.equal((String(publicScript.data).match(/location\.reload\(\);/g)||[]).length,3,
    'Login, registration and logout MUST refresh the account-scoped local library');

  // Active original /api/version?check=Date.now() must work within this
  // SAME isolated origin, but must not expose a broad legacy API gateway.
  const originalVersion='talera-storage-v37-20261022';
  for(const file of ['reference-mijn-leven.html','reference-present.html']){
    const html=readFileSync(path.join('r20-dev/free-10m-delivery/generated',file),'utf8');
    const match=html.match(/const CURRENT=['\"](talera-[^'\"]+)['\"]/);
    assert.ok(match,'Original version checker missing in '+file);
    assert.equal(match[1],originalVersion,'Do not invent a version for '+file);
  }
  const version=await request('GET','/api/version?check='+Date.now());
  assert.equal(version.status,200,'Original iPhone version polling must work');
  assert.equal(version.data.version,originalVersion,'Approved source version must match exactly');
  assert.equal((await request('GET','/api/version?check='+Date.now()+'&extra=1')).status,404,
    'Version endpoint must reject arbitrary query parameters');
  assert.equal((await request('POST','/api/version')).status,404,
    'Version check must be read-only');
  assert.equal((await request('GET','/api/version?check='+Date.now(),{gate:false})).status,403,
    'Closed staging version endpoint must still require the QA gate');
  const sw=await request('GET','/sw.js');
  assert.equal(sw.status,200,'PWA service worker must be retained');
  assert.match(String(sw.data),/self\.addEventListener/,'Real original service worker code expected');
  const manifest=await request('GET','/manifest.webmanifest');
  assert.equal(manifest.status,200,'Existing PWA app manifest must be retained');
  assert.ok(manifest.data.name||manifest.data.short_name,'Installable PWA manifest expected');

  for(let i=0;i<3;i++){
    const res=await request('GET','/api/me',{cookie:identities[i].cookie});
    assert.equal(res.status,200);
    assert.equal(res.data.account.id,identities[i].id);
    assert.equal(res.data.account.birthDate,users[i].birthDate);
  }
  const changed=await request('POST','/api/profile/birthdate',{
    cookie:identities[0].cookie,body:{birthDate:'1974-04-03'}});
  assert.equal(changed.status,200);
  assert.equal((await request('GET','/api/me',{cookie:identities[0].cookie}))
    .data.account.birthDate,'1974-04-03');
  assert.match(String((await request('GET','/present',{cookie:identities[0].cookie})).data),
    /const LIFE_START = new Date\(1974,3,3\)\.getTime\(\);/,
    'Changing private account birthdate updates presentation as well');
  assert.equal((await request('POST','/api/profile/birthdate',{
    body:{birthDate:'1982-02-02'}})).status,401);
  assert.equal((await request('POST','/api/profile/birthdate',{
    cookie:identities[0].cookie,body:{birthDate:'2026-02-30'}})).status,400);
  const made=await request('POST',route('init'),{cookie:identities[0].cookie});
  assert.equal((await request('GET','/api/shares')).status,401);
  assert.equal((await request('GET','/api/my-grants')).status,401);
  assert.equal((await request('GET','/api/memories',{cookie:identities[0].cookie}))
    .status,409,'Free local stories cannot be read via a server route');

  assert.equal(made.status,200,'Real auth session identifies social owner');
  for(const endpoint of ['/api/shares','/api/my-grants']){
    const listing=await request('GET',endpoint,{cookie:identities[0].cookie});
    assert.equal(listing.status,200,'Actual menu social list: '+endpoint);
    assert.deepEqual(listing.data.items,[],
      'A newly created synthetic account has not shared anything');
    assert.deepEqual((await request('GET',endpoint,{cookie:identities[1].cookie}))
      .data.items,[],'Another account cannot list these rights');
  }

  assert.equal((await request('GET',route('view'),{
    cookie:identities[1].cookie})).status,403);
  assert.equal((await request('POST',route('init'),{
    cookie:identities[1].cookie,
    extra:{'x-qa-account':identities[0].id,'x-qa-signature':'0'.repeat(64)}
  })).status,409,'Spoofed account identity must not work');
  const grant=await request('POST',route('grant'),{
    cookie:identities[0].cookie,body:{recipientId:identities[1].id}});
  assert.equal(grant.status,200);
  const grantedRows=await request('GET','/api/my-grants',{cookie:identities[0].cookie});
  assert.equal(grantedRows.status,200);
  assert.equal(grantedRows.data.items.length,1);
  assert.equal(grantedRows.data.items[0].memory_id,storyId);
  assert.equal(grantedRows.data.items[0].recipient_account_id,identities[1].id);
  assert.equal(grantedRows.data.items[0].recipient_name,users[1].displayName);
  assert.deepEqual((await request('GET','/api/my-grants',{cookie:identities[1].cookie}))
    .data.items,[],'Recipient does not own that grant');

  assert.equal((await request('GET',route('view'),{
    cookie:identities[1].cookie})).status,200);
  assert.equal((await request('POST',route('like'),{
    cookie:identities[1].cookie})).status,200);
  assert.equal((await request('POST',route('comment'),{
    cookie:identities[1].cookie,body:{body:'Alleen fictieve inhoud'}})).status,200);
  const link=await request('POST',route('share'),{cookie:identities[0].cookie});
  assert.equal(link.status,200);
  const token=/^\/__social\/shared\/([a-f0-9]{64})$/.exec(link.data.link)?.[1];
  assert.ok(token,'Share capability expected');
  const issued=await request('GET','/api/shares',{cookie:identities[0].cookie});
  assert.equal(issued.status,200,'Issued link is visible to the real menu');
  assert.equal(issued.data.items.length,1);
  assert.equal(issued.data.items[0].memory_id,storyId);
  assert.equal(issued.data.items[0].revoked_at,null);
  assert.equal(issued.data.items[0].expires_at,link.data.expiresAt);
  assert.deepEqual((await request('GET','/api/shares',{cookie:identities[1].cookie}))
    .data.items,[],'A different account cannot see owner links');

  assert.equal((await request('GET',link.data.link)).status,200);
  assert.equal((await request('POST',route('revoke-share'),{
    cookie:identities[0].cookie,body:{token}})).status,200);
  assert.equal((await request('GET',link.data.link)).status,403);
  const originalGrantRevoke='/api/memories/'+storyId+'/grants/'+identities[1].id+'/revoke';
  assert.equal((await request('POST',originalGrantRevoke,{
    cookie:identities[2].cookie,body:{}})).status,404,
    'Unrelated account cannot revoke a different owner grant');
  assert.equal((await request('POST',originalGrantRevoke,{
    cookie:identities[0].cookie,body:{}})).status,200,
    'Exact approved original menu route must revoke actual DO right');
  assert.deepEqual((await request('GET','/api/my-grants',{
    cookie:identities[0].cookie})).data.items,[]);
  const revokedMenu=await request('GET','/api/shares',{cookie:identities[0].cookie});
  assert.equal(revokedMenu.status,200);
  assert.ok(revokedMenu.data.items[0].revoked_at,
    'Menu must show real withdrawn state, not a made-up empty list');

  assert.equal((await request('POST',route('revoke-grant'),{
    cookie:identities[0].cookie,body:{recipientId:identities[1].id}})).status,200);
  const noGrant=await request('GET','/api/my-grants',{cookie:identities[0].cookie});
  assert.equal(noGrant.status,200);
  assert.deepEqual(noGrant.data.items,[],
    'Real revoked direct grant is no longer listed as active');

  assert.equal((await request('GET',route('view'),{
    cookie:identities[1].cookie})).status,403);
  assert.equal((await request('POST','/api/logout',{
    cookie:identities[1].cookie})).status,200);
  assert.equal((await request('GET','/api/me',{
    cookie:identities[1].cookie})).status,401);
  assert.equal((await request('GET',route('view'),{
    cookie:identities[1].cookie})).status,403);
  assert.equal((await request('GET','/api/premium/cloud')).status,404,
    'Premium/legacy API must not be called through old backend');
  await stop();start();await ready();
  assert.equal((await request('GET','/api/me',{
    cookie:identities[0].cookie})).data.account.birthDate,'1974-04-03');
  assert.equal((await request('GET',route('view'),{
    cookie:identities[0].cookie})).data.commentCount,1);
  assert.equal((await request('GET',link.data.link)).status,403);
  assert.equal((await request('GET','/api/me',{
    cookie:identities[1].cookie})).status,401);
  // Actual same-origin recipient route with synthetic media-free memory.
  // No sample story is written to any user's library or production account.
  const dummyGuestId=randomUUID();
  const escapeExample=renderGuestPresentation({
   title:'<Fictieve titel>',storyText:'<script>alert(1)</script>',
   eventDate:'1990-01-01',hasPhoto:false,hasAudio:false,hasVideo:false
  },'/s/'+('A'.repeat(43)),'');
  assert.ok(escapeExample.includes('&lt;Fictieve titel&gt;'));
  assert.ok(escapeExample.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(escapeExample.includes('href="/ontdek-talera#s/'));
  assert.match(guestClientScript,/setTimeout\(\(\)=>\{popupPending=true;popupCheck\(\)\},10000\)/);
  assert.match(guestClientScript,/playing\(\)\|\|typing\(\)/);
  assert.match(renderTaleraLanding(),/Terug naar jouw herinnering/);
  const prepared=await request('POST','/api/pwa/memory-link',{
   cookie:identities[0].cookie,
   body:{localMemoryId:'synthetic-f5-guest-20261120',title:'Synthetische herinnering',
    storyText:'Alleen een automatische testtekst.',eventDate:'1990-01-01',consent:true}
  });
  assert.equal(prepared.status,200,'Existing account-owned share draft must be created');
  assert.match(prepared.data.memoryId,/^[a-f0-9]{64}$/);
  const createdInvite=await request('POST',
   '/api/memories/'+prepared.data.memoryId+'/shares',{
    cookie:identities[0].cookie,body:{consent:true,hours:1}});
  assert.equal(createdInvite.status,200,'Guest uses SAME existing share route');
  assert.ok(Math.abs(createdInvite.data.expiresAt-Date.now()-168*3600000)<60000,
    'Even an older one-hour client request creates a new seven-day WhatsApp link');
  assert.match(createdInvite.data.link,/\/s\/[A-Za-z0-9_-]{43}$/);
  const guestPath=new URL(createdInvite.data.link).pathname;
  const guestPage=await request('GET',guestPath,{gate:false});
  assert.equal(guestPage.status,200,'Guest must not need account');
  assert.match(String(guestPage.data),/class="stage"/);
  assert.match(String(guestPage.data),/Synthetische herinnering/);
  assert.match(String(guestPage.data),/\/ontdek-talera#s\//);
  assert.ok(!String(guestPage.data).includes('talera_sid='));
  assert.equal((await request('GET','/ontdek-talera',{gate:false})).status,200);
  const clientScript=await request('GET','/__f5/guest-ui.js',{gate:false});
  assert.equal(clientScript.status,200);
  assert.match(String(clientScript.data),/10?000/);
  const guestFeedbackPath=guestPath+'/feedback';
  const firstFeedback=await request('GET',guestFeedbackPath,{
   gate:false,extra:{'x-talera-guest-id':dummyGuestId}});
  assert.equal(firstFeedback.status,200,'Guest feedback no login');
  assert.equal(firstFeedback.data.likes,0);
  const attack=await request('POST',guestPath+'/heart',{gate:false,
   extra:{origin:'https://external-attacker.example'},body:{guestId:dummyGuestId}});
  assert.equal(attack.status,403,'Foreign origin cannot react via the share token');
  const heart=await request('POST',guestPath+'/heart',{
   gate:false,body:{guestId:dummyGuestId}});
  assert.equal(heart.status,200);
  assert.equal(heart.data.likes,1);
  const duplicate=await request('POST',guestPath+'/heart',{
   gate:false,body:{guestId:dummyGuestId}});
  assert.equal(duplicate.status,200);
  assert.equal(duplicate.data.likes,1,'Same guest browser only gets one heart');
  const guestComment=await request('POST',guestPath+'/comment',{gate:false,
   body:{guestId:dummyGuestId,firstName:'Iris',body:'Fictieve gastreactie'}});
  assert.equal(guestComment.status,200,'Named guests can respond without an account');
  assert.equal(guestComment.data.comments[0].name,'Iris');
  const fastRepeat=await request('POST',guestPath+'/comment',{gate:false,
   body:{guestId:dummyGuestId,firstName:'Iris',body:'Te snel'}});
  assert.equal(fastRepeat.status,429,'Bound guest response frequency');
  const signedComment=await request('POST',guestPath+'/comment',{
   cookie:identities[0].cookie,
   body:{guestId:randomUUID(),firstName:'Valse naam',body:'Eigenaar reactie'}});
  assert.equal(signedComment.status,200);
  assert.ok(signedComment.data.comments.some(c=>c.name===users[0].displayName),
   'Signed-in account name overrides guest-provided nickname');
  const readBack=await request('GET',guestFeedbackPath,{gate:false,
   extra:{'x-talera-guest-id':dummyGuestId}});
  assert.equal(readBack.status,200);
  assert.equal(readBack.data.likes,1);
  assert.equal(readBack.data.liked,true);
  assert.equal(readBack.data.commentCount,2);
  const invalidGuestPath=guestPath.slice(0,-1)+(guestPath.endsWith('A')?'B':'A');
  assert.equal((await request('GET',invalidGuestPath+'/feedback',{gate:false})).status,404);
  const withdrawn=await request('POST','/api/shares/'+createdInvite.data.id+'/revoke',{
   cookie:identities[0].cookie,body:{}});
  assert.equal(withdrawn.status,200);
  assert.equal((await request('GET',guestPath,{gate:false})).status,404);
  assert.equal((await request('GET',guestFeedbackPath,{gate:false})).status,404);
  assert.equal((await request('POST',guestPath+'/heart',{gate:false,
   body:{guestId:dummyGuestId}})).status,404);
  console.log('TALERA_GUEST_SINGLE_MEMORY_LANDING_FEEDBACK_AND_REVOCATION_PASS');
  return {
    result:'PASS: F5 bounded one-origin integration in local real Cloudflare runtime',
    syntheticAccounts:4,syntheticMemories:1,oneTapIphoneSyntheticLoginVerified:true,successfulLocalPublishRedirectVerified:true,originalLocalMemoryPresentationRouteVerified:true,originalStandaloneIframePlayerActuallyLoaded:true,localRequests:calls,
    realTaleraStaticShellCopied:true,originalMenuScriptVerified:true,originalPwaManifestAndSwVerified:true,perAccountIndexedDbIsolationVerified:true,loginReturnsSamePrivateDbVerified:true,readOnlyAccountMenuDiscoveryVerified:true,qaBrowserCookieVerified:true,safariMissingOriginAcceptedWithCsrf:true,privateTimelineUpdatedOnTwoScreens:true,oneGatewayForAuthBirthdateAndSocial:true,
    crossAccountIsolation:true,spoofingOfAccountHeaderRejected:true,
    revokedShareAndGrantRemainRevoked:true,sessionsCanBeRevoked:true,
    dataRetainedAfterWorkerRestart:true,legacyApiFailsClosed:true,
    legacyMediaAndInviteEndpointsFailClosed:true,
    realCustomerDataUsed:false,officialTaleraConnected:false,
    loggedInPwaUiCertified:false,tenMillionCapacityProven:false
  };
}
try{
  const result=await run();
  writeFileSync(path.join(generated,'f5-results.json'),JSON.stringify(result,null,2)+'\n');
  console.log('TALERA_F5_LOCAL_INTEGRATION',JSON.stringify(result,null,2));
}catch(e){console.error('F5_CLOUDFLARE_LOCAL_LOG',logs);throw e}
finally{await stop()}
