import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const ASSET_ROOT=new URL('../public/people/humans/',import.meta.url);
let loaded;

/** Parse the shipped geometry, skin, morphs and animation clips in Node.
 * Material texture bindings alone are removed in memory: image decoding needs
 * a browser, while the actual binary mesh data stays byte-for-byte unchanged.
 * No fixture primitive can silently replace a missing or malformed GLB.
 */
export async function parseHumanGLB(source){
 const bytes=Buffer.isBuffer(source)?source:Buffer.from(source);
 if(bytes.length<20||bytes.readUInt32LE(0)!==0x46546c67||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==bytes.length)throw new Error('Invalid human GLB header');
 const chunks=[];let json;
 for(let offset=12;offset<bytes.length;){
  if(offset+8>bytes.length)throw new Error('Truncated human GLB chunk');
  const size=bytes.readUInt32LE(offset),type=bytes.readUInt32LE(offset+4);offset+=8;
  if(offset+size>bytes.length)throw new Error('Truncated human GLB data');
  const data=bytes.subarray(offset,offset+size);offset+=size;
  if(type===0x4e4f534a)json=JSON.parse(data.toString('utf8'));else chunks.push({type,data});
 }
 if(!json)throw new Error('Human GLB has no JSON chunk');
 const sourceMeta={meshes:json.meshes?.length??0,skins:json.skins?.length??0,animations:json.animations?.map(a=>a.name)??[],images:json.images?.length??0,materials:json.materials?.length??0};
 function unbindTextures(value){
  if(!value||typeof value!=='object')return;
  for(const key of Object.keys(value)){
   if(/Texture$/.test(key))delete value[key];
   else unbindTextures(value[key]);
  }
 }
 for(const material of json.materials??[])unbindTextures(material);
 const encoded=Buffer.from(JSON.stringify(json)),padding=(4-encoded.length%4)%4;
 chunks.unshift({type:0x4e4f534a,data:Buffer.concat([encoded,Buffer.alloc(padding,0x20)])});
 const result=Buffer.alloc(12+chunks.reduce((n,c)=>n+8+c.data.length,0));
 result.writeUInt32LE(0x46546c67,0);result.writeUInt32LE(2,4);result.writeUInt32LE(result.length,8);
 let offset=12;for(const chunk of chunks){result.writeUInt32LE(chunk.data.length,offset);result.writeUInt32LE(chunk.type,offset+4);chunk.data.copy(result,offset+8);offset+=8+chunk.data.length;}
 const gltf=await new GLTFLoader().parseAsync(result.buffer.slice(result.byteOffset,result.byteOffset+result.byteLength),'');
 gltf.sourceMeta=sourceMeta;return gltf;
}

/** Load each manifest asset once; runtime clones must isolate actor skeletons. */
export async function readHumanAssets(){
 if(!loaded)loaded=(async()=>{
  const manifest=JSON.parse(await readFile(new URL('manifest.json',ASSET_ROOT),'utf8'));
  const entries=manifest.entries;
  if(!Array.isArray(entries)||!entries.length)throw new Error('Human manifest contains no variants');
  return Promise.all(entries.map(async entry=>{
   const file=entry.url?.replace(/^\.\//,'');if(typeof file!=='string'||!file.endsWith('.glb'))throw new Error('Human variant has no GLB file: '+entry.id);
   const url=file.startsWith('people/humans/')?new URL('../public/'+file,import.meta.url):new URL(file,ASSET_ROOT);
   const gltf=await parseHumanGLB(await readFile(url));
   return {id:entry.id,scene:gltf.scene,animations:gltf.animations,meta:entry,sourceMeta:gltf.sourceMeta};
  }));
 })();
 return loaded;
}

export async function loadHumanFixtures({register=true}={}){
 const assets=await readHumanAssets();
 if(register){const {registerHumanCharacterAssets}=await import('../src/human-characters.js');registerHumanCharacterAssets(assets);}
 return assets;
}
