import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createContractInfected} from '../src/contract-infected.js';
import {createContractAssets} from '../src/contract-assets.js';
import {loadHumanFixtures} from './human-fixture.mjs';

await loadHumanFixtures();

function fixture(){
 const world={scene:new THREE.Scene()},rig={pos:new THREE.Vector3(0,0,0)},art=createContractAssets({world,vm:{},rig});
 const actor=(index,state,x,z)=>{const group=new THREE.Group(),alien=new THREE.Mesh(new THREE.BoxGeometry(.6,2,.5),new THREE.MeshBasicMaterial()),bone=new THREE.Bone();group.add(alien,bone);group.position.set(x,0,z);world.scene.add(group);return {index,who:'pale',state,hp:3,speed:0,group,alien,bone,blob:new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial()),lunge:0};};
 const all=[actor(0,'wait',0,-3),actor(1,'gone',2,-5)],spawns=[];let hitCount=0,deaths=0;
 const zombies={all,strike:()=>({alien:true}),spawn(name,options){spawns.push({name,options});const z=all[1];z.state='chase';z.group.visible=true;z.alien.visible=true;z.speed=.9;return z;},hit(h){hitCount++;h.z.hp-=h.head?3:1;if(h.z.hp<=0){h.z.state='dead';deaths++;}}};
 const originalHit=zombies.hit,originalStrike=zombies.strike,originalSpawn=zombies.spawn,adapter=createContractInfected({art,zombies,rig});
 return {world,rig,art,zombies,adapter,originalHit,originalStrike,originalSpawn,spawns,get hitCount(){return hitCount;},get deaths(){return deaths;}};
}
function fire(f,y=1.05,x=0){return f.zombies.strike(new THREE.Vector3(x,y,0),new THREE.Vector3(0,0,-1),20);}

test('human skins replace alien meshes while AI actor state, hit handler, and skeleton remain authoritative',()=>{
 const f=fixture();f.adapter.reset();const z=f.zombies.all[0],human=f.adapter.skins.get(0);assert.equal(f.adapter.skins.size,1,'gone pool members allocate no meshes');assert.equal(human.appearance,'infected');assert.equal(human.renderOnly,true);assert.equal(f.art.people.length,0);assert.equal(z.alien.visible,false);assert.equal(z.bone.visible,true);assert.equal(z.group.visible,true);assert.notEqual(f.zombies.hit,f.originalHit,'reaction wraps but still delegates all damage to original handler');assert.equal(z.hp,3);assert.equal(z.state,'wait');
 z.group.position.set(1,.15,-2);z.group.rotation.y=.45;z.speed=.8;f.adapter.update(.016);assert.ok(human.root.position.equals(z.group.position));assert.ok(Math.abs(human.root.rotation.y-(.45+Math.PI))<1e-8);assert.equal(human.gaitSpeed,.8);assert.equal(human.hostile,true);z.alien.visible=true;z.blob.visible=true;f.adapter.update(.016);assert.equal(z.alien.visible,false);assert.equal(z.blob.visible,false);f.adapter.dispose();assert.equal(z.alien.visible,true);assert.equal(f.zombies.strike,f.originalStrike);assert.equal(f.zombies.spawn,f.originalSpawn);
});

test('a nonfatal hit interrupts authoritative attack state and collision-aware recoil, then recovers without changing health rules',()=>{
 const f=fixture();f.adapter.reset();const z=f.zombies.all[0];Object.assign(z,{state:'attack',speed:1.4,lunge:1,next:0,carry:{active:true}});let steps=0;
 f.zombies.nav={step(pos,dx,dz){steps++;pos.x+=dx;pos.z=Math.max(-3.02,pos.z+dz);}};
 const hit=fire(f);f.zombies.hit(hit);assert.equal(f.hitCount,1);assert.equal(z.hp,2);assert.equal(z.state,'hit');assert.ok(z.timer>=.3);assert.equal(z.speed,0);assert.equal(z.lunge,0);assert.equal(z.carry,null);assert.ok(z.next>.5);assert.ok(f.adapter.skins.get(0).hitDirection.equals(hit.dir));
 for(let i=0;i<3;i++)f.adapter.update(.1);assert.equal(z.state,'hit');assert.ok(z.group.position.z>=-3.02);assert.ok(steps>0);assert.equal(f.adapter.skins.get(0).attack,0);
 f.adapter.update(.1);assert.equal(z.state,'chase');assert.equal(z.contractStagger,0);assert.equal(z.hp,2);assert.equal(f.hitCount,1);
 f.zombies.hit({...hit,head:true});f.adapter.update(.1);assert.equal(z.state,'dead');assert.equal(f.deaths,1);assert.equal(z.contractStagger,0);f.adapter.dispose();assert.equal(f.zombies.hit,f.originalHit);
});

test('shots intersect actual human geometry with correct body/head damage and original death outcome',()=>{
 const f=fixture();f.adapter.reset();const z=f.zombies.all[0];let hit=fire(f);assert.ok(hit);assert.equal(hit.z,z);assert.equal(hit.head,false);assert.equal(hit.person,f.adapter.skins.get(0));assert.ok(hit.object.isSkinnedMesh);assert.equal(hit.part,'body');assert.ok(hit.normal.length()>.99);assert.ok(hit.distance<3.5&&hit.distance>2.5);assert.ok(new THREE.Box3().setFromObject(hit.person.body,true).expandByScalar(.005).containsPoint(hit.point),'hit is outside the deformed human surface bounds');assert.equal(hit.bone,undefined);f.zombies.hit(hit);f.adapter.update(.016);assert.equal(z.hp,2);assert.equal(f.adapter.skins.get(0).hp,2);assert.equal(f.hitCount,1);
 hit=fire(f,1.69);assert.ok(hit?.head,'human head ray is marked as head');f.zombies.hit(hit);f.adapter.update(.016);const human=f.adapter.skins.get(0);assert.equal(z.state,'dead');assert.equal(human.dead,true);assert.equal(f.deaths,1);assert.equal(fire(f),null,'a corpse is not a living hit target');f.art.update(.3);const age=human.deathAge;f.adapter.update(.016);assert.equal(human.deathAge,age,'mirroring does not restart the fall');f.adapter.dispose();
});

test('civilian raycasts and HP exclude infected presentation, and nearest infected wins',()=>{
 const f=fixture();const civilian=f.art.addPerson({id:'tenant',name:'Ada',appearance:'tenant',at:[0,0,-1]});f.adapter.reset();const infected=f.adapter.skins.get(0);assert.deepEqual(f.art.people,[civilian]);const aiHit=fire(f);assert.equal(aiHit.z,f.zombies.all[0]);const personHit=f.art.strike(new THREE.Vector3(0,1.1,0),new THREE.Vector3(0,0,-1));assert.equal(personHit.person,civilian);assert.equal(f.art.hit({person:infected,head:true}),false);assert.equal(f.zombies.all[0].hp,3);
 const second=f.zombies.spawn('running crawl');second.group.position.set(0,0,-2);f.adapter.update(.016);assert.equal(fire(f).z,second);assert.equal(f.zombies.strike(new THREE.Vector3(0,1.1,0),new THREE.Vector3(0,0,-1),.8),null);assert.equal(f.zombies.strike(new THREE.Vector3(),new THREE.Vector3()),null);f.adapter.dispose();
});

test('queued spawns force upright walk while preserving options; pooled respawns reset visual death only',()=>{
 const f=fixture();f.adapter.reset();const options={ahead:true,prey:f.rig},z=f.zombies.spawn('low crawl',options);assert.equal(f.spawns[0].name,'walk');assert.equal(f.spawns[0].options,options);assert.equal(z.alien.visible,false);const human=f.adapter.skins.get(1);assert.equal(human.active,true);z.state='dead';z.hp=0;f.adapter.update(.016);f.art.update(.1);assert.ok(human.dead);z.state='gone';f.adapter.update(.016);assert.equal(human.root.visible,false);z.state='chase';z.hp=3;z.group.position.set(1,0,-7);f.adapter.update(.016);assert.equal(human.dead,false);assert.equal(human.deathAge,0);assert.equal(human.hp,3);assert.ok(human.lastPosition.equals(human.root.position));assert.equal(z.state,'chase');f.adapter.dispose();
});

test('art reset recreates only active skins without stale entities; minimal rendering fixtures remain safe',()=>{
 const f=fixture();f.adapter.reset();const first=f.adapter.skins.get(0);f.art.reset();f.adapter.reset();assert.notEqual(f.adapter.skins.get(0),first);assert.equal(f.art.entities.size,1);assert.equal(f.art.people.length,0);assert.equal(first.root.parent,null);f.zombies.all[0].state='gone';f.adapter.update(.016);assert.equal(f.adapter.skins.get(0).active,false);f.adapter.dispose();assert.equal(f.art.entities.size,0);
 const minimal={all:[{index:0,state:'gone',hp:3}],hit(){}};const adapter=createContractInfected({zombies:minimal});adapter.reset();adapter.update(.1);assert.equal(minimal.strike([0,1,0],[0,0,-1],10),null);adapter.dispose();
});

test('restart, direct pool reuse and disposal clear adapter-owned stagger fields',()=>{
 const f=fixture();f.adapter.reset();const z=f.zombies.all[0];f.zombies.hit(fire(f));assert.ok(z.contractStagger>0);
 z.state='gone';f.art.reset();f.adapter.reset();assert.equal(z.contractStagger,0);
 z.state='chase';z.hp=3;f.adapter.update(0);assert.equal(z.state,'chase');assert.equal(z.contractStagger,0);f.zombies.hit(fire(f));assert.ok(z.contractStagger>0);
 // The underlying pool can restore FRESH HP without calling the spawn hook.
 z.hp=3;z.state='wait';f.adapter.update(.01);assert.equal(z.state,'wait');assert.equal(z.contractStagger,0);
 f.zombies.hit(fire(f));assert.ok(z.contractStagger>0);f.adapter.dispose();assert.equal(z.contractStagger,0);
});
