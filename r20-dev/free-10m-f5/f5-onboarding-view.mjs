import {onboardingDutchSource} from './f5-language-catalog.mjs';

const escapeHtml=value=>String(value).replace(/[&<>"']/g,char=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
})[char]);

function text(key){
 return '<span data-talera-text="'+key+'">'+escapeHtml(onboardingDutchSource[key])+'</span>';
}

function heading(key){
 return '<h1 id="talera-onboarding-title" tabindex="-1">'+text(key)+'</h1>';
}

function field(key,attributes){
 return '<label>'+text(key)+'<input '+attributes+'></label>';
}

function action(key,intent,{kind='button',style='secondary'}={}){
 return '<button class="'+style+'" type="'+kind+'" data-onboarding-action="'+intent+'">'+text(key)+'</button>';
}

function legalLink(key,route){
 // The controller supplies an approved same-origin route when available.
 if(typeof route!=='string'||!/^\/(?!\/)[a-z0-9/_-]+\/?$/.test(route))return '';
 return '<a href="'+escapeHtml(route)+'">'+text(key)+'</a>';
}

export function renderOnboardingStep(step,{termsRoute,privacyRoute,birthYearMax=new Date().getUTCFullYear(),finished=false}={}){
 let content;
 const next=intent=>action('onboarding.next',intent,{kind:'submit',style:'primary'});
 switch(step){
 case 1:
  content=heading('onboarding.welcome.title')+'<p>'+text('onboarding.welcome.intro')+'</p>'+
   '<form data-onboarding-form="welcome">'+field('onboarding.welcome.name',
    'name="givenName" maxlength="100" autocomplete="given-name"')+
   action('onboarding.welcome.start','welcome',{kind:'submit',style:'primary'})+'</form>'+
   action('onboarding.welcome.signIn','sign-in');
  break;
 case 2:
  content=heading('onboarding.account.title')+'<form data-onboarding-form="account">'+
   field('onboarding.account.username','name="username" minlength="3" maxlength="30" autocomplete="username" required')+
   field('onboarding.account.email','name="email" type="email" autocomplete="email" required')+
   field('onboarding.account.password','name="password" type="password" minlength="8" maxlength="128" autocomplete="new-password" required')+
   field('onboarding.account.confirm','name="passwordConfirmation" type="password" minlength="8" maxlength="128" autocomplete="new-password" required')+
   legalLink('onboarding.account.terms',termsRoute)+legalLink('onboarding.account.privacy',privacyRoute)+
   next('account')+'</form>'+action('onboarding.account.browse','browse');
  break;
 case 3:
  if(!Number.isInteger(birthYearMax)||birthYearMax<1900||birthYearMax>9999)throw Error('INVALID_ONBOARDING_YEAR_LIMIT');
  content=heading('onboarding.birth.title')+'<p>'+text('onboarding.birth.reason')+'</p>'+
   '<form data-onboarding-form="birth">'+field('onboarding.birth.year',
    'name="birthYear" type="number" inputmode="numeric" min="1900" max="'+birthYearMax+'" step="1" autocomplete="bday-year" required')+
   next('birth')+'</form>';
  break;
 case 4:
  content=finished?heading('onboarding.finish.title')+
   action('onboarding.finish.firstMemory','first-memory',{style:'primary'})+
   action('onboarding.finish.browse','browse'):
   heading('onboarding.quality.title')+
   '<form data-onboarding-form="quality"><label class="switch onboarding-quality-card">'+
   '<input type="radio" name="profile" value="maximum" aria-labelledby="onboarding-maximum-label" aria-describedby="onboarding-maximum-help" checked>'+
   '<span><strong id="onboarding-maximum-label">'+text('onboarding.quality.maximum')+'</strong>'+
   '<span id="onboarding-maximum-help" class="onboarding-quality-help">'+text('onboarding.quality.maximumHelp')+'</span></span></label>'+
   '<label class="switch onboarding-quality-card">'+
   '<input type="radio" name="profile" value="compact" aria-labelledby="onboarding-compact-label" aria-describedby="onboarding-compact-help">'+
   '<span><strong id="onboarding-compact-label">'+text('onboarding.quality.compact')+'</strong>'+
   '<span id="onboarding-compact-help" class="onboarding-quality-help">'+text('onboarding.quality.compactHelp')+'</span></span></label>'+
   '<p>'+text('onboarding.quality.newOnly')+'</p>'+
   '<p class="onboarding-compact-note" aria-live="polite">'+text('onboarding.quality.keepOriginals')+'</p>'+
   action('onboarding.save','quality',{kind:'submit',style:'primary'})+'</form>';
  break;
 default:
  throw Error('INVALID_ONBOARDING_STEP');
 }
 const progress=onboardingDutchSource['onboarding.progress'].replace('{step}',String(step));
 return '<section aria-labelledby="talera-onboarding-title" data-onboarding-step="'+step+'">'+
  '<p data-talera-text="onboarding.progress" data-talera-params="'+escapeHtml(JSON.stringify({step}))+'">'+escapeHtml(progress)+'</p>'+
  content+(step>1&&!finished?action('onboarding.back','back'):'')+
  (step===4&&!finished?'<p class="onboarding-quality-footnote">'+text('onboarding.quality.tv')+'</p>':'')+'</section>';
}
