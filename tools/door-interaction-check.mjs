import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {createDoors} from '../src/doors.js';
import {createNav} from '../src/nav.js';
import {loadContractWorld} from '../src/contract-world.js';
import {createRig} from '../src/rig.js';

function fixture(){
 const scene=new THREE.Scene(),root=new THREE.Group();scene.add(root);const solid=[],ground=[],material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
 const box=(name,size,at,physical=true)=>{const g=new THREE.BoxGeometry(...size);g.translate(...at);const mesh=new THREE.Mesh(g,material);mesh.name=name;root.add(mesh);if(physical)solid.push(mesh);return mesh;};
 ground.push(box('floor',[4,.1,4],[2,-.05,2]));
 for(const [size,at]of [[[.1,2.4,4],[0,1.2,2]],[[.1,2.4,4],[4,1.2,2]],[[4,2.4,.1],[2,1.2,0]],[[4,2.4,.1],[2,1.2,4]],[[1.4,2.4,.18],[.7,1.2,2]],[[1.4,2.4,.18],[3.3,1.2,2]]])box('wall',size,at);
 const leaf=box('door_T1',[1.2,2.12,.045],[2,1.06,2],false),pieces=[];
 for(const side of [-1,1]){const plate=new THREE.BoxGeometry(.055,.19,.012);plate.translate(2.43,1,2+side*.029);pieces.push(plate.toNonIndexed());const handle=new THREE.BoxGeometry(.16,.025,.055);handle.translate(2.38,1.025,2+side*.05);pieces.push(handle.toNonIndexed());}
 const hardware=new THREE.Mesh(mergeGeometries(pieces),material);hardware.geometry.setAttribute('uv1',hardware.geometry.attributes.uv.clone());hardware.name='door_T1_iron';root.add(hardware);
 const world={scene,roots:[root],solid,ground,meta:{doors:[{id:'T1',kind:'swing',at:[2,2],rect:[1.36,2.64,1.88,2.12],tall:2.16,parts:[{name:leaf.name,hinge:[1.4,0,2],open:176},{name:hardware.name,hinge:[1.4,0,2],open:176}],bars:[]}]}};
 const sounds=[],doors=createDoors({world,audio:{at(...args){sounds.push(args);}}});
 doors.nav=createNav({roots:world.roots,solid:world.solid,floor:ground,start:[2,1],low:.2});doors.reset();
 return{world,doors,door:doors.byId.T1,leaf,hardware,sounds};
}
const close=(a,b,tolerance=1e-5)=>assert.ok(Math.abs(a-b)<tolerance,`${a} differs from ${b}`);
function leafDistance(leaf,position){leaf.updateWorldMatrix(true,false);const local=leaf.worldToLocal(position.clone()),bounds=leaf.geometry.boundingBox;return Math.hypot(local.x-THREE.MathUtils.clamp(local.x,bounds.min.x,bounds.max.x),local.z-THREE.MathUtils.clamp(local.z,bounds.min.z,bounds.max.z));}

test('the selected face determines push versus pull without reversing the authored hinge',()=>{
 const f=fixture(),front=f.doors.interactionTarget('T1',[2.3,1.4,1.3]),back=f.doors.interactionTarget('T1',[2.3,1.4,2.7]);assert.equal(front.mode,'pull');assert.equal(back.mode,'push');assert.equal(front.leaf,f.leaf);assert.equal(back.leaf,f.leaf);assert.notEqual(front.handle,back.handle);
 const crossing=f.doors.interactionTarget('T1',[2.3,1.4,2.7],front);assert.equal(crossing.handle,front.handle);assert.ok(crossing.normal.dot(front.normal)>.99);assert.equal(crossing.mode,'pull');
 f.doors.open('T1');f.doors.update(2);close(f.leaf.rotation.y,THREE.MathUtils.degToRad(176));
});
test('pulling stops before sweeping through the player and resumes smoothly after a long obstruction',()=>{
 const f=fixture(),player={pos:new THREE.Vector3(2.2,0,1.35),radius:.32};f.doors.actors=()=>[player];f.doors.open('T1');f.doors.update(2);
 assert.equal(f.door.blocked,true);assert.equal(f.door.blockedBy,player);assert.equal(f.door.passable,false);assert.ok(f.door.k>0&&f.door.k<.5);assert.ok(leafDistance(f.leaf,player.pos)>=.3279);const stopped=f.door.k;
 for(let i=0;i<80;i++)f.doors.update(.1);close(f.door.k,stopped,.0001);assert.ok(leafDistance(f.leaf,player.pos)>=.3279);
 player.pos.z=.1;f.doors.update(.016);assert.equal(f.door.blocked,false);assert.ok(f.door.k>stopped&&f.door.k<stopped+.025,'clearance must resume motion instead of jumping to fully open');f.doors.update(2);assert.equal(f.door.passable,true);close(f.door.k,1);
});
test('pushing away from a body stays free, while a body entering a partly open arc stops its next sweep',()=>{
 const away=fixture(),player={pos:new THREE.Vector3(2.2,0,2.7)};away.doors.actors=[player];away.doors.open('T1');away.doors.update(2);assert.equal(away.door.blocked,false);assert.equal(away.door.passable,true);
 const f=fixture();f.doors.open('T1');f.doors.update(.40);const angle=f.leaf.rotation.y+.42,actor={group:new THREE.Group(),state:'chase'};actor.group.position.set(1.4+Math.cos(angle)*.94,0,2-Math.sin(angle)*.94);assert.ok(leafDistance(f.leaf,actor.group.position)>.328);f.doors.actors=[actor];f.doors.update(2);assert.equal(f.door.blocked,true);assert.ok(leafDistance(f.leaf,actor.group.position)>=.3279);actor.state='dead';f.doors.update(2);assert.equal(f.door.passable,true);
});
test('full-width movement cannot cross a partly open leaf or its thin outer corner and can slide along it',()=>{
 const f=fixture();f.doors.open('T1');f.doors.update(.83);assert.equal(f.door.passable,true);
 const center=f.leaf.localToWorld(new THREE.Vector3(.75,0,0)),normal=new THREE.Vector3(0,0,1).transformDirection(f.leaf.matrixWorld),tangent=new THREE.Vector3(1,0,0).transformDirection(f.leaf.matrixWorld),from=center.clone().addScaledVector(normal,.70),wanted=normal.clone().multiplyScalar(-1.4).addScaledVector(tangent,.22);
 const delta=f.doors.hold(from,wanted.x,wanted.z,.32),at=from.clone().add(new THREE.Vector3(delta[0],0,delta[1]));assert.ok(leafDistance(f.leaf,at)>=.3279);assert.ok(at.clone().sub(center).dot(normal)>.30);assert.ok(at.clone().sub(from).dot(tangent)>.12,'body must still slide along the leaf');
 const corner=f.leaf.localToWorld(new THREE.Vector3(1.2,0,0)).addScaledVector(tangent,.20).addScaledVector(normal,.5),cross=normal.clone().multiplyScalar(-1);const moved=f.doors.hold(corner,cross.x,cross.z,.32),ended=corner.clone().add(new THREE.Vector3(moved[0],0,moved[1]));assert.ok(leafDistance(f.leaf,ended)>=.3279,'capsule shoulder clips the leaf even when its centreline misses');
});
test('actual rig movement and a moving door never put the player inside the leaf',()=>{
 const f=fixture(),camera=new THREE.PerspectiveCamera(),rig=createRig(camera,f.world.solid,{start:[2.2,0,1.3],yaw:180});rig.doorHold=f.doors.hold;f.doors.actors=()=>[rig];rig.keys.add('KeyW');f.doors.open('T1');
 for(let i=0;i<120;i++){rig.update(1/60);f.doors.update(1/60);assert.ok(leafDistance(f.leaf,rig.pos)>=.319,'door/player update order penetrated the physical panel');}
 assert.equal(f.door.blocked,true);rig.keys.clear();rig.keys.add('KeyS');for(let i=0;i<100;i++){rig.update(1/60);f.doors.update(1/60);}rig.keys.clear();f.doors.update(2);assert.equal(f.door.passable,true);assert.equal(f.door.blocked,false);
});

test('physical handle targets choose the near face, depress only levers and follow the hinge',()=>{
 const f=fixture(),before=f.hardware.geometry.attributes.position.array.slice(),uv=f.hardware.geometry.attributes.uv1.array.slice();
 const front=f.doors.interactionTarget('T1',new THREE.Vector3(2,1.3,1)),back=f.doors.interactionTarget(f.door,[2,1.3,3]);
 assert.ok(front.point instanceof THREE.Vector3);assert.ok(front.normal.z<-.99);assert.ok(back.normal.z>.99);assert.ok(front.point.z<back.point.z);close(front.hinge.x,1.4);close(front.hinge.z,2);close(front.push.length(),1);
 let refits=0;f.hardware.geometry.boundsTree={refit(){refits++;}};assert.equal(f.doors.pressHandle(f.door,1),true);const pressed=f.doors.interactionTarget(f.door,[2,1.3,1]);assert.ok(pressed.point.y<front.point.y-.015);
 const after=f.hardware.geometry.attributes.position.array;assert.deepEqual([...after.slice(0,36*3)],[...before.slice(0,36*3)],'backplate must not rotate with the lever');assert.notDeepEqual([...after.slice(36*3,72*3)],[...before.slice(36*3,72*3)]);assert.deepEqual([...f.hardware.geometry.attributes.uv1.array],[...uv]);assert.equal(refits,1);
 f.doors.open('T1',true);const opened=f.doors.interactionTarget('T1',[2,1.3,1]);assert.ok(opened.point.distanceTo(front.point)>1);assert.equal(f.leaf.visible,true);assert.equal(f.hardware.visible,true);
 f.doors.reset();assert.deepEqual([...f.hardware.geometry.attributes.position.array],[...before]);assert.ok(f.doors.interactionTarget('T1',[2,1.3,1]).point.distanceTo(front.point)<1e-5);
});

test('opening keeps player and creature collision shut through latch travel, then leaves a physical swinging leaf',()=>{
 const f=fixture();assert.equal(f.doors.nav.isOpen(2,3),false);assert.equal(f.doors.open('T1'),true);assert.equal(f.door.open,true);assert.equal(f.door.passable,false);assert.ok(f.world.solid.includes(f.door.wall));assert.ok(f.world.solid.includes(f.leaf));assert.equal(f.doors.near(2,2),null);
 f.doors.update(.09);close(f.leaf.rotation.y,0);assert.ok(f.door.handlePress>0);assert.equal(f.doors.nav.isOpen(2,3),false);assert.ok(f.world.solid.includes(f.door.wall));
 let releasedAt=0;for(let i=0;i<100;i++){f.doors.update(.016);assert.equal(f.leaf.visible,true);if(f.door.passable){releasedAt=Math.abs(f.leaf.rotation.y);break;}}
 assert.ok(releasedAt>1.1&&releasedAt<Math.PI/2,'threshold opens only once there is useful clearance');assert.ok(!f.world.solid.includes(f.door.wall));assert.ok(f.world.solid.includes(f.leaf));
 const center=f.leaf.localToWorld(new THREE.Vector3(.6,1.1,0)),normal=new THREE.Vector3(0,0,1).transformDirection(f.leaf.matrixWorld),ray=new THREE.Raycaster(center.clone().addScaledVector(normal,.5),normal.clone().negate(),0,1);assert.ok(ray.intersectObjects(f.world.solid,false).some(h=>h.object===f.leaf),'the moving leaf still stops body/bullet rays');
 f.doors.update(2);assert.equal(f.doors.nav.isOpen(2,3),true);close(f.leaf.rotation.y,THREE.MathUtils.degToRad(176));assert.equal(f.door.handlePress,0);assert.equal(f.doors.open('T1'),false);
 assert.equal(f.sounds.filter(s=>s[0]==='lever').length,1);assert.equal(f.sounds.filter(s=>s[0]==='creak').length,1);
});

test('pre-pressed handles release promptly and reset restores collision and interaction',()=>{
 const f=fixture();f.doors.pressHandle('T1',1);f.doors.open('T1');assert.ok(f.door.latchWait<=.05);f.doors.update(.08);assert.ok(f.leaf.rotation.y>0);assert.equal(f.doors.pressHandle('T1',0),false,'an active open owns handle return');
 f.doors.reset();assert.equal(f.door.open,false);assert.equal(f.door.passable,false);assert.equal(f.door.handlePress,0);assert.equal(f.doors.near(2,1.3),f.door);assert.ok(f.world.solid.includes(f.door.wall));assert.ok(!f.world.solid.includes(f.leaf));assert.equal(f.doors.nav.isOpen(2,3),false);
 f.doors.reset(true);assert.equal(f.door.passable,true);assert.equal(f.doors.nav.isOpen(2,3),true);assert.equal(f.world.solid.filter(m=>m===f.leaf).length,1);f.doors.reset(true);assert.equal(f.world.solid.filter(m=>m===f.leaf).length,1);
});

test('invalid lookups and time inputs leave door state finite',()=>{
 const f=fixture();assert.equal(f.doors.interactionTarget('missing'),null);assert.equal(f.doors.open('missing'),false);assert.equal(f.doors.pressHandle('T1',NaN),false);assert.equal(f.doors.near(2,2,1,()=>false),null);
 f.doors.open('T1');for(const dt of [NaN,Infinity,-1,0])f.doors.update(dt);assert.equal(f.door.t,0);assert.equal(f.door.k,0);f.doors.update(100);assert.equal(f.door.k,1);assert.ok(Number.isFinite(f.leaf.rotation.y));
});

test('all five building entrances and paired van leaves expose usable lever targets on both faces',async()=>{
 for(const map of ['apartment','clinic','office','laundrette','motel']){
  const world=await loadContractWorld(null,map),doors=createDoors({world});
  for(const door of doors.list){const [x,z]=door.at,from=[x-1,1.3,z-1],first=doors.interactionTarget(door,from),second=doors.interactionTarget(door,[x+1,1.3,z+1]);assert.ok(first.point.toArray().every(Number.isFinite));assert.ok(first.point.y>.8&&first.point.y<1.3);assert.ok(Math.hypot(first.point.x-x,first.point.z-z)<.65);assert.ok(first.normal.dot(second.normal)<-.9);
   if(door.id==='VAN'){assert.equal(door.parts.filter(p=>!p.mesh.name.endsWith('_iron')).length,2,'van needs two physical cargo leaves');assert.ok(door.parts.reduce((n,p)=>n+p.handles.length,0)>=2,'cargo-door handles missing');}
   else assert.ok(door.parts.some(p=>p.handles.length===2),'modern lever geometry not recognised');
   doors.pressHandle(door,.8);assert.ok(doors.interactionTarget(door,from).point.y<first.point.y);if(door.id==='VAN'){doors.open(door.id);doors.update(.4);const moving=doors.interactionTarget(door,from);assert.ok(moving.point.distanceTo(first.point)>.04,'van handle does not follow hinged leaf');assert.ok(moving.point.toArray().every(Number.isFinite));}
  }
  doors.reset(true);for(const door of doors.list)assert.equal(door.passable,true);doors.reset();for(const door of doors.list)assert.equal(door.passable,false);
 }
});

test('legacy metadata retains paired leaves, boards, steel doors, powered shutters and immediate reset',()=>{
 const meta=JSON.parse(fs.readFileSync(new URL('../public/scene-night/meta.json',import.meta.url),'utf8')),scene=new THREE.Scene(),solid=[],material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
 for(const d of meta.doors){
  const axis=d.rect[1]-d.rect[0]>d.rect[3]-d.rect[2]?'x':'z',axisIndex=axis==='x'?0:2,span=axis==='x'?d.rect[1]-d.rect[0]:d.rect[3]-d.rect[2],count=d.parts.filter(p=>!p.name.endsWith('_iron')).length;
  for(const p of d.parts){const hardware=p.name.endsWith('_iron'),width=span/count,at=p.hinge?new THREE.Vector3(...p.hinge):new THREE.Vector3(d.at[0],0,d.at[1]);if(p.hinge)at[axis]+=(Math.sign(d.at[axis==='x'?0:1]-p.hinge[axisIndex])||1)*(hardware?width-.16:width/2);at.y=hardware?1.03:(d.tall??2.1)/2;const geometry=new THREE.BoxGeometry(axis==='x'?(hardware?.07:width):.04,hardware?.18:(d.tall??2.1),axis==='z'?(hardware?.07:width):.04);geometry.translate(...at);const mesh=new THREE.Mesh(geometry,material);mesh.name=p.name;scene.add(mesh);}
  for(const name of d.bars??[]){const geometry=new THREE.BoxGeometry(.8,.15,.06);geometry.translate(d.at[0],1.2,d.at[1]);const mesh=new THREE.Mesh(geometry,material);mesh.name=name;scene.add(mesh);}
 }
 const world={scene,solid,meta},doors=createDoors({world});assert.equal(doors.list.length,meta.doors.length);const gates=[];doors.nav={shut(value){gates.push(value);}};doors.reset();
 const paired=doors.byId.D1;assert.equal(paired.parts.filter(p=>p.stands).length,2);assert.equal(doors.byId.D6.steel,true);assert.ok(doors.interactionTarget('D1',[12,1,0]).hinge);
 doors.open('D1');doors.update(.2);assert.equal(paired.k,0);assert.equal(paired.passable,false);assert.equal(paired.bars[0].mesh.visible,true);doors.update(2);assert.equal(paired.passable,true);assert.ok(paired.parts[0].mesh.rotation.y*paired.parts[2].mesh.rotation.y<0);
 const shutter=doors.byId.S1;assert.equal(shutter.power,true);assert.equal(doors.pressHandle(shutter,1),false);doors.open('S1');doors.update(1);assert.equal(shutter.passable,false);assert.ok(solid.includes(shutter.wall));doors.update(2);assert.equal(shutter.passable,true);assert.ok(shutter.parts[0].mesh.position.y>=1.9);
 doors.reset();assert.equal(shutter.power,true);assert.equal(paired.bars[0].mesh.visible,true);assert.equal(paired.bars[0].mesh.position.y,paired.bars[0].at.y);doors.reset(true);for(const door of doors.list){assert.equal(door.passable,true);assert.ok(!solid.includes(door.wall));for(const bar of door.bars)assert.equal(bar.mesh.visible,false);}assert.equal(gates.at(-1).S1,null);
});

test('paired van selection stays on the same handle and face while the player crosses its midpoint',async()=>{
 const world=await loadContractWorld(null,'apartment'),doors=createDoors({world}),door=doors.byId.VAN,at=door.at,chosen=doors.interactionTarget(door,[at[0]-.4,1.4,at[1]-.7]);
 const other=door.parts.find(part=>part.handles.length&&part.hinge.distanceToSquared(chosen.part.hinge)>.1),handle=other.handles[0],opposite=other.mesh.localToWorld(handle.center.clone());opposite.z-=.6;
 const unlocked=doors.interactionTarget(door,opposite),locked=doors.interactionTarget(door,opposite,chosen);assert.notEqual(unlocked.leaf,chosen.leaf);assert.equal(locked.leaf,chosen.leaf);assert.equal(locked.handle,chosen.handle);assert.ok(locked.normal.dot(chosen.normal)>.99);
 doors.open(door);doors.update(.4);const followed=doors.interactionTarget(door,opposite,chosen);assert.equal(followed.leaf,chosen.leaf);assert.equal(followed.handle,chosen.handle);assert.equal(followed.mode,chosen.mode);assert.ok(followed.point.distanceTo(chosen.point)>.04);
});
test('motel infected spawn clears the full C1 swing without moving the objective anchor',async()=>{
 const world=await loadContractWorld(null,'motel'),doors=createDoors({world}),objective=world.meta.contractSpots.office,spawn=world.meta.contractSpawnSpots.office;
 assert.deepEqual(objective,[2.2,3.7]);assert.deepEqual(spawn,[2.2,3.3]);doors.actors=[{pos:new THREE.Vector3(spawn[0],0,spawn[1])}];doors.open('C1');doors.update(3);assert.equal(doors.byId.C1.blocked,false);assert.equal(doors.byId.C1.passable,true);
});

test('both real entrance axes remain traversable across the opening after pulling and stepping back',async()=>{
 for(const map of ['apartment','office']){
  const world=await loadContractWorld(null,map),things=createNav({roots:world.roots,bounds:world.solid,leave:world.solid,floor:world.ground,start:[world.meta.start[0],world.meta.start[2]],low:.2}),doors=createDoors({world}),arrival=world.meta.arrival,axis=arrival.axis,across=axis==='x'?'z':'x',entry=new THREE.Vector3(...arrival.doorAt);
  const start=(distance,side=0)=>{const p=entry.clone();p[axis]-=distance;p[across]+=side;return p.toArray();};
  const make=at=>{const rig=createRig(new THREE.PerspectiveCamera(),world.solid,{start:at,yaw:axis==='x'?-90:180,things});rig.doorHold=doors.hold;doors.actors=()=>[rig];return rig;};
  const walk=(rig,seconds,key)=>{rig.keys.clear();if(key)rig.keys.add(key);for(let i=0;i<Math.round(seconds*60);i++){rig.update(1/60);doors.update(1/60);assert.ok(leafDistance(doors.byId.ENTRY.parts[0].mesh,rig.pos)>=.319,'moving capsule overlaps ENTRY');}};
  // Apartment browser repro is [6.45,0,-1.93]. Test the rotated office too,
  // then sample both shoulders and the centre of the usable doorway.
  for(const side of [-.4,-.25,0,.25]){doors.reset();doors.open('ENTRY',true);const rig=make(start(1.93,side));walk(rig,3,'KeyW');assert.ok(rig.pos[axis]>entry[axis]+.5,`${map} doorway trapped offset ${side} at ${rig.pos.toArray()}`);assert.ok(rig.pos[across]>entry[across]-.30,'capsule slides around the hinge instead of cutting through it');}
  doors.reset();const pull=make(start(.6));doors.open('ENTRY');walk(pull,1);assert.equal(doors.byId.ENTRY.blocked,true);walk(pull,1,'KeyW');walk(pull,1,'KeyS');walk(pull,.5);assert.equal(doors.byId.ENTRY.passable,true);walk(pull,3,'KeyW');assert.ok(pull.pos[axis]>entry[axis]+.5,`${map} pull/back/forward sequence cannot enter at ${pull.pos.toArray()}`);
 }
});
