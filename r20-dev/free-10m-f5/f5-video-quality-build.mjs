// The existing account menu and editor only; no changes to media storage format,
// existing memory records, presentation, narration or sharing.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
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
  if(entries.some(([,f])=>kind(f)==='video')){
    const qualityModule=await import('${modulePath}').catch(()=>null);
    const selected=qualityModule?.getVideoQuality()||'original';
    const strings=qualityModule?.videoQualityStrings(window.TaleraI18n?.language);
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
 return once(html,'</head>',
 '<script type="module" src="'+modulePath+'"></script></head>','VIDEO_EDITOR_HEAD_DRIFT');
}
export function installVideoQualityMenu(source){
 // A select is a real functional control, not an empty placeholder section.
 // Keep the existing cleaner for truly empty/unsupported menu groups.
 source=once(source,"if(options.querySelector('button,a,input,textarea'))continue;",
  "if(options.querySelector('button,a,input,textarea,select'))continue;",'VIDEO_SETTINGS_SECTION_CLEANER_DRIFT');
 const anchor='  section(t("menu.settings.audioSection1"),';
 source=once(source,anchor,`  taleraVideoQualitySection()+\n${anchor}`,'VIDEO_SETTINGS_DRIFT');
 const makeSection=`
function taleraVideoQualitySection(){
 const copy=videoQualityStrings(window.TaleraI18n?.language),current=getVideoQuality();
 return section(copy[0],'<div class="info" style="margin:0"><select id="talera-video-quality" name="talera-video-quality" aria-label="'+esc(copy[0])+'" aria-describedby="talera-video-quality-help">'+VIDEO_QUALITY_VALUES.map((v,i)=>'<option value="'+v+'"'+(v===current?' selected':'')+'>'+esc(copy[i+2])+'</option>').join('')+'</select><small id="talera-video-quality-help">'+esc(copy[1])+'</small></div>');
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
