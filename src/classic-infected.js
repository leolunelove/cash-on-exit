import {createContractAssets} from './contract-assets.js';
import {createContractInfected} from './contract-infected.js';

/** The existing survival actors keep their health, AI, wave roles and collision.
 * Only their visible bodies and bullet-hit surfaces become dressed infected
 * humans. Barrier poses use the same authoritative windowControl as the AI.
 * Update after zombies/barriers; this wrapper owns its art.update call.
 */
export function createClassicInfected({world,vm,rig,camera}={}){
 const zombies=vm?.zombies??{},art=createContractAssets({world,vm:vm??{},rig,camera}),bridge=createContractInfected({art,zombies,rig,preserveNativeBehavior:true,preallocate:true}),bound=new WeakSet();let disposed=false;
 function bind(){
  for(const person of bridge.skins.values()){
   if(bound.has(person))continue;bound.add(person);person.arrivalLight=true;
   const update=person.visual.update;
   person.visual.update=(state,dt)=>{
    const actor=person.infectedActor,window=actor?.state==='window'?actor.windowControl:null;
    return update({...state,window},dt);
   };
  }
 }
 function update(dt=0){
  if(disposed)return;dt=Math.max(0,Math.min(.1,Number(dt)||0));bridge.update(dt);bind();
  for(const person of bridge.skins.values()){
   const actor=person.infectedActor,window=actor?.state==='window'?actor.windowControl:null;
   if(window){
    const distance=person.lastPosition.distanceTo(person.root.position);
    person.gaitSpeed=window.action==='wait'&&dt>0&&distance<1?Math.min(1.6,distance/dt):0;
    person.attack=0;
   }
  }
  art.update(dt);
 }
 function reset(){if(disposed)return;bridge.reset({reuse:true});update(0);}
 function dispose(){if(disposed)return;bridge.dispose();art.reset();disposed=true;}
 update(0);
 return {update,reset,dispose,skins:bridge.skins,art};
}
