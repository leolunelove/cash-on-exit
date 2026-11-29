// The training simulation is independent of rendering so match rules and collision
// can be verified without a graphics device. All hits are non-lethal training hits.
import { AIRSOFT_WEAPONS, getTrainingMode, getDifficulty } from './training-modes.js';
import {createShellReloadPlan,isShellWeapon,seatedShellCount} from './shell-reload.js';
export const WEAPONS = AIRSOFT_WEAPONS;
import {getLayout} from './arena-layouts.js';
const DEFAULT_LAYOUT=getLayout('warehouse');
export const ARENA={width:DEFAULT_LAYOUT.width,depth:DEFAULT_LAYOUT.depth};
export const COVER=DEFAULT_LAYOUT.cover;
export const SPAWNS=DEFAULT_LAYOUT.spawns;
export const COLOURS=['#c6ad49','#b37448','#82914c','#b49a60','#789493','#b48c42'];
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const mix=(a,b,t)=>a+(b-a)*t;

export function canStand(x,z,r=.4,layout=DEFAULT_LAYOUT) {
  return Math.abs(x)<layout.width/2-r && Math.abs(z)<layout.depth/2-r && !layout.cover.some(b=>Math.abs(x-b.x)<b.w/2+r && Math.abs(z-b.z)<b.d/2+r);
}
export function moveActor(a,dx,dz,layout=DEFAULT_LAYOUT) {
  // Substeps prevent a long frame or fast sprint crossing a thin barricade.
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.16));
  for(let i=0;i<n;i++) {
    if(canStand(a.x+dx/n,a.z,.4,layout))a.x+=dx/n;
    if(canStand(a.x,a.z+dz/n,.4,layout))a.z+=dz/n;
  }
}

// Segment / box intersection, including the entry normal for paint decals.
export function segmentBox(a,b,box) {
  let lo=0,hi=1,normal={x:0,y:0,z:0};
  for(const k of ['x','y','z']) {
    const delta=b[k]-a[k],mn=box.min[k],mx=box.max[k];
    if(Math.abs(delta)<1e-9){if(a[k]<mn||a[k]>mx)return null;continue;}
    let t1=(mn-a[k])/delta,t2=(mx-a[k])/delta,sign=-1;
    if(t1>t2){[t1,t2]=[t2,t1];sign=1;}
    if(t1>lo){lo=t1;normal={x:0,y:0,z:0};normal[k]=sign;}
    hi=Math.min(hi,t2);if(lo>hi)return null;
  }
  return lo>=0&&lo<=1?{t:lo,normal}:null;
}
export function traceWorld(a,b,layout=DEFAULT_LAYOUT) {
  let best=null;
  for(const box of layout.bounds){const h=segmentBox(a,b,box);if(h&&(!best||h.t<best.t))best=h;}
  for(const [key,limit,sign] of [['x',layout.width/2,1],['x',-layout.width/2,-1],['z',layout.depth/2,1],['z',-layout.depth/2,-1],['y',0,-1]]) {
    const delta=b[key]-a[key];if(Math.abs(delta)<1e-9)continue;
    const t=(limit-a[key])/delta;
    if(t>0&&t<=1&&(!best||t<best.t)){const p={x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t)};if(key==='y'||p.y<4.3){const normal={x:0,y:0,z:0};normal[key]=-sign;best={t,normal};}}
  }
  return best;
}
export function visible(a,b,layout=DEFAULT_LAYOUT) {return !traceWorld({x:a.x,y:1.48,z:a.z},{x:b.x,y:1.35,z:b.z},layout);}
function segmentSphere(a,b,c,r) {
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,ox=a.x-c.x,oy=a.y-c.y,oz=a.z-c.z;
  const A=dx*dx+dy*dy+dz*dz,B=2*(ox*dx+oy*dy+oz*dz),C=ox*ox+oy*oy+oz*oz-r*r;
  if(C<=0)return 0;
  const d=B*B-4*A*C;if(d<0||A===0)return null;
  const t=(-B-Math.sqrt(d))/(2*A);return t>=0&&t<=1?t:null;
}

export function createNavigator(layout=DEFAULT_LAYOUT) {
  const cols=layout.width-1,rows=layout.depth-1,x0=-layout.width/2+1,z0=-layout.depth/2+1;
  const xy=i=>({x:i%cols+x0,z:Math.floor(i/cols)+z0});
  const idx=(x,z)=>clamp(Math.round(z)-z0,0,rows-1)*cols+clamp(Math.round(x)-x0,0,cols-1);
  const free=Array.from({length:cols*rows},(_,i)=>{const p=xy(i);return canStand(p.x,p.z,.55,layout);});
  function nearest(x,z){let best=-1,d=Infinity;for(let i=0;i<free.length;i++){if(!free[i])continue;const p=xy(i),q=Math.hypot(p.x-x,p.z-z);if(q<d){d=q;best=i;}}return best;}
  return function route(a,b){
    let start=idx(a.x,a.z),end=idx(b.x,b.z);if(!free[start])start=nearest(a.x,a.z);if(!free[end])end=nearest(b.x,b.z);
    if(start<0||end<0)return [];
    const open=[start],from=new Int32Array(free.length).fill(-1),g=new Float32Array(free.length).fill(Infinity),closed=new Uint8Array(free.length);g[start]=0;
    const goal=xy(end);const heuristic=i=>{const p=xy(i);return Math.hypot(p.x-goal.x,p.z-goal.z);};
    for(let n=0;open.length&&n<2200;n++){
      let at=0;for(let j=1;j<open.length;j++)if(g[open[j]]+heuristic(open[j])<g[open[at]]+heuristic(open[at]))at=j;
      const current=open.splice(at,1)[0];if(current===end){const path=[];for(let i=end;i!==start&&i>=0;i=from[i])path.push(xy(i));return path.reverse();}
      closed[current]=1;const x=current%cols,z=Math.floor(current/cols);
      for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
        const nx=x+dx,nz=z+dz;if(nx<0||nx>=cols||nz<0||nz>=rows)continue;const next=nz*cols+nx;
        if(!free[next]||closed[next]||(dx&&dz&&(!free[z*cols+nx]||!free[nz*cols+x])))continue;
        const cost=g[current]+(dx&&dz?1.414:1);if(cost>=g[next])continue;g[next]=cost;from[next]=current;if(!open.includes(next))open.push(next);
      }
    }
    return [];
  };
}

export class PaintballMatch {
  constructor({random=Math.random,event=()=>{},mode='airsoft',layout='warehouse',difficulty='regular'}={}) {
    this.difficulty=getDifficulty(difficulty);this.resetStats();this.layout=getLayout(layout);this.mode=getTrainingMode(mode);this.weapons=this.mode.weapons;this.goal=this.mode.goal;
    this.random=random;this.event=event;this.route=createNavigator(this.layout);this.actors=[];this.balls=[];this.serial=0;this.state='lobby';this.clock=0;
    const names=['YOU','ROOK','MICA','KESTREL','ECHO','VESPER'];
    names.forEach((name,id)=>this.actors.push({id,name,colour:COLOURS[id],x:this.layout.spawns[id][0],z:this.layout.spawns[id][1],vx:0,vz:0,yaw:0,hp:100,stage:0,tags:0,outs:0,ammo:this.weapons[0].ammo,active:true,shield:0,respawn:0,reload:0,fireAt:0,burst:0,burstAt:0,path:[],plan:0,think:0,target:null,trigger:false,phase:id*1.9}));
  }
  resetStats(){
    this.stats={shots:0,hits:0,headHits:0,eliminations:0,deaths:0,bestStreak:0,wavesCleared:0};
    this.streak=0;this.shotSerial=0;this.hitShots=new Set();this.headShots=new Set();
  }
  recordHit(owner,head,shot=null){
    if(owner.id!==0)return;
    if(shot===null||!this.hitShots.has(shot)){this.stats.hits++;if(shot!==null)this.hitShots.add(shot);}
    if(head&&(shot===null||!this.headShots.has(shot))){this.stats.headHits++;if(shot!==null)this.headShots.add(shot);}
  }
  recordElimination(target,owner){
    if(target.id===0){this.stats.deaths++;this.streak=0;}
    if(owner.id===0){this.stats.eliminations++;this.streak++;this.stats.bestStreak=Math.max(this.stats.bestStreak,this.streak);}
  }
  get player(){return this.actors[0];}
  get ranking(){return [...this.actors].sort((a,b)=>b.tags-a.tags||a.outs-b.outs||a.id-b.id);}
  start(){this.resetStats();this.clock=0;this.countdown=3;this.state='playing';this.winner=null;this.balls=[];for(const a of this.actors){Object.assign(a,{stage:0,tags:0,outs:0,active:true,hp:100,reload:0,fireAt:0,shield:4,respawn:0,burst:0,plan:0,think:this.difficulty.botReaction+this.random()*.5,path:[],target:null,sighted:null,engageAt:0,vx:0,vz:0,aggro:null,aggroFor:0});this.spawn(a,true);}this.event({type:'start'});}
  spawn(a,first=false){
    let options=this.layout.spawns.filter(p=>canStand(p[0],p[1],.4,this.layout));
    if(first){const p=this.layout.spawns[a.id];a.x=p[0];a.z=p[1];}
    else {
      const scored=options.map(p=>({p,score:Math.min(...this.actors.filter(b=>b.id!==a.id&&b.active).map(b=>Math.hypot(b.x-p[0],b.z-p[1])) ,40)+this.random()*4})).sort((a,b)=>b.score-a.score);
      [a.x,a.z]=scored[0].p;
    }
    if(a.reloadPlan?.status==='active')a.reloadPlan.status='cancelled';
    a.yaw=Math.atan2(a.x,a.z);a.active=true;a.hp=100;a.shield=2.3;a.ammo=this.weapons[a.stage].ammo;a.reload=0;a.reloadPlan=null;a.reloadSerial=0;a.burst=0;a.fireAt=this.clock+.65;a.path=[];a.plan=0;a.vx=a.vz=0;a.sighted=null;a.engageAt=this.clock+this.difficulty.botReaction;
    this.event({type:'spawn',actor:a});
  }
  reload(a=this.player){
    const weapon=this.weapons[a.stage];if(!a.active||a.reload>0||a.ammo>=weapon.ammo||this.state!=='playing'||(isShellWeapon(weapon)&&this.clock<a.fireAt))return false;
    a.reloadSerial=(a.reloadSerial??0)+1;
    a.reloadPlan=isShellWeapon(weapon)?createShellReloadPlan({id:a.reloadSerial,capacity:weapon.ammo,ammo:a.ammo,duration:weapon.reload}):null;
    a.reloadDuration=a.reloadPlan?.duration??weapon.reload;a.reload=a.reloadDuration;a.burst=0;this.event({type:'reload',actor:a});return true;
  }
  cancelReload(a=this.player,reason='cancelled'){
    if(!(a.reload>0))return false;
    a.reload=0;if(a.reloadPlan)a.reloadPlan.status='cancelled';this.event({type:'reload-cancel',actor:a,reason});return true;
  }
  updateReload(a,dt){
    if(!(a.reload>0))return;
    a.reload=Math.max(0,a.reload-Math.max(0,Number.isFinite(dt)?dt:0));
    const plan=a.reloadPlan,weapon=this.weapons[a.stage];
    if(plan?.kind==='shell'){
      const due=seatedShellCount(plan,1-a.reload/a.reloadDuration);
      while(plan.inserted<due){plan.inserted++;a.ammo=Math.min(weapon.ammo,a.ammo+1);this.event({type:'shell-insert',actor:a,index:plan.inserted,total:plan.shells});}
    }
    if(a.reload===0){if(plan)plan.status='complete';else a.ammo=weapon.ammo;this.event({type:'reloaded',actor:a});}
  }
  fire(a,origin,direction,{aim=false,held=false,burst=false}={}){
    if(this.state!=='playing'||this.countdown>0||!a.active||this.clock<a.fireAt||(!burst&&a.burst>0))return false;
    const w=this.weapons[a.stage];if(held&&!w.auto)return false;
    if(a.reload>0){if(!isShellWeapon(w)||a.ammo<=0)return false;this.cancelReload(a,'fire');}
    if(a.ammo<=0){this.reload(a);return false;}
    a.shield=0;a.ammo--;const shot=++this.shotSerial;if(a.id===0)this.stats.shots++;
    a.fireAt=this.clock+(burst ? 0.075 : w.delay);
    if(w.burst&&!burst){a.burst=Math.min(w.burst-1,a.ammo);a.burstAt=this.clock+.075;a.burstOrigin={...origin};a.burstDir={...direction};a.burstAim=aim;}
    const spread=w.spread*(aim?(this.mode.paint?.8:.35):1)*(a.id?1.35:1);
    for(let i=0;i<(w.pellets??1);i++){
      let dx=direction.x+(this.random()-.5)*spread,dy=direction.y+(this.random()-.5)*spread,dz=direction.z+(this.random()-.5)*spread;
      const n=Math.hypot(dx,dy,dz)||1;
      this.balls.push({id:++this.serial,shot,owner:a.id,colour:this.mode.paint?a.colour:'#c3c7bd',damage:w.damage,x:origin.x,y:origin.y,z:origin.z,vx:dx/n*w.speed,vy:dy/n*w.speed,vz:dz/n*w.speed,life:1.7});
    }
    this.event({type:'fire',actor:a,weapon:w,origin});return true;
  }
  tag(target,owner,damage,head=false,point=null,shot=null){
    if(!target.active||target.shield>0||target.id===owner.id||this.state!=='playing')return false;
    this.recordHit(owner,head,shot);
    target.hp=Math.max(0,target.hp-damage*(head?1.5:1));target.aggro=owner.id;target.aggroFor=2;
    this.event({type:'hit',actor:target,owner,head,point});
    if(target.hp>0)return false;
    this.cancelReload(target,'out');target.active=false;target.respawn=2.6;target.outs++;target.burst=0;target.trigger=false;owner.tags++;this.recordElimination(target,owner);
    this.event({type:'tag',actor:target,owner,head});
    if(owner.tags>=this.goal){this.winner=owner;this.state='finished';this.balls=[];this.event({type:'finish',actor:owner});}
    else if(this.mode.ladder){this.cancelReload(owner,'advance');owner.stage++;owner.ammo=this.weapons[owner.stage].ammo;owner.reloadPlan=null;owner.burst=0;owner.fireAt=this.clock+.4;this.event({type:'advance',actor:owner});}
    return true;
  }
  updateBots(dt){
    for(const a of this.actors.slice(1)){
      if(!a.active)continue;a.think-=dt;a.plan-=dt;a.aggroFor=(a.aggroFor??0)-dt;
      if(a.think<=0){
        const enemies=this.actors.filter(b=>b.id!==a.id&&b.active&&b.shield<=0);
        const seen=enemies.filter(b=>visible(a,b,this.layout));
        const list=seen.length?seen:enemies;
        a.target=list.sort((b,c)=>dist(a,b)*(b.id===a.aggro&&a.aggroFor>0?.65:1)-dist(a,c)*(c.id===a.aggro&&a.aggroFor>0?.65:1))[0]?.id??null;
        a.think=(.35+this.random()*.25)*this.difficulty.botPause;
      }
      const target=this.actors[a.target];if(!target?.active)continue;
      const range=Math.max(.05,dist(a,target)),sees=visible(a,target,this.layout);let dx=0,dz=0;
      // A fresh sightline always earns the same readable reaction window;
      // bots cannot shoot in the very frame someone rounds a corner.
      if(sees&&a.sighted!==target.id){a.sighted=target.id;a.engageAt=this.clock+this.difficulty.botReaction*(.85+this.random()*.3);}
      else if(!sees)a.sighted=null;
      if(sees&&range<24){
        const sign=Math.sin(this.clock*.65+a.phase)>0?1:-1;
        dx=(target.z-a.z)/range*sign;dz=-(target.x-a.x)/range*sign;
        if(range>15){dx+=(target.x-a.x)/range*.7;dz+=(target.z-a.z)/range*.7;}
        else if(range<7){dx-=(target.x-a.x)/range*.7;dz-=(target.z-a.z)/range*.7;}
      } else {
        if(a.plan<=0||!a.path.length){a.path=this.route(a,target);a.plan=.85+this.random()*.5;}
        while(a.path.length&&dist(a,a.path[0])<.55)a.path.shift();
        const p=a.path[0];if(p){const n=dist(a,p)||1;dx=(p.x-a.x)/n;dz=(p.z-a.z)/n;}
      }
      const speed=(sees?2:3.3)*this.difficulty.botSpeed,scale=Math.max(1,Math.hypot(dx,dz));
      const oldX=a.x,oldZ=a.z;moveActor(a,dx/scale*speed*dt,dz/scale*speed*dt,this.layout);a.vx=(a.x-oldX)/dt;a.vz=(a.z-oldZ)/dt;
      a.yaw=Math.atan2(a.x-target.x,a.z-target.z);
      if(sees&&range<40&&a.shield<=0&&target.shield<=0&&this.clock>=a.engageAt){
        if(a.ammo===0)this.reload(a);
        const w=this.weapons[a.stage],lead=range/w.speed*.48;
        const error=(.14+range*.003)*this.difficulty.botAimError;
        const aim={x:target.x+target.vx*lead-a.x+(this.random()-.5)*range*error,y:(target.y??0)+1.18-1.36+(this.random()-.5)*range*error*.65,z:target.z+target.vz*lead-a.z+(this.random()-.5)*range*error};
        const n=Math.hypot(aim.x,aim.y,aim.z);for(const k of ['x','y','z'])aim[k]/=n;
        if(this.fire(a,{x:a.x+aim.x*.42,y:1.36,z:a.z+aim.z*.42},aim))a.fireAt+=(.10+this.random()*.25)*this.difficulty.botPause;
      }
    }
  }
  update(dt){
    if(this.state!=='playing')return;
    this.clock+=dt;
    if(this.countdown>0){this.countdown=Math.max(0,this.countdown-dt);return;}
    for(const a of this.actors){
      a.shield=Math.max(0,a.shield-dt);
      if(!a.active){a.respawn-=dt;if(a.respawn<=0)this.spawn(a);continue;}
      this.updateReload(a,dt);
      if(a.burst>0&&this.clock>=a.burstAt){a.burst--;a.fireAt=this.clock;this.fire(a,a.id?{x:a.x,y:1.36,z:a.z}:a.burstOrigin,a.burstDir,{burst:true,aim:a.burstAim});a.burstAt=this.clock+.075;if(a.burst===0)a.fireAt=this.clock+this.weapons[a.stage].delay;}
    }
    this.updateBots(dt);
    this.updateProjectiles(dt);
  }
  updateProjectiles(dt){
    const next=[];
    for(const ball of this.balls){
      const from={x:ball.x,y:ball.y,z:ball.z};ball.vy-=1.2*dt;
      const to={x:ball.x+ball.vx*dt,y:ball.y+ball.vy*dt,z:ball.z+ball.vz*dt};
      let hit=traceWorld(from,to,this.layout),victim=null,head=false;
      for(const a of this.actors){
        if(a.id===ball.owner||!a.active||a.shield>0)continue;
        for(const [y,r,top] of [[1.05,.36,false],[.58,.3,false],[1.62,.22,true]]){
          const t=segmentSphere(from,to,{x:a.x,y:y+(a.y??0),z:a.z},r);
          if(t!==null&&(!hit||t<hit.t)){hit={t,normal:{x:0,y:0,z:0}};victim=a;head=top;}
        }
      }
      if(hit){const point={x:mix(from.x,to.x,hit.t),y:mix(from.y,to.y,hit.t),z:mix(from.z,to.z,hit.t)};
        if(victim)this.tag(victim,this.actors[ball.owner],ball.damage,head,point,ball.shot);
        else this.event({type:'splat',point,normal:hit.normal,colour:ball.colour});
      } else {Object.assign(ball,to);ball.life-=dt;if(ball.life>0)next.push(ball);}
    }
    this.balls=this.state==='playing'?next:[];
  }
}
