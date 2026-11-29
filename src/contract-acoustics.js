import * as THREE from 'three';

const clamp=THREE.MathUtils.clamp;
const vector=(value,out)=>{
 if(value?.isVector3)out.copy(value);
 else if(Array.isArray(value)&&value.length>=3)out.set(value[0],value[1],value[2]);
 else if(value&&['x','y','z'].every(key=>Number.isFinite(value[key])))out.set(value.x,value.y,value.z);
 else return null;
 return [out.x,out.y,out.z].every(Number.isFinite)?out:null;
};

/** Read-only acoustic visibility. Call at the director's modest update rate;
 * this owns no scene objects, audio nodes, navigation state or shared assets.
 * gain is transmission only: the caller's panner handles distance falloff. */
export function createContractAcoustics({world={},doors={},rig={},camera}={}){
 const ray=new THREE.Raycaster(),listener=new THREE.Vector3(),source=new THREE.Vector3(),direction=new THREE.Vector3(),forward=new THREE.Vector3();
 ray.layers.enableAll();ray.firstHitOnly=false;
 const invalid=()=>({distance:0,occluded:false,visible:false,cutoff:18000,gain:0,barriers:0,doorIds:[]});

 function opening(door){
  let amount=1,found=false;
  for(const part of door.parts??[]){
   if(!part.mesh||/_iron$/.test(part.mesh.name))continue;
   if(part.rise){amount=Math.min(amount,clamp((part.mesh.position.y-(part.y0??0))/Math.min(1.9,door.tall??2.1),0,1));found=true;}
   else if(part.swing){amount=Math.min(amount,clamp(Math.abs(part.mesh.rotation.y)/(Math.PI/2),0,1));found=true;}
  }
  return found?amount:door.passable?1:clamp(Number(door.k)||0,0,1);
 }
 function targets(){
  const panelDoors=new Map(),gates=new Set(),panels=[];
  // Closed leaves are absent from world.solid until opening starts. Include
  // them explicitly, and omit their temporary navigation/body-width gate: the
  // latter fills the whole opening even when air can pass the actual panel.
  for(const door of doors.list??[]){
   const leaves=(door.parts??[]).filter(part=>part.mesh?.isMesh&&!/_iron$/.test(part.mesh.name)&&(part.swing||part.rise));
   if(leaves.length){if(door.wall)gates.add(door.wall);for(const {mesh}of leaves){panels.push(mesh);panelDoors.set(mesh,door);}}
   else if(door.wall?.isMesh)panelDoors.set(door.wall,door);
  }
  const meshes=[...new Set([...(Array.isArray(world.solid)?world.solid:[]),...panels])].filter(mesh=>mesh?.isMesh&&mesh.geometry?.attributes?.position&&!gates.has(mesh)&&mesh.userData.collision!==false);
  return {meshes,panelDoors};
 }
 function trace(position,{inVan=false,overhead=false}={}){
  if(!vector(position,source))return invalid();
  if(vector(rig.pos,listener))listener.y+=Number.isFinite(rig.height)?rig.height:1.42;
  else if(camera?.getWorldPosition)camera.getWorldPosition(listener);
  else listener.set(0,1.42,0);
  if(![listener.x,listener.y,listener.z].every(Number.isFinite))listener.set(0,1.42,0);
  direction.subVectors(source,listener);const distance=direction.length();if(!Number.isFinite(distance))return invalid();
  const {meshes,panelDoors}=targets(),clusters=[],doorIds=new Set();
  if(distance>.18&&meshes.length){
   ray.set(listener,direction.clone().divideScalar(distance));ray.near=.06;ray.far=Math.max(.06,distance-Math.min(.16,distance*.12));
   // Updating transform caches keeps a moving leaf current without altering
   // its pose, visibility, materials, physics membership or nav gates.
   for(const mesh of meshes)mesh.updateWorldMatrix(true,false);
   const hits=ray.intersectObjects(meshes,false);
   for(const hit of hits){
    if(hit.distance<ray.near||hit.distance>ray.far)continue;
    // A footstep source sits on its own floor. Its final few centimetres are
    // not an acoustic wall; ceiling events receive explicit concrete filtering.
    if((world.ground??[]).includes(hit.object)&&distance-hit.distance<.32)continue;
    const door=panelDoors.get(hit.object),previous=clusters.at(-1);
    // Co-planar triangles, both faces of a thin slab, trim and the same door's
    // two cargo leaves are a single transmission barrier, not repeated walls.
    let cluster=previous&&hit.distance-previous.end<.24?previous:null;
    if(!cluster){cluster={end:hit.distance,wall:false,doors:new Set()};clusters.push(cluster);}cluster.end=hit.distance;
    if(door){cluster.doors.add(door);doorIds.add(door.id);}else cluster.wall=true;
   }
  }
  let gain=1,cutoff=18000;
  for(const cluster of clusters){
   let transmission=cluster.wall?.30:1,lowpass=cluster.wall?900:18000;
   for(const door of cluster.doors){
    const open=opening(door),steel=door.steel||door.kind==='shutter';
    transmission=Math.min(transmission,THREE.MathUtils.lerp(steel?.16:.24,.76,open));lowpass=Math.min(lowpass,THREE.MathUtils.lerp(steel?500:700,3400,open));
   }
   gain*=transmission;cutoff=Math.min(cutoff,lowpass);
  }
  if(clusters.length>1)cutoff/=1+.16*(clusters.length-1);
  let barriers=clusters.length,occluded=barriers>0;
  if(overhead){gain*=occluded?.65:.22;cutoff=Math.min(cutoff,occluded?550:800);occluded=true;barriers=Math.max(1,barriers);}
  if(inVan){
   const van=world.meta?.arrival?.van,bounds=van?.bounds,inside=bounds&&source.x>=bounds[0]&&source.x<=bounds[1]&&source.z>=bounds[2]&&source.z<=bounds[3]&&source.y>=(van.rear?.[1]??0)-.1&&source.y<=(van.rear?.[1]??0)+2.4;
   if(!inside){const door=doors.byId?.[van?.doorId??'VAN']??doors.list?.find(door=>door.id===(van?.doorId??'VAN')),open=door?opening(door):0;gain*=THREE.MathUtils.lerp(.20,.58,open);cutoff=Math.min(cutoff,THREE.MathUtils.lerp(700,3800,open));}
  }
  const yaw=Number.isFinite(rig.camYaw)?rig.camYaw:rig.yaw;
  if(Number.isFinite(yaw))forward.set(-Math.sin(yaw),0,-Math.cos(yaw));else if(camera?.getWorldDirection)camera.getWorldDirection(forward).setY(0).normalize();else forward.set(0,0,-1);
  const horizontal=Math.hypot(direction.x,direction.z),dot=horizontal>1e-6?(direction.x*forward.x+direction.z*forward.z)/horizontal:1;
  const halfFov=camera?.isPerspectiveCamera?clamp(Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov)/2)*(camera.aspect||1)),Math.PI/4,Math.PI*.39):Math.PI*.32;
  const visible=!occluded&&distance<=22&&dot>=Math.cos(halfFov);
  return {distance,occluded,visible,cutoff:clamp(cutoff,250,18000),gain:clamp(gain,.015,1),barriers,doorIds:[...doorIds]};
 }
 return {trace};
}
