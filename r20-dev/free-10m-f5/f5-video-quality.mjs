// New imports only. No network media requests, database access or mutation of a source File.
// Original is the safe default until device and TV quality have been accepted.
export const VIDEO_QUALITY_KEY='talera-video-quality-v1';
export const VIDEO_QUALITY_VALUES=Object.freeze(['original','4k','1080','720']);
const STRINGS={
 nl:['Videokwaliteit','Voor nieuwe video’s op dit toestel. Bestaande herinneringen veranderen niet.','Originele kwaliteit (ongewijzigd)','4K – hoge kwaliteit','Full HD – 1080p','HD – 720p','Video lokaal verwerken','Originele video behouden: optimalisatie kon niet veilig worden voltooid.','Onvoldoende lokale opslagruimte. Maak ruimte vrij en probeer opnieuw.','De voorkeur kon niet worden opgeslagen.'],
 en:['Video quality','For new videos on this device. Existing memories are unchanged.','Original quality (unchanged)','4K – high quality','Full HD – 1080p','HD – 720p','Processing video locally','Original video retained: optimization could not be completed safely.','Not enough local storage. Free up space and try again.','The preference could not be saved.'],
 de:['Videoqualität','Für neue Videos auf diesem Gerät. Bestehende Erinnerungen bleiben unverändert.','Originalqualität (unverändert)','4K – hohe Qualität','Full HD – 1080p','HD – 720p','Video lokal verarbeiten','Originalvideo beibehalten: Die Optimierung konnte nicht sicher abgeschlossen werden.','Nicht genug lokaler Speicher. Gib Speicher frei und versuche es erneut.','Die Einstellung konnte nicht gespeichert werden.'],
 fr:['Qualité vidéo','Pour les nouvelles vidéos sur cet appareil. Les souvenirs existants restent inchangés.','Qualité originale (inchangée)','4K – haute qualité','Full HD – 1080p','HD – 720p','Traitement local de la vidéo','Vidéo originale conservée : optimisation impossible en toute sécurité.','Espace de stockage local insuffisant. Libérez de l’espace et réessayez.','Le réglage n’a pas pu être enregistré.'],
 es:['Calidad de vídeo','Para nuevos vídeos en este dispositivo. Los recuerdos existentes no cambian.','Calidad original (sin cambios)','4K – alta calidad','Full HD – 1080p','HD – 720p','Procesando vídeo localmente','Se conserva el vídeo original: no se pudo optimizar de forma segura.','Espacio local insuficiente. Libera espacio y vuelve a intentarlo.','No se pudo guardar la preferencia.']
};
export const videoQualityStrings=lang=>STRINGS[lang]||STRINGS.nl;
export function getVideoQuality(storage){
 try{const value=(storage??globalThis.localStorage).getItem(VIDEO_QUALITY_KEY);return VIDEO_QUALITY_VALUES.includes(value)?value:'original'}catch{return 'original'}
}
export function setVideoQuality(value,storage){
 if(!VIDEO_QUALITY_VALUES.includes(value))return false;
 try{(storage??globalThis.localStorage).setItem(VIDEO_QUALITY_KEY,value);return getVideoQuality(storage)===value}catch{return false}
}
// Smart storage is a new, explicit source/backup choice. Legacy video resolution
// alone is not consent. The caller must supply the active private library scope.
export const COMPACT_IMPORT_CONSENT_VERSION=1;
export function resolveMediaImportProfile(preference,activeScope){
 const compact=typeof activeScope==='string'&&activeScope.length>0&&
  preference?.profile==='compact'&&preference.scope===activeScope&&
  preference.consentVersion===COMPACT_IMPORT_CONSENT_VERSION;
 return compact?'compact':'maximum';
}
const MEDIA_IMPORT_PROFILE_PREFIX='talera-media-import-profile-v1:';
export function readMediaImportPreference(activeScope,storage){
 if(typeof activeScope!=='string'||!activeScope)return null;
 try{
  const value=JSON.parse((storage??globalThis.localStorage).getItem(MEDIA_IMPORT_PROFILE_PREFIX+activeScope));
  return resolveMediaImportProfile(value,activeScope)==='compact'?value:null;
 }catch{return null}
}
export function writeMediaImportPreference(profile,activeScope,{confirmed=false,storage}={}){
 if(typeof activeScope!=='string'||!activeScope||!['maximum','compact'].includes(profile))return false;
 if(profile==='compact'&&confirmed!==true)return false;
 try{
  const store=storage??globalThis.localStorage,key=MEDIA_IMPORT_PROFILE_PREFIX+activeScope;
  if(profile==='maximum')store.removeItem(key);
  else store.setItem(key,JSON.stringify({profile,scope:activeScope,consentVersion:COMPACT_IMPORT_CONSENT_VERSION}));
  return resolveMediaImportProfile(readMediaImportPreference(activeScope,store),activeScope)===profile;
 }catch{return false}
}
export function videoDimensions(width,height,quality){
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<2||height<2||!VIDEO_QUALITY_VALUES.includes(quality))throw Error('VIDEO_DIMENSIONS');
 if(quality==='original')return {width,height};
 const short=quality==='4k'?2160:quality==='1080'?1080:720,long=quality==='4k'?3840:quality==='1080'?1920:1280;
 const factor=Math.min(1,short/Math.min(width,height),long/Math.max(width,height));
 if(factor===1)return {width,height};
 return {width:Math.max(2,2*Math.floor(width*factor/2)),height:Math.max(2,2*Math.floor(height*factor/2))};
}
// Use the archive's bounded, ordered SHA-256 chunk convention. This is a
// fingerprint of the exact selected bytes, not a visual or filename match.
const SOURCE_FINGERPRINT_CHUNK_BYTES=4*1024*1024;
const SOURCE_FINGERPRINT_MAX_CHUNKS=250000;
function validSourceFingerprint(value){
 return value?.version===1&&Number.isSafeInteger(value.length)&&value.length>0&&
  Array.isArray(value.sha256Chunks)&&value.sha256Chunks.length===Math.ceil(value.length/SOURCE_FINGERPRINT_CHUNK_BYTES)&&
  value.sha256Chunks.length<=SOURCE_FINGERPRINT_MAX_CHUNKS&&
  value.sha256Chunks.every(h=>typeof h==='string'&&/^[0-9a-f]{64}$/.test(h));
}
async function fingerprintChunk(blob,offset){
 const end=Math.min(offset+SOURCE_FINGERPRINT_CHUNK_BYTES,blob.size);
 const part=blob.slice(offset,end);
 if(part.size!==end-offset)throw Error('MEDIA_SOURCE_READ_SIZE');
 const bytes=await part.arrayBuffer();
 if(bytes.byteLength!==end-offset)throw Error('MEDIA_SOURCE_READ_SIZE');
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function fingerprintMediaSource(file,check=()=>{}){
 if(!(file instanceof Blob)||!Number.isSafeInteger(file.size)||file.size<=0||
  Math.ceil(file.size/SOURCE_FINGERPRINT_CHUNK_BYTES)>SOURCE_FINGERPRINT_MAX_CHUNKS)throw Error('MEDIA_SOURCE_INVALID');
 const sha256Chunks=[];
 check();
 for(let offset=0;offset<file.size;offset+=SOURCE_FINGERPRINT_CHUNK_BYTES){
  sha256Chunks.push(await fingerprintChunk(file,offset));
  check();
 }
 return {version:1,length:file.size,sha256Chunks};
}
export async function matchesMediaSource(file,expected){
 if(!validSourceFingerprint(expected)||!(file instanceof Blob)||file.size!==expected.length)return false;
 try{
  for(let i=0;i<expected.sha256Chunks.length;i++){
   if(await fingerprintChunk(file,i*SOURCE_FINGERPRINT_CHUNK_BYTES)!==expected.sha256Chunks[i])return false;
  }
  return true;
 }catch{return false}
}

// Prepared result only: the existing editor must atomically save the bytes
// and quality metadata together. Never write a second media copy here.
export async function prepareCompactMediaImport(source,{kind,preference,activeScope,getActiveScope,signal,optimize,verifyCandidate}={}){
 if(!(source instanceof Blob)||!Number.isSafeInteger(source.size)||source.size<=0)throw Error('MEDIA_SOURCE_INVALID');
 const check=()=>{
  if(signal?.aborted)throw new DOMException('Import cancelled','AbortError');
  if(typeof activeScope!=='string'||!activeScope||typeof getActiveScope!=='function'||getActiveScope()!==activeScope)throw Error('MEDIA_IMPORT_SCOPE_CHANGED');
 };
 check();
 const original=reason=>({file:source,status:'original',reason,mediaQuality:null});
 if(resolveMediaImportProfile(preference,activeScope)!=='compact'||!['photo','video'].includes(kind))return original(null);
 if(typeof optimize!=='function'||typeof verifyCandidate!=='function')return original('MEDIA_OPTIMIZER_UNAVAILABLE');
 try{
  const sourceFingerprint=await fingerprintMediaSource(source,check);
  const result=await optimize(source);check();
  const file=result?.file;
  if(result?.status!=='optimized')return original(result?.reason||'MEDIA_OPTIMIZATION_UNAVAILABLE');
  if(!(file instanceof File)||!file.size||file.size>=source.size||!file.type.startsWith(kind==='photo'?'image/':'video/'))return original('MEDIA_CANDIDATE_INVALID');
  if(await verifyCandidate(source,file,kind)!==true){check();return original('MEDIA_CANDIDATE_UNVERIFIED')}
  check();
  const storedFingerprint=await fingerprintMediaSource(file,check);
  return {file,status:'optimized',reason:null,mediaQuality:{version:1,profile:'compact',source:sourceFingerprint,stored:storedFingerprint}};
 }catch(error){
  // Account change and cancellation abort import, not an original-file fallback.
  check();
  return original('MEDIA_OPTIMIZATION_FAILED');
 }
}

// The existing draft and final IndexedDB write may temporarily coexist.
// Estimate is approximate; the existing transactional write remains authoritative.
export async function checkVideoStorage(bytes,storage=globalThis.navigator?.storage){
 if(!Number.isSafeInteger(bytes)||bytes<0)throw Error('VIDEO_SIZE_INVALID');
 try{
  const e=await storage?.estimate?.();
  if(Number.isFinite(e?.quota)&&e.quota>=0&&Number.isFinite(e?.usage)&&e.usage>=0&&Math.max(0,e.quota-e.usage)<bytes*2)return false;
 }catch{}
 return true;
}
const fallback=(file,reason)=>({file,status:'original',reason});
function timeout(p,ms,reason){
 let timer;return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(reason)),ms)})]).finally(()=>clearTimeout(timer));
}
const closeEnough=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=0.12;
function isHdr(space,codec,flag){
 // The browser cannot yet be trusted to preserve Dolby Vision dynamic metadata.
 return flag||['pq','hlg','smpte2084','arib-std-b67','smpte-st-2084'].includes(space?.transfer)||
  /^(?:dvh1|dvhe|hvc1\.2\.|hev1\.2\.)/i.test(codec||'')||
  space?.primaries==='bt2020';
}
function sameColor(a,b){
 return ['primaries','transfer','matrix','fullRange'].every(k=>a?.[k]==null||a[k]===b?.[k]);
}
async function verifyBrowserPlayback(file){
 // Node tests exercise metadata and bytes; the actual browser must also decode
 // a real first frame before accepting a derivative.
 if(!globalThis.document)return true;
 const video=document.createElement('video'),url=URL.createObjectURL(file);
 try{
  video.muted=true;video.playsInline=true;video.preload='auto';
  return await timeout(new Promise(resolve=>{
   video.onloadeddata=()=>resolve(video.videoWidth>0&&video.videoHeight>0);
   video.onerror=()=>resolve(false);
   video.src=url;video.load();
  }),15000,'OUTPUT_PLAYBACK_TIMEOUT');
 }finally{
  video.onloadeddata=null;video.onerror=null;video.removeAttribute('src');
  try{video.load()}catch{}
  URL.revokeObjectURL(url);
 }
}
async function inspect(media,file){
 const input=new media.Input({source:new media.BlobSource(file),formats:media.ALL_FORMATS});
 try{
  const tracks=await input.getTracks(),videos=await input.getVideoTracks(),audios=await input.getAudioTracks();
  if(videos.length!==1||tracks.length!==videos.length+audios.length)throw Error('VIDEO_TRACKS_UNSUPPORTED');
  const t=videos[0],width=await t.getDisplayWidth(),height=await t.getDisplayHeight();
  const [duration,color,codec,flag,alpha,audioInfo]=await Promise.all([
   input.computeDuration(),t.getColorSpace(),t.getCodecParameterString(),t.hasHighDynamicRange(),t.canBeTransparent(),
   Promise.all(audios.map(async a=>({codec:await a.getCodec(),duration:await a.computeDuration()})))
  ]);
  if(!Number.isFinite(duration)||duration<=0||!width||!height)throw Error('VIDEO_METADATA_INVALID');
  return {input,tracks,t,width,height,duration,color,codec,hdr:isHdr(color,codec,flag),alpha,audioInfo,audioCount:audios.length};
 }catch(error){input.dispose();throw error}
}
// WebCodecs through a pinned local MP4 demux/mux implementation. The output
// is written in small append-only fragments, not a single growing ArrayBuffer.
// This is not a guarantee of phone RAM or durable IndexedDB capacity.
export async function optimizeVideo(file,quality,{compact=false,onProgress=()=>{},loadMedia=()=>import('/__clean/talera-mediabunny.mjs'),stallMs=90000}={}){
 if(!(file instanceof Blob)||file.size<=0)throw Error('VIDEO_FILE_INVALID');
 if(quality==='original'||!VIDEO_QUALITY_VALUES.includes(quality))return fallback(file,null);
 let original,outputInfo,conversion,output,watch,complete=false;
 const parts=[];
 try{
  const media=await timeout(loadMedia(),stallMs,'VIDEO_CODEC_LOAD');
  original=await timeout(inspect(media,file),stallMs,'VIDEO_METADATA_TIMEOUT');
  if(original.hdr||original.alpha)return fallback(file,'HDR_OR_ALPHA_UNVERIFIED');
  const dims=videoDimensions(original.width,original.height,quality);
  // Preserve the original when the available encoder would make a same-size
  // HEVC recording less efficient. Explicit HD selection can still resize SDR.
  const isHevc=/^(hvc1|hev1)/i.test(original.codec||'');
  const sameResolution=dims.width===original.width&&dims.height===original.height;
  const compactAvc=compact&&sameResolution;
  const codecs=compactAvc?['avc']:isHevc&&sameResolution?['hevc']:['hevc','avc'];
  // This is a target for the encoder. The actual MP4 byte count remains the
  // acceptance check. Leave room in the compact file for audio and muxing.
  const bitrate=compactAvc?Math.floor(file.size*8/original.duration*0.70)-128000:null;
  if(compactAvc&&(!Number.isSafeInteger(bitrate)||bitrate<=0))return fallback(file,'NO_SAVING');
  const qualityProfile=new media.Quality(bitrate===null
   ?{quality:'high',bitrateMode:'variable'}
   :{bitrate,bitrateMode:'variable'});
  let codec=null,hardwareAcceleration='prefer-hardware';
  outer:for(const candidate of codecs)for(const acceleration of ['prefer-hardware','no-preference']){
   if(await timeout(media.canEncodeVideo(candidate,{...dims,quality:qualityProfile,hardwareAcceleration:acceleration}),stallMs,'VIDEO_ENCODER_TIMEOUT')){
    codec=candidate;hardwareAcceleration=acceleration;break outer;
   }
  }
  if(!codec)return fallback(file,'NO_ENCODER');
  const writable=new WritableStream({write(bytes){parts.push(new Blob([bytes]));}});
  output=new media.Output({format:new media.Mp4OutputFormat({fastStart:'fragmented'}),target:new media.AppendOnlyStreamTarget(writable)});
  const video={codec,quality:qualityProfile,forceTranscode:true,hardwareAcceleration};
  if(dims.width!==original.width||dims.height!==original.height)Object.assign(video,dims,{fit:'contain'});
  conversion=await timeout(media.Conversion.init({input:original.input,output,video,audio:{},tags:tags=>tags,showWarnings:false}),stallMs,'VIDEO_INITIALIZE_TIMEOUT');
  if(!conversion.isValid||conversion.discardedTracks.length||conversion.utilizedTracks.length!==original.tracks.length)return fallback(file,'TRACKS_NOT_PRESERVED');
  let resetWatch;
  const stalled=new Promise((_,reject)=>{
   resetWatch=()=>{clearTimeout(watch);watch=setTimeout(()=>reject(Error('VIDEO_PROCESSING_STALLED')),stallMs)};
   resetWatch();
  });
  conversion.onProgress=progress=>{resetWatch();onProgress(Math.max(0,Math.min(99,Math.round(progress*100))))};
  await Promise.race([conversion.execute(),stalled]);complete=true;clearTimeout(watch);
  const suffix=(file.name||'video').replace(/\.[^.]+$/,'')+'.mp4';
  const candidate=new File(parts,suffix,{type:'video/mp4',lastModified:Number.isFinite(file.lastModified)?file.lastModified:Date.now()});
  parts.length=0;
  if(!candidate.size||candidate.size>=file.size)return fallback(file,'NO_SAVING');
  outputInfo=await timeout(inspect(media,candidate),stallMs,'VIDEO_VERIFY_TIMEOUT');
  if(outputInfo.hdr||(compactAvc&&!/^avc[13]\./i.test(outputInfo.codec||''))||
     outputInfo.width!==dims.width||outputInfo.height!==dims.height||
     !closeEnough(original.duration,outputInfo.duration)||original.audioCount!==outputInfo.audioCount||
     !sameColor(original.color,outputInfo.color)||
     original.audioInfo.some((a,i)=>a.codec!==outputInfo.audioInfo[i].codec||!closeEnough(a.duration,outputInfo.audioInfo[i].duration)))
   return fallback(file,'OUTPUT_NOT_VERIFIED');
  if(!await verifyBrowserPlayback(candidate))return fallback(file,'OUTPUT_PLAYBACK_UNVERIFIED');
  onProgress(100);
  return {file:candidate,status:'optimized',reason:null};
 }catch(error){return fallback(file,error?.message||'VIDEO_OPTIMIZATION_FAILED')}
 finally{
  clearTimeout(watch);
  if(conversion&&!complete)try{await timeout(conversion.cancel(),3000,'VIDEO_CANCEL_TIMEOUT')}catch{}
  try{original?.input.dispose()}catch{}
  try{outputInfo?.input.dispose()}catch{}
  parts.length=0;
 }
}

// Trial encoder for compact imports: only plain, single-scan, 8-bit JFIF.
// EXIF, ICC, HDR, extra frames, embedded thumbnails and unknown metadata are
// not stripped: such sources stay original until a verified path exists.
async function plainJpeg(file,generated=false){
 if(file.type!=='image/jpeg'||file.size<32||file.size>20*1024*1024)return null;
 const head=new Uint8Array(await file.slice(0,Math.min(file.size,256*1024)).arrayBuffer());
 if(head[0]!==255||head[1]!==216)return null;
 let pos=2,width=0,height=0,jfif=null,scan=0,icc=false;
 while(pos+4<=head.length){
  const start=pos;
  if(head[pos++]!==255)return null;
  const marker=head[pos++],len=head[pos]*256+head[pos+1],end=pos+len;
  if(len<2||end>head.length)return null;
  if(marker===224){
   if(jfif||start!==2||len!==16||String.fromCharCode(...head.slice(pos+2,pos+7))!=='JFIF\0'||head[end-2]||head[end-1])return null;
   jfif=head.slice(start,end);
  }else if(marker===226&&generated){
   if(icc||!jfif||len<16||String.fromCharCode(...head.slice(pos+2,pos+14))!=='ICC_PROFILE\0'||head[pos+14]!==1||head[pos+15]!==1)return null;
   icc=true;
  }else if(marker===192){
   if(width||len!==17||head[pos+2]!==8||head[pos+7]!==3)return null;
   height=head[pos+3]*256+head[pos+4];width=head[pos+5]*256+head[pos+6];
  }else if(marker===218){
   if(!width||!height||!jfif||len!==12||head[pos+2]!==3)return null;
   scan=end;break;
  }else if(![196,219,221].includes(marker))return null;
  pos=end;
 }
 // This is a conservative processing budget, not an import size limit.
 if(!scan||width*height>16000000)return null;
 let ff=false;
 for(let offset=scan;offset<file.size;offset+=1024*1024){
  const end=Math.min(offset+1024*1024,file.size);
  const bytes=new Uint8Array(await file.slice(offset,end).arrayBuffer());
  if(bytes.length!==end-offset)return null;
  for(let i=0;i<bytes.length;i++){
   const b=bytes[i];
   if(ff){
    if(b===217)return offset+i===file.size-1?{width,height,jfif}:null;
    if(b!==0&&(b<208||b>215))return null;
    ff=false;
   }else if(b===255)ff=true;
  }
 }
 return null;
}
// Technical screening only, not device/TV acceptance. Compare decoded pixels
// at full resolution, in tiles, rather than only a global average.
export async function optimizePlainPhoto(file,{signal}={}){
 const original=reason=>({file,status:'original',reason});
 let input,decoded,canvas,checkCanvas;
 const check=()=>{if(signal?.aborted)throw new DOMException('Import cancelled','AbortError')};
 try{
  check();const info=await plainJpeg(file);check();
  if(!info||!globalThis.document||typeof createImageBitmap!=='function')return original('PHOTO_FORMAT_UNVERIFIED');
  input=await createImageBitmap(file);check();
  if(input.width!==info.width||input.height!==info.height)return original('PHOTO_DIMENSIONS_UNVERIFIED');
  canvas=document.createElement('canvas');canvas.width=info.width;canvas.height=info.height;
  const ctx=canvas.getContext('2d',{alpha:false,colorSpace:'srgb',willReadFrequently:true});
  if(!ctx||ctx.getContextAttributes?.().colorSpace!=='srgb')return original('PHOTO_COLOR_UNVERIFIED');
  ctx.drawImage(input,0,0);input.close();input=null;
  checkCanvas=document.createElement('canvas');checkCanvas.width=256;checkCanvas.height=256;
  const verify=checkCanvas.getContext('2d',{alpha:false,colorSpace:'srgb',willReadFrequently:true});
  if(!verify||verify.getContextAttributes?.().colorSpace!=='srgb')return original('PHOTO_COLOR_UNVERIFIED');
  for(const quality of [0.92,0.96]){
   check();const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));check();
   if(!blob||blob.size>=file.size)continue;
   const candidateInfo=await plainJpeg(blob,true);check();
   if(!candidateInfo||candidateInfo.width!==info.width||candidateInfo.height!==info.height)continue;
   // Preserve the original JFIF density/version record byte-for-byte.
   const candidate=new File([blob.slice(0,2),info.jfif,blob.slice(2+candidateInfo.jfif.length)],file.name,{type:'image/jpeg',lastModified:file.lastModified});
   decoded=await createImageBitmap(candidate);check();
   if(decoded.width!==info.width||decoded.height!==info.height){decoded.close();decoded=null;continue}
   let valid=true,worstTileMean=0;
   for(let y=0;y<info.height&&valid;y+=256)for(let x=0;x<info.width&&valid;x+=256){
    check();const w=Math.min(256,info.width-x),h=Math.min(256,info.height-y);
    verify.drawImage(decoded,x,y,w,h,0,0,w,h);
    const a=ctx.getImageData(x,y,w,h).data,b=verify.getImageData(0,0,w,h).data;
    let total=0,large=0;
    for(let i=0;i<a.length;i+=4)for(let c=0;c<3;c++){
     const diff=Math.abs(a[i+c]-b[i+c]);total+=diff;if(diff>20)large++;
    }
    const mean=total/(w*h*3);worstTileMean=Math.max(worstTileMean,mean);
    if(mean>2.5||large/(w*h*3)>0.01)valid=false;
   }
   decoded.close();decoded=null;check();
   if(valid&&candidate.size<file.size)return {file:candidate,status:'optimized',reason:null,screening:{width:info.width,height:info.height,worstTileMean}};
  }
  return original('PHOTO_NO_VERIFIED_SAVING');
 }catch(error){if(signal?.aborted)throw new DOMException('Import cancelled','AbortError');return original('PHOTO_OPTIMIZATION_FAILED')}
 finally{input?.close();decoded?.close();if(canvas)canvas.width=0;if(checkCanvas)checkCanvas.width=0}
}

