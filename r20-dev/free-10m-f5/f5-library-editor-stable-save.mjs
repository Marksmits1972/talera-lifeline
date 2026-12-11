import {languageCatalog} from './f5-language-catalog.mjs';
import {createOriginalPayloadStorage,completeLibraryWrite} from './f5-library-persistence.mjs';
import {isDecodableEditorPoster} from './f5-editor-canonical-refs.mjs';
// TALERA Free: permanent published media IDs, independent of visual order.
// Patch only the ORIGINAL private-account TaleraMemories save and editor call.
// No migration, secondary database or Worker. Existing full-delete is exposed in the editor.

// Turn a successfully stored editor draft into an exact linked edit draft.
// This is only a private completion receipt in the existing manifest.
// It must not replace a concurrent change or touch any other draft.
// Validate compact-media metadata against the actual bytes before a write.
export async function checkCompactMediaQuality(value,file,kind){
 const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
 const chunk=4*1024*1024;
 const valid=v=>plain(v)&&Object.keys(v).sort().join(',')==='length,sha256Chunks,version'&&v.version===1&&Number.isSafeInteger(v.length)&&v.length>0&&Array.isArray(v.sha256Chunks)&&v.sha256Chunks.length===Math.ceil(v.length/chunk)&&v.sha256Chunks.length<=250000&&Array.from(v.sha256Chunks).every(h=>typeof h==='string'&&/^[0-9a-f]{64}$/.test(h));
 const fail=()=>{throw Error('TALERA_COMPACT_MEDIA_QUALITY_INVALID')};
 if(!plain(value)||Object.keys(value).sort().join(',')!=='profile,source,stored,version'||value.version!==1||value.profile!=='compact'||!valid(value.source)||!valid(value.stored)||value.source.length<=value.stored.length||!(file instanceof Blob)||file.size!==value.stored.length||!['photo','video'].includes(kind)||!file.type.startsWith(kind==='photo'?'image/':'video/'))fail();
 for(let i=0;i<value.stored.sha256Chunks.length;i++){
  const start=i*chunk,end=Math.min(file.size,start+chunk),bytes=await file.slice(start,end).arrayBuffer();
  if(bytes.byteLength!==end-start)fail();
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(hash!==value.stored.sha256Chunks[i])fail();
 }
 return structuredClone(value);
}

export function applyDraftPhotoText(item,retained,draft,index){
  const map=draft?.photoTextByDraft;
  if(map!==undefined&&(!map||Array.isArray(map)||typeof map!=='object'||
     !Array.isArray(draft.media)||Object.keys(map).some(id=>!draft.media.includes(id)||typeof map[id]!=='string')))
    throw Error('TALERA_INVALID_DRAFT_PHOTO_TEXT');
  const id=draft?.media?.[index];
  const changed=!!id&&map!==undefined&&Object.hasOwn(map,id);
  const old=retained?.photoText;
  if(item.kind!=='photo'){
    if(changed||old!==undefined)throw Error('TALERA_PHOTO_TEXT_NON_PHOTO');
    return;
  }
  if(old!==undefined&&typeof old!=='string')throw Error('TALERA_INVALID_STORED_PHOTO_TEXT');
  const value=changed?map[id]:old;
  if(typeof value==='string'&&value.length)item.photoText=value;
  else delete item.photoText;
 }

export function savedDraftReceipt(catalog,expected,story,items){
 if(!Array.isArray(catalog)||catalog.some(g=>!g||typeof g.id!=='string')||!expected||!story||story.source!=='pwa-local'||
    !/^local-[a-z0-9-]+$/i.test(story.id||'')||
    !/^[a-z0-9-]{8,100}$/i.test(expected.id||'')||
    (expected.existing&&expected.existing!==story.id)||
    !Array.isArray(expected.media)||!Array.isArray(items))return null;
 const matches=catalog.filter(g=>g?.id===expected.id);
 if(matches.length!==1||JSON.stringify(matches[0])!==JSON.stringify(expected))return null;
 const ids=[...expected.media,...(expected.voice?[expected.voice]:[])];
 if(ids.length!==items.length||new Set(ids).size!==ids.length||
    ids.some(id=>typeof id!=='string'||!/^[a-z0-9-]{8,100}$/i.test(id))||
    items.some((item,i)=>typeof item?.key!=='string'||!item.key||
     (i<expected.media.length?!['photo','video'].includes(item.kind):item.kind!=='audio'))||
    new Set(items.map(item=>item.key)).size!==items.length)return null;
 const quality=expected.mediaQualityByDraft;
 if(quality!==undefined&&(!quality||typeof quality!=='object'||Array.isArray(quality)||Object.keys(quality).some(id=>!expected.media.includes(id))))return null;
 if(ids.some((id,i)=>JSON.stringify(quality?.[id]??null)!==JSON.stringify(items[i].mediaQuality??null)))return null;
 const captions=expected.photoTextByDraft;
 if(captions!==undefined&&(!captions||Array.isArray(captions)||typeof captions!=='object'||Object.keys(captions).some(id=>!expected.media.includes(id)||typeof captions[id]!=='string')))return null;
 if(ids.some((id,i)=>(Object.hasOwn(captions||{},id)&&items[i].kind!=='photo')||
    (items[i].photoText!==undefined&&(items[i].kind!=='photo'||typeof items[i].photoText!=='string'))||
    (captions?.[id]||'')!==(items[i].photoText||'')))return null;
 const canonicalByDraft=Object.fromEntries(ids.map((id,i)=>[id,items[i].key]));
 return catalog.map(g=>g.id===expected.id?{...g,existing:story.id,canonicalByDraft}:g);
}

export function writeSavedDraftReceipt(tx,expected,meta,items,makeReceipt=savedDraftReceipt){
 if(!expected)return Promise.resolve();
 return new Promise((resolve,reject)=>{
  const store=tx.objectStore('files'),key='talera-v4-work:manifest',q=store.get(key);
  q.onerror=()=>reject(q.error);
  q.onsuccess=()=>{
   try{
    const row=q.result;
    if(!row||row.key!==key||Object.keys(row).sort().join(',')!=='blob,key')throw Error('Concept is gewijzigd of niet volledig opgeslagen. De herinnering blijft intact.');
    const updated=makeReceipt(row.blob,expected,meta,items);
    if(!updated)throw Error('Concept is gewijzigd of niet volledig opgeslagen. De herinnering blijft intact.');
    const p=store.put({key,blob:updated});
    p.onsuccess=()=>resolve();p.onerror=()=>reject(p.error);
   }catch(e){try{tx.abort()}catch(_){}reject(e)}
  };
 });
}

// Read one coherent catalog + all referenced draft originals from the same
// existing readonly transaction. A missing preview is harmless; a missing
// original/manifest read error must never be interpreted as an empty draft.
export function readEditorDraftPayload(db,manifestKey,prefix,decodeInline){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('files','readonly'),store=tx.objectStore('files');
  const invalid=()=>Error('TALERA_DRAFT_ORIGINAL_INCOMPLETE');
  let catalog=[],originals=[],previews=[],ready=false;
  tx.onabort=()=>reject(tx.error||invalid());
  tx.oncomplete=()=>ready?resolve({catalog,originals,previews}):reject(invalid());
  const fail=error=>{reject(error||invalid());try{tx.abort()}catch(_){}};
  try{
   const q=store.get(manifestKey);
   q.onerror=()=>fail(q.error);
   q.onsuccess=()=>{
    try{
     const row=q.result;
     if(row!==undefined&&(!row||row.key!==manifestKey||!Array.isArray(row.blob)))throw invalid();
     catalog=row?.blob||[];
     const groups=new Set(),ids=new Set();
     for(const g of catalog){
      if(!g||typeof g.id!=='string'||!g.id||groups.has(g.id)||!Array.isArray(g.media)||
         (g.voice!=null&&typeof g.voice!=='string'))throw invalid();
      groups.add(g.id);
      for(const id of [...g.media,...(g.voice?[g.voice]:[])]){
       if(typeof id!=='string'||!id)throw invalid();
       ids.add(id);
      }
     }
     for(const id of ids){
      const original=store.get(prefix+id),preview=store.get(prefix+'preview:'+id);
      original.onerror=()=>fail(original.error);
      original.onsuccess=()=>{
       try{
        const file=decodeInline(original.result)?.blob;
        if(!(file instanceof Blob)||!file.size)throw invalid();
        originals.push([id,file]);
       }catch(error){fail(error)}
      };
      preview.onerror=()=>fail(preview.error);
      preview.onsuccess=()=>{
       // Optional derivatives can be regenerated from the real original.
       let image=null;
       try{image=decodeInline(preview.result)?.blob||null}catch(_){}
       previews.push([id,image]);
      };
     }
     ready=true;
    }catch(error){fail(error)}
   };
  }catch(error){fail(error)}
 });
}

// The packaged browser source must be captured before the Worker bundler
// renames lexical declarations or inserts server-side __name helpers.
export function buildEditorLibraryBrowserSources(){
 return Object.freeze({
  poster:isDecodableEditorPoster.toString(),
  receipt:savedDraftReceipt.toString(),
  writeReceipt:writeSavedDraftReceipt.toString(),
  readDraft:readEditorDraftPayload.toString(),
  payload:createOriginalPayloadStorage.toString(),
  completeWrite:completeLibraryWrite.toString(),
  compactQuality:checkCompactMediaQuality.toString(),
  photoText:applyDraftPhotoText.toString()
 });
}

export function installOriginalPayloadReader(html,serializedPayload=createOriginalPayloadStorage.toString()){
 // The packaged /tell source receives this self-contained browser function
 // at build time, BEFORE Wrangler/esbuild may introduce server-only helpers.
 const installed=html.split('const taleraPayload=').length-1;
 if(installed){
  if(installed!==1||!html.includes('taleraPayload.read(db.transaction(')||
     !html.includes('var original=await blob(item.key);'))
   throw Error('TALERA_PAYLOAD_ALREADY_INSTALLED_SOURCE_DRIFT');
  return html;
 }
 const old="async function blob(key){var db=await open(),r=await request(db.transaction('files','readonly').objectStore('files').get(String(key||'')));return r&&r.blob||null}";
 if(html.split(old).length!==2)throw Error('TALERA_PAYLOAD_READER_SOURCE_DRIFT');
 const source="const taleraPayload=("+serializedPayload+")();\n"+
  "async function blob(key){const db=await open();return new Promise((resolve,reject)=>{"+
  "taleraPayload.read(db.transaction(['stories','files'],'readonly').objectStore('files'),String(key||''),"+
  "row=>resolve(row?.blob||null),reject)});}";
 html=html.replace(old,()=>source);
 const auditOld="var rec=await request(db.transaction('files','readonly').objectStore('files').get(item.key));\n   if(!rec||!rec.blob){missing.push({id:story.id,key:item.key});continue}\n   bytes+=Number(rec.blob.size)||0;";
 const auditNew="var original=await blob(item.key);\n   if(!original){missing.push({id:story.id,key:item.key});continue}\n   bytes+=Number(original.size)||0;";
 if(html.split(auditOld).length!==2)throw Error('TALERA_PAYLOAD_AUDIT_SOURCE_DRIFT');
 html=html.replace(auditOld,()=>auditNew);
 const previewStart="var imageTx=db.transaction('files','readwrite'),imageFinish=done(imageTx);";
 const previewWrite="imageTx.objectStore('files').put({key:files[k].key+PHONE_VARIANT,blob:phoneCopies[k]});";
 if(html.split(previewStart).length!==2||html.split(previewWrite).length!==2)
  throw Error('TALERA_BINARY_PHONE_PREVIEW_SOURCE_DRIFT');
 html=html.replace(previewStart,()=>"const encodedPreview=await taleraPayload.encodeInline({key:files[k].key+PHONE_VARIANT,blob:phoneCopies[k]});\n   "+previewStart);
 return html.replace(previewWrite,()=>"imageTx.objectStore('files').put(encodedPreview);");
}
function appendPayloadCleanup(html){
 const blocks=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter(m=>m[1].includes('talera-memory-store-v1'));
 if(blocks.length!==1)throw Error('TALERA_PAYLOAD_DELETE_STORE_DRIFT:'+blocks.length);
 const block=blocks[0],source=block[2];
 const old="for(const key of gone){files.delete(key);files.delete(key+':phone-v1')}";
 const hits=source.split(old).length-1;
 if(hits!==1)throw Error('TALERA_PAYLOAD_DELETE_SOURCE_DRIFT:'+hits);
 const updated=source.replace(old,()=>old+"\n  taleraPayload.collectUnreferenced(files,()=>{try{files.transaction.abort()}catch(_){}});");
 return html.slice(0,block.index)+block[0].replace(source,()=>updated)+html.slice(block.index+block[0].length);
}

export function preserveOriginalMediaIdsOnEdit(html,serialized=buildEditorLibraryBrowserSources()){
 if(typeof html!=='string'||!html.includes('talera-memory-store-v1'))
  throw Error('TALERA_LIBRARY_EDITOR_SAVE_SOURCE_MISSING');
 const exact=(a,b,label)=>{
  const n=html.split(a).length-1;
  if(n!==1)throw Error('TALERA_LIBRARY_EDITOR_SAVE_DRIFT_'+label+':'+n);
  html=html.replace(a,b);
 };
 const reuseSource="\nconst taleraApplyDraftPhotoText=("+serialized.photoText+");\nconst taleraCheckCompactMediaQuality=("+serialized.compactQuality+");\nconst taleraCompleteLibraryWrite=("+serialized.completeWrite+");\nconst taleraStorageMessage=()=>window.TaleraI18n?.t?.('core.tell.storageFull');\n// The existing account-private catalog and files store own this operation.\n// Match exact bytes AND original File metadata; never merge by name or size.\n// A new occurrence gets a distinct ID within the same story, because the\n// approved narration model uses media IDs to distinguish its frame positions.\nfunction taleraReuseNewOriginals(tx,files,uploads,existing,canonicalIds,phoneCopies,write){\n const reused=new Set(),store=tx.objectStore('files'),stories=tx.objectStore('stories');\n const reserved=new Set(files.map(item=>item.key));\n for(const item of existing?.items||[])reserved.add(item.key);\n const pending=files.map((item,index)=>({item,index})).filter(({index})=>\n  !(existing&&canonicalIds!==undefined&&canonicalIds[index]));\n return new Promise((resolve,reject)=>{\n  let ended=false;\n  const fail=error=>{\n   if(ended)return;ended=true;\n   reject(error);\n   try{tx.abort()}catch(_){} \n  };\n  const done=()=>{\n   if(ended)return;\n   try{Promise.resolve(write(reused)).then(()=>{if(!ended){ended=true;resolve()}},fail)}catch(error){fail(error)}\n  };\n  const safeKind=value=>value==='photo'||value==='video'||value==='audio';\n  const sameMetadata=(a,b)=>{\n   if(!(a instanceof Blob)||!(b instanceof Blob)||a.size!==b.size||a.type!==b.type)return false;\n   const af=typeof File==='function'&&a instanceof File,bf=typeof File==='function'&&b instanceof File;\n   return af===bf&&(!af||(a.name===b.name&&a.lastModified===b.lastModified));\n  };\n  const sameBytes=async(a,b)=>{\n   if(!sameMetadata(a,b))return false;\n   const chunk=4*1024*1024;\n   for(let start=0;start<a.size;start+=chunk){\n    const end=Math.min(a.size,start+chunk);\n    const x=new Uint8Array(await a.slice(start,end).arrayBuffer());\n    const y=new Uint8Array(await b.slice(start,end).arrayBuffer());\n    if(x.length!==end-start||y.length!==x.length)return false;\n    for(let i=0;i<x.length;i++)if(x[i]!==y[i])return false;\n   }\n   return true;\n  };\n  // Every read, reference choice and new story write occurs in the same\n  // readwrite transaction. A concurrent delete/save cannot invalidate it.\n  const req=stories.getAll();\n  req.onerror=()=>fail(req.error||Error('De bibliotheek is niet bereikbaar.'));\n  req.onsuccess=()=>{\n   try{\n    const rows=req.result||[];\n    // An earlier async preflight is not a transaction lock. Never resurrect\n    // a concurrently deleted story or publish an obsolete media selection.\n    if(existing){\n     const current=rows.find(row=>row.id===existing.id);\n     if(!current||JSON.stringify(current)!==JSON.stringify(existing))\n      throw Error('De herinnering is intussen gewijzigd. Open de herinnering opnieuw.');\n    }\n    const candidates=new Map();\n    const compactKeys=new Set(rows.flatMap(story=>(story.items||[]).filter(item=>item?.mediaQuality!=null).map(item=>item.key)));\n    for(const story of rows){\n     if(story.source!=='pwa-local'||story.id===existing?.id)continue;\n     for(const item of story.items||[]){\n      if(typeof item.key!=='string'||!safeKind(item.kind)||compactKeys.has(item.key))continue;\n      const signature=JSON.stringify([item.kind,item.size,item.mime,item.name]);\n      if(!candidates.has(signature))candidates.set(signature,new Set());\n      candidates.get(signature).add(item.key);\n     }\n    }\n    let position=0;\n    const next=()=>{\n     if(ended)return;\n     if(position>=pending.length)return done();\n     const {item,index}=pending[position++];\n     // Compact imports get an independent recovery identity; the existing\n     // physical payload layer can still deduplicate identical bytes.\n     if(item.mediaQuality!=null)return next();\n     const matching=[...(candidates.get(JSON.stringify([item.kind,item.size,item.mime,item.name]))||[])];\n     let cursor=0;\n     const tryCandidate=()=>{\n      while(cursor<matching.length&&reserved.has(matching[cursor]))cursor++;\n      if(cursor>=matching.length)return next();\n      const key=matching[cursor++];\n      taleraPayload.read(store,key,row=>{\n       try{\n        if(!row||Object.keys(row).sort().join(',')!=='blob,key'||\n           !sameMetadata(row.blob,uploads[index]))return tryCandidate();\n        let settled=false,equal=false;\n        sameBytes(row.blob,uploads[index]).then(v=>{equal=v;settled=true},\n         ()=>{settled=true;equal=false});\n        // Keep the transaction alive while checking bounded Blob slices.\n        // Only key-only requests, no repeated large media retrieval.\n        const pulse=()=>{\n         const ping=store.getKey(key);\n         ping.onerror=()=>fail(ping.error||Error('Bibliotheekcontrole onderbroken.'));\n         ping.onsuccess=()=>{\n          try{\n           if(!settled)return pulse();\n           if(!equal||ping.result!==key)return tryCandidate();\n           item.key=key;reserved.add(key);reused.add(index);phoneCopies[index]=null;\n           next();\n          }catch(error){fail(error)}\n         };\n        };\n        pulse();\n       }catch(error){fail(error)}\n      },error=>{\n       if(error?.message==='TALERA_LIBRARY_INVALID_SHARED_ORIGINAL'){\n        console.warn('TALERA_EERDER_ORIGINEEL_NIET_LEESBAAR',error.reason||'invalid-link');tryCandidate();return;\n       }\n       fail(error);\n      });\n     };\n     tryCandidate();\n    };\n    // Verify the existing links again inside the same write transaction.\n    // These requests finish before any new story/file record is written.\n    const retained=files.filter((item,index)=>existing&&canonicalIds!==undefined&&canonicalIds[index]);\n    let checked=0;\n    const checkRetained=()=>{\n     if(checked===retained.length)return next();\n     const item=retained[checked++];\n     taleraPayload.read(store,item.key,row=>{\n      try{\n       const blob=row?.blob;\n       if(!(blob instanceof Blob)||!blob.size||blob.size!==item.size||blob.type!==item.mime)\n        throw Error('Een oorspronkelijk mediabestand is intussen gewijzigd of ontbreekt.');\n       checkRetained();\n      }catch(error){fail(error)}\n     },fail);\n    };\n    checkRetained();\n   }catch(error){fail(error)}\n  };\n });\n}\n";
 const receiptSource="\nconst savedDraftReceipt=("+serialized.receipt+");\n"+`
const taleraRememberSavedDraft=(tx,expected,meta,items)=>(${serialized.writeReceipt})(tx,expected,meta,items,savedDraftReceipt);
`;
 exact("async function save(input,uploads,editId){",reuseSource+receiptSource+"\nasync function save(input,uploads,editId,canonicalIds){\nconst editorDraft=arguments[4];","SAVE_ARG");
 // Text-only edits use the original early-return branch; record the same
 // exact receipt when called by the editor, without changing ordinary saves.
 exact("var db=await open(),tx=db.transaction('stories','readwrite'),finished=done(tx);\n  tx.objectStore('stories').put(updated);await finished;return updated;",
  "var db=await open(),tx=db.transaction(editorDraft?['stories','files']:['stories'],'readwrite'),finished=done(tx);\n  await taleraCompleteLibraryWrite(tx,finished,()=>{tx.objectStore('stories').put(updated);return taleraRememberSavedDraft(tx,editorDraft,updated,updated.items||[])},taleraStorageMessage);return updated;",
  "TEXT_ONLY_RECEIPT");
 exact("if(editId&&(!existing||existing.source!=='pwa-local'))throw Error('Deze herinnering kan niet worden bewerkt.');","if(editId&&(!existing||existing.source!=='pwa-local'))throw Error('Deze herinnering kan niet worden bewerkt.');\n if(existing&&uploads.length&&canonicalIds===undefined)\n  throw Error('De oorspronkelijke media-ID-koppeling ontbreekt. De bestaande herinnering blijft intact.');\n if(existing&&canonicalIds!==undefined){\n  if(!Array.isArray(canonicalIds)||canonicalIds.length!==uploads.length)\n   throw Error('Het oorspronkelijke media-overzicht is onvolledig.');\n  const originals=new Map((existing.items||[]).map(item=>[item.key,item]));\n  const used=new Set();\n  for(let n=0;n<uploads.length;n++){\n   const key=canonicalIds[n];\n   if(key===null||key===undefined)continue;\n   if(typeof key!=='string'||!originals.has(key)||used.has(key))\n    throw Error('Een oorspronkelijk media-ID kan niet veilig worden teruggevonden.');\n   const item=originals.get(key),original=await blob(key);\n   if(item.kind!==typeOf(uploads[n])||item.size!==uploads[n].size||\n      !(original instanceof Blob)||!original.size)\n    throw Error('Het oorspronkelijke mediabestand is niet meer hetzelfde. De herinnering blijft behouden.');\n   used.add(key);\n  }\n }\n","PREFLIGHT_ORIGINAL");
 exact("files.push({key:id+':'+i,kind:kind,name:safeName(f.name||kind),mime:f.type||'',size:f.size});","const mediaKey=existing&&canonicalIds!==undefined?\n   (canonicalIds[i]||id+':new-'+(crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random().toString(36).slice(2))):\n   id+':'+i;\n  files.push({key:mediaKey,kind:kind,name:safeName(f.name||kind),mime:f.type||'',size:f.size});\n  const retainedPlace=existing?.items?.find(x=>x.key===mediaKey);\n  taleraApplyDraftPhotoText(files[files.length-1],retainedPlace,editorDraft,i);\n  const qualityMap=editorDraft?.mediaQualityByDraft;\n  if(qualityMap!==undefined&&(!qualityMap||typeof qualityMap!=='object'||Array.isArray(qualityMap)||!Array.isArray(editorDraft.media)||Object.keys(qualityMap).some(key=>!editorDraft.media.includes(key))))throw Error('TALERA_COMPACT_DRAFT_QUALITY_INVALID');\n  const draftId=editorDraft?.media?.[i];\n  const hasDraftQuality=!!draftId&&qualityMap!==undefined&&Object.hasOwn(qualityMap,draftId);\n  const draftQuality=hasDraftQuality?qualityMap[draftId]:undefined;\n  if(retainedPlace){\n   if(editorDraft&&JSON.stringify(draftQuality??null)!==JSON.stringify(retainedPlace.mediaQuality??null))throw Error('TALERA_COMPACT_DRAFT_QUALITY_CHANGED');\n   if(retainedPlace.mediaQuality!=null)files[files.length-1].mediaQuality=await taleraCheckCompactMediaQuality(retainedPlace.mediaQuality,f,kind);\n  }else if(hasDraftQuality){\n   files[files.length-1].mediaQuality=await taleraCheckCompactMediaQuality(draftQuality,f,kind);\n  }\n  if(retainedPlace?.capturePlace)files[files.length-1].capturePlace=retainedPlace.capturePlace;\n  if(retainedPlace?.manualPhotoLocation)files[files.length-1].manualPhotoLocation=retainedPlace.manualPhotoLocation;\n  if(retainedPlace?.captureLocalityChecked==='offline-locality-v1')files[files.length-1].captureLocalityChecked=retainedPlace.captureLocalityChecked;\n  if(['v1','v2','v3','v4-no-readable-gps','v4-no-place','v5-no-country'].includes(retainedPlace?.capturePlaceChecked))files[files.length-1].capturePlaceChecked=retainedPlace.capturePlaceChecked;","STABLE_KEYS");
 exact("birthYear:Number(input.birthYear)||null,source:'pwa-local'};","birthYear:Number(input.birthYear)||(existing?.birthYear||null),source:'pwa-local'};","PRESERVE_YEAR");
 exact("phoneCopies.push(typeOf(uploads[p])==='photo'?await phoneRendition(uploads[p]):null);","phoneCopies.push(!(existing&&canonicalIds!==undefined&&canonicalIds[p])&&typeOf(uploads[p])==='photo'?await phoneRendition(uploads[p]):null);","NO_COPY_REUSED");
 exact("if(existing)for(var k=0;k<(existing.items||[]).length;k++){","if(existing&&canonicalIds===undefined)for(var k=0;k<(existing.items||[]).length;k++){","KEEP_ORIGINALS");
 // Keep the already approved media-ID-safe editor write compatible with the
 // byte-owned original PHOTO File input of the CURRENT packaged /tell page.
 // The old anonymous reference is retained only for existing source tests.
 // Exactly one writer must be present; ambiguous or changed sources fail closed.
 const pickerWriter="for(var j=0;j<files.length;j++)tx.objectStore('files').put({key:files[j].key,blob:uploads[j]});";
 const ownedWriter="for(var j=0;j<files.length;j++)tx.objectStore('files').put({key:files[j].key,blob:taleraOwnedPhotoUploads[j]});";
 const pickerCount=html.split(pickerWriter).length-1;
 const ownedCount=html.split(ownedWriter).length-1;
 if(pickerCount+ownedCount!==1)
  throw Error('TALERA_LIBRARY_EDITOR_SAVE_DRIFT_ADD_ONLY_NEW:'+(pickerCount+ownedCount));
 const blobArray=ownedCount?'taleraOwnedPhotoUploads':'uploads';
 exact(ownedCount?ownedWriter:pickerWriter,
  "for(var j=0;j<files.length;j++){\n   if(existing&&canonicalIds!==undefined&&canonicalIds[j])continue;\n   const row={key:files[j].key,blob:"+blobArray+"[j]};\n   if(existing&&canonicalIds!==undefined)tx.objectStore('files').add(row);\n   else tx.objectStore('files').put(row);\n  }",
  "ADD_ONLY_NEW");
 // Apply only to the actual original editor transaction, with all existing
 // ID-preservation checks and the existing atomic write callback intact.
 const currentWriter="tx.objectStore('stories').put(meta);\n // Original files are saved atomically, independently of optional renditions.\n for(var j=0;j<files.length;j++){\n   if(existing&&canonicalIds!==undefined&&canonicalIds[j])continue;\n   const row={key:files[j].key,blob:"+blobArray+"[j]};\n   if(existing&&canonicalIds!==undefined)tx.objectStore('files').add(row);\n   else tx.objectStore('files').put(row);\n  }\n await finish;";
 const sharedWriter="await taleraCompleteLibraryWrite(tx,finish,()=>taleraReuseNewOriginals(tx,files,"+blobArray+",existing,canonicalIds,phoneCopies,reused=>{\n tx.objectStore('stories').put(meta);\n const fresh=payloadPlans.filter((plan,j)=>plan&&!reused.has(j));\n return Promise.all([new Promise((resolve,reject)=>taleraPayload.writePlans(tx.objectStore('files'),fresh,resolve,reject)),taleraRememberSavedDraft(tx,editorDraft,meta,files)]);\n }),taleraStorageMessage);";
 exact(currentWriter,sharedWriter,"ATOMIC_NEW_SHARED_ORIGINALS");
 const transactionStart="var db=await open(),tx=db.transaction(['stories','files'],'readwrite'),finish=done(tx);";
 exact(transactionStart,"const payloadPlans=[];\n for(let j=0;j<files.length;j++){\n  payloadPlans.push(existing&&canonicalIds!==undefined&&canonicalIds[j]?null:await taleraPayload.prepare(files[j].key,"+blobArray+"[j]));\n }\n await taleraPayload.verifyBatch(payloadPlans.filter(Boolean));\n"+transactionStart,"PREPARE_SHARED_BYTES_BEFORE_TRANSACTION");
 exact("const title=g.title.trim();const row=await mem.save(","if(!taleraDraftCatalogReadable)throw Error('Concepten konden niet veilig worden geladen. Bestaande concepten blijven behouden.');\n if(g.taleraSavedReceipt){g.existing=g.taleraSavedReceipt.existing;g.canonicalByDraft=g.taleraSavedReceipt.canonicalByDraft;await saveDraft()}\n const title=g.title.trim();\n await queue;\n const editorDraft=snapshot().find(d=>d.id===g.id);\n if(!editorDraft)throw Error('Concept is niet volledig opgeslagen. De herinnering blijft intact.');\n const canonicalIds=g.existing?(()=>{\n  if(!g.canonicalByDraft||typeof g.canonicalByDraft!=='object')\n   throw Error('Deze oudere conceptbewerking bevat geen veilige media-ID-koppelingen. De bestaande herinnering blijft intact.');\n  return [...g.media,...(g.voice?[g.voice]:[])].map(id=>g.canonicalByDraft[id]||null);\n })():undefined;\n const row=await mem.save(","EDITOR_IDS");
 exact("},uploads,g.existing||undefined);const persisted=await mem.get(row.id);","},uploads,g.existing||undefined,canonicalIds,editorDraft);\n if(row?.items?.length===[...g.media,...(g.voice?[g.voice]:[])].length){\n  const ids=[...g.media,...(g.voice?[g.voice]:[])];\n  Object.defineProperty(g,'taleraSavedReceipt',{configurable:true,writable:true,value:{existing:row.id,canonicalByDraft:Object.fromEntries(ids.map((id,i)=>[id,row.items[i].key]))}});\n }\n const persisted=await mem.get(row.id);","EDITOR_SAVE_FOURTH_ARG");
 exact("await taleraV61PersistMediaIds(g,persisted);","const persistedMatchesPlacement=JSON.stringify(persisted)===JSON.stringify(row);const verifiedStory=await taleraV61PersistMediaIds(g,persisted);","VERIFIED_PLACEMENT_ROW");
 const cleanup="const remove=[...g.media,...(g.voice?[g.voice]:[])];groups=groups.filter(x=>x!==g);try{await saveDraft()}catch(cleanupError){console.warn('Herinnering geplaatst, conceptopruiming wordt later herhaald.',cleanupError)}try{await deleteFiles([...remove,...remove.map(id=>'preview:'+id)])}catch(e){console.warn('Opruimen kan later',e)}remove.forEach(id=>{revoke(id);assets.delete(id)});";
 exact(cleanup,`// The story and its linked receipt have already committed. Never rewrite
 // the complete catalog or remove media in a separate unguarded operation.
 try{
  await queue;await savingOriginals;
  const receipt=g.taleraSavedReceipt&&{...editorDraft,...g.taleraSavedReceipt};
  const current=snapshot().find(d=>d.id===g.id);
  if(receipt&&JSON.stringify(current)===JSON.stringify(receipt)){
   taleraRetirement=(async()=>{
    // The receipt and current editor snapshot are identical. An optional
    // background enrichment can legitimately change the stored story
    // between placement and retirement. Keep the strict fast path; when
    // it refuses, use the existing complete content-and-byte comparison,
    // under the same library transaction. Never bypass a changed draft.
    let retired=false;
    if(persistedMatchesPlacement&&verifiedStory&&verifiedStory.id===receipt.existing)
     retired=await mem.draftDiscardSavedEdit(receipt,verifiedStory);
    if(!retired&&JSON.stringify(snapshot().find(d=>d.id===g.id))===JSON.stringify(receipt))
     retired=await mem.draftDiscardCompletedEdit(receipt);
    if(!retired)return false;
    groups=groups.filter(d=>d.id!==g.id);
    for(const id of [...g.media,...(g.voice?[g.voice]:[])]){
     if(groups.some(other=>other.media.includes(id)||other.voice===id))continue;
     revoke(id);assets.delete(id);previewBlobs.delete(id);
    }
    return true;
   })().finally(()=>{taleraRetirement=null});
   await taleraRetirement;
  }
 }catch(cleanupError){console.warn('TALERA_DRAFT_RETIREMENT_RETRY',cleanupError)}
 `,"ATOMIC_PLACED_DRAFT_RETIREMENT");
 exact("window.TaleraMemories={save:save,","async function setNarrationCuesForStory(storyId,cues){\n const story=await get(storyId);\n if(!story||story.source!=='pwa-local'||!Array.isArray(cues))\n  throw Error('Het vertelplan kan niet veilig aan deze herinnering worden gekoppeld.');\n const updated={...story,narrationCues:cues,narrationSchema:'media-id-v1'};\n const db=await open(),tx=db.transaction('stories','readwrite'),finished=done(tx);\n await taleraCompleteLibraryWrite(tx,finished,()=>{tx.objectStore('stories').put(updated)},taleraStorageMessage);\n return updated;\n}\nwindow.TaleraMemories={save:save,updateCues:setNarrationCuesForStory,","CUE_WRITER_LIBRARY_OWNER");
 exact("const updated={...persisted,narrationCues:mapped,narrationSchema:'media-id-v1'};\n  const db=await dbOpen();\n  try{\n    const tx=db.transaction('stories','readwrite'),complete=done(tx);\n    tx.objectStore('stories').put(updated);\n    await complete;\n  }finally{db.close()}","await mem.updateCues(persisted.id,mapped);","CUE_EDITOR_WRITES_THROUGH_LIBRARY");
 // An unreadable earlier alias must not make an independent picker unusable.
 // Temporary acceptance diagnosis only: allowlisted reason codes in the existing warning,
 // no IDs, filenames, GPS or media. Remove the suffix after the actual device cause is resolved.
 // Duplicate review is advisory. Strict original reads, actual content-
 // addressed writes and backup remain fail closed; earlier records stay intact.
 exact("async function duplicateIndex(){\n const known=new Map();",
  "async function duplicateIndex(){\n const known=new Map();\n known.unreadableOriginals=0;known.unreadableReasons=new Set();",
  "DUPLICATE_REVIEW_INCOMPLETE_COUNTER");
 exact("if(!hash){\n    const blob=await mem.blob(item.key);\n    if(!blob)continue;",
  "if(!hash){\n    let blob;\n    try{blob=await mem.blob(item.key)}catch(error){\n"+
  "     if(error?.message!=='TALERA_LIBRARY_INVALID_SHARED_ORIGINAL')throw error;\n"+
  "     known.unreadableOriginals++;const reason=['invalid-format','binary-parts-shape','binary-length','logical-metadata','materialized-file-metadata','inline-row-shape','payload-shape','logical-link-shape','missing-payload','logical-link-key','unverified-catalog','unverified-payload'].includes(error.reason)?error.reason:'invalid-link';known.unreadableReasons.add(reason);console.warn('TALERA_EERDER_ORIGINEEL_NIET_LEESBAAR',reason);continue;\n"+
  "    }\n    if(!blob)continue;",
  "DUPLICATE_REVIEW_INDEPENDENT_NEW_MEDIA");
 exact("const existing=await duplicateIndex();",
  "const existing=await duplicateIndex();\n  const reportIncompleteReview=()=>{if(existing.unreadableOriginals)showError('De nieuwe beelden zijn als concept opgeslagen. Een eerder mediabestand kon niet worden gecontroleerd op dubbelingen. Dat bestand is niet gewijzigd. Tijdelijke diagnose: '+[...existing.unreadableReasons].sort().join(', ')+'.');};",
  "DUPLICATE_REVIEW_EXISTING_WARNING");
 const completedImport="saved.then(()=>{importsPending=Math.max(0,importsPending-1);notifyImportStatus()})";
 const completedCount=html.split(completedImport).length-1;
 if(completedCount!==2)throw Error('TALERA_DUPLICATE_REVIEW_IMPORT_COMPLETION_DRIFT:'+completedCount);
 html=html.replaceAll(completedImport,()=>completedImport.replace('notifyImportStatus()','notifyImportStatus();reportIncompleteReview()'));
 // Editor concept writes are now owned by the SAME account-local library.
 // Existing keys, stored Blob values and transaction semantics stay identical.
 exact("window.TaleraMemories={save:save,updateCues:setNarrationCuesForStory,",
   "async function writeDraftRows(rows,onProgress){\n"+
   " if(!Array.isArray(rows)||rows.some(x=>!Array.isArray(x)||x.length!==2||typeof x[0]!=='string'||!x[0]))\n"+
   "  throw Error('Ongeldige conceptbestanden voor de bibliotheek.');\n"+
   " if(!rows.length)return;\n"+
   " const encoded=[];\n"+
   " for(const [key,value] of rows)encoded.push(await taleraPayload.encodeInline({key,blob:value},typeof onProgress==='function'?(done,total)=>onProgress(key,done,total):undefined));\n"+
   " const db=await open(),tx=db.transaction('files','readwrite'),finished=done(tx);\n"+
   " await taleraCompleteLibraryWrite(tx,finished,()=>{for(const row of encoded)tx.objectStore('files').put(row)},taleraStorageMessage);\n"+
   "}\n"+
   "async function deleteDraftKeys(keys){\n"+
   " if(!Array.isArray(keys)||keys.some(key=>typeof key!=='string'||!key))\n"+
   "  throw Error('Ongeldige conceptsleutels voor de bibliotheek.');\n"+
   " if(!keys.length)return;\n"+
   " const db=await open(),tx=db.transaction('files','readwrite'),finished=done(tx);\n"+
   " for(const key of keys)tx.objectStore('files').delete(key);\n"+
   " await finished;\n"+
   "}\n"+
   "const taleraReadEditorDraftPayload=("+serialized.readDraft+");\n"+
   "async function readDraftPayload(manifestKey,prefix){\n"+
   " if(typeof manifestKey!=='string'||!manifestKey||typeof prefix!=='string'||!prefix)throw Error('Ongeldige conceptverwijzing voor de bibliotheek.');\n"+
   " return taleraReadEditorDraftPayload(await open(),manifestKey,prefix,taleraPayload.decodeInline);\n"+
   "}\n"+
   "window.TaleraMemories={save:save,updateCues:setNarrationCuesForStory,"+
   "draftWriteRows:writeDraftRows,draftDeleteKeys:deleteDraftKeys,draftReadPayload:readDraftPayload,",
   "DRAFT_LIBRARY_OWNER");
 exact("async function writeFiles(entries){const db=await dbOpen();try{const t=db.transaction('files','readwrite'),d=done(t);for(const [id,file] of entries)t.objectStore('files').put({key:PREFIX+id,blob:file});await d}finally{db.close()}}",
   "let taleraDraftCatalogReadable=false;\nasync function writeFiles(entries,onProgress){if(!taleraDraftCatalogReadable)throw Error('Concepten konden niet veilig worden geladen. Bestaande concepten blijven behouden.');return mem.draftWriteRows(entries.map(([id,file])=>[PREFIX+id,file]),typeof onProgress==='function'?(key,done,total)=>onProgress(key.slice(PREFIX.length),done,total):undefined)}",
   "DRAFT_WRITE_GATEWAY");
 exact("async function deleteFiles(ids){if(!ids.length)return;const db=await dbOpen();try{const t=db.transaction('files','readwrite'),d=done(t);ids.forEach(id=>t.objectStore('files').delete(PREFIX+id));await d}finally{db.close()}}",
   "async function deleteFiles(ids){if(!taleraDraftCatalogReadable)throw Error('Concepten konden niet veilig worden geladen. Bestaande concepten blijven behouden.');return mem.draftDeleteKeys(ids.map(id=>PREFIX+id))}",
   "DRAFT_DELETE_GATEWAY");
 exact("async function readDraft(){const db=await dbOpen();try{const t=db.transaction('files','readonly'),s=t.objectStore('files');const m=await new Promise(res=>{const r=s.get(MANIFEST);r.onsuccess=()=>res(r.result);r.onerror=()=>res(null)});const a=Array.isArray(m&&m.blob)?m.blob:[];const ids=[...new Set(a.flatMap(g=>[...(g.media||[]),...(g.voice?[g.voice]:[])]))];const t2=db.transaction('files','readonly'),s2=t2.objectStore('files');const r=await Promise.all(ids.map(id=>new Promise(res=>{const q=s2.get(PREFIX+id);q.onsuccess=()=>res([id,q.result&&q.result.blob]);q.onerror=()=>res([id,null])})));r.forEach(([id,f])=>{if(f)assets.set(id,f)});const thumbTx=db.transaction('files','readonly'),thumbStore=thumbTx.objectStore('files');const found=await Promise.all(ids.map(id=>new Promise(res=>{const r=thumbStore.get(PREFIX+'preview:'+id);r.onsuccess=()=>res([id,r.result?.blob]);r.onerror=()=>res([id,null])})));found.forEach(([id,f])=>{if(f)previewBlobs.set(id,f)});groups=a.map(g=>({...g,media:(g.media||[]).filter(id=>assets.has(id)),voice:assets.has(g.voice)?g.voice:''})).filter(g=>g&&g.id)}finally{db.close()}}","async function readDraft(){\n taleraDraftCatalogReadable=false;\n let {catalog,originals,previews}=await mem.draftReadPayload(MANIFEST,PREFIX);\n const completed=new Set();\n if(!new URLSearchParams(location.search).has('edit')&&typeof mem.draftDiscardCompletedEdit==='function'){\n  for(const draft of catalog){\n   if(!draft?.existing||!draft.canonicalByDraft)continue;\n   try{if(await mem.draftDiscardCompletedEdit(draft))completed.add(draft.id)}catch(_){}\n  }\n }\n if(completed.size)({catalog,originals,previews}=await mem.draftReadPayload(MANIFEST,PREFIX));\n originals.forEach(([id,f])=>{if(f)assets.set(id,f)});\n const taleraValidPoster=("+serialized.poster+");\n await Promise.all(previews.map(async ([id,f])=>{const original=assets.get(id);const video=original&&(String(original.type).startsWith('video/')||/\\.(mp4|mov|m4v|webm|avi|3gp)$/i.test(original.name||''));if(f&&(!video||(mem.isProvenVideoPoster&&await mem.isProvenVideoPoster(f))))previewBlobs.set(id,f)}));\n // The canonical cache wins, even when a persisted editor draft has its own JPEG.\n await Promise.all(catalog.flatMap(g=>g.existing&&g.canonicalByDraft?(g.media||[]).map(async id=>{\n  const original=assets.get(id),key=g.canonicalByDraft[id];\n  if(!original||typeof key!=='string'||!key||!(String(original.type).startsWith('video/')||/\\.(mp4|mov|m4v|webm|avi|3gp)$/i.test(original.name||'')))return;\n  try{const poster=await mem.blob(key+':phone-v1');if(await taleraValidPoster(poster))previewBlobs.set(id,poster)}catch(_){}\n }):[]));\n groups=catalog.map(g=>({...g,media:[...g.media],voice:g.voice||''}));\n taleraDraftCatalogReadable=true;\n}","DRAFT_READ_GATEWAY");
 exact("async function loadDuplicateCache(){\n if(taleraDuplicateCache)return taleraDuplicateCache;\n const db=await dbOpen();\n try{const req=db.transaction('files','readonly').objectStore('files').get(PREFIX+'duplicate-index-v7');\n const row=await new Promise((res,rej)=>{req.onsuccess=()=>res(req.result);req.onerror=()=>rej(req.error)});\n taleraDuplicateCache=row&&typeof row.blob==='object'&&!Array.isArray(row.blob)?row.blob:{};return taleraDuplicateCache;\n }finally{db.close()}\n}","async function loadDuplicateCache(){\n if(taleraDuplicateCache)return taleraDuplicateCache;\n const cached=await mem.blob(PREFIX+'duplicate-index-v7');\n taleraDuplicateCache=cached&&typeof cached==='object'&&!Array.isArray(cached)?cached:{};\n return taleraDuplicateCache;\n}","DUPLICATE_INDEX_READ_GATEWAY");

 // Expose the existing complete-delete action in the original signed-in editor.
 // The published ID comes from the current editor group, never from an arbitrary
 // URL alone. The unchanged library owns the atomic deletion and media cleanup.
 return installOriginalPayloadReader(appendPayloadCleanup(exposeCompleteMemoryDelete(relocateApprovedDeletionIntoLibrary(installStorageSafeDraftWrites(html)))),serialized.payload);
}
// The same editor queue owns the draft catalogue and new original media.
// A single atomic transaction saves both; a failed attempt leaves the
// prior stored catalogue intact and retains the new media in this session.
export function installStorageSafeDraftWrites(html){
 const exact=(from,to,label)=>{
  if(html.split(from).length!==2)throw Error('TALERA_DRAFT_STORAGE_DRIFT_'+label);
  html=html.replace(from,()=>to);
 };
 const previous="function saveDraft(){const data=snapshot();queue=queue.catch(()=>{}).then(()=>savingOriginals).then(()=>writeFiles([[ 'manifest',data ]]));queue.then(()=>{if($('draft'))$('draft').textContent='Concept bewaard op dit toestel'}).catch(e=>{if($('draft'))$('draft').textContent='Concept niet bewaard';showError('Concept kon niet worden bewaard: '+e.message)});return queue}";
 exact(previous,String.raw`let taleraRetirement=null;
const taleraPendingDraftOriginals=new Map();
let taleraStorageRetryNeeded=false;
const taleraDraftCopy=(key,fallback,args)=>window.TaleraI18n?.t?.(key,args)??fallback;
function taleraDraftStatus(key,fallback){const node=$('draft');if(!node)return;const i18n=window.TaleraI18n;if(typeof i18n?.setText==='function')i18n.setText(node,key);else node.textContent=fallback}
function taleraDraftPendingText(){
 return taleraDraftCopy('core.tell.storagePending','Het concept is nog niet bewaard. Laat dit scherm open en probeer opnieuw.');
}
function taleraDraftErrorText(error,context='save'){
 const full=error?.name==='QuotaExceededError';
 if(context==='import')return full?taleraDraftCopy('core.tell.storageImportFull','Niet genoeg opslagruimte. Laat TALERA open en probeer opnieuw.'):taleraDraftCopy('core.tell.storageImportPending','Het concept is nog niet bewaard. Laat dit scherm open en probeer opnieuw.');
 if(context==='retry')return full?taleraDraftCopy('core.tell.storageRetryFull','Niet genoeg opslagruimte. Laat TALERA open en probeer opnieuw.'):taleraDraftCopy('core.tell.storageRetryPending','Het concept is nog niet bewaard. Laat dit scherm open en probeer opnieuw.');
 return full?taleraDraftCopy('core.tell.storageFull','Niet genoeg opslagruimte. Laat TALERA open en probeer opnieuw.'):taleraDraftPendingText();
}
function saveDraft(entries=[],onProgress){
 if(!Array.isArray(entries))entries=[];
 if(taleraRetirement)return taleraRetirement.then(()=>saveDraft(entries,onProgress));
 for(const [id,file] of entries)taleraPendingDraftOriginals.set(id,file);
 const data=snapshot();
 const ids=new Set(data.flatMap(g=>[...g.media,...(g.voice?[g.voice]:[])]));
 queue=queue.catch(()=>{}).then(async()=>{
  const pending=[...taleraPendingDraftOriginals].filter(([id])=>ids.has(id));
  // A normal text edit must not keep retrying many large media after failure.
  // Explicit media import/recording or the existing retry action can retry.
  if(pending.length&&!entries.length)throw Error(taleraDraftPendingText());
  await writeFiles([...pending,['manifest',data]],onProgress);
  for(const [id,file] of pending)if(taleraPendingDraftOriginals.get(id)===file)taleraPendingDraftOriginals.delete(id);
 });
 savingOriginals=queue;
 queue.then(()=>{taleraStorageRetryNeeded=false;taleraDraftStatus('core.tell.draftStatus.saved',${JSON.stringify(languageCatalog.nl['core.tell.draftStatus.saved'])})}).catch(e=>{
  taleraStorageRetryNeeded=true;taleraDraftStatus('core.tell.draftStatus.notSaved',${JSON.stringify(languageCatalog.nl['core.tell.draftStatus.notSaved'])});
  showError(taleraDraftErrorText(e));
 });
 return queue;
}`,'ATOMIC_MANIFEST');
 // The live, approved progress overlay and the raw reference tests use the
 // same draft queue; retain its copy callback and never claim progress 100
 // until the catalogue and newly copied bytes have committed together.
 const importOld='savingOriginals=savingOriginals.then(()=>writeFiles(entries));';
 const importLive='savingOriginals=savingOriginals.then(()=>writeFiles(entries,taleraBatchCopied));';
 const importAnchor=html.includes(importLive)?importLive:importOld;
 if(html.split(importAnchor).length!==3)throw Error('TALERA_DRAFT_STORAGE_IMPORT_COUNT');
 html=html.replaceAll(new RegExp(importAnchor.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*const saved=saveDraft\\(\\);','g'),
  ()=> 'const saved=saveDraft(entries'+(importAnchor===importLive?',taleraBatchCopied':'')+');');
 exact("if(groups.length&&/niet veilig opgeslagen|kon niet worden bewaard|Opslaan mislukt|Opslaan nog niet gelukt|Opslagfout|Nog niet geplaatst|Concept niet bewaard/i.test(s))",
 "if(groups.length&&(taleraStorageRetryNeeded||/niet veilig opgeslagen|kon niet worden bewaard|Opslaan mislukt|Opslaan nog niet gelukt|Opslagfout|Nog niet geplaatst|Concept niet bewaard/i.test(s)))",'RETRY_VISIBILITY');
 exact("button.textContent='Opnieuw opslaan';button.style.cssText=","button.textContent=taleraDraftCopy('core.tell.storageRetryButton','Opnieuw proberen');button.style.cssText=",'RETRY_TEXT');
 // Preserve the in-memory unsaved selection, so the existing retry can use
 // the exact same originals rather than asking the user to select them again.
 exact("        target.media=prior;\n        showError('De toegevoegde beelden zijn nog niet veilig bewaard: '+e.message);",
 "        showError('De originelen of het concept zijn nog niet veilig opgeslagen: '+e.message);",'APPEND_RETRY');
 const importFailure="showError('De originelen of het concept zijn nog niet veilig opgeslagen: '+e.message)";
 if(html.split(importFailure).length!==3)throw Error('TALERA_DRAFT_STORAGE_IMPORT_FAILURE_COUNT');
 html=html.replaceAll(importFailure,()=> "showError(taleraDraftErrorText(e,'import'))");
 // The original retry assumed every IndexedDB record had .blob, which is
 // no longer true of the existing binary compatibility adapter. Use the
 // already account-scoped library contract and check exact bytes.
 const begin=html.indexOf('async function retryTaleraSave(){');
 const end=html.indexOf('function originalUrl(id)',begin);
 if(begin<0||end<=begin||html.indexOf('async function retryTaleraSave(){',begin+1)!==-1)
  throw Error('TALERA_DRAFT_STORAGE_RETRY_SOURCE_DRIFT');
 const retry=String.raw`async function taleraSameDraftBytes(a,b){
 if(!(a instanceof Blob)||!(b instanceof Blob)||a.size!==b.size||a.type!==b.type)return false;
 const af=typeof File==='function'&&a instanceof File,bf=typeof File==='function'&&b instanceof File;
 if(af!==bf||af&&(a.name!==b.name||a.lastModified!==b.lastModified))return false;
 for(let i=0;i<a.size;i+=4194304){
  const end=Math.min(i+4194304,a.size),x=new Uint8Array(await a.slice(i,end).arrayBuffer()),y=new Uint8Array(await b.slice(i,end).arrayBuffer());
  if(x.length!==y.length)return false;
  for(let j=0;j<x.length;j++)if(x[j]!==y[j])return false;
 }
 return true;
}
let taleraDraftRetryActive=false;
async function retryTaleraSave(){
 if(taleraDraftRetryActive||importsPending||recorder&&recorder.state!=='inactive')return;
 taleraDraftRetryActive=true;
 busy('TALERA veilig bewaren','Originele bestanden en concept controleren');
 try{
  await queue.catch(()=>{});
  const expected=snapshot(),ids=[...new Set(expected.flatMap(g=>[...g.media,...(g.voice?[g.voice]:[])]))],missing=[];
  for(const id of ids){
   const source=assets.get(id);
   if(!(source instanceof Blob)||!source.size)throw Error(taleraDraftPendingText());
   const stored=await mem.blob(PREFIX+id);
   if(stored===null)missing.push([id,source]);
   else{
    if(!await taleraSameDraftBytes(stored,source))throw Error(taleraDraftPendingText());
    if(taleraPendingDraftOriginals.get(id)===source)taleraPendingDraftOriginals.delete(id);
   }
  }
  // Do not publish a stale snapshot if editing changed during readback.
  if(JSON.stringify(snapshot())!==JSON.stringify(expected))throw Error(taleraDraftPendingText());
  await saveDraft(missing);
  const checked=await mem.draftReadPayload(MANIFEST,PREFIX);
  if(JSON.stringify(checked.catalog)!==JSON.stringify(expected))throw Error(taleraDraftPendingText());
  const byId=new Map(checked.originals);
  for(const [id,source] of missing)if(!await taleraSameDraftBytes(byId.get(id),source))throw Error(taleraDraftPendingText());
  errorMsg='';const node=$('error');
  if(node){node.hidden=false;node.textContent=taleraDraftCopy('core.tell.storageRetrySaved','Het concept en de originele bestanden zijn gecontroleerd en bewaard.');node.style.color='#205c4d'}
  taleraDraftStatus('core.tell.draftStatus.retrySaved',${JSON.stringify(languageCatalog.nl['core.tell.draftStatus.retrySaved'])});notifyImportStatus();
 }catch(e){taleraStorageRetryNeeded=true;showError(taleraDraftErrorText(e,'retry'))}
 finally{taleraDraftRetryActive=false;clearBusy()}
}
`;
 html=html.slice(0,begin)+retry+html.slice(end);
 // Only the existing fully localized native recorder (the raw source test
 // harness evaluates the library script, not the untransformed recorder).
 const recStart=html.indexOf('function openZeroPlayer(g){'),recEnd=html.indexOf('function review(g){',recStart);
 if(recStart<0||recEnd<=recStart)throw Error('TALERA_DRAFT_STORAGE_RECORDER_SOURCE_DRIFT');
 let rec=html.slice(recStart,recEnd);
 if(rec.includes('let saved=false;s.saving=true;syncRecorderActions()')){
  const recExact=(from,to,label)=>{
   if(rec.split(from).length!==2)throw Error('TALERA_DRAFT_STORAGE_RECORDER_'+label);
   rec=rec.replace(from,()=>to);
  };
  recExact('if(openingMic||s.saving)return;','if(openingMic||s.saving)return;\n    if(s.pendingVoiceRetry){exitAfterSave=true;void s.pendingVoiceRetry();return}','FINISH_RETRY');
  recExact('start.onclick=async()=>{','start.onclick=async()=>{\n    if(s.pendingVoiceRetry){await s.pendingVoiceRetry();return}','START_RETRY');
  const from=rec.indexOf('        const old={voice:g.voice,cues:g.voiceCues,duration:g.voiceDurationMs,wave:g.voiceWave};');
  const to=rec.indexOf('\n      };\n      r.start(1000);',from);
  if(from<0||to<=from)throw Error('TALERA_DRAFT_STORAGE_RECORDER_SAVE_BODY');
  const prior=rec.slice(from,to);
  if(!prior.includes('await writeFiles([[id,file]])')||!prior.includes('await saveDraft()')||!prior.includes('recordRestoreFailure')||!prior.includes('exitAfterSave&&saved'))
   throw Error('TALERA_DRAFT_STORAGE_RECORDER_SAVE_ANCHOR');
  const save=String.raw`        const oldVoice=g.voice,cues=s.cues.map(c=>({...c}));
        // Keep the exact newly recorded File and its cue list in RAM.
        // Write the new voice and updated draft manifest in one transaction.
        s.parts=[];
        assets.set(id,file);
        g.voice=id;g.voiceCues=cues;g.voiceDurationMs=duration;g.voiceWave=[];
        const tryVoiceSave=async()=>{
          if(s.saving&&s.pendingVoiceRetry)return;
          s.saving=true;syncRecorderActions();start.disabled=true;window.TaleraI18n.setText(start,'core.tell.recordSave');feedback('');
          let committed=false;
          try{
            await saveDraft([[id,file]]);
            committed=true;saved=true;finishedRecording=true;s.pendingVoiceRetry=null;
            preview.src=originalUrl(id);playback.hidden=false;feedback('');
            if(oldVoice&&oldVoice!==id){try{await deleteFiles([oldVoice]);revoke(oldVoice);assets.delete(oldVoice)}catch(e){}}
          }catch(e){
            if(!committed){
              // The prior stored voice and catalogue still exist, the new
              // voice is retryable until this browser session is closed.
              s.pendingVoiceRetry=tryVoiceSave;
              preview.src=originalUrl(id);playback.hidden=false;
              feedback(taleraDraftCopy('core.tell.storageVoicePending','De opname is nog niet bewaard. Houd TALERA open en probeer opnieuw.'));
            }else{feedback(String(e?.message||e))}
          }finally{
            s.saving=false;
            window.TaleraI18n.setText(start,s.pendingVoiceRetry?'core.tell.storageVoiceRetryButton':'core.tell.recordStart3');
            start.disabled=false;ensureVoiceOrb(!g.voice);if(g.voice)previewTick();syncRecorderActions();
            const returnToEditor=exitAfterSave&&saved;exitAfterSave=false;if(returnToEditor)finish();
          }
        };
        s.saving=false;
        await tryVoiceSave();`;
  rec=rec.slice(0,from)+save+rec.slice(to);
  html=html.slice(0,recStart)+rec+html.slice(recEnd);
 }
 return html;
}

export function exposeCompleteMemoryDelete(html){
 const start=html.indexOf('function setupV20Tags(g,details){');
 const end=html.indexOf('}function setupV10(',start);
 if(start<0||end<=start)throw Error('TALERA_EDITOR_DELETE_UI_SOURCE_DRIFT');
 const section=html.slice(start,end+1);
 const anchor=' details.append(box);';
 if(section.split(anchor).length!==2||html.includes('talera-delete-published-memory'))
  throw Error('TALERA_EDITOR_DELETE_UI_ANCHOR_DRIFT');
 // Only the two previously shared error positions and the absent-title label
 // use this generated snapshot. No separate editable dictionary; a blank Dutch
 // master disables the corresponding copy in every language.
 const copyKeys=['core.editor.deleteUnavailable','core.editor.deleteFailure','core.editor.failedEditFallbackTitle'];
 const copyPacks=Object.fromEntries(Object.entries(languageCatalog).map(([lang,pack])=>[lang,Object.fromEntries(copyKeys.map(key=>{
  const master=languageCatalog.nl[key];
  if(typeof master!=='string')throw Error('TALERA_DELETE_LANGUAGE_MASTER_MISSING '+key);
  return [key,master.trim()?(pack[key]??languageCatalog.en[key]??master):''];
 }))]));
 const action=String.raw`
 // Central text lookup for the separate error positions. Preserve the
 // pre-engine path using the same Dutch-anchored generated language subset.
 const taleraDeleteCopyPacks=${JSON.stringify(copyPacks).replace(/</g,'\\u003c')};
 const taleraDeleteCopy=(key,params={})=>{
  const api=window.TaleraI18n;
  if(api?.t)return api.t(key,params);
  const lang=String(document.documentElement.lang||'nl').slice(0,2);
  return (taleraDeleteCopyPacks[lang]?.[key]??taleraDeleteCopyPacks.en[key]??'').replace(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g,(whole,name)=>Object.hasOwn(params,name)?String(params[name]):whole);
 };
 // The same existing menu is available on a failed explicit edit load.
 function taleraMountPublishedDelete(id,box,isCurrent,fallback=false){
  if(typeof id!=='string'||!/^local-[a-z0-9-]+$/i.test(id)||!isCurrent())return;
  const requested=new URLSearchParams(location.search).get('edit');
  if(requested&&requested!==id)return;
  const strings=${JSON.stringify(Object.fromEntries(Object.entries(languageCatalog).map(([l,p])=>[l,[p['core.editor.deleteButton'],p['core.editor.deleteConfirm']]])))};
  const lang=String(window.TaleraI18n?.language||document.documentElement.lang||'nl').slice(0,2);
  const labels=strings[lang]||strings.en;
  const optionsLabels=${JSON.stringify(Object.fromEntries(Object.entries(languageCatalog).map(([l,p])=>[l,p['core.editor.optionsAria']])))};
  const menu=document.createElement('div');
  menu.className='talera-editor-memory-options';
  menu.style.cssText='position:absolute;right:0;top:0;z-index:30;width:44px;height:44px;';
  const toggle=document.createElement('button');
  toggle.type='button';toggle.className='talera-editor-memory-options-toggle';
  toggle.setAttribute('aria-label',optionsLabels[lang]||optionsLabels.en);
  toggle.setAttribute('aria-expanded','false');
  toggle.setAttribute('aria-controls','talera-editor-memory-options-panel');
  toggle.style.cssText='display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:transparent;color:#476376;font:700 23px/1 system-ui;cursor:pointer;';
  toggle.textContent='⋯';
  const panel=document.createElement('div');
  panel.id='talera-editor-memory-options-panel';panel.hidden=true;
  panel.style.cssText='position:absolute;top:44px;right:0;width:max-content;max-width:calc(100vw - 32px);background:#fff;border:1px solid #dbe4ef;border-radius:12px;box-shadow:0 4px 14px #0b1d401c;padding:4px;box-sizing:border-box;';
  const button=document.createElement('button');
  button.type='button';button.className='talera-delete-published-memory';
  button.textContent=labels[0];
  button.style.cssText='display:block;min-height:44px;max-width:100%;padding:10px 12px;border:0;border-radius:8px;background:transparent;color:#a52229;font:inherit;font-size:14px;font-weight:600;text-align:left;cursor:pointer;';
  panel.append(button);menu.append(toggle,panel);
  let busy=false;
  const closeMenu=()=>{
   panel.hidden=true;toggle.setAttribute('aria-expanded','false');
   document.removeEventListener('pointerdown',outside,true);
   document.removeEventListener('keydown',escape,true);
  };
  const outside=event=>{if(!menu.contains(event.target)||!menu.isConnected)closeMenu()};
  const escape=event=>{if(event.key==='Escape'){closeMenu();toggle.focus()}};
  toggle.addEventListener('click',event=>{
   event.preventDefault();event.stopPropagation();
   if(busy)return;
   if(!panel.hidden){closeMenu();return}
   panel.style.top='44px';panel.style.bottom='auto';
   panel.hidden=false;toggle.setAttribute('aria-expanded','true');
   // Keep the existing overlay within the mobile editor scrollport.
   // If its usual lower placement would be clipped, open above the dots.
   // The editor's layout and all existing deletion handlers stay unchanged.
   const scroll=menu.closest('.talera-memory-scroll');
   if(scroll){
    const bounds=scroll.getBoundingClientRect(),anchor=menu.getBoundingClientRect(),height=panel.getBoundingClientRect().height;
    if(anchor.bottom+height>bounds.bottom&&anchor.top-height>=bounds.top){
     panel.style.top='auto';panel.style.bottom='44px';
    }
   }
   document.addEventListener('pointerdown',outside,true);
   document.addEventListener('keydown',escape,true);
  });
  button.addEventListener('click',async event=>{
   event.preventDefault();event.stopPropagation();
   if(busy||panel.hidden||!button.isConnected||!isCurrent())return;
   closeMenu();
   const store=window.TaleraMemories,remove=window.__taleraV9FullDelete;
   if(typeof store?.get!=='function'||typeof remove!=='function'){
    window.alert(taleraDeleteCopy('core.editor.deleteUnavailable'));return;
   }
   busy=true;button.disabled=true;toggle.disabled=true;
   const work=button.closest('.work.talera-r16-editor');
   let locked=false;
   try{
    const row=await store.get(id);
    if(!button.isConnected||!isCurrent()||!row||row.id!==id||row.source!=='pwa-local')
     throw Error('TALERA_DELETE_TARGET_NOT_CURRENT');
    if(!window.confirm(labels[1]))return;
    if(work){work.inert=true;locked=true;}
    await remove(id);
    if(await store.get(id))throw Error('TALERA_DELETE_READBACK_FAILED');
    // Leave the deleted draft/editor route, not the original presentation.
    location.replace('/mijn-leven');
   }catch(_){window.alert(taleraDeleteCopy('core.editor.deleteFailure'));}
   finally{
    if(locked&&work)work.inert=false;
    busy=false;button.disabled=false;toggle.disabled=false;
   }
  });
  if(fallback){
   if(!box.isConnected||!isCurrent()||document.querySelector('.talera-editor-memory-options'))return;
   menu.style.cssText='position:relative;margin:12px 0 0 auto;width:44px;height:44px;z-index:30;';
   box.append(menu);
   return;
  }
  requestAnimationFrame(()=>{
   const work=box.closest('.work.talera-r16-editor');
   const heading=work?.querySelector('.talera-v14-heading');
   const title=heading?.querySelector('#title');
   if(!box.isConnected||!work||!heading||!title||!isCurrent()||
      work.querySelector('.talera-editor-memory-options'))return;
   // Absolute overlay uses the previously blank upper-right corner, never
   // another flex row. Reserve only horizontal room within the original title.
   if(getComputedStyle(heading).position==='static')heading.style.position='relative';
   title.style.setProperty('box-sizing','border-box','important');
   title.style.setProperty('padding-right','48px','important');
   heading.append(menu);
  });
 }
 // Run only on an explicitly selected saved-memory edit route. Never mount
 // on the new-memory screen, and never select a memory by date or title.
 function taleraFailedEditDeletion(){
  const id=new URLSearchParams(location.search).get('edit');
  if(!id||!/^local-[a-z0-9-]+$/i.test(id))return;
  let pending=false,host=null;
  const failureText='TALERA_LIBRARY_INVALID_SHARED_ORIGINAL';
  const findError=()=>[...document.querySelectorAll('body *')].find(el=>
   !['SCRIPT','STYLE','TEXTAREA'].includes(el.tagName)&&el.getClientRects().length&&
   el.textContent.includes(failureText)&&
   ![...el.children].some(child=>child.textContent.includes(failureText)));
  const current=()=>new URLSearchParams(location.search).get('edit')===id&&
    !!findError()&&!document.querySelector('.work.talera-r16-editor .talera-editor-memory-options');
  const refresh=async()=>{
   if(!current()){if(host){host.remove();host=null}return}
   if(pending||host?.isConnected||document.querySelector('.talera-editor-memory-options'))return;
   pending=true;
   try{
    const row=await window.TaleraMemories?.get(id);
    const error=findError();
    if(!row||row.id!==id||row.source!=='pwa-local'||!error||!current())return;
    host=document.createElement('div');host.className='talera-failed-edit-delete';
    host.style.cssText='margin:12px 0;padding:12px;border:1px solid #dbe4ef;border-radius:12px;';
    const note=document.createElement('div');
    if(row.title){
     note.setAttribute('data-talera-explicit-language','');
     note.textContent=row.title+' · '+(row.date||'');
    }else if(window.TaleraI18n?.setText){
     window.TaleraI18n.setText(note,'core.editor.failedEditFallbackTitle',{date:row.date||''});
    }else note.textContent=taleraDeleteCopy('core.editor.failedEditFallbackTitle',{date:row.date||''});
    note.style.cssText='font-weight:600;overflow-wrap:anywhere;';
    host.append(note);
    error.after(host);
    taleraMountPublishedDelete(id,host,current,true);
   }catch(error){console.warn('TALERA_EDIT_DELETE_TARGET_UNAVAILABLE',error?.name||'Error')}
   finally{pending=false}
  };
  const observer=new MutationObserver(()=>{void refresh()});
  const watch=()=>{observer.observe(document.body,{childList:true,subtree:true,characterData:true});void refresh()};
  if(document.body)watch();else document.addEventListener('DOMContentLoaded',watch,{once:true});
  window.addEventListener('pagehide',()=>observer.disconnect(),{once:true});
 }
 taleraFailedEditDeletion();
 `;
 return html.slice(0,start)+action+'\n'+section.replace(anchor,anchor+"\n taleraMountPublishedDelete(g.existing,box,(()=>{const id=g.existing;return()=>g.existing===id})());")+html.slice(end+1);
}
export function completePublishedRemovalOnOtherPage(html,editorHtml){
 const startTag='<script id="talera-v9-complete-delete">';
 const start=editorHtml.indexOf(startTag);
 const end=start<0?-1:editorHtml.indexOf('</script>',start+startTag.length);
 if(start<0||end<0||editorHtml.indexOf(startTag,start+startTag.length)!==-1)
  throw Error('TALERA_SHARED_DELETE_SOURCE_DRIFT');
 const source=editorHtml.slice(start+startTag.length,end);
 const first=source.indexOf('const DB='),last=source.indexOf('function dropLocalHandoff(id){');
 if(first<0||last<=first||source.indexOf('const DB=',first+1)!==-1)
  throw Error('TALERA_SHARED_DELETE_CORE_DRIFT');
 const core=source.slice(first,last);
 if(!core.includes("db.transaction(['stories','files'],'readwrite')")||
    !core.includes('if(keep.has(key))continue;')||
    !core.includes('const used=new Set(')||
    !core.includes('talera-lifeline-dev-local-v1'))
  throw Error('TALERA_SHARED_DELETE_GUARD_DRIFT');
 // Reuse the existing library's DB_NAME; the account scoper must still
 // see exactly one legacy DB marker in the memory-store script.
 const scopedCore=core.replace(/(['"])talera-lifeline-dev-local-v1\1/g,'DB_NAME');
 if(scopedCore.includes('talera-lifeline-dev-local-v1'))
  throw Error('TALERA_SHARED_DELETE_DB_DRIFT');
 const old="async function remove(id){const key=String(id||'');const old=await get(key);if(!old||old.source!=='pwa-local'||!/^local-[a-z0-9-]+$/i.test(key))throw Error('Deze herinnering kan niet lokaal verwijderd worden.');const others=(await list()).filter(row=>row.id!==key);const used=new Set(others.flatMap(row=>(row.items||[]).map(item=>item.key)));const keys=[...new Set((old.items||[]).map(item=>item.key).filter(k=>k&&!used.has(k)))];const db=await open(),tx=db.transaction(['stories','files'],'readwrite'),finish=done(tx);tx.objectStore('stories').delete(key);for(const item of keys){tx.objectStore('files').delete(item);tx.objectStore('files').delete(item+PHONE_VARIANT)}await finish;return true;}";
 if(html.split(old).length!==2)throw Error('TALERA_SHARED_DELETE_ORIGINAL_DRIFT');
 const replacement="const taleraSharedPublishedRemoval=(()=>{\n"+scopedCore+
  "\nreturn removeStorage;\n})();\n"+
  "async function remove(id){const key=String(id||'');const old=await get(key);if(!old||old.source!=='pwa-local'||!/^local-[a-z0-9-]+$/i.test(key))throw Error('Deze herinnering kan niet lokaal verwijderd worden.');await taleraSharedPublishedRemoval(key);return true;}";
 html=html.replace(old,()=>replacement);
 const oldDelete="if(existing)for(var k=0;k<(existing.items||[]).length;k++){";
 if(html.split(oldDelete).length!==2)throw Error('TALERA_LEGACY_SHARED_EDIT_GUARD_DRIFT');
 // The legacy library API on reader pages is retained. Only a media
 // replacement that would alter another story's original is refused.
 // Validate under the SAME write transaction and execute original writes
 // in the request callback so Safari cannot auto-commit.
 const at=html.indexOf(oldDelete),writeEnd=html.indexOf("\n await finish;",at);
 if(writeEnd<=at)throw Error('TALERA_LEGACY_SHARED_EDIT_WRITE_BOUNDARY_DRIFT');
 let originalWrites=html.slice(at,writeEnd);
 if(!originalWrites.includes("tx.objectStore('files').delete(existing.items[k].key)")||
    !originalWrites.includes("tx.objectStore('stories').put(meta)")||
    !originalWrites.includes("tx.objectStore('files').put({key:files[j].key,blob:"))
  throw Error('TALERA_LEGACY_SHARED_EDIT_WRITE_SOURCE_DRIFT');
 const inputArray=originalWrites.includes("blob:taleraOwnedPhotoUploads[j]")?'taleraOwnedPhotoUploads':'uploads';
 const originalFileWrite="for(var j=0;j<files.length;j++)tx.objectStore('files').put({key:files[j].key,blob:"+inputArray+"[j]});";
 if(originalWrites.split(originalFileWrite).length!==2)
  throw Error('TALERA_PAYLOAD_READER_SAVE_SOURCE_DRIFT');
 originalWrites=originalWrites.replace(originalFileWrite,
  "taleraPayload.writePlans(tx.objectStore('files'),payloadPlans,()=>{"+
  "if(existing)taleraPayload.collectUnreferenced(tx.objectStore('files'),fail);},fail,{replace:!!existing});");
 const guarded="await Promise.all([finish,new Promise((resolve,reject)=>{\n  const fail=error=>{try{tx.abort()}catch(_){}reject(error)};\n  const apply=()=>{try{\n   "+originalWrites+"\n   resolve();\n  }catch(error){fail(error)}};\n  if(!existing){apply();return}\n  const affected=new Set([...(existing.items||[]).map(item=>item.key),...files.map(item=>item.key)]);\n  const q=tx.objectStore('stories').getAll();\n  q.onerror=()=>fail(q.error||Error('Bibliotheekcontrole onderbroken.'));\n  q.onsuccess=()=>{\n   try{\n    if((q.result||[]).some(row=>row.id!==existing.id&&\n       (row.items||[]).some(item=>affected.has(item.key))))\n     throw Error('Bewerk gedeelde mediabestanden via Herinnering bewerken.');\n    apply();\n   }catch(error){fail(error)}\n  };\n })]);";
 html=html.slice(0,at)+guarded+html.slice(writeEnd+"\n await finish;".length);
 const transactionStart="var db=await open(),tx=db.transaction(['stories','files'],'readwrite'),finish=done(tx);";
 if(html.split(transactionStart).length!==2)throw Error('TALERA_PAYLOAD_READER_TRANSACTION_DRIFT');
 html=html.replace(transactionStart,()=>"const payloadPlans=[];\n for(let j=0;j<files.length;j++)payloadPlans.push(await taleraPayload.prepare(files[j].key,"+inputArray+"[j]));\n await taleraPayload.verifyBatch(payloadPlans);\n"+transactionStart);
 return installOriginalPayloadReader(appendPayloadCleanup(html));
}

function relocateApprovedDeletionIntoLibrary(html){
 // Same approved full-delete and orphan-repair algorithms, physically moved
 // inside the existing account-local TaleraMemories library, not re-created.
 const tag='<script id="talera-v9-complete-delete">';
 const start=html.indexOf(tag);
 const end=start<0?-1:html.indexOf('</script>',start+tag.length);
 if(start<0||end<0||html.indexOf(tag,start+tag.length)!==-1)
  throw Error('TALERA_LIBRARY_DELETE_SCRIPT_DRIFT');
 const original=html.slice(start+tag.length,end);
 const extract=(begin,finish,label)=>{
  const at=original.indexOf(begin),last=at<0?-1:original.indexOf(finish,at+begin.length);
  if(at<0||last<0||original.indexOf(begin,at+begin.length)!==-1)
   throw Error('TALERA_LIBRARY_DELETE_SOURCE_DRIFT_'+label);
  return original.slice(at,last);
 };
 const deletionCore=extract('const DB=','function dropLocalHandoff(id){','ATOMIC_CORE');
 const localHandoff=extract('function dropLocalHandoff(id){',
  'window.__taleraV9FullDelete=async id=>{','LOCAL_HANDOFF');
 const repairAnchor='window.__taleraV9RepairOrphans=()=>transaction({run(';
 const repairAt=original.indexOf(repairAnchor),endIife=original.lastIndexOf('\n})();');
 if(repairAt<0||endIife<repairAt||original.slice(endIife).trim()!== '})();' ||
    !original.slice(repairAt,endIife).trim().endsWith('}});'))
  throw Error('TALERA_LIBRARY_DELETE_ORPHAN_SOURCE_DRIFT');
 const repair=original.slice(repairAt,endIife).replace(
  'window.__taleraV9RepairOrphans=','const repairOrphans=');
 if(!deletionCore.includes("db.transaction(['stories','files'],'readwrite')") ||
    !deletionCore.includes('if(keep.has(key))continue;') ||
    !deletionCore.includes('const used=new Set(') ||
    !repair.includes('const live=new Set('))
  throw Error('TALERA_LIBRARY_DELETE_SAFETY_GUARD_DRIFT');
 const owner="const taleraLibraryRemoval=(()=>{\n"+
  deletionCore+"\n"+repair+"\n"+
  "const removePublishedStory=async id=>{\n"+
  " const key=String(id||'');\n"+
  " if(!LOCAL.test(key))throw Error('Ongeldig herinnerings-ID.');\n"+
  " return removeStorage(key);\n"+
  "};\n"+
  "return Object.freeze({removePublishedStory,repairOrphans});\n"+
  "})();\n";
 const api="window.TaleraMemories={save:save,updateCues:setNarrationCuesForStory,"+
  "draftWriteRows:writeDraftRows,draftDeleteKeys:deleteDraftKeys,draftReadPayload:readDraftPayload,";
 if(html.split(api).length!==2)throw Error('TALERA_LIBRARY_DELETE_API_DRIFT');
 html=html.replace(api,owner+api+
  "removePublishedStory:taleraLibraryRemoval.removePublishedStory,"+
  "repairOrphanDrafts:taleraLibraryRemoval.repairOrphans,");
 // The simpler legacy library.remove API must use the same complete-delete
 // core as the existing editor menu. Keep its boolean result contract.
 const oldRemove="remove:remove,";
 if(html.split(oldRemove).length!==2)throw Error('TALERA_LIBRARY_DELETE_ALIAS_DRIFT');
 html=html.replace(oldRemove,
  "remove:async id=>{await taleraLibraryRemoval.removePublishedStory(id);return true},");
 // The original public functions keep exactly the same names and localStorage
 // cleanup; they now ask the library to do its atomic storage work.
 const wrapper="(()=>{\n'use strict';\n"+
  "if(window.__taleraV9FullDelete)return;\n"+
  "const LOCAL=/^local-[a-z0-9-]+$/i;\n"+
  localHandoff+
  "window.__taleraV9FullDelete=async id=>{\n"+
  " const key=String(id||'');\n"+
  " if(!LOCAL.test(key))throw Error('Ongeldig herinnerings-ID.');\n"+
  " if(typeof window.TaleraMemories?.removePublishedStory!=='function')\n"+
  "  throw Error('De bibliotheek is niet beschikbaar.');\n"+
  " const result=await window.TaleraMemories.removePublishedStory(key);\n"+
  " dropLocalHandoff(key);\n"+
  " return result;\n"+
  "};\n"+
  "window.__taleraV9RepairOrphans=()=>{\n"+
  " if(typeof window.TaleraMemories?.repairOrphanDrafts!=='function')\n"+
  "  throw Error('De bibliotheek is niet beschikbaar.');\n"+
  " return window.TaleraMemories.repairOrphanDrafts();\n"+
  "};\n"+
  "})();";
 const originalTag=tag+original+'</script>';
 if(html.split(originalTag).length!==2)throw Error('TALERA_LIBRARY_DELETE_REPLACEMENT_DRIFT');
 html=html.replace(originalTag,tag+wrapper+'</script>');
 return html;
}

