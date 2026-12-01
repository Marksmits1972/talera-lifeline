import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {storedTvPairing} from '../f5-tv-pairing.mjs';
import {pairingMatrix,tvPairingMatrix,pairingPayload,readPairingPayload,readTvPairingPayload} from '../f5-transfer-qr.mjs';
import jsQR from '../f5-transfer-jsqr.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
function decode(m){
 const size=8,border=4,width=(m.length+border*2)*size,data=new Uint8ClampedArray(width*width*4).fill(255);
 for(let y=0;y<m.length;y++)for(let x=0;x<m.length;x++)if(m[y][x]){
  for(let dy=0;dy<size;dy++)for(let dx=0;dx<size;dx++){
   const off=4*((y*size+border*size+dy)*width+x*size+border*size+dx);
   data[off]=data[off+1]=data[off+2]=0;
  }
 }
 return jsQR(data,width,width)?.data;
}
test('real existing jsQR decodes both QR formats without mixing them',()=>{
 for(let i=0;i<8;i++){
  const legacy=crypto.randomUUID().replaceAll('-','').slice(0,20);
  const claim=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','');
  assert.equal(decode(pairingMatrix(legacy)),pairingPayload(legacy));
  const qr=decode(tvPairingMatrix(claim));assert.equal(qr,'TALERA-TV1:'+claim.toUpperCase());
  assert.equal(readPairingPayload(qr),null);assert.equal(readTvPairingPayload(qr),qr);assert.equal(readTvPairingPayload(pairingPayload(legacy)),null);
 }
});
class Storage{
 data=new Map();alarm=null;
 async transaction(fn){return fn(this)}
 async get(k){return structuredClone(this.data.get(k))}
 async put(k,v){this.data.set(k,structuredClone(v))}
 async delete(k){this.data.delete(k)}
 async setAlarm(v){this.alarm=v}
 async deleteAlarm(){this.alarm=null}
}
test('real Chromium peers: host-only pairing, QR claim, both approvals, actual payload, disconnect', {timeout:60000},async()=>{
 const rows=new Map(),commands=[];
 const modules=new Set(['f5-tv-peer.mjs','f5-tv-pairing.mjs','f5-transfer-transport.mjs']);
 const server=createServer(async(req,res)=>{
  try{
   if(req.url==='/'){res.setHeader('content-type','text/html');return res.end('<!doctype html><title>Product module test</title>')}
   if(modules.has(req.url?.slice(1))){res.setHeader('content-type','text/javascript');return res.end(await readFile(new URL('../'+req.url.slice(1),import.meta.url)))}
   if(req.url==='/api/tv-pairing'&&req.method==='POST'){
    let body='';for await(const data of req)body+=data;
    const {locator,command}=JSON.parse(body);
    commands.push(command.action);
    if(!rows.has(locator))rows.set(locator,new Storage());
    const actor=req.headers.cookie?.includes('phone-test=1')?'a'.repeat(64):null;
    const x=await storedTvPairing(rows.get(locator),locator,actor,command);
    res.setHeader('content-type','application/json');res.statusCode=x.ok?200:409;return res.end(JSON.stringify(x));
   }
   res.statusCode=404;res.end();
  }catch{res.statusCode=500;res.end()}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
  const tvCtx=await browser.newContext(),phoneCtx=await browser.newContext();
  await phoneCtx.addCookies([{name:'phone-test',value:'1',url:origin}]);
  const tv=await tvCtx.newPage(),phone=await phoneCtx.newPage();
  await Promise.all([tv.goto(origin),phone.goto(origin)]);
  await tv.evaluate(async()=>{
   const mod=await import('/f5-tv-peer.mjs');window.received=[];
   window.tv=await mod.startTvReceiver({onInvitation:x=>window.inv=x,onVerification:x=>window.code=x,onReady:()=>window.ready=true,onMessage:x=>window.received.push(x),onClosed:()=>window.closed=true});
  });
  const qr=await tv.evaluate(()=>window.inv.qr);
  await phone.evaluate(async qr=>{
   const mod=await import('/f5-tv-peer.mjs');
   window.phone=await mod.claimTvReceiver(qr,{onVerification:x=>window.code=x,onReady:()=>window.ready=true,onClosed:()=>window.closed=true});
  },qr);
  await tv.waitForFunction(()=>window.code);
  assert.equal(await phone.evaluate(()=>window.code),await tv.evaluate(()=>window.code));
  assert.equal(await phone.evaluate(()=>{try{window.phone.send('private');return false}catch{return true}}),true);
  await phone.evaluate(()=>window.phone.confirm());
  assert.equal(await phone.evaluate(()=>window.phone.approved),false);
  await tv.evaluate(()=>window.tv.confirm());
  await Promise.all([tv.waitForFunction(()=>window.ready),phone.waitForFunction(()=>window.ready)]);
  const count=commands.length;
  await phone.evaluate(()=>{window.phone.send('local-frame');window.phone.send(new Uint8Array([5,12,255]).buffer)});
  await tv.waitForFunction(()=>window.received.length===2);
  assert.deepEqual(await tv.evaluate(()=>[window.received[0],Array.from(new Uint8Array(window.received[1]))]),['local-frame',[5,12,255]]);
  assert.equal(commands.length,count,'No presentation payload via signalling');
  assert.equal([...rows.values()][0].data.size,0,'Signalling data removed');
  await phone.evaluate(()=>window.phone.close());
  await tv.waitForFunction(()=>window.closed===true);
  assert.equal(await tv.evaluate(()=>window.tv.approved),false);
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
});
