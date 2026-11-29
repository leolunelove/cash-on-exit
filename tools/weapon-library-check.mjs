import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {preloadWeaponLibrary,createWeaponVisual,hasWeaponLibrary} from '../src/weapon-library.js';
import {loadWeaponFixture} from './weapon-fixture.mjs';
const assets=new Map();
await preloadWeaponLibrary({includePistol:false,load:async id=>{const asset=await loadWeaponFixture(id);assets.set(id,asset);return asset;}});

test('all six issued gun assets retain actual compressed geometry, UVs, surface image bindings and adult scale',()=>{
 assert.equal(assets.size,6);assert.ok(hasWeaponLibrary());
 for(const kind of ['compact','rifle','burst','marksman','shotgun','sniper','revolver','marker']){
  const root=createWeaponVisual({kind}),bounds=new THREE.Box3().setFromObject(root),size=bounds.getSize(new THREE.Vector3());let vertices=0;
  root.traverse(mesh=>{if(mesh.isMesh&&mesh.userData.weaponSharedGeometry){vertices+=mesh.geometry.attributes.position.count;assert.ok(mesh.geometry.attributes.uv);}});
  assert.ok(vertices>2000,kind+' uses shipped detailed mesh');assert.ok(size.z>.30&&size.z<1.2,kind+' true scale');assert.ok(size.x>.03&&size.x<.20);assert.ok(root.userData.weaponRig.muzzle.z<-.25);
  root.userData.weaponRig.dispose();
 }
 for(const asset of assets.values())assert.ok(asset.sourceMeta.images>=3);
});
test('gun instances share immutable vertex data but own independent materials and moving pivots',()=>{
 const a=createWeaponVisual({kind:'rifle'}),b=createWeaponVisual({kind:'rifle'}),ma=[],mb=[];a.traverse(m=>{if(m.isMesh)ma.push(m);});b.traverse(m=>{if(m.isMesh)mb.push(m);});
 assert.equal(ma[0].geometry,mb[0].geometry);assert.notEqual(ma[0].material,mb[0].material);
 const ar=a.userData.weaponRig,br=b.userData.weaponRig,at=br.parts.magazine.position.clone();ar.parts.magazine.position.y-=.25;assert.deepEqual(br.parts.magazine.position.toArray(),at.toArray());
 let disposed=0;ma[0].geometry.addEventListener('dispose',()=>disposed++);ar.dispose();assert.equal(disposed,0);assert.ok(b.parent===null);br.dispose();
});
test('the source loader lid, bolt, magazine and cylinder remain articulated with their original mapped geometry',()=>{
 for(const[kind,names]of [['marker',['loaderLid']],['sniper',['bolt','magazine']],['revolver',['cylinderCrane','cylinder','trigger']],['compact',['bolt','magazine']]]){
  const root=createWeaponVisual({kind}),rig=root.userData.weaponRig;
  for(const name of names){const part=rig.parts[name];assert.ok(part?.isObject3D,kind+'/'+name);let triangles=0;part.traverse(m=>{if(m.isMesh){triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;assert.ok(m.geometry.attributes.uv);}});assert.ok(triangles>20,kind+'/'+name+' is source geometry');}
  if(kind==='revolver')assert.equal(rig.parts.cylinder.parent,rig.parts.cylinderCrane);
  rig.dispose();
 }
});
test('marksman combines the authored carbine with the real scope and a clear lens',()=>{
 const root=createWeaponVisual({kind:'marksman'}),scope=[];root.traverse(m=>{if(m.isMesh&&/Scope|glass_Lens/.test(m.material.name))scope.push(m);});assert.ok(scope.length>=2);
 const glass=scope.find(m=>/glass_Lens/.test(m.material.name));assert.equal(glass.material.transparent,true);assert.ok(glass.material.opacity<.15);assert.equal(glass.material.depthWrite,false);assert.ok(root.userData.weaponRig.sights.rear[1]>.12);root.userData.weaponRig.dispose();
});
