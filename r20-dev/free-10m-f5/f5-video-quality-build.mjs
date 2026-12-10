// The existing account menu and editor only; no changes to media storage format,
// existing memory records, presentation, narration or sharing.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {installBatchImportProgress} from './f5-media-import-progress.mjs';
const modulePath='/__clean/talera-video-quality.mjs';
function once(s,a,b,reason){
 assert.equal(s.split(a).length,2,reason);
 return s.replace(a,()=>b);
}
export function installVideoQualityLimits(html){
 // Never introduce a new duration or size limit for video. Existing photo/audio
 // size policies are unchanged. Real quota / transaction failures still fail closed.
 return once(html,'var limits={photo:20*1024*1024,video:95*1024*1024,audio:60*1024*1024};',
 'var limits={photo:20*1024*1024,video:Infinity,audio:60*1024*1024};','VIDEO_SAVE_LIMIT_DRIFT');
}
export function installVideoQualityEditor(html){
 html=once(html,'if(f.size>(k===\'photo\'?20:95)*1024*1024)throw Error((f.name||\'Een foto\')+\' is te groot voor deze test.\');',
 "if(k==='photo'&&f.size>20*1024*1024)throw Error((f.name||'Een foto')+' is te groot voor deze test.');\n   if(k==='video'&&!f.size)throw Error('Leeg videobestand.');",'VIDEO_IMPORT_LIMIT_DRIFT');
 // Existing duplicate review and ordering happen on the source inputs before
 // selecting an encoded derivative. The same IDs follow the same save path.
 // The existing account-scoped duplicate cache also remembers the source
 // signature for a compressed derivative, but only matches it when that
 // derivative is still among the currently readable media.
 html=once(html,' if(updates)writeFiles([[\'duplicate-index-v7\',cached]])',` const videoSources=cached['video-sources-v1'];
 if(videoSources&&typeof videoSources==='object'){
  for(const [stored,sourceHashes] of Object.entries(videoSources)){
   if(!known.has(stored)||!Array.isArray(sourceHashes))continue;
   const location=known.get(stored);
   for(const sourceHash of sourceHashes)if(typeof sourceHash==='string'&&!known.has(sourceHash))known.set(sourceHash,location);
  }
 }
 if(updates)writeFiles([['duplicate-index-v7',cached]])`,'VIDEO_DUPLICATE_CACHE_DRIFT');
 html=once(html,"async function importPhotos(chosen,targetGroupId=''){\n if(!chosen.length)return;",
  "let taleraVideoImportActive=false;\nasync function importPhotos(chosen,targetGroupId=''){\n if(!chosen.length)return;\n if(taleraVideoImportActive){showError('Er worden nog beelden verwerkt. Wacht even.');return}",'VIDEO_IMPORT_CONCURRENCY_DRIFT');
 html=once(html," busy('Foto’s controleren','0 van '+chosen.length);",
  " taleraVideoImportActive=true;\n busy('Foto’s controleren','0 van '+chosen.length);",'VIDEO_IMPORT_BUSY_DRIFT');
 html=once(html," finally{clearBusy()}\n}\nfunction bindInput()",
  " finally{taleraVideoImportActive=false;clearBusy()}\n}\nfunction bindInput()",'VIDEO_IMPORT_FINALLY_DRIFT');
 const start="  errorMsg='';\n  busy('Concept voorbereiden',rows.length+' beelden');";
 const replacement=`  errorMsg='';
  const taleraVideoFallbacks=[];let taleraVideoFallbackText='Video kon niet veilig worden geoptimaliseerd; het origineel blijft behouden.';
  const qualityModule=await import('${modulePath}').catch(()=>null);
    const selected=qualityModule?.getVideoQuality()||'original';
  const strings=qualityModule?.videoQualityStrings(window.TaleraI18n?.language);
  const hasVideo=entries.some(([,f])=>kind(f)==='video');
  const selectedBytes=entries.reduce((sum,[,f])=>sum+f.size,0);
  const estimatedRisk=qualityModule&&!await qualityModule.checkVideoStorage(selectedBytes);
  if(estimatedRisk&&hasVideo&&selected==='original')throw Error(strings[8]);
  if(estimatedRisk&&!hasVideo)showError(window.TaleraI18n.t('core.tell.storageRisk'));
  if(hasVideo){
    if(strings)taleraVideoFallbackText=strings[7];
    if(!qualityModule)taleraVideoFallbacks.push(...entries.filter(([,f])=>kind(f)==='video').map(([,f])=>f.name||'Video'));
    for(let n=0;n<entries.length;n++){
     const [id,source]=entries[n];if(kind(source)!=='video')continue;
     if(selected!=='original'){
      busy(strings[6],'0%');
      const result=await qualityModule.optimizeVideo(source,selected,{onProgress:p=>busy(strings[6],p+'%')});
      if(result.status==='optimized'){
       // Retain recognition of the uncompressed selection in the existing
       // duplicate review; the cache never contains a video or a new media ID.
       try{
        const sourceHash=await signature(source),storedHash=await signature(result.file);
        if(!sourceHash||!storedHash)throw Error('VIDEO_SOURCE_SIGNATURE');
        const cached=await loadDuplicateCache(),previous=cached['video-sources-v1'];
        const aliases=previous&&typeof previous==='object'?{...previous}:{};
        aliases[storedHash]=[...new Set([...(Array.isArray(aliases[storedHash])?aliases[storedHash]:[]),sourceHash])];
        cached['video-sources-v1']=aliases;
        try{await writeFiles([['duplicate-index-v7',cached]])}
        catch(error){if(previous===undefined)delete cached['video-sources-v1'];else cached['video-sources-v1']=previous;throw error}
        entries[n]=[id,result.file];
       }catch{taleraVideoFallbacks.push(source.name||'Video')}
      }
      if(result.reason)taleraVideoFallbacks.push(source.name||'Video');
     }
    }
    const bytes=entries.reduce((sum,[,f])=>sum+f.size,0);
    if(qualityModule&&!await qualityModule.checkVideoStorage(bytes))throw Error(strings[8]);
  }
  const taleraReportVideoFallback=()=>{if(taleraVideoFallbacks.length){const q=taleraVideoFallbacks.join(', ');showError([errorMsg,q+': '+taleraVideoFallbackText].filter(Boolean).join(' '))}};
  busy('Concept voorbereiden',rows.length+' beelden');`;
 html=once(html,start,replacement,'VIDEO_IMPORT_PREPARE_DRIFT');
 // Keep the pre-existing exact completion handlers unchanged: the Worker
 // adds its unreadable-library warning to them later. Observe the same saved
 // promise independently, only after its original completion callback.
 const appended="        notifyImportStatus();\n      });\n    return;\n  }\n  const made=makeGroups(rows);";
 html=once(html,appended,appended.replace("    return;","    void saved.then(taleraReportVideoFallback).catch(()=>{});\n    return;"),'VIDEO_APPEND_COMPLETION_DRIFT');
 const created="showError('De originelen of het concept zijn nog niet veilig opgeslagen: '+e.message);notifyImportStatus()});\n }catch(e)";
 html=once(html,created,created.replace("\n }catch(e)","\n  void saved.then(taleraReportVideoFallback).catch(()=>{});\n }catch(e)"),'VIDEO_CREATE_COMPLETION_DRIFT');
 // Fetch only public application code; import itself does not load the codec.
 return installBatchImportProgress(once(html,'</head>',
 '<script type="module" src="'+modulePath+'"></script></head>','VIDEO_EDITOR_HEAD_DRIFT'));
}
export function installVideoQualityMenu(source){
 // Keep the existing general settings card, compact desktop sheet and empty
 // section cleaner. The functional select is one additional row in that card.
 const anchor="option('storage','▤',t(\"menu.settings.storage1\"),t(\"menu.settings.Bekijk_opslag_en_reservekopie1\")))+";
 source=once(source,anchor,anchor.slice(0,-2)+' +taleraVideoQualitySection()+taleraCompactStorageSection())+','VIDEO_SETTINGS_DRIFT');
 const makeSection=`
const compactStorageLabels={"nl":["Opslagkwaliteit","Maximale beeldbeleving","Slimme opslag","Een back-up bevat de opgeslagen kwaliteit. Bewaar je oorspronkelijke bestanden buiten TALERA als je later de oorspronkelijke kwaliteit wilt herstellen."],"en":["Storage quality","Maximum image quality","Smart storage","A backup contains the quality you stored. Keep your original files outside TALERA if you want to restore the original quality later."],"de":["Speicherqualität","Maximale Bildqualität","Intelligenter Speicher","Die Sicherung enthält die gespeicherte Qualität. Bewahre deine Originaldateien außerhalb von TALERA auf, wenn du später die Originalqualität wiederherstellen möchtest."],"fr":["Qualité de stockage","Qualité d’image maximale","Stockage intelligent","La sauvegarde contient la qualité enregistrée. Conserve les fichiers d’origine en dehors de TALERA pour pouvoir retrouver leur qualité d’origine plus tard."],"es":["Calidad de almacenamiento","Máxima calidad de imagen","Almacenamiento inteligente","La copia de seguridad conserva la calidad guardada. Guarda los archivos originales fuera de TALERA si quieres recuperar su calidad original más adelante."]};
const compactStorageCopy=()=>compactStorageLabels[String(window.TaleraI18n?.language||'').split('-')[0]]||compactStorageLabels.nl;
const compactStorageScope=()=>state.account?.id&&(document.documentElement?.dataset.taleraDatabase||document.getElementById('talera-memory-store-v1')?.dataset.taleraDatabase);
function taleraCompactStorageSection(){
 const scope=compactStorageScope();
 if(!scope)return '';
 const [label,maximum,compact,help]=compactStorageCopy();
 const chosen=resolveMediaImportProfile(readMediaImportPreference(scope),scope);
 return '<div class="talera-video-quality-row" style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:10px 14px;min-height:66px;border-top:1px solid #f0f1f3"><span style="flex:1 1 188px;min-width:0"><strong style="display:block;font-size:14px;color:inherit">'+esc(label)+'</strong><small id="talera-compact-storage-help" style="display:block;font-size:11px;line-height:1.3;margin-top:3px">'+esc(help)+'</small></span><select id="talera-compact-storage" data-scope="'+esc(scope)+'" data-account="'+esc(state.account.id)+'" aria-label="'+esc(label)+'" aria-describedby="talera-compact-storage-help" style="flex:1 1 185px;width:auto;margin:0;padding:8px;min-width:0;min-height:44px"><option value="maximum"'+(chosen==='maximum'?' selected':'')+'>'+esc(maximum)+'</option><option value="compact"'+(chosen==='compact'?' selected':'')+'>'+esc(compact)+'</option></select></div>';
}
shell.addEventListener('change',event=>{
 const select=event.target;
 if(select?.id!=='talera-compact-storage'||state.view!=='settings')return;
 const scope=compactStorageScope();
 const account=state.account?.id;
 if(!scope||select.dataset.scope!==scope||select.dataset.account!==account){render();return}
 const current=resolveMediaImportProfile(readMediaImportPreference(scope),scope);
 if(select.value===current)return;
 const compact=select.value==='compact';
 if(compact&&!window.confirm(compactStorageCopy()[3])){select.value=current;return}
 if(compactStorageScope()!==scope||state.account?.id!==account){render();return}
 if(!writeMediaImportPreference(select.value,scope,{confirmed:compact})){
  select.value=current;feedback(videoQualityStrings(window.TaleraI18n?.language)[9],true);
 }
});

function taleraVideoQualitySection(){
 const copy=videoQualityStrings(window.TaleraI18n?.language),current=getVideoQuality();
 return '<div class="talera-video-quality-row" style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:10px 14px;min-height:66px;border-top:1px solid #f0f1f3"><span style="flex:1 1 188px;min-width:0"><strong style="display:block;font-size:14px;color:inherit">'+esc(copy[0])+'</strong><small id="talera-video-quality-help" style="display:block;font-size:11px;line-height:1.3;margin-top:3px">'+esc(copy[1])+'</small></span><select id="talera-video-quality" name="talera-video-quality" aria-label="'+esc(copy[0])+'" aria-describedby="talera-video-quality-help" style="flex:1 1 185px;width:auto;margin:0;padding:8px;min-width:0;min-height:44px">'+VIDEO_QUALITY_VALUES.map((v,i)=>'<option value="'+v+'"'+(v===current?' selected':'')+'>'+esc(copy[i+2])+'</option>').join('')+'</select></div>';
}
shell.addEventListener('change',event=>{
 const select=event.target;
 if(select?.id!=='talera-video-quality'||state.view!=='settings')return;
 if(!setVideoQuality(select.value)){select.value=getVideoQuality();feedback(videoQualityStrings(window.TaleraI18n?.language)[9],true);return}
 if(select.value!=='original'){void import('/__clean/talera-mediabunny.mjs').catch(()=>{})}
});
`;
 source=once(source,'function render(){',makeSection+'\nfunction render(){','VIDEO_SETTINGS_RENDER_DRIFT');
 // Embed the very same small preference code into the existing menu. An
 // uncached optional video codec must never block the established offline menu.
 const raw=readFileSync(new URL('./f5-video-quality.mjs',import.meta.url),'utf8');
 const marker='export function videoDimensions(';
 assert.equal(raw.split(marker).length,2,'VIDEO_PREFERENCE_SOURCE_DRIFT');
 const prefs=raw.split(marker)[0].replace(/^export /gm,'');
 return prefs+'\n'+source;
}

