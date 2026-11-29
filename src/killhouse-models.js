import {preloadHumanCharacters,hasHumanCharacters} from './human-characters.js';
import {createContractAssets} from './contract-assets.js';

/** Reuse the human clothing and articulated gait from the contracts. These are
 * render-only pooled actors; KillHouseMatch keeps every health/spawn/hit rule. */
export async function createSpecimenModels(scene,actors){
  if(!hasHumanCharacters())await preloadHumanCharacters();
  return actors.map((actor,index)=>{
    const art=createContractAssets({world:{scene,actorLighting:'scene'},vm:{}});
    const person=art.addPerson({id:'training-infected-'+actor.id,appearance:'infected',renderOnly:true,at:[actor.x??0,0,actor.z??0]});
    const {root,body}=person;root.name='training_infected_'+actor.id;
    // Heavy AI remains a stockier human in the same worn work clothes.
    if(actor.who==='heavy')root.scale.set(1.11,1.045,1.08);
    person.phase=index*1.73;person.active=false;root.visible=false;
    root.traverse(mesh=>{if(mesh.isMesh){mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;}});
    return {root,body,person,art,state:'idle',stage:0,marker:null,lastHP:actor.hp??100,hitPaint:{visible:false},shield:{visible:false},ring:{visible:false},dispose:()=>art.reset()};
  });
}
export function updateSpecimen(model,actor,dt){
  const {root,person,art}=model,shown=!!actor.active||actor.respawn>0,speed=Math.hypot(actor.vx??0,actor.vz??0);
  person.active=shown;root.visible=shown;root.position.set(actor.x,0,actor.z);
  // Match actors already use -Z as forward, as does the shared human rig.
  root.rotation.set(0,actor.yaw,0);person.gaitSpeed=actor.active?speed:0;
  const state=!actor.active?'death':actor.stagger>0?'hit':actor.blow>.8&&speed<.2?'attack':speed>.05?'run':'idle';
  if(state!==model.state){art.react(person,{dead:state==='death'});model.state=state;}
  if(Number.isFinite(actor.hp)&&actor.hp<model.lastHP)art.react(person,{hit:true,dir:actor.hitDirection,head:actor.hitHead});model.lastHP=actor.hp??model.lastHP;
  person.stagger=actor.staggerDuration?Math.max(0,(actor.stagger??0)/actor.staggerDuration):0;person.backwards=person.stagger>0;
  person.attack=state==='attack'?Math.max(0,Math.min(1,(actor.blow-.65)*1.6)):0;
  art.update(dt);
  if(!actor.active&&shown)root.position.y=-Math.min(.17,Math.max(0,2.6-actor.respawn)*.075);
}
