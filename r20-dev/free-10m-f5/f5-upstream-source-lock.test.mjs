import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {RAW_HTML,RAW_F5,TRANSFORMED_F5,verifyAnonymousShell,createF5UpstreamLock} from '../free-10m-delivery/approved-source-lock.mjs';
import {referencePages,verifiedPublicScripts,verifiedPublicSupport} from './generated/public-template-map.mjs';
const delivery=fileURLToPath(new URL('../free-10m-delivery/',import.meta.url));
const read=uri=>readFileSync(path.join(delivery,'public',uri.slice(1)));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const change=bytes=>Buffer.concat([bytes,Buffer.from('\n')]);

test('all three original anonymous HTML snapshots are pinned before use, not merely after assetization',()=>{
 for(const route of Object.keys(RAW_HTML)){
  const bytes=readFileSync(path.join(delivery,'generated','reference-'+route.slice(1)+'.html'));
  assert.equal(sha(bytes),RAW_HTML[route]);verifyAnonymousShell(route,bytes);
  assert.throws(()=>verifyAnonymousShell(route,change(bytes)),/APPROVED_RAW_ANONYMOUS_SHELL_DRIFT/);
 }
 assert.throws(()=>verifyAnonymousShell('/unknown',Buffer.from('x')),/unapproved route/);
});

test('known public script and branding source bytes match the existing verified asset package',()=>{
 const originalMenu=readFileSync(new URL('./generated/approved-menu-original.mjs',import.meta.url));
 const raw={ '/__clean/menu-integration.mjs':originalMenu,
  '/__clean/guest-presentation-v55.js':read(verifiedPublicScripts['/__clean/guest-presentation-v55.js']) };
 for(const name of ['/pwa-192.png','/pwa-512.png','/apple-touch-icon.png','/favicon.png','/talera-brand-v9.svg'])
  raw[name]=read(verifiedPublicSupport[name]);
 const sw=readFileSync(new URL('./f5-offline-sw.mjs',import.meta.url),'utf8');
 assert.equal(sw.match(/const SW_SHA='([a-f0-9]{64})'/)?.[1],RAW_F5['/sw.js'],'reuse existing immutable original SW pin');
 const lock=createF5UpstreamLock();
 for(const [route,bytes] of Object.entries(raw)){
  assert.equal(sha(bytes),RAW_F5[route]);lock.observeRaw(route,bytes);
  assert.throws(()=>createF5UpstreamLock().observeRaw(route,change(bytes)),/APPROVED_RAW_F5_SOURCE_DRIFT/);
  assert.throws(()=>lock.observeRaw(route,bytes),/DUPLICATE_F5_SOURCE/);
 }
 assert.throws(()=>createF5UpstreamLock().observeRaw('/sw.js',Buffer.from('changed')),/APPROVED_RAW_F5_SOURCE_DRIFT/);
});

test('each of the six not-yet-observed original sources must transform to the exact approved output',()=>{
 const files={'/vertelmodus-embed?mode=present':referencePages['/vertelmodus-embed'],
 '/vertelmodus-embed?mode=record':referencePages['/vertelmodus-embed-record'],
 '/manifest.webmanifest':verifiedPublicSupport['/manifest.webmanifest']};
 for(const n of ['/__clean/ui-integration.mjs','/__clean/social-controller.mjs','/__clean/share-controller.mjs'])files[n]=verifiedPublicScripts[n];
 assert.deepEqual(Object.keys(files).sort(),Object.keys(TRANSFORMED_F5).sort());
 for(const [route,uri] of Object.entries(files)){
  const bytes=read(uri); assert.equal(sha(bytes),TRANSFORMED_F5[route]);
  const lock=createF5UpstreamLock();
  assert.throws(()=>lock.verifyTransformed(route,bytes),/F5_RAW_SOURCE_NOT_OBSERVED/);
  lock.observeRaw(route,Buffer.from('synthetic pre-transform observation'));
  assert.throws(()=>lock.verifyTransformed(route,change(bytes)),/APPROVED_TRANSFORMED_F5_SOURCE_DRIFT/);
  lock.verifyTransformed(route,bytes);assert.throws(()=>lock.verifyTransformed(route,bytes),/DUPLICATE_F5_TRANSFORMED_SOURCE/);
 }
});

test('a missing or unexpected source must prevent completion of the build',()=>{
 const lock=createF5UpstreamLock();
 assert.throws(()=>lock.observeRaw('/unexpected.js',Buffer.from('x')),/UNAPPROVED_F5_SOURCE/);
 assert.throws(()=>lock.finish(),/F5_SOURCE_INVENTORY_INCOMPLETE/);
 assert.equal(Object.keys(RAW_F5).length,8);
 assert.equal(Object.keys(TRANSFORMED_F5).length,6);
 assert.ok(Object.keys(RAW_F5).every(k=>!Object.hasOwn(TRANSFORMED_F5,k)));
});
