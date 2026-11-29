import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createWeaponHandling,recommendedHandlingDuration} from '../src/weapon-handling.js';
import {createWeaponVisual} from '../src/weapon-library.js';
import {hipWeaponPosition,projectBodycam,lensHalfAngle} from '../src/weapon-framing.js';
import {loadWeaponFixtures} from './weapon-fixture.mjs';
import {PaintballMatch} from '../src/paintball-rules.js';

function fixture(kind='rifle',ammunition='live'){
 const parent=new THREE.Group(),root=new THREE.Group();parent.position.set(3,1.4,-2);parent.rotation.set(.13,.7,-.17);parent.add(root);root.rotation.y=.12;
 const parts={};for(const name of ['magazine','slide','bolt','pump','cylinder','cylinderCrane','trigger','loaderLid','shell','pod','speedloader','ejector']){const part=new THREE.Group();part.name=name;part.position.set(name==='magazine'?.02:0,name==='magazine'?-.12:0,name==='pump'?-.4:0);part.rotation.set(.12,0,.05);root.add(part);parts[name]=part;}
 const anchors={gripRight:new THREE.Vector3(.02,-.08,0),gripLeft:new THREE.Vector3(-.025,-.06,-.32),magazine:new THREE.Vector3(.025,-.14,-.01),charge:new THREE.Vector3(.03,.045,-.08),loadingPort:new THREE.Vector3(0,-.045,-.15),cylinder:new THREE.Vector3(0,0,-.1),pump:new THREE.Vector3(-.025,-.06,-.4),loaderLid:new THREE.Vector3(.07,.24,-.13)};
 parent.updateMatrixWorld(true);const localMag=parts.magazine.worldToLocal(root.localToWorld(anchors.magazine.clone())),localPump=parts.pump.worldToLocal(root.localToWorld(anchors.pump.clone()));
 const rest=new Map(Object.values(parts).map(part=>[part,{p:part.position.clone(),q:part.quaternion.clone(),visible:part.visible}]));
 const handling=createWeaponHandling({kind,ammunition,root,parts,anchors,weapon:{ammo:6,reload:2}});
 return{parent,root,parts,anchors,localMag,localPump,rest,handling,at(p,{ammo=1,capacity=6,duration=2,dt=.02}={}){return handling.update(dt,{reloadRemaining:p<1?duration*(1-p):0,reloadDuration:duration,ammo:p>=1?capacity:ammo,capacity});}};
}
function finite(pose){
 for(const part of [pose.gun,...Object.values(pose.parts),...Object.values(pose.hands)]){assert.ok(part.position.toArray().every(Number.isFinite));assert.ok(part.quaternion.toArray().every(Number.isFinite));assert.ok(Math.abs(part.quaternion.length()-1)<1e-9);}
}
function copyPose(pose){return JSON.parse(JSON.stringify(pose));}

test('magazine removal, carried exchange, insertion, seating and charge track authoritative reload progress',()=>{
 const f=fixture(),cues=[];f.at(0,{ammo:0});
 for(const p of [.14,.24,.39,.50,.60,.72,.85,.91,.99]){
  const pose=f.at(p,{ammo:0});cues.push(...pose.cues.map(c=>c.kind));finite(pose);
  if(p>=.14&&p<=.72&&pose.parts.magazine.visible){const actual=f.root.worldToLocal(f.parts.magazine.localToWorld(f.localMag.clone()));assert.ok(actual.distanceTo(pose.hands.left.position)<1e-9,'palm remains on the actually transformed magazine');assert.equal(pose.hands.left.contact,'magazine');}
 }
 for(const cue of ['mag-release','mag-out','mag-seat','charge'])assert.equal(cues.filter(c=>c===cue).length,1);
 assert.ok(f.parts.magazine.position.distanceTo(f.rest.get(f.parts.magazine).p)<1e-9,'magazine is seated before readiness');
 const done=f.at(1,{ammo:0});assert.equal(done.phase,'ready');assert.equal(done.reloadProgress,1);assert.equal(done.cues.filter(c=>c.kind==='ready').length,1);assert.equal(f.handling.reloading,false);
});

test('partial magazine reload does not add an unnecessary charge or change the caller ammo record',()=>{
 const f=fixture('compact'),input=Object.freeze({reloadRemaining:2,reloadDuration:2,ammo:3,capacity:6});f.handling.update(0,input);
 const cues=[];for(const p of [.3,.6,.8,.94]){const pose=f.at(p,{ammo:3});cues.push(...pose.cues.map(c=>c.kind));assert.equal(pose.parts.bolt.position.z,0);}
 assert.ok(!cues.includes('charge'));assert.equal(input.ammo,3);f.at(1,{ammo:3});assert.equal(input.ammo,3);
});

test('shotgun inserts the actual missing shell count and follows its pump without awarding partial ammo',()=>{
 const f=fixture('shotgun'),cues=[];f.at(0,{ammo:3});
 for(let i=1;i<100;i++){const pose=f.at(i/100,{ammo:3,duration:2.4});cues.push(...pose.cues);finite(pose);if(pose.parts.shell.visible){assert.equal(pose.hands.left.contact,'shell');assert.ok(pose.hands.left.position.distanceTo(pose.parts.shell.position)<.001);}}
 assert.deepEqual(cues.filter(c=>c.kind==='shell-seat').map(c=>c.index),[1,2,3]);assert.equal(cues.filter(c=>c.kind==='pump-back').length,1);assert.equal(cues.filter(c=>c.kind==='pump-forward').length,1);f.at(1,{ammo:3,duration:2.4});
 f.handling.shot({serial:1});const pump=f.handling.update(.25,{ammo:5});assert.equal(pump.phase,'pump');assert.ok(pump.parts.pump.position.z>.07);assert.ok(f.root.worldToLocal(f.parts.pump.localToWorld(f.localPump.clone())).distanceTo(pump.hands.left.position)<1e-9);
});

test('marker opens its loader, keeps the pod in the left hand, pours and closes without aiming or fake ammunition',()=>{
 const f=fixture('marker'),cues=[];f.at(0);
 for(const p of [.20,.3,.5,.6,.8,.91]){const pose=f.at(p);cues.push(...pose.cues.map(c=>c.kind));if(p>.22&&p<.8){assert.equal(pose.hands.left.contact,'pod');const actual=f.root.worldToLocal(f.parts.pod.getWorldPosition(new THREE.Vector3()));assert.ok(actual.distanceTo(pose.hands.left.position)<1e-9,'visible pod is carried, including transformed parent');}assert.equal(pose.flash,false);}
 assert.deepEqual(cues.filter(c=>['loader-open','pour','loader-close'].includes(c)),['loader-open','pour','loader-close']);assert.ok(f.parts.loaderLid.quaternion.angleTo(f.rest.get(f.parts.loaderLid).q)<1e-7);
});

test('bolt and revolver cycles have independent moving parts and distinct reload stages',()=>{
 const bolt=fixture('sniper');bolt.handling.shot({serial:7});let pose=bolt.handling.update(.46,{ammo:4});assert.equal(pose.phase,'cycle-bolt');assert.ok(pose.parts.bolt.position.z>.08);assert.equal(pose.hands.right.contact,'charge');assert.ok(pose.parts.bolt.quaternion.angleTo(new THREE.Quaternion())>1);
 pose=bolt.handling.update(.6,{ammo:4});assert.ok(pose.parts.bolt.position.length()<1e-9);assert.ok(pose.hands.right.position.distanceTo(bolt.anchors.gripRight)<1e-9);
 const revolver=fixture('revolver');revolver.at(0,{ammo:0});const cues=[];
 for(const p of [.2,.29,.57,.62,.89]){pose=revolver.at(p,{ammo:0});cues.push(...pose.cues.map(c=>c.kind));if(p===.29){assert.ok(pose.parts.cylinderCrane.position.x<-.05);assert.ok(pose.parts.ejector.position.z>.03);}}
 assert.deepEqual(cues.filter(c=>['cylinder-open','eject','cylinder-load','cylinder-close'].includes(c)),['cylinder-open','eject','cylinder-load','cylinder-close']);
});

test('shot serial deduplication, live flash and ammunition-specific recoil remain deterministic',()=>{
 const levels=[];for(const ammunition of ['paint','airsoft','live']){const f=fixture('pistol',ammunition);assert.equal(f.handling.shot({serial:42}),true);assert.equal(f.handling.shot({serial:42}),false);const pose=f.handling.update(.02,{ammo:5});assert.equal(pose.flash,ammunition==='live');assert.equal(pose.cues.filter(c=>c.kind==='shot').length,1);levels.push(pose.gun.position.z);finite(pose);}
 assert.ok(levels[0]<levels[1]&&levels[1]<levels[2]);
 const a=fixture(),b=fixture();a.handling.shot({serial:8});b.handling.shot({serial:8});a.handling.update(.3,{ammo:5});for(let i=0;i<30;i++)b.handling.update(.01,{ammo:5});assert.ok(a.handling.pose.gun.position.distanceTo(b.handling.pose.gun.position)<1e-10);assert.ok(a.handling.pose.gun.quaternion.angleTo(b.handling.pose.gun.quaternion)<1e-7);
});

test('authoritative fire survives reload-complete and resume simulation steps before the next visual sample',()=>{
 const handling=createWeaponHandling({kind:'compact',ammunition:'airsoft'}),accepted=[];
 const match=new PaintballMatch({mode:'airsoft',random:()=>.5,event:e=>{if(e.type==='fire'&&e.actor.id===0)accepted.push(handling.shot({serial:accepted.length+1,confirmed:true,empty:e.actor.ammo===0}));}});
 match.start();match.countdown=0;match.clock=5;for(const actor of match.actors.slice(1)){actor.active=false;actor.respawn=100;}
 const p=match.player;p.stage=1;p.ammo=0;match.reload();const duration=p.reloadDuration;
 const sample=()=>handling.update(.016,{reloadRemaining:p.reload,reloadDuration:duration,ammo:p.ammo,capacity:match.weapons[p.stage].ammo});
 sample();match.update(duration-.005);sample();assert.equal(handling.reloading,true);
 match.update(.006);assert.equal(p.reload,0);assert.ok(p.ammo>0);
 const origin={x:p.x,y:1.4,z:p.z},direction={x:0,y:0,z:-1};assert.equal(match.fire(p,origin,direction),true);assert.deepEqual(accepted,[true]);
 let pose=sample();assert.deepEqual(pose.cues.map(c=>c.kind),['ready','shot']);assert.ok(pose.gun.position.z>0);assert.equal(handling.reloading,false);assert.equal(handling.shot({serial:1,confirmed:true}),false);assert.deepEqual(sample().cues,[]);
 match.state='paused';handling.update(0,{paused:true});assert.equal(handling.shot({serial:2}),false);
 match.state='playing';match.clock+=1;assert.equal(match.fire(p,origin,direction),true);assert.deepEqual(accepted,[true,true]);pose=sample();assert.equal(pose.cues.filter(c=>c.kind==='shot').length,1);assert.ok(pose.gun.position.z>0);
 handling.dispose();assert.equal(handling.shot({serial:3,confirmed:true}),false);
});

test('pause, interrupted reload, weapon reset and disposal restore parts without replay or accumulated drift',()=>{
 const f=fixture();f.at(0);f.at(.3);const before=copyPose(f.handling.pose),part=f.parts.magazine.position.clone();f.handling.update(5,{paused:true,reloadRemaining:.1,ammo:1});const paused=copyPose(f.handling.pose);before.cues=[];assert.deepEqual(paused,before);assert.ok(f.parts.magazine.position.equals(part));assert.equal(f.handling.shot({serial:1}),false);
 const cancel=f.handling.update(0,{reloadRemaining:0,ammo:1,capacity:6});assert.ok(cancel.cues.some(c=>c.kind==='reload-cancel'));assert.equal(f.handling.reloading,false);assert.ok(f.parts.magazine.position.equals(f.rest.get(f.parts.magazine).p));
 f.handling.reset();assert.equal(f.handling.shot({serial:1}),true);f.handling.update(.02,{ammo:0});f.handling.reset();for(let i=0;i<500;i++)f.handling.update(0,{ammo:6});
 for(const[name,b]of Object.entries(f.parts)){if(['shell','pod','speedloader'].includes(name))continue;assert.ok(b.position.equals(f.rest.get(b).p));assert.ok(b.quaternion.angleTo(f.rest.get(b).q)<1e-7);}
 f.handling.dispose();f.handling.dispose();for(const b of Object.values(f.parts)){assert.ok(b.position.equals(f.rest.get(b).p));assert.equal(b.visible,f.rest.get(b).visible);}assert.equal(f.handling.shot({serial:2}),false);
});

test('large progress steps emit each crossed cue once and durations can follow faster reload support',()=>{
 const f=fixture();f.at(0,{ammo:0,duration:1});let pose=f.at(.95,{ammo:0,duration:1});assert.deepEqual(pose.cues.map(c=>c.kind),['mag-release','mag-out','mag-seat','charge']);pose=f.at(.95,{ammo:0,duration:1});assert.deepEqual(pose.cues,[]);pose=f.at(1,{ammo:0,duration:1});assert.equal(pose.cues.filter(c=>c.kind==='ready').length,1);
 const recommended=recommendedHandlingDuration('shotgun',{missing:6});assert.ok(recommended>3);assert.ok(recommendedHandlingDuration('shotgun',{missing:1})<recommended);assert.ok(recommendedHandlingDuration('pistol',{empty:true})>recommendedHandlingDuration('pistol',{empty:false}));
});

test('optional unbound parts and malformed clocks remain finite and inactive actors cancel handling',()=>{
 for(const kind of ['pistol','compact','rifle','burst','marksman','sniper','shotgun','revolver','marker']){const h=createWeaponHandling({kind});for(const dt of [NaN,Infinity,-1,0,.02])finite(h.update(dt,{reloadRemaining:NaN,reloadDuration:0,ammo:0}));h.shot();finite(h.update(.02,{active:false}));assert.equal(h.shot(),false);h.reset();assert.equal(h.shot(),true);h.dispose();}
});

test('actual long-gun reload contacts stay visible in the lower bodycam picture with bounded platform-specific lift',async()=>{
 await loadWeaponFixtures();
 for(const aspect of [16/9,9/16])for(const kind of ['compact','rifle','sniper']){
  const visual=createWeaponVisual({kind}),handling=createWeaponHandling({kind,root:visual}),camera=new THREE.PerspectiveCamera(100,aspect),hip=hipWeaponPosition(camera,.52,new THREE.Vector3(),.14,-.72);
  handling.update(0,{reloadRemaining:2,reloadDuration:2,ammo:0,capacity:6});
  for(const progress of [.30,.39,.60,.72]){
   const pose=handling.update(0,{reloadRemaining:2*(1-progress),reloadDuration:2,ammo:0,capacity:6});
   const contact=pose.hands.left.position.clone().applyQuaternion(pose.gun.quaternion).add(pose.gun.position).add(hip),screen=projectBodycam(contact,aspect,lensHalfAngle(camera));
   assert.ok(screen.y>-.85&&screen.y<.05,`${kind} magazine contact leaves the visible working area: ${screen.toArray()}`);assert.ok(Math.abs(screen.x)<.45);
   assert.equal(pose.hands.left.contact,'magazine');assert.ok(pose.parts.magazine.position.y>=-.14);
  }
  const done=handling.update(0,{reloadRemaining:0,reloadDuration:2,ammo:6,capacity:6});assert.equal(done.gun.position.y,0);assert.ok(done.gun.quaternion.angleTo(new THREE.Quaternion())<1e-8);handling.dispose();visual.userData.weaponRig.dispose();
 }
 const lifts={};for(const kind of ['rifle','shotgun','pistol','marker']){const f=fixture(kind);lifts[kind]=f.at(.30).gun.position.y;f.handling.dispose();}
 assert.ok(lifts.rifle>=.14&&lifts.rifle<=.16);assert.ok(lifts.shotgun>=.09&&lifts.shotgun<=.11);assert.ok(lifts.pistol>=.05&&lifts.pistol<=.07);assert.ok(lifts.marker>=.02&&lifts.marker<=.04);
});
