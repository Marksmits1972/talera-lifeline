// Isolated acceptance probe on the GENERATED runtime: no account or personal data.
// Change one Dutch catalog key per pair, prove the other key and personal text stay unchanged.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {languageCatalog} from './f5-language-catalog.mjs';
import {referencePages,guestPages} from './generated/public-template-map.mjs';
const groups=[["common.back","present.back"],["common.language","more.settings.language"],["tell.backMemories","tell.backToMemories"],["tell.write","writer.title"],["tell.pause","present.pause"],["tell.tellPlaceholder","writer.prompt"],["tell.recorded","tell.voiceSaved"],["present.managePhotos","present.photoManage"],["present.photoLoading","present.photoReady"],["tag.selected","tag.favoritesHeading"],["tag.name.family","topic.family"],["tag.name.friends","topic.friends"],["tag.name.specialMoments","topic.special"],["social.comment.placeholder","more.messages.write"],["core.home.mineNavText","home.myLife"],["core.home.desktopPresentationLink","core.present.presentationTab"],["core.tell.storageRetryButton","core.tell.storageVoiceRetryButton"],["core.tell.photoText.inputAria","core.tell.photoText.label"],["core.topicSearch.choose","core.topicSearch.chooseStatus"],["core.topicSearch.zero","core.topicSearch.emptyPresentation"],["core.home.cardViewAria","home.viewMemory"],["core.home.deleteMemoryAria","present.deleteMemory"],["core.home.deleteMemoryTitle","present.deleteMemory"],["core.home.deleteDialogAria","present.deleteMemory"],["core.home.activeEditTitle","tell.editMemory"],["core.present.flowHomeAria","present.backLife"],["core.present.flowBackAria","present.backLife"],["core.present.articleEditTitle","tell.editMemory"],["core.present.articleEditAria","present.editMemory"],["core.present.overlayEditAria","tell.editMemory"],["core.present.activeEditTitle","tell.editMemory"],["core.editor.deleteUnavailable","core.editor.deleteFailure"]];
const root=new URL('../free-10m-delivery/public/',import.meta.url);
const browser=await chromium.launch({headless:true});
const results=[];
try{
 for(const [variant,pages] of [['reference',referencePages],['guest',guestPages]]){
  for(const route of ['/mijn-leven','/present','/tell']){
   const source=readFileSync(new URL(pages[route].slice(1),root),'utf8');
   // Inventory actual generated markup independently of the synthetic pair probes.
   // Scripts/styles are removed before parsing; no app scripts or network execute.
   const inventoryPage=await browser.newPage({locale:'nl-NL'});
   try{
    await inventoryPage.route('**/*',r=>r.abort());
    const markup=source.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,'').replace(/<script\b[^>]*\/>/gi,'');
    await inventoryPage.setContent(markup);
    const inventory=await inventoryPage.evaluate(()=>{
     const result={bound:[],unbound:[]};
     const attrs=['aria-label','placeholder','title','alt'];
     const path=el=>{const parts=[];while(el&&el!==document.body){parts.unshift(el.id?'#'+el.id:el.localName+':nth-child('+([...el.parentElement?.children||[]].indexOf(el)+1)+')');if(el.id)break;el=el.parentElement}return parts.join(' > ')};
     for(const el of document.body.querySelectorAll('*')){
      if(el.closest('script,style,svg,template,noscript,[data-talera-explicit-language]'))continue;
      const direct=[...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join(' ').trim();
      const textKey=el.getAttribute('data-i18n')||el.getAttribute('data-talera-text');
      if(textKey)result.bound.push({location:path(el),kind:'text',key:textKey});
      else if(/[A-Za-zÀ-ÿ]{2}/.test(direct))result.unbound.push({location:path(el),kind:'text',text:direct.slice(0,200)});
      for(const attr of attrs){
       const value=el.getAttribute(attr),key=el.getAttribute('data-i18n-'+attr)||el.getAttribute('data-talera-'+attr);
       if(key)result.bound.push({location:path(el),kind:attr,key});
       else if(value&&/[A-Za-zÀ-ÿ]{2}/.test(value))result.unbound.push({location:path(el),kind:attr,text:value.slice(0,200)});
      }
     }
     return result;
    });
    const unknown=inventory.bound.filter(row=>!Object.hasOwn(languageCatalog.nl,row.key));
    console.log('TALERA_NL_GENERATED_MARKUP_INVENTORY',JSON.stringify({route,variant,bound:inventory.bound.length,unknown,unbound:inventory.unbound}));
    assert.equal(unknown.length,0,'UNKNOWN_EXPLICIT_MARKUP_KEY '+route+' '+variant);
   }finally{await inventoryPage.close()}
   const engine=/<script id="talera-v23-i18n">([\s\S]*?)<\/script>/.exec(source)?.[1];
   assert.ok(engine,'POSITION_ENGINE_MISSING '+route);
   assert.doesNotMatch(engine,/\b(?:sourceToKey|lookup|translateDate)\s*(?:\(|\.|=)/);
   const lines=engine.split('\n'),i=lines.findIndex(line=>line.startsWith('const PACKS='));
   assert.ok(i>=0,'POSITION_PACKS_MISSING');
   const packs=JSON.parse(lines[i].slice('const PACKS='.length).replace(/;$/,''));
   const expected=[];
   for(const [index,[a,b]] of groups.entries()){
    assert.equal(packs.nl[a],languageCatalog.nl[a],a);
    assert.equal(packs.nl[b],languageCatalog.nl[b],b);
    assert.equal(packs.nl[a],packs.nl[b],'PAIR_SOURCE_MISMATCH '+a);
    const original=packs.nl[a],marker='AUDIT-NL-'+index;
    packs.nl[a]=marker;
    expected.push({a,b,original,marker});
   }
   lines[i]='const PACKS='+JSON.stringify(packs).replace(/</g,'\\u003c')+';';
   const page=await browser.newPage({locale:'nl-NL'});
   try{
    await page.route('**/*',r=>r.abort());
    await page.setContent('<main id="probe"></main>');
    await page.evaluate(rows=>{
     const root=document.getElementById('probe');
     for(const [i,row] of rows.entries()){
      for(const [suffix,key] of [['a',row.a],['b',row.b]]){
       const el=document.createElement('button');el.id='p'+i+suffix;
       el.setAttribute('data-i18n',key);el.textContent=row.original;root.append(el);
      }
      const personal=document.createElement('p');personal.id='p'+i+'u';personal.textContent=row.original;root.append(personal);
      const dynamic=document.createElement('p');dynamic.id='p'+i+'d';root.append(dynamic);
      const attr=document.createElement('input');attr.id='p'+i+'r';root.append(attr);
     }
    },expected);
    await page.addScriptTag({content:lines.join('\n')});
    const actual=await page.evaluate(rows=>{
     const api=window.TaleraI18n,el=id=>document.getElementById(id);
     for(const [i,row] of rows.entries()){
      api.setText(el('p'+i+'d'),row.a);
      api.setTextAttribute(el('p'+i+'r'),'aria-label',row.b);
     }
     api.setLanguage('nl');
     return rows.map((row,i)=>({a:el('p'+i+'a').textContent,b:el('p'+i+'b').textContent,u:el('p'+i+'u').textContent,d:el('p'+i+'d').textContent,r:el('p'+i+'r').getAttribute('aria-label')}));
    },expected);
    for(const [i,row] of expected.entries())assert.deepEqual(actual[i],{a:row.marker,b:row.original,u:row.original,d:row.marker,r:row.original},route+' '+variant+' '+row.a);
    results.push({route,variant,pairs:expected.length,passed:true});
   }finally{await page.close()}
  }
 }
}finally{await browser.close()}
assert.equal(results.length,6);
console.log(JSON.stringify({scope:'Isolated paired positions on actual generated runtime, not full dynamic app flows',pairTests:results.reduce((n,r)=>n+r.pairs,0),results},null,2));
