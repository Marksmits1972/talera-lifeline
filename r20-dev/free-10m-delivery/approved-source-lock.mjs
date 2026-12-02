// Security: only the already verified anonymous TALERA sources may enter a build.
// Pin the raw HTML and resources whose original bytes are available in the
// exact verified package. For six transformed resources, pin the complete
// previously verified output during a one-time raw-source hash capture.
// Approval evidence: exact package of 72e649059542332e205edccdfa5aad46ef4b79db
// (same unchanged external assets as the fully green fed25106 build).
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export const RAW_HTML=Object.freeze({
 '/mijn-leven':'88de39b56bb2dd0722452a9c4dbc90cdc1873caee4491d3cf434daf2135040bb',
 '/present':'de54cff377b8e796e26b55bfced45f719c8a78b530b0647b42e049d5cc5e8644',
 '/tell':'0db4f9e8cfb4f5a70299c8336dc10e33a53d27dbf36b6667aa5652fed71f1511'
});
export const RAW_F5=Object.freeze({
 '/__clean/menu-integration.mjs':'92b222fb5f35608eaf76f423e049f2c10b2734cb1e2a49e367ae9a1a8e5b192a',
 '/__clean/guest-presentation-v55.js':'3bdbef5ed183fa38c7de2f4f1dc9defb1c0ed270df9289c482e75682edae4d6a',
 '/sw.js':'f9d6ff3c356c20ace44d36af5e870706246f19725a354ecd8bd578d6056d843b',
 '/pwa-192.png':'ba007044dc19e33d1930a9885bffef7374ec7b85f7f4188b6487cf748fe96503',
 '/pwa-512.png':'5559acce4a87dca3a0cc08e1280675c77156e5b8b4fa0de05575c2617b94449b',
 '/apple-touch-icon.png':'1442e4de3cbd682a061a6f1e5d58f4b5e1178edb22392981c008a35110c7eebc',
 '/favicon.png':'1442e4de3cbd682a061a6f1e5d58f4b5e1178edb22392981c008a35110c7eebc',
 '/talera-brand-v9.svg':'db3b1e23d1779b554f7a0237d0b4fec76d66df22ef9189c971cdd07f20071c86'
});
export const TRANSFORMED_F5=Object.freeze({
 '/vertelmodus-embed?mode=present':'c057338f28b7fdd16e122d8fc434bea7ad90dc364afa37c73e43004ad4a5efac',
 '/vertelmodus-embed?mode=record':'035086cccccf2c661e2425af6e400ace11672405ff2cf06a1f9fe191181e2d3c',
 '/__clean/ui-integration.mjs':'8bc502c860df9212efa980c16700587530763f370e35a6a764cee1e57aca6f55',
 '/__clean/social-controller.mjs':'11ed830033d67c33fbb45683e048f93fd5b024e00ce138febe27f5b620e07f2e',
 '/__clean/share-controller.mjs':'f67b5d23e92e2f61012365ecd1a37d957aec522b7778add82b77928b4bef1fb8',
 '/manifest.webmanifest':'a315620307cad6dbecfa9b6608d554b66ea898e28e95afafba21106963e71593'
});
function approved(map,route){return Object.hasOwn(map,route)}
function verify(map,route,bytes,code){
 assert.ok(approved(map,route),code+': unapproved route '+route);
 assert.equal(sha(bytes),map[route],code+': '+route);
}
export function verifyAnonymousShell(route,bytes){
 verify(RAW_HTML,route,bytes,'APPROVED_RAW_ANONYMOUS_SHELL_DRIFT');
}
export function createF5UpstreamLock(){
 const observations=new Map(),outputs=new Set();
 const all=[...Object.keys(RAW_F5),...Object.keys(TRANSFORMED_F5)].sort();
 return Object.freeze({
  observeRaw(route,bytes){
   assert.ok(approved(RAW_F5,route)||approved(TRANSFORMED_F5,route),'UNAPPROVED_F5_SOURCE: '+route);
   assert.ok(!observations.has(route),'DUPLICATE_F5_SOURCE: '+route);
   if(approved(RAW_F5,route))verify(RAW_F5,route,bytes,'APPROVED_RAW_F5_SOURCE_DRIFT');
   observations.set(route,sha(bytes));
  },
  verifyTransformed(route,bytes){
   assert.ok(observations.has(route),'F5_RAW_SOURCE_NOT_OBSERVED: '+route);
   assert.ok(!outputs.has(route),'DUPLICATE_F5_TRANSFORMED_SOURCE: '+route);
   verify(TRANSFORMED_F5,route,bytes,'APPROVED_TRANSFORMED_F5_SOURCE_DRIFT');
   outputs.add(route);
  },
  finish(){
   assert.deepEqual([...observations.keys()].sort(),all,'F5_SOURCE_INVENTORY_INCOMPLETE');
   assert.deepEqual([...outputs].sort(),Object.keys(TRANSFORMED_F5).sort(),'F5_TRANSFORMED_SOURCE_INVENTORY_INCOMPLETE');
   // Public software hashes only, never raw response bodies or credentials.
   return Object.freeze(Object.fromEntries(all.map(route=>[route,observations.get(route)])));
  }
 });
}
