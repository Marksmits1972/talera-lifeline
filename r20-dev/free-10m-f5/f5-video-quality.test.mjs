import assert from 'node:assert/strict';
import {test} from 'node:test';
import {prepareCompactMediaImport,getVideoQuality,setVideoQuality,videoDimensions,checkVideoStorage,optimizeVideo,videoQualityStrings,VIDEO_QUALITY_VALUES} from './f5-video-quality.mjs';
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

test('batch progress is byte-weighted, monotonic, capped before actual save and safe to cancel',async()=>{
 const {readFileSync}=await import('node:fs'),{runInNewContext}=await import('node:vm');
 const src=readFileSync(new URL('./f5-media-import-progress.mjs',import.meta.url),'utf8');
 const start=src.indexOf('let taleraBatch=null;'),end=src.indexOf('\n\`;',start);
 assert.ok(start>=0&&end>start);
 const values=[];
 const ring={classList:{remove(){}},setAttribute(k,v){if(k==='aria-valuenow')values.push(Number(v))}};
 const ctx={kind:f=>f.kind,DOMException,setTimeout,ring};
 runInNewContext(src.slice(start,end)+`
 taleraBatch={ids:new Map(),root:{hidden:true},ring,fill:{style:{}},value:{},valueNow:-1,total:0,cancelled:false,locked:false};
 taleraBatchConfigure([['small',{size:20,kind:'photo'}],['big',{size:80,kind:'video'}]],'720');
 taleraBatchConversion('big',50);
 taleraBatchConversion('big',25);
 taleraBatchConversion('big',100);
 taleraBatchCopied('small',20,20);
 taleraBatchCopied('big',20,40);
 taleraBatchCopied('big',40,40);
 `,ctx);
 assert.deepEqual(values,[0,22,44,55,77,99]);
 await runInNewContext("taleraBatchComplete(Promise.reject(Error('save rejected')))",ctx);
 assert.equal(values.at(-1),99,'Failure must never show 100%');
 await runInNewContext("taleraBatchComplete(Promise.resolve())",ctx);
 assert.equal(values.at(-1),100,'Only resolved existing save permits 100%');
 assert.throws(()=>runInNewContext("taleraBatch.cancelled=true;taleraBatchCheck()",ctx),{name:'AbortError'});
});

test('actual generated ordinary player keeps original source for initial playback and bounded retry',async()=>{
 const {readFileSync}=await import('node:fs');
 const {referencePages}=await import('./generated/public-template-map.mjs');
 const html=readFileSync(new URL('../free-10m-delivery/public'+referencePages['/present'],import.meta.url),'utf8');
 const start=html.indexOf('function playOrdinaryVideo(memory,index)'),end=html.indexOf('function showPhoto(memory,index',start);
 assert.ok(start>=0&&end>start,'Actual native presentation source must be packaged');
 const engine=html.slice(start,end);
 assert.equal((engine.match(/URL\.createObjectURL\(original\)/g)||[]).length,2,'Initial and bounded fallback use the original, not a byte copy');
 assert.ok(!engine.includes('original.slice(0,original.size,original.type)'),'Unproven Blob view experiment must not remain in product');
});

test('actual generated social controller aborts background reads on exit, never explicit lookup or mutation',async()=>{
 const {verifiedPublicScripts}=await import('./generated/public-template-map.mjs');
 const {SocialController}=await import(new URL('../free-10m-delivery/public'+verifiedPublicScripts['/__clean/social-controller.mjs'],import.meta.url));
 let lifetime=new AbortController(),mode='pending',calls=[],snapshotCalls=0,commits=0;
 const ctl=new SocialController({
  backgroundSignal:()=>lifetime.signal,
  async findStoryId(id,{signal}={}){
   calls.push({id,signal});
   if(mode==='pending')return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
   if(mode==='error')throw Error('real access error');
   return 'server-story';
  },
  async fetchSnapshot({signal}){snapshotCalls++;assert.equal(signal,lifetime.signal);return {hearted:false,heartCount:0,comments:[]}},
  async commit(){commits++;return {ok:true}}
 },{settleMs:60000});
 try{
  ctl.select('local-first');
  const pending=ctl.load('local-first');
  lifetime.abort();assert.equal(await pending,null);assert.equal(snapshotCalls,0);assert.equal(ctl.current().status,'idle');
  assert.equal(await ctl.load('local-first'),null);assert.equal(calls.length,1,'No fresh background request after leaving');
  lifetime=new AbortController();mode='ready';assert.ok(await ctl.load('local-first'));assert.equal(ctl.current().status,'ready');
  ctl.select('local-second');assert.equal((await ctl.mutate({type:'toggle-heart'})).ok,true);
  assert.equal(calls.at(-1).signal,undefined);assert.equal(commits,1);
  ctl.select('local-third');mode='error';assert.equal(await ctl.load('local-third'),null);
  assert.equal(ctl.current().status,'error');assert.equal(ctl.current().error,'real access error');
 }finally{ctl.dispose()}
});


test('compact import stops hashing after the active chunk on cancellation or scope change',async()=>{
 for(const boundary of ['source','stored'])for(const action of ['cancel','account-switch']){
  const controller=new AbortController();
  let scope='original-scope', reads=0, optimizerCalls=0;
  const tracked=(name)=>new class extends File{
   slice(...args){
    const part=super.slice(...args);
    const read=part.arrayBuffer.bind(part);
    part.arrayBuffer=async()=>{
     reads++;
     if(action==='cancel')controller.abort();
     else scope='different-scope';
     return read();
    };
    return part;
   }
  }([new Uint8Array(8*1024*1024+1)],name,{type:'video/mp4'});
  const source=boundary==='source'?tracked('source.mp4'):new File([new Uint8Array(12*1024*1024)],'source.mp4',{type:'video/mp4'});
  await assert.rejects(prepareCompactMediaImport(source,{
   kind:'video',preference:{profile:'compact',scope,consentVersion:1},activeScope:scope,getActiveScope:()=>scope,signal:controller.signal,
   optimize:async()=>{optimizerCalls++;return {status:'optimized',file:tracked('stored.mp4')}},
   verifyCandidate:async()=>true
  }),action==='cancel'?{name:'AbortError'}:{message:'MEDIA_IMPORT_SCOPE_CHANGED'});
  assert.equal(reads,1);
  assert.equal(optimizerCalls,boundary==='source'?0:1);
 }
});
