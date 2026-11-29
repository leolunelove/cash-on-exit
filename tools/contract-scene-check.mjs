// Geometry-only audit of contract landmarks against the game's actual nav map.
// Loads the shipped meshopt GLB and reproduces world.js collision visibility
// and portable prop substitutes without textures, canvas or a browser.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {createNav} from '../src/nav.js';
import {createDoors} from '../src/doors.js';

const base=new URL('../public/scene-night/',import.meta.url);
const meta=JSON.parse(await fs.readFile(new URL('meta.json',base),'utf8'));
const bytes=await fs.readFile(new URL('scene.glb',base));
await MeshoptDecoder.ready;
const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const scene=new THREE.Scene(),solid=[],ground=[],scans=new THREE.Group();
scene.add(gltf.scene,scans);gltf.scene.updateMatrixWorld(true);
gltf.scene.traverse(o=>{
  if(!o.isMesh)return;
  const part=o.parent?.isMesh||o.parent?.type==='Group'?(o.parent.name||o.name):o.name;
  if(/^(collide_targets|tgt_)/.test(o.name)||/^(collide_targets|tgt_)/.test(part)){o.visible=false;return;}
  if(/^collide/.test(o.name)||/^collide/.test(part)){o.visible=false;solid.push(o);return;}
  if(/^decal_/.test(o.material.name)){o.layers.set(1);return;}
  if(meta.night&&/facade/.test(o.name+part))o.visible=false;
  if(/^shell/.test(o.name)||/^shell/.test(part)){solid.push(o);ground.push(o);}
});
const mat=new THREE.MeshBasicMaterial();
function prop(name,at,size,baked=false){const geo=new THREE.BoxGeometry(...size);const m=new THREE.Mesh(geo,mat);m.name=name;if(baked)geo.translate(...at);else m.position.set(...at);scans.add(m);return m;}
(meta.ammo??[]).forEach((item,i)=>{const at=item.at??item;prop(i?'scan_ammo_'+i:'scan_ammo',at,[.3,.18,.19]);const top=at[1]-.12;prop('demo_table_'+i,[at[0],top,at[2]],[.65,.06,.4]);for(const x of [-.25,.25])for(const z of [-.13,.13])prop('demo_leg_'+i,[at[0]+x,top/2,at[2]+z],[.045,top,.045]);});
(meta.crates??[]).forEach(c=>{prop('demo_crate_'+c.id,[c.at[0],.21,c.at[2]],[.72,.4,.42]);prop(c.lid,[c.at[0],.435,c.at[2]],[.74,.06,.44],true);});
if(meta.power){const at=meta.power.at,p=meta.power.pin;prop('demo_power_box',[at[0]+.12,at[1],at[2]],[.12,.48,.35]);prop(meta.power.lever,[p[0],p[1]-.12,p[2]],[.07,.25,.07],true);}
const world={scene,meta,solid,ground,roots:[gltf.scene,scans]},doors=createDoors({world});
scene.updateMatrixWorld(true);
const nav=createNav({roots:world.roots,solid, floor:ground,start:[meta.start[0],meta.start[2]],low:.2});doors.nav=nav;doors.reset(true);
const raw={entry:[1.3,-.1],flat:[9.3,3.2],store:[4.8,9.8],plant:[12.8,8.5],office:[9.5,-6.7],rear:[15,-5.7],hall:[17,1.3],side:[2.4,-5.4]};
const snapped=Object.fromEntries(Object.entries(raw).map(([key,at])=>[key,nav.nearest(...at)]));
const report=[];
for(const [name,at]of Object.entries(raw)){
  const point=snapped[name];assert(point,`${name} has no open floor within 3m`);
  const path=nav.route(...snapped.entry,...point);
  let length=0,previous=snapped.entry;for(const next of path){length+=Math.hypot(next[0]-previous[0],next[1]-previous[1]);previous=next;}
  assert(name==='entry'||path.length,`${name} disconnected with all doors open`);
  // The renderer's player collision sees shells and swung door leaves at chest
  // height. Audit nav-pulled segments against them independently as well.
  const ray=new THREE.Raycaster();let collision=null;previous=snapped.entry;
  for(const next of path){const origin=new THREE.Vector3(previous[0],1.1,previous[1]),dir=new THREE.Vector3(next[0]-previous[0],0,next[1]-previous[1]);const distance=dir.length();if(distance>.001){ray.set(origin,dir.normalize());ray.far=distance;const h=ray.intersectObjects(solid,false)[0];if(h){collision={name:h.object.name,distance:+h.distance.toFixed(3)};break;}}previous=next;}
  report.push({name,requested:at,snapped:point.map(x=>+x.toFixed(3)),shift:+Math.hypot(point[0]-at[0],point[1]-at[1]).toFixed(3),clearance:+nav.room(...point).toFixed(3),routeMetres:+length.toFixed(1),routeCorners:path.length,shellCollision:collision});
}
const allOpenArea=nav.info.open;
const safer={};
for(const [name,[x,z]]of Object.entries(raw)){
 let best=null,by=Infinity;
 for(let dx=-1;dx<=1.001;dx+=.05)for(let dz=-1;dz<=1.001;dz+=.05){const xx=x+dx,zz=z+dz,dist=Math.hypot(dx,dz);if(dist<by&&nav.isOpen(xx,zz)&&nav.room(xx,zz)>=.55){best=[+xx.toFixed(3),+zz.toFixed(3)];by=dist;}}
 safer[name]=best;
}
doors.reset(false);
for(const row of report){const point=snapped[row.name];row.reachableClosed=nav.isOpen(...point);}
console.log(JSON.stringify({meshCount:nav.info.meshes,triangles:nav.info.triangles,allOpenArea,saferClearance55:safer,doors:doors.list.map(d=>d.id),landmarks:report},null,2));
assert(report.every(row=>!row.shellCollision),'a pulled route crosses shell/door collision');
console.log('Contract landmarks are connected with doors open; nearest points match original collision geometry.');
