import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {loadClassicWorld,CLASSIC_MAP,CLASSIC_PLAN} from '../src/classic-world.js';
import {createDoors} from '../src/doors.js';
import {createCrates} from '../src/crates.js';
import {createNav} from '../src/nav.js';

async function build({signs=false}={}){
 const original=globalThis.document;
 if(signs)globalThis.document={createElement(){return {width:1,height:1,getContext(){return {fillRect(){},fillText(){}};}};}};
 try{const world=await loadClassicWorld(null);world.scene.updateMatrixWorld(true);return world;}
 finally{if(original===undefined)delete globalThis.document;else globalThis.document=original;}
}
async function navigation(){
 const world=await build(),doors=createDoors({world}),nav=createNav({roots:world.roots,solid:world.solid,floor:world.ground,start:[world.meta.start[0],world.meta.start[2]],low:.2});
 doors.nav=nav;doors.reset(false);return {world,doors,nav};
}
function visible(world,a,b){
 const from=new THREE.Vector3(...a),to=new THREE.Vector3(...b),dir=to.clone().sub(from),distance=dir.length();
 return new THREE.Raycaster(from,dir.normalize(),0,Math.max(0,distance-.08)).intersectObjects(world.solid,false).length===0;
}
function usePoint(world,nav,at,reach=1.75){
 for(let radius=.45;radius<=reach;radius+=.1)for(let i=0;i<48;i++){
  const angle=i*Math.PI/24,x=at[0]+Math.cos(angle)*radius,z=at[2]+Math.sin(angle)*radius;
  if(nav.isOpen(x,z)&&nav.room(x,z)>=.32&&visible(world,[x,1.25,z],at))return [x,z];
 }return null;
}
function routeLength(start,route){let previous=start,total=0;for(const next of route){total+=Math.hypot(next[0]-previous[0],next[1]-previous[1]);previous=next;}return total;}

test('classic world supplies the original renderer contract without contract/arrival state',async()=>{
 const progress=[],world=await loadClassicWorld(null,p=>progress.push(p));
 assert.equal(world.meta.classic,true);assert.equal(world.meta.classicMap.id,CLASSIC_MAP.id);assert.equal(world.meta.classicMap.name,'Blackout House');assert.equal(world.meta.contractMap,undefined);assert.equal(world.meta.arrival,null);
 assert.deepEqual(world.meta.start,[1.9,0,1.7]);assert.equal(world.meta.startYaw,180);assert.equal(progress.at(-1),1);
 assert.ok(world.scene.isScene&&world.roots.length&&world.ground.length&&world.solid.length);
 assert.ok(world.light.bounce instanceof Uint16Array);assert.equal(world.light.bounce.length,world.light.size**2*4);assert.ok(world.flash.uTorchPos&&world.flash.uTorchDir&&world.flash.uFlashCol);
 assert.ok(world.meta.spaces.hold&&world.meta.spaces.workshop&&world.meta.spaces.generator);
 assert.equal(world.meta.doors.length,3);assert.deepEqual(world.meta.doors.map(d=>d.cost),[500,750,750]);
 assert.equal(world.meta.windows.length,8);assert.ok(world.meta.exposure.max<=44);
});

test('paid doors isolate two wings and create a navigable three-room loop when opened',async()=>{
 const {world,doors,nav}=await navigation(),start=CLASSIC_PLAN.spots.entry,hold=CLASSIC_PLAN.spots.hold,workshop=CLASSIC_PLAN.spots.workshop,generator=CLASSIC_PLAN.spots.generator;
 assert.ok(nav.room(...start)>1.1);assert.ok(nav.isOpen(...hold));assert.equal(nav.isOpen(...workshop),false);assert.equal(nav.isOpen(...generator),false);const initial=nav.info.open;assert.ok(initial>60&&initial<85);
 doors.open('C1',true);assert.ok(nav.isOpen(...workshop));assert.equal(nav.isOpen(...generator),false);assert.ok(nav.info.open>initial+15);
 doors.open('C3',true);assert.ok(nav.isOpen(...generator));const long=nav.route(...hold,...generator);assert.ok(routeLength(hold,long)>12);
 doors.open('C2',true);const shortcut=nav.route(...hold,...generator);assert.ok(routeLength(hold,shortcut)<routeLength(hold,long)-4,'second main-hold door should make a useful loop');
 for(const point of [hold,workshop,generator]){
  const route=nav.route(...start,...point);assert.ok(route.length);let previous=start;
  for(const next of route){assert.ok(visible(world,[previous[0],1.15,previous[1]],[next[0],1.15,next[1]]),'navigation crossed solid cover');previous=next;}
 }
 doors.reset(false);assert.equal(nav.info.open,initial);assert.equal(nav.isOpen(...workshop),false);assert.equal(nav.isOpen(...generator),false);
});

test('each paid doorway has a reachable handle before its room is unlocked',async()=>{
 const {world,doors,nav}=await navigation();
 for(const id of ['C1','C3','C2']){
  const door=doors.byId[id];let approach=null;
  for(let r=.45;r<1.35&&!approach;r+=.1)for(let i=0;i<48;i++){
   const a=i*Math.PI/24,p=new THREE.Vector3(door.at[0]+Math.cos(a)*r,1.25,door.at[1]+Math.sin(a)*r);if(!nav.isOpen(p.x,p.z)||nav.room(p.x,p.z)<.3)continue;
   const target=doors.interactionTarget(door,p)?.point;if(!target||Math.hypot(p.x-target.x,p.z-target.z)>.92)continue;
   if(visible({...world,solid:world.solid.filter(m=>m!==door.wall)},p.toArray(),target.toArray())){approach=p;break;}
  }
  assert.ok(approach,id+' has no reachable handle');doors.open(id,true);
 }
});

test('starting hold retains hidden flat-floor spawn points across representative player positions',async()=>{
 const {world,nav}=await navigation(),players=[[1.9,1.7],[6.5,1.8],[2,9.8],[6.8,11.0]];
 for(const player of players){
  assert.ok(nav.isOpen(...player),'invalid player sample');const hidden=[];
  for(let x=.6;x<7.7;x+=.4)for(let z=.6;z<12.7;z+=.4){
   if(!nav.isOpen(x,z)||nav.room(x,z)<.42||Math.hypot(x-player[0],z-player[1])<=4)continue;
   if(!visible(world,[x,1.25,z],[player[0],1.25,player[1]]))hidden.push([x,z]);
  }
  assert.ok(hidden.length>=25,player+' lacks hidden wave spawn space: '+hidden.length);
  assert.ok(hidden.some(p=>routeLength(player,nav.route(...player,...p))>=9),player+' lacks a long approach for fast infected');
 }
});

test('all supplies, upgrade crates and power can be used from open floor',async()=>{
 const {world,doors,nav}=await navigation();doors.reset(true);
 assert.equal(world.meta.ammo.length,2);assert.deepEqual(world.meta.crates.map(c=>c.id),['mag','reload','rounds']);
 for(const station of world.meta.ammo)assert.ok(usePoint(world,nav,[station.at[0],station.at[1]+.13,station.at[2]],1.45),'unreachable ammo '+station.at);
 for(const crate of world.meta.crates)assert.ok(usePoint(world,nav,[crate.at[0],crate.at[1]+.40,crate.at[2]],1.55),'unreachable crate '+crate.id);
 assert.ok(usePoint(world,nav,world.meta.power.at,1.65),'unreachable power switch');
 const ammo=world.scene.getObjectByName('scan_ammo');assert.ok(ammo?.isMesh);assert.ok(ammo.material.uniforms.tSun&&ammo.material.uniforms.uTint&&ammo.material.uniforms.uMapSize);
 assert.ok(world.scene.getObjectByName(world.meta.power.lever)?.isMesh);assert.equal(world.meta.serviceLights.length,2);
 for(const light of world.meta.serviceLights){assert.equal(light.at.length,3);assert.ok(light.color.every(n=>n>0&&n<.1));}
});

test('original crate animation opens real lids and restart closes them',async()=>{
 const world=await build(),crates=createCrates({world});assert.equal(crates.list.length,3);
 for(const crate of crates.list){
  assert.ok(crates.open(crate.id,true));assert.ok(crate.parts[0].mesh.quaternion.angleTo(new THREE.Quaternion())>1);assert.equal(crates.open(crate.id),false);
  crate.parts[0].mesh.updateWorldMatrix(true,false);assert.ok(new THREE.Box3().setFromObject(crate.parts[0].mesh).max.y<1.6,'raised lid hits the low ceiling');
 }
 crates.reset();for(const crate of crates.list){assert.equal(crate.open,false);assert.ok(crate.parts.every(p=>p.mesh.quaternion.angleTo(new THREE.Quaternion())<1e-6));}
});

test('boarded apertures and sealed stairs cannot become safe spots outside the flat floor',async()=>{
 const {world,doors,nav}=await navigation();doors.reset(true);
 for(const point of [[-.4,2.4],[14.4,9.9],[2.3,-.4],[11.1,13.4],[.75,11.8]])assert.equal(nav.isOpen(...point),false,point+' should be unreachable');
 const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0),0,.6);
 for(let x=.6;x<13.5;x+=.6)for(let z=.6;z<12.5;z+=.6){if(!nav.isOpen(x,z))continue;ray.ray.origin.set(x,.3,z);const hit=ray.intersectObjects(world.ground,false)[0];assert.ok(hit,'open nav has no physical floor');assert.ok(Math.abs(hit.point.y)<.02,'AI-accessible floor is not flat');}
 assert.ok(world.meta.dressing.anchors.some(a=>a.kind==='sealed-stair-alcove'));assert.equal(world.meta.dressing.anchors.filter(a=>a.kind==='boarded-window').length,8);
});

test('bunker signs, batches and practical lighting remain within the compact map budget',async()=>{
 const world=await build({signs:true});let meshes=0,vertices=0;
 world.scene.traverse(o=>{if(!o.isMesh)return;meshes++;vertices+=o.geometry.attributes.position.count;const box=new THREE.Box3().setFromObject(o);assert.ok(box.max.y<=2.66&&box.min.y>=-.25,o.name+' leaves the low bunker envelope');if(o.userData.collision===false)assert.ok(!world.solid.includes(o));});
 assert.ok(meshes<=100,meshes+' render meshes');assert.ok(vertices<80000,vertices+' vertices');assert.ok(world.solid.length<=20);
 for(const mesh of world.solid){assert.ok(mesh.material.uniforms.tSun&&mesh.material.uniforms.uTint);assert.equal(mesh.geometry.attributes.uv1.count,mesh.geometry.attributes.position.count);}
 assert.ok(world.meta.lighting.fixtures>=12&&world.meta.lighting.fixtures<=28);assert.ok(world.meta.lighting.shadowMin<.7&&world.meta.lighting.shadowMax>.95);
});


test('eight independent barriers retain local pivots, nail attachments and reset transforms',async()=>{
 const world=await build(),names=new Set();assert.deepEqual(world.meta.windows.map(w=>w.id),Array.from({length:8},(_,i)=>'W'+(i+1)));
 for(const window of world.meta.windows){
  assert.equal(window.boards.length,3);assert.equal(new THREE.Vector3(...window.normal).length(),1);assert.equal(window.normal[1],0);
  const center=new THREE.Vector3(window.at[0],0,window.at[2]),normal=new THREE.Vector3(...window.normal);
  for(const [key,distance]of [['outside',-.7],['approach',-1.75],['inside',1.05]]){const delta=new THREE.Vector3(...window[key]).sub(center);assert.ok(Math.abs(delta.dot(normal)-distance)<1e-8);assert.ok(delta.clone().cross(normal).length()<1e-8);}
  for(const descriptor of window.boards){
   assert.ok(!names.has(descriptor.name));names.add(descriptor.name);const plank=world.scene.getObjectByName(descriptor.name);
   assert.ok(plank?.isMesh&&plank.userData.dynamic&&plank.userData.collision);assert.ok(!world.solid.includes(plank),'controller must own barrier collision membership');
   assert.deepEqual(plank.position.toArray(),descriptor.at);assert.deepEqual(plank.rotation.toArray().slice(0,3),descriptor.rotation);
   plank.geometry.computeBoundingBox();assert.ok(plank.geometry.boundingBox.getCenter(new THREE.Vector3()).length()<1e-6,'plank geometry has a world-space pivot');
   assert.equal(plank.children.length,1);const nails=plank.children[0];assert.equal(nails.userData.collision,false);assert.ok(nails.position.length()<1e-6);
   const before=nails.getWorldPosition(new THREE.Vector3());plank.position.y+=.5;plank.rotation.x+=.4;plank.updateMatrixWorld(true);const after=nails.getWorldPosition(new THREE.Vector3());assert.ok(Math.abs(after.y-before.y-.5)<1e-6,'nails did not follow the plank');
   plank.position.fromArray(descriptor.at);plank.rotation.set(...descriptor.rotation);plank.updateMatrixWorld(true);assert.ok(nails.getWorldPosition(new THREE.Vector3()).distanceTo(before)<1e-6);
  }
 }
 assert.equal(names.size,24);
});

test('every window has an unobstructed exterior approach and usable landing in its unlocked room',async()=>{
 const {world,doors,nav}=await navigation(),initial=new Set(['W1','W2','W5','W7']);
 for(const w of world.meta.windows)assert.equal(nav.isOpen(w.inside[0],w.inside[2]),initial.has(w.id),w.id+' ignores room progression');
 doors.open('C1',true);for(const id of ['W3','W6']){const w=world.meta.windows.find(w=>w.id===id);assert.ok(nav.isOpen(w.inside[0],w.inside[2]));}
 for(const id of ['W4','W8']){const w=world.meta.windows.find(w=>w.id===id);assert.equal(nav.isOpen(w.inside[0],w.inside[2]),false);}
 doors.reset(true);const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0),0,.6);
 for(const w of world.meta.windows){
  assert.ok(nav.isOpen(w.inside[0],w.inside[2]));assert.ok(nav.room(w.inside[0],w.inside[2])>=.42,w.id+' has cramped landing');assert.ok(nav.route(1.9,1.7,w.inside[0],w.inside[2]).length);
  for(const at of [w.approach,w.outside,w.inside]){ray.ray.origin.set(at[0],.3,at[2]);const hit=ray.intersectObjects(world.ground,false)[0];assert.ok(hit,w.id+' has no grounded approach');assert.ok(Math.abs(hit.point.y)<.02);}
  assert.equal(nav.isOpen(w.outside[0],w.outside[2]),false,'the solid sill should keep normal navigation inside');
  assert.ok(visible(world,[w.inside[0],1.23,w.inside[2]],[w.approach[0],1.23,w.approach[2]]),w.id+' has an opaque object hiding the incoming actor');
  assert.ok(visible(world,[w.approach[0],1.1,w.approach[2]],[w.outside[0],1.1,w.outside[2]]));
 }
});
