import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {loadContractWorld} from '../src/contract-world.js';
import {getContractArrival} from '../src/contract-arrival-scene.js';
import {createDoors} from '../src/doors.js';
import {createNav} from '../src/nav.js';
import {createRig} from '../src/rig.js';

const SITES={
 apartment:{start:[6.85,0,1.1],doors:7},
 clinic:{start:[6.6,0,1.2],doors:9},
 office:{start:[1.2,0,5.95],doors:8},
};
const point=at=>[at[0],at[2]];
const inside=(b,at)=>at[0]>=b[0]&&at[0]<=b[1]&&at[2]>=b[2]&&at[2]<=b[3];
const ray=new THREE.Raycaster();
function cast(world,from,to,meshes=world.solid){const vector=new THREE.Vector3(...to).sub(new THREE.Vector3(...from));ray.set(new THREE.Vector3(...from),vector.clone().normalize());ray.far=vector.length();return ray.intersectObjects(meshes,false);}
function walkRoute(world,nav,from,to){
 const route=nav.route(...point(from),...point(to));assert.ok(route.length,'no connected walking route');let previous=from;
 for(const next of route){const end=[next[0],1.2,next[1]],begin=[previous[0],1.2,previous[2]];assert.equal(cast(world,begin,end).length,0,'walking route crosses physical shell');for(let t=0;t<=1;t+=.1){const x=previous[0]+(next[0]-previous[0])*t,z=previous[2]+(next[1]-previous[2])*t;const floor=cast(world,[x,.4,z],[x,-.3,z],world.ground)[0];assert.ok(floor,'route leaves real floor');assert.ok(Math.abs(floor.point.y)<.035,'route has an unexpected step');}previous=[next[0],0,next[1]];}
 return route;
}

for(const [id,original]of Object.entries(SITES))test(id+' arrival is a physically gated, walkable approach with usable contact and kit space',async()=>{
 const world=await loadContractWorld(null,id),a=world.meta.arrival;
 assert.equal(a.doorId,'ENTRY');assert.equal(a.outdoors,true);assert.equal(a.openSky,true);assert.equal(cast(world,[a.spawn[0],1.4,a.spawn[2]],[a.spawn[0],12,a.spawn[2]]).length,0,'arrival spawn must have actual open sky');assert.deepEqual(world.meta.start,original.start,'original objective/extraction start changed');assert.equal(a.yaw,original.start[0]>2?180:-90);
 assert.ok(a.siteLabel.length>15);assert.equal(a.benchTop,1.0);assert.equal(a.fixtureCount,4);
 for(const key of ['spawn','contactAt','gearAt','exitAt'])assert.ok(inside(a.bounds,a[key]),key+' falls outside arrival floor');
 for(const [room,space]of Object.entries(world.meta.spaces)){if(room==='arrival')continue;assert.ok(!inside(space.box,a.spawn),'arrival became an interior ambush room');}
 assert.deepEqual(world.meta.spaces.arrival.box,a.bounds);assert.ok(!Object.hasOwn(world.meta.contractRooms,'arrival'));
 const planned=getContractArrival(id);planned.spawn[0]+=100;assert.notDeepEqual(getContractArrival(id).spawn,planned.spawn,'arrival metadata leaked mutable shared state');
 const doors=createDoors({world}),entry=doors.byId.ENTRY;assert.ok(entry);assert.equal(entry.cost,0);assert.equal(entry.parts.length,2);assert.equal(entry.kind,'swing');
 assert.deepEqual(doors.list.filter(d=>d.id!=='ENTRY'&&d.id!=='VAN').map(d=>d.id),Array.from({length:original.doors},(_,i)=>'C'+(i+1)),'interior door IDs changed');
 const nav=createNav({roots:world.roots,solid:world.solid,floor:world.ground,start:point(a.spawn),low:.2});doors.nav=nav;doors.reset(false);
 assert.ok(nav.isOpen(...point(a.spawn)));assert.ok(nav.room(...point(a.spawn))>.5);assert.equal(nav.isOpen(...point(world.meta.start)),false,'closed entrance leaks into the building');
 walkRoute(world,nav,a.spawn,a.contactAt);
 assert.ok(inside(a.van.bounds,a.gearAt),'gear is outside the van');
 assert.equal(cast(world,[a.spawn[0],1.2,a.spawn[2]],[world.meta.start[0],1.2,world.meta.start[2]])[0]?.object,entry.wall,'closed ENTRY does not physically block the approach');
 // Exercise the actual player capsule/raycast movement, not just nav graph data.
 const camera=new THREE.PerspectiveCamera(),rig=createRig(camera,world.solid,{start:a.spawn,yaw:a.yaw});rig.doorHold=doors.hold;doors.actors=()=>[rig];rig.keys.add('KeyW');
 for(let i=0;i<240;i++)rig.update(1/60);
 assert.ok(id==='office'?rig.pos.x<-.3:rig.pos.z<-.3,'player crossed the shut entrance');assert.ok(Math.abs(rig.pos.y)<.035);
 doors.open('ENTRY',true);assert.ok(nav.isOpen(...point(world.meta.start)),'opening ENTRY leaves the building disconnected');
 walkRoute(world,nav,a.spawn,world.meta.start);walkRoute(world,nav,world.meta.start,a.exitAt);
 for(let i=0;i<65;i++)rig.update(1/60);
 assert.ok(id==='office'?rig.pos.x>.6:rig.pos.z>.6,'player cannot walk through the opened entrance');assert.ok(Math.abs(rig.pos.y)<.035);
 const fixtures=world.materials.arrival_masonry.shell.uniforms,positions=fixtures.uFixturePos.value.slice(0,fixtures.uFixtureCount.value);
 assert.equal(positions.filter(p=>inside(a.bounds,p.toArray())&&(id==='office'?p.x<0:p.z<0)).length,4,'arrival practical light uniforms are missing');assert.ok(fixtures.uEmission.value>0&&fixtures.uEmission.value<.002,'arrival fill is absent or overbright');
 let renderMeshes=0,vertices=0;world.scene.traverse(m=>{if(!m.isMesh||m.material.visible===false)return;renderMeshes++;vertices+=m.geometry.attributes.position.count;});assert.ok(renderMeshes<100);assert.ok(vertices<500000);
});

for(const id of ['apartment','clinic','office','laundrette','motel'])test(id+' starts inside a physical service van with independently usable rear doors',async()=>{
 const world=await loadContractWorld(null,id),a=world.meta.arrival,v=a.van,doors=createDoors({world}),door=doors.byId.VAN;
 assert.ok(door);assert.ok(v.spawn[1]>.1);assert.ok(inside(a.bounds,v.spawn));
 assert.deepEqual(a.gearStandAt,v.spawn);assert.equal(a.gearAt[1],1);assert.equal(a.gearYaw,id==='office'?Math.PI/2:0);
 const reach=Math.hypot(a.gearAt[0]-v.spawn[0],a.gearAt[2]-v.spawn[2]);assert.ok(reach<.92&&reach>.7,'case is not comfortably within reach');
 const forward=new THREE.Vector3(-Math.sin(THREE.MathUtils.degToRad(v.spawnYaw)),0,-Math.cos(THREE.MathUtils.degToRad(v.spawnYaw))),toward=new THREE.Vector3(a.gearAt[0]-v.spawn[0],0,a.gearAt[2]-v.spawn[2]).normalize();
 assert.ok(forward.dot(toward)>.9999,'initial view does not face the case');assert.ok(v.spawnPitch< -15&&v.spawnPitch> -40);
 assert.equal(cast(world,[v.spawn[0],v.spawn[1]+1.42,v.spawn[2]],[a.gearAt[0],a.gearAt[1]+.14,a.gearAt[2]]).length,0,'case is occluded from the preparation position');
 const support=cast(world,[a.gearAt[0],1.04,a.gearAt[2]],[a.gearAt[0],.9,a.gearAt[2]])[0];assert.ok(support,'case has no physical supporting bench');assert.ok(Math.abs(support.point.y-a.gearAt[1])<.006);
 const deck=cast(world,[v.spawn[0],.3,v.spawn[2]],[v.spawn[0],-.1,v.spawn[2]],world.ground)[0];assert.ok(deck&&Math.abs(deck.point.y-.14)<.005);

 assert.ok(cast(world,[v.spawn[0],1.6,v.spawn[2]],[v.spawn[0],3,v.spawn[2]]).length,'cargo bay needs a real roof');
 assert.equal(cast(world,[v.spawn[0],1.2,v.spawn[2]],[v.outside[0],1.2,v.outside[2]])[0]?.object,door.wall,'rear doors must physically enclose the starting bay');
 const things=createNav({roots:world.roots,bounds:world.solid,leave:world.solid,floor:world.ground,start:point(world.meta.start),low:.2});
 const rig=createRig(new THREE.PerspectiveCamera(),world.solid,{start:v.spawn,yaw:v.yaw,things});rig.doorHold=doors.hold;doors.actors=()=>[rig];rig.keys.add('KeyW');for(let i=0;i<80;i++)rig.update(1/60);
 assert.ok(v.axis==='x'?rig.pos.x<v.rear[0]-.25:rig.pos.z<v.rear[2]-.25,'closed van permits walking through');
 const handle=doors.interactionTarget(door,rig.pos);assert.ok(Math.hypot(handle.point.x-rig.pos.x,handle.point.z-rig.pos.z)<.92,'rear handle is beyond reach');
 doors.open('VAN');for(let i=0;i<100;i++)doors.update(1/60);assert.equal(door.passable,true);
 for(let i=0;i<90;i++)rig.update(1/60);assert.ok(v.axis==='x'?rig.pos.x>v.rear[0]+.6:rig.pos.z>v.rear[2]+.6,'cannot step out of van');assert.ok(Math.abs(rig.pos.y)<.04,'step must reach exterior floor');
 assert.equal(doors.byId.ENTRY.open,false,'van exit also opened building');
 const approachNav=createNav({roots:world.roots,solid:world.solid,floor:world.ground,start:point(v.outside),low:.2});doors.nav=approachNav;
 walkRoute(world,approachNav,v.outside,a.contactAt);
 doors.open('ENTRY',true);walkRoute(world,approachNav,a.contactAt,world.meta.start);

});
