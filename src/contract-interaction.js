import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const TIMING={
 'weapon-case':{duration:1.4,commit:.90},
 'barrier-repair':{duration:1.30,commit:.88},
 door:{duration:.75,commit:.30},
};
const smooth=value=>{const t=THREE.MathUtils.clamp(value,0,1);return t*t*(3-2*t);};
const ramp=(time,start,end)=>smooth((time-start)/(end-start));
const V=()=>new THREE.Vector3();
const Q=()=>new THREE.Quaternion();
const UP=new THREE.Vector3(0,1,0),RIGHT=new THREE.Vector3(1,0,0),FORWARD=new THREE.Vector3(0,0,-1);

/** Physical, interruptible hand actions, using a private skeleton cloned from
 * the already loaded textured viewmodel. Geometry/maps/materials remain shared
 * with that rig, including its room-light and exposure updates.
 *
 * Call update after vm.update. During a visible reach this temporarily hides
 * vm.hands; root should apply normal weapon visibility before this update.
 * Blend lower into the normal holster amount before vm.update when possible.
 * reset cancels without calling either callback. Movement/camera are never set.
 */
export function createContractInteraction({world={},vm={},rig={},camera,audio}={}){
 const root=new THREE.Group();root.name='physical_interaction';root.visible=false;root.layers.set(1);
 const source=vm.hands?.children?.[0],originalVisible=()=>vm.hands?.visible??true;
 let clone=null,arms=[],ownedSkeletons=new Set(),rest=[];
 let action=null,elapsed=0,disposed=false,committed=false,lower=0,handlePress=0,hidden=false,restoreVisible=true,contactDistance=0;
 const bodyQ=Q(),lookQ=Q(),axisQ=Q(),parentQ=Q(),currentQ=Q(),rotationQ=Q();
 const cameraAt=V(),contact=V(),right=V(),forward=V(),temporary=V(),offset=V(),shoulder=V(),wristTarget=V(),desiredElbow=V();
 const gripLook=Q(),facingMatrix=new THREE.Matrix4(),targetNormal=V(),lookTarget=V();
 const braceAxis=V(),boardNormal=V(),repairPoint=V();
 const boneAt=V(),axis=V(),bend=V(),from=V(),to=V(),clampedTarget=V();
 const poseEuler=new THREE.Euler(0,0,0,'YXZ');

 if(source?.isObject3D&&world.scene?.add&&camera?.isObject3D){
  clone=SkeletonUtils.clone(source);clone.visible=true;root.add(clone);world.scene.add(root);
  clone.traverse(object=>{
   object.layers.set(1);
   if(object.isBone)rest.push({bone:object,p:object.position.clone(),q:object.quaternion.clone(),s:object.scale.clone()});
   if(object.isMesh){
    const material=Array.isArray(object.material)?object.material[0]:object.material;
    object.visible=object.isSkinnedMesh&&/arm/i.test(material?.name??'');object.frustumCulled=false;object.castShadow=false;object.receiveShadow=false;
    if(object.isSkinnedMesh)ownedSkeletons.add(object.skeleton);
   }
  });
  root.updateMatrixWorld(true);
  for(const side of [-1,1]){
   const prefix=side<0?'L':'R',upper=clone.getObjectByName(prefix==='L'?'L_arm_00':'R_arm_025');
   const elbow=clone.getObjectByName(prefix==='L'?'L_elbow_01':'R_elbow_026');
   const wrist=clone.getObjectByName(prefix==='L'?'L_wrist_03':'R_wrist_028');
   if(!upper||!elbow||!wrist)continue;
   const a=upper.getWorldPosition(V()).distanceTo(elbow.getWorldPosition(V())),b=elbow.getWorldPosition(V()).distanceTo(wrist.getWorldPosition(V()));
   const fingers=rest.filter(({bone})=>bone.name.startsWith(prefix+'_')&&/(thumb|point|middle|ring|pink)[123]_/.test(bone.name));
   arms.push({side,upper,elbow,wrist,a,b,fingers,wristQ:wrist.getWorldQuaternion(Q()),contact:V(),grip:0});
  }
  // A partial/foreign rig can still provide a useful timed interaction. Do not
  // display an incomplete skeleton or invent a second set of unmatched arms.
  if(arms.length!==2){root.removeFromParent();clone=null;arms=[];}
 }

 function point(value,out){
  if(typeof value==='function')return point(value(),out);
  if(value?.isVector3)return out.copy(value);
  if(Array.isArray(value)&&value.length>=3)return out.set(Number(value[0])||0,Number(value[1])||0,Number(value[2])||0);
  if(value?.isObject3D){value.updateWorldMatrix(true,false);return value.getWorldPosition(out);}
  if(value?.point)return point(value.point,out);
  if(value&&Number.isFinite(value.x)&&Number.isFinite(value.y)&&Number.isFinite(value.z))return out.set(value.x,value.y,value.z);
  return null;
 }
 function readTarget(){
  if(!action)return false;
  if(action.local&&action.leaf){action.leaf.updateWorldMatrix(true,false);contact.copy(action.local);action.leaf.localToWorld(contact);return true;}
  if(point(action.target,contact))return true;
  const at=action.door?.at;if(at){contact.set(at[0],1.04,at[1]);return true;}
  return false;
 }
 function unhide(){if(hidden&&vm.hands){vm.hands.visible=restoreVisible;hidden=false;}}
 function hide(){if(!vm.hands)return;if(!hidden){restoreVisible=originalVisible();hidden=true;}vm.hands.visible=false;}
 function clearPickup(){
  if(!action?.pickup)return;action.pickup.root.removeFromParent();action.pickup.skeletons.forEach(skeleton=>skeleton.dispose());action.pickup=null;
 }
 function preparePickup(source,grip){
  if(!source?.isObject3D||!clone)return null;source.updateWorldMatrix(true,true);
  const carried=new THREE.Group();carried.name='carried_case_weapon';carried.visible=false;root.add(carried);
  const model=SkeletonUtils.clone(source),skeletons=new Set();model.position.set(0,0,0);model.quaternion.identity();model.scale.setScalar(1);model.visible=true;carried.add(model);
  model.traverse(object=>{object.layers.set(1);if(object.isMesh){object.frustumCulled=false;object.castShadow=false;object.receiveShadow=false;}if(object.isSkinnedMesh)skeletons.add(object.skeleton);});
  const at=source.getWorldPosition(V()),q=source.getWorldQuaternion(Q()),scale=source.getWorldScale(V()),localGrip=point(grip??source.userData.pickupGrip,V())??new THREE.Vector3(0,-.095,-.04);
  return {root:carried,at,q,scale,grip:localGrip,contact:localGrip.clone().applyMatrix4(source.matrixWorld),skeletons};
 }
 function reset(){
  clearPickup();action=null;elapsed=0;committed=false;lower=handlePress=contactDistance=0;root.visible=false;unhide();vm.interactionLower=0;
 }
 function start(kind,options={}){
  if(kind&&typeof kind==='object'){options=kind;kind=options.kind;}
  const {target,door,contact:selection,normal,pickup,pickupGrip,onCommit,onComplete}=options;
  if(disposed||action||!TIMING[kind])return false;
  elapsed=0;committed=false;lower=handlePress=contactDistance=0;
  const chosen=selection??(target?.leaf?target:null);
  action={kind,...TIMING[kind],target:target??chosen,door,normal,onCommit,onComplete,mode:chosen?.mode??'push',local:null,leaf:null,normalLeaf:null,localNormal:null,pickup:kind==='weapon-case'?preparePickup(pickup,pickupGrip):null};
  // Explicit moving targets own their transform; a static point on a door is
  // captured in its leaf's space so it follows the real hinge after contact.
  if(door&&typeof target!=='function'&&!target?.isObject3D&&point(target??chosen,contact)){
   // A paired cargo door must retain the selected leaf. Legacy callers with a
   // bare point choose the nearest panel, never simply the first metadata part.
   const panels=(door.parts??[]).map(part=>part.mesh).filter(mesh=>mesh&&!/_iron$/.test(mesh.name));
   const nearest=panels.map(mesh=>{mesh.updateWorldMatrix(true,false);mesh.geometry?.computeBoundingBox();const local=mesh.worldToLocal(contact.clone());return{mesh,distance:mesh.geometry?.boundingBox?.distanceToPoint(local)??Infinity};}).sort((a,b)=>a.distance-b.distance)[0]?.mesh;
   const leaf=chosen?.leaf??nearest;
   if(leaf){leaf.updateWorldMatrix(true,false);action.leaf=leaf;action.local=leaf.worldToLocal(contact.clone());}
  }
  if(!normal&&chosen?.normal){const leaf=chosen.part?.mesh??chosen.leaf;if(leaf){leaf.updateWorldMatrix(true,false);action.normalLeaf=leaf;action.localNormal=chosen.normal.clone().transformDirection(leaf.matrixWorld.clone().invert());}}
  return true;
 }
 function worldQuaternion(bone,desired){bone.parent.getWorldQuaternion(parentQ).invert();bone.quaternion.copy(parentQ.multiply(desired));bone.updateWorldMatrix(false,true);}
 function aim(bone,child,wanted){
  bone.getWorldPosition(boneAt);child.getWorldPosition(temporary);from.copy(temporary).sub(boneAt).normalize();to.copy(wanted).sub(boneAt).normalize();
  bone.getWorldQuaternion(currentQ);rotationQ.setFromUnitVectors(from,to).multiply(currentQ);worldQuaternion(bone,rotationQ);
 }
 function solve(arm,palm,reach,grip,turn,palmDown){
  // The shoulder follows the wearer, never the target. A modest forward reach
  // moves the sleeve from behind the lens; bone lengths remain unchanged.
  // Keep the open sleeve cuff below a downward-looking chest camera. Higher
  // anchors exposed the cut upper-arm edge as a dark near-plane triangle.
  shoulder.set(arm.side*.17,-.41,.06-.25*reach).applyQuaternion(bodyQ).add(cameraAt);
  arm.upper.parent.updateWorldMatrix(true,false);arm.upper.position.copy(arm.upper.parent.worldToLocal(shoulder.clone()));arm.upper.updateWorldMatrix(false,true);
  const wristQ=gripLook.clone().multiply(arm.wristQ);
  if(palmDown)wristQ.premultiply(axisQ.setFromAxisAngle(right,palmDown));
  if(turn)wristQ.premultiply(axisQ.setFromAxisAngle(forward,turn*arm.side));
  // The wrist is a palm-length behind the physical contact, not at the handle
  // itself. The original textured fingers then surround the object.
  offset.set(0,0,-.112).applyQuaternion(wristQ);wristTarget.copy(palm).sub(offset);
  axis.copy(wristTarget).sub(shoulder);const distance=axis.length();axis.normalize();const length=Math.max(.045,Math.min(arm.a+arm.b-.001,distance));
  clampedTarget.copy(shoulder).addScaledVector(axis,length);
  bend.set(arm.side*.6,-1,.12).applyQuaternion(bodyQ);bend.addScaledVector(axis,-bend.dot(axis)).normalize();
  if(bend.lengthSq()<.01)bend.copy(right).multiplyScalar(arm.side);
  const along=(arm.a*arm.a-arm.b*arm.b+length*length)/(2*length),height=Math.sqrt(Math.max(0,arm.a*arm.a-along*along));
  desiredElbow.copy(shoulder).addScaledVector(axis,along).addScaledVector(bend,height);
  aim(arm.upper,arm.elbow,desiredElbow);aim(arm.elbow,arm.wrist,clampedTarget);worldQuaternion(arm.wrist,wristQ);
  for(const item of arm.fingers){
   const thumb=/thumb/.test(item.bone.name),hinge=/[23]_/.test(item.bone.name),opening=(1-grip)*(thumb?.18:hinge?.70:.13);
   item.bone.quaternion.copy(item.q).multiply(axisQ.setFromAxisAngle(thumb?FORWARD:RIGHT,opening*(thumb?arm.side:1)));
  }
  arm.wrist.updateWorldMatrix(false,true);arm.wrist.getWorldPosition(arm.contact);arm.contact.add(offset);arm.grip=grip;
 }
 function localPoint(x,y,z,out=V()){return out.set(x,y,z).applyQuaternion(bodyQ).add(cameraAt);}
 function pose(){
  if(!clone||!camera||!readTarget())return;
  camera.updateWorldMatrix(true,false);camera.getWorldPosition(cameraAt);camera.getWorldQuaternion(lookQ);
  poseEuler.setFromQuaternion(lookQ,'YXZ');bodyQ.setFromEuler(new THREE.Euler(0,Number.isFinite(rig.yaw)?rig.yaw:poseEuler.y,0,'YXZ'));
  right.set(1,0,0).applyQuaternion(bodyQ);forward.set(0,0,-1).applyQuaternion(bodyQ);
  // The palm stays oriented to the object even if the wearer looks aside.
  const hasNormal=action.normalLeaf&&action.localNormal?targetNormal.copy(action.localNormal).transformDirection(action.normalLeaf.matrixWorld):point(action.normal,targetNormal);
  if(hasNormal&&targetNormal.lengthSq()>.01)lookTarget.copy(cameraAt).sub(targetNormal.normalize());else lookTarget.copy(contact);
  gripLook.setFromRotationMatrix(facingMatrix.lookAt(cameraAt,lookTarget,UP));
  root.position.set(0,0,0);root.quaternion.identity();
  for(const {bone,p,q,s}of rest){bone.position.copy(p);bone.quaternion.copy(q);bone.scale.copy(s);}
  root.updateMatrixWorld(true);
  const t=elapsed,isCase=action.kind==='weapon-case',isRepair=action.kind==='barrier-repair';
  if(isRepair){
   if(hasNormal&&targetNormal.lengthSq()>.01)boardNormal.copy(targetNormal).normalize();else boardNormal.copy(cameraAt).sub(contact).normalize();
   braceAxis.crossVectors(UP,boardNormal).normalize();if(braceAxis.lengthSq()<.01)braceAxis.copy(right);
  }
  for(const arm of arms){
   const restAt=localPoint(arm.side*.24,-.74,-.12),palm=restAt.clone();let reach=0,grip=.12,turn=0,down=0;
   if(isRepair){
    // Brace one end while the other palm seats the plank twice. The final
    // short press coincides with the controller's single repair commit.
    const left=arm.side<0,release=1-ramp(t,left?1.02:1.06,left?1.23:1.27);
    reach=ramp(t,left?.10:.18,left?.31:.40)*release;
    const stroke=left?0:ramp(t,.42,.50)*(1-ramp(t,.54,.62))+.85*ramp(t,.68,.76)*(1-ramp(t,.81,.88));
    repairPoint.copy(contact).addScaledVector(braceAxis,left?-.14:.11).addScaledVector(boardNormal,.016+.105*stroke);repairPoint.y+=left?-.025:.015;
    palm.lerp(repairPoint,reach);grip=left?.19:.30;turn=left?.025:-.06*stroke;down=.04;
   }else if(!isCase&&arm.side>0){
    const pulling=action.mode==='pull';reach=ramp(t,.075,.285)*(1-ramp(t,.51,.71));palm.lerp(contact,reach);grip=.16+(pulling?.84:.72)*ramp(t,.20,.29)*(1-ramp(t,.51,.66));turn=.43*ramp(t,.235,.315)*(1-ramp(t,.40,.52));down=pulling?.045:.15;
   }else if(isCase&&arm.side<0){
    const latch=contact.clone().addScaledVector(right,-.19).addScaledVector(forward,-.11);
    latch.y+=.13*ramp(t,.34,.55);
    reach=ramp(t,.12,.32)*(1-ramp(t,.55,.82));palm.lerp(latch,reach);grip=.16+.77*ramp(t,.25,.34)*(1-ramp(t,.49,.66));turn=.18*Math.sin(ramp(t,.27,.49)*Math.PI);down=.24;
   }else if(isCase){
    reach=ramp(t,.45,.86)*(1-ramp(t,1.19,1.35));
    const lifted=(action.pickup?.contact??contact).clone().lerp(localPoint(.065,-.23,-.39),ramp(t,.90,1.20));
    palm.lerp(lifted,reach);grip=.12+.88*ramp(t,.77,.91);turn=-.18*ramp(t,.90,1.17);down=.24*(1-ramp(t,.90,1.18));
   }
   solve(arm,palm,reach,grip,turn,down);
   if(arm.side>0)contactDistance=arm.contact.distanceTo(isRepair?repairPoint:action.pickup?.contact??contact);
  }
  if(action.pickup){
   const carried=action.pickup,rightArm=arms.find(arm=>arm.side>0),lift=ramp(t,.90,1.19);
   carried.root.visible=t>=action.commit&&t<action.duration-.075;
   const ready=lookQ.clone().multiply(axisQ.setFromAxisAngle(RIGHT,-.10));carried.root.quaternion.copy(carried.q).slerp(ready,lift);
   carried.root.scale.copy(carried.scale).lerp(new THREE.Vector3(1,1,1),lift);
   offset.copy(carried.grip).multiply(carried.root.scale).applyQuaternion(carried.root.quaternion);
   temporary.copy(rightArm.contact).sub(offset);carried.root.position.copy(carried.at).lerp(temporary,ramp(t,.90,.98));
  }
  root.updateMatrixWorld(true);for(const skeleton of ownedSkeletons)skeleton.update();
 }
 function update(dt){
  if(disposed||!action)return;dt=Number(dt);if(!Number.isFinite(dt)||dt<0)return;
  // Root pauses by not calling update. Zero time preserves the exact contact.
  elapsed=Math.min(action.duration,elapsed+Math.min(dt,.1));
  lower=ramp(elapsed,0,.11)*(1-ramp(elapsed,action.duration-.16,action.duration));vm.interactionLower=lower;
  handlePress=action.kind==='door'?ramp(elapsed,.20,.30)*(1-ramp(elapsed,.41,.56)):0;
  const visible=clone&&elapsed>.075&&elapsed<action.duration-.075;
  root.visible=!!visible;if(visible)hide();else unhide();pose();
  if(!committed&&elapsed>=action.commit){committed=true;const current=action;if(current.kind!=='barrier-repair')audio?.one?.(current.kind==='weapon-case'?'magout':'magin',.16);current.onCommit?.();if(action!==current)return;}
  if(elapsed>=action.duration){const done=action.onComplete;root.visible=false;unhide();clearPickup();action=null;lower=handlePress=0;vm.interactionLower=0;done?.();}
 }
 function dispose(){if(disposed)return;reset();root.removeFromParent();ownedSkeletons.forEach(skeleton=>skeleton.dispose());ownedSkeletons.clear();disposed=true;}
 return {start,update,reset,cancel:reset,dispose,root,
  get active(){return!!action;},get progress(){return action?Math.min(1,elapsed/action.duration):committed?1:0;},get kind(){return action?.kind??null;},get mode(){return action?.mode??null;},get committed(){return committed;},get lower(){return lower;},get handlePress(){return handlePress;},get contactDistance(){return contactDistance;},
 };
}
