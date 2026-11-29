import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {CONTRACTS} from '../src/contract-rules.js';
import {CONTRACT_MAPS,getContractMap} from '../src/contract-maps.js';
import {loadContractWorld} from '../src/contract-world.js';
import {createDoors} from '../src/doors.js';
import {createNav} from '../src/nav.js';
import {createInteriorLighting} from '../src/interior-lighting.js';

function unobstructed(world,from,to){
 const direction=to.clone().sub(from),distance=direction.length();if(distance<.05)return true;
 const ray=new THREE.Raycaster(from,direction.normalize(),0,Math.max(0,distance-.15));return ray.intersectObjects(world.solid,false).length===0;
}

function reachableUsePoint(world,nav,at,{reach=1.8,height=.55,exclude=null}={}){
 for(let radius=.45;radius<=reach;radius+=.15)for(let i=0;i<24;i++){
  const angle=i*Math.PI/12,x=at[0]+Math.cos(angle)*radius,z=at[1]+Math.sin(angle)*radius;
  if(!nav.isOpen(x,z)||nav.room(x,z)<.31)continue;
  const solids=exclude?world.solid.filter(mesh=>mesh!==exclude):world.solid;
  if(unobstructed({...world,solid:solids},new THREE.Vector3(x,1.25,z),new THREE.Vector3(at[0],height,at[1])))return [x,z];
 }
 return null;
}

function reachableDoorHandle(world,nav,doors,door){
 for(let radius=.4;radius<=1.3;radius+=.15)for(let i=0;i<36;i++){
  const a=i*Math.PI/18,from=new THREE.Vector3(door.at[0]+Math.cos(a)*radius,1.25,door.at[1]+Math.sin(a)*radius);
  if(!nav.isOpen(from.x,from.z)||nav.room(from.x,from.z)<.27)continue;
  const target=doors.interactionTarget(door,from)?.point;if(!target||Math.hypot(from.x-target.x,from.z-target.z)>.92)continue;
  if(unobstructed({...world,solid:world.solid.filter(mesh=>mesh!==door.wall)},from,target))return from;
 }
 return null;
}

async function buildWorld(id,progress){
 // Include canvas-backed signage in draw/geometry counts without requiring a
 // browser renderer. Texture downloads remain disabled by the null renderer.
 const previous=globalThis.document;
 globalThis.document={createElement(tag){assert.equal(tag,'canvas');return {width:1,height:1,getContext(){return {fillRect(){},strokeRect(){},fillText(){},measureText:text=>({width:String(text).length*20})};}};}};
 try{return await loadContractWorld(null,id,progress);}finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
}

test('the six contracts are assigned once across five different compact destinations',()=>{
 assert.equal(CONTRACT_MAPS.length,5);assert.deepEqual(CONTRACT_MAPS.map(m=>m.id),['apartment','clinic','office','laundrette','motel']);
 for(const job of CONTRACTS)assert.ok(getContractMap(job.id).jobs.includes(job.id));
 assert.equal(new Set(CONTRACT_MAPS.flatMap(m=>m.jobs)).size,6);assert.equal(CONTRACT_MAPS.flatMap(m=>m.jobs).length,6);
 assert.equal(getContractMap('past-due').id,'apartment');assert.equal(getContractMap('lost-property').id,'clinic');assert.equal(getContractMap('paper-trail').id,'laundrette');assert.equal(getContractMap('last-tenant').id,'motel');
});

test('decorative geometry stays raycastable without snagging player or creature navigation',()=>{
 const root=new THREE.Group(),material=new THREE.MeshBasicMaterial();
 const box=(size,at)=>{const mesh=new THREE.Mesh(new THREE.BoxGeometry(...size),material);mesh.position.set(...at);root.add(mesh);return mesh;};
 const floor=box([6,.1,4],[3,-.05,2]),walls=[box([.15,2,4],[0,1,2]),box([.15,2,4],[6,1,2]),box([6,2,.15],[3,1,0]),box([6,2,.15],[3,1,4])],solid=[floor,...walls];
 const clutter=box([.05,1,4],[3,.7,2]);clutter.userData.collision=false;root.updateMatrixWorld(true);
 const nav=createNav({roots:[root],solid,floor:[floor],start:[1,2],low:.2});assert.ok(nav.isOpen(5,2));assert.ok(nav.route(1,2,5,2).length);
 const things=createNav({roots:[root],bounds:solid,leave:solid,floor:[floor],start:[1,2],low:.2});assert.deepEqual(things.hold(2.6,2,.8,0,.24),[.8,0]);
 const ray=new THREE.Raycaster(new THREE.Vector3(2,.7,2),new THREE.Vector3(1,0,0),0,2);assert.ok(ray.intersectObject(clutter,false).length,'collision flag must not suppress bullet raycasts');
 clutter.userData.collision=true;const physical=createNav({roots:[root],solid,floor:[floor],start:[1,2],low:.2});assert.equal(physical.isOpen(5,2),false,'substantial furniture still blocks the route');
});

test('practical lights stay in their room and furniture creates a nonuniform floor shadow',()=>{
 const plan={size:[8,4],rooms:[['left',[0,4,0,4]],['right',[4,8,0,4]]],corridorLights:[]},lighting=createInteriorLighting({id:'office'},plan,2.7);
 const baseline=lighting.bake({size:17}),left=(8*17+4)*4,right=(8*17+12)*4;
 lighting.addLight({at:[2,2.4,2],color:[.12,.08,.04],zone:'left',radius:4});const lit=lighting.bake({size:17});
 assert.ok(THREE.DataUtils.fromHalfFloat(lit.bounce[left])>THREE.DataUtils.fromHalfFloat(baseline.bounce[left]));
 assert.deepEqual([...lit.bounce.slice(right,right+3)],[...baseline.bounce.slice(right,right+3)],'lamp spills through the room partition');
 const shadowed=lighting.bake({size:17,occluders:[[1.4,2.6,.5,1.1,1.4,2.6]],footprints:[[1.4,2.6,1.4,2.6]]});
 assert.ok(shadowed.shadow[left]<lit.shadow[left]);assert.ok(shadowed.minShadow<.7);assert.ok(shadowed.maxShadow>.95);assert.ok(shadowed.minShadow>=.18);
 for(let i=0;i<40;i++)lighting.addLight({at:[1,2,1],color:[.01,.01,.01],zone:'left'});assert.equal(lighting.lights.length,28,'fixture uniforms overflow the shader limit');
});

test('laundrette and motel have different actual plans, equipment and room-local lighting',async()=>{
 const laundry=await buildWorld('paper-trail'),motel=await buildWorld('last-tenant');
 assert.notDeepEqual(laundry.meta.spaces.corridor.box,motel.meta.spaces.corridor.box);
 assert.notDeepEqual(laundry.meta.doors.filter(d=>d.id.startsWith('C')).map(d=>d.at),motel.meta.doors.filter(d=>d.id.startsWith('C')).map(d=>d.at));
 const washers=laundry.meta.dressing.anchors.filter(a=>a.kind==='washing-machine'),dryers=laundry.meta.dressing.anchors.filter(a=>a.kind==='dryer'),beds=motel.meta.dressing.anchors.filter(a=>a.kind==='motel-bed');
 assert.equal(washers.length,5);assert.equal(dryers.length,6);assert.equal(beds.length,4);assert.equal(laundry.meta.dressing.anchors.filter(a=>a.kind==='motel-bed').length,0);
 assert.deepEqual(laundry.meta.contractSpots.office,[10.2,2.2]);assert.equal(laundry.meta.contractRooms.plant,'BOILER ROOM');assert.equal(motel.meta.contractRooms.store,'ROOM 04');
 assert.ok(laundry.meta.spaces.wash&&laundry.meta.spaces.repair&&laundry.meta.spaces.boiler);assert.ok(motel.meta.spaces.room01&&motel.meta.spaces.room04&&motel.meta.spaces.linen);
 for(const world of [laundry,motel]){
  const uniforms=world.solid[0].material.uniforms,count=uniforms.uFixtureCount.value;
  assert.ok(count<=28);assert.ok(uniforms.uFixtureZone.value.slice(0,count).every(v=>[v.x,v.y,v.z,v.w].every(Number.isFinite)));
  assert.equal(world.meta.arrival.outdoors,true);assert.ok(world.meta.arrival.van,'new destination has no physical van approach');
 }
});

for(const descriptor of CONTRACT_MAPS)test(descriptor.id+' has usable objectives, physical doors and complete raycast/light data',async()=>{
 const progress=[],world=await buildWorld(descriptor.id,p=>progress.push(p));
 assert.equal(world.meta.contractMap.id,descriptor.id);assert.equal(progress.at(-1),1);assert.ok(world.ground.length>=2);
 const footprint=new THREE.Box3();for(const mesh of world.ground)footprint.expandByObject(mesh);
 let meshes=0,vertices=0;world.scene.traverse(mesh=>{if(!mesh.isMesh)return;meshes++;vertices+=mesh.geometry.attributes.position.count*(mesh.isInstancedMesh?mesh.count:1);const bounds=new THREE.Box3().setFromObject(mesh);
  const margin=mesh.userData.collision===false?6.3:.3;assert.ok(bounds.min.x>=footprint.min.x-margin&&bounds.max.x<=footprint.max.x+margin&&bounds.min.z>=footprint.min.z-margin&&bounds.max.z<=footprint.max.z+margin,mesh.name+' exceeds the playable building or exterior scenery bounds');
  assert.ok(bounds.min.y>=-.25&&bounds.max.y<=8.1,mesh.name+' has implausible facade height');
  const positions=mesh.geometry.attributes.position;for(let i=0;i<positions.count;i++)if(positions.getY(i)>3.4)assert.ok(positions.getX(i)<.2||positions.getZ(i)<.2,'tall exterior facade leaked into the claustrophobic interior');
  if(mesh.userData.collision===false)assert.ok(!world.solid.includes(mesh),'decorative object entered player collision list');
 });
 assert.ok(world.solid.length<=70,`${world.solid.length} physical meshes exceeds the interior budget`);assert.ok(meshes<=100,`${meshes} render meshes exceeds the interior budget`);assert.ok(vertices<=500000,`${vertices} vertices exceeds the interior budget`);
 assert.ok(world.light.bounce instanceof Uint16Array);assert.equal(world.light.bounce.length,world.light.size**2*4);assert.ok(world.meta.exposure.max<90);assert.equal(world.meta.night,true);
 assert.ok(world.meta.lighting.fixtures>=10&&world.meta.lighting.fixtures<=28);assert.ok(world.meta.lighting.shadowMin<.75);assert.ok(world.meta.lighting.shadowMax>.95);
 const dressing=world.meta.dressing;assert.ok(dressing.counts.meshes>=60,'the furnished interior has lost its lived-in dressing');assert.ok(dressing.counts.lights>=3,'practical dressing lights are missing');
 const expectedCategories={apartment:['fabric','personal','tableware'],clinic:['clinical','supplies','fabric'],office:['paper','cables','storage'],laundrette:['machines','laundry','fabric','tools'],motel:['luggage','personal','bathroom','fabric']}[descriptor.id];
 for(const category of expectedCategories)assert.ok(dressing.counts.categories[category]>0,descriptor.id+' is missing '+category+' dressing');
 assert.ok(dressing.anchors.length>=3);for(const anchor of dressing.anchors){assert.ok(anchor.kind);assert.equal(anchor.at.length,3);assert.ok(anchor.at.every(Number.isFinite),'dressing anchor contains invalid coordinates');const [x,y,z]=anchor.at;assert.ok(x>=footprint.min.x-.3&&x<=footprint.max.x+.3&&z>=footprint.min.z-.3&&z<=footprint.max.z+.3&&y>=0&&y<=3.4,anchor.kind+' anchor leaves the interior');}
 for(const mesh of world.solid){assert.ok(mesh.material.uniforms.tSun,mesh.name+' omitted from gun/visibility raycast');assert.ok(mesh.material.uniforms.uTint);assert.equal(mesh.geometry.attributes.uv1.count,mesh.geometry.attributes.position.count);}
 const doors=createDoors({world});assert.ok(doors.list.length>=7);
 const nav=createNav({roots:world.roots,solid:world.solid,floor:world.ground,start:[world.meta.start[0],world.meta.start[2]],low:.2});doors.nav=nav;doors.reset(true);
 assert.ok(nav.info.open>65&&nav.info.open<180,'compact but furnished floor area: '+nav.info.open);
 const entry=world.meta.contractSpots.entry,ray=new THREE.Raycaster();
 for(const [name,point]of Object.entries(world.meta.contractSpots)){
  assert.ok(world.meta.contractRooms[name]);const near=nav.nearest(...point);assert.ok(near,name+' inaccessible');assert.ok(Math.hypot(near[0]-point[0],near[1]-point[1])<.25,name+' intersects furniture');
  const route=nav.route(...entry,...near);if(name!=='entry')assert.ok(route.length,name+' disconnected');
  let previous=entry;for(const next of route){const from=new THREE.Vector3(previous[0],1.15,previous[1]),dir=new THREE.Vector3(next[0]-previous[0],0,next[1]-previous[1]);const length=dir.length();if(length>.01){ray.set(from,dir.normalize());ray.far=length-.01;assert.equal(ray.intersectObjects(world.solid,false).length,0,name+' route crosses visible furniture/walls');}previous=next;}
  ray.set(new THREE.Vector3(near[0],.3,near[1]),new THREE.Vector3(0,-1,0));ray.far=.5;const floor=ray.intersectObjects(world.ground,false)[0];assert.ok(floor,name+' has no physical floor');assert.ok(Math.abs(floor.point.y)<.02);
  assert.ok(reachableUsePoint(world,nav,near),name+' can be approached but not visibly interacted with');
 }
 assert.ok(nav.room(...entry)>=.55,'the extraction position is squeezed by furniture');
 // Vacant Possession puts its optional breaker at this actual position, rather
 // than the generic plant landmark used by other objectives.
 if(descriptor.jobs.includes('vacant-possession')){const panel=[world.meta.power.at[0]-.45,world.meta.power.at[2]];assert.ok(reachableUsePoint(world,nav,panel),descriptor.id+' breaker pickup has no reachable clear interaction line');}
 // With every door shut, the starting area remains valid; opening a reachable
 // doorway must gradually reveal the entire plan without needing a teleport.
 doors.reset(false);const closedArea=nav.info.open;assert.ok(closedArea<40);let opened=0;
 for(let pass=0;pass<doors.list.length;pass++)for(const door of doors.list){if(door.open)continue;const approach=['laundrette','motel'].includes(descriptor.id)?reachableDoorHandle(world,nav,doors,door):reachableUsePoint(world,nav,door.at,{height:1.15,exclude:door.wall});if(approach){doors.open(door.id,true);opened++;}}
 assert.equal(opened,doors.list.length,'doors cannot be reached from the entrance: '+doors.list.filter(d=>!d.open).map(d=>d.id).join(', '));
 for(const point of Object.values(world.meta.contractSpots))assert.ok(nav.nearest(...point));
});
