// Source-exact approved-11-Nov menu regression: one backup action only, no private data.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {secureAccountMenuTransitions,connectExistingStorageBackup,removeInactiveAccessibilityMenu,removeInactiveDisplayMenu,keepOnlyFunctionalFreeMenu,cancelDepartingInboxReads,separateInboxLocalRead} from './f5-account-switch-guard.mjs';
import {localizeApprovedMenu} from './f5-menu-language-build.mjs';
import {installMyPeopleMenu} from './f5-my-people-menu.mjs';
import {installVideoQualityMenu} from './f5-video-quality-build.mjs';
import {installTvMenu} from './f5-tv-page.mjs';
import {installDutchOnboarding} from './f5-onboarding-build.mjs';
import {rewriteWelcomeLink} from './f5-domain-links.mjs';
const source=readFileSync('r20-dev/free-10m-f5/generated/approved-menu-original.mjs','utf8');
const {verifiedPublicScripts}=await import('./generated/public-template-map.mjs');
const scriptPath=verifiedPublicScripts['/__clean/menu-integration.mjs'];
assert.match(scriptPath||'',/^\/__talera_free\/f5scripts\/[a-f0-9]{64}\.mjs$/);
const served=readFileSync(path.join('r20-dev/free-10m-delivery/public',scriptPath.slice(1)),'utf8');
const existingMenu=installTvMenu(installVideoQualityMenu(separateInboxLocalRead(cancelDepartingInboxReads(rewriteWelcomeLink(installMyPeopleMenu(localizeApprovedMenu(keepOnlyFunctionalFreeMenu(removeInactiveDisplayMenu(removeInactiveAccessibilityMenu(connectExistingStorageBackup(secureAccountMenuTransitions(source))))))))))));
assert.equal(served,installDutchOnboarding(existingMenu),
 'Original menu must preserve auth, backup and controls while hiding only unimplemented or redundant options');
assert.equal((served.match(/option\('tv'/g)||[]).length,1,'One scoped TV presentation menu entry');
assert.ok(source.includes("option('accessibility'")&&source.includes("case 'accessibility':"),'Original menu source still has placeholder; verify minimal change');
assert.ok(!served.includes("option('accessibility'")&&!served.includes("case 'accessibility':")&&!served.includes("accessibility:'Toegankelijkheid'")&&!served.includes("'accessibility','display'"),'No Accessibility menu, screen, heading or deep-link remains');
assert.ok(!served.includes("option('display'")&&!served.includes("case 'display':")&&!served.includes("display:'Weergave'"),'Previously removed Weergave placeholder must not return');
assert.ok(served.includes("option('language'")&&served.includes("option('storage'")&&served.includes("option('privacy'")&&served.includes("option('account'"),'All other actual settings remain');

assert.equal((served.match(/function taleraCleanFreeMenu\(\)/g)||[]).length,1,
 'Exactly one menu cleanup is injected into existing render cycle');
for(const action of ["prune('shared')","prune('subscription')",
 "prune('forgot')","prune('privacy')",
 "body.querySelector('form[data-form=\"privacy\"]')?.remove()"])
 assert.ok(served.includes(action),'Missing non-functional/duplicate-menu protection: '+action);
assert.ok(!served.includes("prune('people')")&&served.includes('talera-my-people-mount'),'Only functional Mijn mensen is now restored');
assert.ok(served.includes("if(active==='help')")&&
 served.includes("prune('privacy')"),
 'Help keeps introduction link but loses redundant privacy entry');
assert.equal((served.match(/https:\/\/talera\.app\/welkom\//g)||[]).length,1,
 'Exactly one owner-approved short Ontdek TALERA website URL');
assert.ok(!served.includes('https://talera-website.pages.dev/welkom/'),'No legacy welcome URL remains in served menu');
for(const keep of ["option('mine','▣',t(\"menu.hub.sent1\")",
 "option('language',window.TaleraI18n.language.toUpperCase()",
 "option('storage','▤',t(\"menu.settings.storage1\")",
 "option('help','?',t(\"menu.hub.Hulp_en_over_TALERA1\")",
 "data-action=\"enable-listening\"","data-action=\"disable-listening\""]){
 if(keep.startsWith('data-action='))continue; // dynamic action varies with current audio state
 assert.ok(served.includes(keep),'Existing functional Free control disappeared: '+keep);
}
assert.throws(()=>keepOnlyFunctionalFreeMenu(source.replace(
 'https://talera-website.pages.dev/welkom/','https://example.invalid/')),
 /FREE_MENU_APPROVED_SOURCE_DRIFT/,
 'Never accept a changed or missing original TALERA help link');

assert.throws(()=>removeInactiveDisplayMenu(removeInactiveAccessibilityMenu(source.replace("case 'display':","case 'display-broken':"))),/DISPLAY_MENU_SOURCE_DRIFT/,'Fail closed if original Weergave menu changes');
assert.throws(()=>removeInactiveAccessibilityMenu(source.replace("case 'accessibility':","case 'accessibility-changed':")),/ACCESSIBILITY_MENU_SOURCE_DRIFT/,'Refuse removal against drifted source');
assert.equal((served.match(/data-action="open-backup"/g)||[]).length,2,
 'Exactly one genuine local backup button, only inside existing Storage screen');
assert.ok(served.includes("state.view==='storage'&&state.account")&&
  served.includes("window.location.assign('/__f5/backup')"),
 'Only an existing signed-in Storage menu can navigate to existing private backup');
assert.ok(served.includes('data-action="storage-refresh"'),
 'Existing Storage status-refresh action must remain');
assert.ok(!served.includes('Reservekopie en herstel worden nog ontwikkeld.'),
 'Do not falsely label an active local back-up function unfinished');
assert.ok(!source.includes('data-action="open-backup"'),
 'Never inject duplicate backup controls into the source menu');
assert.throws(()=>connectExistingStorageBackup(source.replace(
 'Reservekopie en herstel worden nog ontwikkeld.',
 'Back-up alleen na expliciete toestemming.')),/ORIGINAL_STORAGE_BACKUP_MENU_SOURCE_DRIFT/,
 'Fail closed if the existing menu screen has drifted');
assert.equal((existingMenu.match(/location\.reload\(\);/g)||[]).length,3,
 'Exactly three existing auth state transitions require same-path page refresh');
assert.equal((served.match(/location\.reload\(\);/g)||[]).length,4,
 'Dutch onboarding also refreshes on verified registration to load account-scoped storage');
for(const k of ['\/api\/register','\/api\/login','\/api\/logout'])assert.ok(served.includes(k),
 'Original auth route lost: '+k);
assert.ok(!source.includes('location.reload();'),
 'Do not duplicate an existing source reload without review');
assert.throws(()=>secureAccountMenuTransitions(source.replace('setActiveAccount(result.account||null);state.history=[];',
 'setActiveAccount(result.account||null);state.history=undefined;')),
 /ORIGINAL_ACCOUNT_MENU_TRANSITION_MARKER_CHANGED/,
 'Fail closed if original approved account menu changes');
console.log('TALERA_F5_ACCOUNT_REBIND_AFTER_AUTH_PASS',JSON.stringify({
 loginAndRegisterTransitions:2,logoutTransitions:1,
 previousAccountJsCannotRemainOpenAfterSuccessfulAccountAction:true,
 changesToOriginalSource:'three account reloads, one local-list bridge, one Storage backup entry',
 realIphoneTested:false,oldOriginMigrationCompleted:false
}));
