import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {normalizePeoplePhone,sanitizePeopleContact,parsePeopleVcards,peoplePickerCandidates,planPeopleChanges,openPeopleStore} from './f5-my-people.mjs';

test('canonical phone numbers never guess a country or accept extension/script input',()=>{
 assert.equal(normalizePeoplePhone('+31 (6) 0000-0123'),'+31600000123');
 assert.equal(normalizePeoplePhone('0031 600 000 123'),'+31600000123');
 assert.equal(normalizePeoplePhone('06 0000 0123'),'0600000123');
 assert.equal(normalizePeoplePhone(''),'');
 for(const bad of ['+012345','1','foo','+31 123;ext=7','+1234567890123456','<img>'])assert.throws(()=>normalizePeoplePhone(bad),/PHONE_INVALID/);
});
test('only name, chosen number and explicit favorites survive contact sanitization',()=>{
 assert.deepEqual(sanitizePeopleContact({name:'  Mama  ',phone:'0031600000123',favorite:true,accountId:'spoof',email:'private',notes:'private'}),{name:'Mama',phone:'+31600000123',favorite:true});
 assert.throws(()=>sanitizePeopleContact({name:'   '}),/NAME_INVALID/);
});
test('vCard parsing preserves choice of numbers and excludes every unwanted field',()=>{
 const vcard='BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Anna\\, test\r\nTEL;TYPE=CELL:+31 600 000 123\r\nTEL;TYPE=HOME:0031600000123\r\nTEL;VALUE=uri:tel:+31600000124\r\nEMAIL:secret@example.invalid\r\nNOTE:private\r\nPHOTO;ENCODING=b:123\r\nEND:VCARD\r\nBEGIN:VCARD\r\nFN:Bert\r\n  test\r\nEND:VCARD';
 assert.deepEqual(parsePeopleVcards(vcard),[{name:'Anna, test',phones:['+31600000123','+31600000124']},{name:'Bert test',phones:[]}]);
 assert.deepEqual(parsePeopleVcards('BEGIN:VCARD\nFN:unfinished'),[]);
 assert.throws(()=>parsePeopleVcards(null),/VCARD_INVALID/);
});
test('native multiselect records omit e-mails, photos and unknown fields',()=>{
 assert.deepEqual(peoplePickerCandidates([{name:['Test'],tel:['0031600000123','+31600000123','bad'],email:['private'],icon:['secret']},{name:[],tel:['+31600000123']}]),[{name:'Test',phones:['+31600000123']}]);
});
test('repeated import creates no duplicate, never overwrites user name/favorite or associates an account',()=>{
 const existing=[{id:'existing',name:'My original',phone:'+31600000123',favorite:true}];
 let n=0;const result=planPeopleChanges(existing,[{name:'Changed',phone:'0031600000123',favorite:false,accountId:'spoof'},{name:'New',phone:'+31600000124'},{name:'Duplicate',phone:'+31600000124'}],()=>String(++n));
 assert.deepEqual(result.rows,[...existing,{id:'1',name:'New',phone:'+31600000124',favorite:false}]);
 assert.deepEqual(result.results,[{id:'existing',added:false},{id:'1',added:true},{id:'1',added:false}]);
});
test('no account or a stale account cannot open a contact store',async()=>{
 await assert.rejects(openPeopleStore('anonymous'),/ACCOUNT_REQUIRED/);
 await assert.rejects(openPeopleStore('00000000-0000-4000-8000-000000000001',{isCurrent:()=>false}),/ACCOUNT_CHANGED/);
});

test('local favorite does not wait for or restart linked-contact verification after a save',async()=>{
 // Exercise the exact embedded view source and its asynchronous event handlers.
 // The browser regression separately verifies real IndexedDB and real requests.
 class Element {
  constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.style={};this.attrs={};this.events={};this.classList={toggle(){}}}
  append(...children){this.children.push(...children)}
  replaceChildren(...children){this.children=children}
  remove(){}
  setAttribute(k,v){this.attrs[k]=v}
  addEventListener(k,f){this.events[k]=f}
  focus(){}
  querySelector(){return null}
  click(){this.events.click?.({preventDefault(){},stopPropagation(){}})}
 }
 const turn=()=>new Promise(r=>setImmediate(r));
 const until=async f=>{for(let i=0;i<30;i++){const v=f();if(v)return v;await turn()}return null};
 const mount=new Element('mount');
 let rows=[{id:'linked',name:'Existing',phone:'1',favorite:false,pairingApiUsed:true}],listCalls=0,held=false,release;
 const gate=new Promise(r=>{release=r});
 const context=vm.createContext({
  document:{getElementById:()=>mount,createElement:t=>new Element(t)},
  state:{view:'people',open:true,account:{id:'owner'}},authEpoch:1,
  window:{TaleraI18n:{language:'nl'},isSecureContext:false},navigator:{},
  t:(key,p)=>key+(p?.name?' '+p.name:''),
  openPeopleStore:async()=>({
   list:async()=>rows.map(r=>({...r})),
   add:async input=>{rows.push({id:'new',...input[0],favorite:false});return [{added:true}]},
   update:async(id,changes)=>{rows=rows.map(r=>r.id===id?{...r,...changes}:r)},
   close(){}
  }),
  fetch:async(_url,options)=>{
   const req=JSON.parse(options.body);assert.equal(options.headers['x-talera-expected-account'],'owner');
   if(req.action==='inbound-list')return {ok:true,json:async()=>({ok:true,items:[]})};
   if(req.action==='list'){
    if(++listCalls===2){held=true;await gate}
    return {ok:true,json:async()=>({ok:true,linked:['linked']})}
   }
   throw Error('unexpected');
  }
 });
 vm.runInContext(readFileSync(new URL('./f5-my-people-view.js',import.meta.url),'utf8')+'\ntaleraRenderPeopleView();',context);
 const find=(match,n=mount)=>match(n)?n:n.children.map(c=>find(match,c)).find(Boolean);
 try{
  assert.ok(await until(()=>listCalls===1));await turn();
  find(n=>n.textContent==='menu.people.add').click();
  find(n=>n.dataset.peopleField==='name').value='Synthetic';
  find(n=>n.dataset.peopleField==='phone').value='2';
  find(n=>n.textContent==='menu.people.save').click();
  const star=await until(()=>find(n=>n.attrs['aria-label']==='menu.people.favorite Synthetic'));
  assert.ok(star&&held);
  star.click();
  assert.ok(await until(()=>find(n=>n.attrs['aria-label']==='menu.people.unfavorite Synthetic')));
  assert.equal(rows.find(r=>r.id==='new').favorite,true);
  assert.equal(listCalls,2,'The local favorite does not trigger another linked-contact request');
 }finally{release()}
 assert.ok(await until(()=>find(n=>n.textContent==='menu.people.linked')));
 assert.ok(find(n=>n.attrs['aria-label']==='menu.people.unfavorite Synthetic'));
 assert.equal(rows.find(r=>r.id==='new').favorite,true);
 console.log('TALERA_MY_PEOPLE_LOCAL_FAVORITE_SOURCE_REPRO_PASS');
});
