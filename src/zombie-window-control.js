import * as THREE from 'three';

const clamp=THREE.MathUtils.clamp;
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
const live=z=>z&&z.hp>0&&!['dead','gone'].includes(z.state)&&!z.doll;
const valid=at=>Array.isArray(at)&&at.length>=3&&at.slice(0,3).every(Number.isFinite);
const X=new THREE.Vector3(1,0,0),Y=new THREE.Vector3(0,1,0);

/** Temporary, additive native-skeleton motion. It never owns health, navigation
 * or the actor's world trajectory; those remain the pool and breach director. */
export function createZombieWindowMotion(){
 const a=new THREE.Vector3(),q=new THREE.Quaternion(),parentQ=new THREE.Quaternion();
 function restore(z){
  const w=z.windowControl;if(!w)return;
  for(const [bone,pose]of w.base){bone.position.copy(pose.p);bone.quaternion.copy(pose.q);}
  w.base.clear();z.model.position.copy(w.modelAt);z.model.quaternion.copy(w.modelQ);
 }
 function remember(z,bone){if(!bone)return;const w=z.windowControl;if(!w.base.has(bone))w.base.set(bone,{p:bone.position.clone(),q:bone.quaternion.clone()});}
 function turn(z,bone,axis,radians){
  if(!bone||!radians)return;remember(z,bone);bone.parent.updateWorldMatrix(true,false);
  a.copy(axis).applyQuaternion(z.group.getWorldQuaternion(q));a.applyQuaternion(bone.parent.getWorldQuaternion(parentQ).invert());
  bone.quaternion.premultiply(q.setFromAxisAngle(a.normalize(),radians)).normalize();bone.updateWorldMatrix(false,true);
 }
 function pointBone(z,bone,end,target){
  if(!bone||!end)return;remember(z,bone);bone.updateWorldMatrix(true,true);
  const at=bone.getWorldPosition(new THREE.Vector3()),from=end.getWorldPosition(new THREE.Vector3()).sub(at),to=target.clone().sub(at);
  if(from.lengthSq()<1e-9||to.lengthSq()<1e-9)return;
  q.setFromUnitVectors(from.normalize(),to.normalize());parentQ.copy(bone.parent.getWorldQuaternion(new THREE.Quaternion()));
  q.premultiply(parentQ.clone().invert()).multiply(parentQ);bone.quaternion.premultiply(q).normalize();bone.updateWorldMatrix(false,true);
 }
 function reach(z,side,target){
  const upper=z.model.getObjectByName('mixamorig'+side+'Arm'),lower=z.model.getObjectByName('mixamorig'+side+'ForeArm'),hand=z.model.getObjectByName('mixamorig'+side+'Hand');if(!upper||!lower||!hand)return;
  z.group.updateMatrixWorld(true);const shoulder=upper.getWorldPosition(new THREE.Vector3()),elbow=lower.getWorldPosition(new THREE.Vector3()),palm=hand.getWorldPosition(new THREE.Vector3());
  const u=shoulder.distanceTo(elbow),v=elbow.distanceTo(palm);if(u+v<.01)return;
  const line=target.clone().sub(shoulder),distance=clamp(line.length(),Math.abs(u-v)+.001,(u+v)*.985);line.normalize();
  const along=(u*u-v*v+distance*distance)/(2*distance),out=Math.sqrt(Math.max(0,u*u-along*along));
  const bend=new THREE.Vector3(side==='Left'?-.35:.35,-1,-.2).applyQuaternion(z.group.getWorldQuaternion(new THREE.Quaternion()));bend.addScaledVector(line,-bend.dot(line)).normalize();
  const joint=shoulder.clone().addScaledVector(line,along).addScaledVector(bend,out),goal=shoulder.clone().addScaledVector(line,distance);
  pointBone(z,upper,lower,joint);pointBone(z,lower,hand,goal);
 }
 function apply(z){
  const w=z.windowControl;if(!w||!live(z))return;
  z.model.position.copy(w.modelAt);z.model.quaternion.copy(w.modelQ);
  const p=w.progress,grip=w.action==='tear'?Math.sin(Math.PI*p):0,vault=w.action==='vault',arc=vault?Math.sin(Math.PI*smooth(p)):0;
  const flinch=w.flinch>0?Math.sin(Math.PI*clamp(w.flinch/w.hitDuration,0,1)):0;
  if(vault){
   // Compress the body over the sill, one knee first and the trailing leg
   // second. These are joint rotations: limb lengths never stretch.
   turn(z,z.waist??z.hips,X,.30*arc);turn(z,z.spine,X,.48*arc);turn(z,z.neck,X,-.16*arc);
   for(const [index,side]of ['Left','Right'].entries()){
    const lift=smooth((p-(index?.20:0))/.30)*(1-smooth((p-(index?.76:.58))/.24));
    turn(z,z.model.getObjectByName('mixamorig'+side+'UpLeg'),X,-1.22*lift);
    turn(z,z.model.getObjectByName('mixamorig'+side+'Leg'),X,1.65*lift);
    turn(z,z.model.getObjectByName('mixamorig'+side+'Foot'),X,-.38*lift);
   }
   if(z.hips){remember(z,z.hips);z.hips.parent.updateWorldMatrix(true,false);const down=new THREE.Vector3(0,-.24*arc,0),scale=z.hips.parent.getWorldScale(new THREE.Vector3());down.applyQuaternion(z.hips.parent.getWorldQuaternion(new THREE.Quaternion()).invert()).divide(scale);z.hips.position.add(down);}
  }
  if(w.action==='tear'){turn(z,z.spine,X,.12*grip);turn(z,z.spine,Y,.08*Math.sin(p*Math.PI*2));}
  if(flinch){turn(z,z.spine,X,-.22*flinch);turn(z,z.head,X,-.12*flinch);}
  z.group.updateMatrixWorld(true);
  if(vault&&z.head){
   // Leave skin clearance above the head joint under the 2.08 m lintel.
   const excess=z.head.getWorldPosition(a).y-(w.floorY+1.91);if(excess>0)z.model.position.y-=excess;
   z.group.updateMatrixWorld(true);
  }
  if((vault&&p>.08&&p<.88)||w.action==='tear'){
   for(const [side,s]of [['Left',-1],['Right',1]]){
    const target=w.sill?.clone()??z.group.localToWorld(new THREE.Vector3(0,0,.48));
    const lateral=new THREE.Vector3(s*.22,0,0).applyQuaternion(z.group.getWorldQuaternion(new THREE.Quaternion()));target.add(lateral);
    target.y=vault?(w.sill?.y??w.floorY+.84)+.10:w.boardHeight;
    if(w.action==='tear')target.addScaledVector(new THREE.Vector3(0,0,-1).applyQuaternion(z.group.getWorldQuaternion(new THREE.Quaternion())),.10*grip);
    reach(z,side,target);
   }
  }
  z.group.updateMatrixWorld(true);
 }
 function clip(z){
  const w=z.windowControl,desired=w.action==='tear'&&z.acts.attack?'attack':z.cast.waits&&z.acts[z.cast.waits]?z.cast.waits:'idle';
  z.play(desired,.10,false,w.action==='wait'?.35:0);const action=z.acts[desired];
  if(action&&w.action!=='wait')action.time=(action.getClip().duration??1)*clamp(w.action==='tear'?w.progress:.15,0,.98);
 }
 return {
  begin(z,{at,yaw=0}={}){
   if(!live(z)||!valid(at)||!Number.isFinite(yaw))return false;
   restore(z);z.windowControl={action:'wait',progress:0,boardHeight:1.4,sill:null,floorY:at[1],flinch:0,hitDuration:.32,base:new Map(),modelAt:z.model.position.clone(),modelQ:z.model.quaternion.clone()};
   z.group.position.fromArray(at);z.group.rotation.y=yaw;z.state='window';z.speed=z.acc=z.lunge=0;z.carry=null;z.driving=false;clip(z);z.mixer.update(0);apply(z);return true;
  },
  pose(z,{at,yaw,action='wait',progress=0,boardHeight=1.4,sill=null}={}){
   const w=z?.windowControl;if(!w||!live(z)||!valid(at)||!Number.isFinite(yaw)||!['wait','tear','vault'].includes(action))return false;
   if(w.flinch>0)return true;
   restore(z);z.group.position.fromArray(at);z.group.rotation.y=yaw;Object.assign(w,{action,progress:clamp(Number(progress)||0,0,1),boardHeight:Number.isFinite(boardHeight)?boardHeight:w.floorY+1.4,sill:valid(sill)?new THREE.Vector3(...sill):null});
   z.state='window';z.speed=z.acc=z.lunge=0;z.carry=null;z.driving=false;clip(z);z.mixer.update(0);apply(z);return true;
  },
  update(z,dt){
   const w=z.windowControl;if(!w||!live(z))return false;restore(z);w.flinch=Math.max(0,w.flinch-Math.max(0,dt));z.mixer.update(dt);z.state='window';z.speed=z.acc=z.lunge=0;z.carry=null;z.driving=false;apply(z);return true;
  },
  hit(z,head=false){const w=z.windowControl;if(!w||!live(z))return false;w.hitDuration=head?.44:.32;w.flinch=w.hitDuration;z.speed=z.acc=z.lunge=0;z.carry=null;z.driving=false;return true;},
  clear(z,{restorePose=true}={}){if(!z?.windowControl)return;if(restorePose)restore(z);z.windowControl=null;},
  release(z){if(!z?.windowControl||!live(z))return false;restore(z);z.windowControl=null;z.state='chase';z.route=null;z.replan=0;z.speed=z.acc=z.lunge=0;z.carry=null;z.driving=false;z.next=Math.max(z.next??0,.20);z.group.updateMatrixWorld(true);return true;},
 };
}
