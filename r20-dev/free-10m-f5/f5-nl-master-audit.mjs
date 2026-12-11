// TALERA — read-only Nederlandse master audit. Geen wijzigingen in app of vertalingen.
import {readFileSync} from 'node:fs';
function audit(files){
 const [catalog,core,menu,embed,tv,storage,tvPage,editor,worker]=files;
 const extract=(source,a,b)=>{
   const start=source.indexOf(a)+a.length;
   const end=source.indexOf(b,start);
   if(start<a.length||end<0)throw Error("Audit source marker changed: "+a);
   return JSON.parse(source.slice(start,end).trim().replace(/;$/,""));
 };
 const nl=extract(catalog,"Object.freeze(",");").nl;
 if(!nl)throw Error("Nederlandse bronbibliotheek ontbreekt");
 const positions=extract(core,"const positions=","const dynamicPositions=");
 const legacyKeys=extract(core,"const originalKeys=","const legacySourceGroups=");
 const legacyGroups=extract(core,"const legacySourceGroups=",";\n// Immutable matching metadata");
 const dynamic=extract(core,"const dynamicPositions=","const sourceHash=");
 const menuEdits=extract(menu,"const edits=","export function localizeApprovedMenu");
 const embeds=extract(embed,"const markup=","const messages=");
 const errors=[], fixedKeys=new Set(), menuKeys=new Set();
 const counts={catalogKeys:Object.keys(nl).length,blankKeys:0,fixed:0,menu:0,embedded:0,dynamic:0,dynamicReferences:0};
 for(const [key,value] of Object.entries(nl)){if(typeof value!=="string")errors.push("Ongeldige tekst: "+key);else if(!value.trim())counts.blankKeys++;}
 const check=(key,expected,location)=>{if(!Object.hasOwn(nl,key))errors.push("Ontbreekt: "+location+" → "+key);else if(typeof nl[key]==="string"&&nl[key].trim()&&nl[key]!==expected)errors.push("Tekstverschil: "+location+" → "+key);};
 const unique=(set,key,location)=>{if(set.has(key))errors.push("Gedeelde positiecode: "+location+" → "+key);set.add(key);};
 for(const [route,rows] of Object.entries(positions))for(const [kind,tag,txt,old,key] of rows){
   counts.fixed++;unique(fixedKeys,key,route);
   const expected=kind==="text"?txt:tag.match(new RegExp("\\b"+kind+'="([^"]*)"'))?.[1];
   if(expected===undefined)errors.push("Onbekende bronpositie: "+route+" → "+key);else check(key,expected,route);
 }
 for(const [a,b,before,after] of menuEdits){
   if(!/^(?:t\("[^"]+"\)|'\+esc\(t\("[^"]+"\)\)\+'|'\+t\("[^"]+"\)\+'|"\+esc\(t\("[^"]+"\)\)\+")$/.test(after))continue;
   const key=after.match(/\bt\("([^"]+)"\)/)[1];
   counts.menu++;unique(menuKeys,key,"menu");
   check(key,before.replace(/^(['"])([\s\S]*)\1$/,"$2"),"menu offset "+a);
 }
 for(const mode of ["record","present"])for(const [before,key,kind] of embeds){
   counts.embedded++;const full="embed."+mode+"."+key;
   const expected=kind==="aria-label"?before.match(/aria-label="([^"]*)"/)?.[1]:before.replace(/<[^>]*>/g,"");
   check(full,expected,"embed "+mode);
 }
 for(const [route,rows] of Object.entries(dynamic))for(const [before,after] of rows){
   counts.dynamic++;
   for(const match of after.matchAll(/['"]((?:core|menu|common|home|tell|present|share|tag|writer)\.[\w.]+)['"]/g)){
     counts.dynamicReferences++;if(!Object.hasOwn(nl,match[1]))errors.push("Dynamische sleutel ontbreekt: "+route+" → "+match[1]);
   }
 }
 const tvMenuKey='menu.tv.settingsEntry';
 const tvMenuCentral=tvPage.includes("t('menu.tv.settingsEntry')")&&!tvPage.includes('const menuLabels=');
 if(tvMenuCentral&&!Object.hasOwn(nl,tvMenuKey))errors.push('TV-menutekst ontbreekt: '+tvMenuKey);
 counts.tvMenu=tvMenuCentral?1:0;
 const storageStatusKeys=['core.tell.draftStatus.saved','core.tell.draftStatus.notSaved','core.tell.draftStatus.retrySaved'];
 counts.storageStatus=storageStatusKeys.filter(key=>storage.includes("taleraDraftStatus('"+key+"',")&&Object.hasOwn(nl,key)).length;
 for(const key of storageStatusKeys)if(storage.includes("taleraDraftStatus('"+key+"',")&&!Object.hasOwn(nl,key))errors.push('Opslagstatus ontbreekt: '+key);
 // Validate actual Worker text references, not only UI module references.
 const workerKeys=[...worker.matchAll(/\btranslate\('nl','([^']+)'\)/g)].map(m=>m[1]);
 counts.workerDutchReferences=workerKeys.length;
 counts.workerLiteralDeny=(worker.match(/deny\(\d+,'[^']+'/g)||[]).length;
 for(const key of workerKeys)if(!Object.hasOwn(nl,key))errors.push('Worker-tekstcode ontbreekt: '+key);
 if(counts.workerLiteralDeny)errors.push('Niet-geregistreerde Worker-foutmelding: '+counts.workerLiteralDeny);
 const tvKeys=[...new Set([...tv.matchAll(/['"](tv\.[a-zA-Z0-9_.]+)['"]/g),...tvPage.matchAll(/['"](tv\.[a-zA-Z0-9_.]+)['"]/g),...worker.matchAll(/['"](tv\.api\.[a-zA-Z0-9_.]+)['"]/g)].map(m=>m[1]))];
 counts.tvCatalogKeys=tvKeys.length;
 for(const key of tvKeys)if(!Object.hasOwn(nl,key))errors.push('TV-sleutel ontbreekt: '+key);
 for(const key of Object.keys(nl).filter(k=>k.startsWith('tv.')))if(!tvKeys.includes(key))errors.push('TV-sleutel zonder verwijzing: '+key);
 const legacyKeySet=new Set(legacyKeys);
 const legacyMappedKeys=legacyGroups.flatMap(([,keys])=>keys);
 if(legacyMappedKeys.length!==legacyKeys.length||new Set(legacyMappedKeys).size!==legacyKeys.length||legacyMappedKeys.some(key=>!legacyKeySet.has(key)||!Object.hasOwn(nl,key)))errors.push('Onvolledige oude bronherkenning');
 const legacyAmbiguous=legacyGroups.filter(([,keys])=>keys.length>1).map(([source,keys])=>({source,keys,legacyChoice:keys[0]}));
 counts.legacySourceKeys=legacyKeys.length;
 counts.legacySourceGroups=legacyGroups.length;
 counts.legacyAmbiguousGroups=legacyAmbiguous.length;
 counts.legacyCatalogTextChanges=legacyGroups.reduce((sum,[source,keys])=>sum+keys.filter(key=>nl[key]!==source).length,0);
 const editorPositionKeys=["core.tell.photoText.inputAria","core.tell.photoText.saveErrorDialog","core.tell.memoryFirst.withPhotosInputAria","core.tell.memoryFirst.spokenAria","core.tell.memoryFirst.tellPhotosAria","core.tell.memoryFirst.tellStoryAria","core.tell.memoryFirst.recorderBackAria","core.tell.memoryFirst.favoriteGroupAria","core.tell.memoryFirst.moreTagsGroupAria","core.tell.memoryFirst.tagsCancel","core.tell.memoryFirst.tagsDone","core.tell.memoryFirst.ownTagAdd"];
 counts.editorIndependentPositions=editorPositionKeys.length;
 for(const key of editorPositionKeys){
   if(!Object.hasOwn(nl,key))errors.push('Editor-sleutel ontbreekt: '+key);
   if(!editor.includes(key)&&!editor.includes("'"+key.split('.').at(-1)+"'"))errors.push('Editorpositie ontbreekt: '+key);
 }
 const storageContextKeys=["core.tell.storageRetryButton","core.tell.storageVoiceRetryButton","core.tell.storageImportPending","core.tell.storageImportFull","core.tell.storageRetryPending","core.tell.storageRetryFull"];
 counts.storageIndependentContexts=storageContextKeys.length;
 for(const key of storageContextKeys)if(!Object.hasOwn(nl,key)||!storage.includes(key))errors.push('Opslagcontext ontbreekt: '+key);
 counts.focusTodayInitial=positions['/present'].filter(row=>row[4]==='core.present.focusToday').length;
 const late=extract(core,"const lateTextPositions=","export function localizeLateTextPositions");
 const lateKeys=new Set();
 counts.lateIndependentPositions=0;
 for(const [route,entries] of Object.entries(late))for(const [scope,before,after,key,expected] of entries){
  counts.lateIndependentPositions++;unique(lateKeys,key,route);check(key,expected,route);
  if(!after.includes("'"+key+"'"))errors.push('Late positie ontbreekt: '+key);
 }
 const tagPositionKeys=["core.tell.memoryFirst.tagsDialogHeading","core.tell.memoryFirst.tagsSaveError"];
 counts.tagIndependentPositions=tagPositionKeys.length;
 for(const key of tagPositionKeys)if(!Object.hasOwn(nl,key)||!editor.includes(key))errors.push('Kenmerkenpositie ontbreekt: '+key);
 const tagSummaryProtected=editor.includes('class="talera-tags-selected" data-talera-explicit-language');
 const tagChoiceBound=editor.includes('if(key)set(b,key);else{b.setAttribute(\'data-talera-explicit-language\',\'\');b.textContent=tag}');
 const personalPreviewProtected=editor.includes("preview.className='talera-memory-text-preview';preview.setAttribute('data-talera-explicit-language','')");
 const open={
   unprotectedPersonalStoryPreview:!personalPreviewProtected,
   unprotectedTagSummary:!tagSummaryProtected,
   unboundCanonicalTagChoice:!tagChoiceBound,
   legacyAmbiguousGroups:legacyAmbiguous.length,
   tvInitialMarkupNotCentral:/Open TALERA on your phone/.test(tvPage),
   tvSharedIndexedContexts:/\bt\[\d+\]/.test(tv),
   separateTvMenuDictionary:!tvMenuCentral,
   legacyTextRecognition:/sourceToKey/.test(core),
   separateTvDictionary:/const words=\{/.test(tv),
   literalStorageAssignments:storage.split("\n").filter(l=>/textContent='Concept (?:bewaard|niet bewaard)/.test(l)&&!l.startsWith(" const previous=")).length
 };
 return {counts,errors,open,legacyAmbiguous,coverage:"Statische broncontrole van geregistreerde posities; geen volledige DOM-, route- of functionele dekking."};
}
const paths=["f5-language-catalog.mjs","f5-core-language-build.mjs","f5-menu-language-build.mjs","f5-embed-language-build.mjs","f5-tv-ui.mjs","f5-library-editor-stable-save.mjs","f5-tv-page.mjs","f5-memory-first-editor.mjs","f5-worker.mjs"];
const result=audit(paths.map(name=>readFileSync(new URL(name,import.meta.url),'utf8')));
console.log(JSON.stringify(result,null,2));
if(result.errors.length)process.exitCode=1;
if(process.argv.includes('--strict')&&Object.values(result.open).some(Boolean))process.exitCode=1;
