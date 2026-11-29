import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as rules from '../src/contract-rules.js';
import * as equipment from '../src/equipment.js';
import * as training from '../src/training-modes.js';
import * as layouts from '../src/arena-layouts.js';
import * as career from '../src/career.js';
import * as maps from '../src/contract-maps.js';
import * as brand from '../src/brand.js';
import {SET} from '../src/settings.js';
import {Box3,Vector3} from 'three';
import {preloadOriginalPistolProp} from '../src/pistol-prop.js';
import {loadPistolFixture} from './pistol-fixture.mjs';
import {loadWeaponFixtures} from './weapon-fixture.mjs';

// Exercise the production interface with actual economy/contract rules. The
// first tests stub only DOM/WebGL; the last drives the actual room controls.
const source=fs.readFileSync(new URL('../src/safehouse.js',import.meta.url),'utf8').replace(/^import .+;\s*$/gm,'');
const ACCEPTED_KEY='quarantine.accepted-contract.v1';
const decode=s=>s.replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'");
function localStorage(ledger){
 const values=new Map();if(ledger)values.set(rules.CONTRACT_LEDGER_KEY,JSON.stringify(ledger));
 return {failWrites:false,getItem(key){return values.get(key)??null;},removeItem:key=>values.delete(key),setItem(key,value){if(this.failWrites)throw Error('Storage unavailable');values.set(key,String(value));}};
}
function earnedLedger(){
 let ledger=rules.loadContractLedger(localStorage());
 for(const id of ['past-due','final-notice']){const run=new rules.ContractRun(id,{id:'earned-'+id});run.start();for(const step of run.job.steps)run.completeStep(step.id);run.beginExtraction();run.update(2);ledger=rules.fileContract(ledger,run.report).ledger;}
 return ledger;
}
async function app({query='?safehouse',storage=localStorage(),session=localStorage(),roomFails=false,enterFails=false}={}){
 const events={},windowEvents={},nodes=new Map(),navigation=[];let activeElement=null,roomCallbacks,roomKit;
 const classes=()=>({values:new Set(),add(...names){names.forEach(n=>this.values.add(n));},remove(...names){names.forEach(n=>this.values.delete(n));},toggle(n,on){if(on===undefined)on=!this.values.has(n);on?this.values.add(n):this.values.delete(n);return on;},contains(n){return this.values.has(n);}});
 function node(tag='div',attrs=''){
  const element={tagName:tag.toUpperCase(),innerHTML:'',textContent:'',dataset:{},classList:classes(),hidden:false,disabled:/\bdisabled(?:\s|$|=)/.test(attrs),style:{},focus(){activeElement=this;},remove(){},closest(selector){return selector==='button'&&this.tagName==='BUTTON'?this:null;},querySelector(selector){return select(this.innerHTML,selector)[0]??null;}};
  for(const match of attrs.matchAll(/data-([\w-]+)="([^"]*)"/g))element.dataset[match[1].replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=decode(match[2]);
  return element;
 }
 function select(html,selector){
  const match=/\[data-([\w-]+)="([^"]*)"\]/.exec(selector);if(!match)return[];
  return [...html.matchAll(/<(button|a|select)\b([^>]*)>([\s\S]*?)<\/\1>/g)].filter(m=>m[2].includes(`data-${match[1]}="${match[2]}"`)).map(m=>{const n=node(m[1],m[2]);n.innerHTML=m[3];return n;});
 }
 const body=node('body');body.children=[];body.insertAdjacentHTML=(_position,html)=>{body.innerHTML+=html;for(const match of html.matchAll(/<([\w-]+)\b[^>]*\bid="([^"]+)"[^>]*>/g))nodes.set(match[2],node(match[1]));};
 const document={body,getElementById:id=>nodes.get(id),addEventListener:(type,fn)=>(events[type]??=[]).push(fn)};
 const scene={entered:false,leaveCount:0,enterOptions:[],leave(){this.entered=false;this.leaveCount++;},enter(options){this.enterOptions.push(options);this.entered=!enterFails;return !enterFails;},setLoadout(kit){roomKit=kit;},setContext(id){this.context=id;},unlock(){this.unlocked=true;},setAssignment(value){this.assignment=value;}};
 const context={mountCameraInterface(){return {dispose(){}};},...rules,...equipment,...training,...layouts,...career,...maps,...brand,document,sessionStorage:session,location:{search:query,assign:url=>navigation.push(url)},window:{addEventListener:(type,fn)=>(windowEvents[type]??=[]).push(fn)},URLSearchParams,setTimeout:()=>1,clearTimeout(){},console:{warn(){}},Math,
  loadContractLedger:()=>rules.loadContractLedger(storage),saveContractLedger:(_unused,value)=>rules.saveContractLedger(storage,value),loadCareer:()=>career.loadCareer(storage),
  async createSafehouseScene(_canvas,callbacks){roomCallbacks=callbacks;if(roomFails)throw Error('No WebGL');callbacks.onReady();return scene;},
 };
 new vm.Script(source,{filename:'safehouse.js'}).runInNewContext(context);await Promise.resolve();await Promise.resolve();await Promise.resolve();
 const panel=nodes.get('sh-panel');
 return {storage,session,scene,body,panel,nodes,navigation,get activeElement(){return activeElement;},get kit(){return roomKit;},get room(){return roomCallbacks;},get html(){return panel.hidden?'':panel.innerHTML;},get ledger(){return rules.loadContractLedger(storage);},get toast(){return nodes.get('sh-toast').textContent;},get objective(){return nodes.get('sh-objective').textContent;},
  click(key,value){const selector=`[data-${key}="${value}"]`,button=panel.querySelector(selector)??body.querySelector(selector);assert.ok(button,`button ${selector} exists`);for(const fn of events.click??[])fn({target:button});},
  change(id,value){for(const fn of events.change??[])fn({target:{id,value}});},
  key(code){for(const fn of events.keydown??[])fn({code,preventDefault(){},stopPropagation(){}});},
  fireStorage(){for(const fn of windowEvents.storage??[])fn({key:rules.CONTRACT_LEDGER_KEY});},
  lifecycle(type){for(const fn of windowEvents[type]??[])fn({});},
 };
}

test('boot is first-person with one objective, no dashboard, no cash and no premature pointer lock',async()=>{
 const view=await app({query:'?safehouse&station=loadout&job=paper-trail'});
 assert.equal(view.scene.entered,true);assert.equal(view.scene.enterOptions[0].capture,false);assert.equal(view.scene.leaveCount,0);assert.equal(view.panel.hidden,true);assert.equal(view.body.dataset.station,'room');assert.equal(view.ledger.cash,0);
 assert.equal(view.objective,'Read the current contract at the desk.');assert.doesNotMatch(view.body.innerHTML,/<nav|sh-hero|data-page|data-activity/);assert.ok(view.body.innerHTML.includes(`BUILD ${brand.BUILD}`));
 view.room.onStation('contracts');assert.match(view.html,/<h1>Paper Trail<\/h1>/);assert.equal(view.scene.entered,true);assert.equal(view.scene.leaveCount,0);assert.equal(view.scene.context,'contracts');assert.equal((view.html.match(/data-action="accept"/g)??[]).length,1);assert.doesNotMatch(view.html,/data-contract|href="\?contract/);
});

test('a contract is accepted at the desk and launched only through the street door',async()=>{
 const view=await app();view.room.onStation('door');assert.equal(view.navigation.length,0);assert.match(view.toast,/desk first/);
 view.room.onStation('contracts');view.click('action','accept');const accepted=JSON.parse(view.session.getItem(ACCEPTED_KEY));assert.equal(accepted.id,rules.CONTRACTS[0].id);assert.equal(view.navigation.length,0);assert.equal(view.panel.hidden,true);assert.equal(view.scene.entered,true);assert.equal(view.scene.assignment.accepted,true);assert.match(view.objective,/Leave through the door/);
 view.room.onStation('door');assert.deepEqual(view.navigation,[rules.contractURL(rules.CONTRACTS[0])]);assert.equal(view.session.getItem(ACCEPTED_KEY),null);assert.equal(view.scene.entered,false);
});

test('an accepted job survives refresh, next offer replaces it, return selects unfinished work',async()=>{
 const session=localStorage();session.setItem(ACCEPTED_KEY,JSON.stringify({id:'paper-trail'}));const view=await app({session});assert.match(view.objective,/Leave through the door/);view.room.onStation('contracts');assert.match(view.html,/Job accepted — close file/);view.click('action','next-job');assert.equal(session.getItem(ACCEPTED_KEY),null);assert.equal(view.objective,'Read the current contract at the desk.');assert.doesNotMatch(view.html,/<h1>Paper Trail<\/h1>/);assert.equal((view.html.match(/<h1>/g)??[]).length,1);
 const returned=await app({storage:localStorage(earnedLedger())});returned.room.onStation('contracts');assert.doesNotMatch(returned.html,/<h1>(Past Due|Final Notice)<\/h1>/);
});

test('both equipment stations expose field weapons and buy gear without stopping movement',async()=>{
 const storage=localStorage(earnedLedger()),view=await app({storage}),cash=view.ledger.cash;
 view.room.onStation('loadout');assert.match(view.html,/Personal kit/);assert.match(view.html,/Service Pistol/);for(const title of ['Compact SMG','Pump Shotgun','Service Carbine'])assert.ok(view.html.includes(title));assert.match(view.html,/data-category="weapon" aria-pressed="true"/);
 view.click('category','utility');view.click('purchase','ammo-pouch');assert.equal(view.ledger.cash,cash-400);assert.equal(view.ledger.loadout.utility,'ammo-pouch');assert.equal(view.kit.utility.id,'ammo-pouch');assert.equal(view.scene.entered,true);assert.equal(view.scene.leaveCount,0);
 view.click('equip','ammo-pouch');assert.equal(view.ledger.cash,cash-400);view.click('equip','no-utility');assert.equal(view.ledger.loadout.utility,'no-utility');view.click('equip','ammo-pouch');
 view.room.onContextExit('distance');assert.equal(view.panel.hidden,true);assert.equal(view.scene.entered,true);assert.equal(view.scene.context,null);
 view.room.onStation('shop');assert.match(view.html,/Personal kit/);view.click('category','armor');assert.match(view.html,/Light Vest/);view.click('category','utility');assert.match(view.html,/Ammo Pouch/);
 const reloaded=await app({storage});assert.equal(reloaded.kit.weapon.id,'pistol');assert.equal(reloaded.kit.utility.id,'ammo-pouch');assert.equal(reloaded.ledger.recent.length,2);assert.equal(reloaded.panel.hidden,true);
});

test('workbench exposes classic survival beside both practice modes without changing equipment or contract',async()=>{
 const storage=localStorage(earnedLedger()),session=localStorage(),view=await app({storage,session});
 view.room.onStation('contracts');view.click('action','accept');view.room.onStation('loadout');view.click('category','utility');view.click('purchase','ammo-pouch');
 const before=storage.getItem(rules.CONTRACT_LEDGER_KEY),accepted=session.getItem(ACCEPTED_KEY);
 for(const station of ['loadout','shop']){view.room.onStation(station);const links=[...view.html.matchAll(/<a data-quick-training="([^"]+)" href="([^"]+)">([^<]+)<\/a>/g)];assert.equal(links.length,4);assert.deepEqual(links.map(m=>[m[1],m[2],m[3]]),[['paintball','?mode=paintball&map=warehouse&difficulty=regular&autostart=1','Paintball'],['airsoft','?mode=airsoft&map=warehouse&difficulty=regular&autostart=1','Airsoft Gun Game'],['classic','?classic&game&night&zombies&autostart=1','Classic Zombies'],['killhouse','?mode=killhouse&map=warehouse&difficulty=regular&autostart=1','Kill House']]);assert.doesNotMatch(view.html,/<select/);assert.equal(view.scene.entered,true);assert.equal(view.scene.leaveCount,0);for(const mode of ['paintball','airsoft','classic','killhouse'])view.click('quick-training',mode);assert.equal(storage.getItem(rules.CONTRACT_LEDGER_KEY),before);assert.equal(session.getItem(ACCEPTED_KEY),accepted);}
 view.room.onContextExit('distance');assert.equal(view.panel.hidden,true);assert.equal(view.ledger.loadout.utility,'ammo-pouch');
});

test('historical weapon ownership resumes selected issue and new purchases update the shared kit',async()=>{
 const legacy=equipment.purchaseItem({...earnedLedger(),cash:5000},'carbine').ledger,storage=localStorage(legacy),before=storage.getItem(rules.CONTRACT_LEDGER_KEY),view=await app({storage});
 assert.equal(view.kit.weapon.id,'carbine');assert.equal(view.ledger.loadout.weapon,'carbine');assert.ok(view.ledger.owned.includes('carbine'));
 view.room.onStation('loadout');assert.match(view.html,/Service Carbine<em>ISSUED/);assert.match(view.html,/30 \/ 60 rounds/);assert.equal(storage.getItem(rules.CONTRACT_LEDGER_KEY),before);
 const cash=view.ledger.cash;view.click('purchase','compact-smg');assert.equal(view.ledger.cash,cash-1250);assert.equal(view.kit.weapon.id,'compact-smg');assert.match(view.html,/Compact SMG<em>ISSUED/);assert.match(view.html,/24 \/ 72 rounds/);view.click('equip','carbine');assert.equal(view.ledger.cash,cash-1250);assert.equal(view.kit.weapon.id,'carbine');
 view.click('category','utility');view.click('purchase','ammo-pouch');assert.match(view.html,/30 \/ 90 rounds/);const reloaded=await app({storage});assert.equal(reloaded.kit.weapon.id,'carbine');assert.equal(reloaded.kit.utility.id,'ammo-pouch');
});

test('stale purchase buttons reread the wallet and failed writes spend nothing',async()=>{
 const storage=localStorage(earnedLedger()),view=await app({storage});view.room.onStation('shop');view.click('category','armor');
 let external=equipment.purchaseItem(view.ledger,'light-vest').ledger;external=equipment.purchaseItem(external,'ammo-pouch').ledger;rules.saveContractLedger(storage,external);view.click('purchase','plate-carrier');assert.equal(view.ledger.cash,external.cash);assert.ok(!view.ledger.owned.includes('plate-carrier'));assert.match(view.toast,/You need .* more/);view.fireStorage();assert.equal(view.kit.armor.id,'light-vest');assert.equal(view.kit.utility.id,'ammo-pouch');
 const reliable=localStorage(earnedLedger()),second=await app({storage:reliable}),before=second.ledger;second.room.onStation('loadout');second.click('category','utility');reliable.failWrites=true;second.click('purchase','ammo-pouch');assert.deepEqual(second.ledger,before);assert.equal(second.kit.weapon.id,'pistol');assert.match(second.toast,/No credits spent/);reliable.failWrites=false;second.click('purchase','ammo-pouch');assert.equal(second.ledger.loadout.utility,'ammo-pouch');
});

test('default and explicit main menus hold the room until Contract work is chosen',async()=>{
 for(const query of ['', '?menu', '?safehouse&menu']){
  const view=await app({query});assert.equal(view.panel.dataset.view,'start');assert.equal(view.panel.hidden,false);assert.ok(view.html.includes(brand.GAME_NAME));assert.ok(view.html.includes(brand.GAME_TAGLINE));assert.ok(view.html.includes(`BUILD ${brand.BUILD}`));assert.equal(view.scene.entered,false);assert.equal(view.scene.enterOptions.length,0);assert.equal(view.body.classList.contains('sh-paused'),true);
  for(const action of ['enter-room','training','controls'])assert.ok(view.panel.querySelector(`[data-action="${action}"]`));
  view.key('Escape');view.lifecycle('pageshow');assert.equal(view.panel.dataset.view,'start');assert.equal(view.scene.enterOptions.length,0,'Escape or restoring a held page must not enter the room');
  view.click('action','enter-room');assert.equal(view.panel.hidden,true);assert.equal(view.scene.entered,true);assert.equal(view.scene.enterOptions.at(-1).capture,true);assert.equal(view.body.classList.contains('sh-paused'),false);assert.equal(view.ledger.cash,0);
 }
});

test('child panels return to their originating start or pause menu without resuming early',async()=>{
 const view=await app({query:'?menu'});
 for(const child of ['controls','training'])for(const method of ['back','Escape']){
  view.click('action',child);assert.equal(view.panel.dataset.view,child);assert.equal(view.scene.entered,false);
  method==='back'?view.click('action','back'):view.key('Escape');assert.equal(view.panel.dataset.view,'start');assert.equal(view.scene.enterOptions.length,0);assert.equal(view.activeElement,view.panel);
 }
 view.click('action','enter-room');view.room.onStation('pause');assert.equal(view.panel.dataset.view,'pause');assert.equal(view.scene.entered,false);
 for(const action of ['resume','training','controls','main-menu'])assert.ok(view.panel.querySelector(`[data-action="${action}"]`));
 const entries=view.scene.enterOptions.length;
 for(const child of ['controls','training'])for(const method of ['back','Escape']){
  view.click('action',child);method==='back'?view.click('action','back'):view.key('Escape');assert.equal(view.panel.dataset.view,'pause');assert.equal(view.scene.entered,false);assert.equal(view.scene.enterOptions.length,entries);
 }
 view.key('Escape');assert.equal(view.scene.entered,true);assert.equal(view.panel.hidden,true);view.room.onStation('pause');view.click('action','main-menu');assert.equal(view.panel.dataset.view,'start');assert.equal(view.scene.entered,false);
 view.click('action','enter-room');view.lifecycle('pagehide');assert.equal(view.scene.entered,false);view.lifecycle('pageshow');assert.equal(view.scene.entered,true);assert.equal(view.scene.enterOptions.at(-1).capture,false);
});

test('returned exercises launch each selected mode directly while preserving both ledgers and the accepted job',async()=>{
 const storage=localStorage(earnedLedger()),session=localStorage();session.setItem(ACCEPTED_KEY,JSON.stringify({id:'paper-trail'}));
 const trained=career.recordRun(career.loadCareer(storage),{id:'already-trained',mode:'paintball',map:'warehouse',difficulty:'recruit',assignment:'induction',won:true,tags:6,shots:20,hits:14,deaths:0,seconds:90}).profile;career.saveCareer(storage,trained);
 const before={contract:storage.getItem(rules.CONTRACT_LEDGER_KEY),career:storage.getItem(career.CAREER_KEY),accepted:session.getItem(ACCEPTED_KEY)},view=await app({query:'?safehouse&station=training',storage,session});
 assert.equal(view.panel.dataset.view,'training');assert.equal(view.scene.entered,false);assert.equal(view.scene.enterOptions.length,0);assert.equal(view.body.classList.contains('sh-paused'),true);
 const exercises=[...view.html.matchAll(/data-exercise="([^"]+)"/g)].map(m=>m[1]);assert.deepEqual(exercises.sort(),['airsoft','classic','killhouse','paintball']);
 const launch=()=>{const links=[...view.html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>/g)];assert.equal(links.length,1,'exercise selection has exactly one launch destination');return new URLSearchParams(decode(links[0][1]));};
 for(const mode of ['paintball','airsoft','killhouse']){
  view.click('exercise',mode);view.change('sh-arena','service');view.change('sh-difficulty','veteran');const route=launch();assert.equal(route.get('mode'),mode);assert.equal(route.get('map'),'service');assert.equal(route.get('difficulty'),'veteran');assert.deepEqual(route.getAll('autostart'),['1']);assert.equal(route.has('contract'),false);assert.match(view.html,/id="sh-arena"/);assert.match(view.html,/id="sh-difficulty"/);assert.ok(view.html.includes(`data-exercise="${mode}" aria-pressed="true"`));
 }
 view.click('exercise','classic');const classic=launch();for(const flag of ['classic','game','night','zombies'])assert.equal(classic.has(flag),true);assert.equal(classic.get('autostart'),'1');assert.equal(classic.has('mode'),false);assert.equal(classic.has('map'),false);assert.match(view.html,/BLACKOUT HOUSE/);assert.doesNotMatch(view.html,/<select/);
 view.click('exercise','airsoft');assert.equal(launch().get('map'),'service');assert.equal(launch().get('difficulty'),'veteran','switching through fixed Classic preserves chosen training settings');
 view.lifecycle('pageshow');assert.equal(view.scene.enterOptions.length,0);view.key('Escape');assert.equal(view.panel.dataset.view,'start');assert.equal(view.scene.entered,false);
 assert.equal(storage.getItem(rules.CONTRACT_LEDGER_KEY),before.contract);assert.equal(storage.getItem(career.CAREER_KEY),before.career);assert.equal(session.getItem(ACCEPTED_KEY),before.accepted);assert.equal(view.navigation.length,0,'selection and Back never deploy a contract');
});

test('missing WebGL and lost context leave contracts and persistent kit usable',async()=>{
 for(const options of [{roomFails:true},{enterFails:true}]){const view=await app(options);assert.match(view.html,/ROOM UNAVAILABLE/);view.click('fallback','loadout');assert.match(view.html,/Personal kit/);view.click('action','back');assert.match(view.html,/ROOM UNAVAILABLE/);view.click('fallback','contracts');view.click('action','accept');assert.match(view.html,/Leave for the job/);view.click('action','depart');assert.equal(view.navigation.length,1);assert.equal(view.session.getItem(ACCEPTED_KEY),null);}
 const lost=await app();lost.room.onUnavailable();assert.match(lost.html,/ROOM UNAVAILABLE/);lost.room.onReady();assert.equal(lost.scene.entered,true);assert.equal(lost.panel.hidden,true);
});

test('real room input keeps walking during station use, closes at distance, respects furniture and pauses in place',async()=>{
 const previousLook=SET.look,previousInvert=SET.invert;SET.look=1;SET.invert=false;
 const saved=new Map(),setGlobal=(key,value)=>{saved.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});};
 const handlers=new Map(),events=()=>({addEventListener(type,fn){const list=handlers.get(this)??new Map();(list.get(type)??(list.set(type,[]),list.get(type))).push(fn);handlers.set(this,list);},removeEventListener(type,fn){const list=handlers.get(this)?.get(type);if(list)list.splice(list.indexOf(fn),1);}});
 const fire=(target,type,props={})=>{for(const fn of handlers.get(target)?.get(type)??[])fn({preventDefault(){},target:{closest(){return null;}},...props});};
 const draw=new Proxy({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),createRadialGradient:()=>({addColorStop(){}})},{get:(obj,key)=>key in obj?obj[key]:()=>{}});
 const doc={...events(),hidden:false,pointerLockElement:null,createElement:()=>({width:1,height:1,getContext:()=>draw}),exitPointerLock(){doc.pointerLockElement=null;fire(doc,'pointerlockchange');}};
 const canvas={...events(),style:{},tabIndex:0,getContext(){return{};},setAttribute(){},focus(){},getBoundingClientRect:()=>({width:1280,height:720}),requestPointerLock(){doc.pointerLockElement=canvas;fire(doc,'pointerlockchange');return Promise.resolve();}};
 const win={...events(),innerWidth:1280,innerHeight:720};let nextFrame,clock=0,lastCamera,lastScene,nearby=null;const stationCalls=[],closeReasons=[];
 class Renderer {constructor(){this.shadowMap={};}setPixelRatio(){}setSize(){}render(scene,camera){lastScene=scene;lastCamera=camera;}dispose(){}}
 try{
  setGlobal('document',doc);setGlobal('window',win);setGlobal('requestAnimationFrame',fn=>(nextFrame=fn,1));setGlobal('cancelAnimationFrame',()=>{});setGlobal('__SafehouseTestRenderer',Renderer);setGlobal('ResizeObserver',class{observe(){}disconnect(){}});
  const sceneURL=new URL('../src/safehouse-scene.js',import.meta.url);let roomSource=fs.readFileSync(sceneURL,'utf8');roomSource=roomSource.replace(/from '([^']+)'/g,(_,specifier)=>`from '${specifier.startsWith('.')?new URL(specifier,sceneURL).href:import.meta.resolve(specifier)}'`).replace('new THREE.WebGLRenderer(','new globalThis.__SafehouseTestRenderer(');
  const {createSafehouseScene}=await import('data:text/javascript;base64,'+Buffer.from(roomSource).toString('base64'));
  await loadWeaponFixtures();const makePistol=await loadPistolFixture(),pistol=makePistol();await preloadOriginalPistolProp({load:async()=>({scene:pistol.model,animations:pistol.animations})});
  const api=await createSafehouseScene(canvas,{onStation:id=>stationCalls.push(id),onNearby:n=>nearby=n,onContextExit:reason=>closeReasons.push(reason)});
  const advance=count=>{for(let i=0;i<count;i++){clock+=20;nextFrame(clock);}};
  const heldPosition=lastCamera.position.clone();fire(win,'keydown',{code:'KeyW'});advance(30);fire(win,'keyup',{code:'KeyW'});assert.ok(lastCamera.position.distanceTo(heldPosition)<.0001,'the unentered room cannot move behind the start menu');assert.equal(doc.pointerLockElement,null);
  api.enter({capture:false});assert.equal(doc.pointerLockElement,null);assert.ok(Math.abs(lastCamera.position.z-1.85)<.001);
  fire(win,'keydown',{code:'KeyW'});advance(150);fire(win,'keyup',{code:'KeyW'});advance(20);assert.equal(nearby?.id,'contracts');assert.ok(lastCamera.position.z> -2.26,'desk collision stops the player');
  fire(win,'keydown',{code:'KeyE'});assert.equal(stationCalls.at(-1),'contracts');api.setContext('contracts');const readingZ=lastCamera.position.z;
  fire(win,'keydown',{code:'KeyS'});advance(50);fire(win,'keyup',{code:'KeyS'});advance(10);assert.ok(lastCamera.position.z>readingZ+.9,'S moves while contract panel is open');assert.ok(closeReasons.includes('distance'),'walk-away closes the contextual panel');
  fire(win,'keydown',{code:'ArrowLeft'});advance(10);fire(win,'keyup',{code:'ArrowLeft'});assert.ok(lastCamera.rotation.y>.2,'arrow fallback turns');
  fire(canvas,'pointerdown',{button:2,clientX:100,clientY:100});fire(win,'pointermove',{clientX:160,clientY:120});fire(win,'pointerup');advance(2);assert.ok(lastCamera.rotation.x<0,'right drag looks without lock');
  for(const[look,invert]of [[.5,false],[1.7,true]]){
   SET.look=look;SET.invert=invert;const before={yaw:lastCamera.rotation.y,pitch:lastCamera.rotation.x};
   fire(canvas,'pointerdown',{button:2,clientX:100,clientY:100});fire(win,'pointermove',{clientX:120,clientY:110});fire(win,'pointerup');advance(1);
   assert.ok(Math.abs(lastCamera.rotation.y-before.yaw+20*.0021*look)<1e-9,'right drag uses the saved sensitivity');
   assert.ok(Math.abs(lastCamera.rotation.x-before.pitch+10*.0021*look*(invert?-1:1))<1e-9,'right drag uses the saved invert setting');
  }
  const position=lastCamera.position.clone();api.leave();advance(10);assert.ok(lastCamera.position.distanceTo(position)<.0001,'pause never jumps to a cinematic camera');api.enter();
  fire(canvas,'pointerdown',{button:0});assert.equal(doc.pointerLockElement,canvas);
  const captured={yaw:lastCamera.rotation.y,pitch:lastCamera.rotation.x};fire(win,'pointermove',{movementX:10,movementY:8});advance(1);
  assert.ok(Math.abs(lastCamera.rotation.y-captured.yaw+10*.0021*SET.look)<1e-9,'captured mouse shares sensitivity');assert.ok(Math.abs(lastCamera.rotation.x-captured.pitch-8*.0021*SET.look)<1e-9,'captured mouse shares inversion');
  api.setContext('loadout');assert.equal(doc.pointerLockElement,null);assert.ok(!stationCalls.includes('pause'),'opening a station unlocks without pausing');fire(win,'keydown',{code:'KeyE'});assert.equal(closeReasons.at(-1),'toggle','E closes an open panel even when facing away from its station');
  let displayed;lastScene.traverse(o=>{if(o.isGroup&&o.userData.originalPistol)displayed=o;});assert.ok(displayed,'the physical bench displays the original pistol');
  const flat=displayed.clone(true);flat.position.set(0,0,0);flat.rotation.set(0,0,0);const size=new Box3().setFromObject(flat).getSize(new Vector3());assert.ok(Math.abs(size.z-.217)<.002,'bench pistol retains its real 217 mm length');
  displayed.traverse(o=>{if(o.isMesh)assert.match(o.material.map?.userData.sourceFile??'',/beretta_baseColor/);});
  let sharedDisposals=0,materialDisposals=0;
  for(const id of ['compact-smg','pump-shotgun','carbine']){
   const selected=equipment.getItem(id);api.setLoadout({weapon:selected});advance(1);
   const displayed=[];lastScene.traverse(o=>{if(o.userData.benchWeaponId)displayed.push(o);});assert.equal(displayed.length,1);const gun=displayed[0];assert.equal(gun.userData.benchWeaponId,id);assert.ok(gun.userData.authoredWeapon);
   const bounds=new Box3().setFromObject(gun);assert.ok(Math.abs(bounds.min.y-.980)<1e-6,'actual model rests on the mat');assert.ok(bounds.min.x>-2.44&&bounds.max.x<-1.72&&bounds.min.z>-.92&&bounds.max.z<.42,'actual long gun fits the mat');
   gun.traverse(o=>{if(o.isMesh&&o.userData.weaponSharedGeometry){o.geometry.addEventListener('dispose',()=>sharedDisposals++);o.material.addEventListener('dispose',()=>materialDisposals++);assert.ok(o.material.map&&o.material.normalMap,'bench retains the authored PBR maps');}});
   api.setLoadout({weapon:selected});assert.equal(gun.parent!=null,true,'unchanged selection does not rebuild the display');
  }
  api.setLoadout({weapon:equipment.getItem('pistol')});assert.equal(sharedDisposals,0,'switching the bench never destroys shared weapon geometry');assert.ok(materialDisposals>0,'replaced display instance materials are released');
  let meshes=0,vertices=0;lastScene.traverse(o=>{if(o.isMesh){meshes++;vertices+=o.geometry.attributes.position.count;for(const x of o.geometry.attributes.position.array)assert.ok(Number.isFinite(x));}});assert.ok(meshes<80);assert.ok(vertices<150000);api.dispose();assert.equal(sharedDisposals,0);
 }finally{SET.look=previousLook;SET.invert=previousInvert;for(const[key,descriptor]of saved)descriptor?Object.defineProperty(globalThis,key,descriptor):delete globalThis[key];}
});

test('returning exercises retain only valid last choices without affecting the account',async()=>{
 const session=localStorage(),storage=localStorage(earnedLedger()),before=storage.getItem(rules.CONTRACT_LEDGER_KEY);
 const f=await app({query:'?safehouse&station=training',session,storage});f.click('exercise','killhouse');f.change('sh-arena','freight');f.change('sh-difficulty','veteran');
 const returned=await app({query:'?safehouse&station=training',session,storage});assert.match(returned.html,/data-exercise="killhouse" aria-pressed="true"/);assert.match(returned.html,/mode=killhouse&map=freight&difficulty=veteran&autostart=1/);assert.equal(storage.getItem(rules.CONTRACT_LEDGER_KEY),before);
 returned.click('exercise','classic');const classic=await app({query:'?safehouse&station=training',session,storage});assert.match(classic.html,/data-exercise="classic" aria-pressed="true"/);assert.match(classic.html,/Start survival/);
 for(const value of ['{bad',JSON.stringify({training:'bad',arena:'bad',difficulty:'bad'})]){session.setItem('quarantine.exercise-choice.v1',value);const fallback=await app({query:'?safehouse&station=training',session});assert.match(fallback.html,/mode=paintball&map=warehouse&difficulty=regular&autostart=1/);}
});
