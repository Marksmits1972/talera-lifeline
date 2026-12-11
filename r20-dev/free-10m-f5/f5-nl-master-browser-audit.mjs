// Read-only audit of static generated markup in an isolated Chromium page.
// Run after the existing F5 asset build: node r20-dev/free-10m-f5/f5-nl-master-browser-audit.mjs [--strict]
// No production instrumentation, no accounts, no app backend or personal data.
// Dynamic app scenarios are NOT exercised: other scripts and all network requests are blocked.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {referencePages,guestPages} from './generated/public-template-map.mjs';
const root=new URL('../free-10m-delivery/public/',import.meta.url);
const results=[];
const browser=await chromium.launch({headless:true,...(process.env.TALERA_AUDIT_CHROMIUM?{executablePath:process.env.TALERA_AUDIT_CHROMIUM}:{})});
try{
 for(const [variant,pages] of [['reference',referencePages],['guest',guestPages]]){
  for(const route of ['/mijn-leven','/present','/tell']){
   const source=readFileSync(new URL(pages[route].slice(1),root),'utf8');
   const engine=/<script id="talera-v23-i18n">([\s\S]*?)<\/script>/.exec(source)?.[1];
   assert.ok(engine,'LEGACY_AUDIT_ENGINE_MISSING '+route);
   assert.doesNotMatch(engine,/\b(?:sourceToKey|lookup|translateDate)\s*(?:\(|\.|=)/,'LEGACY_RECOGNITION_PRESENT '+route);
   const html=source.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,'').replace(/<link\b[^>]*>/gi,'');
   const page=await browser.newPage({locale:'nl-NL'});
   try{
    await page.route('**/*',r=>r.abort());
    await page.setContent(html,{waitUntil:'domcontentloaded'});
    await page.addScriptTag({content:engine});
    const inventory=await page.evaluate(()=>{
     const api=window.TaleraI18n;
     api.setLanguage('nl');
     const bindings=[];
     for(const el of document.querySelectorAll('[data-i18n],[data-i18n-aria-label],[data-i18n-placeholder],[data-i18n-title],[data-i18n-alt]')){
      for(const attr of el.attributes){
       if(attr.name==='data-i18n'||attr.name.startsWith('data-i18n-')){
        bindings.push({key:attr.value,attribute:attr.name,known:api.t(attr.value)!==attr.value});
       }
      }
     }
     return {count:bindings.length,unknown:bindings.filter(b=>!b.known)};
    });
    results.push({route,variant,...inventory});
   }finally{await page.close()}
  }
 }
}finally{await browser.close()}
console.log(JSON.stringify({scope:'Isolated static DOM and explicit location bindings; no dynamic app functionality',results},null,2));
if(process.argv.includes('--strict')&&results.some(row=>row.unknown.length))process.exitCode=1;
