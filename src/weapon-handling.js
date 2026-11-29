import * as THREE from 'three';
import {shellReloadWindow,shellSeatProgress} from './shell-reload.js';

const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,Number.isFinite(v)?v:a));
const smooth=v=>{v=clamp(v);return v*v*(3-2*v);};
const ramp=(p,a,b)=>smooth((p-a)/(b-a));
const pulse=(p,a,b,c,d)=>ramp(p,a,b)*(1-ramp(p,c,d));
const NAMES=['magazine','slide','bolt','pump','cylinder','cylinderCrane','trigger','loaderLid','shell','pod','speedloader','ejector'];
const CONSUMABLES=new Set(['shell','pod','speedloader']);
const kinds=new Set(['marker','pistol','compact','rifle','burst','marksman','sniper','shotgun','revolver']);
const kindOf=value=>({paintball:'marker','compact-smg':'compact','pump-shotgun':'shotgun',carbine:'rifle'}[value]??(kinds.has(value)?value:'pistol'));
const readPoint=(value,out)=>value?.isVector3?out.copy(value):out.fromArray(Array.isArray(value)?value:value?.position?.isVector3?value.position.toArray():Array.isArray(value?.position)?value.position:[0,0,0]);
const readRotation=(value,out)=>value?.isQuaternion?out.copy(value):Array.isArray(value)?out.fromArray(value):out.identity();
const posePart=()=>({position:new THREE.Vector3(),quaternion:new THREE.Quaternion(),visible:true});
const poseHand=()=>({position:new THREE.Vector3(),quaternion:new THREE.Quaternion(),grip:1,trigger:0,contact:null});

export function recommendedHandlingDuration(kind,{missing=1,empty=false}={}){
 kind=kindOf(kind);missing=Math.max(1,Math.min(12,Math.round(Number(missing)||1)));
 if(kind==='shotgun')return .80+missing*.48;
 if(kind==='marker')return 2.15;
 if(kind==='revolver')return 2.25;
 return(kind==='pistol'?1.55:kind==='sniper'?2.15:1.85)+(empty?.28:0);
}

/** Deterministic weapon mechanics. Ammunition belongs to the game rules.
 * Reload progress is read from their remaining/duration values every frame.
 * Part transforms are offsets from cached rest transforms, never accumulated.
 * Hand targets are palm centres in weapon-root-local metres; quaternion is a
 * delta from the authored grip, as consumed by weapon-hands.js.
 */
export function createWeaponHandling({kind,weapon={},ammunition='live',root=null,parts=root?.userData?.weaponRig?.parts??{},anchors=root?.userData?.weaponRig?.anchors??{}}={}){
 kind=kindOf(kind??weapon.kind??weapon.id);ammunition=kind==='marker'?'paint':ammunition;
 const sidearm=kind==='pistol'||kind==='revolver',long=!sidearm;
 const defaults={gripRight:[.024,-.098,-.014],gripLeft:[-.025,-.075,long?-.32:-.16],magazine:[0,-.12,kind==='burst'?.052:sidearm?.035:-.17],charge:[-.022,.045,sidearm?.045:.002],loadingPort:[0,-.045,-.15],cylinder:[0,-.004,-.11],pump:[-.025,-.075,-.41],loaderLid:[.076,.24,-.13],pouch:[-.16,-.34,.12]};
 const points={},rotations={};for(const name of Object.keys(defaults)){points[name]=readPoint(anchors[name]??defaults[name],new THREE.Vector3());rotations[name]=readRotation(anchors[name]?.quaternion,new THREE.Quaternion());}
 const bound=new Map(),touch=new Map(),scratch=new THREE.Vector3(),scratchQ=new THREE.Quaternion(),inverseQ=new THREE.Quaternion(),rootQ=new THREE.Quaternion(),deltaEuler=new THREE.Euler(),podLift=new THREE.Vector3(-.015,.10,0);
 root?.updateWorldMatrix(true,true);
 for(const name of NAMES){const value=parts[name],node=typeof value==='string'?root?.getObjectByName(value):value;if(node?.isObject3D)bound.set(name,{node,position:node.position.clone(),quaternion:node.quaternion.clone(),visible:node.visible});}
 const contactPart={magazine:'magazine',charge:kind==='pistol'?'slide':'bolt',pump:'pump',cylinder:bound.has('cylinderCrane')?'cylinderCrane':'cylinder',loaderLid:'loaderLid',loadingPort:null};
 for(const [anchor,name]of Object.entries(contactPart)){
  const b=bound.get(name);if(!b||!root)continue;
  const local=b.node.worldToLocal(root.localToWorld(points[anchor].clone()));
  const baseQ=b.node.getWorldQuaternion(new THREE.Quaternion());root.getWorldQuaternion(rootQ).invert();baseQ.premultiply(rootQ);
  touch.set(anchor,{node:b.node,local,baseQ});
 }
 const pose={kind,phase:'ready',reloadProgress:0,shotProgress:1,flash:false,gun:posePart(),parts:Object.fromEntries(NAMES.map(name=>[name,posePart()])),hands:{left:poseHand(),right:poseHand()},cues:[],shellIndex:0,shellCount:0};
 let disposed=false,paused=false,active=true,clock=0,serial=0,reload=null,lastRemaining=0,emptySlide=false,index=0;
 const shots=[],seen=new Set(),seenOrder=[],pending=[];
 function identity(){
  pose.gun.position.set(0,0,0);pose.gun.quaternion.identity();pose.flash=false;pose.phase='ready';pose.reloadProgress=0;pose.shotProgress=1;pose.shellIndex=0;pose.shellCount=0;
  for(const name of NAMES){const part=pose.parts[name];part.position.set(0,0,0);part.quaternion.identity();part.visible=CONSUMABLES.has(name)?false:bound.get(name)?.visible??true;}
  for(const [side,anchor]of [['left','gripLeft'],['right','gripRight']]){const hand=pose.hands[side];hand.position.copy(points[anchor]);hand.quaternion.copy(rotations[anchor]);hand.grip=1;hand.trigger=0;hand.contact=null;}
 }
 function rotate(name,x=0,y=0,z=0){pose.parts[name].quaternion.setFromEuler(deltaEuler.set(x,y,z));}
 function apply(){
  for(const [name,b]of bound){const p=pose.parts[name];
   if(CONSUMABLES.has(name)&&root&&p.visible){scratch.copy(p.position);root.localToWorld(scratch);b.node.parent?.worldToLocal(scratch);b.node.position.copy(scratch);root.getWorldQuaternion(rootQ);b.node.parent?.getWorldQuaternion(inverseQ);b.node.quaternion.copy(inverseQ.invert()).multiply(rootQ).multiply(p.quaternion).multiply(b.quaternion);}
   else{b.node.position.copy(b.position).add(p.position);b.node.quaternion.copy(b.quaternion).multiply(p.quaternion);}
   b.node.visible=p.visible;
  }
  root?.updateWorldMatrix(true,true);
 }
 function target(anchor,out,rotation){
  const t=touch.get(anchor);
  if(t&&root){out.copy(t.local);t.node.localToWorld(out);root.worldToLocal(out);t.node.getWorldQuaternion(rotation);root.getWorldQuaternion(rootQ).invert();rotation.premultiply(rootQ).multiply(inverseQ.copy(t.baseQ).invert());}
  else{out.copy(points[anchor]);rotation.identity();const name=contactPart[anchor];if(name){out.add(pose.parts[name].position);rotation.copy(pose.parts[name].quaternion);}}
 }
 function handTo(side,anchor,weight=1,grip=1,offset=null){
  const hand=pose.hands[side];target(anchor,scratch,scratchQ);if(offset)scratch.add(offset);hand.position.lerp(scratch,clamp(weight));hand.quaternion.slerp(scratchQ,clamp(weight));hand.grip=grip;hand.contact=weight>.999?anchor:null;
 }
 function cue(name,at,previous,p,extra={}){if(previous<at&&p>=at)pose.cues.push({kind:name,...extra});}
 function reloadParts(p){
  // Bring the working side into the lower camera picture. The marker's tall
  // loader and compact sidearms need less lift than a shouldered long gun.
  pose.reloadProgress=p;const open=pulse(p,0,.10,.92,1),lift=kind==='marker'?.03:sidearm?.065:kind==='shotgun'?.10:.15,roll=kind==='marker'?.12:sidearm?.24:kind==='shotgun'?.38:.32;
  // Turn the receiver into view while keeping a shoulder stock to the right
  // of the camera, clear of the magazine and loading-port work.
  pose.gun.position.y+=lift*open;pose.gun.quaternion.setFromEuler(deltaEuler.set(.08*open,(long&&kind!=='marker'?.42:-.08)*open,roll*open));
  if(kind==='shotgun'){
   const {shells:n,start,end}=shellReloadWindow(reload.plan,reload.missing),tail=1-end,slot=clamp((p-start)/(end-start))*n,i=Math.min(n-1,Math.floor(slot)),t=slot-i;
   pose.shellIndex=i;pose.shellCount=n;pose.phase=p<start?'reach-shell':p<end?'insert-shell':p<end+tail*.77?'pump':'ready';
   const shell=pose.parts.shell;const insertion=ramp(t,.12,.70)*(1-ramp(t,.78,1));shell.visible=p>=start&&p<end&&t<.80;shell.position.copy(points.pouch).lerp(points.loadingPort,insertion);shell.quaternion.setFromEuler(deltaEuler.set(0,0,Math.PI/2));
   pose.parts.pump.position.z=.075*pulse(p,end+tail*2/22,end+tail*8/22,end+tail*11/22,end+tail*18/22);
  }else if(kind==='marker'){
   pose.phase=p<.20?'open-loader':p<.43?'reach-pod':p<.76?'pour':p<.93?'close-loader':'ready';
   rotate('loaderLid',-1.8*pulse(p,.10,.20,.82,.91));
   const pod=pose.parts.pod;pod.visible=p>.22&&p<.83;const pour=ramp(p,.28,.46),put=ramp(p,.73,.86);
   pod.position.copy(points.pouch).lerp(points.loaderLid, pour).addScaledVector(podLift,pour);pod.position.lerp(points.pouch,put);pod.quaternion.setFromEuler(deltaEuler.set(0,0,-2.65*pulse(p,.43,.51,.69,.77)));
  }else if(kind==='revolver'){
   pose.phase=p<.20?'open-cylinder':p<.38?'eject':p<.69?'load-cylinder':p<.90?'close-cylinder':'ready';
   const swing=pulse(p,.08,.20,.75,.89);pose.parts.cylinderCrane.position.x=-.055*swing;rotate('cylinderCrane',0,0,.18*swing);
   if(!bound.has('cylinderCrane'))pose.parts.cylinder.position.x=-.055*swing;
   pose.parts.ejector.position.z=.04*pulse(p,.25,.29,.32,.37);
   const loader=pose.parts.speedloader;loader.visible=p>.39&&p<.71;loader.position.copy(points.pouch).lerp(points.cylinder,ramp(p,.40,.57));loader.position.x-=.055*swing;loader.position.z+=.09*(1-ramp(p,.50,.62));
  }else{
   pose.phase=p<.18?'grasp-magazine':p<.39?'remove-magazine':p<.52?'reach-magazine':p<.70?'insert-magazine':p<.79?'seat-magazine':reload.empty&&p<.95?'charge':'ready';
   const out=ramp(p,.18,.39),insert=ramp(p,.48,.70),travel=out*(1-insert),mag=pose.parts.magazine;
   mag.position.set(-.08*travel,-.14*travel,.06*travel);rotate('magazine',-.12*travel,0,.16*travel);mag.visible=!(p>.40&&p<.48);
   if(reload.empty){const back=kind==='pistol'?1-ramp(p,.90,.95):pulse(p,.83,.88,.90,.95);pose.parts[kind==='pistol'?'slide':'bolt'].position.z=.038*back;}
  }
 }
 function reloadHands(p){
  if(kind==='shotgun'){
   const {shells:n,start,end}=shellReloadWindow(reload.plan,reload.missing),tail=1-end;
   if(p<start){pose.hands.left.position.lerp(points.pouch,ramp(p,start*2/15,start));pose.hands.left.grip=.55;}
   else if(p<end){pose.hands.left.position.copy(pose.parts.shell.position);pose.hands.left.quaternion.copy(pose.parts.shell.quaternion);pose.hands.left.grip=.68;pose.hands.left.contact=pose.parts.shell.visible?'shell':null;if(pose.shellIndex===n-1){const t=clamp((p-start)/(end-start))*n-pose.shellIndex;pose.hands.left.position.lerp(points.gripLeft,ramp(t,.80,1));}}
   else handTo('left','pump',pulse(p,end,end+tail*4/22,end+tail*18/22,1));
  }else if(kind==='marker'){
   if(p<.22)handTo('left','loaderLid',pulse(p,.02,.09,.18,.23),.55);
   else if(p<.82){pose.hands.left.position.copy(pose.parts.pod.position);pose.hands.left.quaternion.copy(pose.parts.pod.quaternion);pose.hands.left.grip=.82;pose.hands.left.contact='pod';}
   else handTo('left','loaderLid',pulse(p,.82,.85,.94,1),.50);
  }else if(kind==='revolver'){
   if(p<.39)handTo('left','cylinder',pulse(p,.02,.08,.33,.40),.65);
   else if(p<.73){pose.hands.left.position.copy(pose.parts.speedloader.position);pose.hands.left.grip=.75;pose.hands.left.contact=pose.parts.speedloader.visible?'speedloader':null;}
   else handTo('left','cylinder',pulse(p,.73,.77,.92,1),.60);
  }else{
   if(p<.79)handTo('left','magazine',pulse(p,.02,.14,.75,.81));
   else if(reload.empty)handTo('left','charge',pulse(p,.79,.83,.95,1),.70);
  }
 }
 function shellCues(queue=pose.cues){
  if(kind!=='shotgun'||!reload?.plan)return;
  const inserted=Math.min(reload.plan.shells,Math.max(0,reload.plan.inserted));
  while(reload.heard<inserted)queue.push({kind:'shell-seat',index:++reload.heard});
 }
 function reloadCues(previous,p){
  if(kind==='shotgun'){
   const window=shellReloadWindow(reload.plan,reload.missing),tail=1-window.end;
   if(reload.plan)shellCues();else for(let i=0;i<reload.missing;i++)cue('shell-seat',shellSeatProgress(window,i),previous,p,{index:i+1});
   cue('pump-back',window.end+tail*8/22,previous,p);cue('pump-forward',window.end+tail*17/22,previous,p);
  }else if(kind==='marker'){cue('loader-open',.20,previous,p);cue('pour',.51,previous,p);cue('loader-close',.91,previous,p);}
  else if(kind==='revolver'){cue('cylinder-open',.20,previous,p);cue('eject',.29,previous,p);cue('cylinder-load',.62,previous,p);cue('cylinder-close',.89,previous,p);}
  else{cue('mag-release',.18,previous,p);cue('mag-out',.39,previous,p);cue('mag-seat',.72,previous,p);if(reload.empty)cue('charge',.91,previous,p);}
  cue('ready',1,previous,p);
 }
 function shot({empty=false,serial:given,ammunition:type=ammunition,confirmed=false,reloadPlan=null}={}){
  if(disposed||(!confirmed&&(paused||!active||reload)))return false;const id=given??++serial,key=given===undefined?'internal:'+id:'external:'+id;if(seen.has(key))return false;
  // Game rules may complete a reload or resume and fire in the same simulation
  // step, before presentation samples the new state. Only their confirmed fire
  // event may cross that stale presentation guard; direct calls still cannot.
  if(confirmed){
   paused=false;active=true;
   if(reload){
    if(reloadPlan?.status==='cancelled'){shellCues(pending);pending.push({kind:'reload-cancel'});}
    else{const from=pose.cues.length;reloadCues(reload.progress,1);pending.push(...pose.cues.splice(from));}
    reload=null;lastRemaining=0;emptySlide=false;
   }
  }
  seen.add(key);seenOrder.push(key);if(seenOrder.length>64)seen.delete(seenOrder.shift());
  const strength=type==='paint'?.32:type==='airsoft'?.42:1;
  shots.push({age:0,previous:0,strength,live:type==='live',side:((Math.imul(Number(id)||1,1103515245)>>>0)%200-100)/100});if(shots.length>12)shots.shift();emptySlide=!!empty;index=(index+1)%6;pending.push({kind:'shot',serial:id});return true;
 }
 function update(dt,{reloadRemaining=0,reloadDuration=weapon.reload??1.5,reloadPlan=null,ammo,capacity=weapon.ammo??weapon.stats?.mag??1,paused:hold=false,active:enabled=true,aim=0,carry=0,speed=0}={}){
  pose.cues.length=0;if(disposed)return pose;paused=!!hold;active=!!enabled;if(paused)return pose;if(!active){reset();active=false;return pose;}
  dt=Number.isFinite(dt)?Math.max(0,dt):0;clock+=dt;pose.cues.push(...pending.splice(0));identity();
  const duration=Number.isFinite(reloadDuration)&&reloadDuration>0?reloadDuration:1.5,remaining=clamp(reloadRemaining,0,duration);
  if(remaining>0){
   if(!reload||remaining>lastRemaining+.03||(reloadPlan&&reload.plan?.id!==reloadPlan.id)){reload={duration,missing:reloadPlan?.shells??Math.max(1,Math.min(12,Math.round(capacity-(Number(ammo)||0)))),empty:(Number(ammo)||0)===0,startAmmo:Number(ammo)||0,progress:-1e-9,plan:reloadPlan,heard:0};shots.length=0;pose.cues.push({kind:'reload-start'});}
   const p=clamp(1-remaining/duration);reloadParts(p);reloadCues(reload.progress,p);reload.progress=p;reload.duration=duration;
  }else if(reload){
   const authoritative=reloadPlan??reload.plan;
   const complete=authoritative?authoritative.status==='complete':Number.isFinite(ammo)?ammo>reload.startAmmo:lastRemaining<=dt+.001;
   if(complete){reloadCues(reload.progress,1);pose.reloadProgress=1;emptySlide=false;}else pose.cues.push({kind:'reload-cancel'});
   reload=null;
  }
  lastRemaining=remaining;
  let kick=0,side=0,back=0;for(const s of shots){s.previous=s.age;s.age+=dt;const envelope=(1-Math.exp(-s.age/ .008))*Math.exp(-s.age/.075);kick+=envelope*s.strength;side+=envelope*s.side*s.strength;back+=envelope*s.strength;if(s.live&&s.age<.035)pose.flash=true;}
  while(shots.length&&shots[0].age>1.1)shots.shift();
  const latest=shots.at(-1),age=latest?.age??10;pose.shotProgress=clamp(age/(kind==='sniper'?.86:kind==='shotgun'?.55:.11));
  if(!reload){
   if(kind==='shotgun'){const pump=pulse(age,.10,.25,.29,.52);pose.parts.pump.position.z=.075*pump;if(pump>0)pose.phase='pump';}
   else if(kind==='sniper'){const lift=pulse(age,.12,.24,.69,.85),pull=.085*pulse(age,.26,.46,.49,.70);rotate('bolt',0,0,-1.05*lift);pose.parts.bolt.position.z=pull;if(lift>0)pose.phase='cycle-bolt';}
   else if(kind==='revolver')rotate('cylinder',0,0,-index*Math.PI/3);
   else pose.parts[kind==='pistol'?'slide':'bolt'].position.z=.036*Math.max(pulse(age,0,.02,.035,.09),kind==='pistol'&&emptySlide?1:0);
   if(latest){for(const[name,at]of kind==='shotgun'?[['pump-back',.25],['pump-forward',.52]]:kind==='sniper'?[['bolt-open',.24],['bolt-back',.46],['bolt-close',.85]]:[])if(latest.previous<at&&age>=at)pose.cues.push({kind:name});}
  }
  pose.parts.trigger.quaternion.setFromEuler(deltaEuler.set(Math.min(1,kick*2)*.14,0,0));
  const amount=kind==='shotgun'?.11:kind==='sniper'?.09:kind==='marker'?.055:.075,lower=clamp(carry),walking=clamp(speed/4);
  pose.gun.position.z+=Math.min(.055,back*.035)+.055*lower;pose.gun.position.y-=.17*lower;
  pose.gun.quaternion.multiply(scratchQ.setFromEuler(deltaEuler.set(Math.min(.15,kick*amount)*(1-.18*clamp(aim))-.28*lower,side*.012,Math.sin(clock*7)*.003*walking*(1-clamp(aim)))));
  pose.hands.right.trigger=clamp(kick*2);
  apply();if(reload)reloadHands(reload.progress);else if(kind==='shotgun')handTo('left','pump',1);else if(kind==='sniper')handTo('right','charge',pulse(age,.09,.13,.85,.97),.75);
  return pose;
 }
 function reset(){reload=null;lastRemaining=0;emptySlide=false;paused=false;active=true;shots.length=pending.length=seenOrder.length=0;seen.clear();index=serial=0;clock=0;pose.cues.length=0;identity();apply();}
 function dispose(){if(disposed)return;reset();for(const b of bound.values()){b.node.position.copy(b.position);b.node.quaternion.copy(b.quaternion);b.node.visible=b.visible;}disposed=true;}
 reset();return{pose,shot,update,reset,dispose,get reloading(){return!!reload;},get kind(){return kind;}};
}
