import {resolveLoadout} from './equipment.js';

/** A fresh issue of owned equipment on each deployment, without spending twice. */
export function issueFieldKit(ledger,rig,vm){
 const loadout=resolveLoadout(ledger),{weapon,stats}=loadout;
 vm.weapon=weapon;vm.mag=weapon.stats.mag;vm.quick=1.2*stats.reloadScale;
 vm.triggerHeld=false;vm.refill();vm.reserve=Math.floor(weapon.stats.reserve*stats.reserveScale);
 rig.speedScale=stats.moveScale;
 return {loadout,armor:stats.armor,medkits:stats.medkits,heal:stats.heal};
}
export function absorbDamage(kit,amount){
 const incoming=Math.max(0,Number(amount)||0),absorbed=Math.min(kit.armor,incoming);
 kit.armor-=absorbed;return incoming-absorbed;
}
export function useTraumaKit(kit,run){
 if(!kit.medkits||run.hp>=100||!['active','extracting'].includes(run.state))return false;
 kit.medkits--;run.hp=Math.min(100,run.hp+kit.heal);return true;
}

/** One trigger pull is one shot even when several pellets hit different actors. */
export function firePellets(weapon,shots,emit){
 const count=weapon?.stats.pellets??1;let result=null;
 shots.damage=weapon?.stats.damage;
 shots.batch=true;
 try{
  for(let i=0;i<count;i++){
   shots.pelletIndex=i;emit(i,count);
   const hit=shots.lastBody;
   if(hit&&(!result||hit.killed||hit.head&&!result.killed))result=hit;
  }
 }finally{shots.batch=false;shots.pelletIndex=0;}
 return result;
}
