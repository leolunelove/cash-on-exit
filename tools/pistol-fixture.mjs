import fs from 'node:fs';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

// Real bundled geometry/UVs/clips. Node skips image decoding, while texture
// objects retain the exact shipped image references for ownership/map checks.
let loaded;
export async function loadPistolFixture(){
 if(!loaded)loaded=(async()=>{
  const url=new URL('../public/rig/pistol/scene.gltf',import.meta.url),raw=JSON.parse(fs.readFileSync(url)),data=structuredClone(raw);
  for(const b of data.buffers)b.uri='data:application/octet-stream;base64,'+fs.readFileSync(new URL(b.uri,url)).toString('base64');
  for(const m of data.materials){delete m.normalTexture;delete m.occlusionTexture;delete m.emissiveTexture;if(m.pbrMetallicRoughness){delete m.pbrMetallicRoughness.baseColorTexture;delete m.pbrMetallicRoughness.metallicRoughnessTexture;}}
  delete data.images;delete data.textures;
  const previous=globalThis.ProgressEvent;globalThis.ProgressEvent??=class ProgressEvent{};
  let gltf;try{gltf=await new GLTFLoader().parseAsync(JSON.stringify(data),'');}finally{if(previous===undefined)delete globalThis.ProgressEvent;else globalThis.ProgressEvent=previous;}
  const textures=raw.textures.map(t=>{const texture=new THREE.Texture();texture.name=raw.images[t.source].uri;texture.userData.sourceFile=texture.name;return texture;});
  gltf.scene.traverse(o=>{if(!o.isMesh)return;const m=o.material,r=raw.materials.find(m=>m.name===o.material.name);m.map=textures[r.pbrMetallicRoughness.baseColorTexture.index];m.map.colorSpace=THREE.SRGBColorSpace;m.normalMap=textures[r.normalTexture.index];m.roughnessMap=m.metalnessMap=textures[r.pbrMetallicRoughness.metallicRoughnessTexture.index];});
  return gltf;
 })();
 const gltf=await loaded;
 return function make(){
  const model=SkeletonUtils.clone(gltf.scene),holder=new THREE.Group(),hands=new THREE.Group();holder.add(model);hands.add(holder);
  const mixer=new THREE.AnimationMixer(model);mixer.clipAction(gltf.animations[0]).play();mixer.setTime(.4);model.updateMatrixWorld(true);
  const bounds=new THREE.Box3();model.traverse(o=>{if(o.isMesh&&!/arm/i.test(o.material.name))bounds.expandByObject(o);});
  const size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3()),unit=.217/size.z;
  holder.rotation.y=Math.PI;holder.scale.setScalar(unit);holder.position.set(center.x*unit,-center.y*unit,center.z*unit);hands.updateMatrixWorld(true);
  const vm={hands,unit,gun:{size:size.multiplyScalar(unit).toArray()},pose:{ready:{x:.025,y:-.165,z:-.4,tip:5},aim:{x:0,y:-.075,z:-.45,tip:0}},
   pistol(){const copy=SkeletonUtils.clone(holder);copy.traverse(o=>{if(o.isMesh){o.visible=!/arm/i.test(o.material.name);o.layers.set(1);}});const pose=new THREE.AnimationMixer(copy.children[0]);pose.clipAction(gltf.animations[0]).play();pose.setTime(.4);const root=new THREE.Group();root.add(copy);return root;},
  };
  return {vm,holder,hands,model,mixer,animations:gltf.animations};
 };
}
