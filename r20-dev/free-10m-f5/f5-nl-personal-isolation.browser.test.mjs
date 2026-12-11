// Read-only isolation gate: no account, storage data, backend, or external network.
// Run after the F5 build with Playwright installed. The strict engine is a TEST
// candidate only; the production language runtime is not changed by this test.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {referencePages,guestPages} from './generated/public-template-map.mjs';
const root=new URL('../free-10m-delivery/public/',import.meta.url);
const one=(source,before,after)=>{
 assert.equal(source.split(before).length,2,'EXPLICIT_ONLY_ENGINE_DRIFT: '+before);
 return source.replace(before,()=>after);
};
const explicitOnly=source=>{
 source=one(source,'if(output===null)output=lookup(source);','');
 source=one(source,"if(output===null&&node.parentElement.closest('#memoryDate,#focusText'))output=translateDate(source);",'');
 return one(source,'const translation=key?localized(key):lookup(source);','const translation=key?localized(key):null;');
};
const html='<main><p id="personal">Terug</p><p id="other">Pauze</p><p id="date">12 januari 2000</p><img id="image" alt="Familie"><button id="button" data-i18n="common.back" aria-label="Terug" data-i18n-aria-label="common.back">Terug</button><input id="input" value="Terug"><div id="bound"></div><span id="preview" class="talera-memory-text-preview" data-talera-explicit-language>Terug</span></main>';
const browser=await chromium.launch({headless:true,...(process.env.TALERA_AUDIT_CHROMIUM?{executablePath:process.env.TALERA_AUDIT_CHROMIUM}:{})});
const results=[];
try{
 for(const [variant,pages] of [['reference',referencePages],['guest',guestPages]]){
  for(const route of ['/mijn-leven','/present','/tell']){
   const source=readFileSync(new URL(pages[route].slice(1),root),'utf8');
   const engine=/<script id="talera-v23-i18n">([\s\S]*?)<\/script>/.exec(source)?.[1];
   assert.ok(engine,'ISOLATION_ENGINE_MISSING '+route);
   if(route==='/tell')assert.ok(source.includes("preview.className='talera-memory-text-preview';preview.setAttribute('data-talera-explicit-language','')"),'PERSONAL_PREVIEW_UNPROTECTED '+variant);
   const page=await browser.newPage({locale:'nl-NL'});
   try{
    await page.route('**/*',r=>r.abort());
    await page.setContent(html);
    await page.addScriptTag({content:explicitOnly(engine)});
    const checked=await page.evaluate(()=>{
     const api=window.TaleraI18n,el=id=>document.getElementById(id);
     const read=()=>({personal:el('personal').textContent,other:el('other').textContent,date:el('date').textContent,image:el('image').alt,input:el('input').value,preview:el('preview').textContent,button:el('button').textContent,aria:el('button').getAttribute('aria-label'),bound:el('bound').textContent});
     api.setText(el('bound'),'core.home.decadeTitle',{year:1990});
     return api.supported.map(lang=>{
      api.setLanguage(lang);
      return {lang,actual:read(),button:api.t('common.back'),bound:api.t('core.home.decadeTitle',{year:1990})};
     });
    });
    for(const {lang,actual,button,bound} of checked){
     assert.deepEqual(actual,{personal:'Terug',other:'Pauze',date:'12 januari 2000',image:'Familie',input:'Terug',preview:'Terug',button,aria:button,bound},route+' '+variant+' '+lang);
    }
    results.push({route,variant,languages:checked.map(row=>row.lang),passed:true});
   }finally{await page.close()}
  }
 }
}finally{await browser.close()}
console.log(JSON.stringify({scope:'Isolated synthetic personal data and explicit key bindings; not a full app flow',results},null,2));
