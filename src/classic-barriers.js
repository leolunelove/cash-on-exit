import * as THREE from 'three';
import {createContractInteraction} from './contract-interaction.js';
import {createClassicBarrierAudio} from './classic-barrier-audio.js';

const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const living=z=>z&&!['gone','dead'].includes(z.state)&&z.hp>0;
const mix=(a,b,t)=>a.map((n,i)=>n+(b[i]-n)*t);
export const BARRIER_RULES=Object.freeze({repairSeconds:1.30,repairCommit:.88,points:10,waveAllowance:60,tearSeconds:2.1,vaultSeconds:1.75});

/** Physical window entry and interruptible repair, scoped to the classic bunker.
 * Wave ownership stays with game.js; a reserved actor counts alive from outside
 * approach until death, including while the last plank is being pulled away. */
export function createClassicBarriers({world,zombies,rig,vm,audio,camera,onReward=()=>{},random=Math.random,interaction=null,feedback=null}){
 const hands=interaction??createContractInteraction({world,vm,rig,camera,audio});
 const sound=feedback??createClassicBarrierAudio(audio);
 const windows=(world.meta.windows??[]).map(raw=>({...raw,actor:null,phase:'idle',elapsed:0,lastUsed:-100,tearIndex:-1,
  boards:raw.boards.map(b=>({...b,mesh:world.scene.getObjectByName(b.name),home:new THREE.Vector3(...b.at),rotation0:new THREE.Euler(...b.rotation),intact:true,fallAge:0,falling:false})).filter(b=>b.mesh)}));
 let time=0,repair=null,wave=0,earned=0,disposed=false,blockedUntilRelease=false;
 const solid=(b,on)=>{const i=world.solid.indexOf(b.mesh);if(on&&i<0)world.solid.push(b.mesh);else if(!on&&i>=0)world.solid.splice(i,1);};
 const home=b=>{b.mesh.position.copy(b.home);b.mesh.rotation.copy(b.rotation0);b.mesh.visible=true;b.mesh.updateMatrixWorld(true);};
 const remaining=w=>w.boards.filter(b=>b.intact).length;
 const distance=w=>Math.hypot(rig.pos.x-w.at[0],rig.pos.z-w.at[2]);
 const facing=w=>{const dx=w.at[0]-rig.pos.x,dz=w.at[2]-rig.pos.z,d=Math.hypot(dx,dz);return d<.15||(-dx*Math.sin(rig.yaw)-dz*Math.cos(rig.yaw))/d>.68;};
 const inside=w=>(rig.pos.x-w.at[0])*w.normal[0]+(rig.pos.z-w.at[2])*w.normal[2]>.2;
 const reachable=w=>{const n=zombies.nav;if(!n?.route)return true;return !!n.route(w.inside[0],w.inside[2],rig.pos.x,rig.pos.z).length;};
 const target=()=>windows.filter(w=>inside(w)&&distance(w)<1.3&&facing(w)).sort((a,b)=>distance(a)-distance(b))[0]??null;
 function cancelRepair(){
  if(!repair)return;const b=repair.board;
  if(!repair.committed){b.mesh.position.copy(repair.oldPos);b.mesh.quaternion.copy(repair.oldQ);b.mesh.visible=repair.oldVisible;b.falling=repair.oldFalling;b.fallAge=repair.oldFallAge;}
  hands.cancel();repair=null;vm.interactionLower=0;vm.lower=0;blockedUntilRelease=true;
 }
 function beginRepair(w){
  if(repair||distance(w)>.93||!inside(w)||!facing(w)||w.phase==='vault'||vm.reloading)return false;
  const b=w.boards.find(b=>!b.intact);if(!b)return false;
  const r={window:w,board:b,elapsed:0,committed:false,at:rig.pos.clone(),oldPos:b.mesh.position.clone(),oldQ:b.mesh.quaternion.clone(),oldVisible:b.mesh.visible,oldFalling:b.falling,oldFallAge:b.fallAge};
  repair=r;b.falling=false;vm.triggerHeld=false;rig.aiming=false;
  const point=b.home.clone();point.addScaledVector(new THREE.Vector3(...w.normal),.04);
  hands.start('barrier-repair',{target:point,normal:new THREE.Vector3(...w.normal)});
  return true;
 }
 function finishBoard(r){
  if(r!==repair||r.committed)return;r.committed=true;r.board.intact=true;r.board.falling=false;home(r.board);solid(r.board,true);
  sound.play('repair',r.board.home.toArray(),{gain:.8});
  const amount=wave>0?Math.min(BARRIER_RULES.points,BARRIER_RULES.waveAllowance-earned):0;
  if(amount>0){earned+=amount;onReward(amount,r.window.id);}
 }
 function breakBoard(w,b){
  if(repair?.board===b)cancelRepair();b.intact=false;b.falling=true;b.fallAge=0;b.landed=false;solid(b,false);home(b);
  sound.play('break',b.home.toArray());w.tearIndex=-1;w.elapsed=0;
 }
 function pose(w,action,p,at,boardHeight){
  zombies.poseWindow?.(w.actor,{at,yaw:Math.atan2(w.normal[0],w.normal[2]),action,progress:p,boardHeight,sill:[w.at[0],.84,w.at[2]]});
 }
 const api={
  windows,
  spawn(name,{prey=null}={}){
   if(disposed||!zombies.spawnWindow)return null;
   const choices=windows.filter(w=>!living(w.actor)&&w.boards.length&&reachable(w));
   if(!choices.length)return null;
   const scored=choices.map(w=>({w,score:Math.min(distance(w),8)*.22+Math.min(time-w.lastUsed,20)*.12+random()*1.4})).sort((a,b)=>b.score-a.score);
   const w=scored[0].w,z=zombies.spawnWindow(name,{at:w.approach,yaw:Math.atan2(w.normal[0],w.normal[2]),prey});if(!z)return null;
   w.actor=z;w.phase='approach';w.elapsed=0;w.tearIndex=-1;w.lastUsed=time;return z;
  },
  offer(){
   const w=target();if(!w)return null;const n=remaining(w);
   let text=n===w.boards.length?'BARRIER SECURE':w.phase==='vault'?'STAND CLEAR':distance(w)>.93?'MOVE CLOSER TO REBUILD':repair?.window===w?'REBUILDING '+Math.floor(Math.min(1,repair.elapsed/BARRIER_RULES.repairSeconds)*100)+'%':'HOLD E · REBUILD';
   if(text==='HOLD E · REBUILD'&&wave>0&&earned<BARRIER_RULES.waveAllowance)text+=' · +10';
   return {barrier:w,text:`${text}  /  ${n}/${w.boards.length}`};
  },
  use(w=target()){blockedUntilRelease=false;return !!w&&(repair?.window===w||beginRepair(w));},
  cancelRepair,
  update(dt,state={}){
   if(disposed||!Number.isFinite(dt)||dt<=0)return;dt=Math.min(dt,.1);time+=dt;
   if(state.wave!==undefined&&state.wave!==wave){wave=state.wave;earned=0;}
   sound.update?.(dt,{paused:!!state.paused||!!state.dead});
   if(state.paused||state.dead){cancelRepair();return;}
   if(!state.holding)blockedUntilRelease=false;
   if(repair&&(!state.holding||rig.pos.distanceTo(repair.at)>.13||!facing(repair.window)||vm.triggerHeld||vm.reloading))cancelRepair();
   if(!repair&&!blockedUntilRelease&&state.holding&&!vm.triggerHeld&&!vm.reloading){const w=target();if(w)beginRepair(w);}
   if(repair){
    const r=repair,b=r.board;r.elapsed+=dt;vm.lower=1;rig.aiming=false;
    if(!r.committed){const p=smooth(r.elapsed/.84);b.mesh.visible=true;b.mesh.position.copy(b.home).addScaledVector(new THREE.Vector3(...r.window.normal),.28*(1-p));b.mesh.position.y-=.55*(1-p);b.mesh.rotation.copy(b.rotation0);b.mesh.rotateZ(-.16*(1-p));b.mesh.updateMatrixWorld(true);}
    hands.update(dt);
    if(r.elapsed>=BARRIER_RULES.repairCommit)finishBoard(r);
    if(r.elapsed>=BARRIER_RULES.repairSeconds){hands.cancel();repair=null;vm.lower=0;}
   }
   for(const w of windows){
    for(const b of w.boards)if(b.falling){
     b.fallAge+=dt;const t=b.fallAge;b.mesh.position.copy(b.home).addScaledVector(new THREE.Vector3(...w.normal),Math.min(.62,t*.9));b.mesh.position.y=Math.max(.10,b.home.y+.28*t-3.7*t*t);b.mesh.rotation.copy(b.rotation0);b.mesh.rotateZ(Math.min(1.4,t*2.2));b.mesh.rotateX(Math.min(1.5,t*1.7));b.mesh.updateMatrixWorld(true);
     if(t>.65&&!b.landed){b.landed=true;sound.play('fall',b.mesh.position.toArray(),{gain:.5});}if(t>8){b.falling=false;b.mesh.visible=false;}
    }
    if(!living(w.actor)){if(w.actor){for(const b of w.boards)if(b.intact)home(b);w.actor=null;w.phase='idle';}continue;}
    if(w.actor.windowControl?.flinch>0)continue;
    w.elapsed+=dt;
    if(w.phase==='approach'){
     const p=smooth(w.elapsed/1.4);pose(w,'wait',p,mix(w.approach,w.outside,p));
     if(w.elapsed>=1.4){w.phase='tear';w.elapsed=0;}
    }else if(w.phase==='tear'){
     let b=w.boards[w.tearIndex];
     if(!b?.intact){w.tearIndex=w.boards.findLastIndex(b=>b.intact);b=w.boards[w.tearIndex];w.elapsed=0;if(b)sound.play('strain',b.home.toArray(),{gain:.65});}
     if(!b){w.phase='vault';w.elapsed=0;if(repair?.window===w)cancelRepair();sound.play('vault',w.at,{gain:.6});continue;}
     const duration=BARRIER_RULES.tearSeconds*(w.actor.who==='heavy'?.82:1),p=Math.min(1,w.elapsed/duration);
     pose(w,'tear',p,w.outside,b.home.y);home(b);b.mesh.position.addScaledVector(new THREE.Vector3(...w.normal),-.055*Math.sin(p*Math.PI));b.mesh.rotateZ(Math.sin(p*Math.PI*8)*.018+p*.035);b.mesh.updateMatrixWorld(true);
     if(p>=1)breakBoard(w,b);
    }else if(w.phase==='vault'){
     const p=Math.min(1,w.elapsed/BARRIER_RULES.vaultSeconds),at=mix(w.outside,w.inside,smooth(p));at[1]=Math.sin(Math.PI*p)*.48;pose(w,'vault',p,at);
     if(p>=1){zombies.releaseWindow?.(w.actor);w.actor=null;w.phase='idle';w.elapsed=0;}
    }
   }
  },
  pause(){cancelRepair();sound.pause();},
  reset(){cancelRepair();sound.reset();time=0;wave=0;earned=0;blockedUntilRelease=false;for(const w of windows){w.actor=null;w.phase='idle';w.elapsed=0;w.lastUsed=-100;w.tearIndex=-1;for(const b of w.boards){b.intact=true;b.falling=false;b.fallAge=0;b.landed=false;home(b);solid(b,true);}}},
  dispose(){if(disposed)return;cancelRepair();sound.dispose();hands.dispose();for(const w of windows)for(const b of w.boards)solid(b,false);disposed=true;},
  get repairing(){return !!repair;},
  get stats(){return {earned,allowance:BARRIER_RULES.waveAllowance,repair:repair?{window:repair.window.id,progress:Math.min(1,repair.elapsed/BARRIER_RULES.repairSeconds)}:null,windows:windows.map(w=>({id:w.id,boards:remaining(w),total:w.boards.length,phase:w.phase,actor:w.actor?.index??null}))};},
 };
 api.reset();return api;
}
