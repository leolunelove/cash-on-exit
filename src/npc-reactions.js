import * as THREE from 'three';

const clamp=THREE.MathUtils.clamp;
const angle=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));

/** Small human reactions layered after scripted movement. Navigation remains
 * authoritative: every retreat/return step is swept against the real building,
 * checked against other people, and constrained by the existing floor map. */
export function createNPCReactions({art,world={},rig,nav}={}){
 const records=new Map(),ray=new THREE.Raycaster(),eye=new THREE.Vector3(),chest=new THREE.Vector3(),direction=new THREE.Vector3(),candidate=new THREE.Vector3(),old=new THREE.Vector3();
 const solids=world.solid??[];let disposed=false;
 function clear(from,to,padding=0){direction.subVectors(to,from);const length=direction.length();if(length<.0001)return true;ray.set(from,direction.divideScalar(length));ray.near=0;ray.far=length+padding;return !ray.intersectObjects(solids,false).some(hit=>hit.object.userData.collision!==false);}
 function canMove(person,from,to){
  const dx=to.x-from.x,dz=to.z-from.z,len=Math.hypot(dx,dz);if(len<1e-6)return false;
  // Shoulder width is swept on both sides, including closed door leaves.
  const sx=-dz/len*.23,sz=dx/len*.23;
  for(const y of [.55,1.28])for(const side of [-1,0,1]){
   chest.set(from.x+sx*side,from.y+y,from.z+sz*side);eye.set(to.x+sx*side,to.y+y,to.z+sz*side);if(!clear(chest,eye,.22))return false;
  }
  for(const other of art?.people??[])if(other!==person&&other.active&&!other.dead&&Math.hypot(to.x-other.root.position.x,to.z-other.root.position.z)<.49)return false;
  return Math.hypot(to.x-rig.pos.x,to.z-rig.pos.z)>.65;
 }
 function move(person,dx,dz){
  const pos=person.root.position;old.copy(pos);candidate.copy(pos);
  // Exterior contacts are outside the interior flood-fill. They use the same
  // swept shell collision, within a short radius of their authored position.
  const onFloor=nav?.isOpen?.(pos.x,pos.z)??false;
  if(onFloor&&nav?.step)nav.step(candidate,dx,dz);else candidate.x+=dx,candidate.z+=dz;
  if(!canMove(person,old,candidate))return 0;
  if(onFloor&&nav?.isOpen&&!nav.isOpen(candidate.x,candidate.z))return 0;
  pos.copy(candidate);return Math.hypot(pos.x-old.x,pos.z-old.z);
 }
 function stepAway(person,record,dx,dz,amount){
  const len=Math.hypot(dx,dz)||1;dx/=len;dz/=len;
  for(const turn of [0,.58,-.58,1.08,-1.08]){
   const x=dx*Math.cos(turn)-dz*Math.sin(turn),z=dx*Math.sin(turn)+dz*Math.cos(turn);
   if(Math.hypot(person.root.position.x+x*amount-record.home.x,person.root.position.z+z*amount-record.home.z)>1.3)continue;
   const moved=move(person,x*amount,z*amount);if(moved>.0001)return moved;
  }return 0;
 }
 function update(dt=0,{weaponDrawn=false,enabled=true}={}){
  if(disposed||!rig?.pos)return;dt=clamp(Number(dt)||0,0,.1);
  for(const person of art?.people??[]){
   if(!person.active||person.dead||person.renderOnly||person.appearance==='infected')continue;
   let record=records.get(person);if(!record){record={home:person.root.position.clone(),alert:0,fear:0,returning:false};records.set(person,record);}
   const pos=person.root.position,dx=rig.pos.x-pos.x,dz=rig.pos.z-pos.z,distance=Math.hypot(dx,dz),talking=!!person.conversation?.active;
   chest.copy(pos);chest.y+=1.5;eye.copy(rig.pos);eye.y+=rig.height??1.42;
   const line=enabled&&distance<7&&clear(chest,eye),front=distance>.01?(-Math.sin(person.root.rotation.y)*dx-Math.cos(person.root.rotation.y)*dz)/distance:1;
   const playerFacing=distance>.01?(Math.sin(rig.yaw??0)*dx+Math.cos(rig.yaw??0)*dz)/distance:1;
   // An escort understands a weapon covering the route. Only pointing it at
   // them, or crowding them with its muzzle, interrupts their follow behavior.
   const threatenedEscort=!person.following||(distance<3.3&&playerFacing>.55)||distance<.9;
   const threat=enabled&&!person.hostile&&weaponDrawn&&threatenedEscort&&distance<4.8&&line&&(front>-.35||distance<2.2||talking);
   if(threat){if(record.alert<=0){record.home.copy(pos);record.returning=false;}record.alert=1.35;}
   else record.alert=Math.max(0,record.alert-dt);
   const afraid=record.alert>0&&!person.hostile&&enabled;
   record.fear+=(Number(afraid)-record.fear)*(1-Math.exp(-dt*(afraid?6:1.6)));
   person.fear=record.fear;person.retreating=afraid&&record.fear>.12;person.backwards=false;
   person.gazeTarget=enabled&&line&&(talking||afraid||person.hostile||distance<2.6)?new THREE.Vector3(rig.pos.x,rig.pos.y+(rig.height??1.42),rig.pos.z):null;
   if(enabled&&(talking||afraid||person.hostile)&&distance>.1){const wanted=Math.atan2(-dx,-dz);person.root.rotation.y+=angle(person.root.rotation.y,wanted)*(1-Math.exp(-dt*(person.hostile?5:talking?2.4:3.4)));}
   if(person.retreating&&distance<3.3&&dt>0){
    const moved=stepAway(person,record,-dx,-dz,dt*(.48+.27*record.fear));person.backwards=moved>0;record.returning=true;
   }else if(!afraid&&record.returning&&!person.following&&!talking&&record.fear<.22&&dt>0){
    const hx=record.home.x-pos.x,hz=record.home.z-pos.z,len=Math.hypot(hx,hz);
    if(len<.07)record.returning=false;
    else{const moved=move(person,hx/len*Math.min(len,dt*.42),hz/len*Math.min(len,dt*.42));if(moved>0){person.root.rotation.y+=angle(person.root.rotation.y,Math.atan2(-hx,-hz))*(1-Math.exp(-dt*3));}else record.returning=false;}
   }
   if(!afraid&&!record.returning)record.home.copy(pos);
  }
  for(const person of records.keys())if(!art?.people?.includes(person))records.delete(person);
 }
 function reset(){for(const person of records.keys()){person.fear=0;person.retreating=false;person.backwards=false;person.gazeTarget=null;}records.clear();}
 return {update,reset,dispose(){reset();disposed=true;}};
}
