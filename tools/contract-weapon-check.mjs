import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createContractWeapon,createOriginalPistolProp} from '../src/contract-weapon.js';
import {loadPistolFixture} from './pistol-fixture.mjs';
import {loadWeaponFixtures} from './weapon-fixture.mjs';
import {getItem} from '../src/equipment.js';

const makeRig=await loadWeaponFixtures();

test('original pistol is restored on every issue even if it was hidden before helper construction',()=>{
 const {vm,holder}=makeRig();holder.visible=false;const pose=structuredClone(vm.pose),helper=createContractWeapon({vm}),children=[...vm.hands.children],fire=()=>{},reload=()=>{},torch={};vm.fire=fire;vm.reload=reload;vm.torch=torch;vm.ammo=9;vm.reserve=30;
 for(const id of ['pistol','unknown']){holder.visible=false;vm.contractMuzzle=new THREE.Vector3(4,5,6);helper.set({id});helper.update(.1);assert.equal(holder.visible,true);assert.equal(vm.contractMuzzle,null);assert.deepEqual(vm.hands.children,children);assert.deepEqual(vm.pose,pose);assert.equal(vm.fire,fire);assert.equal(vm.reload,reload);assert.equal(vm.torch,torch);assert.equal(vm.ammo,9);assert.equal(vm.reserve,30);}
 let disposed=0;holder.traverse(o=>{if(o.isMesh){o.geometry.addEventListener('dispose',()=>disposed++);o.material.addEventListener('dispose',()=>disposed++);}});helper.dispose();assert.equal(disposed,0);assert.equal(holder.visible,true);
});

test('headless or absent original assets never create generated substitute field weapons',()=>{
 for(const vm of [{},{hands:new THREE.Group()}]){const helper=createContractWeapon({vm});helper.set('carbine');helper.update(.016);helper.dispose();assert.equal(vm.hands?.children.length??0,0);assert.equal(createOriginalPistolProp(vm),null);}
});

test('prop snapshots only the actual ready pistol at native scale with original photographic maps and UVs',()=>{
 const {vm,holder,mixer}=makeRig(),before=new Map();holder.visible=false;mixer.setTime(1.8);holder.updateMatrixWorld(true);holder.traverse(o=>before.set(o.uuid,{position:o.position.clone(),rotation:o.quaternion.clone(),visible:o.visible}));
 const prop=createOriginalPistolProp(vm),box=new THREE.Box3().setFromObject(prop),size=box.getSize(new THREE.Vector3());assert.equal(prop.userData.originalPistol,true);assert.ok(Math.abs(size.z-.217)<.002);assert.ok(size.x>.02&&size.x<.06);assert.ok(size.y>.10&&size.y<.18);assert.ok(box.getCenter(new THREE.Vector3()).length()<.01);assert.ok(box.containsPoint(new THREE.Vector3(...prop.userData.pickupGrip)));
 const originals=new Map();holder.traverse(o=>{if(o.isMesh)originals.set(o.name,o);});assert.equal(prop.children.length,12);
 for(const mesh of prop.children){const original=originals.get(mesh.name);assert.ok(original);assert.equal(mesh.isSkinnedMesh,undefined);assert.doesNotMatch(mesh.material.name,/arm/i);assert.notEqual(mesh.geometry,original.geometry);assert.equal(mesh.material,original.material);assert.deepEqual(mesh.geometry.attributes.uv.array,original.geometry.attributes.uv.array);assert.match(mesh.material.map.userData.sourceFile,/beretta_baseColor/);assert.match(mesh.material.normalMap.userData.sourceFile,/beretta_normal/);assert.match(mesh.material.roughnessMap.userData.sourceFile,/beretta_metallicRoughness/);for(const name of ['position','normal','uv'])assert.ok([...mesh.geometry.attributes[name].array].every(Number.isFinite));}
 holder.traverse(o=>{assert.ok(o.position.equals(before.get(o.uuid).position));assert.ok(o.quaternion.equals(before.get(o.uuid).rotation));assert.equal(o.visible,before.get(o.uuid).visible);});
 const another=createOriginalPistolProp(vm);for(let i=0;i<prop.children.length;i++){assert.notEqual(prop.children[i].geometry,another.children[i].geometry);assert.equal(prop.children[i].material,another.children[i].material);prop.children[i].geometry.dispose();another.children[i].geometry.dispose();}
});

test('material adapters can own prop lighting without mutating the source pistol or its maps',()=>{
 const {vm,holder}=makeRig(),materials=new Set();holder.traverse(o=>{if(o.isMesh)materials.add(o.material);});let sharedDisposals=0;for(const m of materials)m.addEventListener('dispose',()=>sharedDisposals++);
 const copies=new Map(),prop=createOriginalPistolProp(vm,source=>{if(!copies.has(source))copies.set(source,source.clone());return copies.get(source);});
 for(const mesh of prop.children){assert.ok(!materials.has(mesh.material));const source=[...copies].find(([,copy])=>copy===mesh.material)[0];assert.equal(mesh.material.map,source.map);assert.equal(mesh.material.normalMap,source.normalMap);assert.equal(mesh.material.metalnessMap,source.metalnessMap);mesh.geometry.dispose();}
 for(const m of copies.values())m.dispose();assert.equal(sharedDisposals,0);
});

test('approved field platforms use actual mapped assets and the original articulated arms without changing ammo',()=>{
 const {vm,holder}=makeRig(),originalPose=structuredClone(vm.pose),registered=new Set(),env=new THREE.Texture();vm.weaponEnvironment=new THREE.MeshStandardMaterial({envMap:env});vm.addHeldMaterial=m=>registered.add(m);vm.removeHeldMaterial=m=>registered.delete(m);vm.ammo=7;vm.mag=30;vm.shotSerial=0;
 const helper=createContractWeapon({vm,world:{actorLighting:'scene'}});
 for(const[id,asset,duration]of [['compact-smg','mp5a5',2.6],['pump-shotgun','shotgun',3.35],['carbine','m4a1',2.7]]){
  assert.equal(helper.set(getItem(id)),true);assert.equal(holder.visible,false);assert.equal(helper.visual.userData.authoredWeapon,true);assert.match(helper.visual.name,new RegExp(asset));assert.equal(vm.customReloadSeconds,duration);assert.equal(vm.pose.ready.z,-.52);assert.equal(vm.pose.aim.z,-.50);assert.deepEqual(vm.hipTarget,{x:.14,y:-.72,depth:.52});assert.equal(vm.ammo,7);
  const rig=helper.visual.userData.weaponRig;assert.equal(vm.weaponSights,rig.sights);assert.ok(vm.contractMuzzle.distanceTo(rig.muzzle)<1e-9);let mapped=0;
  helper.visual.traverse(mesh=>{if(!mesh.isMesh)return;if(mesh.userData.weaponSharedGeometry){mapped++;assert.ok(mesh.material.map?.isTexture);assert.ok(mesh.material.normalMap?.isTexture);}assert.equal(mesh.material.envMap,env);assert.ok(registered.has(mesh.material));assert.equal(mesh.layers.mask,2);});assert.ok(mapped>0);assert.ok(helper.arms.meshes.length>0);
  for(const arm of Object.values(helper.arms.hands))assert.ok(arm.contactDistance<.005);
  vm.shotSerial++;helper.update(.02);assert.ok(helper.handling.pose.cues.some(c=>c.kind==='shot'));assert.ok(vm.contractMuzzle.distanceTo(rig.muzzle)>.001,'muzzle follows the moving handling mount');assert.equal(vm.ammo,7);
 }
 helper.set(getItem('pistol'));assert.equal(holder.visible,true);assert.equal(helper.visual,null);assert.equal(vm.hands.children.length,1);assert.equal(registered.size,0);assert.equal(vm.contractMuzzle,null);assert.equal(vm.weaponSights,null);assert.equal(vm.hipTarget,null);assert.equal(vm.customReloadSeconds,null);assert.deepEqual(vm.pose,originalPose);helper.dispose();
});

test('field reload grips the actual moving magazine and cleanup releases only private materials and skeletons',()=>{
 const {vm,holder}=makeRig(),registered=new Set();vm.addHeldMaterial=m=>registered.add(m);vm.removeHeldMaterial=m=>registered.delete(m);vm.mag=30;vm.ammo=4;vm.shotSerial=0;
 let sourceDisposals=0;holder.traverse(m=>{if(m.isMesh){m.geometry.addEventListener('dispose',()=>sourceDisposals++);m.material.addEventListener('dispose',()=>sourceDisposals++);}});
 const helper=createContractWeapon({vm,world:{actorLighting:'scene'}});helper.set(getItem('carbine'));const visual=helper.visual,rig=visual.userData.weaponRig,magazine=rig.parts.magazine,anchor=magazine.worldToLocal(visual.localToWorld(rig.anchors.magazine.clone()));
 vm.reloadDuration=2.7;vm.reloadRemaining=2.7;helper.update(0);vm.reloadRemaining=2.7*.70;helper.update(.02);
 const actual=visual.worldToLocal(magazine.localToWorld(anchor.clone()));assert.ok(helper.handling.pose.hands.left.position.distanceTo(actual)<1e-8);assert.ok(helper.arms.hands.left.contactDistance<.005);assert.equal(vm.ammo,4);
 const old=[...registered],disposals=new Map(old.map(m=>[m,0]));old.forEach(m=>m.addEventListener('dispose',()=>disposals.set(m,disposals.get(m)+1)));
 helper.dispose();helper.dispose();assert.equal(registered.size,0);assert.equal(sourceDisposals,0);assert.ok([...disposals.values()].every(count=>count===1));assert.equal(holder.visible,true);assert.equal(vm.hands.children.length,1);
});

test('field shot serial accepted on the reload completion frame still drives the real mechanism',()=>{
 const {vm}=makeRig();Object.assign(vm,{ammo:0,mag:30,shotSerial:0,reloadDuration:2.7,reloadRemaining:2.7});
 const helper=createContractWeapon({vm,world:{actorLighting:'scene'}});helper.set(getItem('carbine'));vm.reloadRemaining=.005;helper.update(.016);assert.equal(helper.handling.reloading,true);
 Object.assign(vm,{reloadRemaining:0,ammo:29,shotSerial:1});helper.update(.016);
 assert.equal(helper.handling.reloading,false);assert.deepEqual(helper.handling.pose.cues.map(c=>c.kind),['ready','shot']);assert.ok(helper.handling.pose.gun.position.z>0);assert.ok(helper.handling.pose.parts.bolt.position.z>0);assert.equal(vm.ammo,29);
 helper.update(.016);assert.ok(!helper.handling.pose.cues.some(c=>c.kind==='shot'));helper.dispose();
});
