import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const library=new Map();let pending=null;
const clamp=THREE.MathUtils.clamp,smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const hash=text=>{let n=2166136261;for(const c of String(text))n=Math.imul(n^c.charCodeAt(0),16777619);return n>>>0;};
const vec=(value,out)=>value?.isVector3?out.copy(value):Array.isArray(value)?out.fromArray(value):value&&Number.isFinite(value.x)?out.set(value.x,value.y,value.z):null;
const normalise=entry=>({id:entry.id,scene:entry.scene??entry.gltf?.scene,animations:entry.animations??entry.gltf?.animations??[],meta:entry.meta??entry});

/** Test/load injection: supply parsed real GLTFs, never fabricated skeletons.
 * Templates own their shared geometry and texture maps for the page lifetime. */
export function registerHumanCharacterAssets(entries,{replace=true}={}){
 const next=entries.map(normalise);for(const entry of next)if(!entry.id||!entry.scene?.isObject3D)throw new Error('Invalid human character asset.');
 if(replace)library.clear();pending=null;for(const entry of next)library.set(entry.id,entry);return [...library.keys()];
}
export const hasHumanCharacters=()=>library.size>0;
export function preloadHumanCharacters({loader=new GLTFLoader(),manifest,onProgress=()=>{}}={}){
 if(library.size)return Promise.resolve([...library.keys()]);if(pending)return pending;
 pending=(async()=>{
  const catalog=manifest??await fetch('./people/humans/manifest.json').then(response=>{if(!response.ok)throw new Error('Human character manifest unavailable.');return response.json();});
  const entries=Array.isArray(catalog)?catalog:catalog.entries;if(!entries?.length)throw new Error('Human character manifest is empty.');let done=0;
  const files=await Promise.all(entries.map(async meta=>{const gltf=await loader.loadAsync(meta.url??`./people/humans/${meta.id}.glb`);onProgress(++done/entries.length);return {id:meta.id,scene:gltf.scene,animations:gltf.animations,meta};}));
  return registerHumanCharacterAssets(files);
 })().catch(error=>{pending=null;throw error;});return pending;
}
function select(role,id,infected){
 let choices=[...library.values()];if(!choices.length)throw new Error('Human characters must be preloaded before creating an actor.');
 const assigned=choices.filter(entry=>entry.meta.roles?.includes(role));if(assigned.length)choices=assigned;
 else if(!infected&&role!=='trainee'){const sex=role==='tenant'?'female':'male',matching=choices.filter(entry=>entry.meta.sex===sex);if(matching.length)choices=matching;}
 const preferred=role==='caretaker'||role==='site-contact'?'worker-male':role==='debtor'?'resident-male':role==='target'?'younger-male':role==='tenant'?'resident-female':null;
 return choices.find(entry=>entry.id===preferred)??choices[hash(id??role)%choices.length];
}
function inPlace(clip){
 const result=clip.clone();if(!/walk|run|strafe/i.test(clip.name))return result;
 for(const track of result.tracks)if(/(?:^|[/.])(Root|root|pelvis|Hips)\.position$/.test(track.name))for(let i=0;i<track.values.length;i+=3){track.values[i]=track.values[0];track.values[i+2]=track.values[2];}
 return result;
}

/** A physical, independently animated character. Public forward is -Z, feet
 * are at y=0, and callers move root. This module never changes gameplay HP/AI.
 * materialAdapter owns shading policy; returned materials belong to this actor.
 * dispose preserves hierarchy so callers can separately clean attached props. */
export function createHumanCharacter({role='civilian',id=role,infected=role==='infected',materialAdapter}={}){
 const asset=select(role,id,infected),seed=hash(id+'|'+role),root=new THREE.Group(),motion=new THREE.Group(),basis=new THREE.Group();
 root.name='human_'+id;root.userData.characterId=asset.id;root.userData.characterResource=true;root.add(motion);motion.add(basis);
 if(asset.meta.forward!=='negative-z')basis.rotation.y=Math.PI;
 const model=SkeletonUtils.clone(asset.scene);basis.add(model);
 const bones={},skins=[],faces=[],skeletons=new Set(),materials=new Set(),converted=new Map(),headJoints=new Map();
 let windowActive=false;
 let disposed=false,time=(seed%1900)/301,deathAge=0,wasDead=false,moveMix=0,backMix=0,runMix=0,lookYaw=0,lookPitch=0,speech=0,talkMix=0,armMix=0,blinkAt=time+1.6+(seed%230)/100;
 const worldQ=new THREE.Quaternion(),parentQ=new THREE.Quaternion(),deltaQ=new THREE.Quaternion(),axis=new THREE.Vector3(),headAt=new THREE.Vector3(),look=new THREE.Vector3(),rootAt=new THREE.Vector3(),scale=new THREE.Vector3(),hitDirection=new THREE.Vector3();
 const UP=new THREE.Vector3(0,1,0),RIGHT=new THREE.Vector3(1,0,0),FORWARD=new THREE.Vector3(0,0,-1);
 model.traverse(object=>{
  if(object.isBone)bones[object.name]=object;
  if(!object.isMesh)return;
  object.userData.characterResource=true;object.frustumCulled=false;
  if(object.isSkinnedMesh){skins.push(object);skeletons.add(object.skeleton);}
  if(object.morphTargetDictionary&&object.morphTargetInfluences)faces.push(object);
  const adapt=source=>{if(converted.has(source))return converted.get(source);const adapted=materialAdapter?.(source,{role,infected,slot:source.name||object.name,mesh:object,variant:asset.id})??source.clone();converted.set(source,adapted);if(adapted!==source)materials.add(adapted);return adapted;};
  object.material=Array.isArray(object.material)?object.material.map(adapt):adapt(object.material);
 });
 const bone=(...names)=>names.map(name=>bones[name]).find(Boolean);
 const head=bone('head','Head','mixamorigHead'),neck=bone('neck_01','neck','Neck','mixamorigNeck'),chest=bone('spine_03','Spine2','mixamorigSpine2'),spine=bone('spine_02','Spine1','mixamorigSpine1'),hips=bone('pelvis','Hips','mixamorigHips');
 for(const mesh of skins){const indices=new Set();mesh.skeleton.bones.forEach((joint,index)=>{for(let b=joint;b;b=b.parent)if(b===head){indices.add(index);break;}});headJoints.set(mesh,indices);}
 const clips=asset.clips??=asset.animations.map(inPlace);const mixer=new THREE.AnimationMixer(model),actions=new Map();
 const find=(...names)=>{for(const name of names){const clip=clips.find(c=>c.name.toLowerCase()===name);if(clip)return clip;}return null;};
 function action(clip){if(!clip)return null;let a=actions.get(clip);if(!a){a=mixer.clipAction(clip);a.enabled=true;a.setEffectiveWeight(0).play();actions.set(clip,a);}return a;}
 const idle=action(find('idle_breathe','idle','idle_fidget')??clips[0]),fidget=action(find('idle_fidget','idle_look')),walk=action(find('walk','walking')),back=action(find('walk_back','walk_backward')),run=action(find('run','running'));
 const death=action(find('death','dying','death_forward','death_back'));
 if(idle){idle.setEffectiveWeight(1);idle.time=time%idle.getClip().duration;}if(fidget&&fidget!==idle)fidget.time=(time*.73)%fidget.getClip().duration;
 if(death){death.setLoop(THREE.LoopOnce,1);death.clampWhenFinished=true;}
 mixer.update(0);root.updateMatrixWorld(true);
 const animatedPose=new Map(Object.values(bones).map(joint=>[joint,joint.quaternion.clone()]));
 const eyesBounds=new THREE.Box3();model.traverse(mesh=>{if(mesh.isMesh&&/^Eyes/i.test(mesh.name))eyesBounds.expandByObject(mesh);});
 const headAnchor=new THREE.Group();headAnchor.name='face_attachment';headAnchor.userData.characterResource=true;
 if(head){head.getWorldPosition(headAt);if(!eyesBounds.isEmpty())headAt.y=eyesBounds.getCenter(look).y;headAnchor.position.copy(head.worldToLocal(headAt.clone()));head.getWorldQuaternion(parentQ).invert();root.getWorldQuaternion(worldQ);headAnchor.quaternion.copy(parentQ.multiply(worldQ));head.add(headAnchor);}
 const anchors={head:head?headAnchor:null};
 // Conservative local bounds avoid stale SkinnedMesh raycast spheres as limbs
 // move. Exact intersection still evaluates the current deformed triangles.
 for(const mesh of skins){mesh.computeBoundingBox();mesh.getWorldScale(scale);const margin=.85/Math.max(.0001,Math.min(Math.abs(scale.x),Math.abs(scale.y),Math.abs(scale.z)));mesh.boundingBox.expandByScalar(margin);mesh.boundingSphere=mesh.boundingBox.getBoundingSphere(new THREE.Sphere());}
 function grip(side){
  const hand=bone('hand_'+side,'Hand_'+side,side==='r'?'mixamorigRightHand':'mixamorigLeftHand'),elbow=bone('lowerarm_'+side,side==='r'?'mixamorigRightForeArm':'mixamorigLeftForeArm');if(!hand)return null;
  const node=new THREE.Group();node.name='weapon_grip_'+side;node.userData.characterResource=true;
  hand.getWorldPosition(headAt);const finger=bone('middle_01_'+side);if(finger)finger.getWorldPosition(look).lerp(headAt,.5);else look.copy(headAt);
  node.position.copy(hand.worldToLocal(look.clone()));
  const ahead=elbow?headAt.clone().sub(elbow.getWorldPosition(new THREE.Vector3())).normalize():new THREE.Vector3(0,-1,0);
  const world=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(),ahead,FORWARD));
  hand.getWorldQuaternion(parentQ).invert();node.quaternion.copy(parentQ.multiply(world));hand.add(node);return node;
 }
 const hands={left:grip('l'),right:grip('r')};
 const gunGripQ=hands.right?.quaternion.clone(),armUpper=bone('upperarm_r'),armElbow=bone('lowerarm_r'),armHand=bone('hand_r');
 const armLengths=armUpper&&armElbow&&armHand?[armUpper.getWorldPosition(new THREE.Vector3()).distanceTo(armElbow.getWorldPosition(new THREE.Vector3())),armElbow.getWorldPosition(new THREE.Vector3()).distanceTo(armHand.getWorldPosition(new THREE.Vector3()))]:null;
 function setWorldQ(joint,desired){joint.parent.getWorldQuaternion(parentQ).invert();joint.quaternion.copy(parentQ.multiply(desired));joint.updateWorldMatrix(false,true);}
 function aimJoint(joint,child,wanted){const at=joint.getWorldPosition(new THREE.Vector3()),from=child.getWorldPosition(new THREE.Vector3()).sub(at).normalize(),to=wanted.clone().sub(at).normalize(),q=joint.getWorldQuaternion(new THREE.Quaternion());setWorldQ(joint,new THREE.Quaternion().setFromUnitVectors(from,to).multiply(q));}
 function armedPose(aiming){
  if(!armLengths||armMix<.001)return;
  const height=asset.meta.height??1.76,desired=root.localToWorld(new THREE.Vector3(.14,height*(aiming?.74:.56),aiming?-.40:-.16)),handAt=armHand.getWorldPosition(new THREE.Vector3());handAt.lerp(desired,armMix);
  const shoulder=armUpper.getWorldPosition(new THREE.Vector3()),direction=handAt.clone().sub(shoulder),distance=clamp(direction.length(),.04,armLengths[0]+armLengths[1]-.001);direction.normalize();handAt.copy(shoulder).addScaledVector(direction,distance);
  root.getWorldQuaternion(worldQ);const bend=new THREE.Vector3(.7,-1,.25).applyQuaternion(worldQ);bend.addScaledVector(direction,-bend.dot(direction)).normalize();
  const along=(armLengths[0]**2-armLengths[1]**2+distance**2)/(2*distance),side=Math.sqrt(Math.max(0,armLengths[0]**2-along**2)),elbow=shoulder.clone().addScaledVector(direction,along).addScaledVector(bend,side);
  aimJoint(armUpper,armElbow,elbow);aimJoint(armElbow,armHand,handAt);
  const gunQ=root.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromAxisAngle(RIGHT,aiming?-.035:-.85)),handQ=gunQ.multiply(gunGripQ.clone().invert());
  setWorldQ(armHand,armHand.getWorldQuaternion(new THREE.Quaternion()).slerp(handQ,armMix));
  for(const [name,joint]of Object.entries(bones))if(/^(index|middle|ring|pinky)_0[123]_r$/.test(name))joint.rotateX(-armMix*.65);
 }
 // The barrier controller moves the authoritative feet. This additive pose
 // keeps a human's hands on the timber/sill and tucks their head and knees
 // through the low aperture; it never teleports the gameplay root or changes HP.
 function windowPose(control){
  const p=clamp(Number(control.progress)||0,0,1),vault=control.action==='vault',tear=control.action==='tear',effort=Math.sin(p*Math.PI),floor=Number.isFinite(control.floorY)?control.floorY:root.getWorldPosition(rootAt).y;
  if(!vault&&!tear){turn(chest,RIGHT,-.035);return;}
  const fold=vault?Math.sin(smooth(p)*Math.PI):0,jerk=tear?Math.sin(p*Math.PI*4)*effort:0;
  motion.position.y=-fold*.43;motion.position.z=tear?-.075*effort:0;
  turn(hips,RIGHT,-fold*.18);turn(spine,RIGHT,-fold*.19);turn(chest,RIGHT,-fold*.24-(tear?.10+.10*effort:0));turn(head,RIGHT,fold*.16+(tear?.05:0));
  for(const side of ['l','r']){
   const left=side==='l',lead=left?Math.sin(clamp(p/ .70,0,1)*Math.PI):Math.sin(clamp((p-.22)/.78,0,1)*Math.PI);
   if(vault){turn(bone('thigh_'+side),RIGHT,fold*.34+lead*.72);turn(bone('thigh_'+side),FORWARD,(left?1:-1)*fold*.10);turn(bone('calf_'+side),RIGHT,-fold*.58-lead*.80);turn(bone('foot_'+side),RIGHT,lead*.22);}
   const upper=bone('upperarm_'+side),elbow=bone('lowerarm_'+side),hand=bone('hand_'+side);if(!upper||!elbow||!hand)continue;
   root.updateWorldMatrix(true,false);root.updateMatrixWorld(true);
   const upperAt=upper.getWorldPosition(new THREE.Vector3()),elbowAt=elbow.getWorldPosition(new THREE.Vector3()),handAt=hand.getWorldPosition(new THREE.Vector3()),lengths=[upperAt.distanceTo(elbowAt),elbowAt.distanceTo(handAt)];
   let target;
   if(vault&&vec(control.sill,look)){
    target=look.clone();root.getWorldQuaternion(worldQ);target.add(new THREE.Vector3(left?-.28:.28,.05,0).applyQuaternion(worldQ));
    // Release the planted hands as the trailing foot crosses the sill.
    handAt.lerp(target,1-smooth((p-.68)/.32));target=handAt;
   }else{
    const pull=smooth((p-.48)/.52),height=Number.isFinite(control.boardHeight)?control.boardHeight:floor+1.35;
    target=root.localToWorld(new THREE.Vector3(left?-.23:.23,0,-.68+pull*.16));target.y=height+(left?.018:-.018)+jerk*.016;
   }
   const direction=target.clone().sub(upperAt),distance=clamp(direction.length(),.05,lengths[0]+lengths[1]-.003);direction.normalize();target.copy(upperAt).addScaledVector(direction,distance);
   root.getWorldQuaternion(worldQ);const bend=new THREE.Vector3(left?-.5:.5,-1,.30).applyQuaternion(worldQ);bend.addScaledVector(direction,-bend.dot(direction)).normalize();
   const along=(lengths[0]**2-lengths[1]**2+distance**2)/(2*distance),off=Math.sqrt(Math.max(0,lengths[0]**2-along**2)),elbowGoal=upperAt.clone().addScaledVector(direction,along).addScaledVector(bend,off);
   aimJoint(upper,elbow,elbowGoal);aimJoint(elbow,hand,target);turn(hand,RIGHT,vault?-.20:.10+effort*.16);
   for(const [name,joint]of Object.entries(bones))if(new RegExp('^(index|middle|ring|pinky)_0[123]_'+side+'$').test(name))joint.rotateX(-.40);
  }
  if(vault&&head){
   root.updateMatrixWorld(true);const top=head.getWorldPosition(headAt).y+.16,max=floor+1.99;
   if(top>max)motion.position.y-=top-max;
  }
 }
 function turn(joint,localAxis,angle){
  if(!joint||Math.abs(angle)<1e-7)return;
  root.getWorldQuaternion(worldQ);axis.copy(localAxis).applyQuaternion(worldQ);joint.parent.getWorldQuaternion(parentQ).invert();axis.applyQuaternion(parentQ).normalize();deltaQ.setFromAxisAngle(axis,angle);joint.quaternion.premultiply(deltaQ);joint.updateWorldMatrix(false,true);
 }
 function morph(name,value){for(const mesh of faces){const index=mesh.morphTargetDictionary[name];if(index!==undefined)mesh.morphTargetInfluences[index]=value;}}
 function update(state={},dt=0){
  if(disposed)return;dt=clamp(Number(dt)||0,0,.1);time+=dt;const easing=1-Math.exp(-dt*9),dead=!!state.dead,pace=Number(state.speed)||0,speed=Math.abs(pace),backwards=state.backwards??pace<0;
  const window=infected&&!dead&&state.window?state.window:null;
  if(window||windowActive){motion.position.set(0,0,0);motion.rotation.set(0,0,0);}windowActive=!!window;
  if(dead!==wasDead){deathAge=0;if(dead&&death)death.reset().setEffectiveWeight(1).play();if(!dead){if(death)death.setEffectiveWeight(0);motion.position.set(0,0,0);motion.rotation.set(0,0,0);}wasDead=dead;}
  if(dead)deathAge+=dt;
  const wanted=dead?0:smooth((speed-.025)/.22);moveMix+=(wanted-moveMix)*easing;backMix+=(Number(backwards)-backMix)*easing;runMix+=((run&&!infected?smooth((speed-1.65)/1.0):0)-runMix)*easing;
  const fidgetWeight=!dead&&fidget!==idle?(1-moveMix)*.18*(.5+.5*Math.sin(time*.35+seed))*(state.talking?.18:1):0;
  const idleWeight=dead&&death?0:1-moveMix;idle?.setEffectiveWeight(Math.max(0,idleWeight-fidgetWeight));if(fidget&&fidget!==idle)fidget.setEffectiveWeight(fidgetWeight);
  walk?.setEffectiveWeight(moveMix*(1-runMix)*(back?1-backMix:1));back?.setEffectiveWeight(moveMix*(1-runMix)*backMix);run?.setEffectiveWeight(moveMix*runMix);
  const cadence=infected?1+Math.sin(time*2.8+seed)*.035:1;
  if(walk)walk.timeScale=clamp(speed/(asset.meta.walkSpeed??1.35),.015,2.5)*cadence;if(back)back.timeScale=walk?.timeScale??1;if(run)run.timeScale=clamp(speed/(asset.meta.runSpeed??3.4),.15,2.2);
  // Remove last frame's additive turns before the mixer runs. This also
  // restores bones omitted by a clip and makes repeated update(state,0) stable.
  for(const [joint,q]of animatedPose)joint.quaternion.copy(q);
  mixer.update(dead&&!death?0:dt);for(const [joint,q]of animatedPose)q.copy(joint.quaternion);root.updateWorldMatrix(true,false);root.updateMatrixWorld(true);
  const speechWanted=!dead&&!!state.talking;talkMix+=(Number(speechWanted)-talkMix)*(1-Math.exp(-dt*10));
  const attentive=!!(head&&vec(state.lookAt,look)&&!dead);
  if(attentive){
   head.getWorldPosition(headAt);look.sub(headAt);root.getWorldQuaternion(worldQ).invert();look.applyQuaternion(worldQ);
   const yaw=clamp(Math.atan2(-look.x,-look.z),-.78,.78),pitch=clamp(Math.atan2(look.y,Math.hypot(look.x,look.z)),-.30,.28);lookYaw+=(yaw-lookYaw)*(1-Math.exp(-dt*(state.talking?7:5)));lookPitch+=(pitch-lookPitch)*(1-Math.exp(-dt*6));
  }else{lookYaw*=Math.exp(-dt*4);lookPitch*=Math.exp(-dt*4);}
  if(!dead){
   const hit=clamp(Number(state.hit)||0,0,1),stagger=clamp(Number(state.stagger)||0,0,1),fear=infected?0:clamp(Number(state.fear)||0,0,1),attack=infected?clamp(Number(state.attack)||0,0,1)*(1-stagger):0,conversationAge=Math.max(0,Number(state.conversationAge)||0);
   if(!vec(state.hitDirection,hitDirection))hitDirection.set(0,0,1);root.getWorldQuaternion(worldQ).invert();hitDirection.applyQuaternion(worldQ).normalize();
   const gesture=talkMix*Math.sin(clamp(conversationAge/1.8,0,1)*Math.PI)*.32,nod=talkMix*Math.sin(conversationAge*3.4)*.012*Math.exp(-conversationAge*.22);
   turn(spine,UP,lookYaw*.10);turn(neck,UP,lookYaw*.28);turn(neck,RIGHT,lookPitch*.28);
   turn(chest,RIGHT,(infected?-.10:0)-attack*.07+hit*hitDirection.z*.25+fear*.035);turn(chest,FORWARD,hit*hitDirection.x*.22);
   turn(hips,RIGHT,stagger*.075);turn(bone('calf_l'),RIGHT,stagger*.14);turn(bone('calf_r'),RIGHT,stagger*.09);
   armMix+=(Number(!!state.armed)-armMix)*easing;
   for(const side of ['l','r']){
    const rightHand=side==='r',armed=rightHand?armMix:0,aim=state.aiming?1:0,signal=(!state.armed||!rightHand)?gesture:0;
    const guarded=(!state.armed||!rightHand)?fear:0;
    turn(bone('upperarm_'+side),RIGHT,signal*.22+attack*(rightHand?1.02:.90)+guarded*.42+hit*.10);
    turn(bone('lowerarm_'+side),RIGHT,signal*.70+attack*.16+guarded*.72+hit*.15);
    turn(bone('hand_'+side),UP,(signal*.17+guarded*.22)*(rightHand?1:-1));
   }
   armedPose(!!state.aiming);
   // Aim the actual face anchor, correcting recorded idle-head turns instead
   // of merely adding another yaw to them. Spine and neck retain their share;
   // the head makes the small remaining correction toward the listener.
   if(attentive&&anchors.head){
    const desired=new THREE.Vector3(-Math.sin(lookYaw)*Math.cos(lookPitch),Math.sin(lookPitch),-Math.cos(lookYaw)*Math.cos(lookPitch)).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()));
    const current=FORWARD.clone().applyQuaternion(anchors.head.getWorldQuaternion(new THREE.Quaternion()));
    const desiredQ=new THREE.Quaternion().setFromUnitVectors(current,desired).multiply(head.getWorldQuaternion(new THREE.Quaternion()));setWorldQ(head,desiredQ);
   }else{turn(head,UP,lookYaw*.62);turn(head,RIGHT,lookPitch*.72);}
   turn(head,RIGHT,nod+(infected?.055:0)+hit*hitDirection.z*(state.hitHead?.22:.07));turn(head,FORWARD,hit*hitDirection.x*(state.hitHead?.18:.07)+(infected?.025+Math.sin(time*.61+seed)*.009:0));
   if(window)windowPose(window);
  }else if(!death){
   const down=smooth(deathAge/.82),fold=Math.sin(down*Math.PI);
   motion.rotation.set(-down*1.48,0,down*((seed%2?1:-1)*.11));motion.position.y=down*.115;
   turn(chest,RIGHT,-fold*.30);for(const side of ['l','r']){turn(bone('thigh_'+side),RIGHT,-fold*.23);turn(bone('calf_'+side),RIGHT,fold*.5);turn(bone('lowerarm_'+side),RIGHT,.30*down);}
  }
  const blinkAge=time-blinkAt,blink=!dead&&blinkAge>=0&&blinkAge<.18?Math.sin(blinkAge/.18*Math.PI):dead?.72:0;if(blinkAge>=.18)blinkAt=time+2.7+(Math.sin(time*.77+seed)+1)*1.15;
  morph('blink_left',blink);morph('blink_right',blink*.98);
  const syllable=.035+Math.max(0,Math.sin(time*10.8)+.45*Math.sin(time*17.3+1.1))*.11;
  speech+=((speechWanted?syllable:infected&&!dead?.075+Math.sin(time*1.3+seed)*.012:0)-speech)*(1-Math.exp(-dt*22));morph('speech',speech);
  morph('look_left',Math.max(0,lookYaw)*.10);morph('look_right',Math.max(0,-lookYaw)*.10);morph('look_up',Math.max(0,lookPitch)*.18);morph('look_down',Math.max(0,-lookPitch)*.18);
  root.updateWorldMatrix(true,false);root.updateMatrixWorld(true);for(const skeleton of skeletons)skeleton.update();
 }
 function classifyHit(hit){
  const mesh=hit?.object;if(!mesh)return 'body';if(mesh.userData.contractHead)return 'head';
  const indices=headJoints.get(mesh),si=mesh.geometry?.attributes.skinIndex,sw=mesh.geometry?.attributes.skinWeight,face=hit.face;
  if(indices&&si&&sw&&face){let total=0;for(const vertex of [face.a,face.b,face.c])for(let i=0;i<4;i++)if(indices.has(si.getComponent(vertex,i)))total+=sw.getComponent(vertex,i);return total/3>=.40?'head':'body';}
  for(let node=mesh;node&&node!==root;node=node.parent)if(node===head)return 'head';
  return /eyes?|cornea|iris|eyelash|eyebrow|teeth|tongue|hair/i.test(mesh.name)?'head':'body';
 }
 function dispose(){if(disposed)return;disposed=true;mixer.stopAllAction();mixer.uncacheRoot(model);skeletons.forEach(skeleton=>skeleton.dispose());materials.forEach(material=>material.dispose());}
 update({},0);
 return {root,head,bones,hands,anchors,grip:hands.right,variant:asset.id,meta:asset.meta,update,classifyHit,dispose,
  get debug(){return {variant:asset.id,dead:wasDead,deathAge,speech,lookYaw,lookPitch,moveMix,walkTime:walk?.time??0,walkRate:walk?.timeScale??0,blink:faces[0]?.morphTargetInfluences?.[faces[0].morphTargetDictionary.blink_left]??0};},
 };
}
