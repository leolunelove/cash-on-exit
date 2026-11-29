import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createClassicInfected} from '../src/classic-infected.js';
import {loadHumanFixtures} from './human-fixture.mjs';

await loadHumanFixtures();
function fixture(){
 const world={scene:new THREE.Scene()},rig={pos:new THREE.Vector3()},spawnCalls=[];
 const actor=(index,state='gone',who='pale')=>{
  const group=new THREE.Group(),skin=new THREE.Mesh(new THREE.BoxGeometry(.6,1.8,.3),new THREE.MeshBasicMaterial()),bone=new THREE.Bone();group.add(skin,bone);group.position.set(index?2:0,0,-3);world.scene.add(group);
  return {index,who,state,hp:who==='heavy'?8:3,speed:0,group,skin,bone,lunge:0,windowControl:null};
 };
 const all=[actor(0,'chase'),actor(1,'gone','heavy')];
 const zombies={all,strike(){return {native:true};},spawn(name,options){spawnCalls.push([name,options]);const z=all[1];z.state='chase';z.skin.visible=true;return z;},hit(h){const z=h.z;z.hp-=h.head?3:1;if(z.hp<=0){z.state='dead';z.windowControl=null;}else if(z.windowControl){z.windowControl.flinch=h.head?.44:.32;}else{z.state='hit';z.timer=.22;}}};
 const originals={spawn:zombies.spawn,hit:zombies.hit,strike:zombies.strike},vm={zombies},adapter=createClassicInfected({world,vm,rig});
 return {world,rig,vm,zombies,all,adapter,originals,spawnCalls};
}
const at=(person,name)=>person.visual.bones[name].getWorldPosition(new THREE.Vector3());
const fire=(f,y=1.1)=>f.zombies.strike(new THREE.Vector3(0,y,0),new THREE.Vector3(0,0,-1),20);
function window(actor,{action='tear',progress=.4,height=1.4,y=0}={}){
 actor.state='window';actor.group.position.set(0,y,-3);actor.group.rotation.y=0;actor.windowControl={action,progress,boardHeight:height,sill:new THREE.Vector3(0,.84,-2.30),floorY:0,flinch:0};
}

test('classic replaces every active native render with the shipped human rig and preserves wave gait and heavy HP',()=>{
 const f=fixture(),first=f.adapter.skins.get(0);assert.equal(first.appearance,'infected');assert.equal(first.renderOnly,true);assert.equal(f.adapter.art.people.length,0);assert.ok(first.visual.bones.head);assert.equal(f.all[0].skin.visible,false);assert.equal(f.all[0].bone.visible,true);
 const options={ahead:true};const heavy=f.zombies.spawn('lumber',options);f.adapter.update(.016);assert.equal(f.spawnCalls[0][0],'lumber');assert.equal(f.spawnCalls[0][1],options);assert.equal(heavy.hp,8);assert.equal(heavy.who,'heavy');assert.equal(f.adapter.skins.size,2);assert.equal(heavy.skin.visible,false);
 heavy.group.position.set(1,.2,-4);heavy.group.rotation.y=.6;heavy.speed=1.1;f.adapter.update(.016);const person=f.adapter.skins.get(1);assert.ok(person.root.position.equals(heavy.group.position));assert.ok(Math.abs(person.root.rotation.y-(.6+Math.PI))<1e-8);assert.equal(person.gaitSpeed,1.1);f.adapter.dispose();
});

test('actual human skin receives body/head shots while native window flinch, damage and death remain authoritative',()=>{
 const f=fixture(),z=f.all[0];window(z,{action:'wait'});f.adapter.update(.016);const hit=fire(f);assert.equal(hit.z,z);assert.ok(hit.object.isSkinnedMesh);assert.equal(hit.head,false);f.zombies.hit(hit);assert.equal(z.hp,2);assert.equal(z.state,'window');assert.equal(z.windowControl.flinch,.32);assert.equal(z.contractStagger,0);
 f.adapter.update(.1);assert.equal(z.state,'window');assert.equal(z.windowControl.progress,.4);assert.equal(z.windowControl.flinch,.32,'visual adapter must not advance authoritative flinch');
 const head=at(f.adapter.skins.get(0),'head'),headHit=f.zombies.strike(new THREE.Vector3(head.x,head.y+.05,0),new THREE.Vector3(0,0,-1),20);assert.ok(headHit?.head);f.zombies.hit(headHit);f.adapter.update(.016);assert.equal(z.state,'dead');assert.equal(z.windowControl,null);assert.equal(f.adapter.skins.get(0).dead,true);assert.equal(fire(f),null);f.adapter.dispose();
});

test('tearing reaches the timber with both articulated hands, and repeated paused poses do not accumulate',()=>{
 const f=fixture(),z=f.all[0],person=f.adapter.skins.get(0);f.adapter.update(.05);const idleHands=['hand_l','hand_r'].map(name=>at(person,name));window(z,{action:'tear',progress:.4,height:1.4});f.adapter.update(.05);
 const hands=['hand_l','hand_r'].map(name=>at(person,name));for(let i=0;i<2;i++){assert.ok(hands[i].distanceTo(idleHands[i])>.25,'hand did not rise toward board');assert.ok(hands[i].y>1.20&&hands[i].y<1.60);assert.ok(hands[i].z>-2.70,'hand did not reach forward');}
 const poses=Object.fromEntries(['head','upperarm_l','lowerarm_l','upperarm_r','lowerarm_r'].map(name=>[name,person.visual.bones[name].quaternion.clone()]));for(let i=0;i<12;i++)f.adapter.update(0);
 for(const [name,q]of Object.entries(poses))assert.ok(person.visual.bones[name].quaternion.clone().normalize().angleTo(q.clone().normalize())<1e-5,name+' accumulated paused additive turns '+person.visual.bones[name].quaternion.angleTo(q));assert.ok(person.root.position.equals(z.group.position));f.adapter.dispose();
});

test('vault visibly folds both legs and keeps the head beneath the window lintel without moving the actor root',()=>{
 const f=fixture(),z=f.all[0],person=f.adapter.skins.get(0);window(z,{action:'wait'});f.adapter.update(.05);const idleLeg=person.visual.bones.thigh_l.quaternion.clone();
 for(const progress of [.15,.35,.5,.7,.85]){
  const y=Math.sin(progress*Math.PI)*.48;window(z,{action:'vault',progress,y});f.adapter.update(.05);
  assert.ok(person.root.position.equals(z.group.position));assert.ok(at(person,'head').y+.16<=1.991,'human head crosses the lintel');assert.ok(progress>.8||person.visual.bones.thigh_l.quaternion.angleTo(idleLeg)>.1,'vault leaves the leading leg standing straight at '+progress);
  for(const name of ['hand_l','hand_r','foot_l','foot_r'])assert.ok(at(person,name).toArray().every(Number.isFinite));
 }
 z.state='chase';z.windowControl=null;z.group.position.y=0;z.speed=1;for(let i=0;i<15;i++)f.adapter.update(.05);assert.ok(at(person,'head').y>1.45,'vault crouch leaked into resumed chase');assert.equal(person.dead,false);f.adapter.dispose();
});

test('window approach walks, ordinary chase/death retain their own animations, and pool reuse resets presentation',()=>{
 const f=fixture(),z=f.all[0],person=f.adapter.skins.get(0);window(z,{action:'wait'});f.adapter.update(.05);const prior=person.visual.debug.walkTime;z.group.position.z+=.04;f.adapter.update(.05);assert.ok(person.gaitSpeed>.7);assert.ok(person.visual.debug.walkTime!==prior);
 z.hp=0;z.state='dead';z.windowControl=null;f.adapter.update(.1);const age=person.visual.debug.deathAge;f.adapter.update(.1);assert.ok(person.visual.debug.deathAge>age);z.state='gone';f.adapter.update(.01);assert.equal(person.root.visible,false);
 z.state='chase';z.hp=3;z.group.position.set(0,0,-3);f.adapter.update(.01);assert.equal(person.dead,false);assert.equal(person.visual.debug.deathAge,0);assert.equal(z.hp,3);f.adapter.dispose();
});

test('restart reuses warmed human instances and disposal restores native hooks and visibility',()=>{
 const f=fixture(),first=f.adapter.skins.get(0);window(f.all[0]);f.adapter.update(.01);f.adapter.reset();assert.equal(f.adapter.skins.get(0),first);assert.ok(first.root.parent);assert.equal(f.adapter.art.entities.size,2);assert.equal(f.all[0].state,'window');
 f.adapter.dispose();f.adapter.dispose();assert.equal(f.adapter.art.entities.size,0);assert.equal(f.all[0].skin.visible,true);for(const key of ['spawn','hit','strike'])assert.equal(f.zombies[key],f.originals[key]);f.adapter.update(.1);assert.equal(f.adapter.art.entities.size,0);
});


test('gone pool members are fully allocated for GPU warming and never recreated on spawn or restart',()=>{
 const f=fixture(),gone=f.all[1],skin=f.adapter.skins.get(1);assert.ok(skin);assert.equal(skin.active,false);assert.equal(skin.root.visible,false);
 const meshes=[];skin.root.traverse(o=>{if(o.isMesh)meshes.push(o);});assert.ok(meshes.some(o=>o.isSkinnedMesh));const materials=meshes.map(o=>o.material),skeletons=meshes.filter(o=>o.isSkinnedMesh).map(o=>o.skeleton);let removed=0;const remove=f.adapter.art.remove;f.adapter.art.remove=id=>{removed++;return remove(id);};
 f.zombies.spawn('lumber');f.adapter.update(.05);assert.equal(f.adapter.skins.get(1),skin);assert.equal(skin.active,true);
 gone.hp=0;gone.state='dead';f.adapter.update(.05);gone.state='gone';gone.hp=8;f.adapter.reset();assert.equal(removed,0);assert.equal(f.adapter.skins.get(1),skin);assert.equal(skin.dead,false);assert.equal(skin.root.visible,false);assert.equal(skin.hitStrength,0);
 const next=[];skin.root.traverse(o=>{if(o.isMesh)next.push(o);});assert.deepEqual(next,meshes);assert.deepEqual(next.map(o=>o.material),materials);assert.deepEqual(next.filter(o=>o.isSkinnedMesh).map(o=>o.skeleton),skeletons);
 f.adapter.dispose();assert.equal(removed,2);
});

test('all four human variants plant their wrists at the authored W7 sill during the middle of the vault',async()=>{
 const {loadClassicWorld}=await import('../src/classic-world.js'),world=await loadClassicWorld(null),w=world.meta.windows.find(w=>w.id==='W7'),progress=.4,t=progress*progress*(3-2*progress);
 const all=Array.from({length:8},(_,index)=>{const group=new THREE.Group();group.position.fromArray(w.outside.map((v,i)=>v+(w.inside[i]-v)*t));group.position.y=Math.sin(progress*Math.PI)*.48;group.rotation.y=Math.atan2(w.normal[0],w.normal[2]);world.scene.add(group);return {index,group,hp:3,state:'window',speed:0,windowControl:{action:'vault',progress,sill:new THREE.Vector3(w.at[0],.84,w.at[2]),floorY:0,flinch:0}};});
 const adapter=createClassicInfected({world,vm:{zombies:{all}},rig:{pos:new THREE.Vector3()}});adapter.update(.05);const variants=new Set();
 for(const person of adapter.skins.values()){
  variants.add(person.visual.variant);assert.ok(new THREE.Box3().setFromObject(person.body,true).max.y<2.08,'actual deformed skin crosses the window lintel');
  for(const hand of ['hand_l','hand_r']){const p=at(person,hand);assert.ok(p.y>=.86&&p.y<.96,'wrist floats above the sill: '+p.y);assert.ok(Math.abs(p.z-w.at[2])<.08,'hand misses the sill edge');}
 }
 assert.equal(variants.size,4);adapter.dispose();
});
