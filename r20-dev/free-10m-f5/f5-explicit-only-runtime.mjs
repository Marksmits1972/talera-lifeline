// Test-only adapter. Keep the approved default build unchanged.
import assert from 'node:assert/strict';
export function explicitOnlyRuntime(source){
 const one=(before,after)=>{
  assert.equal(source.split(before).length,2,'TALERA_EXPLICIT_ONLY_ENGINE_DRIFT: '+before);
  source=source.replace(before,()=>after);
 };
 const cut=(start,end)=>{
  assert.equal(source.split(start).length,2,'TALERA_EXPLICIT_ONLY_START_DRIFT: '+start);
  assert.equal(source.split(end).length,2,'TALERA_EXPLICIT_ONLY_END_DRIFT: '+end);
  const a=source.indexOf(start),b=source.indexOf(end);
  assert.ok(a>=0&&b>a,'TALERA_EXPLICIT_ONLY_RANGE');
  source=source.slice(0,a)+source.slice(b);
 };
 one('if(output===null)output=lookup(source);','');
 one("if(output===null&&node.parentElement.closest('#memoryDate,#focusText'))output=translateDate(source);",'');
 one('const translation=key?localized(key):lookup(source);','const translation=key?localized(key):null;');
 cut('const sourceToKey=new Map();','const localized=');
 cut('const NL_MONTHS=','function isUserContent(');
 // Check executable matching mechanisms rather than arbitrary dictionary strings.
 assert.doesNotMatch(source,/\b(?:sourceToKey|lookup|translateDate)\s*(?:\(|\.|=)/,'TALERA_LEGACY_RUNTIME_REMAINING');
 return source;
}
