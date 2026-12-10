// Local contract integration against the SAME F5 Worker and existing DOs.
// Synthetic accounts only. No new application, config, binding or deployment.
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {rmSync,mkdirSync,existsSync} from 'node:fs';
const here=path.dirname(fileURLToPath(import.meta.url)),port=8879,origin='http://127.0.0.1:'+port;
const gate='1'.repeat(64);
const nonce=randomUUID().replaceAll('-','').slice(0,12);
const persist=path.join(here,'generated','people-link-test-'+nonce);
mkdirSync(persist,{recursive:true});
let logs='',worker;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
try{
 worker=spawn(path.resolve('node_modules/.bin/wrangler'),['dev','--local','--ip','127.0.0.1','--port',String(port),
  '--config',path.join(here,'wrangler.jsonc'),'--persist-to',persist,
  '--var','STAGING_F5_KEY:'+gate,'--var','STAGING_ACCESS_KEY:'+'2'.repeat(64),
  '--var','STAGING_SOCIAL_KEY:'+'3'.repeat(64),
  '--var','AUTH_NAMESPACE_KEY:SYNTHETIC_PEOPLE_LINK_TEST_NEVER_PRODUCTION_20261128',
  '--var','DEMO_IDENTITY_KEY:SYNTHETIC_PEOPLE_LINK_SOCIAL_NEVER_PRODUCTION_20261128','--log-level','error'],
  {env:{...process.env,CI:'true',BROWSER:'none'},stdio:['ignore','pipe','pipe']});
 for(const channel of [worker.stdout,worker.stderr])channel.on('data',v=>logs=(logs+v.toString()).slice(-10000));
 let up=false;
 for(let i=0;i<100;i++){
  if(worker.exitCode!==null)throw Error('Worker exited: '+logs);
  try{if((await fetch(origin+'/__f5/health',{signal:AbortSignal.timeout(800)})).ok){up=true;break}}catch{}
  await wait(350);
 }
 assert.ok(up,'Local Worker not ready: '+logs);
 async function register(i){
  const data={email:'people-'+nonce+'-'+i+'@example.invalid',username:'talerap'+nonce+i,displayName:'Synthetic Person '+i,password:'Fake_People_Only_123456!'+i,birthDate:'1980-01-01'};
  const r=await fetch(origin+'/api/register',{method:'POST',headers:{origin,'x-talera-f5-key':gate,'content-type':'application/json','cf-connecting-ip':'192.0.2.'+(80+i)},body:JSON.stringify(data),signal:AbortSignal.timeout(20000)});
  const answer=await r.json();assert.equal(r.status,200,JSON.stringify(answer));
  const cookie=/talera_sid=[a-f0-9]{64}/.exec(r.headers.get('set-cookie')||'')?.[0];assert.ok(cookie);
  return {id:answer.account.id,cookie};
 }
 const [a,b,c]=await Promise.all([register(1),register(2),register(3)]);
 const post=async(user,command,options={})=>{
  const headers={origin,'x-talera-f5-key':gate,'content-type':'application/json','x-talera-expected-account':user?.id||'',...options.headers};
  if(user)headers.cookie=user.cookie;
  const r=await fetch(origin+'/api/people/link',{method:options.method||'POST',headers,...options.method==='GET'?{}:{body:JSON.stringify(command)},signal:AbortSignal.timeout(15000)});
  assert.equal(r.headers.get('cache-control'),'private, no-store');
  return {status:r.status,data:await r.json()};
 };
 const contact=randomUUID(),create={action:'create',contact};
 assert.equal((await post(null,create)).status,401);
 assert.equal((await post(a,create,{headers:{origin:'https://foreign.invalid'}})).status,403);
 assert.equal((await post(a,create,{headers:{'x-talera-expected-account':b.id}})).status,409);
 assert.equal((await post(a,create,{method:'GET'})).status,403);
 const inv=await post(a,create);assert.equal(inv.status,200,JSON.stringify(inv.data));
 assert.ok(!inv.data.invitation.includes(a.id));
 const join={action:'claim',invitation:inv.data.invitation};
 assert.equal((await post(a,join)).status,409);
 const reply=await post(b,join);assert.equal(reply.status,200,JSON.stringify(reply.data));
 assert.equal((await post(b,join)).data.confirmation,reply.data.confirmation);
 assert.equal((await post(c,join)).status,409);
 assert.deepEqual((await post(a,{action:'list',contacts:[contact]})).data.linked,[]);
 const answer={action:'confirm',contact,confirmation:reply.data.confirmation};
 assert.equal((await post(c,answer)).status,409);
 assert.equal((await post(b,{action:'block',other:a.id})).status,200);
 assert.equal((await post(a,answer)).status,409);
 assert.equal((await post(b,{action:'unblock',other:a.id})).status,200);
 assert.equal((await post(a,{...answer,confirmation:'0'.repeat(32)})).status,409);
 assert.deepEqual((await post(a,{...answer,action:'preview'})).data,{ok:true,name:'Synthetic Person 2'});
 assert.deepEqual((await post(a,{action:'list',contacts:[contact]})).data.linked,[]);
 assert.equal((await post(a,answer)).status,200);
 assert.equal((await post(a,answer)).status,200);
 assert.deepEqual((await post(a,{action:'list',contacts:[contact]})).data.linked,[contact]);
 assert.deepEqual((await post(c,{action:'list',contacts:[contact]})).data.linked,[]);
 const inbound=await post(b,{action:'inbound-list',after:null});
 assert.deepEqual(inbound.data.items,[{id:a.id,name:'Synthetic Person 1',blocked:false}]);
 // A linked contact must never create a story or a legacy direct grant.
 const grants=await fetch(origin+'/api/my-grants',{headers:{cookie:a.cookie,'x-talera-f5-key':gate},signal:AbortSignal.timeout(8000)});
 assert.equal(grants.status,200);assert.deepEqual((await grants.json()).items,[]);
 // Actual same Worker, account DO and per-memory DO. Synthetic media bytes
 // prove transport integrity; device playback remains a separate acceptance.
 const share=async(user,body,options={})=>{
  const method=options.method||'POST',headers={origin,'content-type':options.mime||'application/json','x-talera-expected-account':user?.id||''};
  if(user)headers.cookie=user.cookie;
  const r=await fetch(origin+(options.path||'/api/internal-share'),{method,headers,...method==='GET'?{}:{body:options.raw??JSON.stringify(body)},signal:AbortSignal.timeout(15000)});
  assert.equal(r.headers.get('cache-control'),'private, no-store');
  return {status:r.status,data:options.binary&&r.ok?new Uint8Array(await r.arrayBuffer()):await r.json()};
 };
 const expiresAt=Date.now()+3600000;
 const stage={action:'stage',localMemoryId:'synthetic-account-share-'+nonce,requestId:randomUUID(),expiresAt,contacts:[contact],title:'Synthetic complete memory',storyText:'Original text',eventDate:'2025-01-02',consent:true};
 assert.equal((await share(a,{...stage,contacts:[randomUUID()]})).status,409);
 const made=await share(a,stage);assert.equal(made.status,200,JSON.stringify(made.data));
 const k=made.data.key;assert.equal((await share(a,stage)).data.key,k);
 const image=new Uint8Array([255,216,42,255,217]),hash=createHash('sha256').update(image).digest('hex');
 const item='/api/internal-share/item/'+k,upload='/api/internal-share/upload/'+k+'/media/0/0';
 const get=(user,path=item,binary=false)=>share(user,null,{method:'GET',path,binary});
 const list=user=>share(user,{action:'list',direction:'in',after:null});
 const manifest={version:1,items:[{kind:'photo',mediaId:'source:original:1',mime:'image/jpeg',size:image.byteLength,parts:1,hashes:[hash]}],posters:[],narrationCues:[],narrationDurationMs:0};
 const finalize={action:'finalize',key:k,manifest,consent:true};
 assert.equal((await share(a,finalize)).status,409);
 assert.equal((await get(b)).status,404);assert.deepEqual((await list(b)).data.items,[]);
 assert.equal((await share(c,null,{path:upload,mime:'image/jpeg',raw:image})).status,404);
 assert.equal((await share(a,null,{path:upload,mime:'image/jpeg',raw:image})).data.sha256,hash);
 assert.equal((await share(a,finalize)).data.state,'ready');
 assert.equal((await share(a,finalize)).data.state,'ready');
 assert.deepEqual((await get(b)).data.content.manifest,manifest);
 assert.deepEqual((await get(b,item+'/media/0/0',true)).data,image);
 assert.equal((await get(c)).status,404);assert.equal((await get(null)).status,401);
 assert.equal((await list(b)).data.items[0].unread,true);
 assert.equal((await share(b,{action:'seen',key:k})).status,200);
 assert.equal((await share(b,{action:'seen',key:k})).status,200);
 assert.equal((await list(b)).data.items[0].unread,false);
 assert.equal((await post(b,{action:'block',other:a.id})).status,200);
 assert.equal((await get(b)).status,404);
 assert.equal((await post(b,{action:'unblock',other:a.id})).status,200);
 assert.equal((await get(b)).status,200);
 assert.equal((await share(a,{action:'revoke',key:k,contact:null})).status,200);
 assert.equal((await get(b)).status,404);
 console.log('TALERA_F5_INTERNAL_SHARE_EXACT_BYTES_ACCOUNT_INBOX_REVOKE_PASS');
 assert.equal((await post(a,{action:'unlink',contact})).status,200);
 assert.equal((await post(a,answer)).status,409);
 assert.deepEqual((await post(a,{action:'list',contacts:[contact]})).data.linked,[]);
 // Original authenticated discovery remains disabled; no public account listing.
 const discovery=await fetch(origin+'/api/discovery',{headers:{cookie:a.cookie,'x-talera-f5-key':gate},signal:AbortSignal.timeout(8000)});
 assert.equal(discovery.status,200);assert.equal((await discovery.json()).discoverable,false);
 console.log('TALERA_F5_PEOPLE_LINK_REAL_ACCOUNT_DO_PASS');
 // Exercise the same actual app UI and worker (not a second app), only with
 // test accounts and a tiny synthetic original photo. No live requests.
 if(process.env.TALERA_PEOPLE_UI_BROWSER){
  const {chromium,webkit}=await import('playwright');
  const engine=process.env.TALERA_PEOPLE_UI_BROWSER==='webkit'?webkit:chromium;
  const browser=await engine.launch({headless:true,...engine===chromium&&existsSync('/usr/bin/google-chrome')?{channel:'chrome'}:{}});
  try{
   const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/hJkAAAAASUVORK5CYII=';
   const linkTraces=new WeakMap();
   const contextFor=async u=>{
    const cx=await browser.newContext({locale:'nl-NL',viewport:{width:390,height:844},extraHTTPHeaders:{'x-talera-f5-key':gate}});
    await cx.addCookies([{name:'talera_sid',value:u.cookie.split('=')[1],url:origin,httpOnly:true,sameSite:'Lax'}]);
    const pg=await cx.newPage(),linkTrace=[];
    linkTraces.set(pg,linkTrace);
    const linkAction=request=>{
     if(new URL(request.url()).pathname!=='/api/people/link')return null;
     try{const action=request.postDataJSON()?.action;return ['create','claim','confirm','preview','list','inbound-list','block','unblock','unlink'].includes(action)?action:'other'}catch{return 'unparsed'}
    };
    // Record transport outcome only; never output any invitation, codes or IDs.
    pg.on('response',response=>{const action=linkAction(response.request());if(action)linkTrace.push({action,status:response.status()})});
    pg.on('requestfailed',request=>{const action=linkAction(request);if(action)linkTrace.push({action,failed:true})});
    pg.on('pageerror',error=>console.log('TALERA_LOCAL_PEOPLE_UI_ERROR',error.message.slice(0,300)));
    const response=await pg.goto(origin+'/mijn-leven',{waitUntil:'domcontentloaded'});assert.equal(response.status(),200);
    await pg.waitForFunction(account=>window.__taleraMoreMenu?.state()?.accountId===account&&!!window.TaleraMemories?.save,u.id,{timeout:25000});
    return pg;
   };
   const ownerPage=await contextFor(a),readerPage=await contextFor(b);
   const ownRecord=async(pg,title)=>pg.evaluate(async({png,title})=>{
    const file=new File([Uint8Array.from(atob(png),c=>c.charCodeAt(0))],'synthetic.png',{type:'image/png'});
    const row=await window.TaleraMemories.save({title,date:'2024-03-19',text:'Synthetic test only',narrationCues:[]},[file]);
    const saved=await window.TaleraMemories.get(row.id);
    return {id:row.id,media:saved.items[0].key};
   },{png,title});
   const original=await ownRecord(ownerPage,'Internal roundtrip '+nonce);
   const readerOwn=await ownRecord(readerPage,'Reader owns this separate story '+nonce);
   const openPeople=async pg=>{
    await pg.evaluate(()=>window.__taleraMoreMenu.open('people'));
    const panel=pg.locator('[data-talera-people]');await panel.waitFor({timeout:12000});
    assert.equal(await panel.locator('[data-people-overview]').isVisible(),true);
    assert.equal(await panel.locator('[data-people-editor]').isVisible(),false);
    assert.equal(await panel.locator('[data-people-field]').count(),0);
    const order=await panel.evaluate(root=>!!(root.querySelector('[data-people-list]').compareDocumentPosition(root.querySelector('[data-people-actions]'))&Node.DOCUMENT_POSITION_FOLLOWING));
    assert.ok(order,'Contacts precede contact administration');
    return panel;
   };
   // Two actual browser contexts are open. Make the same foreground switch
   // a real user makes before using the local contact form. No forced clicks.
   await ownerPage.bringToFront();
   const ownerPeople=await openPeople(ownerPage);
   await ownerPage.evaluate(()=>{
    const trace=[];
    for(const type of ['pointerdown','pointerup','click','input','change']){
     document.addEventListener(type,event=>{
      const target=event.target?.closest?.('[data-talera-people] button,[data-people-field]');
      if(!target||trace.length>=40)return;
      trace.push({type,control:target.dataset.peopleField||target.textContent==='Opslaan'&&'save'||'other',
       focus:document.hasFocus(),visible:document.visibilityState,connected:target.isConnected,trusted:event.isTrusted});
     },true);
    }
    window.__taleraSyntheticContactTrace=trace;
   });
   await ownerPeople.getByRole('button',{name:'Contact toevoegen',exact:true}).click();
   assert.equal(await ownerPeople.locator('[data-people-overview]').isVisible(),false);
   assert.equal(await ownerPeople.locator('[data-people-editor]').isVisible(),true);
   await ownerPeople.locator('[data-people-field="name"]').fill('Synthetic relative');
   // Exercise the existing menu's same-language refresh while editing.
   // No test-only application hooks or DOM writes to form values.
   const nameFocus=await ownerPeople.locator('[data-people-field="name"]').evaluate(field=>{
    field.focus();field.setSelectionRange(3,8);
    document.dispatchEvent(new CustomEvent('talera:languagechange'));
    return {same:document.querySelector('[data-people-field="name"]')===field,
     value:field.value==='Synthetic relative',focused:document.activeElement===field,
     selection:field.selectionStart===3&&field.selectionEnd===8};
   });
   assert.deepEqual(nameFocus,{same:true,value:true,focused:true,selection:true},
    'Same-account menu refresh must preserve the real contact input');
   console.log('TALERA_PEOPLE_ACTIVE_FORM_REFRESH_PRESERVES_FOCUS_PASS',process.env.TALERA_PEOPLE_UI_BROWSER);
   await ownerPeople.locator('[data-people-field="phone"]').fill('+31600000123');
   const contactBefore=await ownerPage.evaluate(()=>({
    nameMatches:document.querySelector('[data-people-field="name"]')?.value==='Synthetic relative',
    phoneMatches:document.querySelector('[data-people-field="phone"]')?.value==='+31600000123',
    focus:document.hasFocus(),visible:document.visibilityState
   }));
   await ownerPeople.getByRole('button',{name:'Opslaan',exact:true}).click();
   try{await ownerPeople.getByText('Synthetic relative',{exact:true}).waitFor()}catch(error){
    // Failure-only, read-only inspection of synthetic local storage. Do not
    // print names, numbers, account IDs, raw DOM, invitations or auth data.
    const diagnostic=await ownerPage.evaluate(async account=>{
     const root=document.querySelector('[data-talera-people]');
     const status=root?.querySelector('[role=status]');
     const t=key=>window.TaleraI18n?.t?.('menu.people.'+key);
     const state=window.__taleraMoreMenu?.state?.();
     const result={focus:document.hasFocus(),visible:document.visibilityState,
      accountMatches:state?.accountId===account,panelPresent:!!root,
      editorOpen:!!root?.querySelector('[data-people-field="name"]')?.getClientRects().length,
      status:status&&!status.hidden?['saved','duplicate','storageError','nameInvalid','phoneInvalid'].find(key=>t(key)===status.textContent)||'other':'hidden',
      trace:window.__taleraSyntheticContactTrace||[]};
     try{
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('TALERA_FREE_CONTACTS_V1:'+account.toLowerCase()));
      const dbName='talera-free-people-'+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')+'-v1';
      result.storage=await Promise.race([new Promise(resolve=>{
       const request=indexedDB.open(dbName,1);
       request.onupgradeneeded=()=>{request.transaction.abort();resolve({exists:false})};
       request.onerror=()=>resolve({exists:false});
       request.onsuccess=()=>{
        const db=request.result;
        try{
         const tx=db.transaction('contacts','readonly'),read=tx.objectStore('contacts').getAll();
         read.onsuccess=()=>resolve({exists:true,count:read.result.length,syntheticPresent:read.result.some(row=>row.name==='Synthetic relative'&&row.phone==='+31600000123')});
         read.onerror=()=>resolve({readError:true});
         tx.oncomplete=tx.onabort=()=>db.close();
        }catch{db.close();resolve({readError:true})}
       };
      }),new Promise(resolve=>setTimeout(()=>resolve({timedOut:true}),2000))]);
     }catch{result.storage={readError:true}}
     return result;
    },a.id).catch(()=>({diagnosticUnavailable:true}));
    console.log('TALERA_PEOPLE_LOCAL_SAVE_TIMEOUT_DIAGNOSTIC',JSON.stringify({engine:process.env.TALERA_PEOPLE_UI_BROWSER,before:contactBefore,after:diagnostic}));
    throw error;
   }
   console.log('TALERA_PEOPLE_LOCAL_CONTACT_VISIBLE_PASS',JSON.stringify({engine:process.env.TALERA_PEOPLE_UI_BROWSER,before:contactBefore}));
   assert.equal(await ownerPeople.locator('[data-people-editor]').isVisible(),false);
   assert.equal(await ownerPeople.locator('[data-people-management]').count(),0);
   await ownerPeople.locator('[data-people-contact]').first().locator('[data-people-manage]').click();
   for(const width of [320,390,430]){
    await ownerPage.setViewportSize({width,height:844});
    const bounds=await ownerPeople.evaluate(root=>{
     const panel=root.closest('.panel'),rect=panel.getBoundingClientRect();
     const children=[...root.querySelectorAll('button,input,textarea,select,[data-people-contact]')].filter(n=>n.getClientRects().length);
     return {viewport:document.documentElement.clientWidth,left:rect.left,right:rect.right,
      horizontal:root.scrollWidth<=root.clientWidth+1&&children.every(n=>{const r=n.getBoundingClientRect();return r.left>=rect.left-1&&r.right<=rect.right+1})};
    });
    assert.ok(bounds.left>=-1&&bounds.right<=bounds.viewport+1&&bounds.horizontal,JSON.stringify({width,bounds}));
   }
   await ownerPage.setViewportSize({width:390,height:844});
   await ownerPeople.getByRole('button',{name:'TALERA koppelen',exact:true}).click();
   await ownerPeople.getByRole('button',{name:'Uitnodiging maken',exact:true}).click();
   const invite=ownerPeople.locator('textarea[readonly]');
   await invite.waitFor({timeout:15000});const invitation=await invite.inputValue();assert.ok(invitation.length>30);
   await readerPage.bringToFront();
   const readerPeople=await openPeople(readerPage);
   await readerPeople.getByRole('button',{name:'Uitnodiging ontvangen',exact:true}).click();
   const readerInvite=readerPeople.locator('textarea:not([readonly])');
   await readerInvite.fill(invitation);
   const inviteFocus=await readerInvite.evaluate((field,expected)=>{
    field.focus();
    document.dispatchEvent(new CustomEvent('talera:languagechange'));
    return {same:document.querySelector('[data-talera-people] textarea:not([readonly])')===field,
     value:field.value===expected,focused:document.activeElement===field};
   },invitation);
   assert.deepEqual(inviteFocus,{same:true,value:true,focused:true},
    'Same-account menu refresh must preserve the complete invitation');
   const claimRequest=readerPage.waitForRequest(req=>{
    if(new URL(req.url()).pathname!=='/api/people/link')return false;
    try{return req.postDataJSON()?.action==='claim'}catch{return false}
   });

   await readerPeople.getByRole('button',{name:'Uitnodiging accepteren',exact:true}).click();
   const submittedClaim=await claimRequest;
   assert.ok(submittedClaim.postDataJSON()?.invitation===invitation,'Submitted invitation differs from original');
   assert.ok(submittedClaim.headers()['x-talera-expected-account']===b.id,'Expected account guard differs');
   const confirmation=readerPeople.locator('textarea[readonly]');
   try{await confirmation.waitFor({timeout:15000})}catch(error){
    console.log('TALERA_PEOPLE_CLAIM_TIMEOUT_DIAGNOSTIC',JSON.stringify({engine:process.env.TALERA_PEOPLE_UI_BROWSER,owner:linkTraces.get(ownerPage),reader:linkTraces.get(readerPage),readerReadonly:await confirmation.count(),readerEditable:await readerPeople.locator('textarea:not([readonly])').count(),acceptButtonDisabled:await readerPeople.getByRole('button',{name:'Uitnodiging accepteren',exact:true}).isDisabled({timeout:1000}).catch(()=>null)}));
    throw error;
   }
   const confirmationCode=await confirmation.inputValue();
   await ownerPage.bringToFront();
   await ownerPeople.locator('textarea:not([readonly])').fill(confirmationCode);
   ownerPage.once('dialog',dialog=>dialog.accept());
   await ownerPeople.getByRole('button',{name:'Koppeling bevestigen',exact:true}).click();
   await ownerPeople.getByText('TALERA gekoppeld',{exact:true}).waitFor({timeout:15000});
   await ownerPeople.getByRole('button',{name:'Synthetic relative als favoriet markeren'}).click();
   await ownerPeople.getByRole('button',{name:'Synthetic relative uit favorieten halen'}).waitFor();
   const presentation=await ownerPage.goto(origin+'/present?memory='+original.id,{waitUntil:'domcontentloaded'});
   assert.equal(presentation.status(),200);
   await ownerPage.waitForFunction(id=>window.__taleraTimelineRuntime?.currentMemory()?.storyId===id&&!window.__taleraTimelineRuntime.currentMemory()._photoLoading,original.id,{timeout:25000});
   await ownerPage.waitForFunction(account=>window.__taleraMoreMenu?.state()?.accountId===account,a.id,{timeout:20000});
   const presentationPeople=await openPeople(ownerPage);
   const shareMemoryButton=presentationPeople.getByRole('button',{name:'Deel herinnering',exact:true});
   await ownerPage.waitForFunction(()=>{const b=document.querySelector('#talera-clean-social');const m=window.__taleraTimelineRuntime?.currentMemory();const state=window.__taleraCleanSocial?.motionState?.();return b&&!b.hidden&&state?.moving===false&&String(state.settledMemoryId)===String(m?.id)&&b.dataset.memoryId===String(m?.id)},{},{timeout:20000});
   await shareMemoryButton.click();
   await ownerPage.locator('#talera-clean-panel [data-action="internal-route"]').click({timeout:15000});
   const sendPanel=ownerPage.locator('#talera-clean-panel');
   const check=sendPanel.getByRole('checkbox',{name:/Synthetic relative/});await check.waitFor({timeout:15000});
   const send=sendPanel.getByRole('button',{name:'Herinnering versturen',exact:true});
   assert.equal(await send.isEnabled(),false);
   await sendPanel.getByRole('button',{name:'Iedereen',exact:true}).click();assert.equal(await check.isChecked(),true);
   await sendPanel.getByRole('button',{name:'Wissen',exact:true}).click();assert.equal(await check.isChecked(),false);
   await sendPanel.getByRole('button',{name:'Favorieten',exact:true}).click();assert.equal(await check.isChecked(),true);
   await send.click();
   await sendPanel.getByText('Herinnering klaar voor aflevering.',{exact:true}).waitFor({timeout:30000});
   assert.equal((await list(b)).data.items.length,1);
   assert.deepEqual((await list(c)).data.items,[]);
   const entry=(await list(b)).data.items[0],receivedPath='/api/internal-share/item/'+entry.key;
   await readerPage.bringToFront();
   await readerPage.reload({waitUntil:'domcontentloaded'});
   await readerPage.waitForFunction(account=>window.__taleraMoreMenu?.state()?.accountId===account,b.id,{timeout:20000});
   await readerPage.evaluate(()=>window.__taleraMoreMenu.open('messages'));
   const inbox=readerPage.locator('[data-talera-internal-inbox]');
   const itemButton=inbox.locator('[data-internal-received="'+entry.key+'"]');
   await itemButton.waitFor({timeout:15000});
   assert.ok((await itemButton.innerText()).includes('Internal roundtrip'));
   assert.match(await itemButton.innerText(),/●/);
   await itemButton.click();
   await readerPage.waitForURL('**/present?received='+entry.key,{timeout:30000});
   await readerPage.waitForFunction(key=>!document.documentElement.classList.contains('talera-received-loading')&&window.__taleraTimelineRuntime?.currentMemory()?.storyId==='local-received-'+key,entry.key,{timeout:30000});
   assert.equal(await readerPage.locator('#talera-clean-social').count(),0,'Received story must not be reshared as owner');
   const proof=await readerPage.evaluate(async({id,media})=>{
    const rows=await window.TaleraMemories.list();
    const projection=window.__taleraReceivedPresentationLibrary;
    const [received]=await projection.list();
    return {owned:rows.map(r=>r.id),receivedId:received.id,receivedMedia:received.items[0].key,
     bytes:Array.from(new Uint8Array(await (await projection.blob(media)).arrayBuffer())),canSave:!!projection.save,foundOwned:rows.some(r=>r.id===id)};
   },{id:readerOwn.id,media:original.media});
   assert.deepEqual(proof.owned,[readerOwn.id]);assert.equal(proof.receivedMedia,original.media);assert.equal(proof.canSave,false);
   assert.deepEqual(proof.bytes,[...Buffer.from(png,'base64')]);assert.equal(proof.foundOwned,true);
   assert.equal((await get(b,receivedPath)).status,404,'Receipt must immediately remove server copy for the last recipient');
   await readerPage.locator('#talera-received-control a').click();
   await readerPage.waitForURL('**/meldingen',{timeout:20000});
   await readerPage.waitForFunction(account=>{const menu=window.__taleraMoreMenu?.state();return menu?.accountId===account&&menu.open&&menu.view==='messages'},b.id,{timeout:20000});
   await itemButton.waitFor({timeout:15000});assert.doesNotMatch(await itemButton.innerText(),/●/);
   await itemButton.click();
   await readerPage.waitForURL('**/present?received='+entry.key,{timeout:20000});
   await readerPage.waitForFunction(key=>!document.documentElement.classList.contains('talera-received-loading')&&window.__taleraTimelineRuntime?.currentMemory()?.storyId==='local-received-'+key,entry.key,{timeout:20000});
   console.log('TALERA_INTERNAL_ACTUAL_UI_ROUNDTRIP_PASS',process.env.TALERA_PEOPLE_UI_BROWSER);
  }finally{await browser.close()}
 }

}catch(e){console.error(logs);throw e}
finally{
 if(worker&&worker.exitCode===null){worker.kill('SIGTERM');await Promise.race([new Promise(r=>worker.once('exit',r)),wait(4000)])}
 rmSync(persist,{recursive:true,force:true});
}
