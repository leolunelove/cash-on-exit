import fs from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {preloadWeaponLibrary} from '../src/weapon-library.js';
import {preloadOriginalPistolProp} from '../src/pistol-prop.js';
import {preloadWeaponHands} from '../src/weapon-hands.js';
import {loadPistolFixture} from './pistol-fixture.mjs';

const assets=new Map();let loaded;
export async function readWeaponFixture(id){
 if(assets.has(id))return assets.get(id);
 const pending=(async()=>{
  const raw=await fs.readFile(new URL('../public/weapons/'+id+'.glb',import.meta.url)),chunks=[];let definition;
  for(let at=12;at<raw.length;){const length=raw.readUInt32LE(at),type=raw.readUInt32LE(at+4),data=raw.subarray(at+8,at+8+length);if(type===0x4e4f534a)definition=JSON.parse(data.toString());else chunks.push({type,data});at+=8+length;}
  const original=structuredClone(definition);
  for(const material of definition.materials??[]){for(const key of Object.keys(material))if(/Texture$/.test(key))delete material[key];for(const key of Object.keys(material.pbrMetallicRoughness??{}))if(/Texture$/.test(key))delete material.pbrMetallicRoughness[key];}
  delete definition.images;delete definition.textures;delete definition.samplers;
  const json=Buffer.from(JSON.stringify(definition)),padded=Buffer.alloc(Math.ceil(json.length/4)*4,32);json.copy(padded);chunks.unshift({type:0x4e4f534a,data:padded});
  const binary=Buffer.alloc(12+chunks.reduce((n,c)=>n+8+c.data.length,0));binary.writeUInt32LE(0x46546c67,0);binary.writeUInt32LE(2,4);binary.writeUInt32LE(binary.length,8);let at=12;
  for(const c of chunks){binary.writeUInt32LE(c.data.length,at);binary.writeUInt32LE(c.type,at+4);c.data.copy(binary,at+8);at+=8+c.data.length;}
  const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(binary.buffer.slice(binary.byteOffset,binary.byteOffset+binary.length),'');
  const textures=(original.textures??[]).map((t,i)=>{const texture=new THREE.Texture(),image=original.images[t.source];texture.name=image?.uri??id+'.glb#image-'+t.source;texture.userData.sourceFile=texture.name;texture.userData.embeddedBytes=original.bufferViews?.[image?.bufferView]?.byteLength??0;return texture;});
  gltf.scene.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){const source=original.materials.find(value=>value.name===m.name)??original.materials[0],pbr=source.pbrMetallicRoughness??{};if(pbr.baseColorTexture){m.map=textures[pbr.baseColorTexture.index];m.map.colorSpace=THREE.SRGBColorSpace;}if(source.normalTexture)m.normalMap=textures[source.normalTexture.index];if(pbr.metallicRoughnessTexture)m.roughnessMap=m.metalnessMap=textures[pbr.metallicRoughnessTexture.index];}});
  gltf.sourceMeta={images:original.images?.length??0,materials:original.materials?.length??0,meshes:original.meshes?.length??0,bytes:raw.length};
  gltf.images=original.images??[];gltf.sourceDefinition=original;
  return gltf;
 })();assets.set(id,pending);return pending;
}
export const loadWeaponFixture=readWeaponFixture;
export async function loadWeaponFixtures(){
 if(!loaded)loaded=(async()=>{const make=await loadPistolFixture(),pistol=make(),load=async()=>({scene:pistol.model,animations:pistol.animations});await Promise.all([preloadOriginalPistolProp({load}),preloadWeaponHands({load}),preloadWeaponLibrary({load:readWeaponFixture,includePistol:false})]);return make;})();
 return loaded;
}
