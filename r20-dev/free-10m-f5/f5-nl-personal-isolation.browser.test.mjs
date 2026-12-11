// Read-only isolation gate: no account, storage data, backend, or external network.
// Run after the F5 build with Playwright installed. Verify the default compiled engine directly.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {referencePages,guestPages} from './generated/public-template-map.mjs';
const root=new URL('../free-10m-delivery/public/',import.meta.url);
const requireExplicit=true;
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
    if(requireExplicit)assert.doesNotMatch(engine,/\b(?:sourceToKey|lookup|translateDate)\s*(?:\(|\.|=)/,'BUILT_RUNTIME_NOT_EXPLICIT_ONLY');
    const strictEngine=engine;
    // Exercise disabled master locations in the actual compiled core engine.
    const disabledEngine=strictEngine.replace(/const PACKS=([^\n]+);/,(_,raw)=>{
     const packs=JSON.parse(raw);
     assert.ok(packs.nl['common.back']);
     packs.nl['common.back']='';
     packs.nl['core.home.decadeTitle']='   ';
     for(const lang of Object.keys(packs))if(lang!=='nl')packs[lang]['audit.fixture.foreignOnly']='FOREIGN_ONLY_SENTINEL';
     return 'const PACKS='+JSON.stringify(packs).replace(/</g,'\\u003c')+';';
    });
    const disabledPage=await browser.newPage({locale:'nl-NL'});
    try{
     await disabledPage.route('**/*',r=>r.abort());
     await disabledPage.setContent(html);
     await disabledPage.addScriptTag({content:disabledEngine});
     const disabled=await disabledPage.evaluate(()=>{
      const api=window.TaleraI18n,button=document.getElementById('button');
      return api.supported.map(lang=>{
       api.setLanguage(lang);
       return {lang,text:button.textContent,aria:button.getAttribute('aria-label'),value:api.t('common.back'),whitespace:api.t('core.home.decadeTitle',{year:1990}),foreignOnly:api.t('audit.fixture.foreignOnly'),personal:document.getElementById('personal').textContent};
      });
     });
     for(const row of disabled)assert.deepEqual(row,{lang:row.lang,text:'',aria:'',value:'',whitespace:'',foreignOnly:'audit.fixture.foreignOnly',personal:'Terug'},route+' '+variant+' disabled master');
    }finally{await disabledPage.close()}
    await page.addScriptTag({content:strictEngine});
    if(route==='/mijn-leven'){
     // Use actual generated binding expressions, not a parallel translation implementation.
     const cases=[['talera-flow-v16','a','core.home.flowCardTitleAria',{title:'Terug {year} <persoonlijk>'}],['talera-v18-phases-js','button','core.home.decadeButtonAria',{year:1990}]];
     for(const [id,variable,key,params] of cases){
      const script=new RegExp('<script id="'+id+'">([\\s\\S]*?)<\\/script>').exec(source)?.[1];
      assert.ok(script,'PARAMETERIZED_SOURCE_MISSING '+id);
      const line=script.split('\n').find(l=>l.includes("data-talera-aria-params")&&l.includes(key));
      assert.ok(line,'PARAMETERIZED_BINDING_MISSING '+key);
      const start=line.indexOf('('+variable+".setAttribute('data-talera-aria-params'");
      const end=line.indexOf(';',start);
      assert.ok(start>=0&&end>start,'PARAMETERIZED_EXPRESSION_MISSING '+key);
      const expression=line.slice(start,end);
      const values=await page.evaluate(({variable,expression,key,params})=>{
       const el=document.createElement('button');document.body.append(el);
       const fn=new Function(variable,'o','decade',expression);
       fn(el,{title:params.title},params.year);
       const api=window.TaleraI18n;
       const results=api.supported.map(lang=>{api.setLanguage(lang);return {lang,actual:el.getAttribute('aria-label'),expected:api.t(key,params)}});
       el.remove();return results;
      },{variable,expression,key,params});
      for(const row of values)assert.equal(row.actual,row.expected,'PARAMETERIZED_LANGUAGE '+key+' '+row.lang);
      assert.equal(values.length,5);
     }
    }
    if(route==='/tell'&&variant==='reference'){
     const first=source.indexOf(' const taleraDeleteCopyPacks='),last=source.indexOf(' // The same existing menu is available on a failed explicit edit load.',first);
     assert.ok(first>=0&&last>first,'DELETE_COPY_SOURCE_MISSING');
     const lookup=source.slice(first,last);
     const a=source.indexOf('    if(row.title){',source.indexOf('function taleraFailedEditDeletion(){'));
     const b=source.indexOf("    note.style.cssText=",a);
     assert.ok(a>=0&&b>a,'DELETE_PERSONAL_TITLE_SOURCE_MISSING');
     const noteSource=source.slice(a,b);
     assert.ok(source.includes("window.alert(taleraDeleteCopy('core.editor.deleteUnavailable'));return;"));
     assert.ok(source.includes("}catch(_){window.alert(taleraDeleteCopy('core.editor.deleteFailure'));}"));
     const proof=await page.evaluate(({lookup,noteSource})=>{
      const api=window.TaleraI18n;
      const title='Terug {date} <persoonlijk>',date='2001-02-03';
      const fn=new Function('note','row',lookup+'\n'+noteSource);
      const note=document.createElement('div'),untitled=document.createElement('div');
      document.body.append(note,untitled);
      fn(note,{title,date});fn(untitled,{title:'',date});
      const results=api.supported.map(lang=>{
       api.setLanguage(lang);
       return {lang,personal:note.textContent,fallback:untitled.textContent,expected:api.t('core.editor.failedEditFallbackTitle',{date})};
      });
      note.remove();untitled.remove();
      return results;
     },{lookup,noteSource});
     assert.equal(proof.length,5);
     for(const row of proof){
      assert.equal(row.personal,'Terug {date} <persoonlijk> · 2001-02-03',row.lang+' personal deletion preview');
      assert.equal(row.fallback,row.expected,row.lang+' fallback deletion preview');
     }
    }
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
assert.equal(results.length,6);
console.log(JSON.stringify({scope:'Isolated synthetic personal data and explicit key bindings; not a full app flow',builtExplicitRuntime:requireExplicit,results},null,2));
