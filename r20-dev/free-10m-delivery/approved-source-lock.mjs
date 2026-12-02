// Security: only the already verified anonymous TALERA sources may enter a build.
// Verify all raw source digests before local transformations. The six remaining
// digests were recorded only after the transformed bytes matched the exact prior
// verified package (ea61de77bb92e927b5fc98eea647995295e400d1, artifact
// 15609961466; 79/80 files unchanged, report-only difference from 72e64905).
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
 '/talera-brand-v9.svg':'db3b1e23d1779b554f7a0237d0b4fec76d66df22ef9189c971cdd07f20071c86',
 '/vertelmodus-embed?mode=present':'45f4aa07c566185e76f3e77d36f4f688923dce323a4817b26d69aeefcebb782c',
 '/vertelmodus-embed?mode=record':'45f4aa07c566185e76f3e77d36f4f688923dce323a4817b26d69aeefcebb782c',
 '/__clean/ui-integration.mjs':'680d431fd46f3bb170551e6684582173877e3e0ebfd47756fa69ccc2fda89c5a',
 '/__clean/social-controller.mjs':'fcead8c10a70b9cb212745128ba027ef774a820ac63b8a144704d0d034491136',
 '/__clean/share-controller.mjs':'4464b7ba96cbd973af379e3f99196f7c9a5381b77d7840d214b4b61402c4ec7c',
 '/manifest.webmanifest':'ec6da71fd367f7f68f871c218d41f1cef841780ccdefd292676ba6e1340e11f9'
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
 const observations=new Map();
 const all=Object.keys(RAW_F5).sort();
 return Object.freeze({
  observeRaw(route,bytes){
   assert.ok(approved(RAW_F5,route),'UNAPPROVED_F5_SOURCE: '+route);
   assert.ok(!observations.has(route),'DUPLICATE_F5_SOURCE: '+route);
   verify(RAW_F5,route,bytes,'APPROVED_RAW_F5_SOURCE_DRIFT');
   observations.set(route,sha(bytes));
  },
  finish(){
   assert.deepEqual([...observations.keys()].sort(),all,'F5_SOURCE_INVENTORY_INCOMPLETE');
   // Public software hashes only, never raw response bodies or credentials.
   return Object.freeze(Object.fromEntries(all.map(route=>[route,observations.get(route)])));
  }
 });
}
