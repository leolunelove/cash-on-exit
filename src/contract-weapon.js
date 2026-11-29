import * as THREE from 'three';
import {createWeaponVisual} from './weapon-library.js';
import {createWeaponHands} from './weapon-hands.js';
import {createWeaponHandling} from './weapon-handling.js';
import {createHeldWeaponMaterial} from './weapon-materials.js';

/** Keep the original pistol timeline intact; approved long guns use their
 * authored PBR asset and independent copies of the same textured hand rig. */
export function createContractWeapon({vm={},world={},audio}={}){
 const original=vm.hands?.children?.[0]??null;
 const savedPose=vm.pose?{ready:{...vm.pose.ready},aim:{...vm.pose.aim}}:null;
 let disposed=false,current=null;
 const descriptors={'compact-smg':{kind:'compact',length:.48,reload:2.6},'pump-shotgun':{kind:'shotgun',length:.80,reload:3.35},carbine:{kind:'rifle',length:.70,reload:2.7}};
 function clear(){
  if(!current)return;const c=current;current=null;c.handling.dispose();for(const material of c.registered)vm.removeHeldMaterial?.(material);c.arms.dispose();c.rig.dispose();for(const material of c.gunMaterials)material.dispose();c.mount.removeFromParent();
 }
 function restore(){
  if(original)original.visible=true;
  vm.contractMuzzle=null;
  vm.weaponSights=null;vm.customReloadSeconds=null;vm.hipTarget=null;
  if(savedPose&&vm.pose){Object.assign(vm.pose.ready,savedPose.ready);Object.assign(vm.pose.aim,savedPose.aim);}
 }
 function set(selection){
  if(disposed)return false;clear();restore();const id=typeof selection==='string'?selection:selection?.id,definition=descriptors[id];
  if(!definition||!original||!vm.hands)return false;
  const weapon={...definition,...(typeof selection==='object'?selection:{}),kind:definition.kind},visual=createWeaponVisual(weapon);
  if(!visual)return false;
  const rig=visual.userData.weaponRig,mount=new THREE.Group(),registered=new Set(),gunMaterials=new Set(),adapted=new Map();mount.name='issued_'+id;
  const adapt=(source,arms=false)=>{
   if(adapted.has(source))return adapted.get(source);const material=createHeldWeaponMaterial(source,{world,environment:vm.weaponEnvironment});
   if(arms){
    material.metalness=0;material.metalnessMap=null;material.roughness=.92;
    const compile=material.onBeforeCompile,cache=material.customProgramCacheKey;
    material.onBeforeCompile=shader=>{compile(shader);shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(.68,1.0,roughnessFactor);');};
    material.customProgramCacheKey=()=>cache.call(material)+'-dry-cloth';
   }else gunMaterials.add(material);
   adapted.set(source,material);registered.add(material);vm.addHeldMaterial?.(material);return material;
  };
  visual.traverse(object=>{object.layers.set(1);if(object.isMesh){object.material=Array.isArray(object.material)?object.material.map(m=>adapt(m)):adapt(object.material);object.frustumCulled=false;object.castShadow=false;}});
  const arms=createWeaponHands({source:original,layer:1,materialAdapter:source=>adapt(source,true)});
  mount.add(visual,arms.root);vm.hands.add(mount);original.visible=false;
  const handling=createWeaponHandling({kind:definition.kind,weapon,ammunition:'live',root:visual});
  current={id,weapon,visual,rig,mount,arms,handling,registered,gunMaterials,lastShot:vm.shotSerial??0,muzzle:new THREE.Vector3()};
  vm.contractMuzzle=current.muzzle.copy(rig.muzzle);vm.weaponSights=rig.sights;vm.customReloadSeconds=definition.reload;
  vm.hipTarget={x:.14,y:-.72,depth:.52};
  if(vm.pose){vm.pose.ready.tip=0;vm.pose.ready.z=-.52;vm.pose.aim.z=-.50;}
  update(0);return true;
 }
 function update(dt){
  if(disposed||!current)return;const c=current,now=Number(vm.shotSerial)||0;
  if(now<c.lastShot)c.handling.reset();
  for(let serial=Math.max(c.lastShot+1,now-11);serial<=now;serial++)c.handling.shot({serial,empty:serial===now&&vm.ammo===0,confirmed:true,reloadPlan:vm.reloadPlan});c.lastShot=now;
  const pose=c.handling.update(dt,{reloadRemaining:vm.reloadRemaining??0,reloadDuration:vm.reloadDuration||vm.customReloadSeconds,reloadPlan:vm.reloadPlan,ammo:vm.ammo,capacity:vm.mag??c.weapon.stats?.mag??1,aim:vm.aimT??0});
  c.mount.position.copy(pose.gun.position);c.mount.quaternion.copy(pose.gun.quaternion);c.arms.update(pose,dt);c.mount.updateMatrixWorld(true);
  const sounds={'mag-release':['gear',.18],'mag-out':['magout',.45],'mag-seat':['magin',.55],charge:['slide',.5],'shell-seat':['magin',.24],'pump-back':['slide',.48],'pump-forward':['magin',.35]};
  for(const cue of pose.cues){const sound=sounds[cue.kind];if(sound)audio?.one?.(...sound);}
  c.mount.updateMatrix();vm.contractMuzzle.copy(c.rig.muzzle).applyMatrix4(c.mount.matrix);
 }
 return {set,update,dispose(){if(disposed)return;clear();restore();disposed=true;},get visual(){return current?.visual??null;},get handling(){return current?.handling??null;},get arms(){return current?.arms??null;}};
}

/** Freeze the ready-pose pistol supplied by the actual viewmodel, without its
 * arms. UVs, authored normals and the original photographic PBR maps survive.
 * The prop owns only its copied geometry; the material adapter owns any clones.
 * The original rig, textures, clips and lighting remain untouched. */
export function createOriginalPistolProp(vm={},materialAdapter=source=>source){
 if(typeof vm.pistol!=='function')return null;
 const source=vm.pistol();if(!source?.isObject3D)return null;
 source.visible=true;source.updateWorldMatrix(true,true);source.updateMatrixWorld(true);
 const root=new THREE.Group();root.name='original_textured_pistol';
 root.userData.originalPistol=true;root.userData.weaponSource='DJMaesen / animated pistol';
 // Native viewmodel coordinates: muzzle -Z, grip down and slightly rearward.
 root.userData.pickupGrip=[0,-.038,.045];
 const skeletons=new Set(),vertex=new THREE.Vector3();
 source.traverse(object=>{
  if(object.isSkinnedMesh)skeletons.add(object.skeleton);
  if(!object.isMesh)return;
  const list=Array.isArray(object.material)?object.material:[object.material];
  if(list.some(material=>/arm/i.test(material?.name??'')))return;
  const geometry=object.geometry.clone();
  if(object.isSkinnedMesh){
   object.skeleton.update();const positions=geometry.attributes.position;
   for(let i=0;i<positions.count;i++){object.getVertexPosition(i,vertex);positions.setXYZ(i,vertex.x,vertex.y,vertex.z);}
   geometry.deleteAttribute('skinIndex');geometry.deleteAttribute('skinWeight');geometry.morphAttributes={};geometry.computeVertexNormals();
  }
  geometry.applyMatrix4(object.matrixWorld);geometry.computeBoundingBox();geometry.computeBoundingSphere();
  const material=Array.isArray(object.material)?object.material.map(materialAdapter):materialAdapter(object.material);
  const mesh=new THREE.Mesh(geometry,material);mesh.name=object.name;mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=false;mesh.userData.originalPistol=true;root.add(mesh);
 });
 skeletons.forEach(skeleton=>skeleton.dispose());source.removeFromParent();
 if(!root.children.length)return null;
 return root;
}
