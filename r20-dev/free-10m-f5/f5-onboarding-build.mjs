import assert from 'node:assert/strict';
import {renderOnboardingStep} from './f5-onboarding-view.mjs';
import {privateAccountScope} from './f5-local-scope.mjs';
import {onboardingDutchSource} from './f5-language-catalog.mjs';

export function installDutchOnboarding(source){
 const startup=source.match(/^.*void checkSession\(\);$/gm);
 assert.equal(startup?.length,1,'ONBOARDING_MENU_SOURCE_DRIFT');
 const view=JSON.stringify([null,...[1,2,3,4].map(step=>renderOnboardingStep(step)),renderOnboardingStep(4,{finished:true})]);
 const notices=JSON.stringify(onboardingDutchSource);
 const renderMarker='function render(){';
 assert.equal(source.split(renderMarker).length,2,'ONBOARDING_RENDER_SOURCE_DRIFT');
 return source.replace(startup[0],()=>`const onboardingViews=${view};
const onboardingCopy=${notices};
const onboardingAccountScope=${privateAccountScope.toString()};
`+String.raw`
style.textContent+=
 '#talera-more-menu[data-onboarding-view] .body{padding-bottom:max(24px,env(safe-area-inset-bottom))}'+
 '#talera-more-menu[data-onboarding-view] .switch input{flex:0 0 auto}'+
 '#talera-more-menu [data-onboarding-step="4"] h1{display:block}'+
 '#talera-more-menu .onboarding-quality-card{align-items:flex-start;padding:12px;border:1px solid #d6e0e6;border-radius:12px;background:#fff}'+
 '#talera-more-menu .onboarding-quality-card:has(input:checked){border-color:#315d78;background:#f4f8fa}'+
 '#talera-more-menu .onboarding-quality-help{display:block;margin-top:3px;font-weight:400;line-height:1.45}'+
 '#talera-more-menu .onboarding-compact-note{display:none}'+
 '#talera-more-menu form[data-onboarding-form="quality"]:has(input[value="compact"]:checked) .onboarding-compact-note{display:block}'+
 '#talera-more-menu .onboarding-quality-footnote{font-size:.85em;margin-top:12px}'+
 '@media(max-width:600px){#talera-more-menu[data-onboarding-view] .panel{height:100dvh;border-radius:0;padding-top:env(safe-area-inset-top)}}';
const onboardingResume='talera-onboarding-resume-v1';
const onboardingEntry='talera-onboarding-entry-v1';
const onboardingDutch=()=>String(window.TaleraI18n?.language||'').split('-')[0]==='nl';
let onboardingStep=1,onboardingName='',onboardingAccount=null,onboardingFinished=false,onboardingBusy=false;
function clearOnboardingInput(){
 onboardingName='';
 onboardingAccount=null;
}
function showOnboarding(step){
 onboardingStep=step;
 // Resume at the account form when credentials were lost on reload.
 // The welcome name and all account fields stay in browser memory only.
 try{
  if(step===1)sessionStorage.removeItem(onboardingEntry);
  else if(step<4)sessionStorage.setItem(onboardingEntry,'account');
 }catch{}
 state.notice='';
 state.error=false;
 if(state.view!=='onboarding')open('onboarding');
 else render();
 body.querySelector('#talera-onboarding-title')?.focus();
}
function onboardingError(key){
 let message=body.querySelector('[data-onboarding-error]');
 if(!message){
  message=document.createElement('p');
  message.dataset.onboardingError='';
  message.setAttribute('role','alert');
  body.append(message);
 }
 message.textContent=onboardingCopy[key];
}
shell.addEventListener('click',event=>{
 const button=event.target.closest('button');
 if(!button)return;
 if(button.dataset.view==='register'&&onboardingDutch()&&!state.account&&
    document.documentElement.dataset.taleraAuth==='signed-out'&&location.pathname==='/mijn-leven'){
  event.stopImmediatePropagation();
  event.preventDefault();
  clearOnboardingInput();
  onboardingFinished=false;
  let started;
  try{started=sessionStorage.getItem(onboardingEntry)==='account'}catch{}
  showOnboarding(started?2:1);
  return;
 }
 if(state.view!=='onboarding')return;
 const intent=button.dataset.onboardingAction;
 if(onboardingBusy&&(intent||button.dataset.action)){
  event.stopImmediatePropagation();event.preventDefault();return;
 }
 if(button.dataset.action==='back'&&onboardingStep>1&&onboardingStep<4){
  event.stopImmediatePropagation();
  event.preventDefault();
  if(onboardingStep===3)onboardingAccount=null;
  showOnboarding(onboardingStep-1);
  return;
 }
 if(button.dataset.action==='close'||button.dataset.action==='back')clearOnboardingInput();
 if(!intent||button.type==='submit')return;
 event.stopImmediatePropagation();
 event.preventDefault();
 if(intent==='sign-in'){clearOnboardingInput();go('login')}
 if(intent==='browse'){clearOnboardingInput();close()}
 if(intent==='first-memory'&&onboardingFinished)location.assign('/tell');
 if(intent==='back'){
  if(onboardingStep===4){close();return}
  if(onboardingStep===3)onboardingAccount=null;
  showOnboarding(onboardingStep-1);
 }
},true);
shell.addEventListener('submit',async event=>{
 const form=event.target;
 const step=form.dataset.onboardingForm;
 if(state.view!=='onboarding'||!step)return;
 event.stopImmediatePropagation();
 event.preventDefault();
 if(onboardingBusy)return;
 const data=new FormData(form);
 if(step==='welcome'&&onboardingStep===1){
  onboardingName=String(data.get('givenName')||'').trim();
  showOnboarding(2);
 }else if(step==='account'&&onboardingStep===2){
  if(data.get('password')!==data.get('passwordConfirmation')){
   onboardingError('onboarding.account.mismatch');return;
  }
  onboardingAccount={username:data.get('username'),email:data.get('email'),password:data.get('password')};
  showOnboarding(3);
 }else if(step==='birth'&&onboardingStep===3&&onboardingAccount){
  onboardingBusy=true;
  const credentials=onboardingAccount;
  onboardingAccount=null;
  try{
   // Probe storage before registering so step four can resume after the existing auth reload.
   sessionStorage.setItem(onboardingResume,'');
   const result=await api('/api/register','POST',{
    ...credentials,displayName:onboardingName||credentials.username,birthYear:Number(data.get('birthYear'))
   });
   if(!result.account?.id)throw Error('ONBOARDING_ACCOUNT_UNVERIFIED');
   sessionStorage.setItem(onboardingResume,result.account.id);
   sessionStorage.removeItem(onboardingEntry);
   location.reload();
  }catch{
   showOnboarding(2);
   onboardingError('onboarding.account.registrationFailed');
  }finally{onboardingBusy=false}
 }else if(step==='quality'&&onboardingStep===4&&!onboardingFinished){
  const scope=compactStorageScope();
  let pending;
  try{pending=sessionStorage.getItem(onboardingResume)}catch{}
  if(!scope||!pending||pending!==state.account?.id)return;
  onboardingBusy=true;
  const epoch=authEpoch;
  let hash;
  try{hash=await onboardingAccountScope(pending)}
  catch{onboardingError('onboarding.quality.saveFailed');return}
  finally{onboardingBusy=false}
  if(epoch!==authEpoch||pending!==state.account?.id||scope!==compactStorageScope()||
     scope!=='talera-free-local-'+hash.slice(0,32)+'-v1')return;
  const profile=data.get('profile');
  if(!writeMediaImportPreference(profile,scope,{confirmed:profile==='compact'})){
   onboardingError('onboarding.quality.saveFailed');return;
  }
  try{sessionStorage.removeItem(onboardingResume)}catch{}
  onboardingFinished=true;
  showOnboarding(4);
 }
},true);
document.addEventListener('talera:languagechange',()=>{
 if(onboardingDutch()||state.view!=='onboarding'||onboardingBusy)return;
 clearOnboardingInput();
 close();
});
document.addEventListener('talera:auth-ready',event=>{
 if(!event.detail?.authenticated||!onboardingDutch()||location.pathname!=='/mijn-leven')return;
 try{
  if(state.account?.id&&sessionStorage.getItem(onboardingResume)===state.account.id&&compactStorageScope())
   showOnboarding(4);
 }catch{}
});
`+startup[0]).replace(" case 'register':",` case 'onboarding':
  html=onboardingViews[onboardingFinished?5:onboardingStep];break;
 case 'register':`).replace(renderMarker,renderMarker+`
 shell.toggleAttribute('data-onboarding-view',state.view==='onboarding');`);
}
