// Read-only audit of static generated markup in an isolated Chromium page.
// Run after the existing F5 asset build: node r20-dev/free-10m-f5/f5-nl-master-browser-audit.mjs [--strict]
// No production instrumentation, no accounts, no app backend or personal data.
// Dynamic app scenarios are NOT exercised: other scripts and all network requests are blocked.
// Independent source inventory of literal dynamic text sinks supplements the strict static gate.
// This first inventory covers only /mijn-leven and /present, not onboarding or video-quality modules.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {referencePages,guestPages,verifiedPublicScripts} from './generated/public-template-map.mjs';
import {languageCatalog} from './f5-language-catalog.mjs';
import {cancelDepartingInboxReads} from './f5-account-switch-guard.mjs';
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
 const pattern=/\bwindow\.TaleraI18n(?:\?\.|\.)t\(\s*(['"])([\w.]+)\1\s*(?=[,)])/g;
 return [...script.matchAll(pattern)].map(m=>({key:m[2],known:Object.hasOwn(master,m[2]),line:script.slice(0,m.index).split('\n').length}));
}
assert.deepEqual(explicitKeyReferences("window.TaleraI18n.t('known.key');\nwindow.TaleraI18n?.t('new.unknown.key');\nwindow.TaleraI18n.t(variable)",{'known.key':''}).map(x=>[x.key,x.known]),[['known.key',true],['new.unknown.key',false]],'EXPLICIT_KEY_NEGATIVE_CONTROL_FAILED');
// Inspect only the approved separately identifiable fragments of the generated
// menu and sharing code. Never scan or alter the embedded onboarding or dirty
// video-quality implementation. Fail closed if a protected boundary drifts.
function exactFragment(shipped,fragment,name){
 assert.equal(shipped.split(fragment).length,2,'AUDIT_FRAGMENT_SOURCE_DRIFT '+name);
 return fragment;
}
function fragmentKeyReferences(body,{namespace,alias,mapName},master){
 const keys=new Set();
 const pattern=new RegExp("(['\"])((?:"+namespace+")\\.[\\w.]+)\\1","g");
 for(const m of body.matchAll(pattern))keys.add(m[2]);
 const unknownAliases=[];
 if(alias){
  let map=null;
  if(mapName){
   const match=new RegExp("\\b"+mapName+"=Object\\.freeze\\(\\{([^}]+)\\}\\)").exec(body);
   assert.ok(match,'AUDIT_ALIAS_MAP_MISSING '+mapName);
   map=Object.fromEntries([...match[1].matchAll(/([\w]+):(['"])([\w.]+)\2/g)].map(m=>[m[1],m[3]]));
  }
  for(const m of body.matchAll(new RegExp("\\b"+alias+"\\(\\s*(['\"])([\\w]+)\\1","g"))){
   if(map&&!Object.hasOwn(map,m[2]))unknownAliases.push(m[2]);
   else keys.add(map?map[m[2]]:namespace+'.'+m[2]);
  }
 }
 return {keys:[...keys].sort(),unknown:[...keys].filter(k=>!Object.hasOwn(master,k)),unknownAliases};
}
const aliasFixture="const testMap=Object.freeze({ok:'menu.people.title'});tr('ok');tr('missing');t('menu.people.unregistered');";
assert.deepEqual(fragmentKeyReferences(aliasFixture,{namespace:'menu.people',alias:'tr',mapName:'testMap'},{'menu.people.title':''}).unknownAliases,['missing']);
assert.deepEqual(fragmentKeyReferences(aliasFixture,{namespace:'menu.people',alias:'tr',mapName:'testMap'},{'menu.people.title':''}).unknown,['menu.people.unregistered']);
assert.deepEqual(fragmentKeyReferences("it('fresh')",{namespace:'menu.internal',alias:'it'},{}).unknown,['menu.internal.fresh']);
const generatedScript=route=>{
 const target=verifiedPublicScripts[route];
 assert.ok(target,'AUDIT_GENERATED_SCRIPT_MISSING '+route);
 return readFileSync(new URL(target.slice(1),root),'utf8');
};
const externalInventory=[];
for(const [file,route,config,adapt] of [
 ['f5-my-people-view.js','/__clean/menu-integration.mjs',{namespace:'menu.people',alias:'tr',mapName:'peopleKeys'},x=>x],
 ['f5-internal-inbox-view.js','/__clean/menu-integration.mjs',{namespace:'menu.internal',alias:'inboxText',mapName:'inboxLabels'},cancelDepartingInboxReads],
 ['f5-internal-send-view.js','/__clean/ui-integration.mjs',{namespace:'menu.internal',alias:'it'},x=>x]
]){
 const fragment=adapt(readFileSync(new URL(file,import.meta.url),'utf8'));
 const actual=exactFragment(generatedScript(route),fragment,file);
 const refs=fragmentKeyReferences(actual,config,languageCatalog.nl);
 externalInventory.push({file,route,keys:refs.keys.length,unknown:refs.unknown,unknownAliases:refs.unknownAliases,literalCandidates:dynamicLiteralCandidates(actual,languageCatalog.nl)});
}
const tvBody=readFileSync(new URL('__talera_free/f5tv/f5-tv-ui.mjs',root),'utf8');
const tvMasterSource=readFileSync(new URL('__talera_free/f5tv/f5-language-catalog.mjs',root),'utf8');
const tvPacks=JSON.parse(/^export const languageCatalog=Object\.freeze\((.+)\);$/m.exec(tvMasterSource)?.[1]||'null');
assert.ok(tvPacks?.nl,'AUDIT_TV_DUTCH_PACK_MISSING');
const tvRefs=fragmentKeyReferences(tvBody,{namespace:'tv'},tvPacks.nl);
externalInventory.push({file:'f5-tv-ui.mjs',keys:tvRefs.keys.length,unknown:tvRefs.unknown,unknownAliases:tvRefs.unknownAliases,literalCandidates:dynamicLiteralCandidates(tvBody,tvPacks.nl)});
// Check composed key names in the existing characteristic selector, including
// the conditional singular/plural branch. No source-text recognition.
function topicReferences(body,master){
 const keys=new Set(),unresolved=[];
 for(const m of body.matchAll(/\btranslate\(([^,\n)]*)/g)){
  const args=[...m[1].matchAll(/(['"])([\w]+)\1/g)].map(x=>x[2]);
  if(!args.length)unresolved.push(m[1]);
  for(const name of args)keys.add('core.topicSearch.'+name);
 }
 return {keys:[...keys],unknown:[...keys].filter(k=>!Object.hasOwn(master,k)),unresolved};
}
// The original tag editor is delimited by the same two function markers as
// its approved build adapter. This does not inspect the rest of the editor,
// the onboarding code or the embedded dirty video-quality code.
function tagReferences(body,master){
 const keys=new Set([...body.matchAll(/(['"])((?:core\.tell\.memoryFirst|tag)\.[\w.]+)\1/g)].map(m=>m[2]).filter(k=>!k.endsWith('.')));
 const suffixes=/\bconst KEYS=\[([^\]]*)\]/.exec(body);
 const canon=/\bconst CANONICAL=\[([^\]]*)\]/.exec(body);
 assert.ok(suffixes&&canon,'AUDIT_TAG_CANONICAL_MAP_MISSING');
 const names=[...suffixes[1].matchAll(/'([\w]+)'/g)].map(m=>m[1]);
 assert.equal(names.length,[...canon[1].matchAll(/'[^']+'/g)].length,'AUDIT_TAG_CANONICAL_LENGTH');
 assert.equal(new Set(names).size,names.length,'AUDIT_TAG_CANONICAL_DUPLICATE');
 for(const name of names)keys.add('tag.name.'+name);
 return {keys:[...keys],unknown:[...keys].filter(k=>!Object.hasOwn(master,k))};
}
assert.deepEqual(explicitKeyReferences("window.TaleraI18n.t('core.topicSearch.'+name)",{}),[],'PREFIX_IS_NOT_COMPLETE_KEY');
assert.deepEqual(topicReferences("translate(count===0?'zero':count===1?'one':'newMissing',{count})",{'core.topicSearch.zero':'','core.topicSearch.one':''}).unknown,['core.topicSearch.newMissing']);
assert.deepEqual(tagReferences("const CANONICAL=['A'];const KEYS=['missing'];set(el,'tag.newMissing')",{}).unknown,['tag.newMissing','tag.name.missing']);
// Deliberately bounded checks of the active editor entry and story action
// helpers. The adjacent media-quality code is not inspected.
// Read a single call's argument expressions, keeping commas inside brackets
// and strings intact. Unsupported expressions remain findings, not waivers.
function callArguments(source,start){
 const args=[];let from=start,depth=0,quote='',escaped=false;
 for(let i=start;i<source.length;i++){
  const c=source[i];
  if(quote){
   if(escaped){escaped=false;continue}
   if(c==='\\'){escaped=true;continue}
   if(c===quote)quote='';
   continue;
  }
  if(c==='"'||c==="'"||c.charCodeAt(0)===96){quote=c;continue}
  if(c==='('||c==='['||c==='{')depth++;
  else if(c===')'||c===']'||c==='}'){
   if(!depth&&c===')'){args.push(source.slice(from,i).trim());return args}
   depth--;
  }else if(c===','&&!depth){args.push(source.slice(from,i).trim());from=i+1}
 }
 throw Error('AUDIT_CALL_ARGUMENT_BOUNDARY');
}
function editorActionReferences(body,master){
 const keys=new Set(),unresolved=[];
 const prefix='core.tell.memoryFirst.';
 const add=expr=>{
  const options=[...expr.matchAll(/(['"])([\w.]+)\1/g)].map(m=>m[2]);
  if(!options.length)unresolved.push(expr);
  for(const key of options)keys.add(key.startsWith(prefix)?key:prefix+key);
 };
 for(const m of body.matchAll(/\btr\(/g))add(callArguments(body,m.index+m[0].length)[1]||'');
 for(const m of body.matchAll(/\bwindow\.TaleraI18n\.(setTextAttribute|setText)\(/g)){
  const args=callArguments(body,m.index+m[0].length);
  const expr=args[m[1]==='setTextAttribute'?2:1]||'';
  if(expr==="'core.tell.memoryFirst.'+key"){
   // Verified forwarding helper: each call to tr() is scanned above.
   continue;
  }
  if(expr.includes("'core.tell.memoryFirst.'+"))add(expr.replace("'core.tell.memoryFirst.'+",''));
  else if(/^(['"])core\.tell\.memoryFirst\.[\w.]+\1$/.test(expr))add(expr);
  else unresolved.push(expr);
 }
 return {keys:[...keys],unknown:[...keys].filter(k=>!Object.hasOwn(master,k)),unresolved};
}
function activeEditorFragments(source){
 const marker='function startView(){main.innerHTML=';
 assert.equal(source.split(marker).length,2,'AUDIT_ACTIVE_START_DRIFT');
 const from=source.indexOf(marker)+marker.length;
 const match=/^"(?:\\.|[^"\\])*"/.exec(source.slice(from));
 assert.ok(match,'AUDIT_START_MARKUP_LITERAL_MISSING');
 const startMarkup=JSON.parse(match[0]);
 assert.ok(startMarkup.includes('class="talera-memory-start"'),'AUDIT_START_MARKUP_WRONG');
 const after=source.slice(from+match[0].length,from+match[0].length+300);
 assert.ok(after.startsWith(';taleraMemoryTranslate(main);'),'AUDIT_START_TRANSLATION_MISSING');
 const begin='function taleraMemoryRefresh(g){',end='taleraMemoryDockListen();taleraMemoryDockSync();';
 assert.equal(source.split(begin).length,2,'AUDIT_ACTIVE_EDITOR_START_DRIFT');
 const a=source.indexOf(begin),b=source.indexOf(end,a);
 assert.ok(b>a,'AUDIT_ACTIVE_EDITOR_END_DRIFT');
 const body=source.slice(a,b+end.length);
 const hero=/hero\.innerHTML='([^'\r\n]*)'/.exec(body);
 assert.ok(hero,'AUDIT_HERO_MARKUP_MISSING');
 return {body,templates:[{name:'memory-entry',markup:startMarkup},{name:'memory-hero',markup:hero[1]}]};
}
assert.deepEqual(callArguments("fn(a,hasVoice?'one':g.text?.trim()?'two':'three',{n:1,m:2});",3),['a',"hasVoice?'one':g.text?.trim()?'two':'three'",'{n:1,m:2}']);
assert.deepEqual(editorActionReferences("tr(write,g.text?.trim()?'written':'newMissing');",{'core.tell.memoryFirst.written':''}).unknown,['core.tell.memoryFirst.newMissing']);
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
   const dynamicInventory=[],invalidFallbacks=[],explicitReferences=[],boundedInventories=[];
   let editorTemplates=[];
   if(route==='/tell'){
    const begin='function setupV20Tags(g,details){',end='}function setupV10(';
    assert.equal(source.split(begin).length,2,'AUDIT_TAG_START_DRIFT '+variant);
    const start=source.indexOf(begin),finish=source.indexOf(end,start);
    assert.ok(finish>start,'AUDIT_TAG_END_DRIFT '+variant);
    const body=source.slice(start,finish+1),refs=tagReferences(body,master);
    boundedInventories.push({name:'tag-editor',keys:refs.keys.length,unknown:refs.unknown,unresolved:[],literalCandidates:dynamicLiteralCandidates(body,master)});
    const active=activeEditorFragments(source),actions=editorActionReferences(active.body,master);
    editorTemplates=active.templates;
    boundedInventories.push({name:'active-memory-editor-actions',keys:actions.keys.length,unknown:actions.unknown,unresolved:actions.unresolved,literalCandidates:dynamicLiteralCandidates(active.body,master)});
   }
   if(route!=='/tell'){
    for(const [scriptIndex,match] of [...source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)].entries()){
     const [,attrs,body]=match;
     if(/\bsrc\s*=|talera-v23-i18n|onboarding|video-quality/i.test(attrs)||/\btaleraVideoQualitySection\b|\btaleraOnboarding\b/.test(body))continue;
     const scriptId=/\bid\s*=\s*['"]([^'"]+)['"]/i.exec(attrs)?.[1]??null;
     if(scriptId==='talera-characteristic-search-script'){
      const refs=topicReferences(body,master);
      boundedInventories.push({name:'characteristic-search',keys:refs.keys.length,unknown:refs.unknown,unresolved:refs.unresolved,literalCandidates:dynamicLiteralCandidates(body,master)});
     }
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
    if(editorTemplates.length){
     // Parse the exact generated dynamic templates without running handlers or
     // inserting anything into the live app. An independent literal scan
     // detects previously unknown UI copy, including accessibility attributes.
     const checked=await page.evaluate(({templates,masterKeys})=>{
      const known=new Set(masterKeys),results=[];
      for(const {name,markup} of templates){
       const template=document.createElement('template');template.innerHTML=markup;
       const unknown=[],literalCandidates=[],keys=[];
       for(const el of template.content.querySelectorAll('*')){
        const suffix=el.getAttribute('data-memory-text');
        if(suffix!==null){
         const key='core.tell.memoryFirst.'+suffix;keys.push(key);
         if(!known.has(key))unknown.push(key);
        }
        for(const node of el.childNodes)if(node.nodeType===3&&/\p{L}/u.test(node.nodeValue)&&suffix===null)literalCandidates.push({kind:'text',text:node.nodeValue.trim()});
        for(const attr of ['aria-label','placeholder','title','alt']){
         const value=el.getAttribute(attr);if(value&&/\p{L}/u.test(value)&&!el.hasAttribute('data-i18n-'+attr))literalCandidates.push({kind:attr,text:value});
        }
       }
       results.push({name,keys:keys.length,unknown,unresolved:keys.filter((k,i)=>keys.indexOf(k)!==i),literalCandidates});
      }
      return results;
     },{templates:[...editorTemplates,{name:'negative-control',markup:'<button data-memory-text="unregisteredProbe"></button><label>Nieuwe onbekende tekst</label><input placeholder="Nieuwe invoertekst">'}],masterKeys});
     const probe=checked.pop();
     assert.deepEqual(probe.unknown,['core.tell.memoryFirst.unregisteredProbe'],'EDITOR_TEMPLATE_UNKNOWN_PROBE');
     assert.equal(probe.literalCandidates.length,2,'EDITOR_TEMPLATE_LITERAL_PROBE');
     boundedInventories.push(...checked);
    }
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
    results.push({route,variant,...inventory,negativeControlPassed:true,dynamicSourceInventory:route==='/tell'?null:dynamicInventory,invalidFallbacks,boundedInventories,explicitReferenceCount:explicitReferences.length,unknownExplicitReferences:explicitReferences.filter(x=>!x.known),strictUnknownExplicitReferences:explicitReferences.filter(x=>!x.known&&strictDynamicScripts.has(x.scriptId)),strictDynamicFindings:dynamicInventory.filter(x=>strictDynamicScripts.has(x.scriptId)&&x.classification!=='bound-master-fallback'),storyGripProbe});
   }finally{await page.close()}
  }
 }
}finally{await browser.close()}
console.log(JSON.stringify({scope:'Strict static DOM and compiled Dutch key membership; supplementary literal dynamic source candidates for /mijn-leven and /present only; no dynamic app scenario coverage',dynamicSourceNegativeControlPassed:true,dynamicCandidatesAreUnreviewed:true,externalInventory,results},null,2));
if(process.argv.includes('--strict')&&(externalInventory.some(row=>row.unknown.length||row.unknownAliases.length||row.literalCandidates.some(x=>!(row.file==='f5-tv-ui.mjs'&&x.text==='TALERA'&&x.statement.includes("frame.title='TALERA'"))))||results.some(row=>row.unknown.length||row.unbound.length||row.duplicateKeys.length||row.invalidFallbacks.length||row.strictDynamicFindings.length||row.unknownExplicitReferences.length||row.boundedInventories.some(x=>x.unknown.length||x.unresolved.length||x.literalCandidates.length))))process.exitCode=1;
