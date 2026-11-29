import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {CONTRACTS,CONTRACT_LEDGER_KEY,loadContractLedger,saveContractLedger,normalizeContractLedger} from '../src/contract-rules.js';
import {getItem,purchaseItem,equipItem} from '../src/equipment.js';
import {firePellets} from '../src/field-kit.js';
import {loadHumanFixtures} from './human-fixture.mjs';
import {loadWeaponFixtures} from './weapon-fixture.mjs';

await loadHumanFixtures();
const makePistol=await loadWeaponFixtures();

// Exercise the production controller and actual prop/person meshes. Only browser
// presentation, creature movement and the surrounding building are substituted;
// collision geometry is checked separately by contract-scene-check.mjs.
function documentStub(){
 const nodes=new Map();
 class Element{
  constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.textContent='';this.hidden=false;const classes=new Set();this.classList={add:(...names)=>names.forEach(n=>classes.add(n)),remove:(...names)=>names.forEach(n=>classes.delete(n)),contains:n=>classes.has(n)};}
  set id(value){this._id=value;nodes.set(value,this);}get id(){return this._id;}
  set innerHTML(value){this._html=value;for(const [,id]of value.matchAll(/id="([^"]+)"/g)){const node=new Element();node.id=id;this.children.push(node);}}get innerHTML(){return this._html??'';}
  append(...children){this.children.push(...children);}
  getContext(){return {fillRect(){},strokeRect(){},fillText(){}};}
 }
 const body=new Element('body'),unit=new Element();unit.id='unit';
 return {body,title:'',createElement:tag=>new Element(tag),getElementById:id=>nodes.get(id)??null};
}
globalThis.document=documentStub();globalThis.window={};globalThis.location={search:'?game&night&zombies'};
const {createContractGame}=await import('../src/contract-game.js');

function fixture(id,{qa=true,ledger=null,meta={},renderRig=false}={}){
 globalThis.document=documentStub();const storageData=new Map();let writes=0;
 if(ledger)storageData.set(CONTRACT_LEDGER_KEY,JSON.stringify(normalizeContractLedger(ledger)));
 globalThis.localStorage={getItem:key=>storageData.get(key)??null,setItem:(key,value)=>{writes++;storageData.set(key,value);}};
 const world={scene:new THREE.Scene(),solid:[],meta:{start:[1.3,0,-.1],startYaw:-90,power:{at:[13.55,1.3,9]},...meta},flash:{uFillPos:{value:Array.from({length:8},()=>new THREE.Vector3())},uFillCol:{value:Array.from({length:8},()=>new THREE.Vector3())}}};
 const rig={pos:new THREE.Vector3(...world.meta.start),vel:new THREE.Vector3(),keys:new Set(),yaw:0,kickVel:0};
 const nav={nearest:(x,z)=>[x,z],route:(ax,az,bx,bz)=>[[bx,bz]],step:(pos,dx,dz)=>{pos.x+=dx;pos.z+=dz;return true;}};
 const all=Array.from({length:10},(_,index)=>({index,who:index<8?'pale':'heavy',state:'gone',cast:{},group:new THREE.Group(),play(){}}));
 const placed=[],spawned=[];
 const zombies={all,nav,still:false,respot(){},reset(){for(const z of all){z.state='gone';z.group.position.set(0,-50,0);}placed.length=0;spawned.length=0;},place(index,gait,x,z,yaw){const actor=all[index];actor.state='chase';actor.group.position.set(x,0,z);actor.group.rotation.y=yaw;placed.push(actor);return actor;},spawn(gait){const actor=all.find(z=>z.state==='gone'&&z.who==='pale');if(!actor)return null;actor.state='chase';actor.group.position.set(30,0,30);spawned.push(actor);return actor;}};
 const doors={list:[{id:'S1',kind:'shutter',open:false},{id:'D1',kind:'swing',open:false}],reset(open=false){for(const d of this.list)d.open=open;},near(){return null;},update(){},open(id){const d=this.list.find(d=>d.id===id);if(!d||d.open)return false;d.open=true;this.changed?.();return true;}};
 let fireCalls=0;
 const vm={zombies,shots:{},mag:15,ammo:15,reserve:45,refill(){this.ammo=this.mag;this.reloading=false;},fire(){fireCalls++;return true;},radiance:()=>new THREE.Vector3(.01,.01,.01)};
 if(renderRig){const actual=makePistol();vm.hands=actual.vm.hands;vm.pistol=actual.vm.pistol;vm.pose=actual.vm.pose;world.scene.add(vm.hands);}
 const grade=Object.fromEntries(['uSat','uNoise','uHurt','uWound'].map(name=>[name,{value:1}]));grade.uHurtDir={value:new THREE.Vector2()};
 const game=createContractGame({id,rig,vm,world,doors,lens:{uniforms:{grade}},audio:{},camera:new THREE.PerspectiveCamera(),qa});game.restart();
 const entity=name=>{const e=game.art.entities.get(name);assert.ok(e,`missing ${name}`);return e;};
 function face(name,side=1){const e=entity(name);rig.pos.copy(e.root.position).add(new THREE.Vector3(0,0,.8*side));rig.yaw=side>0?0:Math.PI;return e;}
 function use(name,side=1){face(name,side);return game.use();}
 function shoot(name,head=true){
  const person=entity(name),at=person.root.position;
  const hit=vm.shots.contracts.strike(new THREE.Vector3(at.x,head?1.62:1.15,at.z-2),new THREE.Vector3(0,0,1));
  assert.equal(hit?.person.id,name,'real person mesh receives the shot');assert.equal(hit.head,head);
  const killed=vm.shots.contracts.hit(hit);game.scored({...hit,killed});return killed;
 }
 function trigger(name,head=false){
  const person=name?entity(name):null,at=person?.root.position,emitted=[];
  vm.onShot();
  const result=firePellets(vm.weapon,vm.shots,(index,count)=>{
   const hit=person?vm.shots.contracts.strike(new THREE.Vector3(at.x,head?1.62:1.15,at.z-2),new THREE.Vector3(0,0,1)):null;
   vm.shots.lastBody=null;
   if(hit){hit.damage=vm.shots.damage;const killed=vm.shots.contracts.hit(hit);vm.shots.lastBody={distance:hit.distance,head:hit.head,who:'person',id:hit.person.id,killed};}
   emitted.push({index,count,result:vm.shots.lastBody});
  });
  // Same one-trigger boundary as createViewmodel.fire -> vm.onHit in main.js.
  game.scored(result);return {result,emitted};
 }
 function extract(){face('exit');rig.keys.add('KeyE');assert.equal(game.use(),true);game.update(2.01);assert.equal(game.run.state,'complete');}
 return {game,rig,world,vm,zombies,doors,placed,spawned,entity,face,use,shoot,trigger,extract,writes:()=>writes,fireCalls:()=>fireCalls};
}
const equipped=(weapon='pistol',armor='no-armor',utility='no-utility',cash=5000)=>({version:1,revision:3,cash,owned:[weapon,armor,utility],loadout:{weapon,armor,utility}});

const arrivalMeta={spawn:[1.3,0,-4],yaw:180,doorAt:[1.3,0,0],doorId:'ENTRY',contactAt:[0,0,-2],gearAt:[2.6,.86,-2],bounds:[-1,4,-5,0]};
function arrive(id){const f=fixture(id,{meta:{arrival:arrivalMeta},renderRig:true});f.doors.list.push({id:'ENTRY',open:false});return f;}
function advance(f,seconds){for(let t=0;t<seconds;t+=1/60)f.game.update(1/60);}
function faceEntrance(f){f.rig.pos.set(1.3,0,-.8);f.rig.yaw=Math.PI;}

test('arrival requires contact, physical gear collection and readiness before opening the building',()=>{
 const f=arrive('past-due');assert.equal(f.game.phase,'contact');assert.equal(f.game.run.state,'briefing');assert.deepEqual(f.rig.pos.toArray(),arrivalMeta.spawn);
 assert.equal(f.zombies.still,true);assert.equal(f.vm.hands.visible,false);assert.equal(f.vm.fire(),false);assert.equal(f.fireCalls(),0);
 f.game.update(30);f.game.damage(80);assert.equal(f.game.run.seconds,0);assert.equal(f.game.run.hp,100);
 faceEntrance(f);assert.equal(f.game.use(),false);assert.equal(f.doors.list.at(-1).open,false);assert.equal(f.game.toggleWeapon(),false);
 assert.equal(f.use('site-contact'),true);assert.ok(f.game.arrival.dialogue);assert.equal(f.game.phase,'contact');
 f.game.use();f.game.use();assert.equal(f.game.phase,'equip');assert.equal(f.game.arrival.dialogue,null);
 assert.equal(f.use('operator-gear'),true);assert.equal(f.game.phase,'equip');assert.equal(f.game.weaponReady,false);assert.equal(f.game.use(),false,'cannot overlap a physical action');advance(f,.5);assert.equal(f.game.weaponReady,false,'weapon remains in case before grip');advance(f,1.2);assert.equal(f.game.phase,'enter');assert.equal(f.game.weaponReady,true);
 faceEntrance(f);assert.equal(f.vm.fire(),false,'approach safety remains on');
 assert.equal(f.game.use(),true);assert.equal(f.doors.list.at(-1).open,false,'door waits for hand contact');advance(f,.2);assert.equal(f.doors.list.at(-1).open,false);advance(f,.12);assert.equal(f.doors.list.at(-1).open,true);assert.equal(f.game.phase,'enter');advance(f,.5);assert.equal(f.game.phase,'inside');assert.equal(f.game.run.state,'active');assert.equal(f.zombies.still,false);
 const started=f.game.run.seconds;f.game.update(1);assert.equal(f.game.run.seconds,started+1);assert.equal(f.vm.fire(),true);assert.equal(f.fireCalls(),1);assert.equal(f.writes(),0);
});

test('covert jobs skip the contact and preserve weapon stowing across pause synchronization',()=>{
 for(const id of ['final-notice','paper-trail']){
  const f=arrive(id);assert.equal(f.game.phase,'equip');assert.equal(f.game.art.entities.has('site-contact'),false);
  assert.equal(f.use('operator-gear'),true);advance(f,1.8);assert.equal(f.game.toggleWeapon(),true);f.game.syncWeapon();assert.equal(f.game.weaponReady,false);assert.equal(f.vm.hands.visible,false);
  faceEntrance(f);assert.equal(f.game.use(),false);f.game.toggleWeapon();f.game.update(.6);assert.equal(f.game.use(),true);advance(f,.9);
  f.game.toggleWeapon();assert.equal(f.vm.fire(),false);f.game.syncWeapon();assert.equal(f.game.weaponReady,false);
  f.game.restart();assert.equal(f.game.phase,'equip');assert.equal(f.game.weaponReady,false);assert.deepEqual(f.rig.pos.toArray(),arrivalMeta.spawn);assert.equal(f.game.run.seconds,0);
 }
});

test('walking away ends the conversation without skipping its instructions',()=>{
 const f=arrive('last-tenant');f.use('site-contact');assert.equal(f.game.arrival.line,0);f.game.use();assert.equal(f.game.arrival.line,1);
 f.rig.pos.set(7,0,-4);f.game.update(.1);assert.equal(f.game.arrival.talking,false);assert.equal(f.game.phase,'contact');
 f.use('site-contact');assert.equal(f.game.arrival.line,0);assert.equal(f.game.run.seconds,0);
});

test('all six runtime jobs start with finite threats and refuse premature extraction',()=>{
 const counts={'past-due':0,'final-notice':0,'vacant-possession':6,'lost-property':3,'last-tenant':3,'paper-trail':0};
 for(const job of CONTRACTS){const f=fixture(job.id);assert.equal(f.game.run.state,'active');assert.equal(f.placed.length,counts[job.id]);f.face('exit');f.rig.keys.add('KeyE');assert.equal(f.game.use(),false);f.game.update(3);assert.equal(f.game.run.state,'active');assert.equal(f.game.report,null);assert.equal(f.spawned.length,0);f.game.art.reset();}
});

test('debt collection requires acknowledgment, stays civilian and restarts cleanly',()=>{
 const f=fixture('past-due');assert.equal(f.use('debt'),false);assert.equal(f.use('debtor'),true);assert.equal(f.game.run.currentStep.id,'locate-debtor');assert.equal(f.game.use(),true);assert.equal(f.use('debt'),true);
 for(let i=0;i<40;i++)f.game.update(.5);
 assert.equal(f.spawned.length,0);assert.equal(f.zombies.all.filter(z=>z.state!=='gone').length,0);assert.equal(f.use('debt'),false);
 f.game.restart();assert.equal(f.placed.length,0);assert.equal(f.spawned.length,0);assert.equal(f.game.run.currentStep.id,'locate-debtor');assert.equal(f.game.art.people.length,1);
});

test('killing the debtor fails the real runtime and never pays the ledger',()=>{
 const f=fixture('past-due',{qa:false});assert.equal(f.shoot('debtor'),true);f.game.update(.02);
 assert.equal(f.game.run.state,'failed');assert.match(f.game.report.reason,/Debtor killed/);assert.equal(f.game.report.total,0);assert.equal(f.game.dead,true);assert.equal(f.game.report.shots,1);assert.equal(f.game.report.hits,1);
 const ledger=loadContractLedger();assert.equal(ledger.cash,0);assert.equal(ledger.recent.length,1);assert.equal(f.writes(),1);
 f.game.update(10);assert.equal(f.writes(),1);
});

test('target removal requires identification and a separate proof pickup',()=>{
 const premature=fixture('final-notice');premature.shoot('target');premature.game.update(.02);assert.equal(premature.game.run.state,'failed');assert.match(premature.game.report.reason,/before identification/);
 const f=fixture('final-notice');assert.equal(f.use('intel'),true);assert.equal(f.shoot('target'),true);assert.equal(f.game.run.currentStep.id,'collect-proof');assert.equal(f.game.run.objectiveDone,false);
 assert.equal(f.use('proof'),true);f.extract();assert.equal(f.game.report.success,true);assert.equal(f.game.report.kills,1);assert.equal(f.game.report.shots,1,'human hit is not counted twice');
});

test('clearance needs all six distinct infected deaths before logging the purge',()=>{
 const f=fixture('vacant-possession');assert.equal(new Set(f.placed.map(z=>`${z.group.position.x},${z.group.position.z}`)).size,6);
 // The optional breaker shares this service area; restore it first so this use
 // attempt has only the locked purge log in reach.
 assert.equal(f.use('secondary'),true);assert.equal(f.use('purge',-1),false);
 for(const z of f.placed.slice(0,5)){z.state='dead';f.zombies.onDeath(z);}assert.equal(f.game.run.currentStep.id,'clear-infected');assert.equal(f.use('purge',-1),false);
 const last=f.placed[5];last.state='dead';f.zombies.onDeath(last);assert.equal(f.game.run.currentStep.id,'confirm-purge');assert.equal(f.use('purge',-1),true);
 f.extract();assert.equal(f.game.report.kills,6);assert.equal(f.spawned.length,0);
});

test('breaker secondary opens shutters and restores service lighting once',()=>{
 const f=fixture('vacant-possession');assert.equal(f.world.flash.uFillCol.value[6].length(),0);assert.equal(f.use('secondary'),true);f.game.update(.02);
 assert.equal(f.game.run.secondaryDone,true);assert.ok(f.world.flash.uFillCol.value[6].length()>0);assert.equal(f.doors.list.find(d=>d.id==='S1').open,true);assert.equal(f.doors.list.find(d=>d.id==='D1').open,false);assert.equal(f.use('secondary'),false);
 // The real torch packs these uniforms into float arrays before game creation.
 const packed=fixture('vacant-possession');packed.world.flash.uFillCol.value=new Float32Array(24);packed.world.flash.uFillPos.value=new Float32Array(24);
 assert.equal(packed.use('secondary'),true);packed.game.update(.02);assert.ok(packed.world.flash.uFillCol.value[18]>0);assert.ok(Math.abs(packed.world.flash.uFillPos.value[18]-12.8)<1e-5);
});

test('extraction is interrupted by key release, leaving, and actual damage',()=>{
 const f=fixture('lost-property');assert.equal(f.use('medical'),true);f.face('exit');f.rig.keys.add('KeyE');assert.equal(f.game.use(),true);f.game.update(.7);
 f.rig.keys.delete('KeyE');f.game.update(.1);assert.equal(f.game.run.state,'active');assert.equal(f.game.run.extraction,0);
 f.rig.keys.add('KeyE');assert.equal(f.game.use(),true);f.rig.pos.x+=3;f.game.update(.1);assert.equal(f.game.run.state,'active');
 f.face('exit');assert.equal(f.game.use(),true);f.game.update(.6);f.game.damage(25);assert.equal(f.game.run.state,'active');assert.equal(f.game.run.hp,75);assert.equal(f.game.report,null);
 f.extract();assert.equal(f.game.report.success,true);assert.equal(f.writes(),0,'QA run cannot write an account');
});

test('Ada follows to the exit, stops there, and does not follow the player back inside',()=>{
 const f=fixture('last-tenant'),ada=f.entity('tenant');assert.equal(f.use('tenant'),true);assert.equal(ada.following,false);assert.equal(f.game.use(),true);assert.equal(ada.following,true);assert.equal(f.game.run.currentStep.id,'escort-tenant');
 ada.root.position.set(3.8,0,-.1);f.rig.pos.fromArray(f.world.meta.start);f.game.update(.5);
 assert.equal(f.game.run.objectiveDone,true);assert.equal(ada.following,false);const delivered=ada.root.position.clone();
 f.rig.pos.set(7,0,-.1);f.game.update(2);assert.deepEqual(ada.root.position.toArray(),delivered.toArray());f.extract();assert.equal(f.game.report.success,true);
});

test('Ada has one health pool for friendly fire and infected attacks',()=>{
 const f=fixture('last-tenant'),ada=f.entity('tenant');assert.equal(f.use('tenant'),true);f.game.use();assert.equal(f.shoot('tenant',false),false);assert.equal(ada.hp,50);
 const attacker=f.placed[0];attacker.state='chase';attacker.group.position.copy(ada.root.position);f.rig.pos.copy(ada.root.position);
 f.game.update(1.01);assert.equal(ada.hp,30);f.game.update(1.01);assert.equal(ada.hp,10);f.game.update(1.01);assert.equal(f.game.run.state,'failed');assert.match(f.game.report.reason,/Ada Mercer was lost/);assert.equal(f.game.report.total,0);
});

test('staggering an infected protects Ada until its authoritative attack state recovers',()=>{
 const f=fixture('last-tenant'),ada=f.entity('tenant');f.use('tenant');f.game.use();const attacker=f.placed[0];attacker.group.position.copy(ada.root.position);f.rig.pos.copy(ada.root.position);
 for(const state of ['hit','stagger','notice']){attacker.state=state;f.game.update(1.01);assert.equal(ada.hp,100,`a ${state} actor must not attack Ada`);}
 attacker.state='chase';attacker.contractStagger=.2;f.game.update(1.01);assert.equal(ada.hp,100,'the frame between AI and adapter updates must respect remaining stagger');
 attacker.contractStagger=0;attacker.state='attack';f.game.update(1.01);assert.equal(ada.hp,80,'normal attacks resume after recovery');assert.equal(f.game.run.state,'active');
});

test('paperwork requires ledger first, supports a bonus, and settles once after extraction',()=>{
 const f=fixture('paper-trail',{qa:false});assert.equal(f.use('cache'),false);assert.equal(f.use('ledger'),true);assert.equal(f.use('cache'),true);assert.equal(f.use('secondary'),true);
 for(let i=0;i<12;i++)f.game.update(.5);assert.equal(f.spawned.length,0);f.extract();const report=f.game.report;
 assert.equal(report.secondary,true);assert.equal(report.total,f.game.job.baseFee+f.game.job.secondary.bonus+Math.round(f.game.job.baseFee*.15));assert.equal(loadContractLedger().cash,report.total);assert.equal(f.writes(),1);f.game.update(5);assert.equal(f.writes(),1);
});

test('production restart reissues the selected textured weapon and owned armor without changing the ledger',()=>{
 const f=fixture('lost-property',{ledger:equipped('compact-smg','plate-carrier','ammo-pouch'),renderRig:true});
 assert.equal(f.game.loadout.weapon.id,'compact-smg');assert.equal(f.vm.ammo,24);assert.equal(f.vm.reserve,108);assert.equal(f.game.kit.armor,65);assert.equal(f.rig.speedScale,.9);
 assert.equal(f.vm.hands.children[0].visible,false);assert.equal(f.vm.hands.children.length,2);assert.ok(f.vm.contractMuzzle?.isVector3);assert.ok(loadContractLedger().owned.includes('compact-smg'));assert.equal(loadContractLedger().loadout.weapon,'compact-smg');
 f.vm.ammo=0;f.vm.reserve=0;f.game.kit.armor=0;f.game.restart();
 assert.equal(f.vm.ammo,24);assert.equal(f.vm.reserve,108);assert.equal(f.game.kit.armor,65);assert.equal(f.game.run.hp,100);assert.equal(f.vm.hands.children.length,2,'restart replaces the custom instance and retains the original textured rig');assert.equal(f.writes(),0);
});

test('armor and a one-use trauma kit affect the live contract, then refresh on restart',()=>{
 const f=fixture('lost-property',{ledger:equipped('carbine','plate-carrier','trauma-kit')});
 assert.equal(f.game.heal(),false);assert.equal(f.game.kit.medkits,1);assert.equal(f.vm.ammo,30);assert.equal(f.vm.reserve,60);
 f.game.update(1.01);f.game.damage(80);assert.equal(f.game.kit.armor,0);assert.equal(f.game.run.hp,85);
 f.game.update(.7);f.game.damage(40);assert.equal(f.game.run.hp,45);assert.equal(f.game.heal(),true);assert.equal(f.game.run.hp,90);assert.equal(f.game.kit.medkits,0);assert.equal(f.game.heal(),false);
 assert.ok(loadContractLedger().owned.includes('trauma-kit'),'field treatment does not consume the permanent item');assert.equal(f.writes(),0);
 f.game.restart();assert.equal(f.game.kit.medkits,1);assert.equal(f.game.kit.armor,65);assert.equal(f.game.run.hp,100);assert.equal(f.game.heal(),false);
});

test('settlement reloads a newer ledger and cannot restore cash spent during an active job',()=>{
 const f=fixture('lost-property',{qa:false,ledger:equipped()});
 const before=loadContractLedger(),purchase=purchaseItem(before,'carbine');assert.equal(purchase.ok,true);saveContractLedger(undefined,purchase.ledger);
 assert.equal(f.vm.weapon.id,'pistol','an active issue is not retroactively swapped');assert.equal(loadContractLedger().cash,2800);assert.ok(purchase.ledger.revision>before.revision);
 assert.equal(f.use('medical'),true);f.extract();const after=loadContractLedger();
 assert.equal(after.cash,2800+f.game.report.total);assert.equal(f.game.balance,after.cash);assert.equal(after.revision,purchase.ledger.revision+1);assert.ok(after.owned.includes('carbine'));assert.equal(after.loadout.weapon,'carbine');assert.equal(after.settled.filter(id=>id===f.game.report.id).length,1);
 assert.equal(f.writes(),2);f.game.update(10);assert.equal(f.writes(),2);
});

test('restart reads freshly purchased and equipped items instead of the launch snapshot',()=>{
 const f=fixture('lost-property',{ledger:equipped('compact-smg','light-vest','ammo-pouch'),renderRig:true});
 let ledger=loadContractLedger();for(const id of ['pump-shotgun','quick-rig']){const tx=purchaseItem(ledger,id);assert.equal(tx.ok,true);ledger=tx.ledger;}saveContractLedger(undefined,ledger);
 f.game.restart();assert.equal(f.game.loadout.weapon.id,'pump-shotgun');assert.equal(f.vm.ammo,6);assert.equal(f.vm.reserve,24);assert.equal(f.vm.quick,1.56);assert.equal(f.rig.speedScale,1);assert.equal(f.game.kit.armor,35);assert.equal(f.vm.hands.children.length,2);assert.equal(f.vm.hands.children[0].visible,false);assert.equal(loadContractLedger().loadout.weapon,'pump-shotgun');
 ledger=equipItem(loadContractLedger(),'pistol').ledger;ledger=equipItem(ledger,'no-armor').ledger;saveContractLedger(undefined,ledger);f.game.restart();
 assert.equal(f.vm.ammo,15);assert.equal(f.vm.reserve,45);assert.equal(f.game.kit.armor,0);assert.equal(f.vm.hands.children.length,1);assert.equal(f.vm.hands.children[0].visible,true);assert.equal(f.vm.contractMuzzle,null);assert.deepEqual(f.vm.pose.ready,{x:.025,y:-.165,z:-.4,tip:5});
});

test('five person pellets count one shot, one hit and one target kill',()=>{
 const f=fixture('final-notice',{ledger:equipped('pump-shotgun')});assert.equal(f.vm.weapon.id,'pump-shotgun');assert.equal(f.use('intel'),true);
 const {result,emitted}=f.trigger('target');assert.equal(emitted.length,5);assert.equal(emitted.filter(e=>e.result?.killed).length,1);assert.equal(result.id,'target');assert.equal(result.killed,true);
 assert.equal(f.entity('target').hp,0);assert.equal(f.game.run.shots,1);assert.equal(f.game.run.hits,1);assert.equal(f.game.run.kills,1);assert.equal(f.game.run.currentStep.id,'collect-proof');assert.equal(f.vm.shots.batch,false);assert.equal(f.vm.shots.pelletIndex,0);
 assert.equal(f.use('proof'),true);f.extract();assert.equal(f.game.report.shots,1);assert.equal(f.game.report.hits,1);assert.equal(f.game.report.accuracy,100);assert.equal(f.game.report.kills,1);
});

test('a fatal civilian pellet files the correct one-trigger failure immediately',()=>{
 const f=fixture('past-due',{qa:false,ledger:equipped('pump-shotgun')});assert.equal(f.vm.weapon.id,'pump-shotgun');const {result,emitted}=f.trigger('debtor');
 assert.equal(emitted.length,5);assert.equal(result.killed,true);assert.equal(f.game.run.state,'failed');assert.equal(f.game.report.shots,1);assert.equal(f.game.report.hits,1);assert.equal(f.game.report.total,0);assert.match(f.game.report.reason,/Debtor killed/);assert.equal(f.writes(),1);assert.equal(loadContractLedger().cash,5000);
 f.game.update(2);assert.equal(f.writes(),1);
});

test('trigger accounting resets after misses and respects carbine damage on a real human mesh',()=>{
 const f=fixture('final-notice',{ledger:equipped('carbine')});assert.equal(f.vm.weapon.id,'carbine');assert.equal(f.use('intel'),true);
 assert.equal(f.trigger(null).result,null);assert.equal(f.game.run.shots,1);assert.equal(f.game.run.hits,0);
 const shot=f.trigger('target');assert.equal(shot.emitted.length,1);assert.equal(shot.result.killed,true,'double-damage carbine defeats a target with one torso hit');assert.equal(f.game.run.shots,2);assert.equal(f.game.run.hits,1);assert.equal(f.game.run.kills,1);
 assert.equal(f.use('proof'),true);f.extract();assert.equal(f.game.report.accuracy,50);
});

test('automatic fire is requested only while held, active and using an automatic platform',()=>{
 const f=fixture('lost-property',{ledger:equipped('compact-smg')});assert.equal(f.vm.weapon.id,'compact-smg');f.vm.triggerHeld=true;f.game.update(.016);assert.equal(f.fireCalls(),1);
 f.vm.triggerHeld=false;f.game.update(.016);assert.equal(f.fireCalls(),1);
 f.vm.weapon=getItem('pistol');f.vm.triggerHeld=true;f.game.update(.016);assert.equal(f.fireCalls(),1);
 f.vm.weapon=getItem('compact-smg');f.game.pause();assert.equal(f.vm.triggerHeld,false);f.game.update(.016);assert.equal(f.fireCalls(),1);
 assert.equal(f.use('medical'),true);f.extract();f.vm.triggerHeld=true;f.game.update(.016);assert.equal(f.fireCalls(),1,'a settled contract cannot keep firing');
});

test('custom building metadata controls all landmarks, room labels and service lights',()=>{
 const spots={entry:[31,22],flat:[34,24],store:[36,24],plant:[38,24],office:[40,24],rear:[42,24],hall:[44,24],side:[46,24]};
 const rooms=Object.fromEntries(Object.keys(spots).map(key=>[key,'NEW / '+key.toUpperCase()]));rooms.flat='<img src=x onerror=alert(1)>';
 const meta={start:[31,0,22],contractMap:{id:'runtime-test',name:'New Building'},contractSpots:spots,contractRooms:rooms,power:{at:[38.5,1.3,24]},serviceLights:[{at:[38,2.1,24],color:[.011,.012,.009]},{at:[44,2.1,24],color:[.008,.009,.011]}]};
 const f=fixture('past-due',{meta});assert.equal(f.game.map.id,'runtime-test');assert.equal(f.rig.shut,null);assert.deepEqual(f.game.locations,spots);assert.deepEqual(f.entity('debtor').root.position.toArray(),[34,0,24]);assert.deepEqual(f.entity('debt').root.position.toArray(),[38,0,24]);assert.equal(f.placed.length,0,'ordinary debt visit has no infected');
 f.game.update(.11);const label=document.getElementById('ct-bearing');assert.ok(label.textContent.includes(rooms.flat));assert.equal(label.innerHTML,'','room labels are assigned as literal text');
 const breaker=fixture('vacant-possession',{meta});assert.deepEqual(breaker.placed.slice(0,2).map(z=>[z.group.position.x,z.group.position.z]),[spots.hall,spots.side]);assert.equal(breaker.use('secondary'),true);breaker.game.update(.02);
 assert.deepEqual(breaker.world.flash.uFillPos.value[6].toArray(),meta.serviceLights[0].at);assert.deepEqual(breaker.world.flash.uFillCol.value[7].toArray(),meta.serviceLights[1].color);
});

 test('walking away cancels an uncommitted weapon reach and restart clears in-flight actions',()=>{
 const f=arrive('paper-trail');f.use('operator-gear');advance(f,.2);f.rig.pos.x+=3;f.game.update(.02);assert.equal(f.game.interaction.active,false);assert.equal(f.game.weaponReady,false);assert.equal(f.game.phase,'equip');
 f.use('operator-gear');advance(f,.4);f.game.restart();advance(f,2);assert.equal(f.game.phase,'equip');assert.equal(f.game.weaponReady,false);assert.equal(f.game.run.seconds,0);
 });
 test('moving away from a named conversation does not silently acknowledge it',()=>{
 const f=fixture('past-due');f.use('debtor');f.rig.pos.set(0,0,0);f.game.update(.1);assert.equal(f.game.run.currentStep.id,'locate-debtor');f.use('debtor');f.game.use();assert.equal(f.game.run.currentStep.id,'collect-debt');
 });

test('entrance handle remains usable at physical reach beside its closed collision wall',()=>{
 const f=arrive('paper-trail');f.use('operator-gear');advance(f,1.8);
 const wall=new THREE.Mesh(new THREE.BoxGeometry(1.2,2.1,.24),new THREE.MeshBasicMaterial());wall.position.set(1.3,1.05,0);wall.updateMatrixWorld(true);f.world.solid.push(wall);
 f.doors.interactionTarget=()=>({point:new THREE.Vector3(1.73,1.025,-.05)});faceEntrance(f);f.game.update(.1);
 assert.match(f.game.prompt(),/ENTER BUILDING/);assert.equal(f.game.use(),true);advance(f,.32);assert.equal(f.doors.list.at(-1).open,true);
});

test('van arrival gears up before exiting, preserves kit through contact and starts the clock at the building threshold',()=>{
 const van={doorId:'VAN',axis:'z',rear:[1.3,0,-4.5],spawn:[1.22,.14,-5.9],outside:[1.3,0,-3.55],handle:[1.18,1.12,-4.555]};
 for(const id of ['past-due','paper-trail']){
  const f=fixture(id,{meta:{arrival:{...arrivalMeta,gearAt:[2.03,1,-5.55],axis:'z',van}},renderRig:true});
  f.doors.list.push({id:'VAN',at:[1.3,-4.5],open:false,passable:false},{id:'ENTRY',at:[1.3,0],open:false,passable:false});
  f.doors.interactionTarget=d=>({point:new THREE.Vector3(...(d.id==='VAN'?van.handle:[1.3,1.025,-.05]))});
  assert.equal(f.game.phase,'equip');assert.deepEqual(f.rig.pos.toArray(),van.spawn);assert.equal(f.game.toggleWeapon(),false);assert.equal(f.vm.fire(),false);f.game.update(5);assert.equal(f.game.run.seconds,0);
  f.rig.pos.set(1.3,.14,-5.1);f.rig.yaw=Math.PI;assert.equal(f.game.use(),false,'rear doors cannot skip preparation');assert.equal(f.doors.list.at(-2).open,false);
  assert.equal(f.use('operator-gear'),true);advance(f,.6);assert.equal(f.game.weaponReady,false,'case must be reached before issuing weapon');advance(f,1.2);assert.equal(f.game.phase,'van');assert.equal(f.game.weaponReady,true);assert.equal(f.vm.fire(),false);
  const ammo=f.vm.ammo,reserve=f.vm.reserve;
  f.rig.pos.set(1.3,.14,-5.1);f.rig.yaw=Math.PI;assert.equal(f.game.use(),true);advance(f,.4);assert.equal(f.doors.list.at(-2).open,true);assert.equal(f.game.arrival.vanOpened,true);advance(f,1);assert.equal(f.game.phase,'van','opening alone must not teleport out');
  f.doors.list.at(-2).passable=true;f.rig.pos.fromArray(van.outside);f.game.update(.1);assert.equal(f.game.phase,id==='past-due'?'contact':'enter');assert.equal(f.game.run.seconds,0);
  if(id==='past-due'){
   f.use('site-contact');advance(f,1.5);assert.ok(f.vm.lower>1,'conversation physically lowers weapon');assert.ok((f.entity('site-contact').fear??0)<.1,'lowered conversation weapon must not threaten contact');f.game.use();f.game.use();
  }
  assert.equal(f.game.phase,'enter');assert.equal(f.vm.ammo,ammo);assert.equal(f.vm.reserve,reserve,'briefing does not issue a second loadout');assert.equal(f.use('operator-gear'),false,'case cannot be collected twice');
  faceEntrance(f);assert.equal(f.game.use(),true);advance(f,1);f.doors.list.at(-1).passable=true;f.game.update(.1);assert.equal(f.game.phase,'enter');assert.equal(f.game.run.seconds,0);
  f.rig.pos.set(1.3,0,.55);f.game.update(.1);assert.equal(f.game.phase,'inside');assert.equal(f.game.run.state,'active');
  f.game.restart();assert.equal(f.game.phase,'equip');assert.equal(f.game.arrival.vanOpened,false);assert.equal(f.game.arrival.leftVan,false);assert.equal(f.game.weaponReady,false);assert.deepEqual(f.rig.pos.toArray(),van.spawn);assert.equal(f.writes(),0);
 }
});
