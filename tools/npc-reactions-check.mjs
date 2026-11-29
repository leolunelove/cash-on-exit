import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createNPCReactions} from '../src/npc-reactions.js';
import {createHumanCharacter} from '../src/human-characters.js';
import {KillHouseMatch} from '../src/killhouse-rules.js';
import {canStand} from '../src/paintball-rules.js';
import {loadHumanFixtures} from './human-fixture.mjs';

await loadHumanFixtures();
function fixture({wall,nav=true}={}){
 const person={root:new THREE.Group(),active:true,dead:false,appearance:'tenant',conversation:{active:false}},art={people:[person]},rig={pos:new THREE.Vector3(0,0,-1.6),height:1.42},world={solid:[]};
 if(wall){const mesh=new THREE.Mesh(new THREE.BoxGeometry(...wall.size),new THREE.MeshBasicMaterial());mesh.position.fromArray(wall.at);mesh.updateMatrixWorld(true);world.solid.push(mesh);}
 const floor=nav?{steps:0,isOpen:(x,z)=>Math.abs(x)<3&&z>-3&&z<.95,step(pos,dx,dz){this.steps++;pos.x=Math.max(-2.9,Math.min(2.9,pos.x+dx));pos.z=Math.max(-2.9,Math.min(.90,pos.z+dz));}}:undefined;
 return {person,art,rig,world,nav:floor,reactions:createNPCReactions({art,world,rig,nav:floor})};
}
const advance=(f,seconds,options)=>{for(let i=0;i<seconds*60;i++)f.reactions.update(1/60,options);};

test('drawn weapon causes a bounded backward retreat, then a gradual calm return without altering HP or escort intent',()=>{
 const f=fixture();f.person.hp=73;advance(f,1,{weaponDrawn:false});assert.equal(f.person.root.position.length(),0);
 advance(f,1.3,{weaponDrawn:true});assert.ok(f.person.root.position.z>.65);assert.ok(f.person.root.position.z<.96);assert.ok(f.person.retreating&&f.person.backwards);assert.ok(f.person.fear>.9);assert.ok(f.nav.steps>0);assert.equal(f.person.hp,73);
 advance(f,8,{weaponDrawn:false});assert.ok(f.person.root.position.length()<.09);assert.ok(f.person.fear<.01);assert.equal(f.person.retreating,false);
 f.person.following=true;advance(f,1,{weaponDrawn:true});assert.equal(f.person.following,true,'reaction must not cancel the escort objective');f.reactions.reset();assert.equal(f.person.fear,0);assert.equal(f.person.gazeTarget,null);
});
test('walls hide a drawn weapon; the real closed-door surface stops retreat even outside the nav flood',()=>{
 const hidden=fixture({wall:{size:[3,2,.1],at:[0,1,-.8]}});advance(hidden,2,{weaponDrawn:true});assert.equal(hidden.person.fear,0);assert.equal(hidden.person.root.position.length(),0);
 const blocked=fixture({nav:false,wall:{size:[8,2,.12],at:[0,1,.48]}});advance(blocked,3,{weaponDrawn:true});assert.ok(blocked.person.fear>.9);assert.ok(blocked.person.root.position.z<.23,'shoulders must not pass through a shut door');assert.ok(blocked.person.root.position.distanceTo(new THREE.Vector3())<1.31);
});
test('an escort can follow a player covering the route, but recoils from a gun pointed at them',()=>{
 const f=fixture({nav:false});f.person.following=true;f.person.root.position.set(3.8,0,-.1);f.rig.pos.set(1.3,0,-.1);f.rig.yaw=0;advance(f,1,{weaponDrawn:true});assert.equal(f.person.retreating,false);assert.equal(f.person.fear,0);
 f.rig.yaw=-Math.PI/2;f.person.root.rotation.y=Math.PI/2;advance(f,1,{weaponDrawn:true});assert.equal(f.person.retreating,true);assert.ok(f.person.fear>.9);assert.ok(f.person.root.position.x>3.8);assert.equal(f.person.following,true);
});
test('retreat avoids other people, ignores hostiles/dead actors, and conversation gaze tracks without a weapon',()=>{
 const f=fixture({nav:false});const other={root:new THREE.Group(),active:true,dead:false,appearance:'tenant',conversation:{active:false}};other.root.position.z=.72;f.art.people.push(other);other.hostile=true;
 advance(f,1.5,{weaponDrawn:true});assert.ok(f.person.root.position.distanceTo(other.root.position)>=.485);assert.equal(other.root.position.z,.72);assert.equal(other.fear,0);
 f.person.dead=true;const stopped=f.person.root.position.clone();advance(f,1,{weaponDrawn:true});assert.ok(f.person.root.position.equals(stopped));
 const talking=fixture();talking.person.conversation.active=true;talking.rig.pos.x=.8;advance(talking,1,{weaponDrawn:false});assert.ok(talking.person.gazeTarget.equals(new THREE.Vector3(.8,1.42,-1.6)));assert.ok(talking.person.root.rotation.y<-.1);assert.equal(talking.person.fear,0);assert.equal(talking.person.root.position.length(),0);
});
test('the actual face aims at a world-space listener and left/right hits produce opposing connected skeletal flinches',()=>{
 const actor=createHumanCharacter({role:'debtor',id:'reaction-test'});actor.root.position.set(3,0,-2);actor.root.rotation.y=.4;actor.root.updateMatrixWorld(true);
 const target=actor.root.localToWorld(new THREE.Vector3(.7,1.65,-2));for(let i=0;i<150;i++)actor.update({talking:true,lookAt:target},1/60);
 const face=actor.anchors.head,at=face.getWorldPosition(new THREE.Vector3()),direction=new THREE.Vector3(0,0,-1).applyQuaternion(face.getWorldQuaternion(new THREE.Quaternion()));assert.ok(direction.angleTo(target.clone().sub(at).normalize())<.085,'face must actually look at listener, not only change debug yaw');
 const baseRoot=actor.root.position.clone();actor.update({hit:1,hitDirection:new THREE.Vector3(1,0,0)},0);const right=actor.bones.spine_03.getWorldQuaternion(new THREE.Quaternion());actor.update({hit:1,hitDirection:new THREE.Vector3(-1,0,0)},0);const left=actor.bones.spine_03.getWorldQuaternion(new THREE.Quaternion());assert.ok(right.angleTo(left)>.3);assert.ok(actor.root.position.equals(baseRoot));
 const stable=actor.bones.spine_03.quaternion.clone();for(let i=0;i<100;i++)actor.update({hit:1,hitDirection:new THREE.Vector3(-1,0,0)},0);assert.ok(stable.clone().normalize().angleTo(actor.bones.spine_03.quaternion.clone().normalize())<1e-6);actor.dispose();
});
function matchFixture(){
 const events=[],match=new KillHouseMatch({event:e=>events.push(e),random:()=>.5});match.start();match.layout={width:12,depth:12,cover:[],bounds:[],spawns:[[-4,0],[4,0]]};match.route=()=>[];match.countdown=0;match.wave=1;match.pending=1;match.spawnTimer=99;match.player.x=0;match.player.z=0;
 const actor=match.actors[1];Object.assign(actor,{active:true,x:0,z:-1.1,hp:100,blow:0,plan:1,path:[],vx:0,vz:0,stagger:0});return {match,actor,events};
}
test('Kill House hits interrupt a pending melee, preserve damage/statistics, then restore chase and attacks',()=>{
 const {match,actor,events}=matchFixture();match.tag(actor,match.player,10,false);assert.equal(actor.hp,90);assert.equal(match.stats.hits,1);assert.ok(actor.stagger>.3);const z=actor.z;
 for(let i=0;i<18;i++)match.update(1/60);assert.equal(match.player.hp,100);assert.equal(events.filter(e=>e.type==='melee').length,0);assert.ok(actor.z<z,'impact should knock the actor away from the shooter');
 for(let i=0;i<100;i++)match.update(1/60);assert.equal(actor.stagger,0);assert.ok(events.some(e=>e.type==='melee'));assert.ok(match.player.hp<100);assert.equal(match.stats.hits,1);
});
test('Kill House recoil uses arena collision and pooled spawn clears a previous stagger',()=>{
 const {match,actor}=matchFixture();match.layout.cover=[{x:0,z:-1.65,w:2,d:.2}];actor.z=-1.14;match.tag(actor,match.player,5,true);for(let i=0;i<20;i++)match.update(1/60);assert.ok(canStand(actor.x,actor.z,.4,match.layout));assert.ok(actor.z>=-1.15);
 match.spawnMob(actor);assert.equal(actor.stagger,0);assert.equal(actor.hitDirection,null);assert.equal(actor.active,true);
});
