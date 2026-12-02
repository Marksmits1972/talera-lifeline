import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {RAW_HTML,RAW_F5,verifyAnonymousShell,createF5UpstreamLock} from '../free-10m-delivery/approved-source-lock.mjs';
import {verifiedPublicScripts,verifiedPublicSupport} from './generated/public-template-map.mjs';
import {LEGACY_WELCOME_URL,CUSTOM_WELCOME_URL,rewriteWelcomeLink} from './f5-domain-links.mjs';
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
 // The only approved guest-script transformation is the exact welcome URL.
 // Reverse just that substitution for the original source pin; all other
 // bytes must still match RAW_F5. Verify the served URL and round trip.
 const servedGuest=read(verifiedPublicScripts['/__clean/guest-presentation-v55.js']);
 const servedText=servedGuest.toString('utf8');
 assert.equal(servedText.split(CUSTOM_WELCOME_URL).length,2,'exact branded guest welcome URL');
 assert.ok(!servedText.includes(LEGACY_WELCOME_URL),'no legacy guest welcome URL');
 const rawGuest=Buffer.from(servedText.replace(CUSTOM_WELCOME_URL,LEGACY_WELCOME_URL));
 assert.deepEqual(Buffer.from(rewriteWelcomeLink(rawGuest.toString('utf8'))),servedGuest);
 const raw={ '/__clean/menu-integration.mjs':originalMenu,
  '/__clean/guest-presentation-v55.js':rawGuest };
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

test('all fourteen observed source digests are now pinned before transformation',()=>{
 const report=JSON.parse(readFileSync(new URL('./generated/f5-build-report.json',import.meta.url),'utf8'));
 assert.deepEqual(report.upstreamRawSourceDigests,RAW_F5);
 const routes=['/vertelmodus-embed?mode=present','/vertelmodus-embed?mode=record',
  '/__clean/ui-integration.mjs','/__clean/social-controller.mjs','/__clean/share-controller.mjs','/manifest.webmanifest'];
 for(const route of routes){
  assert.match(RAW_F5[route],/^[a-f0-9]{64}$/);
  assert.throws(()=>createF5UpstreamLock().observeRaw(route,Buffer.from('modified raw source')),/APPROVED_RAW_F5_SOURCE_DRIFT/);
 }
});

test('a missing or unexpected source must prevent completion of the build',()=>{
 const lock=createF5UpstreamLock();
 assert.throws(()=>lock.observeRaw('/unexpected.js',Buffer.from('x')),/UNAPPROVED_F5_SOURCE/);
 assert.throws(()=>lock.finish(),/F5_SOURCE_INVENTORY_INCOMPLETE/);
 assert.equal(Object.keys(RAW_F5).length,14);
});
