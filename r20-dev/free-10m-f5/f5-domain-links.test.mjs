import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {LEGACY_WELCOME_URL,CUSTOM_WELCOME_URL,WELCOME_URL,publicGuestUrl,rewriteWelcomeLink,LEGACY_DESIGN_OG_IMAGE,stripLegacyDesignOpenGraph} from './f5-domain-links.mjs';
const app='https://talera-free-f5-storage-qa-20261109.mark-a39.workers.dev';
const token='A'.repeat(43),path='/s/'+token;
test('Only the exact existing redirect is canonicalized; claim and media stay first party',()=>{
 assert.equal(publicGuestUrl(app,path),'https://talera.app'+path);
 for(const other of [path+'/claim',path+'/preview',path+'/photo',path+'?x=1',path+'#x','/s/'+token+'x','/__social/shared/'+'a'.repeat(64),'/mijn-leven'])
  assert.equal(publicGuestUrl(app,other),app+other);
 for(const origin of ['http://127.0.0.1:8829','https://app.talera.app','https://evil.example','https://talera-free-f5-storage-qa-20261109.mark-a39.workers.dev.evil.example'])
  assert.equal(publicGuestUrl(origin,path),origin+path);
 const browser=runInNewContext('('+publicGuestUrl.toString()+')');
 assert.equal(browser(app,path),publicGuestUrl(app,path));
 assert.equal(browser('https://app.talera.app',path),'https://app.talera.app'+path);
});
test('Owner-approved welcome links use the real domain; preserve return fragments and restrict rewrites',()=>{
 const menu='<a href="'+LEGACY_WELCOME_URL+'" rel="noopener noreferrer">Ontdek TALERA</a>';
 assert.equal(WELCOME_URL,CUSTOM_WELCOME_URL);
 assert.equal(rewriteWelcomeLink(menu),menu.replace(LEGACY_WELCOME_URL,CUSTOM_WELCOME_URL));
 assert.equal(rewriteWelcomeLink(menu,LEGACY_WELCOME_URL),menu,'Legacy fallback remains explicit');
 const suffix='?via=gedeeld&v=2#terug='+encodeURIComponent(app+path);
 const guest='brandLink.href='+JSON.stringify(LEGACY_WELCOME_URL+suffix)+';';
 assert.equal(rewriteWelcomeLink(guest),'brandLink.href='+JSON.stringify(CUSTOM_WELCOME_URL+suffix)+';');
 assert.equal(rewriteWelcomeLink(menu,CUSTOM_WELCOME_URL),menu.replace(LEGACY_WELCOME_URL,CUSTOM_WELCOME_URL));
 assert.throws(()=>rewriteWelcomeLink(menu,'https://evil.example/welkom/'),/NOT_APPROVED/);
 assert.throws(()=>rewriteWelcomeLink(menu+menu),/SOURCE_DRIFT/);
 assert.throws(()=>rewriteWelcomeLink('<a href="https://example.invalid/">'),/SOURCE_DRIFT/);
});
test('Remove only the exact obsolete design-worker metadata; preserve icons and current preview',()=>{
 const stale='<meta property="og:image" content="'+LEGACY_DESIGN_OG_IMAGE+'">';
 const keep='<link rel="apple-touch-icon" href="/pwa-512.png"><meta property="og:image" content="'+app+path+'/preview">';
 assert.equal(stripLegacyDesignOpenGraph('<head>'+stale+keep+'</head>'),'<head>'+keep+'</head>');
 assert.equal(stripLegacyDesignOpenGraph(keep),keep);
 assert.throws(()=>stripLegacyDesignOpenGraph('<meta content="'+LEGACY_DESIGN_OG_IMAGE+'" property="og:image">'),/SOURCE_DRIFT/);
});
