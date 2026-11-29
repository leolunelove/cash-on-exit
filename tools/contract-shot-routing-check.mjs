import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {loadHumanFixtures} from './human-fixture.mjs';
import {createContractAssets} from '../src/contract-assets.js';
import {createContractInfected} from '../src/contract-infected.js';

// Only 2D impact texture painting is replaced. The production shot dispatcher,
// real animated human triangles, material objects and hit handlers all run.
const context=new Proxy({createRadialGradient:()=>({addColorStop(){}})}, {get:(object,key)=>object[key]??(()=>{})});
globalThis.document={createElement:()=>({width:128,height:128,getContext:()=>context})};
globalThis.Image=class {set src(value){this.url=value;}};
const {createShots}=await import('../src/shots.js');
await loadHumanFixtures();

function fixture(){
 const world={scene:new THREE.Scene(),solid:[],flash:{uTorchCol:{value:new THREE.Vector3()}}},rig={pos:new THREE.Vector3(),vel:new THREE.Vector3(),groundAt:()=>0};
 const art=createContractAssets({world,vm:{},rig}),group=new THREE.Group(),head=new THREE.Bone();head.position.y=2.12;group.add(head);group.position.set(0,0,-2);world.scene.add(group);
 const actor={index:0,who:'pale',state:'attack',hp:3,speed:1,group,head,next:0,lunge:1};let deaths=0,infectedHits=0,personHits=0;
 const zombies={all:[actor],heard(){},hit(hit){infectedHits++;actor.hp-=hit.head?3:1;if(actor.hp<=0){actor.state='dead';deaths++;}}};
 const adapter=createContractInfected({art,zombies,rig});adapter.reset();art.update(.016);
 const shots=createShots({world,rig,shells:world.solid,materials:new Set(),radiance:()=>new THREE.Vector3(.01,.01,.01)});shots.zombies=zombies;shots.contracts={strike:art.strike,hit(hit){personHits++;return art.hit(hit);}};
 const origin=new THREE.Vector3(0,1.42,0),right=new THREE.Vector3(1,0,0),up=new THREE.Vector3(0,1,0);
 const fire=target=>shots.fire(origin,target.clone().sub(origin).normalize(),right,up,rig.vel);
 const torso=()=>adapter.skins.get(0).visual.bones.spine_03.getWorldPosition(new THREE.Vector3());
 return {world,rig,art,actor,zombies,adapter,shots,fire,torso,get deaths(){return deaths;},get infectedHits(){return infectedHits;},get personHits(){return personHits;}};
}
test('production shots.fire dispatches render-only human infected to authoritative HP, stagger and death',()=>{
 const f=fixture(),point=f.torso();assert.ok(point.y>1.05&&point.y<1.4);
 f.fire(point);assert.equal(f.actor.hp,2);assert.equal(f.actor.state,'hit');assert.ok(f.actor.contractStagger>.3);assert.equal(f.infectedHits,1);assert.equal(f.personHits,0,'visible skin metadata must not route infected damage to the civilian handler');assert.equal(f.shots.lastBody.who,'pale');assert.equal(f.shots.lastBody.killed,false);
 f.fire(f.torso());assert.equal(f.actor.hp,1);f.fire(f.torso());assert.equal(f.actor.state,'dead');assert.equal(f.deaths,1);assert.equal(f.infectedHits,3);assert.equal(f.personHits,0);assert.equal(f.shots.lastBody.killed,true);
 f.fire(point);assert.equal(f.deaths,1);assert.equal(f.infectedHits,3,'corpse cannot be killed or counted twice');f.adapter.dispose();f.art.reset();
});
test('original alien head can miss the visible adult while the real human torso aim point hits',()=>{
 const f=fixture();f.fire(f.actor.head.getWorldPosition(new THREE.Vector3()));assert.equal(f.actor.hp,3);assert.equal(f.shots.lastBody,null);
 f.fire(f.torso());assert.equal(f.actor.hp,2);assert.equal(f.shots.lastBody.who,'pale');f.adapter.dispose();f.art.reset();
});
test('production routing still respects a foreground civilian and physical wall occlusion',()=>{
 const f=fixture(),civilian=f.art.addPerson({id:'tenant',appearance:'tenant',at:[0,0,-1]});f.art.update(.016);f.fire(f.torso());assert.equal(civilian.hp,50);assert.equal(f.actor.hp,3);assert.equal(f.personHits,1);assert.equal(f.infectedHits,0);assert.equal(f.shots.lastBody.id,'tenant');
 f.art.remove(civilian.id);const wall=new THREE.Mesh(new THREE.BoxGeometry(3,2,.1),new THREE.MeshBasicMaterial());wall.position.set(0,1,-1);wall.updateMatrixWorld(true);f.world.solid.push(wall);f.fire(f.torso());assert.equal(f.actor.hp,3);assert.equal(f.infectedHits,0);assert.equal(f.shots.lastBody,null);assert.ok(f.shots.lastHit);f.adapter.dispose();f.art.reset();
});
