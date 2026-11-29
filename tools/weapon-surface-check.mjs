import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {makeAirsoft} from '../src/paintball-models.js';
import {AIRSOFT_WEAPONS} from '../src/training-modes.js';
import {WEAPON_FINISH,createBakedWeaponMaterial,createHeldWeaponMaterial} from '../src/weapon-materials.js';

function stats(model){let meshes=0,vertices=0;model.traverse(o=>{if(!o.isMesh)return;meshes++;vertices+=o.geometry.attributes.position.count;for(const key of ['position','normal','uv']){const a=o.geometry.attributes[key];assert.ok(a,`${key} exists`);for(const value of a.array)assert.ok(Number.isFinite(value));}});return {meshes,vertices};}
function disposeGeometry(model){model.traverse(o=>{if(o.isMesh)o.geometry.dispose();});}

test('legacy training long guns have bounded finite geometry and aligned muzzles',()=>{
 for(const weapon of AIRSOFT_WEAPONS.filter(w=>!['pistol','revolver'].includes(w.kind))){
  const model=makeAirsoft(weapon,{hands:true}),s=stats(model);assert.equal(model.userData.detailedWeapon,true);assert.ok(s.meshes<=14,`${weapon.kind}: ${s.meshes} draw meshes`);assert.ok(s.vertices<85000,`${weapon.kind}: ${s.vertices} vertices`);
  assert.deepEqual(model.userData.nativeMuzzle.toArray(),[0,.023,-weapon.length-.022]);
  const bounds=new THREE.Box3().setFromObject(model);assert.ok(bounds.min.z<=-weapon.length-.02);assert.ok(bounds.min.z>-weapon.length-.04);assert.ok(bounds.max.x-bounds.min.x<.4);
  if(weapon.kind==='shotgun'){assert.equal(model.userData.weaponParts.magazine,null);assert.ok(model.getObjectByName('weapon_pump').isGroup);}else assert.equal(model.userData.weaponParts.magazine,'weapon_magazine');
  const clone=model.clone();assert.equal(clone.userData.weaponParts.magazine,model.userData.weaponParts.magazine);assert.ok(JSON.stringify(model.userData).length<1500,'clone metadata must not serialize nested meshes or textures');
  disposeGeometry(model);
 }
});

test('weapon surface maps contain coherent nonflat normal/roughness data and stay shared',()=>{
 for(const finish of Object.values(WEAPON_FINISH)){
  assert.ok(finish.map.isDataTexture);assert.ok(finish.normalMap.isDataTexture);assert.ok(finish.roughnessMap.isDataTexture);
  assert.equal(finish.map.colorSpace,THREE.SRGBColorSpace);assert.notEqual(finish.normalMap.colorSpace,THREE.SRGBColorSpace);
  const normals=finish.normalMap.image.data,rough=finish.roughnessMap.image.data;let normalVariation=false,lo=255,hi=0;
  for(let i=0;i<normals.length;i+=4){if(normals[i]!==128||normals[i+1]!==128)normalVariation=true;lo=Math.min(lo,rough[i+1]);hi=Math.max(hi,rough[i+1]);}
  assert.ok(normalVariation);assert.ok(hi-lo>15);
  const copy=createBakedWeaponMaterial(finish,{world:{actorLighting:'scene'}});assert.equal(copy.map,finish.map);assert.equal(copy.normalMap,finish.normalMap);assert.equal(copy.roughnessMap,finish.roughnessMap);assert.equal(copy.metalness,finish.metalness);copy.dispose();
 }
});

test('contract shading keeps mapped roughness and a shadowed, view-dependent torch reflection',()=>{
 const source=WEAPON_FINISH.receiver,room=Array.from({length:6},()=>new THREE.Vector3(.002,.003,.004)),world={flash:{uTorchCol:{value:new THREE.Vector3()}}};
 const material=createBakedWeaponMaterial(source,{world,room}),shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'};material.onBeforeCompile(shader);
 assert.equal(material.map,source.map);assert.equal(shader.uniforms.tFieldNormal.value,source.normalMap);assert.equal(shader.uniforms.tFieldRough.value,source.roughnessMap);assert.equal(shader.uniforms.uFieldRoom.value,room);assert.equal(shader.uniforms.uTorchCol,world.flash.uTorchCol);
 assert.match(shader.fragmentShader,/fieldSpecular\(fn,V,gTorchL,F0,rough\)/);assert.match(shader.fragmentShader,/textureLod\(tTorch/);assert.match(shader.fragmentShader,/texture2D\(tFieldRough/);assert.match(shader.fragmentShader,/reflect\(-V,fn\)/);
 let sharedDisposed=0;const callback=()=>sharedDisposed++;source.addEventListener('dispose',callback);material.dispose();assert.equal(sharedDisposed,0);source.removeEventListener('dispose',callback);
});

test('held PBR materials retain native normal/roughness shading plus the shadowed torch',()=>{
 const source=WEAPON_FINISH.receiver,environment=new THREE.MeshStandardMaterial({envMap:new THREE.Texture()}),world={flash:{uTorchCol:{value:new THREE.Vector3()}}};
 const material=createHeldWeaponMaterial(source,{world,environment});assert.equal(material.normalMap,source.normalMap);assert.equal(material.roughnessMap,source.roughnessMap);assert.equal(material.metalness,source.metalness);
 const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <opaque_fragment>'};material.onBeforeCompile(shader);assert.equal(shader.uniforms.uTorchCol,world.flash.uTorchCol);assert.match(shader.fragmentShader,/inverseTransformDirection\(normal,viewMatrix\)/);assert.match(shader.fragmentShader,/textureLod\(tTorch/);assert.match(shader.fragmentShader,/roughnessFactor/);assert.doesNotMatch(shader.fragmentShader,/outgoingLight\s*\*=/,'physical room shading must not be attenuated a second time');material.dispose();
});
