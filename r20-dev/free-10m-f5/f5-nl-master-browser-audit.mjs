// Read-only audit of static generated markup in an isolated Chromium page.
// Run after the existing F5 asset build: node r20-dev/free-10m-f5/f5-nl-master-browser-audit.mjs [--strict]
// No production instrumentation, no accounts, no app backend or personal data.
// Dynamic app scenarios are NOT exercised: other scripts and all network requests are blocked.
// Independent source inventory of literal dynamic text sinks supplements the strict static gate.
// This first inventory covers only /mijn-leven and /present, not onboarding or video-quality modules.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {referencePages,guestPages} from './generated/public-template-map.mjs';
const root=new URL('../free-10m-delivery/public/',import.meta.url);
// Deliberately narrow candidate detection; not a JavaScript parser or full coverage proof.
// Inspect the actual generated code, not the historical source replacement anchors.
// Validated generated early-start fallback is an explicit position, not an
// independent text source. Check the same element, attribute, key and Dutch
// master bytes before classifying it. Do not waive unrelated literals nearby.
function fallbackBindings(script,master){
 const pattern=/\(window\.TaleraI18n\?\.setTextAttribute\?window\.TaleraI18n\.setTextAttribute\((?<el>[A-Za-z_$][\w$]*),'(?<attr>aria-label|placeholder|title|alt)','(?<key>[\w.]+)'\):\(\k<el>\.setAttribute\('data-i18n-\k<attr>','\k<key>'\),\k<el>\.setAttribute\('\k<attr>',(?<value>"(?:\\.|[^"\\])*")\)\)\)/g;
 return [...script.matchAll(pattern)].map(m=>{
  const {key,attr,value}=m.groups;
  const text=JSON.parse(value),source=master[key];
  const valid=typeof source==='string'&&text===(source.trim()?source:'');
  return {start:m.index,end:m.index+m[0].length,key,attr,text,valid};
 });
}
const strictDynamicScripts=new Set(['talera-v22-home-js','talera-v7-published-js','talera-v5-pencil-script','talera-v15-appbar-script','talera-v22-present-js','talera-memory-presentation-controls-controller','talera-flow-v16','talera-v18-phases-js']);
function dynamicLiteralCandidates(script,master={}){
 const fallbacks=fallbackBindings(script,master);
 const patterns=[
  ['text assignment',/\.\s*(?:textContent|innerText|placeholder|title|alt)\s*=(?!=)\s*(['"])((?:\\.|(?!\1)[^\\\r\n])*)\1/g],
  ['attribute assignment',/\.setAttribute\(\s*(['"])(?:aria-label|placeholder|title|alt)\1\s*,\s*(['"])((?:\\.|(?!\2)[^\\\r\n])*)\2/g],
  ['dialog',/\b(?:alert|confirm|prompt)\(\s*(['"])((?:\\.|(?!\1)[^\\\r\n])*)\1/g],
  ['message',/\b(?:showError|feedback)\(\s*(['"])((?:\\.|(?!\1)[^\\\r\n])*)\1/g]
 ];
 const matches=[];
 for(const [kind,pattern] of patterns)for(const m of script.matchAll(pattern)){
  const value=m.at(-1);
  if(/\p{L}/u.test(value)){
   const start=script.lastIndexOf('\n',m.index)+1;
   const end=script.indexOf('\n',m.index+m[0].length);
   const fallback=fallbacks.find(f=>m.index>=f.start&&m.index+m[0].length<=f.end);
   matches.push({kind,text:value,line:script.slice(0,m.index).split('\n').length,statement:script.slice(start,end<0?undefined:end).trim().slice(0,600),classification:fallback?(fallback.valid?'bound-master-fallback':'invalid-master-fallback'):'review',...(fallback?{key:fallback.key}:{})});
  }
 }
 return matches.sort((a,b)=>a.line-b.line);
}
const probe=dynamicLiteralCandidates("element.textContent='Een volledig nieuwe melding';\ninput.setAttribute('aria-label','Nieuw toegankelijk label');\nshowError('Onbekende nieuwe fout');\nconfirm('Nieuwe bevestiging');\nelement.textContent=api.t('common.back');");
assert.deepEqual(probe.map(x=>x.kind),['text assignment','attribute assignment','message','dialog'],'DYNAMIC_LITERAL_NEGATIVE_CONTROL_FAILED');
const bindingProbe="(window.TaleraI18n?.setTextAttribute?window.TaleraI18n.setTextAttribute(el,'title','test.key'):(el.setAttribute('data-i18n-title','test.key'),el.setAttribute('title',\"Voorbeeld\")));\nel.title='Nieuwe tekst';";
assert.deepEqual(dynamicLiteralCandidates(bindingProbe,{'test.key':'Voorbeeld'}).map(x=>x.classification),['bound-master-fallback','review'],'FALLBACK_CLASSIFICATION');
assert.equal(dynamicLiteralCandidates(bindingProbe,{'test.key':'Gewijzigd'})[0].classification,'invalid-master-fallback');
assert.equal(dynamicLiteralCandidates(bindingProbe,{})[0].classification,'invalid-master-fallback');
assert.equal(fallbackBindings(bindingProbe.replace('"Voorbeeld"','""'),{'test.key':'   '})[0].valid,true);
// Check explicit literal key references independently of the visible DOM.
// Dynamic expressions and indirect calls are outside this narrow check.
function explicitKeyReferences(script,master){
 const pattern=/\bwindow\.TaleraI18n(?:\?\.|\.)t\(\s*(['"])([\w.]+)\1/g;
 return [...script.matchAll(pattern)].map(m=>({key:m[2],known:Object.hasOwn(master,m[2]),line:script.slice(0,m.index).split('\n').length}));
}
assert.deepEqual(explicitKeyReferences("window.TaleraI18n.t('known.key');\nwindow.TaleraI18n?.t('new.unknown.key');\nwindow.TaleraI18n.t(variable)",{'known.key':''}).map(x=>[x.key,x.known]),[['known.key',true],['new.unknown.key',false]],'EXPLICIT_KEY_NEGATIVE_CONTROL_FAILED');
const results=[];
const browser=await chromium.launch({headless:true,...(process.env.TALERA_AUDIT_CHROMIUM?{executablePath:process.env.TALERA_AUDIT_CHROMIUM}:{})});
try{
 for(const [variant,pages] of [['reference',referencePages],['guest',guestPages]]){
  for(const route of ['/mijn-leven','/present','/tell']){
   const source=readFileSync(new URL(pages[route].slice(1),root),'utf8');
   const engine=/<script id="talera-v23-i18n">([\s\S]*?)<\/script>/.exec(source)?.[1];
   assert.ok(engine,'LEGACY_AUDIT_ENGINE_MISSING '+route);
   assert.doesNotMatch(engine,/\b(?:sourceToKey|lookup|translateDate)\s*(?:\(|\.|=)/,'LEGACY_RECOGNITION_PRESENT '+route);
   const packMatch=/^const PACKS=(.+);$/m.exec(engine);
   assert.ok(packMatch,'AUDIT_COMPILED_PACKS_MISSING '+route);
   const master=JSON.parse(packMatch[1]).nl;
   assert.ok(master&&typeof master==='object','AUDIT_DUTCH_PACK_MISSING '+route);
   const masterKeys=Object.keys(master);
   const dynamicInventory=[],invalidFallbacks=[],explicitReferences=[];
   if(route!=='/tell'){
    for(const [scriptIndex,match] of [...source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)].entries()){
     const [,attrs,body]=match;
     if(/\bsrc\s*=|talera-v23-i18n|onboarding|video-quality/i.test(attrs)||/\btaleraVideoQualitySection\b|\btaleraOnboarding\b/.test(body))continue;
     const scriptId=/\bid\s*=\s*['"]([^'"]+)['"]/i.exec(attrs)?.[1]??null;
     for(const reference of explicitKeyReferences(body,master))explicitReferences.push({scriptIndex,scriptId,...reference});
     for(const binding of fallbackBindings(body,master))if(!binding.valid)invalidFallbacks.push({scriptIndex,scriptId,...binding});
     for(const candidate of dynamicLiteralCandidates(body,master))dynamicInventory.push({scriptIndex,scriptId,...candidate});
    }
   }
   const html=source.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,'').replace(/<link\b[^>]*>/gi,'');
   const page=await browser.newPage({locale:'nl-NL'});
   try{
    await page.route('**/*',r=>r.abort());
    await page.setContent(html,{waitUntil:'domcontentloaded'});
    await page.addScriptTag({content:engine});
    const scan=()=>page.evaluate(masterKeys=>{
     const knownKeys=new Set(masterKeys);
     const api=window.TaleraI18n;
     api.setLanguage('nl');
     const bindings=[];
     for(const el of document.querySelectorAll('[data-i18n],[data-i18n-aria-label],[data-i18n-placeholder],[data-i18n-title],[data-i18n-alt]')){
      for(const attr of el.attributes){
       if(attr.name==='data-i18n'||attr.name.startsWith('data-i18n-')){
        bindings.push({key:attr.value,attribute:attr.name,known:knownKeys.has(attr.value)});
       }
      }
     }
     // Inspect literal text independently of the runtime and of known Dutch words.
     const unbound=[],ignored=[];
     const locate=el=>{const parts=[];while(el&&el!==document.body){parts.unshift(el.id?'#'+el.id:el.tagName.toLowerCase()+':nth-child('+([...el.parentElement.children].indexOf(el)+1)+')');if(el.id)break;el=el.parentElement}return parts.join(' > ')};
     const inspect=(el,kind,value,key)=>{
      const text=value.trim();
      if(!/\p{L}/u.test(text))return;
      if(text==='TALERA'&&kind==='text'){ignored.push({location:locate(el),kind,text,reason:'brand'});return}
      if(!key)unbound.push({location:locate(el),kind,text});
     };
     const excluded=el=>el.closest('script,style,svg,noscript,template');
     const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
     for(let node;node=walker.nextNode();){
      const el=node.parentElement;
      if(!el||excluded(el))continue;
      inspect(el,'text',node.nodeValue,el.getAttribute('data-i18n'));
     }
     for(const el of document.body.querySelectorAll('[aria-label],[placeholder],[title],[alt]')){
      if(excluded(el))continue;
      for(const kind of ['aria-label','placeholder','title','alt']){
       if(el.hasAttribute(kind))inspect(el,kind,el.getAttribute(kind),el.getAttribute('data-i18n-'+kind));
      }
     }
     const byKey=new Map();
     for(const binding of bindings){const list=byKey.get(binding.key)||[];list.push(binding);byKey.set(binding.key,list)}
     return {count:bindings.length,unknown:bindings.filter(b=>!b.known),unbound,ignored,duplicateKeys:[...byKey].filter(([,list])=>list.length>1).map(([key,list])=>({key,count:list.length}))};
    },masterKeys);
    const inventory=await scan();
    // Negative control: verify the same audit detects new literal text, an
    // unregistered code and a duplicate code without changing real app files.
    await page.evaluate(()=>{
     const fixture=document.createElement('section');
     fixture.id='talera-audit-negative-control';
     fixture.innerHTML='<button id="audit-new-literal">Nieuwe nog niet geregistreerde functie</button><input id="audit-new-attribute" placeholder="Onbekend nieuw invoerveld"><button id="audit-unknown-code" data-i18n="audit.fixture.unregistered">Onbekende locatie</button><button data-i18n="common.back">Terug</button><button data-i18n="common.back">Terug</button>';
     document.body.append(fixture);
    });
    try{
     const fault=await scan();
     assert.ok(fault.unbound.some(x=>x.location==='#audit-new-literal'&&x.kind==='text'),'AUDIT_MISSED_NEW_LITERAL '+route);
     assert.ok(fault.unbound.some(x=>x.location==='#audit-new-attribute'&&x.kind==='placeholder'),'AUDIT_MISSED_NEW_ATTRIBUTE '+route);
     assert.ok(fault.unknown.some(x=>x.key==='audit.fixture.unregistered'),'AUDIT_MISSED_UNKNOWN_KEY '+route);
     assert.ok(fault.duplicateKeys.some(x=>x.key==='common.back'),'AUDIT_MISSED_DUPLICATE_KEY '+route);
    }finally{await page.evaluate(()=>document.getElementById('talera-audit-negative-control').remove())}
    let storyGripProbe=null;
    if(route==='/present'&&variant==='reference'){
     const gripScript=/<script id="talera-f5-story-grip-script">([\s\S]*?)<\/script>/.exec(source)?.[1];
     assert.ok(gripScript,'AUDIT_STORY_GRIP_SCRIPT_MISSING');
     await page.addScriptTag({content:gripScript});
     storyGripProbe=await page.evaluate(()=>{
      const api=window.TaleraI18n,grip=document.getElementById('talera-f5-story-grip');
      if(!grip)return {present:false,results:[]};
      return {present:true,key:grip.getAttribute('data-i18n-aria-label'),results:api.supported.map(lang=>{
       api.setLanguage(lang);
       return {lang,actual:grip.getAttribute('aria-label'),expected:api.t('core.present.storyGripAria')};
      })};
     });
     assert.equal(storyGripProbe.present,true,'AUDIT_STORY_GRIP_NOT_CREATED');
     assert.equal(storyGripProbe.key,'core.present.storyGripAria','AUDIT_STORY_GRIP_UNBOUND');
     assert.equal(storyGripProbe.results.length,5,'AUDIT_STORY_GRIP_LANGUAGE_COUNT');
     for(const row of storyGripProbe.results)assert.equal(row.actual,row.expected,'AUDIT_STORY_GRIP_LANGUAGE '+row.lang);
    }
    results.push({route,variant,...inventory,negativeControlPassed:true,dynamicSourceInventory:route==='/tell'?null:dynamicInventory,invalidFallbacks,explicitReferenceCount:explicitReferences.length,unknownExplicitReferences:explicitReferences.filter(x=>!x.known),strictUnknownExplicitReferences:explicitReferences.filter(x=>!x.known&&strictDynamicScripts.has(x.scriptId)),strictDynamicFindings:dynamicInventory.filter(x=>strictDynamicScripts.has(x.scriptId)&&x.classification!=='bound-master-fallback'),storyGripProbe});
   }finally{await page.close()}
  }
 }
}finally{await browser.close()}
console.log(JSON.stringify({scope:'Strict static DOM and compiled Dutch key membership; supplementary literal dynamic source candidates for /mijn-leven and /present only; no dynamic app scenario coverage',dynamicSourceNegativeControlPassed:true,dynamicCandidatesAreUnreviewed:true,results},null,2));
if(process.argv.includes('--strict')&&results.some(row=>row.unknown.length||row.unbound.length||row.duplicateKeys.length||row.invalidFallbacks.length||row.strictDynamicFindings.length||row.strictUnknownExplicitReferences.length))process.exitCode=1;
