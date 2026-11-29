import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';
import {createLens} from '../src/lens.js';
import {projectBodycam,unprojectBodycam,hipWeaponPosition,alignWeaponSights,trainingWeaponSights,PISTOL_SIGHTS,lensHalfAngle} from '../src/weapon-framing.js';
import {AIRSOFT_WEAPONS,PAINTBALL_WEAPONS} from '../src/training-modes.js';
import {makeMarker} from '../src/paintball-models.js';
import {createOriginalPistolProp} from '../src/contract-weapon.js';
import {loadPistolFixture} from './pistol-fixture.mjs';

const makeRig=await loadPistolFixture(),source=fs.readFileSync(new URL('../src/viewmodel.js',import.meta.url),'utf8');
const placement=source.slice(source.indexOf('    vm.aimT +='),source.indexOf('    if (vm.laid)'));
assert.ok(placement.includes('hands.position.copy(base)'));
function cameraFor(aspect,half=62){
 const camera=new THREE.PerspectiveCamera(100,aspect,.05,400),lens=createLens({}, {halfAngle:half});lens.resize(Math.round(720*aspect),720);
 camera.userData.bodycamLens=lens;camera.fov=lens.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);return camera;
}
function held({aspect=16/9,aim=0,tilted=false,ahead=9,lower=0,recoil=0,reloading=false}={}){
 const asset=makeRig(),camera=cameraFor(aspect);camera.position.set(2,1.5,3);
 if(tilted)camera.rotation.set(.46,.38,.17,'YXZ');camera.updateMatrixWorld(true);
 const rig={aiming:aim>0,vel:new THREE.Vector3(),stride:0,down:0,yawVel:0,bodyRoll:tilted?.17:0,strafe:0};
 const context={THREE,vm:{...asset.vm,aimT:aim,reloading,lower},rig,camera,hands:asset.hands,dt:.1,time:1.1,v:null,pitch:tilted?.65:0,yaw:tilted?.5:0,rec:recoil,back:0,tuck:0,close:0,turn:0,shells:[],
  e:new THREE.Euler(0,0,0,'YXZ'),q:new THREE.Quaternion(),base:new THREE.Vector3(),off:new THREE.Vector3(),fwd:new THREE.Vector3(),framedReady:new THREE.Vector3(),sightOffset:new THREE.Vector3(),recoilAxis:new THREE.Vector3(1,0,0),sightRotation:new THREE.Quaternion(),cameraQ:new THREE.Quaternion(),bodyQ:new THREE.Quaternion(),aimQ:new THREE.Quaternion(),
  ray:{set(){},intersectObjects(){return ahead===9?[]:[{distance:ahead}];}},hipWeaponPosition,alignWeaponSights,PISTOL_SIGHTS};
 vm.createContext(context);new vm.Script(placement,{filename:'viewmodel-placement'}).runInContext(context);asset.hands.updateMatrixWorld(true);
 const project=point=>projectBodycam(camera.worldToLocal(asset.hands.localToWorld(point.clone())),aspect,lensHalfAngle(camera));
 return{...context,asset,project};
}

test('inverse bodycam projection places hip anchors consistently across wide, square and portrait views',()=>{
 for(const aspect of [21/9,16/9,4/3,1,9/16])for(const degrees of [35,47,62]){
  const camera=cameraFor(aspect,degrees),half=lensHalfAngle(camera),point=unprojectBodycam(.16,-.46,.4,aspect,half),screen=projectBodycam(point,aspect,half);
  assert.ok(screen.distanceTo(new THREE.Vector2(.16,-.46))<1e-10);assert.equal(point.z,-.4);assert.ok(point.toArray().every(Number.isFinite));
  // Compare against the actual perspective camera plus the lens shader's
  // output-to-source equation, independently of projectBodycam's inverse.
  const q=new THREE.Vector2(screen.x,screen.y/aspect),radius=q.length(),k=Math.tan(radius*half)/(camera.userData.bodycamLens.uniforms.lens.uSrcTan.value*radius),shaderSource=new THREE.Vector2(q.x*k,q.y*k*aspect),sourcePoint=point.clone().project(camera);
  assert.ok(shaderSource.distanceTo(new THREE.Vector2(sourcePoint.x,sourcePoint.y))<1e-10);
  if(aspect<1)assert.ok(Math.abs(half-THREE.MathUtils.degToRad(degrees)*camera.userData.bodycamLens.uniforms.lens.uAspect.value)<1e-12);
 }
});

test('actual original pistol placement raises the hip view while retaining native geometry inside the frame',()=>{
 for(const aspect of [16/9,9/16]){
  const f=held({aspect}),screen=f.project(new THREE.Vector3());assert.ok(Math.abs(screen.x-.16)<.01);assert.ok(Math.abs(screen.y+.46)<.02);
  if(aspect>1){const before=projectBodycam(new THREE.Vector3(.025,-.165,-.4),aspect,lensHalfAngle(f.camera));assert.ok(screen.y>before.y+.15,'hip placement is visibly higher in landscape');}
  const gun=createOriginalPistolProp(f.asset.vm);for(const mesh of gun.children){const a=mesh.geometry.attributes.position;for(let i=0;i<a.count;i++){const projected=f.project(new THREE.Vector3().fromBufferAttribute(a,i));assert.ok(Math.abs(projected.x)<.95&&projected.y>-.98&&projected.y<.6,'native pistol remains within the usable picture');}}
  assert.deepEqual(f.asset.vm.gun.size,f.vm.gun.size);assert.equal(f.asset.holder.scale.x,f.vm.unit);
 }
});

test('settled original sights stay at the image centre despite camera/body pitch lag and lean',()=>{
 for(const aspect of [16/9,9/16])for(const tilted of [false,true]){
  const f=held({aspect,aim:1,tilted});for(const at of [PISTOL_SIGHTS.rear,PISTOL_SIGHTS.front])assert.ok(f.project(new THREE.Vector3(...at)).length()<1e-10);
  // Independently measure the authored front post, not just the calibration.
  const slide=createOriginalPistolProp(f.asset.vm).children.find(m=>m.name==='slide_beretta_0'),a=slide.geometry.attributes.position,vertices=[];
  for(let i=0;i<a.count;i++)if(a.getZ(i)<-.06&&Math.abs(a.getX(i))<.006)vertices.push(new THREE.Vector3().fromBufferAttribute(a,i));
  const top=Math.max(...vertices.map(v=>v.y)),cap=vertices.filter(v=>v.y>top-1e-7);
  const post=new THREE.Vector3((Math.min(...cap.map(v=>v.x))+Math.max(...cap.map(v=>v.x)))/2,top,(Math.min(...cap.map(v=>v.z))+Math.max(...cap.map(v=>v.z)))/2);
  assert.ok(f.project(post).length()<.00002,'measured photographic asset front sight projects within a fraction of a pixel');
 }
});

test('wall tuck, holstering, recoil and reload transition remain active after framing',()=>{
 const clear=held({aim:1}),wall=held({aim:1,ahead:.23}),holstered=held({aim:1,lower:1.5}),recoiling=held({aim:1,recoil:.14}),reload=held({aim:1,reloading:true});
 assert.ok(wall.vm.wall.tuck>.5&&wall.vm.wall.close>.5);assert.ok(wall.camera.worldToLocal(wall.hands.position.clone()).y<clear.camera.worldToLocal(clear.hands.position.clone()).y-.1);
 assert.ok(holstered.camera.worldToLocal(holstered.hands.position.clone()).y<-.6);assert.ok(recoiling.project(new THREE.Vector3(...PISTOL_SIGHTS.front)).length()>.01);
 assert.ok(reload.vm.aimT<.5);assert.ok(reload.hands.position.toArray().every(Number.isFinite));
});

test('all training sight lines centre on aim while paintball retains an off-axis focus position',()=>{
 for(const aspect of [16/9,9/16])for(const weapon of AIRSOFT_WEAPONS){
  const camera=cameraFor(aspect,35),position=new THREE.Vector3(),rotation=new THREE.Quaternion(),sights=trainingWeaponSights(weapon);
  alignWeaponSights(sights,.34,position,rotation);
  for(const point of [sights.rear,sights.front])assert.ok(projectBodycam(new THREE.Vector3(...point).applyQuaternion(rotation).add(position),aspect,lensHalfAngle(camera)).length()<1e-10);
  const marker=hipWeaponPosition(camera,.37,new THREE.Vector3(),.40,-.62),focus=projectBodycam(marker,aspect,lensHalfAngle(camera));assert.ok(focus.distanceTo(new THREE.Vector2(.40,-.62))<1e-10);
 }
});

test('production training placement centres every issued sight and keeps paint focus off-axis',()=>{
 const training=fs.readFileSync(new URL('../src/paintball.js',import.meta.url),'utf8');
 const block=training.slice(training.indexOf('  const sight=mode.paint?0:aim;'),training.indexOf('  const scoped='));assert.ok(block.includes('holder.quaternion'));
 for(const aspect of [16/9,9/16])for(const paint of [false,true])for(const w of paint?[AIRSOFT_WEAPONS[2]]:AIRSOFT_WEAPONS){
  const camera=cameraFor(aspect,53),holder=new THREE.Group(),position=new THREE.Vector3(),rotation=new THREE.Quaternion();camera.add(holder);
  alignWeaponSights(trainingWeaponSights(w),.34,position,rotation);
  const context={THREE,mode:{paint},aim:1,camera,lens:camera.userData.bodycamLens,holder,hipFrame:new THREE.Vector3(),weaponMotion:new THREE.Quaternion(),weaponEuler:new THREE.Euler(),sightFrames:[{position,rotation}],p:{stage:0},w,rig:{stride:0,roll:.2},recoil:0,reload:0,swap:0,wipeLift:0,time:1.3,hipWeaponPosition};
  vm.createContext(context);new vm.Script(block,{filename:'training-placement'}).runInContext(context);
  if(paint){const screen=projectBodycam(holder.position,aspect,lensHalfAngle(camera));assert.ok(screen.distanceTo(new THREE.Vector2(.30,-.74))<1e-10,'paintball focus never aligns the marker to the eye');}
  else for(const at of Object.values(trainingWeaponSights(w))){const screen=projectBodycam(new THREE.Vector3(...at).applyQuaternion(holder.quaternion).add(holder.position),aspect,lensHalfAngle(camera));assert.ok(screen.length()<1e-10);}
 }
});

test('actual paintball hopper stays below the aiming area at hip and focus without scaling the marker',()=>{
 const training=fs.readFileSync(new URL('../src/paintball.js',import.meta.url),'utf8'),block=training.slice(training.indexOf('  const sight=mode.paint?0:aim;'),training.indexOf('  const scoped='));
 const marker=makeMarker(PAINTBALL_WEAPONS[0],undefined,{hands:true}),hopper=marker.userData.hopper,point=new THREE.Vector3();
 for(const aspect of [16/9,570/720,9/16])for(const aim of [0,1]){
  const camera=cameraFor(aspect,53),holder=new THREE.Group();holder.add(marker);
  const context={THREE,mode:{paint:true},aim,camera,lens:camera.userData.bodycamLens,holder,hipFrame:new THREE.Vector3(),weaponMotion:new THREE.Quaternion(),weaponEuler:new THREE.Euler(),sightFrames:[{position:new THREE.Vector3(),rotation:new THREE.Quaternion()}],p:{stage:0},w:PAINTBALL_WEAPONS[0],rig:{stride:0,roll:0},recoil:0,reload:0,swap:0,wipeLift:0,time:0,hipWeaponPosition};
  vm.createContext(context);new vm.Script(block).runInContext(context);holder.updateMatrixWorld(true);let top=1,bottom=0;const a=hopper.geometry.attributes.position;
  for(let i=0;i<a.count;i++){point.fromBufferAttribute(a,i).applyMatrix4(hopper.matrixWorld);const y=(1-projectBodycam(point,aspect,lensHalfAngle(camera)).y)/2;top=Math.min(top,y);bottom=Math.max(bottom,y);}
  const muzzle=(1-projectBodycam(point.set(0,.027,-.739).applyMatrix4(marker.matrixWorld),aspect,lensHalfAngle(camera)).y)/2;
  assert.ok(top>.44,`hopper top ${top} leaves the upper aiming area clear`);assert.ok(bottom<.75);assert.ok(muzzle>.65&&muzzle<.71,`muzzle ${muzzle} stays in the lower third`);
  if(aspect>1)assert.ok(top<.48&&bottom<.66,'landscape hopper has a restrained lower-right footprint');assert.equal(marker.scale.x,1);
 }
 marker.traverse(o=>{if(o.isMesh)o.geometry.dispose();});
});

test('training resize handles hidden or narrow drawing buffers without invalid camera projection',()=>{
 const training=fs.readFileSync(new URL('../src/paintball.js',import.meta.url),'utf8'),block=training.slice(training.indexOf('function resize(){'),training.indexOf("window.addEventListener('resize',resize)"));
 const camera=cameraFor(16/9),renderer={width:0,height:0,setSize(w,h){assert.ok(w>=1&&h>=1);this.width=w;this.height=h;},getDrawingBufferSize(out){return out.set(Math.floor(this.width*.75),Math.floor(this.height*.75));}};
 const context={THREE,camera,lens:camera.userData.bodycamLens,renderer,innerWidth:0,innerHeight:0};vm.createContext(context);new vm.Script(block).runInContext(context);
 for(const[w,h]of [[0,0],[1,16],[1280,720]]){context.innerWidth=w;context.innerHeight=h;context.resize();assert.ok(Number.isFinite(camera.aspect)&&camera.aspect>0);assert.ok(camera.projectionMatrix.elements.every(Number.isFinite));}
 assert.equal(camera.aspect,16/9);
});
