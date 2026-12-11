// Read-only audit of static generated markup in an isolated Chromium page.
// Run after the existing F5 asset build: node r20-dev/free-10m-f5/f5-nl-master-browser-audit.mjs [--strict]
// No production instrumentation, no accounts, no app backend or personal data.
// Dynamic app scenarios are NOT exercised: other scripts and all network requests are blocked.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {referencePages,guestPages} from './generated/public-template-map.mjs';
const root=new URL('../free-10m-delivery/public/',import.meta.url);
const one=(source,before,after)=>{
 assert.equal(source.split(before).length,2,'LEGACY_AUDIT_ENGINE_DRIFT: '+before);
 return source.replace(before,()=>after);
};
const results=[];
const browser=await chromium.launch({headless:true,...(process.env.TALERA_AUDIT_CHROMIUM?{executablePath:process.env.TALERA_AUDIT_CHROMIUM}:{})});
try{
 for(const [variant,pages] of [['reference',referencePages],['guest',guestPages]]){
  for(const route of ['/mijn-leven','/present','/tell']){
   const source=readFileSync(new URL(pages[route].slice(1),root),'utf8');
   const engine=/<script id="talera-v23-i18n">([\s\S]*?)<\/script>/.exec(source)?.[1];
   assert.ok(engine,'LEGACY_AUDIT_ENGINE_MISSING '+route);
   let traced=one(engine,'if(output===null)output=lookup(source);','if(output===null){output=lookup(source);if(output!==null)window.auditHits.push({kind:"text",source,key:sourceToKey.get(source)||null,tag:node.parentElement.tagName,id:node.parentElement.id,cls:String(node.parentElement.className).slice(0,100)});}');
   traced=one(traced,'const translation=key?localized(key):lookup(source);','const translation=key?localized(key):lookup(source);if(!key&&translation!==null)window.auditHits.push({kind:attr,source,key:sourceToKey.get(source)||null,tag:el.tagName,id:el.id,cls:String(el.className).slice(0,100)});');
   const html=source.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,'').replace(/<link\b[^>]*>/gi,'');
   const page=await browser.newPage({locale:'nl-NL'});
   try{
    await page.route('**/*',r=>r.abort());
    await page.setContent(html,{waitUntil:'domcontentloaded'});
    await page.evaluate(()=>{window.auditHits=[]});
    await page.addScriptTag({content:traced});
    await page.evaluate(()=>window.TaleraI18n.setLanguage('nl'));
    const hits=await page.evaluate(()=>window.auditHits);
    const unique=[...new Map(hits.map(hit=>[JSON.stringify(hit),hit])).values()];
    results.push({route,variant,legacyMatches:unique});
   }finally{await page.close()}
  }
 }
}finally{await browser.close()}
console.log(JSON.stringify({scope:'Isolated static DOM + original language engine; no dynamic app functionality',results},null,2));
if(process.argv.includes('--strict')&&results.some(row=>row.legacyMatches.length))process.exitCode=1;
