// TALERA Free: preserve original published media IDs while editing a draft.
// Preserve the private draft-to-original mapping and reuse existing derived
// video poster sidecars. Never rewrite a published original or its poster.
// A nonempty image MIME is not proof of a decodable cached thumbnail.
// Decode the existing local image, with bounded wait, and revoke its URL.
// On failure the approved silent native frame fallback remains available.
export function isDecodableEditorPoster(blob){
 if(typeof window!=='undefined'&&window.TaleraMemories?.isUsableVideoPoster)return window.TaleraMemories.isUsableVideoPoster(blob);
 if(!(blob instanceof Blob)||!blob.size||!blob.type.startsWith('image/'))return Promise.resolve(false);
 return new Promise(resolve=>{
  let url,image,timer,finished=false;
  const finish=ok=>{
   if(finished)return;finished=true;
   clearTimeout(timer);
   if(image){image.onload=null;image.onerror=null;image.removeAttribute('src')}
   if(url)URL.revokeObjectURL(url);
   resolve(ok);
  };
  try{
   url=URL.createObjectURL(blob);image=new Image();
   image.onload=()=>finish(image.naturalWidth>0&&image.naturalHeight>0);
   image.onerror=()=>finish(false);
   timer=setTimeout(()=>finish(false),1500);
   image.src=url;
  }catch(_){finish(false)}
 });
}

export function retainEditorCanonicalMediaIds(html,serializedPoster=isDecodableEditorPoster.toString()){
 if(typeof html!=='string'||!html.includes('talera-memory-store-v1'))
  throw Error('TALERA_EDITOR_LIBRARY_SOURCE_MISSING');
 const exact=(a,b,label)=>{
  const n=html.split(a).length-1;
  if(n!==1)throw Error('TALERA_EDITOR_LIBRARY_DRIFT_'+label+':'+n);
  html=html.replace(a,b);
 };
 // Opening an editor must not create a different timestamp or filename
 // for an original File. The existing bytes and stable canonical ID remain.
 const rebuild="const file=new File([f],it.name||'herinnering',{type:it.mime||f.type}),id=uid();";
 exact(rebuild,"const file=f instanceof File?f:new File([f],it.name||'herinnering',{type:it.mime||f.type}),id=uid();",'KEEP_ORIGINAL_FILE_METADATA');
 const original="if(entries.length)await writeFiles(entries);entries.forEach(([id,f])=>assets.set(id,f));";
 const mapping=`if(g.existing){
  const refs=(row.items||[]).map(item=>item?.key);
  if(refs.length!==entries.length||refs.some(key=>typeof key!=='string'||!key))
   throw Error('De oorspronkelijke mediaverwijzingen zijn onvolledig. De herinnering blijft ongewijzigd.');
  g.canonicalByDraft=Object.fromEntries(entries.map(([draftId],i)=>[draftId,refs[i]]));
  const quality=entries.flatMap(([draftId],i)=>row.items[i]?.mediaQuality!=null?[[draftId,structuredClone(row.items[i].mediaQuality)]]:[]);
  if(quality.length)g.mediaQualityByDraft=Object.fromEntries(quality);
  const captions=entries.flatMap(([draftId],i)=>{const item=row.items[i];return item?.kind==='photo'&&typeof item.photoText==='string'&&item.photoText.length?[[draftId,item.photoText]]:[]});
  if(captions.length)g.photoTextByDraft=Object.fromEntries(captions);
 }
 `;
 const restorePosters=`
 // Published video posters are optional derivative images, not originals.
 // Use the exact original ID in the same account-local library.
 const videoPosters=[];
 const taleraValidPoster=(${serializedPoster});
 await Promise.all(entries.map(async ([draftId],i)=>{
  const item=row.items[i];
  if(item?.kind!=='video')return;
  try{
   const poster=await mem.blob(item.key+':phone-v1');
   if(await taleraValidPoster(poster)){
    previewBlobs.set(draftId,poster);
    videoPosters.push(['preview:'+draftId,poster]);
   }
  }catch(_){} // A missing derivative may never prevent opening an original.
 }));
 if(videoPosters.length)try{await writeFiles(videoPosters)}catch(_){}
 `;
 exact(original,mapping+original+restorePosters,'EDIT_BOOT_MEDIA_MAP');
 exact("voiceDurationMs:g.voiceDurationMs||0,existing:g.existing||''}))",
  "voiceDurationMs:g.voiceDurationMs||0,existing:g.taleraSavedReceipt?.existing||g.existing||'',canonicalByDraft:(g.taleraSavedReceipt?.canonicalByDraft||g.canonicalByDraft)?{...(g.taleraSavedReceipt?.canonicalByDraft||g.canonicalByDraft)}:null,...(g.mediaQualityByDraft?{mediaQualityByDraft:Object.fromEntries(g.media.filter(id=>Object.hasOwn(g.mediaQualityByDraft,id)).map(id=>[id,structuredClone(g.mediaQualityByDraft[id])]))}:{}),...draftPhotoTextSnapshot(g)}))",
  'DRAFT_CANONICAL_ID_SNAPSHOT');
 // A compact file keeps its source fingerprint even when its draft ID moves
 // to another group. Same-group reordering still uses the original mapping.
 const moveMedia="a.media=a.media.filter(id=>id!==media);const i=before?b.media.indexOf(before):-1;b.media.splice(i<0?b.media.length:i,0,media);";
 exact(moveMedia,moveMedia+`
 if(a!==b&&a.mediaQualityByDraft&&Object.hasOwn(a.mediaQualityByDraft,media)){
  b.mediaQualityByDraft={...b.mediaQualityByDraft,[media]:a.mediaQualityByDraft[media]};
  delete a.mediaQualityByDraft[media];
 }
 `,'MOVE_COMPACT_MEDIA_QUALITY');
 return html;
}

export function connectCompactPhotoImport(html){
 const exact=(from,to,label)=>{
  if(html.split(from).length!==2)throw Error('TALERA_EDITOR_LIBRARY_DRIFT_'+label);
  html=html.replace(from,()=>to);
 };
 const selected="    const selected=qualityModule?.getVideoQuality()||'original';";
 exact(selected,"\n  const compactQualityByDraft=new Map();\n  const currentImportScope=()=>document.getElementById('talera-memory-store-v1')?.dataset.taleraDatabase;\n  const importScope=currentImportScope();\n  const preference=qualityModule?.readMediaImportPreference?.(importScope);\n"+selected,'COMPACT_MEDIA_PREFERENCE');
 const encode="      const result=await qualityModule.optimizeVideo(source,selected,{onProgress:p=>taleraBatchConversion(id,p)});";
 exact(encode,"      let result;\n      if(preference){\n       const lifetime=new AbortController();\n       const cancel=()=>lifetime.abort();\n       window.addEventListener('pagehide',cancel,{once:true});\n       const signal={get aborted(){return lifetime.signal.aborted||Boolean(taleraBatch?.cancelled)}};\n       try{\n        let checked;\n        result=await qualityModule.prepareCompactMediaImport(source,{\n         kind:'video',preference,activeScope:importScope,getActiveScope:currentImportScope,signal,\n         optimize:async file=>{\n          checked=await qualityModule.optimizeVideo(file,selected,{compact:true,onProgress:p=>taleraBatchConversion(id,p)});\n          return checked;\n         },\n         verifyCandidate:(_original,file)=>checked?.status==='optimized'&&file===checked.file\n        });\n       }finally{window.removeEventListener('pagehide',cancel)}\n      }else result=await qualityModule.optimizeVideo(source,selected,{onProgress:p=>taleraBatchConversion(id,p)});",'COMPACT_VIDEO_IMPORT');
 const acceptVideo='        entries[n]=[id,result.file];';
 exact(acceptVideo,acceptVideo+'\n        if(result.mediaQuality)compactQualityByDraft.set(id,result.mediaQuality);','COMPACT_VIDEO_METADATA');
 const batchLock="  if(!taleraBatch.total)taleraBatchConfigure(entries,'original');";
 exact(batchLock,"  if(preference){\n   const lifetime=new AbortController();\n   const cancelImport=()=>lifetime.abort();\n   window.addEventListener('pagehide',cancelImport,{once:true});\n   const signal={get aborted(){return lifetime.signal.aborted||Boolean(taleraBatch?.cancelled)}};\n   try{\n    for(let n=0;n<entries.length;n++){\n     taleraBatchCheck();\n     const [id,source]=entries[n];\n     if(kind(source)!=='photo')continue;\n     let screened;\n     const prepared=await qualityModule.prepareCompactMediaImport(source,{\n      kind:'photo',preference,activeScope:importScope,getActiveScope:currentImportScope,signal,\n      optimize:async file=>{\n       screened=await qualityModule.optimizePlainPhoto(file,{signal});\n       return screened;\n      },\n      verifyCandidate:(_original,file)=>file===screened?.file&&Boolean(screened?.screening)\n     });\n     if(prepared.mediaQuality){\n      entries[n]=[id,prepared.file];\n      compactQualityByDraft.set(id,prepared.mediaQuality);\n     }\n    }\n   }finally{window.removeEventListener('pagehide',cancelImport)}\n  }\n  const assignCompactQuality=group=>{\n   for(const id of group.media){\n    if(compactQualityByDraft.has(id)){\n     group.mediaQualityByDraft??={};\n     group.mediaQualityByDraft[id]=compactQualityByDraft.get(id);\n    }\n   }\n  };\n"+batchLock,'COMPACT_PHOTO_IMPORT');
 const append='target.media.push(...entries.map(([id])=>id));';
 exact(append,append+'\n    assignCompactQuality(target);','COMPACT_APPEND_METADATA');
 const newGroups='const made=makeGroups(rows);';
 exact(newGroups,newGroups+'for(const group of made)assignCompactQuality(group);','COMPACT_NEW_GROUP_METADATA');
 return html;
}

