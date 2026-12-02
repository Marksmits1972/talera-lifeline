// F5-only cleanup of the verified historical, query-gated demo module.
// Keep its unconditional navigation behavior; do not touch current social APIs.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,unlinkSync,existsSync} from 'node:fs';
import path from 'node:path';
const sha=value=>createHash('sha256').update(value).digest('hex');
export const legacyDemoAsset='8bace1e692ae594b3289d6e1276f66cb3e9302e642ca71474fe317dfcf2767d4.js';
const externalTag='<script id="v25-social-script" src="/__talera_free/assets/'+legacyDemoAsset+'"></script>';
const keptBody='\n(function(){\n\'use strict\';\nfor(const a of document.querySelectorAll(\'a[href^="/gedeeld"]\'))a.style.display=\'none\';\n})();\n';
export const keptNavigation='<script id="talera-legacy-shared-navigation-boundary">'+keptBody+'</script>';
function knownRoute(route){assert.ok(['/mijn-leven','/present','/tell'].includes(route),'UNKNOWN_F5_ROUTE');return route!=='/tell'}
function noLegacy(html){assert.ok(!html.includes('id="v25-social-script"')&&!html.includes(legacyDemoAsset),'LEGACY_DEMO_SCRIPT_STILL_PRESENT')}
export function retireLegacySocialDemo(html,route,{external=false}={}){
 if(!knownRoute(route)){noLegacy(html);return html}
 assert.ok(!html.includes(keptNavigation),'LEGACY_DEMO_ALREADY_REWRITTEN');
 let out;
 if(external){
  assert.equal(html.split(externalTag).length,2,'LEGACY_DEMO_EXTERNAL_SOURCE_DRIFT');
  out=html.replace(externalTag,()=>keptNavigation);
 }else{
  const pattern=/<script id="v25-social-script">([\s\S]*?)<\/script>/g;
  const matches=[...html.matchAll(pattern)];
  assert.equal(matches.length,1,'LEGACY_DEMO_MARKER_DRIFT');
  assert.equal(sha(matches[0][1])+'.js',legacyDemoAsset,'LEGACY_DEMO_BODY_SOURCE_DRIFT');
  out=html.replace(matches[0][0],()=>keptNavigation);
 }
 noLegacy(out);return out;
}
// After F5 has checked the ORIGINAL immutable shell pins, retire the unused
// asset and replace the old base-shell references by content-addressed cleaned
// shells. The original generated reference HTML is retained for parity tests,
// never exposed by the F5 public asset directory. All inputs are validated
// BEFORE the first write; this step requires the preceding clean base build.
export function retireLegacySocialArtifacts({delivery,approvedAssets,anonymousShells}){
 assert.equal(approvedAssets.filter(k=>k===legacyDemoAsset).length,1,'LEGACY_DEMO_ASSET_INDEX_DRIFT');
 const publicDir=path.join(delivery,'public');
 const retired=path.join(publicDir,'__talera_free','assets',legacyDemoAsset);
 const original=readFileSync(retired);
 assert.equal(sha(original)+'.js',legacyDemoAsset,'LEGACY_DEMO_ASSET_HASH_DRIFT');
 const shells={};const changes=[];
 for(const [route,uri] of Object.entries(anonymousShells)){
  assert.match(uri,/^\/__talera_free\/shell\/[a-f0-9]{64}\.html$/);
  const file=path.join(publicDir,uri.slice(1));const html=readFileSync(file,'utf8');
  assert.equal(sha(html)+'.html',path.basename(uri),'BASE_SHELL_CONTENT_HASH_DRIFT');
  const clean=retireLegacySocialDemo(html,route,{external:true});
  const name=sha(clean)+'.html';shells[route]='/__talera_free/shell/'+name;
  if(clean!==html){const next=path.join(path.dirname(file),name);assert.ok(!existsSync(next),'LEGACY_DEMO_OUTPUT_ALREADY_EXISTS');changes.push({file,next,clean})}
 }
 assert.equal(changes.length,2,'LEGACY_DEMO_EXPECT_TWO_BASE_SHELLS');
 for(const {next,clean} of changes)writeFileSync(next,clean,'utf8');
 const allowed=approvedAssets.filter(k=>k!==legacyDemoAsset);
 writeFileSync(path.join(delivery,'generated','approved-assets.mjs'),
  '// GENERATED from two verified public anonymous snapshots; obsolete F5 demo retired.\n'+
  'export const approvedAssets = Object.freeze('+JSON.stringify(allowed,null,2)+');\n'+
  'export const anonymousShells = Object.freeze('+JSON.stringify(shells,null,2)+');\n');
 for(const {file} of changes)unlinkSync(file);
 unlinkSync(retired);
 return {shells,allowed,removed:1,replacedShells:2};
}

// The historical /tell prototype is not an active Free sharing route. It
// exposes a demo controller, listeners, state and deprecated navigation.
// Keep only its existing editor-layout class, after all localization passes.
// Reject unexpected or duplicated source, rather than deleting arbitrary JS.
const tellPrototypeHashes=Object.freeze([
 '63c4c1e7e75ad5ad3107acf509432768f07312e052c2486f03b1c4974c4f8d91',
 'c251aacf8ca29d316664fdd28cf99b4ffd267491546d95d6e248fe01f8bfa044'
]);
const tellPrototypePattern=/<script id=talera-editor-share-controller>[\s\S]*?<\/script>/g;
export const keptTellLayout='<script id="talera-editor-share-layout-boundary">\nif(location.pathname===\'/tell\'||location.pathname===\'/tell/\')document.body.classList.add(\'talera-editor-share-mode\');\n</script>';
export function retireLegacyTellPrototype(html){
 assert.ok(!html.includes(keptTellLayout),'TELL_PROTOTYPE_ALREADY_REWRITTEN');
 const matches=[...html.matchAll(tellPrototypePattern)];
 assert.equal(matches.length,1,'TELL_PROTOTYPE_MARKER_DRIFT');
 assert.ok(tellPrototypeHashes.includes(sha(matches[0][0])),'TELL_PROTOTYPE_SOURCE_DRIFT');
 const output=html.replace(matches[0][0],()=>keptTellLayout);
 assert.doesNotMatch(output,/talera-editor-share-controller|talera-share-prototype-v1|__taleraSharePrototype|__taleraShareOpenContacts|\btalera_demo\b/,'TELL_PROTOTYPE_STILL_PRESENT');
 return output;
}
// The earlier demo-cleanup stage already verified every base-shell hash.
// Validate the unchanged /tell shell again, replace only that entry and never
// alter the original upstream reference (used by exact source/parity tests).
export function retireLegacyTellBaseShell({delivery,shells}){
 const uri=shells['/tell'];
 assert.match(uri,/^\/__talera_free\/shell\/[a-f0-9]{64}\.html$/);
 const file=path.join(delivery,'public',uri.slice(1));
 const original=readFileSync(file,'utf8');
 assert.equal(sha(original)+'.html',path.basename(uri),'TELL_BASE_SHELL_CONTENT_HASH_DRIFT');
 const cleaned=retireLegacyTellPrototype(original);
 const name=sha(cleaned)+'.html',next=path.join(path.dirname(file),name);
 assert.ok(!existsSync(next),'TELL_BASE_SHELL_OUTPUT_EXISTS');
 const map=path.join(delivery,'generated','approved-assets.mjs');
 const originalMap=readFileSync(map,'utf8');
 assert.equal(originalMap.split(JSON.stringify(uri)).length,2,'TELL_BASE_SHELL_MAP_DRIFT');
 const nextUri='/__talera_free/shell/'+name;
 const nextMap=originalMap.replace(JSON.stringify(uri),()=>JSON.stringify(nextUri));
 writeFileSync(next,cleaned,'utf8');
 writeFileSync(map,nextMap,'utf8');
 unlinkSync(file);
 return nextUri;
}
