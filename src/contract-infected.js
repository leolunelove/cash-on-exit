import * as THREE from 'three';

const point=(value,out)=>value?.isVector3?out.copy(value):Array.isArray(value)?out.fromArray(value):value&&Number.isFinite(value.x)&&Number.isFinite(value.y)&&Number.isFinite(value.z)?out.set(value.x,value.y,value.z):null;
const visible=object=>{for(let node=object;node;node=node.parent)if(!node.visible)return false;return true;};

/** Human presentation for the existing infected actor pool.
 * Original actors remain authoritative for AI, navigation, HP and outcomes.
 * Their skeletons keep running, while raycasts follow the visible human skin.
 * Call reset after art.reset, and update before art.update each game frame.
 * preserveNativeBehavior keeps survival gait choices and native hit/window
 * reactions; contracts retain their existing upright-gait and stagger policy.
 */
export function createContractInfected({art,zombies={},rig,preserveNativeBehavior=false,preallocate=false}={}){
 const skins=new Map(),records=new Map(),hidden=new Map(),ray=new THREE.Raycaster();ray.layers.enableAll();
 const origin=new THREE.Vector3(),direction=new THREE.Vector3(),position=new THREE.Vector3(),quaternion=new THREE.Quaternion(),rotation=new THREE.Euler(0,0,0,'YXZ');
 const previousStrike=zombies.strike,previousSpawn=zombies.spawn,previousHit=zombies.hit;let disposed=false;
 function hideOriginal(actor){
  const hide=object=>{if(!object||!(object.isMesh||object.isSprite))return;if(!hidden.has(object))hidden.set(object,object.visible);object.visible=false;};
  actor.group?.traverse?.(hide);hide(actor.blob);
 }
 function make(actor){
  if(!art?.addPerson||!actor.group?.position)return null;
  const id='infected-'+actor.index,person=art.addPerson({id,name:'INFECTED RESIDENT',appearance:'infected',renderOnly:true,at:actor.group.position.toArray?.()??[actor.group.position.x,actor.group.position.y,actor.group.position.z]});
  const record={actor,person,hp:actor.hp,state:actor.state,staggerLeft:0,staggerDuration:0,recoil:new THREE.Vector3()};records.set(actor,record);skins.set(actor.index,person);person.infectedActor=actor;return record;
 }
 function sync(actor,dt=0){
  hideOriginal(actor);let record=records.get(actor);
  if(record&&art?.entities?.get&&art.entities.get(record.person.id)!==record.person){records.delete(actor);skins.delete(actor.index);record=null;}
  if(!record&&(preallocate||actor.state!=='gone'))record=make(actor);
  if(!record)return;
  const person=record.person,active=actor.state!=='gone',dead=actor.state==='dead';
  // FRESH belongs to the original actor pool, so it cannot reset fields added
  // by this adapter. A new lifetime or restored pool HP cancels old impulses.
  if(active&&!dead&&(['gone','dead'].includes(record.state)||actor.hp>record.hp))record.staggerLeft=0;
  if(record.staggerLeft<=0)actor.contractStagger=0;
  if(!active||dead){record.staggerLeft=0;actor.contractStagger=0;}
  if(record.staggerLeft>0){
   record.staggerLeft=Math.max(0,record.staggerLeft-Math.max(0,Math.min(.1,dt)));actor.contractStagger=record.staggerLeft;
   if(record.staggerLeft>0){
    // Existing 'hit' AI state suppresses both chase steering and melee. Use
    // that state rather than freezing presentation while an invisible attack
    // continues. The original HP/death handler has already run unchanged.
    actor.state='hit';actor.timer=Math.max(record.staggerLeft,Number(actor.timer)||0);actor.speed=0;actor.acc=0;actor.lunge=0;actor.carry=null;actor.driving=false;
    const elapsed=record.staggerDuration-record.staggerLeft,impulse=.52*Math.exp(-elapsed*10)*Math.max(0,dt);
    if(impulse&&zombies.nav?.step)zombies.nav.step(actor.group.position,record.recoil.x*impulse,record.recoil.z*impulse);
   }else if(actor.state==='hit'){actor.timer=0;actor.state='chase';}
  }
  if(actor.group.getWorldPosition){actor.group.updateWorldMatrix(true,false);actor.group.getWorldPosition(position);}else position.copy(actor.group.position);
  person.root.position.copy(position);
  if(actor.group.getWorldQuaternion){actor.group.getWorldQuaternion(quaternion);rotation.setFromQuaternion(quaternion,'YXZ');person.root.rotation.y=rotation.y+Math.PI;}else person.root.rotation.y=(actor.group.rotation?.y??0)+Math.PI;
  person.active=active;person.root.visible=active;person.hostile=active&&!dead;person.following=false;
  const hit=Number.isFinite(record.hp)&&Number.isFinite(actor.hp)&&actor.hp<record.hp;
  if(person.dead!==dead){
   if(art.react)art.react(person,{hit,dead});else{person.dead=dead;person.deathAge=0;}
   if(!dead){person.body?.rotation.set(0,0,0);if(person.body)person.body.position.y=0;person.lastPosition?.copy(position);person.stride=0;}
  }else if(hit)art.react?.(person,{hit:true});
  person.hp=actor.hp;person.infectedState=actor.state;person.gaitSpeed=active&&!dead?Math.max(0,Number(actor.speed)||0):0;
  person.stagger=record.staggerDuration?record.staggerLeft/record.staggerDuration:0;
  person.backwards=person.stagger>0;
  if(!active||record.state==='gone')person.lastPosition?.copy(position);
  // Visual attacks use the human's articulated upper body, never an alien rig.
  person.attack=active&&!dead&&actor.state==='attack'?Math.max(0,Math.min(1,Number(actor.lunge)||1)):0;
  record.hp=actor.hp;record.state=actor.state;person.root.updateWorldMatrix(true,false);person.root.updateMatrixWorld(true);
 }
 function update(dt=0){if(disposed)return;for(const actor of zombies.all??[])sync(actor,dt);}
 function reset({reuse=false}={}){
  if(disposed)return;
  for(const actor of zombies.all??[])actor.contractStagger=0;
  if(reuse){
   for(const record of records.values()){
    const person=record.person;record.staggerLeft=record.staggerDuration=0;record.recoil.set(0,0,0);record.state='gone';
    person.hitAt=-Infinity;person.hitStrength=0;person.stagger=0;person.attack=0;person.backwards=false;
    art?.react?.(person,{dead:false});person.visual?.update?.({dead:false,speed:0},0);
   }
   update(0);return;
  }
  for(const {person}of records.values())if(!art?.entities?.get||art.entities.get(person.id)===person)art?.remove?.(person.id);
  records.clear();skins.clear();update(0);
 }
 function strike(from,dir,maxDistance=120){
  if(disposed||!point(from,origin)||!point(dir,direction)||direction.lengthSq()<1e-12)return null;
  direction.normalize();ray.set(origin,direction);ray.near=0;ray.far=Number.isFinite(maxDistance)?Math.max(0,maxDistance):120;let nearest=null;
  for(const actor of zombies.all??[]){
   if(actor.state==='gone'||actor.state==='dead')continue;sync(actor,0);
   const person=records.get(actor)?.person;if(!person?.active||person.dead||!person.root.visible)continue;
   person.root.updateWorldMatrix(true,false);person.root.updateMatrixWorld(true);
   const hit=ray.intersectObject(person.body??person.root,true).find(result=>visible(result.object));if(!hit||nearest&&hit.distance>=nearest.distance)continue;
   const head=person.visual?.classifyHit(hit)==='head',normal=hit.face?.normal.clone().transformDirection(hit.object.matrixWorld)??direction.clone().negate();
   // No original bone is supplied: wounds must never attach to hidden alien
   // anatomy. The normal/point still feed the existing impact effects.
   nearest={z:actor,person,distance:hit.distance,point:hit.point.clone(),dir:direction.clone(),head,part:head?'head':'body',normal,object:hit.object};
  }
  return nearest;
 }
 const hit=typeof previousHit==='function'?function(struck,...args){
  const actor=struck?.z,before=actor?.hp,result=previousHit.call(zombies,struck,...args);
  if(actor&&Number.isFinite(before)&&actor.hp<before){
   let record=records.get(actor)??make(actor);
   if(record){art?.react?.(record.person,{hit:true,dir:struck.dir,point:struck.point,head:struck.head});record.hp=actor.hp;
    if(!preserveNativeBehavior&&actor.hp>0&&!['dead','gone'].includes(actor.state)){
     record.staggerDuration=struck.head?.48:.34;record.staggerLeft=record.staggerDuration;
     if(!point(struck.dir,record.recoil))record.recoil.set(-Math.sin(actor.group.rotation?.y??0),0,-Math.cos(actor.group.rotation?.y??0));record.recoil.y=0;record.recoil.normalize();
     actor.state='hit';actor.timer=record.staggerDuration;actor.next=Math.max(Number(actor.next)||0,record.staggerDuration+.22);actor.speed=0;actor.acc=0;actor.lunge=0;actor.carry=null;actor.driving=false;actor.contractStagger=record.staggerLeft;
     sync(actor,0);
    }
   }
  }return result;
 }:null;
 const spawn=typeof previousSpawn==='function'?function(_name,options){const actor=previousSpawn.call(zombies,preserveNativeBehavior?_name:'walk',options);if(actor){const record=records.get(actor);if(record)record.staggerLeft=0;actor.contractStagger=0;sync(actor,0);}return actor;}:null;
 zombies.strike=strike;if(spawn)zombies.spawn=spawn;if(hit)zombies.hit=hit;
 function dispose(){
  if(disposed)return;for(const {person}of records.values())if(!art?.entities?.get||art.entities.get(person.id)===person)art?.remove?.(person.id);
  for(const actor of zombies.all??[])actor.contractStagger=0;
  records.clear();skins.clear();for(const [object,wasVisible]of hidden)object.visible=wasVisible;hidden.clear();if(zombies.strike===strike)zombies.strike=previousStrike;if(spawn&&zombies.spawn===spawn)zombies.spawn=previousSpawn;if(hit&&zombies.hit===hit)zombies.hit=previousHit;disposed=true;
 }
 return {reset,update,dispose,skins};
}
