import {translate} from './f5-language.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {simplifyTellMemoryEditor} from './f5-editor-clean-layout.mjs';

// Source-contract fixture from the observed original editor anchors (not a
// separate app). Executes the patched widget and toolbar on a DOM test-double.
const source=`<html><head></head><body><script>
function setupV20Tags(g,details){
 const clean=a=>{const seen=new Set();return a.map(x=>String(x).trim()).filter(x=>{const k=x.toLowerCase();if(!x||seen.has(k))return false;seen.add(k);return true})};
 const favorites=()=>['Familie','Jeugd','Werk'];
 const display=x=>x,text=(k,v)=>v;
 g.tags=clean(g.tags).slice(0,16);
 const box=document.createElement('div');box.className='talera-tags-v20';
 box.innerHTML='<button class="talera-tags-toggle" type="button" aria-expanded="false"></button><div class="talera-tags-selected" aria-live="polite"></div><div class="talera-tags-panel" hidden><div class="talera-tags-choices" role="group"></div><div class="talera-tags-confirm"><button type="button" class="talera-tag-apply"></button><button type="button" class="talera-tag-cancel"></button></div></div>';
 details.append(box);
 const toggle=box.querySelector('.talera-tags-toggle'),chips=box.querySelector('.talera-tags-selected'),panel=box.querySelector('.talera-tags-panel'),choices=box.querySelector('.talera-tags-choices'),apply=box.querySelector('.talera-tag-apply'),cancel=box.querySelector('.talera-tag-cancel');
 let pending=new Set(),openFavorites=[];
 const id=x=>x.toLocaleLowerCase('nl');
 const close=()=>{panel.hidden=true;toggle.setAttribute('aria-expanded','false');pending.clear()};
 function paintChips(){
  chips.replaceChildren();
  for(const tag of g.tags){
   const b=document.createElement('button');b.type='button';b.className='talera-tag-badge';b.textContent=display(tag)+' ×';
   b.onclick=()=>{g.tags=g.tags.filter(x=>id(x)!==id(tag));saveDraft();paintChips()};chips.append(b);
  }
 }
 function paintChoices(){
  choices.replaceChildren();
  choices.setAttribute('aria-label',text('tag.selected','Mijn favoriete kenmerken'));
  for(const tag of openFavorites){
   const b=document.createElement('button');b.className='talera-tag-choice';b.type='button';
   const chosen=pending.has(id(tag));b.setAttribute('aria-pressed',String(chosen));b.textContent=(chosen?'✓  ':'')+display(tag);
   b.onclick=()=>{if(pending.has(id(tag)))pending.delete(id(tag));else pending.add(id(tag));paintChoices()};
   choices.append(b);
  }
 }
 function paintLabels(){
  toggle.textContent='＋ Waar gaat deze herinnering over?';
  apply.textContent=text('common.add','Toevoegen');cancel.textContent=text('common.cancel','Annuleren');
  paintChips();if(!panel.hidden)paintChoices();
 }
 toggle.onclick=()=>{if(!panel.hidden){close();return}openFavorites=favorites();pending=new Set(openFavorites.filter(x=>g.tags.some(t=>id(x)===id(t))).map(id));panel.hidden=false;toggle.setAttribute('aria-expanded','true');paintChoices()};
 apply.onclick=()=>{
  const oldOther=g.tags.filter(x=>!openFavorites.some(f=>id(f)===id(x)));
  const selected=openFavorites.filter(x=>pending.has(id(x)));
  g.tags=clean([...oldOther,...selected]).slice(0,16);
  saveDraft();close();paintLabels();
 };
 cancel.onclick=close;
 document.addEventListener('talera:languagechange',paintLabels);
 paintLabels();
}function setupV10(){}
function taleraV16InstallToolbar(g){
 const publish=document.publish;
  publish.textContent='Plaatsen';
  publish.setAttribute('aria-label','Plaatsen op tijdlijn');
}
function workView(){}
</script></body></html>`;
function fixture({tags=['Niet meer favoriet'],edit='',existing=null,language='nl'}={}){
 const node=()=>({children:[],hidden:true,attrs:{},events:{},isConnected:true,
  setAttribute(k,v){this.attrs[k]=v},replaceChildren(){this.children=[]},append(n){this.children.push(n)},
  addEventListener(k,f){this.events[k]=f},dispatchEvent(e){this.events[e.type]?.()},
  querySelectorAll(sel){return this.children.filter(x=>'.'+x.className===sel)},
  querySelector(sel){return this.parts?.[sel]}
 });
 const details=node(),publish=node(),window={TaleraI18n:{language,setText(el,key){el.textContent=translate(language,key)},setTextAttribute(el,attr,key){el.setAttribute(attr,translate(language,key))}}};
 const parts=Object.fromEntries(['.talera-tags-toggle','.talera-tags-selected','.talera-tags-panel','.talera-tags-choices'].map(x=>[x,node()]));
 const document={publish,documentElement:{lang:language},createElement(){const n=node();n.parts=parts;return n},addEventListener(){},removeEventListener(){}};
 const group={tags:[...tags],existing},saved=[];
 const html=simplifyTellMemoryEditor(source);
 const js=html.split('<script>')[1].split('</script>')[0];
 new Function('document','window','location','saveDraft','g','details',js+'\nsetupV20Tags(g,details);taleraV16InstallToolbar(g);')(document,window,{search:edit},()=>saved.push([...group.tags]),group,details);
 return {group,saved,parts,publish,html};
}
test('existing favorites and original attached non-favorites are retained; selection directly changes only the draft',()=>{
 const f=fixture();
 const toggle=f.parts['.talera-tags-toggle'],panel=f.parts['.talera-tags-panel'],choices=f.parts['.talera-tags-choices'];
 toggle.onclick();assert.equal(panel.hidden,false);assert.equal(choices.children.length,4);
 const family=choices.children[0],old=choices.children[3];
 assert.equal(old.attrs['aria-pressed'],'true');assert.equal(family.attrs['aria-pressed'],'false');
 family.onclick();assert.deepEqual(f.group.tags,['Niet meer favoriet','Familie']);assert.deepEqual(f.saved,[['Niet meer favoriet','Familie']]);
 assert.equal(family.attrs['aria-pressed'],'true');assert.strictEqual(choices.children[0],family);
 family.onclick();assert.deepEqual(f.group.tags,['Niet meer favoriet']);assert.equal(family.attrs['aria-pressed'],'false');
 toggle.onclick();assert.equal(panel.hidden,true);toggle.onclick();assert.equal(choices.children[3].attrs['aria-pressed'],'true');
 assert.doesNotMatch(f.html,/talera-tag-apply|talera-tag-cancel|talera-tags-confirm|talera-tags-own-input/);
});

test('TALERA visual hierarchy remains confined to existing work, writer and recorder controls',()=>{
 const html=simplifyTellMemoryEditor(source);
 const css=html.split('/* 28-Nov editor visual refinement only.')[1].split('/* Desktop workbench only:')[0];
 assert.match(css,/#publish\{\s*background:#071A3D!important/);
 assert.match(css,/#publish:disabled\{background:#E6EBF1!important/);
 assert.match(css,/#taleraWriterDone\{background:#071A3D!important/);
 assert.match(css,/#v30DateSave\{background:#071A3D!important/);
 assert.match(css,/#taleraV61RecStart,#taleraV61RecStop\)\{background:#071A3D!important/);
 assert.match(css,/#taleraV61RecPause\{background:#FFFFFF!important/);
 assert.match(css,/flex:1 1 0!important;min-height:0!important;overflow-y:auto!important/);
 assert.match(css,/has\(#frame > #prev\) #taleraV61RecControls\{/);
 assert.match(css,/#frame > :is\(#prev,#next\)/);
 assert.doesNotMatch(css,/header\.top|nav\.bottom|#photoStage|#timelineCanvas|#talera-clean-social|\.talera-voice-orb|onclick|addEventListener|saveDraft\(/);
});

test('existing memory Save only on exact edit route, five languages; ordinary new memory Place',()=>{
 for(const [language,label] of [['nl','Opslaan'],['en','Save'],['de','Speichern'],['fr','Enregistrer'],['es','Guardar']]){
  assert.equal(fixture({existing:'local-12345678',edit:'?edit=local-12345678',language}).publish.textContent,label);
 }
 assert.equal(fixture({existing:null,edit:'?edit=local-12345678'}).publish.textContent,'Plaatsen');
 assert.equal(fixture({existing:'local-12345678',edit:'?edit=local-other'}).publish.textContent,'Plaatsen');
 assert.equal(fixture({existing:'local-12345678',edit:''}).publish.textContent,'Plaatsen');
});
test('16-tag maximum never evicts any attached tag; removing existing selection restores capacity',()=>{
 const f=fixture({tags:Array.from({length:16},(_,i)=>'Onderwerp '+i)});
 f.parts['.talera-tags-toggle'].onclick();const choices=f.parts['.talera-tags-choices'].children;
 assert.equal(choices[0].disabled,true);choices[0].onclick();assert.equal(f.group.tags.length,16);assert.equal(f.saved.length,0);
 choices[3].onclick();assert.equal(f.group.tags.length,15);assert.equal(choices[0].disabled,false);
 choices[0].onclick();assert.equal(f.group.tags.length,16);assert.equal(f.group.tags.at(-1),'Familie');
});
test('refuse original source drift and keep layout style editor scoped',()=>{
 assert.throws(()=>simplifyTellMemoryEditor(source.replace('let pending=new Set(),openFavorites=[];','let wrong=[];')),/SOURCE_DRIFT/);
 const html=simplifyTellMemoryEditor(source);
 assert.match(html,/id="talera-editor-clean-layout-v1"/);
 assert.match(html,/body:has\(#app #main .work.talera-r16-editor\) #app>header.top>strong/);
 assert.match(html,/aria-pressed="true"/);
 assert.match(html,/grid-auto-rows:44px!important/);
 assert.match(html,/max-height:var\(--talera-tag-visible-height,88px\)!important/);
 assert.match(html,/scroll-snap-type:y mandatory!important/);
 assert.match(html,/data:image\/svg\+xml/);
 assert.match(html,/#talera-f5-edit-return-eye>svg\{position:absolute!important/);

});

test('desktop workbench, writer and recorder styling is desktop-only; location and existing save code remain untouched',()=>{
 const html=simplifyTellMemoryEditor(source),desktop=html.split('/* Desktop workbench only:')[1].split('</style>')[0];
 assert.match(desktop, /@media \(min-width: 1024px\) and \(hover: hover\) and \(pointer: fine\)/);
 assert.match(desktop,/grid-template-columns:minmax\(0,1\.2fr\) minmax\(0,1fr\)/);
 assert.match(desktop,/width:100%!important;max-width:none!important;box-sizing:border-box!important/);
 assert.match(desktop,/#taleraWriterOverlay \.talera-writer-body/);
 assert.match(desktop,/#taleraV61RecControls/);
 assert.match(desktop,/#v30DateModal:not\(\[hidden\]\) #v30DateBox/);
 assert.doesNotMatch(desktop,/talera-memory-location|talera-location-|saveDraft\(|addEventListener|onclick/);
 assert.equal(fixture({existing:'local-12345678',edit:'?edit=local-12345678'}).publish.textContent,'Opslaan');
});


// Source-contract tests: actual injected editor helper, DOM test-double only.
const dockSource=readFileSync(new URL('./f5-memory-first-editor.mjs',import.meta.url),'utf8');
const helpers=dockSource.slice(dockSource.indexOf(' function taleraMemoryDockUnwrap(work){'),dockSource.indexOf(' function taleraMemoryRefresh(g){'));
class Node {
 constructor(name,cls=''){this.name=name;this.children=[];this.parent=null;this.classes=new Set(cls.split(' ').filter(Boolean));this.classList={contains:k=>this.classes.has(k),add:k=>this.classes.add(k),remove:k=>this.classes.delete(k)};}
 get childNodes(){return this.children}get firstChild(){return this.children[0]}
 get className(){return [...this.classes].join(' ')}set className(v){this.classes=new Set(v.split(' '))}
 get previousElementSibling(){return this.parent?.children[this.parent.children.indexOf(this)-1]}
 insertBefore(n,ref){n.remove();const i=ref==null?this.children.length:this.children.indexOf(ref);assert.ok(i>=0);this.children.splice(i,0,n);n.parent=this;}
 append(n){this.insertBefore(n,null)}
 after(n){this.parent.insertBefore(n,this.parent.children[this.parent.children.indexOf(this)+1]??null)}
 remove(){if(this.parent){this.parent.children.splice(this.parent.children.indexOf(this),1);this.parent=null}}
 querySelector(sel){const direct=sel.startsWith(':scope > ');sel=sel.replace(':scope > ','');const matches=n=>sel.startsWith('#')?n.name===sel.slice(1):sel.split('.').filter(Boolean).every(k=>n.classes.has(k));for(const c of this.children){if(matches(c))return c;if(!direct){const r=c.querySelector(sel);if(r)return r}}return null}
}
function dockFixture(){
 const body=new Node('body'),main=new Node('main'),work=new Node('work','work talera-r16-editor talera-memory-first');main.append(work);body.append(main);
 const originals=[new Node('hero'),new Node('tiles'),new Node('details'),new Node('tags'),new Node('toolbar','talera-r16-toolbar'),new Node('error')];for(const x of originals)work.append(x);
 const toolbar=originals[4],button=new Node('publish');button.disabled=true;button.handler=()=>42;toolbar.append(button);
 const handlers=new Map(),frames=[];const add=(k,f)=>{assert.ok(!handlers.has(k),`duplicated listener: ${k}`);handlers.set(k,f)};
 let mobile=true;let observe;const win={addEventListener:add,visualViewport:{addEventListener:(k,f)=>add('vv:'+k,f)},matchMedia:()=>({matches:mobile})};
 const doc={body,hidden:false,createElement:n=>new Node(n),addEventListener:(k,f)=>add('doc:'+k,f)};
 const api=new Function('main','window','document','requestAnimationFrame','MutationObserver','HTMLInputElement',helpers+'\nreturn {sync:taleraMemoryDockSync,listen:taleraMemoryDockListen,schedule:taleraMemoryDockSchedule};')(main,win,doc,f=>frames.push(f),class {constructor(fn){observe=fn}observe(){}},class{});
 const flush=()=>{while(frames.length)frames.shift()()};
 return {body,main,work,originals,toolbar,button,handlers,api,flush,frames,setMobile:v=>mobile=v,mutate:()=>observe()};
}
test('one existing dock; original button ID, disabled state and handler retained; repeated resume does not remount',()=>{
 const f=dockFixture();f.api.listen();f.api.listen();f.api.sync();const content=f.work.querySelector(':scope > .talera-memory-scroll');assert.ok(content);assert.deepEqual(f.work.children,[content,f.toolbar]);assert.equal(f.work.querySelector('#publish'),f.button);assert.equal(f.button.disabled,true);assert.equal(f.button.handler(),42);
 f.handlers.get('pageshow')();f.handlers.get('focus')();f.handlers.get('vv:resize')();assert.equal(f.frames.length,1);f.flush();assert.equal(f.work.querySelector(':scope > .talera-memory-scroll'),content);assert.deepEqual(content.children,f.originals.filter(n=>n!==f.toolbar));
});
test('recording and desktop revert original direct child order, then return without cloning or enabling action',()=>{
 const f=dockFixture();f.api.listen();f.api.sync();f.body.classList.add('talera-v61-inline-recording');f.mutate();f.flush();assert.deepEqual(f.work.children,f.originals);assert.equal(f.work.querySelector('#publish'),f.button);
 f.body.classList.remove('talera-v61-inline-recording');f.mutate();f.flush();assert.equal(f.work.querySelector('#publish'),f.button);assert.equal(f.button.disabled,true);
 f.setMobile(false);f.handlers.get('resize')();f.flush();assert.deepEqual(f.work.children,f.originals);f.setMobile(true);f.handlers.get('resize')();f.flush();assert.deepEqual(f.work.children.map(x=>x.name),['div','toolbar']);assert.equal(f.work.querySelector('#publish'),f.button);
});
test('normal-flow bottom dock CSS and independent scrolling body; no changed storage action',()=>{
 const css=dockSource.split('/* Mobile work editor only.')[1].split('@media(min-width:1024px)')[0];assert.match(css,/\.talera-memory-scroll\{[^}]*overflow-y:auto/);assert.match(css,/\.talera-r16-toolbar\{position:relative!important;inset:auto!important;transform:none!important;/);assert.doesNotMatch(helpers,/\.disabled\s*=|\.hidden\s*=|saveDraft\(|publish\.click\(|location.reload/);
});
