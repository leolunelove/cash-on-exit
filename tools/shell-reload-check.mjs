import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vmModule from 'node:vm';
import * as THREE from 'three';
import {PaintballMatch} from '../src/paintball-rules.js';
import {KillHouseMatch} from '../src/killhouse-rules.js';
import {createShellReloadPlan,isShellWeapon,shellSeatProgress} from '../src/shell-reload.js';
import {createWeaponHandling} from '../src/weapon-handling.js';
import {createContractWeapon} from '../src/contract-weapon.js';
import {getItem} from '../src/equipment.js';
import {firePellets} from '../src/field-kit.js';
import {loadWeaponFixtures} from './weapon-fixture.mjs';

const makeRig=await loadWeaponFixtures();
const advance=(tick,seconds)=>{for(let left=seconds;left>1e-9;){const dt=Math.min(.01,left);tick(dt);left-=dt;}};
function training(live=false){
 const events=[],match=live?new KillHouseMatch({random:()=>.5,event:e=>events.push(e)}):new PaintballMatch({mode:'airsoft',random:()=>.5,event:e=>events.push(e)});
 match.start();match.countdown=0;match.clock=5;match.player.stage=3;match.player.ammo=0;
 for(const a of match.actors.slice(1)){a.active=false;a.respawn=100;}
 if(live){match.wave=1;match.intermission=100;match.pending=0;}
 return{match,p:match.player,events,tick:dt=>match.update(dt),fire:(options={})=>match.fire(match.player,{x:0,y:1.5,z:0},{x:0,y:0,z:-1},options)};
}

// Execute the production viewmodel's fire/reload/refill functions and its
// actual clip scheduler. Only WebGL, target hit effects and camera motion are
// stubbed; ammo, cues, clip timing, quick rig and cancellation are source code.
const source=fs.readFileSync(new URL('../src/viewmodel.js',import.meta.url),'utf8');
const constants=source.slice(source.indexOf('const F ='),source.indexOf('const SPACES ='));
const controls=source.slice(source.indexOf('  const play ='),source.indexOf('  let tuck ='));
const timeline=source.slice(source.indexOf('    since += dt;'),source.indexOf('    mixer.setTime('));
assert.ok(controls.includes('vm.cancelReload'));assert.ok(timeline.includes('clip.cues.shift()[1]()'));
function field({ammo=0,reserve=24,quick=1.2,weapon='pump-shotgun'}={}){
 const actual=makeRig(),v=Object.assign(actual.vm,{weapon:getItem(weapon),mag:getItem(weapon).stats.mag,ammo,reserve,quick,reloading:false,reloadSerial:0,reloadPlan:null,reloadRemaining:0,reloadDuration:0,reloadProgress:0,shotSerial:0,aimT:0,customReloadSeconds:weapon==='pump-shotgun'?3.35:null}),sounds=[],hits=[];
 const rig={dead:false,vel:new THREE.Vector3(),pitch:0,yaw:0,kickVel:0};
 const context={THREE,query:new URLSearchParams(),vm:v,rig,createShellReloadPlan,isShellWeapon,shellSeatProgress,firePellets,
  clip:null,since:9,recV:0,backV:0,climb:0,targets:null,shots:{fire(){hits.push(1);}},hands:actual.hands,muzzle:new THREE.Vector3(),aimDir:new THREE.Vector3(),gunRight:new THREE.Vector3(1,0,0),gunUp:new THREE.Vector3(0,1,0),performance:{now:()=>0},audio:{one:(...args)=>sounds.push(args),gunshot:()=>sounds.push(['shot'])}};
 vmModule.createContext(context);new vmModule.Script(constants+'\n'+controls+'\nfunction tick(dt){\n'+timeline+'\n}').runInContext(context);
 return{vm:v,rig,sounds,hits,tick:dt=>context.tick(dt),context,actual};
}

test('training shotgun spends only seated shells, rejects empty fire and interrupts on the same fresh press',()=>{
 const f=training(),{match,p}=f;assert.equal(match.reload(),true);const plan=p.reloadPlan,seat=plan.duration*shellSeatProgress(plan,0);
 advance(f.tick,seat-.001);assert.equal(p.ammo,0);assert.equal(f.fire(),false);assert.equal(p.reloadPlan,plan);assert.equal(plan.status,'active');assert.equal(match.reload(),false);
 advance(f.tick,.002);assert.equal(p.ammo,1);assert.equal(plan.inserted,1);assert.equal(f.events.filter(e=>e.type==='shell-insert').length,1);
 assert.equal(f.fire({held:true}),false,'holding a semi-auto trigger cannot interrupt or fire automatically');assert.equal(plan.status,'active');
 assert.equal(f.fire(),true);assert.equal(p.ammo,0);assert.equal(p.reload,0);assert.equal(plan.status,'cancelled');assert.equal(match.stats.shots,1);
 assert.equal(match.reload(),false,'the firing pump cycle cannot be replaced by a new reload');
 advance(f.tick,5);assert.equal(p.ammo,0);assert.equal(plan.inserted,1);assert.equal(f.events.filter(e=>e.type==='shell-insert').length,1);assert.equal(f.events.filter(e=>e.type==='reload-cancel').length,1);
});

test('training preserves loaded rounds before insertion and finishes a fixed partial schedule exactly once',()=>{
 const f=training(),{match,p}=f;p.ammo=3;match.reload();assert.equal(p.reloadPlan.shells,3);assert.ok(p.reloadDuration<match.weapons[3].reload);assert.equal(f.fire(),true);assert.equal(p.ammo,2);assert.equal(p.reloadPlan.inserted,0);
 advance(f.tick,1);assert.equal(match.reload(),true);const plan=p.reloadPlan;assert.equal(plan.shells,4);
 advance(f.tick,plan.duration+.5);assert.equal(p.ammo,6);assert.equal(plan.inserted,4);assert.equal(plan.shells,4);assert.equal(plan.status,'complete');
 assert.deepEqual(f.events.filter(e=>e.type==='shell-insert').map(e=>e.index),[1,2,3,4]);assert.equal(f.events.filter(e=>e.type==='reloaded').length,1);advance(f.tick,1);assert.equal(p.ammo,6);
});

test('Kill House pause, haste and weapon swaps retain only inserted ammunition without delayed completion',()=>{
 const f=training(true),{match,p}=f;match.reloadScale=.7;match.reload();const plan=p.reloadPlan;assert.ok(Math.abs(p.reloadDuration-match.weapons[3].reload*.7)<1e-9);
 advance(f.tick,plan.duration*shellSeatProgress(plan,0)+.001);assert.equal(p.ammo,1);const remaining=p.reload;match.state='paused';f.tick(10);assert.equal(p.reload,remaining);assert.equal(plan.inserted,1);
 match.state='playing';assert.equal(match.selectWeapon(0),true);assert.equal(plan.status,'cancelled');advance(f.tick,5);assert.equal(plan.inserted,1);assert.equal(match.selectWeapon(3),true);assert.equal(p.ammo,1);assert.equal(p.reload,0);
 match.start();assert.equal(p.reloadPlan,null);assert.equal(p.reload,0);
});

test('field viewmodel inserts and spends reserve one shell at a time, then fires on the interrupting press',()=>{
 const f=field(),v=f.vm;assert.equal(v.reload(),true);const plan=v.reloadPlan,seat=plan.duration*shellSeatProgress(plan,0);
 advance(f.tick,seat-.001);assert.equal(v.ammo,0);assert.equal(v.reserve,24);assert.equal(v.fire(),false);assert.equal(v.reloading,true);
 advance(f.tick,.002);assert.equal(v.ammo,1);assert.equal(v.reserve,23);assert.equal(plan.inserted,1);
 assert.equal(v.fire(),true);assert.equal(v.ammo,0);assert.equal(v.reserve,23);assert.equal(v.shotSerial,1);assert.equal(v.reloading,false);assert.equal(plan.status,'cancelled');assert.equal(f.hits.length,5);
 assert.equal(v.reload(),false,'the firing pump cycle finishes before another reload can begin');
 advance(f.tick,5);assert.equal(v.ammo,0);assert.equal(v.reserve,23);assert.equal(plan.inserted,1);assert.equal(f.sounds.filter(s=>s[0]==='shot').length,1);
});

test('field partial reload stops at available reserve, scales every seat with quick rig and freezes at dt zero',()=>{
 const normal=field({ammo:2,reserve:2}),fast=field({ammo:2,reserve:2,quick:1.56});normal.vm.reload();fast.vm.reload();const a=normal.vm.reloadPlan,b=fast.vm.reloadPlan;
 assert.equal(a.shells,2);assert.ok(Math.abs(b.duration-a.duration/1.3)<1e-10);
 const seat=b.duration*shellSeatProgress(b,0);advance(fast.tick,seat-.001);assert.equal(fast.vm.ammo,2);advance(fast.tick,.002);assert.equal(fast.vm.ammo,3);assert.equal(fast.vm.reserve,1);const remaining=fast.vm.reloadRemaining;
 for(let i=0;i<100;i++)fast.tick(0);assert.equal(fast.vm.reloadRemaining,remaining);assert.equal(b.inserted,1);
 advance(fast.tick,b.duration);assert.equal(fast.vm.ammo,4);assert.equal(fast.vm.reserve,0);assert.equal(b.inserted,2);assert.equal(b.status,'complete');assert.equal(fast.vm.reload(),false);
 assert.equal(normal.vm.ammo,2);assert.equal(normal.vm.reserve,2);assert.equal(normal.vm.fire(),true,'a loaded shell can fire before the first insertion');advance(normal.tick,4);assert.equal(normal.vm.ammo,1);assert.equal(normal.vm.reserve,2);assert.equal(a.inserted,0);
});

test('field reset, death and cancellation cannot commit abandoned shell callbacks',()=>{
 for(const action of ['cancel','reset','death']){
  const f=field(),v=f.vm;v.reload();const plan=v.reloadPlan;advance(f.tick,plan.duration*shellSeatProgress(plan,0)+.001);assert.equal(v.ammo,1);assert.equal(v.reserve,23);
  if(action==='cancel')v.cancelReload();else if(action==='reset')v.refill();else f.rig.dead=true;
  const ammo=v.ammo;advance(f.tick,5);assert.equal(v.ammo,ammo);assert.equal(v.reserve,23);assert.equal(plan.inserted,1);assert.equal(v.reloading,false);
 }
});

test('actual field gun and hands seat each authoritative shell once, with no remaining-shell or ready cues after interrupt',()=>{
 const f=field(),v=f.vm,adapter=createContractWeapon({vm:v,world:{actorLighting:'scene'}});adapter.set(v.weapon);v.reload();adapter.update(0);const plan=v.reloadPlan,cues=[];
 const tick=dt=>{f.tick(dt);adapter.update(dt);cues.push(...adapter.handling.pose.cues.map(c=>c.kind));};
 advance(tick,plan.duration*shellSeatProgress(plan,0)+.001);assert.equal(plan.inserted,1);assert.equal(cues.filter(c=>c==='shell-seat').length,1);assert.equal(adapter.handling.pose.shellCount,6);
 assert.ok(adapter.arms.hands.left.contactDistance<.005);assert.equal(adapter.handling.pose.hands.left.contact,'shell');assert.ok(adapter.visual.userData.weaponRig.parts.shell.visible);
 assert.equal(v.fire(),true);adapter.update(.001);const interrupted=adapter.handling.pose.cues.map(c=>c.kind);assert.ok(interrupted.includes('shot'));assert.ok(interrupted.includes('reload-cancel'));assert.ok(!interrupted.includes('ready'));assert.equal(adapter.visual.userData.weaponRig.parts.shell.visible,false);
 advance(tick,1);assert.equal(cues.filter(c=>c==='shell-seat').length,1);assert.ok(!cues.includes('ready'));assert.ok(adapter.handling.pose.parts.pump.position.length()<1e-9);adapter.dispose();
});

test('a skipped visual frame uses fixed authoritative slot count and never invents uncommitted insertion sounds',()=>{
 const plan=createShellReloadPlan({id:1,capacity:6,ammo:3,duration:3.35}),h=createWeaponHandling({kind:'shotgun'});
 h.update(0,{reloadRemaining:plan.duration,reloadDuration:plan.duration,reloadPlan:plan,ammo:3,capacity:6});
 plan.inserted=1;let pose=h.update(.016,{reloadRemaining:plan.duration*.4,reloadDuration:plan.duration,reloadPlan:plan,ammo:4,capacity:6});assert.equal(pose.shellCount,3);assert.equal(pose.cues.filter(c=>c.kind==='shell-seat').length,1);
 pose=h.update(0,{reloadRemaining:plan.duration*.4,reloadDuration:plan.duration,reloadPlan:plan,ammo:4,capacity:6});assert.equal(pose.cues.filter(c=>c.kind==='shell-seat').length,0);
 plan.status='cancelled';h.shot({serial:1,confirmed:true,reloadPlan:plan});pose=h.update(.01,{reloadRemaining:0,reloadDuration:plan.duration,reloadPlan:plan,ammo:3,capacity:6});assert.ok(!pose.cues.some(c=>c.kind==='ready'||c.kind==='shell-seat'));h.dispose();
});

test('native pistol keeps its original magazine commitment and cannot fire through that reload',()=>{
 const f=field({weapon:'pistol',ammo:0,reserve:8}),v=f.vm;assert.equal(v.reload(),true);assert.equal(v.reloadPlan,null);advance(f.tick,.5);assert.equal(v.ammo,0);assert.equal(v.fire(),false);
 advance(f.tick,.4);assert.equal(v.ammo,8);assert.equal(v.reserve,0);assert.equal(v.reloading,true);assert.equal(v.fire(),false);advance(f.tick,2);assert.equal(v.reloading,false);assert.equal(v.fire(),true);assert.equal(v.ammo,7);
 assert.equal(f.sounds.filter(s=>s[0]==='magin').length,1);
});
