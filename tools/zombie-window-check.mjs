import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {parseHumanGLB} from './human-fixture.mjs';

globalThis.location={search:'?game&night&zombies'};
globalThis.Image=class {};
globalThis.document={createElement(){return{width:64,height:64,getContext(){return{fillRect(){},createRadialGradient(){return{addColorStop(){}};}};}};}};
const {createZombies}=await import('../src/zombies.js');
const loader=GLTFLoader.prototype.loadAsync,texture=THREE.TextureLoader.prototype.loadAsync;
GLTFLoader.prototype.loadAsync=async url=>parseHumanGLB(await readFile(new URL('../public/'+url.replace(/^\.\//,''),import.meta.url)));
THREE.TextureLoader.prototype.loadAsync=async()=>null;
const scene=new THREE.Scene(),floor=new THREE.Mesh(new THREE.BoxGeometry(16,.16,16),new THREE.MeshBasicMaterial());floor.position.set(0,-.08,4);scene.add(floor);scene.updateMatrixWorld(true);
const flash={uTorchCol:{value:new THREE.Vector3()},uTorchPos:{value:new THREE.Vector3()},uTorchDir:{value:new THREE.Vector3(0,0,1)}};
const world={scene,roots:[scene],solid:[floor],ground:[floor],meta:{start:[0,0,3]},flash,sunDir:new THREE.Vector3(0,1,0),light:{sunCol:new THREE.Vector3(.001,.001,.001)}},rig={pos:new THREE.Vector3(0,0,3),yaw:0};
let zs;try{zs=await createZombies({world,rig,radiance:()=>new THREE.Vector3(.003,.003,.003),shells:world.solid});}finally{GLTFLoader.prototype.loadAsync=loader;THREE.TextureLoader.prototype.loadAsync=texture;}
const at=[0,0,-.65],sill=[0,.84,0],pose=(z,action='tear',progress=.4,position=at)=>zs.poseWindow(z,{at:position,yaw:0,action,progress,boardHeight:1.4,sill});
const reset=()=>{zs.reset();rig.pos.set(0,0,3);zs.onDeath=zs.onBlow=null;};
const bone=z=>z.model.getObjectByName('mixamorigRightArm');
const hipRay=z=>{z.group.updateMatrixWorld(true);const target=z.hips.getWorldPosition(new THREE.Vector3()),origin=target.clone().add(new THREE.Vector3(0,0,3));return zs.strike(origin,new THREE.Vector3(0,0,-1),10);};

test('window allocation uses real actor pools, preserves health/prey and counts immediately without needing an unseen nav spot',()=>{
 reset();let spawned=0;zs.onSpawn=()=>spawned++;const prey={pos:new THREE.Vector3(1,0,4),yaw:0},z=zs.spawnWindow('walk',{at,yaw:0,prey});assert.ok(z);assert.equal(z.state,'window');assert.equal(z.prey,prey);assert.equal(z.hp,3);assert.equal(zs.alive(),1);assert.equal(spawned,1);assert.deepEqual(z.group.position.toArray(),at);assert.equal(z.windowControl.action,'wait');
 for(let i=1;i<8;i++)assert.ok(zs.spawnWindow('walk',{at:[i,0,-1],yaw:0}));assert.equal(zs.spawnWindow('walk',{at,yaw:0}),null);assert.equal(zs.alive(),8);const heavy=zs.spawnWindow('lumber',{at:[-2,0,-1],yaw:0});assert.equal(heavy.who,'heavy');assert.equal(heavy.hp,12);assert.equal(zs.alive(),9);zs.onSpawn=null;
});

test('controlled actors cannot navigate, separate, attack or displace the player even at contact distance',()=>{
 reset();const z=zs.spawnWindow('walk',{at,yaw:0}),other=zs.spawnWindow('walk',{at:[.1,0,-.65],yaw:0});rig.pos.set(.05,0,-.65);let blows=0,steps=0;zs.onBlow=()=>blows++;const step=zs.nav.step;zs.nav.step=(...args)=>{steps++;return step(...args);};const player=rig.pos.clone();
 try{pose(z);for(let i=0;i<120;i++)zs.update(1/60);}finally{zs.nav.step=step;}
 assert.equal(steps,0);assert.equal(blows,0);assert.ok(rig.pos.equals(player));assert.deepEqual(z.group.position.toArray(),at);assert.deepEqual(other.group.position.toArray(),[.1,0,-.65]);assert.equal(z.speed,0);assert.equal(z.lunge,0);assert.equal(z.carry,null);
});

test('actual attack pose articulates the arms, repeated paused poses do not drift, and vault bends knees below the lintel',()=>{
 reset();for(const gait of ['walk','lumber']){const z=zs.spawnWindow(gait,{at,yaw:0}),start=bone(z).quaternion.clone();assert.equal(pose(z),true);assert.ok(start.angleTo(bone(z).quaternion)>.1);const held=bone(z).quaternion.clone(),hips=z.hips.position.clone();for(let i=0;i<50;i++){pose(z);zs.update(0);}assert.ok(held.angleTo(bone(z).quaternion)<1e-6,`paused arm drift ${gait}: ${held.angleTo(bone(z).quaternion)} ${held.toArray()} => ${bone(z).quaternion.toArray()}`);assert.ok(hips.distanceTo(z.hips.position)<1e-6);
 const lengths=[];for(const side of ['Left','Right']){const upper=z.model.getObjectByName('mixamorig'+side+'Arm'),lower=z.model.getObjectByName('mixamorig'+side+'ForeArm'),hand=z.model.getObjectByName('mixamorig'+side+'Hand');lengths.push([upper,lower,upper.getWorldPosition(new THREE.Vector3()).distanceTo(lower.getWorldPosition(new THREE.Vector3()))],[lower,hand,lower.getWorldPosition(new THREE.Vector3()).distanceTo(hand.getWorldPosition(new THREE.Vector3()))]);}
 for(let i=0;i<=20;i++){const p=i/20,y=Math.sin(Math.PI*p)*.62;assert.equal(pose(z,'vault',p,[gait==='walk'?0:2,y,-.65+p*1.7]),true);zs.update(0);assert.ok(z.head.getWorldPosition(new THREE.Vector3()).y<=1.911,'head joint plus crown clears the 2.08m lintel');for(const [a,b,length]of lengths)assert.ok(Math.abs(a.getWorldPosition(new THREE.Vector3()).distanceTo(b.getWorldPosition(new THREE.Vector3()))-length)<1e-5,'arm bones must not stretch');}
 assert.ok(z.model.getObjectByName('mixamorigLeftLeg'));zs.away(z);}
});

test('window actors remain ray-hittable; nonfatal hits pause poses then recover without releasing or changing health rules',()=>{
 reset();const z=zs.spawnWindow('walk',{at,yaw:0});pose(z);const hit=hipRay(z);assert.equal(hit?.z,z);hit.head=false;zs.hit(hit);assert.equal(z.hp,2);assert.equal(z.state,'window');assert.ok(z.windowControl.flinch>.2);const held=z.group.position.clone();pose(z,'vault',.8,[0,.6,1]);assert.ok(z.group.position.equals(held));zs.update(.16);assert.ok(z.windowControl.flinch>0);zs.update(.18);assert.equal(z.windowControl.flinch,0);assert.equal(pose(z,'vault',.8,[0,.6,1]),true);assert.equal(z.group.position.y,.6);assert.equal(z.hp,2);
});

test('death during a breach stays dead, rejects stale poses/releases and reports the kill once',()=>{
 reset();let deaths=0;zs.onDeath=()=>deaths++;const z=zs.spawnWindow('walk',{at,yaw:0});pose(z,'vault',.4,[0,.5,0]);zs.hit({z,head:true});assert.equal(z.state,'dead');assert.ok(z.doll,'a fatal breach hit preserves the actual pose in the original ragdoll solver');assert.equal(z.windowControl,null);assert.equal(zs.alive(),0);assert.equal(deaths,1);assert.equal(pose(z),false);assert.equal(zs.releaseWindow(z),false);zs.hit({z,head:true});assert.equal(deaths,1);assert.equal(zs.spawnWindow('walk',{at,yaw:0}).index,1,'a fresh corpse is not recycled immediately');
});

test('release resumes original pursuit at the landing and every reset/place/away clears scripted ownership',()=>{
 reset();const z=zs.spawnWindow('walk',{at,yaw:0});pose(z,'vault',1,[0,0,1]);assert.equal(zs.releaseWindow(z),true);assert.equal(z.windowControl,null);assert.equal(z.state,'chase');assert.deepEqual(z.group.position.toArray(),[0,0,1]);const before=z.group.position.clone();for(let i=0;i<30;i++)zs.update(1/60);assert.ok(z.group.position.distanceTo(before)>.01,'original AI resumes movement');
 zs.away(z);const another=zs.spawnWindow('walk',{at,yaw:0});pose(another);zs.place(another.index,'walk',2,1,Math.PI);assert.equal(another.windowControl,null);assert.equal(another.state,'chase');zs.away(another);assert.equal(another.state,'gone');assert.equal(another.windowControl,null);const third=zs.spawnWindow('walk',{at,yaw:0});pose(third);zs.reset();assert.equal(zs.alive(),0);assert.ok(zs.all.every(z=>!z.windowControl));assert.equal(pose(third),false);assert.equal(zs.spawnWindow('walk',{at:[NaN,0,0],yaw:0}),null);
});
