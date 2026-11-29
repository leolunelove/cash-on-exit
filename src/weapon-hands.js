import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const ASSET='./rig/pistol/scene.gltf',READY_TIME=.4,PISTOL_LENGTH=.217;
const X=new THREE.Vector3(1,0,0),Z=new THREE.Vector3(0,0,1);
const V=()=>new THREE.Vector3(),Q=()=>new THREE.Quaternion();
const clamp=(v,fallback=0)=>Number.isFinite(v)?THREE.MathUtils.clamp(v,0,1):fallback;
let template=null,loading=null;

function vector(value,out,fallback){
 if(value?.isVector3&&[value.x,value.y,value.z].every(Number.isFinite))return out.copy(value);
 if(Array.isArray(value)&&value.length>=3&&value.slice(0,3).every(Number.isFinite))return out.fromArray(value);
 if(value&&[value.x,value.y,value.z].every(Number.isFinite))return out.set(value.x,value.y,value.z);
 return out.copy(fallback);
}
function quaternion(value,out){
 if(value?.isQuaternion)out.copy(value);
 else if(Array.isArray(value)&&value.length>=4&&value.slice(0,4).every(Number.isFinite))out.fromArray(value);
 else if(value&&[value.x,value.y,value.z,value.w].every(Number.isFinite))out.set(value.x,value.y,value.z,value.w);
 else return out.identity();
 return out.lengthSq()>1e-8&&out.toArray().every(Number.isFinite)?out.normalize():out.identity();
}
function sync(root){root.updateWorldMatrix(true,false);root.updateMatrixWorld(true);}

function prepare(gltf){
 if(!gltf?.scene?.isObject3D||!gltf.animations?.length)throw new Error('The original textured arm rig is unavailable.');
 const model=SkeletonUtils.clone(gltf.scene),holder=new THREE.Group();holder.add(model);
 const mixer=new THREE.AnimationMixer(model);mixer.clipAction(gltf.animations[0]).play();mixer.setTime(READY_TIME);sync(holder);
 const bounds=new THREE.Box3();
 model.traverse(mesh=>{
  if(!mesh.isMesh||/arm/i.test(mesh.material?.name??''))return;
  if(mesh.isSkinnedMesh){mesh.skeleton.update();mesh.computeBoundingBox();}
  bounds.expandByObject(mesh);
 });
 const size=bounds.getSize(V()),center=bounds.getCenter(V());
 if(!(size.z>0)||!Number.isFinite(size.z))throw new Error('Cannot measure the original arm rig.');
 const unit=PISTOL_LENGTH/size.z;holder.rotation.y=Math.PI;holder.scale.setScalar(unit);holder.position.set(center.x*unit,-center.y*unit,center.z*unit);
 // Stopping the mixer restores its saved bind values. Cache the authored pose
 // first, then release its bindings without retaining a live animation mixer.
 const posed=SkeletonUtils.clone(holder);mixer.stopAllAction();mixer.uncacheRoot(model);
 const skeletons=new Set();model.traverse(o=>{if(o.isSkinnedMesh)skeletons.add(o.skeleton);});skeletons.forEach(s=>s.dispose());
 sync(posed);return posed;
}

/** Once per training page. A load hook can reuse an existing parsed GLTF;
 * supplied normalized viewmodel holders bypass loading altogether at create. */
export function preloadWeaponHands({load=()=>new GLTFLoader().loadAsync(ASSET)}={}){
 if(template)return Promise.resolve(template);
 if(!loading)loading=Promise.resolve().then(load).then(gltf=>template=prepare(gltf)).catch(error=>{loading=null;throw error;});
 return loading;
}
export const hasWeaponHands=()=>!!template;

function clothMaterial(source){
 const material=source.clone();material.name='held_'+source.name;material.metalness=0;material.metalnessMap=null;material.roughness=.92;
 // Keep the original photographic leather/canvas maps, with dry cloth response
 // rather than the source asset's glossy packed-map low values.
 material.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor = mix(0.68, 1.0, roughnessFactor);');
 };
 material.customProgramCacheKey=()=> 'original-weapon-gloves-dry-v1';return material;
}

/** Independent, anatomically sized copies of the original textured arms.
 *
 * Add root beside the firearm under the same held transform. Pose is either
 * {hands:{left,right}} or {left,right}; each hand accepts position, quaternion,
 * grip and trigger. Positions are weapon-local metres, -Z muzzle / +Y up.
 * Quaternion is a delta from the authored grip, NOT a raw rig-bone rotation.
 * Grip 0 opens all fingers; right trigger 0 indexes safely along the receiver,
 * 1 curls onto the trigger. Optional shoulder/elbow are local IK hints.
 *
 * Geometry and texture maps remain shared. Instances own skeletons and adapted
 * materials only. No animation, pose, visibility or material on source changes.
 */
export function createWeaponHands({source=template,materialAdapter,layer=0,shoulders}={}){
 if(!source?.isObject3D)throw new Error('Call preloadWeaponHands before creating held arms.');
 const root=new THREE.Group();root.name='textured_weapon_hands';root.userData.weaponHands=true;root.layers.set(layer);
 const model=SkeletonUtils.clone(source);model.visible=true;root.add(model);
 const rest=[],skeletons=new Set(),materials=new Map(),ownedMaterials=new Set(),meshes=[];
 let disposed=false;
 model.traverse(object=>{
  object.layers.set(layer);
  if(object.isBone)rest.push({bone:object,p:object.position.clone(),q:object.quaternion.clone(),s:object.scale.clone()});
  if(!object.isMesh)return;
  const sources=Array.isArray(object.material)?object.material:[object.material];
  object.visible=object.isSkinnedMesh&&sources.some(material=>/arm/i.test(material?.name??''));
  object.userData.weaponHandsResource=true;object.frustumCulled=false;object.castShadow=false;object.receiveShadow=false;
  if(object.isSkinnedMesh)skeletons.add(object.skeleton);
  if(!object.visible)return;
  const adapted=sources.map(sourceMaterial=>{
   if(!materials.has(sourceMaterial)){
    const material=materialAdapter?.(sourceMaterial,{mesh:object,slot:'arms'})??clothMaterial(sourceMaterial);
    materials.set(sourceMaterial,material);if(material!==sourceMaterial)ownedMaterials.add(material);
   }
   return materials.get(sourceMaterial);
  });
  object.material=Array.isArray(object.material)?adapted:adapted[0];meshes.push(object);
 });
 sync(root);
 const hands={},debug={left:{},right:{}},rootQ=Q(),parentQ=Q(),deltaQ=Q(),worldQ=Q(),turnQ=Q();
 const rootScale=V(),shoulder=V(),wristTarget=V(),target=V(),offset=V(),axis=V(),bend=V(),elbow=V(),from=V(),to=V(),at=V(),childAt=V(),clampedTarget=V();
 const defaults={left:V().set(0,-.075,-.27),right:V().set(0,-.09,-.035)};
 for(const [side,prefix,names]of [[-1,'L',['L_arm_00','L_elbow_01','L_wrist_03']],[1,'R',['R_arm_025','R_elbow_026','R_wrist_028']]]){
  const key=side<0?'left':'right',[upper,lower,wrist]=names.map(name=>model.getObjectByName(name));
  if(!upper||!lower||!wrist){dispose();throw new Error('The supplied source does not contain both original arm chains.');}
  const fingers=rest.filter(({bone})=>bone.name.startsWith(prefix+'_')&&/(thumb|point|middle|ring|pink)[123]_/.test(bone.name));
  // The support hand was authored around the firing hand. Curl its individual
  // phalanges slightly farther for a standalone fore-end or magazine grip.
  const closed=fingers.map(item=>{
   const q=item.q.clone(),match=item.bone.name.match(/(thumb|point|middle|ring|pink)([123])_/),finger=match[1],joint=Number(match[2]);
   if(side<0&&finger!=='thumb'&&joint>1)q.multiply(Q().setFromAxisAngle(X,joint===2?-.25:-.18));
   return {...item,q,finger,joint};
  });
  for(const item of closed)item.bone.quaternion.copy(item.q);sync(root);
  const a=upper.getWorldPosition(V()).distanceTo(lower.getWorldPosition(V())),b=lower.getWorldPosition(V()).distanceTo(wrist.getWorldPosition(V()));
  const wristQ=wrist.getWorldQuaternion(Q()),wristAt=wrist.getWorldPosition(V());
  // Middle/ring middle and distal joints enclose the actual grip centre. This
  // measured offset makes rotating the wrist keep its palm on the anchor.
  const enclosing=[];model.traverse(o=>{if(o.isBone&&o.name.startsWith(prefix+'_')&&/(middle|ring)[24]_/.test(o.name))enclosing.push(o);});
  const palm=V();for(const bone of enclosing)palm.add(bone.getWorldPosition(V()));palm.divideScalar(enclosing.length||1);
  const palmOffset=palm.sub(wristAt).applyQuaternion(wristQ.clone().invert());
  const shoulderAt=V().set(side<0?-.20:.18,-.27,side<0?.22:.35);vector(shoulders?.[key],shoulderAt,shoulderAt);
  hands[key]={side,upper,elbow:lower,wrist,fingers:closed,a,b,wristQ,palmOffset,shoulder:shoulderAt,contact:V(),target:V(),contactDistance:0,clamped:false,grip:1,trigger:0};
 }
 // Capture source bone poses separately from the closed-grip deltas above.
 function restore(){for(const {bone,p,q,s}of rest){bone.position.copy(p);bone.quaternion.copy(q);bone.scale.copy(s);}}
 function orient(bone,desired){bone.parent.getWorldQuaternion(parentQ).invert();bone.quaternion.copy(parentQ.multiply(desired));bone.updateWorldMatrix(false,true);}
 function aim(bone,child,desired){
  bone.getWorldPosition(at);child.getWorldPosition(childAt);from.copy(childAt).sub(at).normalize();to.copy(desired).sub(at).normalize();
  bone.getWorldQuaternion(worldQ);turnQ.setFromUnitVectors(from,to).multiply(worldQ);orient(bone,turnQ);
 }
 function solve(key,pose={}){
  const hand=hands[key],scale=Math.abs(rootScale.x)||1;
  const grip=clamp(pose.grip,1),trigger=clamp(pose.trigger,0);
  vector(pose.position,target,defaults[key]);root.localToWorld(target);hand.target.copy(target);
  quaternion(pose.quaternion,deltaQ);worldQ.copy(rootQ).multiply(deltaQ).multiply(hand.wristQ);
  const desiredWristQ=worldQ.clone();offset.copy(hand.palmOffset).multiplyScalar(scale).applyQuaternion(desiredWristQ);wristTarget.copy(target).sub(offset);
  vector(pose.shoulder,shoulder,hand.shoulder);root.localToWorld(shoulder);
  const a=hand.a*scale,b=hand.b*scale,maxReach=a+b-.002*scale;
  // A small shoulder advance is anatomically preferable to stretching a bone
  // when the support hand reaches a long fore-end, charging handle or bolt.
  axis.copy(wristTarget).sub(shoulder);const beyond=Math.max(0,axis.length()-maxReach*.96);
  if(beyond>0&&!pose.shoulder)shoulder.addScaledVector(axis.normalize(),Math.min(.16*scale,beyond));
  hand.upper.parent.updateWorldMatrix(true,false);hand.upper.position.copy(hand.upper.parent.worldToLocal(shoulder.clone()));hand.upper.updateWorldMatrix(false,true);
  axis.copy(wristTarget).sub(shoulder);const distance=axis.length();
  if(distance<1e-7)axis.set(0,0,-1).applyQuaternion(rootQ);else axis.divideScalar(distance);
  const length=THREE.MathUtils.clamp(distance,Math.abs(a-b)+.002*scale,maxReach);
  clampedTarget.copy(shoulder).addScaledVector(axis,length);
  if(pose.elbow){vector(pose.elbow,bend,hand.shoulder);root.localToWorld(bend);bend.sub(shoulder);}
  else bend.set(hand.side*.72,-1,.06).applyQuaternion(rootQ);
  bend.addScaledVector(axis,-bend.dot(axis));if(bend.lengthSq()<1e-8)bend.set(hand.side,0,0).applyQuaternion(rootQ);bend.normalize();
  const along=(a*a-b*b+length*length)/(2*length),height=Math.sqrt(Math.max(0,a*a-along*along));
  elbow.copy(shoulder).addScaledVector(axis,along).addScaledVector(bend,height);
  aim(hand.upper,hand.elbow,elbow);aim(hand.elbow,hand.wrist,clampedTarget);orient(hand.wrist,desiredWristQ);
  for(const item of hand.fingers){
   let opening=1-grip;if(hand.side>0&&item.finger==='point')opening=Math.max(opening,1-trigger);
   const thumb=item.finger==='thumb';
   const angle=opening*(thumb?(item.joint===1?.24:.38):(item.joint===1?.16:item.joint===2?.92:1.0));
   item.bone.quaternion.copy(item.q).multiply(turnQ.setFromAxisAngle(thumb&&item.joint===1?Z:X,angle*(thumb&&item.joint===1?hand.side:1)));
  }
  hand.wrist.updateWorldMatrix(false,true);hand.wrist.getWorldPosition(hand.contact);hand.contact.add(offset);
  hand.contactDistance=hand.contact.distanceTo(target);hand.clamped=Math.abs(distance-length)>.001*scale;hand.grip=grip;hand.trigger=trigger;
  Object.assign(debug[key],{contactDistance:hand.contactDistance,clamped:hand.clamped,grip,trigger,upperLength:a,forearmLength:b});
 }
 function update(pose={},dt=0){
  if(disposed)return false;
  restore();sync(root);root.getWorldQuaternion(rootQ);root.getWorldScale(rootScale);
  const targets=pose.hands??pose;solve('right',targets.right);solve('left',targets.left);
  sync(root);for(const skeleton of skeletons)skeleton.update();return true;
 }
 function reset(){if(disposed)return;restore();sync(root);for(const skeleton of skeletons)skeleton.update();}
 function dispose(){if(disposed)return;disposed=true;root.removeFromParent();for(const material of ownedMaterials)material.dispose();for(const skeleton of skeletons)skeleton.dispose();ownedMaterials.clear();skeletons.clear();}
 update();
 return {root,hands,meshes,debug,update,reset,dispose,get disposed(){return disposed;}};
}
