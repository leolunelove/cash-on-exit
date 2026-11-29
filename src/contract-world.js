import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {MOVING} from './world.js';
import {getContractMap} from './contract-maps.js';
import {createInteriorFurniture} from './interior-furniture.js';
import {dressInterior} from './interior-dressing.js';
import {createInteriorLighting} from './interior-lighting.js';
import {createContractArrival,getContractArrival} from './contract-arrival-scene.js';
import {EXTRA_CONTRACT_PLANS} from './contract-site-plans.js';
import {furnishContractSite} from './contract-site-interiors.js';

const HEIGHT={apartment:2.55,clinic:2.65,office:2.7};
const PLANS={
 apartment:{size:[14,13],start:[6.85,0,1.1],yaw:180,
  rooms:[['living',[0,6,2,6],'LIVING ROOM','wood'],['bedroom',[0,6,6,10.5],'BEDROOM','wood'],['utility',[0,6,10.5,13],'UTILITY','tile'],['kitchen',[7.7,14,2,6],'KITCHEN','tile'],['bath',[7.7,11,6,10],'BATHROOM','tile'],['spare',[11,14,6,10],'SPARE ROOM','wood'],['study',[7.7,14,10,13],'STUDY','wood']],
  partitions:[['x',6,2,13,[3.9,8,11.7]],['x',7.7,2,13,[4,8,11.5]],['z',2,0,6,[]],['z',2,7.7,14,[]],['z',6,0,6,[]],['z',10.5,0,6,[]],['z',6,7.7,14,[]],['z',10,7.7,14,[]],['x',11,6,10,[8]]],
  spots:{entry:[6.85,1.1],flat:[3.6,4.3],store:[3.5,8.2],plant:[3.3,11.7],office:[10.6,11.5],rear:[11.75,8.2],hall:[6.85,9.4],side:[10.4,4.2]},
  labels:{entry:'FRONT DOOR',flat:'LIVING ROOM',store:'BEDROOM',plant:'UTILITY ROOM',office:'STUDY',rear:'SPARE ROOM',hall:'RESIDENTIAL PASSAGE',side:'KITCHEN'},power:[.28,1.35,11.5],
  corridorLights:[[6.85,2.5,1.2],[6.85,2.5,5],[6.85,2.5,9.4],[6.85,2.5,12]]},
 clinic:{size:[16,13],start:[6.6,0,1.2],yaw:180,
  rooms:[['waiting',[0,5.7,0,7.3],'RECEPTION','vinyl'],['exam1',[7.5,12,0,4.1],'CONSULTING 01','vinyl'],['exam2',[7.5,12,4.1,7.3],'CONSULTING 02','vinyl'],['dispensary',[12,16,0,7.3],'DISPENSARY','tile'],['treatment',[0,5.3,9,13],'TREATMENT','vinyl'],['laboratory',[5.3,10.6,9,13],'SAMPLE ROOM','tile'],['service',[10.6,16,9,13],'SERVICE ROOM','tile']],
  partitions:[['x',5.7,0,7.3,[3.5]],['x',7.5,0,7.3,[2.3,5.8]],['z',4.1,7.5,12,[]],['x',12,0,7.3,[2.3]],['z',7.3,0,5.7,[3]],['z',7.3,7.5,16,[14]],['z',9,0,16,[2.7,8,13.3]],['x',5.3,9,13,[]],['x',10.6,9,13,[]]],
  spots:{entry:[6.6,1.2],flat:[3.3,4.4],store:[2.7,11.1],plant:[13.4,11.2],office:[9.6,2.3],rear:[14,5.3],hall:[7,8.15],side:[8,11.1]},
  labels:{entry:'CLINIC ENTRANCE',flat:'RECEPTION',store:'TREATMENT ROOM',plant:'SERVICE ROOM',office:'CONSULTING 01',rear:'DISPENSARY',hall:'CLINICAL CORRIDOR',side:'SAMPLE ROOM'},power:[15.7,1.35,11.7],
  corridorLights:[[6.6,2.6,1.4],[6.6,2.6,5.7],[3,2.6,8.15],[8.3,2.6,8.15],[13.7,2.6,8.15]]},
 office:{size:[17,12.2],start:[1.2,0,5.95],yaw:-90,
  rooms:[['reception',[0,5.6,0,5.1],'RECEPTION','carpet'],['meeting',[5.6,11.8,0,5.1],'MEETING 04','carpet'],['records',[11.8,17,0,5.1],'RECORDS','carpet'],['workroom',[0,8.2,6.8,12.2],'ACCOUNTS','carpet'],['director',[8.2,12.4,6.8,12.2],'PRIVATE OFFICE','carpet'],['service',[12.4,17,6.8,12.2],'SERVICE ROOM','vinyl']],
  partitions:[['z',5.1,0,17,[3.2,8.5,14.5]],['z',6.8,0,17,[4,10.3,14.7]],['x',5.6,0,5.1,[]],['x',11.8,0,5.1,[2.5]],['x',8.2,6.8,12.2,[9.5]],['x',12.4,6.8,12.2,[]]],
  spots:{entry:[1.2,5.95],flat:[7,4.1],store:[4.1,9.5],plant:[14.7,9.5],office:[10.2,9.4],rear:[14.5,2.8],hall:[13.5,5.95],side:[2.8,2.9]},
  labels:{entry:'STREET ENTRANCE',flat:'MEETING ROOM',store:'ACCOUNTS',plant:'SERVICE ROOM',office:'PRIVATE OFFICE',rear:'RECORDS ROOM',hall:'OFFICE CORRIDOR',side:'RECEPTION'},power:[16.7,1.35,10.3],
  corridorLights:[[1.4,2.65,5.95],[5.4,2.65,5.95],[9.7,2.65,5.95],[14.3,2.65,5.95]]},
};

function flashUniforms(){return {uFlashPos:{value:new THREE.Vector3()},uFlashCol:{value:new THREE.Vector3()},uFlashDir:{value:new THREE.Vector3(0,0,-1)},uTorchPos:{value:new THREE.Vector3()},uTorchDir:{value:new THREE.Vector3(0,0,-1)},uTorchCol:{value:new THREE.Vector3()},uTorchNF:{value:new THREE.Vector2(.06,60)},uTorchTrim:{value:new THREE.Vector3(.012,.17,14)},uTorchMat:{value:new THREE.Matrix4()},tTorch:{value:null},uFillPos:{value:Array.from({length:8},()=>new THREE.Vector3())},uFillCol:{value:Array.from({length:8},()=>new THREE.Vector3())}};}

function surfaceTexture(kind){
 const n=128,data=new Uint8Array(n*n*4);let seed=84217;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;const noise=(seed/4294967296-.5);
  let value=232+noise*(kind==='carpet'?38:kind==='plaster'?9:15);
  if(kind==='wood')value-=Math.sin(x*.9+Math.sin(y*.07))*6+Math.sin(x*.25)*9+(x%32<1?22:0);
  if(kind==='tile'&&(x%64<2||y%64<2))value-=48;
  if(kind==='vinyl'&&((x*13+y*7)%49<2))value-=17;
  if(kind==='carpet')value-=(x%3===0?11:0)+(y%3===0?9:0);
  const i=(y*n+x)*4;data[i]=data[i+1]=data[i+2]=Math.max(0,Math.min(255,value));data[i+3]=255;
 }
 const tex=new THREE.DataTexture(data,n,n);tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.colorSpace=THREE.SRGBColorSpace;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;return tex;
}
const vertex=`in vec2 uv1; out vec2 vUv; out vec2 vBake; out vec3 vW; out vec3 vN;
void main(){vUv=uv;vBake=uv1;vec4 w=modelMatrix*vec4(position,1.0);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`;
const fragment=`precision highp float; in vec2 vUv; in vec2 vBake; in vec3 vW; in vec3 vN; out vec4 outC;
uniform sampler2D tBase; uniform sampler2D tPattern; uniform sampler2D tNormal; uniform sampler2D tArm; uniform sampler2D tBounce; uniform sampler2D tFloorShade;
uniform vec3 uTint; uniform float uTile; uniform float uEmission; uniform float uPhotoMix; uniform float uPhotoGain; uniform float uNormal; uniform float uRoughness; uniform float uMetal;
uniform vec3 uFixturePos[28]; uniform vec3 uFixtureCol[28]; uniform vec4 uFixtureZone[28]; uniform float uFixtureRadius[28]; uniform int uFixtureCount; uniform vec2 uMapSize;
${MOVING}
vec3 normalAt(vec3 N,vec2 uv){vec3 q0=dFdx(vW),q1=dFdy(vW);vec2 st0=dFdx(uv),st1=dFdy(uv);vec3 T=q0*st1.t-q1*st0.t,B=-q0*st1.s+q1*st0.s;
 float scale=inversesqrt(max(dot(T,T),dot(B,B))+1e-12);vec3 n=texture(tNormal,uv).xyz*2.0-1.0;n.xy*=uNormal;return normalize(T*scale*n.x+B*scale*n.y+N*n.z);}
void main(){vec2 uv=vUv*uTile;vec3 geomN=normalize(vN),N=normalAt(geomN,uv);vec3 photograph=texture(tBase,uv).rgb;
 float grey=dot(photograph,vec3(.2126,.7152,.0722));photograph=mix(vec3(grey),photograph,.32);
 vec3 base=texture(tPattern,uv).rgb*uTint*mix(vec3(1.0),clamp(photograph*uPhotoGain,vec3(.42),vec3(1.48)),uPhotoMix);
 vec3 arm=texture(tArm,uv).rgb;float rough=clamp(mix(uRoughness,uRoughness*(.55+.6*arm.g),uPhotoMix),.18,.98);
 vec3 baked=texture(tBounce,vBake).rgb;float facing=.68+.24*max(N.y,0.0)+.08*abs(N.z);vec3 light=baked*facing*mix(1.0,.72+.28*arm.r,uPhotoMix);vec3 moving=movingLight(vW,N);
 vec3 V=normalize(cameraPosition-vW),specular=vec3(0.0);float shine=mix(110.0,7.0,rough*rough),fresnel=.035+.35*pow(1.0-max(dot(N,V),0.0),5.0);
 for(int i=0;i<28;i++){if(i>=uFixtureCount)break;
  vec4 zone=uFixtureZone[i];if(vW.x<zone.x-.12||vW.x>zone.y+.12||vW.z<zone.z-.12||vW.z>zone.w+.12)continue;
  vec3 delta=uFixturePos[i]-vW;float d2=dot(delta,delta);vec3 L=delta*inversesqrt(d2+.001),H=normalize(L+V);
  float radius=uFixtureRadius[i],range=1.0-smoothstep(radius*.7,radius*1.8,sqrt(d2));float diffuse=max(dot(N,L),0.0);light+=uFixtureCol[i]*diffuse*range/(d2+1.2)*.24;
  specular+=uFixtureCol[i]*pow(max(dot(N,H),0.0),shine)*(shine+2.0)/18.0*(fresnel+uMetal*.32)*range/(d2+.8);
 }
 vec3 torchSpec=uTorchCol*gTorch*pow(max(dot(N,normalize(gTorchL+V)),0.0),shine)*(.012+uMetal*.06);
 // A soft, broken daylight pool through the exterior blinds, kept on flooring.
 float edge=min(min(vW.x,uMapSize.x-vW.x),min(vW.z,uMapSize.y-vW.z));float stripe=sin((vW.x*.6+vW.z)*15.0);float slats=smoothstep(-.35,.15,stripe)*.7+.3;
 light+=vec3(.0011,.0017,.0026)*exp(-max(edge,0.0)*.85)*slats*max(geomN.y,0.0);
 float floorShade=texture(tFloorShade,vBake).r;
 float anchored=mix(floorShade,1.0,smoothstep(.05,1.35,vW.y));
 outC=vec4(base*(light*anchored+moving+uEmission)+specular*anchored+torchSpec,1.0);}`;

/** Build one compact interior with the same collision and lighting contract as
 * loadWorld. No legacy scene is loaded and no geometry is shared between plans. */
export async function loadContractWorld(renderer,jobId,onProgress=()=>{},custom=null){
 const map=custom?.map??getContractMap(jobId),plan=custom?.plan??PLANS[map.id]??EXTRA_CONTRACT_PLANS[map.id],h=plan.height??HEIGHT[map.id],[width,depth]=plan.size;
 const scene=new THREE.Scene(),root=new THREE.Group();scene.add(root);root.name='contract_building_'+map.id;
 scene.background=new THREE.Color().setRGB(.003,.004,.006);
 const flash=flashUniforms(),solid=[],ground=[],doors=[],materials={},staticParts=[],footprints=[],occluders=[];
 const warm=plan.warm??map.id==='apartment',lighting=createInteriorLighting(map,plan,h),lights=lighting.lights,addLight=lighting.addLight;
 const size=128,bounceData=new Uint16Array(size*size*4),shadowData=new Uint8Array(size*size*4).fill(255);
 const floorShade=new THREE.DataTexture(shadowData,size,size);floorShade.minFilter=floorShade.magFilter=THREE.LinearFilter;floorShade.needsUpdate=true;
 const bounce=new THREE.DataTexture(bounceData,size,size,THREE.RGBAFormat,THREE.HalfFloatType);bounce.minFilter=bounce.magFilter=THREE.LinearFilter;bounce.needsUpdate=true;
 const sun=new THREE.DataTexture(new Uint8Array([0,0,0,255]),1,1);sun.needsUpdate=true;
 let sunImage={width:1,height:1};if(typeof document!=='undefined'){sunImage=document.createElement('canvas');sunImage.width=sunImage.height=1;const g=sunImage.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,1,1);}
 const textures=Object.fromEntries(['plaster','wood','tile','vinyl','carpet','metal'].map(kind=>[kind,surfaceTexture(kind)]));
 const flatNormal=new THREE.DataTexture(new Uint8Array([128,128,255,255]),1,1);flatNormal.needsUpdate=true;
 const plainArm=new THREE.DataTexture(new Uint8Array([255,220,0,255]),1,1);plainArm.needsUpdate=true;
 const photographs={};
 // The bundled CC0 photos supply real grain and finish variation. Their colour
 // is restrained under intact paint so these remain contemporary interiors.
 if(renderer&&typeof Image!=='undefined'){
  const loader=new THREE.TextureLoader(),cache=new Map(),aniso=Math.min(8,renderer.capabilities?.getMaxAnisotropy?.()??4);
  const read=(folder,map)=>{const path=`./tex/${folder}/${map}.jpg`;if(!cache.has(path))cache.set(path,loader.loadAsync(path).then(t=>{t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=aniso;t.colorSpace=map==='baseColor'?THREE.SRGBColorSpace:THREE.NoColorSpace;return t;}));return cache.get(path);};
  await Promise.all(Object.entries({plaster:'whitePlasterRough01',wood:'wornPlanks',tile:'wornTileFloor',vinyl:'concreteFloorWorn001',metal:'concreteFloorWorn001'}).map(async([kind,folder])=>{try{const [base,normal,arm]=await Promise.all(['baseColor','normal','arm'].map(map=>read(folder,map)));photographs[kind]={base,normal,arm};}catch{/* Deterministic local surfaces remain usable if a texture file is missing. */}}));
 }
 const fixturePos=Array.from({length:28},()=>new THREE.Vector3()),fixtureCol=Array.from({length:28},()=>new THREE.Vector3()),fixtureZone=Array.from({length:28},()=>new THREE.Vector4()),fixtureRadius=new Float32Array(28),fixtureCount={value:0};
 const finish={plaster:{mix:.42,gain:6.0,normal:.20,rough:.86,metal:0},wood:{mix:.80,gain:7.5,normal:.38,rough:.69,metal:0},tile:{mix:.32,gain:14,normal:.28,rough:.40,metal:0},vinyl:{mix:.50,gain:10.5,normal:.18,rough:.45,metal:0},carpet:{mix:0,gain:1,normal:0,rough:.98,metal:0},metal:{mix:.25,gain:10.5,normal:.12,rough:.32,metal:.65}};
 function material(name,color,kind='plaster',tile=1,emission=0){
  const photo=photographs[kind],f=finish[kind];
  const m=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,vertexShader:vertex,fragmentShader:fragment,uniforms:{...flash,tSun:{value:sun},tBounce:{value:bounce},tFloorShade:{value:floorShade},tBase:{value:photo?.base??textures[kind]},tPattern:{value:textures[kind]},tNormal:{value:photo?.normal??flatNormal},tArm:{value:photo?.arm??plainArm},uPhotoMix:{value:photo?f.mix:0},uPhotoGain:{value:f.gain},uNormal:{value:photo?f.normal:0},uRoughness:{value:f.rough},uMetal:{value:f.metal},uFixturePos:{value:fixturePos},uFixtureCol:{value:fixtureCol},uFixtureCount:fixtureCount,uFixtureZone:{value:fixtureZone},uFixtureRadius:{value:fixtureRadius},uMapSize:{value:new THREE.Vector2(width,depth)},uTint:{value:new THREE.Vector3().setFromColor(new THREE.Color(color))},uTile:{value:tile},uEmission:{value:emission}}});m.name=name;materials[name]={shell:m,prop:m};return m;
 }
 const mat={wall:material('wall',warm?'#c5c2b8':'#c8ceca'),trim:material('trim','#8e9691'),ceiling:material('ceiling','#bfc4c0'),wood:material('wood','#8f7757','wood'),darkwood:material('darkwood','#5c5040','wood'),tile:material('tile',map.id==='apartment'?'#8a8a7e':'#9ca7a0','tile',1),vinyl:material('vinyl','#78908d','vinyl',1),carpet:material('carpet','#566363','carpet',2),metal:material('metal','#78817e','metal'),dark:material('dark','#293330','metal'),white:material('white','#c1c9c1'),cloth:material('cloth',warm?'#72756a':'#586f73','carpet'),blue:material('blue','#597a87'),door:material('door',warm?'#8d7d61':map.id==='clinic'?'#7c9b97':'#667b77','wood'),glass:material('glass','#718c9c','plaster',1,.012),lamp:material('lamp',warm?'#e3cda9':'#dae7e1','plaster',1,.032),red:material('red','#9d4c42'),paper:material('paper','#c9c6b5'),screen:material('screen','#4e6c69','plaster',1,.004)};
 // Painted hollow-core doors keep only a little of the timber grain.
 mat.door.uniforms.uPhotoMix.value=warm?.30:.14;mat.door.uniforms.uNormal.value=warm?.12:.055;mat.door.uniforms.uRoughness.value=.48;
 for(const name of ['white','trim','blue','red']){mat[name].uniforms.uRoughness.value=.46;mat[name].uniforms.uPhotoMix.value*=.45;mat[name].uniforms.uNormal.value=.08;}
 for(const name of ['glass','lamp','screen']){mat[name].uniforms.uPhotoMix.value=0;mat[name].uniforms.uNormal.value=0;mat[name].uniforms.uRoughness.value=name==='lamp'?.6:.2;}
 onProgress(.25);
 function bakeUV(mesh){
  mesh.updateMatrix();const p=mesh.geometry.attributes.position,uv=mesh.geometry.attributes.uv,normals=mesh.geometry.attributes.normal,uv1=new Float32Array(p.count*2),v=new THREE.Vector3(),n=new THREE.Vector3();
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrix);uv1[i*2]=Math.max(0,Math.min(1,v.x/width));uv1[i*2+1]=Math.max(0,Math.min(1,v.z/depth));
   if(uv&&!mesh.material.userData.label){n.fromBufferAttribute(normals,i).transformDirection(mesh.matrix);const nx=Math.abs(n.x),ny=Math.abs(n.y),nz=Math.abs(n.z);uv.setXY(i,ny>nx&&ny>nz?v.x:nx>nz?v.z:v.x,ny>nx&&ny>nz?v.z:v.y);}
  }
  mesh.geometry.setAttribute('uv1',new THREE.BufferAttribute(uv1,2));if(!uv)mesh.geometry.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(p.count*2),2));
 }
 function shape(name,geo,at,m=mat.white,{floor=false,dynamic=false,collision=true,rotation=0}={}){
  const mesh=new THREE.Mesh(geo,m);mesh.name=name;mesh.position.set(...at);if(Array.isArray(rotation))mesh.rotation.set(...rotation);else mesh.rotation.y=rotation;bakeUV(mesh);root.add(mesh);
  if(!dynamic&&collision&&!floor&&!/^(ceiling|window|blind|vent|wall_socket|lamp|sign)/.test(name)){geo.computeBoundingBox();const b=geo.boundingBox.clone().applyMatrix4(mesh.matrix);if(b.min.y<.85&&b.max.y>.15)footprints.push([b.min.x,b.max.x,b.min.z,b.max.z]);}
  if(!dynamic&&collision&&!floor&&!/ceiling|window|blind|vent|wall_socket|lamp|light|sign/.test(name)){geo.computeBoundingBox();const b=geo.boundingBox.clone().applyMatrix4(mesh.matrix);occluders.push([b.min.x,b.max.x,b.min.y,b.max.y,b.min.z,b.max.z]);}
  mesh.userData.floor=floor;mesh.userData.collision=collision;mesh.userData.dynamic=dynamic;if(!dynamic)staticParts.push(mesh);return mesh;
 }
 const box=(name,at,sz,m,options)=>shape(name,new THREE.BoxGeometry(...sz),at,m,options);
 const cylinder=(name,at,r,length,m)=>shape(name,new THREE.CylinderGeometry(r,r,length,12),at,m);
 const floor=box('floor',[width/2,-.09,depth/2],[width,.18,depth],mat.tile,{floor:true});
 box('ceiling',[width/2,h+.05,depth/2],[width,.1,depth],mat.ceiling);
 for(const [id,b,,finish]of plan.rooms)box('floor_'+id,[(b[0]+b[1])/2,.003,(b[2]+b[3])/2],[b[1]-b[0]-.02,.006,b[3]-b[2]-.02],mat[finish],{floor:true});
 function segment(axis,at,a,b){if(b-a<.015)return;const x=axis==='x'?at:(a+b)/2,z=axis==='z'?at:(a+b)/2,w=axis==='x'?.18:b-a,d=axis==='z'?.18:b-a;
  box('wall',[x,h/2,z],[w,h,d],mat.wall);box('skirting',[x,.055,z],[w+.025,.11,d+.025],mat.trim);
  if(map.id==='clinic')box('clinical_wall_guard',[x,.87,z],[w+.055,.085,d+.055],mat.blue);box('ceiling_trim',[x,h-.055,z],[w+.03,.06,d+.03],mat.trim);
 }
 const arrivalPlan=custom?null:getContractArrival(map.id);
 if(!custom){if(arrivalPlan.axis!=='x')segment('x',0,0,depth);segment('x',width,0,depth);
 if(arrivalPlan.axis!=='z')segment('z',0,0,width);segment('z',depth,0,width);}
 function partition(axis,at,a,b,openings,doorId=null){let edge=a;for(const middle of openings){const half=.64;segment(axis,at,edge,middle-half);edge=middle+half;
   const x=axis==='x'?at:middle,z=axis==='z'?at:middle;
   box('door_header',[x,(h+2.16)/2,z],[axis==='x'?.18:1.28,h-2.16,axis==='z'?.18:1.28],mat.wall);
   for(const side of [-1,1])box('door_frame',[axis==='x'?at:middle+side*.65,1.09,axis==='z'?at:middle+side*.65],[axis==='x'?.235:.045,2.18,axis==='z'?.235:.045],mat.trim);
   const id=doorId??'C'+(doors.length+1),name='door_'+id,geo=new THREE.BoxGeometry(axis==='x'?.045:1.20,2.12,axis==='z'?.045:1.20);geo.translate(x,1.06,z);
   shape(name,geo,[0,0,0],mat.door,{dynamic:true});
   const hinge=axis==='x'?[x,0,middle-.6]:[middle-.6,0,z],open=axis==='x'?-176:176,hardware=[];
   for(const side of [-1,1]){
    const plate=new THREE.BoxGeometry(axis==='x'?.012:.055,.19,axis==='z'?.012:.055);plate.translate(axis==='x'?x+side*.029:x+.43,1.0,axis==='z'?z+side*.029:z+.43);hardware.push(plate);
    const handle=new THREE.BoxGeometry(axis==='x'?.055:.16,.025,axis==='z'?.055:.16);handle.translate(axis==='x'?x+side*.05:x+.38,1.025,axis==='z'?z+side*.05:z+.38);hardware.push(handle);
   }
   const hwParts=hardware.map(g=>g.toNonIndexed()),hwGeo=mergeGeometries(hwParts);hwParts.forEach(g=>g.dispose());hardware.forEach(g=>g.dispose());const iron=name+'_iron';shape(iron,hwGeo,[0,0,0],mat.metal,{dynamic:true});
   doors.push({id,kind:'swing',cost:0,at:[x,z],rect:axis==='x'?[x-.12,x+.12,z-.64,z+.64]:[x-.64,x+.64,z-.12,z+.12],tall:2.16,parts:[{name,hinge,open},{name:iron,hinge,open}],bars:[]});
  }segment(axis,at,edge,b);
 }
 for(const spec of plan.partitions)partition(...spec);
 // Append ENTRY after the original C-series so saved interior door identities
 // remain stable while the exterior shell has a real, gated opening.
 if(arrivalPlan)partition(arrivalPlan.axis,0,0,arrivalPlan.axis==='x'?depth:width,[arrivalPlan.axis==='x'?arrivalPlan.doorAt[2]:arrivalPlan.doorAt[0]],'ENTRY');
 function label(text,at,rotation=0,width=.55,height=.12){
  if(typeof document==='undefined')return;
  const c=document.createElement('canvas');c.width=512;c.height=128;const g=c.getContext('2d');g.fillStyle='#b8c1ba';g.fillRect(0,0,512,128);g.fillStyle='#344642';g.font='600 37px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(text,256,65,485);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const m=material('label_'+text,'#ddddce');m.uniforms.tBase.value=t;m.uniforms.tPattern.value=t;m.uniforms.uPhotoMix.value=0;m.uniforms.uNormal.value=0;m.userData.label=true;
  shape('sign',new THREE.PlaneGeometry(width,height),at,m,{rotation,collision:false});
 }
 const furniture=createInteriorFurniture({shape,box,mat,material,addLight}),{desk,chair,cabinet,shelf,bed,sink,sofa,table,plant}=furniture;let siteDressing=null;
 // Room-specific fitted interiors. Centers and door approaches are deliberately
 // kept clear; furniture occupies plausible walls and edges, not arena cover.
 if(custom?.build)siteDressing=custom.build({map,plan,shape,box,mat,material,label,addLight,doors,root,scene,furniture});
 else if(map.id==='apartment'){
  sofa(2.15,5.32);table(2.15,4.0,1,.55,.39);box('television',[1.8,1.12,2.18],[1.1,.63,.06],mat.dark);box('tv_screen',[1.8,1.12,2.14],[1.02,.55,.01],mat.screen);cabinet(4.85,5.45,.75,1.55);plant(.65,2.65);
  bed(1.5,8.2);cabinet(4.95,9.94,1.7,2);table(2.7,9.8,.44,.4,.5);
  cabinet(1.3,12.6,1.6,1.85);box('washer',[4.95,.43,12.5],[.65,.86,.64],mat.white);shape('washer_door',new THREE.CylinderGeometry(.23,.23,.025,24),[4.95,.46,12.16],mat.dark,{rotation:[Math.PI/2,0,0]});
  for(let i=0;i<3;i++)cabinet(9+i*1.15,2.36,1.10,.86,Math.PI);sink(12.7,2.4,Math.PI);cabinet(13.52,5.1,.7,1.96,Math.PI/2,'fridge');table(10.5,5.2,1.1,.6);chair(9.65,5.2,Math.PI/2);
  sink(8.3,9.55);box('mirror',[8.3,1.52,9.86],[.7,.7,.025],mat.glass);box('toilet_cistern',[10.35,.73,9.73],[.42,.55,.2],mat.white);cylinder('toilet_bowl',[10.35,.4,9.35],.23,.37,mat.white);
  bed(13.1,8.25,false);desk(9.1,12.42,0);chair(9.1,11.6);shelf(12.8,12.65,1.4);label('MORROW COURT / 4', [6.85,2.38,.105],0,1.1,.16);
 }else if(map.id==='clinic'){
  desk(2.0,1.2,0,true);box('reception_front',[2,.6,1.72],[2.7,1.2,.22],mat.blue);for(const z of [3.2,4.2,5.2,6.2])chair(.65,z,Math.PI/2,true);plant(4.9,.7);label('NORTHLINE / RECEPTION',[2,.94,1.836],0,1.7,.17);
  bed(10.2,1.15,true);desk(10.5,3.65,0,true);sink(8.1,.55,Math.PI);bed(10.2,5.65,true);cabinet(11.55,6.6,.55,1.7,Math.PI/2);sink(8.1,6.7);
  shelf(14,.35,2.8,0,true);shelf(15.65,4.5,1.4,Math.PI/2,true);cabinet(12.45,5.8,.65,1.8,Math.PI/2);box('coolbox',[14.5,.38,6.75],[.7,.76,.6],mat.white);
  bed(1.2,11.25,true);cabinet(4.75,11.9,.65,1.9,Math.PI/2);sink(4.55,9.6,Math.PI);desk(7,12.45,0,true);sink(9.85,12.35);cabinet(9.9,9.6,.8,1.8,Math.PI);shelf(12.2,12.65,1.5,0,true);cabinet(15.65,10.5,.65,1.8,Math.PI/2);
  label('CONSULTING 01',[9.75,1.8,.11],0,1.3,.14);label('TREATMENT',[2.7,1.8,12.88],Math.PI,1.1,.14);
 }else if(map.id==='office'){
  desk(1.7,1.1);box('reception_front',[1.7,.58,1.62],[2.2,1.16,.18],mat.wood);chair(4.7,1.2,Math.PI);chair(4.7,2.3,Math.PI);plant(.7,4.3);label('BELL & FINCH',[1.7,.92,1.717],0,1.5,.18);
  table(8.7,2.6,2.4,1.05);for(const x of [7.8,8.7,9.6]){chair(x,1.66);chair(x,3.55,Math.PI);}box('meeting_display',[8.7,1.5,.13],[1.45,.84,.055],mat.dark);box('display_face',[8.7,1.5,.095],[1.36,.76,.01],mat.screen);
  shelf(14.2,.38,2.4);cabinet(16.55,2,.65,1.85,Math.PI/2,'files');cabinet(16.55,3.8,.65,1.85,Math.PI/2,'files');
  for(const x of [1.4,4.0,6.6]){desk(x,11.5);chair(x,10.65);}cabinet(.45,8.5,.65,1.7,Math.PI/2,'files');box('printer',[6.8,.9,7.4],[.7,.45,.55],mat.white);box('printer_base',[6.8,.4,7.4],[.75,.8,.6],mat.dark);
  desk(10.3,11.4);chair(10.3,10.55);cabinet(11.85,8,.65,1.8,Math.PI/2);plant(8.85,7.5);sink(13.1,11.65);cabinet(15.5,11.7,1.5,.87);box('coffee_machine',[15.5,1.08,11.7],[.32,.4,.32],mat.dark);shelf(16.65,8.4,.65,Math.PI/2);label('ACCOUNTS',[4.1,1.75,12.08],Math.PI,1.0,.14);
 }else siteDressing=furnishContractSite({map,plan,shape,box,mat,material,label,addLight,furniture});
 // Practical fittings give every room a readable scale and a lived-in purpose.
 const lampDim=material('lamp_dim','#acb3a9','plaster',1,.0015);
 for(const lamp of lights.filter(lamp=>lamp.kind==='ceiling')){const [x,y,z]=lamp.at;const diffuser=lamp.off?lampDim:mat.lamp;box('ceiling_light_frame',[x,y,z],[warm?.33:1.16,.055,warm?.33:.28],mat.trim);box('ceiling_light_diffuser',[x,y-.032,z],[warm?.28:1.08,.012,warm?.28:.21],diffuser);}
 if(!custom)for(const [id,b,title]of plan.rooms){
  box('wall_socket',[b[0]+.12,.30,b[2]+.4],[.028,.09,.13],mat.white);
  box('vent',[b[1]-.55,h-.27,b[3]-.105],[.55,.18,.025],mat.trim);for(let i=0;i<5;i++)box('vent_slit',[b[1]-.55,h-.33+i*.025,b[3]-.125],[.48,.008,.008],mat.dark);
  // Exterior glazing only: a fitted window must never span an interior doorway.
  let window=null;if(b[2]===0)window=[(b[0]+b[1])/2,.12,0,b[1]-b[0]];else if(b[3]===depth)window=[(b[0]+b[1])/2,depth-.12,Math.PI,b[1]-b[0]];else if(b[0]===0)window=[.12,(b[2]+b[3])/2,Math.PI/2,b[3]-b[2]];else if(b[1]===width)window=[width-.12,(b[2]+b[3])/2,-Math.PI/2,b[3]-b[2]];
  // The meeting-room display owns the middle wall bay; the window sits alongside it.
  if(map.id==='office'&&id==='meeting')window=[6.85,.12,0,2.25];
  // A shop or motel can enter directly into a furnished room. Keep its window
  // in a separate wall bay instead of glazing across the physical front door.
  if(window&&arrivalPlan.axis==='z'&&window[1]===.12){
   const entryX=arrivalPlan.doorAt[0],half=Math.min(2,window[3]-1)/2;
   if(window[0]+half>entryX-.77&&window[0]-half<entryX+.77){
    const bays=[[b[0]+.12,entryX-.80],[entryX+.80,b[1]-.12]].filter(([a,c])=>c-a>1.1).sort((a,c)=>(c[1]-c[0])-(a[1]-a[0]));
    window=bays.length?[(bays[0][0]+bays[0][1])/2,.12,0,bays[0][1]-bays[0][0]+.6]:null;
   }
  }
  if(window){const [x,z,rotation,span]=window,wide=Math.min(2,span-1),dx=Math.sin(rotation),dz=Math.cos(rotation);
   box('window_frame',[x,1.55,z],[wide,1.1,.045],mat.dark,{rotation});box('window_glass',[x+dx*.026,1.55,z+dz*.026],[wide-.1,1.0,.01],mat.glass,{rotation});
   for(let i=0;i<7;i++)box('blind_slat',[x+dx*.047,1.13+i*.14,z+dz*.047],[wide-.05,.025,.02],mat.trim,{rotation});
  }
 }
 if(!custom&&!warm){
  for(let x=.6;x<width;x+=.6)box('ceiling_grid',[x,h-.009,depth/2],[.009,.014,depth-.04],mat.trim,{collision:false});
  for(let z=.6;z<depth;z+=.6)box('ceiling_grid',[width/2,h-.010,z],[width-.04,.014,.009],mat.trim,{collision:false});
 }
 const dressing=siteDressing??dressInterior({map,plan,shape,box,mat,material,label,addLight});
 const lastInteriorLight=lights[lights.length-1];
 const arrival=custom?null:createContractArrival({map,box,shape,doors,mat,material,label,addLight});
 fixtureCount.value=lights.length;
 lights.forEach((lamp,i)=>{fixturePos[i].set(...lamp.at);fixtureCol[i].set(...lamp.color);fixtureZone[i].set(...lamp.zone);fixtureRadius[i]=lamp.radius;});
 const lightingBake=lighting.bake({size,occluders,footprints});bounceData.set(lightingBake.bounce);shadowData.set(lightingBake.shadow);bounce.needsUpdate=floorShade.needsUpdate=true;
 const p=plan.power;if(!custom){box('power_panel',[p[0],p[1],p[2]],[.11,.48,.37],mat.metal);box('power_handle',[p[0]-.07,p[1],p[2]],[.045,.18,.06],mat.red);}
 const start=plan.start;if(!custom)label('EXIT',map.id==='office'?[.115,2.34,start[2]]:[start[0],2.34,.115],map.id==='office'?Math.PI/2:0,.42,.14);
 onProgress(.7);
 // Merge static surfaces by finish. Retain actual opaque furniture in the
 // collision/raycast shells, and keep door leaves separate for their hinges.
 const buckets=new Map();for(const mesh of staticParts){const key=mesh.material.uuid+'|'+mesh.userData.floor+'|'+mesh.userData.collision;const list=buckets.get(key)??[];list.push(mesh);buckets.set(key,list);}
 for(const parts of buckets.values()){
  const geometries=parts.map(mesh=>{mesh.updateMatrix();const geo=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();geo.applyMatrix4(mesh.matrix);return geo;}),merged=mergeGeometries(geometries);geometries.forEach(geo=>geo.dispose());
  if(!merged)throw new Error('Contract interior geometry could not be batched.');
  const first=parts[0],mesh=new THREE.Mesh(merged,first.material);mesh.name='shell_'+first.material.name+(first.userData.floor?'_floor':'');mesh.userData={...first.userData};
  for(const part of parts){root.remove(part);part.geometry.dispose();}root.add(mesh);if(mesh.userData.collision)solid.push(mesh);if(mesh.userData.floor)ground.push(mesh);
 }
 root.updateMatrixWorld(true);
 const spaces={corridor:{box:[0,width,0,depth],at:[start[0],1.5,start[2]]}};if(arrival)spaces.arrival={box:[...arrival.bounds],at:[arrival.spawn[0],1.5,arrival.spawn[2]]};
 for(const [id,b]of plan.rooms)spaces[id]={box:[...b],at:[(b[0]+b[1])/2,1.5,(b[2]+b[3])/2]};
 const serviceLights=[{at:[...lastInteriorLight.at],color:[.006,.0065,.0045]},{at:[...plan.corridorLights[1]],color:[.004,.005,.0035]}];
 const meta={night:true,arrival,start:[...start],startYaw:plan.yaw,contractMap:{...map},contractSpots:structuredClone(plan.spots),contractSpawnSpots:structuredClone(plan.spawnSpots??{}),contractRooms:{...plan.labels},spaces,serviceLights,photoMaterials:Object.keys(photographs),dressing,lighting:{fixtures:lights.length,shadowMin:lightingBake.minShadow,shadowMax:lightingBake.maxShadow},exposure:{max:35,key:.18,protect:1.8,noise:.025,black:.025},power:{at:[...p]},doors,ammo:[],crates:[],targets:[],windows:[],sky:[.003,.004,.006],sunDir:[.2,.9,-.3],sunColour:[.72,.82,1],sunScale:0,vertScale:1,bounceSize:size,quick:false};
 if(custom)Object.assign(meta,custom.meta??{},siteDressing?.meta??{});
 onProgress(1);
 return {scene,meta,solid,ground,roots:[root],sunDir:new THREE.Vector3(...meta.sunDir).normalize(),materials,flash,targets:null,light:{sunImage,bounce:bounceData,size,sunCol:new THREE.Vector3()},map};
}
