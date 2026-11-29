import {createContractAcoustics} from './contract-acoustics.js';
import {createContractTensionAudio} from './contract-tension-audio.js';

// These are occupied, inaccessible floors above the playable plans. They are
// acoustic scenery, never enemy spawns, objectives or navigation destinations.
export const CONTRACT_SOUND_PROFILES=Object.freeze({
 apartment:{above:[[6.85,2.90,4],[6.85,2.90,8]],pace:1.05},
 clinic:{above:[[6.6,3.00,2.8],[6.6,3.00,6.3]],pace:1.15},
 office:{above:[[3.8,3.05,9.4],[7.1,3.05,9.4]],pace:1.25},
 laundrette:{above:[[3.2,2.93,3.2],[6.1,2.93,3.2]],pace:1.35},
 motel:{above:[[5.8,2.83,5.6],[9.4,2.83,5.6]],pace:1.1},
 blackout:{above:[[3.8,2.95,4],[3.8,2.95,8]],pace:1.1},
});
const alive=actor=>actor&&actor.active!==false&&!actor.dead&&!['gone','dead'].includes(actor.state)&&(actor.hp===undefined||actor.hp>0);
const point=(actor,height)=>{const p=actor?.root?.position??actor?.group?.position;return p?[p.x,p.y+height,p.z]:null;};
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

/** Sparse, diegetic cues. A closed room sounds occupied only if its actor is
 * still there. Timers use game time; source lifetimes belong to WebAudio. */
export function createContractSoundscape({audio={},world={},doors,rig,camera,people=()=>[],infected=()=>[],random=Math.random,renderer=null,acoustics=null}={}){
 const sound=renderer??createContractTensionAudio(audio),space=acoustics??createContractAcoustics({world,doors,rig,camera});
 const profile=CONTRACT_SOUND_PROFILES[world.meta?.contractMap?.id??world.meta?.classicMap?.id]??null;
 const live=[],cooldown=new Map(),history=[];
 let age=0,next=5.5,phase=null,refresh=0,combat=0,aboveAt=0,vanPlayed=false,disposed=false,serial=0,lastState={};
 const rand=(a,b)=>a+(b-a)*Math.max(0,Math.min(1,Number(random())||0));
 const silence=()=>{for(const cue of live)cue.handle.stop();live.length=0;sound.pause();};
 const available=()=>audio.running&&!audio.held&&!audio.muted&&audio.ctx?.state!=='suspended'&&audio.ctx?.state!=='closed';
 const position=cue=>cue.actor?point(cue.actor,cue.kind==='shuffle'?.3:1.35):mix(cue.path[0],cue.path[1],Math.min(1,(age-cue.born)/(cue.handle?.duration??3)));
 function settings(cue,state){
  const at=position(cue);if(!at)return null;
  const trace=space.trace(at,{inVan:!!state.inVan,overhead:cue.kind==='overhead'});
  const stage=state.inVan?.34:state.phase==='inside'?1:.85;
  return {position:at,gain:cue.level*trace.gain*stage,cutoff:trace.cutoff,trace};
 }
 function emit(candidate,state){
  const cue={...candidate,born:age},s=settings(cue,state);if(!s||s.trace.distance>18||s.gain<(state.inVan?.003:.008))return false;
  cue.handle=sound.play({kind:cue.kind,position:s.position,gain:s.gain,cutoff:s.cutoff});if(!cue.handle?.active)return false;
  live.push(cue);cooldown.set(cue.id,age+rand(11,19));
  history.push({id:++serial,kind:cue.kind,source:cue.id,at:s.position.map(n=>+n.toFixed(2)),occluded:s.trace.occluded,cutoff:Math.round(s.cutoff),phase:state.phase});if(history.length>8)history.shift();
  if(cue.kind==='overhead')aboveAt=age+rand(20,31);
  return true;
 }
 function candidates(state){
  const choices=[];
  for(const actor of infected()??[]){
   if(!alive(actor))continue;const at=point(actor,1.35);if(!at)continue;
   const id='infected-'+(actor.index??actor.id),trace=space.trace(at,{inVan:!!state.inVan});
   if((cooldown.get(id)??0)>age||trace.distance>16)continue;
   // Waiting infected can breathe; a shuffle requires an actual moving gait.
   const moving=(actor.speed??0)>.15&&!['wait','hit'].includes(actor.state);
   choices.push({id,actor,kind:moving&&random()<.28?'shuffle':'infected',level:trace.visible?.67:1,score:(trace.occluded?5:2)+8/(trace.distance+1)});
  }
  for(const actor of people()??[]){
   if(!alive(actor)||actor.renderOnly||actor.id==='site-contact'||actor.following)continue;
   const at=point(actor,1.35);if(!at)continue;const id='person-'+actor.id,trace=space.trace(at,{inVan:!!state.inVan});
   // No ventriloquism from a visible, idle face. Near, hidden occupants shift
   // their weight or murmur on the other side of the real wall/door.
   if(trace.visible||!trace.occluded||trace.distance>16||(cooldown.get(id)??0)>age)continue;
   choices.push({id,actor,kind:random()<.65?'murmur':'shuffle',level:.88,score:4+8/(trace.distance+1)});
  }
  if(profile&&age>=aboveAt){
   const path=profile.above,trace=space.trace(path[0],{inVan:!!state.inVan,overhead:true});
   if(trace.distance<17)choices.push({id:'upper-floor',kind:'overhead',path:random()<.5?path:[path[1],path[0]],level:1,score:age>aboveAt+12?6:2.7});
  }
  return choices.sort((a,b)=>b.score-a.score);
 }
 const api={
  reset({phase:initial='equip'}={}){silence();sound.reset();cooldown.clear();history.length=0;age=0;next=5.5;phase=initial;refresh=0;combat=0;aboveAt=0;vanPlayed=false;serial=0;lastState={};},
  update(dt,state={}){
   if(disposed||!Number.isFinite(dt)||dt<=0)return;const step=Math.min(dt,.25);lastState=state;
   const paused=!!state.paused||!!state.ended;
   sound.update(step,{paused,duck:state.talking?.18:combat>0?.4:1});
   if(paused||!available()){silence();next=Math.max(next,age+1.2);return;}
   age+=step;combat=Math.max(0,combat-step);
   if(phase!==state.phase){
    if(phase==='van'||phase==='equip')next=Math.min(next,age+1.4);
    if(state.phase==='inside')next=Math.min(next,age+1.8);
    phase=state.phase;
   }
   for(let i=live.length-1;i>=0;i--){const cue=live[i];if(!cue.handle.active||cue.actor&&!alive(cue.actor)||age-cue.born>6){cue.handle.stop();live.splice(i,1);}}
   if((refresh-=step)<=0){
    refresh=.16;
    for(let i=live.length-1;i>=0;i--){const cue=live[i],s=settings(cue,state);
     if(!s||cue.kind==='murmur'&&s.trace.visible){cue.handle.stop();live.splice(i,1);continue;}
     cue.handle.update({position:s.position,gain:s.gain,cutoff:s.cutoff});
    }
   }
   if(age<next||state.talking||combat>0||live.length>=2||state.inVan&&vanPlayed)return;
   const pick=candidates(state)[0];
   if(pick&&emit(pick,state)){if(state.inVan)vanPlayed=true;next=age+rand(5.8,9.2)*(profile?.pace??1);}
   else next=age+1.5;
  },
  event(kind){if(disposed)return;if(kind==='shot'){combat=1.4;next=Math.max(next,age+3.5);}else if(kind==='entry-door'||kind==='van-door')next=Math.min(next,age+1.3);},
  pause(){silence();next=Math.max(next,age+1.2);},
  dispose(){if(disposed)return;silence();sound.dispose();cooldown.clear();disposed=true;},
  get stats(){return {phase:phase??'inside',active:live.length,played:sound.stats?.played??{},last:history.map(e=>({...e,at:[...e.at]})),voices:live.map(c=>{const s=settings(c,lastState);return {kind:c.kind,source:c.id,cutoff:Math.round(s?.cutoff??0),gain:+(s?.gain??0).toFixed(3),position:s?.position};})};},
 };
 return api;
}
