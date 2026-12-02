import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import {retireLegacySocialDemo,keptNavigation,legacyDemoAsset,retireLegacyTellPrototype,keptTellLayout} from './f5-retire-legacy-social-demo.mjs';
import {anonymousShells,approvedAssets} from '../free-10m-delivery/generated/approved-assets.mjs';
import {referencePages,guestPages} from './generated/public-template-map.mjs';

const delivery=fileURLToPath(new URL('../free-10m-delivery/',import.meta.url));
const root=path.join(delivery,'public');
const source=route=>readFileSync(path.join(delivery,'generated','reference-'+route.slice(1)+'.html'),'utf8');
const read=uri=>readFileSync(path.join(root,uri.slice(1)),'utf8');
const hash=value=>createHash('sha256').update(value).digest('hex');
const routes=['/mijn-leven','/present','/tell'];
const body=tag=>tag.match(/<script[^>]*>([\s\S]*?)<\/script>/)[1];
const originalTag=source('/mijn-leven').match(/<script id="v25-social-script">[\s\S]*?<\/script>/)[0];

test('verified source, only the obsolete demo script changes; /tell is untouched',()=>{
 assert.equal(hash(body(originalTag))+'.js',legacyDemoAsset);
 for(const route of routes){
  const raw=source(route),clean=retireLegacySocialDemo(raw,route);
  if(route==='/tell')assert.equal(clean,raw);
  else assert.equal(clean,raw.replace(originalTag,()=>keptNavigation));
 }
});

test('missing, modified or duplicated historical script aborts the build',()=>{
 const raw=source('/mijn-leven');
 assert.throws(()=>retireLegacySocialDemo(raw.replace(originalTag,''),'/mijn-leven'),/MARKER_DRIFT/);
 assert.throws(()=>retireLegacySocialDemo(raw.replace(originalTag,originalTag.replace("'use strict'","'use strict'; ")), '/mijn-leven'),/BODY_SOURCE_DRIFT/);
 assert.throws(()=>retireLegacySocialDemo(raw+originalTag,'/mijn-leven'),/MARKER_DRIFT/);
});

test('the old normal navigation behavior is preserved independently of query flags',()=>{
 function run(code,search){
  const link={style:{}},seen=[];
  const document={querySelectorAll(sel){seen.push(sel);return [link]}};
  const window={};
  vm.runInNewContext(code,{document,window,location:{search,pathname:'/mijn-leven'},URLSearchParams});
  return {seen,link};
 }
 const expected=run(body(originalTag),'');
 assert.deepEqual(expected,{seen:['a[href^="/gedeeld"]'],link:{style:{display:'none'}}});
 for(const search of ['','?socialDemo=1'])assert.deepEqual(run(body(keptNavigation),search),expected);
});

test('all nine generated page variants have their exact content hashes, no legacy demo and preserved navigation',()=>{
 for(const pages of [anonymousShells,referencePages,guestPages])for(const route of routes){
  const uri=pages[route],html=read(uri);
  assert.equal(hash(html)+'.html',path.basename(uri));
  assert.equal(html.split(keptNavigation).length,route==='/tell'?1:2);
  assert.doesNotMatch(html,/id="v25-social-script"|\/api\/v25\/social\/|\bsocialDemo\b/);
 }
});

test('legacy asset is absent from both public directory and allow-list; scan every public HTML and script',()=>{
 assert.ok(!approvedAssets.includes(legacyDemoAsset));
 assert.ok(!existsSync(path.join(root,'__talera_free','assets',legacyDemoAsset)));
 function inspect(dir){
  for(const entry of readdirSync(dir,{withFileTypes:true})){
   const file=path.join(dir,entry.name);
   if(entry.isDirectory())inspect(file);
   else if(/\.(?:html|js|mjs)$/.test(entry.name)){
    const content=readFileSync(file,'utf8');
    assert.doesNotMatch(content,/id="v25-social-script"|\/api\/v25\/social\/|\bsocialDemo\b/,file);
    assert.ok(!content.includes(legacyDemoAsset),file);
   }
  }
 }
 inspect(root);
});

const oldTellTag=source('/tell').match(/<script id=talera-editor-share-controller>[\s\S]*?<\/script>/)[0];
test('exact raw editor retires only the verified historical controller',()=>{
 const raw=source('/tell');
 const cleaned=retireLegacyTellPrototype(raw);
 assert.equal(cleaned,raw.replace(oldTellTag,()=>keptTellLayout));
 assert.equal(cleaned.replace(keptTellLayout,()=>oldTellTag),raw);
 assert.ok(Buffer.byteLength(oldTellTag)-Buffer.byteLength(keptTellLayout)>63000);
});
test('editor source drift, absence, duplication and repeated transformation all fail closed',()=>{
 const raw=source('/tell');
 assert.throws(()=>retireLegacyTellPrototype(raw.replace(oldTellTag,'')),/MARKER_DRIFT/);
 assert.throws(()=>retireLegacyTellPrototype(raw.replace(oldTellTag,oldTellTag.replace('const isEditor','const  isEditor'))),/SOURCE_DRIFT/);
 assert.throws(()=>retireLegacyTellPrototype(raw+oldTellTag),/MARKER_DRIFT/);
 assert.throws(()=>retireLegacyTellPrototype(retireLegacyTellPrototype(raw)),/ALREADY_REWRITTEN/);
});
for(const [pathname,expected] of [['/tell',true],['/tell/',true],['/present',false],['/mijn-leven',false]]){
 test('only original editor layout class is retained: '+pathname,()=>{
  const seen=[];
  const document={body:{classList:{add(x){seen.push(x)}}}};
  const window={};
  vm.runInNewContext(body(keptTellLayout),{document,window,location:{pathname,search:'?talera_demo=recipient-story'}});
  assert.deepEqual(seen,expected?['talera-editor-share-mode']:[]);
  assert.deepEqual(Object.keys(window),[]);
 });
}
test('all three existing editor variants are content-addressed and only the old controller is absent',()=>{
 for(const pages of [anonymousShells,referencePages,guestPages]){
  const uri=pages['/tell'],html=read(uri);
  assert.equal(hash(html)+'.html',path.basename(uri));
  assert.equal(html.split(keptTellLayout).length,2);
  assert.match(html,/body\.talera-editor-share-mode/);
  assert.doesNotMatch(html,/talera-editor-share-controller|talera-share-prototype-v1|__taleraSharePrototype|__taleraShareOpenContacts|\btalera_demo\b/);
 }
});
test('no retired editor prototype is shipped in any public HTML or JS',()=>{
 function inspect(dir){
  for(const entry of readdirSync(dir,{withFileTypes:true})){
   const file=path.join(dir,entry.name);
   if(entry.isDirectory())inspect(file);
   else if(/\.(?:html|js|mjs)$/.test(entry.name)){
    assert.doesNotMatch(readFileSync(file,'utf8'),/talera-editor-share-controller|talera-share-prototype-v1|__taleraSharePrototype|__taleraShareOpenContacts|\btalera_demo\b/,file);
   }
  }
 }
 inspect(root);
});
