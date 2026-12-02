import test from 'node:test';
import assert from 'node:assert/strict';
import {
 validEmail,validHandle,validDisplay,validPassword,validAccountId,
 passwordHash,safeEqualHex,shaHex,namespacedHash,readSessionCookie,sessionCookie,body,readBoundedBytes,readBoundedText
} from './auth-util.mjs';

test('Email, username, name, password and UUID retain original TALERA constraints',()=>{
 assert.equal(validEmail(' Example@Example.COM '),'example@example.com');
 assert.equal(validHandle('@John DOE'),'john doe');
 assert.equal(validDisplay(' Mijn naam '),'Mijn naam');
 assert.equal(validPassword('correct horse'),'correct horse');
 assert.equal(validAccountId('5c719d21-114e-48e6-ad2c-199ead3aaadb'),'5c719d21-114e-48e6-ad2c-199ead3aaadb');
 for(const x of ['', 'ab', '@', 'bad/username'])assert.throws(()=>validHandle(x));
 for(const x of ['x','abc','nope@'])assert.throws(()=>validEmail(x));
 for(const x of ['', 'short'])assert.throws(()=>validPassword(x));
});
test('Legacy-compatible PBKDF2 hashes are stable, and comparison never accepts wrong hash',async()=>{
 const h=await passwordHash('correct horse','a'.repeat(64));
 assert.match(h,/^[0-9a-f]{64}$/);
 assert.equal(await passwordHash('correct horse','a'.repeat(64)),h);
 assert.ok(safeEqualHex(h,h));
 assert.equal(safeEqualHex(h,'a'.repeat(64)),false);
 assert.equal(safeEqualHex(h.slice(0,63),h),false);
 assert.notEqual(await passwordHash('wrong','a'.repeat(64)),h);
});
test('Account identity routing is deterministic but does not leak raw emails or usernames',async()=>{
 const key='TEST_ONLY_FAKE_NAMESPACE_KEY_WITH_AT_LEAST_40_CHARACTERS';
 const a=await namespacedHash(key,'email:alice@example.invalid');
 const b=await namespacedHash(key,'email:bob@example.invalid');
 const handle=await namespacedHash(key,'handle:alice');
 assert.match(a,/^[0-9a-f]{64}$/);
 assert.equal(a,await namespacedHash(key,'email:alice@example.invalid'));
 assert.notEqual(a,b);assert.notEqual(a,handle);
 assert.ok(!a.includes('alice'));assert.ok(!a.includes('@'));
 assert.throws(()=>validAccountId('alice@example.invalid'));
 await assert.rejects(namespacedHash('too-short','email:alice@example.invalid'));
});
test('Session cookies are exact 64-byte-hex tokens, HttpOnly, Secure and not duplicated',async()=>{
 const t='a'.repeat(64);
 const cookie=sessionCookie(t);
 assert.match(cookie,/HttpOnly/);
 assert.match(cookie,/Secure/);
 assert.match(cookie,/SameSite=Lax/);
 assert.match(cookie,/Max-Age=604800/);
 assert.equal(readSessionCookie(new Request('https://demo.invalid',{headers:{cookie:'other=1; talera_sid='+t}})),t);
 assert.equal(readSessionCookie(new Request('https://demo.invalid',{headers:{cookie:'talera_sid='+t+'; talera_sid='+t}})),null);
 assert.equal(readSessionCookie(new Request('https://demo.invalid',{headers:{cookie:'talera_sid=bad'}})),null);
 assert.notEqual(await shaHex(t),t);
 assert.match(sessionCookie('',0),/Max-Age=0/);
});

function streamedRequest(chunks,headers={},onCancel=()=>undefined){
 let pulls=0;
 const stream=new ReadableStream({
  pull(controller){if(pulls>=chunks.length){controller.close();return}controller.enqueue(chunks[pulls++])},
  cancel(reason){onCancel(reason)}
 },{highWaterMark:0});
 return {request:new Request('https://synthetic.invalid/',{method:'POST',headers,body:stream,duplex:'half'}),pulls:()=>pulls};
}
test('byte limit works with absent or low Content-Length and cancels before consuming the whole stream',async()=>{
 for(const headers of [{},{'content-length':'1'}]){
  let cancelled=0;
  const source=streamedRequest(Array.from({length:32},()=>new Uint8Array(1024)),headers,()=>{cancelled++});
  await assert.rejects(readBoundedBytes(source.request,16000),/BODY_TOO_LARGE/);
  assert.equal(cancelled,1);assert.equal(source.pulls(),16);
  assert.equal(source.request.body.locked,false);
 }
});
test('header above bound rejects before consuming, and zero/exact length retains original bytes',async()=>{
 const source=streamedRequest([Uint8Array.of(1,2,3)],{'content-length':'4'});
 await assert.rejects(readBoundedBytes(source.request,3),/BODY_TOO_LARGE/);assert.equal(source.pulls(),0);
 assert.deepEqual(await readBoundedBytes(new Request('https://synthetic.invalid/'),0),new Uint8Array());
 assert.deepEqual(await readBoundedBytes(streamedRequest([Uint8Array.of(1,2),Uint8Array.of(3)]).request,3),Uint8Array.of(1,2,3));
});
test('split Unicode and exact JSON boundary retain existing semantics',async()=>{
 const text='{"title":"é🌷"}',bytes=new TextEncoder().encode(text);
 assert.equal(await readBoundedText(streamedRequest([bytes.slice(0,12),bytes.slice(12)]).request,bytes.length),text);
 assert.deepEqual(await body(streamedRequest([bytes]).request),JSON.parse(text));
 const limit=new TextEncoder().encode(JSON.stringify('x'.repeat(15998)));
 assert.equal(limit.length,16000);assert.equal((await body(streamedRequest([limit]).request)).length,15998);
 await assert.rejects(body(streamedRequest([new Uint8Array(16001)]).request),/BODY_TOO_LARGE/);
});
test('internal share keeps its own error contract; cancellation cannot stall rejection',async()=>{
 const source=streamedRequest([Uint8Array.of(1,2,3)],{},()=>new Promise(()=>{}));
 await assert.rejects(readBoundedBytes(source.request,2,'REQUEST_TOO_LARGE'),/REQUEST_TOO_LARGE/);
 assert.equal(source.request.body.locked,false);
});
test('many tiny chunks do not retain extra byte storage or change byte identity',async()=>{
 const expected=Uint8Array.from({length:5001},(_,i)=>i&255);
 const chunks=Array.from(expected,x=>Uint8Array.of(x));
 const bytes=await readBoundedBytes(streamedRequest(chunks).request,6000);
 assert.deepEqual(bytes,expected);assert.equal(bytes.buffer.byteLength,expected.length);
});
