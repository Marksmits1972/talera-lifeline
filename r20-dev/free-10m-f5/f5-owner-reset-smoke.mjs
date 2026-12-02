// Verify that the obsolete one-time reset cannot execute in either exact Home shell.
// All records and media in the guest-access probe are synthetic; no customer database.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script,createContext} from 'node:vm';
import {referencePages,guestPages} from './generated/public-template-map.mjs';
const root='r20-dev/free-10m-delivery/public';
const retiredPath='/mijn-leven/opschonen-cfd3450b58ef9410b64a26cc84c2045c';
const retiredQuery='?wis-alle-verhalen=nu';
const generator=readFileSync('r20-dev/free-10m-f5/f5-public-assets.mjs','utf8');
const worker=readFileSync('r20-dev/free-10m-f5/f5-worker.mjs','utf8');
assert.ok(!generator.includes('installOwnerRequestedClearAllStories'));
assert.ok(!worker.includes('OWNER_PURGE_PATH')&&!worker.includes(retiredPath));
const routes=['/mijn-leven','/present','/tell'];
for(const route of routes)for(const map of [referencePages,guestPages]){
 const html=readFileSync(root+map[route],'utf8');
 for(const marker of ['talera-owner-delete-on-request','talera-own-reset-progress','talera-free-owner-cleanup-',retiredPath,retiredQuery.slice(1).split('=')[0]])
  assert.ok(!html.includes(marker),'Retired automatic cleanup remains in '+route);
}
for(const route of routes){
 const html=readFileSync(root+guestPages[route],'utf8');
 const gate=html.match(/\(function\(\)\{\s*const original=window\.TaleraMemories;[\s\S]*?TALERA_GUEST_LIBRARY_OWNER_MISSING[\s\S]*?\}\)\(\);/);
 assert.ok(gate?.[0],'Missing exact guest library gate '+route);
 const rows=[{id:'local-synthetic-001',source:'pwa-local',items:[{key:'synthetic-photo',kind:'photo'}]}];
 const before=JSON.stringify(rows);
 for(const location of [{pathname:route,search:''},{pathname:retiredPath,search:''},{pathname:'/mijn-leven',search:retiredQuery}]){
  const touched=[];
  const original=Object.fromEntries(['list','get','blob','mediaUrl','displayUrl','save','remove','retime','setTags','setBirthday','birthday'].map(name=>[name,()=>{touched.push(name);throw Error('Underlying private store must never be reached')}]));
  original.localOnly=true;
  new Script(gate[0]).runInContext(createContext({window:{TaleraMemories:original},location,URLSearchParams}));
  assert.equal((await original.list()).length,0);
  for(const name of ['get','blob','mediaUrl','displayUrl'])assert.equal(await original[name]('synthetic-photo'),null);
  for(const name of ['save','remove','retime','setTags','setBirthday'])await assert.rejects(original[name](rows[0].id),/Meld je aan/);
  assert.equal(original.birthday(),null);
  assert.deepEqual(touched,[]);
  assert.equal(JSON.stringify(rows),before);
 }
}
console.log('TALERA_RETIRED_LOCAL_RESET_AND_GUEST_LIBRARY_FAIL_CLOSED_PASS');
