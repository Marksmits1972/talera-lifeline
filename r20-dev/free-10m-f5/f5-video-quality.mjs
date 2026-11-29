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
export function videoDimensions(width,height,quality){
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<2||height<2||!VIDEO_QUALITY_VALUES.includes(quality))throw Error('VIDEO_DIMENSIONS');
 if(quality==='original')return {width,height};
 const short=quality==='4k'?2160:quality==='1080'?1080:720,long=quality==='4k'?3840:quality==='1080'?1920:1280;
 const factor=Math.min(1,short/Math.min(width,height),long/Math.max(width,height));
 if(factor===1)return {width,height};
 return {width:Math.max(2,2*Math.floor(width*factor/2)),height:Math.max(2,2*Math.floor(height*factor/2))};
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
export async function optimizeVideo(file,quality,{onProgress=()=>{},loadMedia=()=>import('/__clean/talera-mediabunny.mjs'),stallMs=90000}={}){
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
  const codecs=isHevc&&dims.width===original.width&&dims.height===original.height?['hevc']:['hevc','avc'];
  const qualityProfile=new media.Quality({quality:'high',bitrateMode:'variable'});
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
  if(outputInfo.hdr||outputInfo.width!==dims.width||outputInfo.height!==dims.height||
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
