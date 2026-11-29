import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createContractAcoustics} from '../src/contract-acoustics.js';
import {loadContractWorld} from '../src/contract-world.js';
import {createDoors} from '../src/doors.js';

const finite=result=>{for(const key of ['distance','cutoff','gain','barriers'])assert.ok(Number.isFinite(result[key]),`${key} must stay finite`);assert.ok(result.cutoff>=250&&result.cutoff<=18000);assert.ok(result.gain>=0&&result.gain<=1);};
const maps=new Map();
async function mapFixture(id){
 if(maps.has(id))return maps.get(id);
 const world=await loadContractWorld(null,id),doors=createDoors({world}),arrival=world.meta.arrival,axis=arrival.axis,side=axis==='x'?'z':'x',at=new THREE.Vector3(...arrival.doorAt),rig={pos:at.clone(),height:1.42,yaw:axis==='x'?-Math.PI/2:Math.PI};rig.pos[axis]-=.8;
 const camera=new THREE.PerspectiveCamera(70,16/9),acoustics=createContractAcoustics({world,doors,rig,camera}),source=at.clone();source[axis]+=.8;source.y=1.42;
 const fixture={world,doors,arrival,axis,side,at,rig,camera,acoustics,source};maps.set(id,fixture);return fixture;
}

for(const id of ['apartment','clinic','office','laundrette','motel'])test(id+' actual entrance muffles closed, clears progressively, and traces both faces without changing physics',async()=>{
 const f=await mapFixture(id),{world,doors,rig,source,acoustics}=f;doors.reset();const solid=world.solid,pose=source.clone(),start=rig.pos.clone(),count=solid.length;let navChanges=0;doors.nav={shut(){navChanges++;}};
 const closed=acoustics.trace(source);finite(closed);assert.equal(closed.occluded,true);assert.equal(closed.visible,false);assert.ok(closed.cutoff>=450&&closed.cutoff<=900);assert.ok(closed.gain<.3);assert.deepEqual(closed.doorIds,['ENTRY']);assert.equal(closed.barriers,1,'door panel and invisible body gate must not count twice');assert.equal(world.solid,solid);assert.equal(solid.length,count);assert.equal(doors.byId.ENTRY.k,0);assert.equal(doors.byId.ENTRY.open,false);assert.equal(navChanges,0);assert.ok(source.equals(pose)&&rig.pos.equals(start));
 doors.open('ENTRY');doors.update(.40);const partial=acoustics.trace(source);finite(partial);assert.ok(partial.cutoff>closed.cutoff);assert.ok(partial.gain>closed.gain);doors.update(2);const opened=acoustics.trace(source);finite(opened);assert.equal(opened.occluded,false);assert.equal(opened.visible,true);assert.equal(opened.barriers,0);assert.deepEqual(opened.doorIds,[]);assert.ok(opened.cutoff>partial.cutoff&&opened.gain>partial.gain);
 const outside=rig.pos.clone();outside.y=1.42;rig.pos.copy(source).setY(0);rig.yaw+=Math.PI;doors.reset();const reverse=acoustics.trace(outside);assert.equal(reverse.occluded,true);assert.deepEqual(reverse.doorIds,['ENTRY']);doors.open('ENTRY',true);assert.equal(acoustics.trace(outside).visible,true);
 rig.pos.copy(start);rig.yaw=f.axis==='x'?-Math.PI/2:Math.PI;doors.nav=null;
});

test('real walls differ from direct paths and yaw visibility on both building axes',async()=>{
 for(const id of ['apartment','office']){
  const f=await mapFixture(id),{rig,at,axis,side,acoustics}=f;rig.pos.copy(at);rig.pos[axis]-=.8;rig.pos[side]+=1.3;rig.yaw=axis==='x'?-Math.PI/2:Math.PI;
  const through=rig.pos.clone();through[axis]=at[axis]+.8;through.y=1.42;const blocked=acoustics.trace(through);assert.equal(blocked.occluded,true);assert.ok(blocked.barriers>=1);assert.equal(blocked.visible,false);assert.ok(blocked.cutoff<=900&&blocked.gain<.4);
  rig.pos.copy(at);rig.pos[axis]-=.8;const direct=at.clone();direct[axis]-=.3;direct.y=1.42;const clear=acoustics.trace(direct);assert.equal(clear.occluded,false);assert.equal(clear.visible,true);assert.equal(clear.gain,1);rig.yaw+=Math.PI;const behind=acoustics.trace(direct);assert.equal(behind.occluded,false);assert.equal(behind.visible,false);
 }
});

test('van enclosure suppresses outside sources, relaxes after cargo doors open, and leaves nearby cabin sounds intact',async()=>{
 for(const id of ['apartment','office']){
  const f=await mapFixture(id),{rig,doors,world,acoustics}=f,van=world.meta.arrival.van;doors.reset();rig.pos.fromArray(van.spawn);rig.yaw=van.axis==='x'?-Math.PI/2:Math.PI;
  const outside=new THREE.Vector3(...van.outside);outside.y=1.42;const regular=acoustics.trace(outside),inside=acoustics.trace(outside,{inVan:true});assert.ok(inside.gain<regular.gain);assert.ok(inside.cutoff<=regular.cutoff);assert.ok(inside.doorIds.includes('VAN'));doors.open('VAN',true);const open=acoustics.trace(outside,{inVan:true});assert.ok(open.gain>inside.gain);assert.ok(open.cutoff>inside.cutoff);assert.equal(open.visible,true);
  const local=rig.pos.clone().add(new THREE.Vector3(0,.8,.10));const normal=acoustics.trace(local),cabin=acoustics.trace(local,{inVan:true});assert.equal(cabin.gain,normal.gain);assert.equal(cabin.cutoff,normal.cutoff);
 }
});

test('overhead concrete remains filtered and a source on its own floor or small mount does not self-occlude',()=>{
 const world={scene:new THREE.Scene(),solid:[],ground:[]},rig={pos:new THREE.Vector3(),height:1.42,yaw:0},a=createContractAcoustics({world,rig});
 const floor=new THREE.Mesh(new THREE.BoxGeometry(8,.1,8),new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));floor.position.y=-.05;floor.updateMatrixWorld(true);world.solid.push(floor);world.ground.push(floor);
 const foot=a.trace([0,0,-2]);assert.equal(foot.occluded,false);assert.equal(foot.barriers,0);
 const mount=new THREE.Mesh(new THREE.BoxGeometry(.1,.1,.1),new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));mount.position.set(0,1.42,-2);mount.updateMatrixWorld(true);world.solid.push(mount);assert.equal(a.trace([0,1.42,-2]).occluded,false);
 const overhead=a.trace([0,3.2,-1],{overhead:true});finite(overhead);assert.equal(overhead.occluded,true);assert.equal(overhead.visible,false);assert.ok(overhead.cutoff<=800&&overhead.gain<.3);
});

test('separate walls add attenuation while duplicate triangles and slab faces count once',()=>{
 const world={solid:[]},rig={pos:new THREE.Vector3(),height:1.42,yaw:0},a=createContractAcoustics({world,rig});
 const wall=z=>{const mesh=new THREE.Mesh(new THREE.BoxGeometry(4,3,.18),new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));mesh.position.set(0,1.5,z);mesh.updateMatrixWorld(true);world.solid.push(mesh);return mesh;};
 wall(-1);const one=a.trace([0,1.42,-5]);assert.equal(one.barriers,1);wall(-3);const two=a.trace([0,1.42,-5]);assert.equal(two.barriers,2);assert.ok(two.gain<one.gain);assert.ok(two.cutoff<one.cutoff);const concrete=a.trace([0,3,-5],{overhead:true});assert.ok(concrete.cutoff<=550);
});

test('empty/minimal fixtures, camera fallback, invalid positions and distant sources are finite',()=>{
 const a=createContractAcoustics();for(const position of [undefined,null,[NaN,1,2],[Infinity,1,2],{},[0,1.42,-2],new THREE.Vector3(1,2,3)])finite(a.trace(position));assert.equal(a.trace([0,1.42,-30]).visible,false);
 const camera=new THREE.PerspectiveCamera(70,1);camera.position.set(3,2,1);camera.rotation.y=Math.PI;camera.updateMatrixWorld(true);const b=createContractAcoustics({camera,world:{solid:[null,{}]}}),result=b.trace([3,2,3]);assert.equal(result.distance,2);assert.equal(result.visible,true);assert.equal(result.occluded,false);
});
