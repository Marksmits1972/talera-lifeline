import assert from 'node:assert/strict';
import {test} from 'node:test';
import {getVideoQuality,setVideoQuality,videoDimensions,checkVideoStorage,optimizeVideo,videoQualityStrings,VIDEO_QUALITY_VALUES} from './f5-video-quality.mjs';
test('device-local explicit preference; legacy original is unchanged',()=>{
 const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
 assert.equal(getVideoQuality(storage),'original');
 for(const choice of VIDEO_QUALITY_VALUES){
  assert.ok(setVideoQuality(choice,storage));assert.equal(getVideoQuality(storage),choice);
 }
 assert.equal(setVideoQuality('bad',storage),false);assert.equal(getVideoQuality(storage),'720');
 assert.equal(getVideoQuality({getItem(){throw Error()}}),'original');
 for(const language of ['nl','en','de','fr','es'])assert.equal(videoQualityStrings(language).length,10);
});
test('maintain portrait/landscape ratio and never upscale',()=>{
 assert.deepEqual(videoDimensions(2160,3840,'4k'),{width:2160,height:3840});
 assert.deepEqual(videoDimensions(2160,3840,'1080'),{width:1080,height:1920});
 assert.deepEqual(videoDimensions(3840,2160,'720'),{width:1280,height:720});
 assert.deepEqual(videoDimensions(512,910,'4k'),{width:512,height:910});
 assert.deepEqual(videoDimensions(1080,1920,'original'),{width:1080,height:1920});
});
test('quota check by observed storage, not a 100 MB ceiling',async()=>{
 const quota=remaining=>({estimate:async()=>({quota:remaining+42,usage:42})});
 for(const size of [187500000,500000000,1000000000]){
  assert.equal(await checkVideoStorage(size,quota(size*2+1)),true);
  assert.equal(await checkVideoStorage(size,quota(size*2-1)),false);
 }
 assert.equal(await checkVideoStorage(1000000000,{estimate:async()=>{throw Error()}}),true);
});
test('original choice never loads an encoder, even for 187.5 MB',async()=>{
 const part=new Blob([new Uint8Array(4*1024*1024)]),parts=[];
 for(let n=0;n<187500000;n+=part.size)parts.push(part.slice(0,Math.min(part.size,187500000-n)));
 const file=new File(parts,'original.mov',{type:'video/quicktime',lastModified:12});
 const result=await optimizeVideo(file,'original',{loadMedia(){throw Error('should not load')}});
 assert.equal(result.file,file);assert.equal(result.file.size,187500000);
});
test('encoder failures keep the same exact input object',async()=>{
 const file=new File([new Uint8Array([1,2,3])],'video.mp4',{type:'video/mp4',lastModified:14});
 const r=await optimizeVideo(file,'4k',{loadMedia:async()=>{throw Error('unavailable')}});
 assert.equal(r.file,file);assert.equal(r.status,'original');assert.equal(r.reason,'unavailable');
});
test('unsupported HDR is preserved, never silently flattened',async()=>{
 const file=new File(['raw'],'hdr.mov',{type:'video/quicktime',lastModified:123});
 const t={getDisplayWidth:async()=>2160,getDisplayHeight:async()=>3840,getColorSpace:async()=>({primaries:'bt2020',transfer:'hlg'}),getCodecParameterString:async()=>'hvc1.2.4.L153',hasHighDynamicRange:async()=>true,canBeTransparent:async()=>false};
 let disposed=0;
 const media={ALL_FORMATS:[],BlobSource:class{},Input:class{
  getTracks(){return [t]}getVideoTracks(){return [t]}getAudioTracks(){return []}computeDuration(){return 61}dispose(){disposed++}
 },canEncodeVideo(){throw Error('HDR must not be transcoded without verification')}};
 const r=await optimizeVideo(file,'1080',{loadMedia:async()=>media});
 assert.equal(r.file,file);assert.equal(r.reason,'HDR_OR_ALPHA_UNVERIFIED');assert.equal(disposed,1);
});
