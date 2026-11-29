import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {preloadOriginalPistolProp,createOriginalPistolDisplay} from '../src/pistol-prop.js';
import {loadPistolFixture} from './pistol-fixture.mjs';

const make=await loadPistolFixture(),rig=make(),originals=new Map(),materials=new Set();
rig.model.traverse(o=>{originals.set(o.uuid,{p:o.position.clone(),q:o.quaternion.clone(),scale:o.scale.clone(),visible:o.visible});if(o.isMesh)materials.add(o.material);});
let loads=0;

test('pistol prop cache rejects an unavailable asset and retries the existing real rig only once',async()=>{
 assert.throws(()=>createOriginalPistolDisplay(),/Preload/);await assert.rejects(preloadOriginalPistolProp({load:async()=>({})}),/unavailable/);
 const load=async()=>{loads++;return{scene:rig.model,animations:rig.animations};};const [a,b]=await Promise.all([preloadOriginalPistolProp({load}),preloadOriginalPistolProp({load})]);assert.equal(a,b);assert.equal(loads,1);assert.equal(await preloadOriginalPistolProp({load}),a);assert.equal(loads,1);
});

test('safehouse prop uses native 217mm pistol geometry and photographic PBR maps with no arms',()=>{
 const display=createOriginalPistolDisplay(),root=display.root,size=new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());assert.ok(Math.abs(size.z-.217)<.001);assert.ok(size.x>.02&&size.x<.06);assert.ok(size.y>.10&&size.y<.18);assert.equal(root.userData.originalPistol,true);assert.equal(root.children.length,12);
 for(const mesh of root.children){assert.ok(mesh.isMesh&&!mesh.isSkinnedMesh);assert.ok(mesh.material.isMeshStandardMaterial);assert.doesNotMatch(mesh.material.name,/arm/i);assert.match(mesh.material.map.userData.sourceFile,/beretta_baseColor/);assert.match(mesh.material.normalMap.userData.sourceFile,/beretta_normal/);assert.match(mesh.material.roughnessMap.userData.sourceFile,/beretta_metallicRoughness/);assert.equal(mesh.material.metalnessMap,mesh.material.roughnessMap);assert.equal(mesh.material.envMap,null);assert.equal(mesh.material.toneMapped,true);assert.equal(mesh.castShadow,true);assert.equal(mesh.layers.mask,1);assert.equal(mesh.userData.pistolPropResource,true);for(const name of ['position','normal','uv'])assert.ok([...mesh.geometry.attributes[name].array].every(Number.isFinite));}
 display.dispose();
});

test('safehouse instances share immutable geometry/maps while owning independently disposable scene-lit materials',()=>{
 const a=createOriginalPistolDisplay(),b=createOriginalPistolDisplay();let geometryDisposals=0,mapDisposals=0,ownDisposals=0;const seen=new Set();
 for(let i=0;i<a.root.children.length;i++){const x=a.root.children[i],y=b.root.children[i];assert.equal(x.geometry,y.geometry);assert.notEqual(x.material,y.material);assert.equal(x.material.map,y.material.map);assert.ok(!materials.has(x.material));x.geometry.addEventListener('dispose',()=>geometryDisposals++);if(!seen.has(x.material)){seen.add(x.material);x.material.addEventListener('dispose',()=>ownDisposals++);x.material.map.addEventListener('dispose',()=>mapDisposals++);}}
 const base=b.root.children[0].material.color.clone();a.root.children[0].material.color.set('#ff0000');assert.ok(b.root.children[0].material.color.equals(base));a.dispose();a.dispose();assert.equal(ownDisposals,seen.size);assert.equal(geometryDisposals,0);assert.equal(mapDisposals,0);assert.ok(b.root.children.every(mesh=>mesh.geometry.attributes.position.count>0));b.dispose();assert.equal(geometryDisposals,0);assert.equal(mapDisposals,0);
});

test('preparation and instance disposal leave the existing source rig pose, maps and geometry untouched',()=>{
 const display=createOriginalPistolDisplay();display.dispose();rig.model.traverse(o=>{const prior=originals.get(o.uuid);assert.ok(o.position.equals(prior.p));assert.ok(o.quaternion.equals(prior.q));assert.ok(o.scale.equals(prior.scale));assert.equal(o.visible,prior.visible);if(o.isMesh){assert.ok(o.geometry.attributes.position.count>0);assert.ok(materials.has(o.material));}});
});
