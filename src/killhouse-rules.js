import {PaintballMatch,visible,moveActor} from './paintball-rules.js';
import {TRAINING_MODES,SUPPORT_CHOICES} from './training-modes.js';

export class KillHouseMatch extends PaintballMatch{
  constructor(options={}){
    super({...options,mode:'airsoft'});this.mode=TRAINING_MODES.killhouse;this.weapons=this.mode.weapons;this.goal=10;this.wave=0;this.pending=0;this.intermission=0;this.outcome=null;this.supportChoice=null;this.reloadScale=1;this.player.armor=0;
    this.magazines=this.weapons.map(w=>w.ammo);
    for(let id=this.actors.length;id<14;id++)this.actors.push({...this.actors[1],id,path:[],active:false,phase:id*1.7});
    for(const a of this.actors.slice(1)){a.name='SPECIMEN '+String(a.id).padStart(2,'0');a.who=a.id%5===0?'heavy':'pale';a.active=false;a.respawn=-1;}
  }
  get activeCount(){return this.actors.slice(1).filter(a=>a.active).length;}
  start(){
    this.resetStats();this.supportChoice=null;this.reloadScale=1;this.clock=0;this.countdown=3;this.state='playing';this.wave=0;this.pending=0;this.intermission=0;this.winner=null;this.outcome=null;this.balls=[];
    this.magazines=this.weapons.map(w=>w.ammo);
    Object.assign(this.player,{stage:0,tags:0,outs:0,hp:100,armor:0,active:true,reload:0,reloadDuration:this.weapons[0].reload,burst:0});this.spawn(this.player,true);
    for(const a of this.actors.slice(1))Object.assign(a,{active:false,respawn:-1,hp:100,stage:0,path:[],vx:0,vz:0,stagger:0,staggerDuration:0,hitDirection:null});
    this.event({type:'start'});
  }
  releaseWave(){
    this.wave++;this.pending=3+this.wave*2;this.spawnTimer=.35;this.event({type:'wave',wave:this.wave,pending:this.pending});
  }
  spawnMob(a){
    const p=this.player;
    const spots=this.layout.spawns.map(s=>({x:s[0],z:s[1]})).filter(s=>Math.hypot(s.x-p.x,s.z-p.z)>5);
    const hidden=spots.filter(s=>!visible(p,s,this.layout));const list=hidden.length?hidden:spots;
    const at=list[Math.floor(this.random()*list.length)]??{x:-this.layout.width/2+2,z:0};
    Object.assign(a,{x:at.x,z:at.z,y:0,active:true,hp:a.who==='heavy'?250+this.wave*10:90+this.wave*9,shield:0,respawn:0,plan:0,path:[],blow:1,vx:0,vz:0,yaw:0,stagger:0,staggerDuration:0,hitDirection:null});this.event({type:'spawn',actor:a});
  }
  chooseSupport(id){
    if(this.state!=='playing'||!this.player.active||this.intermission<=0||this.supportChoice)return false;
    const choice=SUPPORT_CHOICES.find(c=>c.id===id);if(!choice)return false;
    this.supportChoice=id;
    if(id==='recover')this.player.hp=Math.min(100,this.player.hp+30);
    if(id==='armor')this.player.armor=40;
    if(id==='haste')this.reloadScale=.7;
    this.event({type:'support',id,label:choice.label});return true;
  }
  reload(a=this.player){
    const started=super.reload(a);
    if(started&&a.id===0){a.reloadDuration*=this.reloadScale;a.reload=a.reloadDuration;if(a.reloadPlan)a.reloadPlan.duration=a.reloadDuration;}
    return started;
  }
  selectWeapon(index){
    if(!this.player.active||this.state!=='playing'||!Number.isInteger(index)||index<0||index>=this.weapons.length||index===this.player.stage)return false;
    const p=this.player;this.cancelReload(p,'swap');this.magazines[p.stage]=p.ammo;p.stage=index;p.ammo=this.magazines[index];p.reloadPlan=null;p.burst=0;p.fireAt=this.clock+.25;this.event({type:'advance',actor:p});return true;
  }
  tag(target,owner,damage,head=false,point=null,shot=null){
    if(this.state!=='playing'||!target.active||target.id===owner.id)return false;
    this.recordHit(owner,head,shot);
    let amount=damage*(head&&target.id?1.8:1),absorbed=0;
    if(target.id===0&&target.armor>0){absorbed=Math.min(target.armor,amount);target.armor-=absorbed;amount-=absorbed;}
    target.hp=Math.max(0,target.hp-amount);
    if(target.id!==0&&amount>0){
      const dx=target.x-owner.x,dz=target.z-owner.z,len=Math.hypot(dx,dz)||1;
      target.hitDirection={x:dx/len,y:0,z:dz/len};target.hitHead=!!head;
      target.staggerDuration=head?.46:target.who==='heavy'?.26:.34;target.stagger=target.hp>0?target.staggerDuration:0;target.blow=Math.max(target.blow,target.stagger+.24);target.vx=target.vz=0;
    }
    this.event({type:'hit',actor:target,owner,head,point,absorbed});
    if(target.hp>0)return false;
    this.cancelReload(target,'out');target.active=false;target.respawn=2.6;target.burst=0;target.vx=target.vz=0;this.recordElimination(target,owner);
    if(target.id===0){target.outs++;this.state='finished';this.outcome='lost';this.winner=null;this.balls=[];this.event({type:'finish',actor:target});}
    else {this.player.tags++;this.event({type:'tag',actor:target,owner,head});}
    return true;
  }
  update(dt){
    if(this.state!=='playing')return;this.clock+=dt;
    if(this.countdown>0){this.countdown=Math.max(0,this.countdown-dt);return;}
    const p=this.player;p.shield=0;
    this.updateReload(p,dt);
    if(p.burst>0&&this.clock>=p.burstAt){p.burst--;p.fireAt=this.clock;this.fire(p,p.burstOrigin,p.burstDir,{burst:true,aim:p.burstAim});p.burstAt=this.clock+.075;if(p.burst===0)p.fireAt=this.clock+this.weapons[p.stage].delay;}
    if(this.wave===0)this.releaseWave();
    if(this.intermission>0){this.intermission=Math.max(0,this.intermission-dt);if(this.intermission===0)this.releaseWave();return;}
    this.spawnTimer-=dt;
    if(this.pending>0&&this.spawnTimer<=0&&this.activeCount<Math.min(8,2+Math.ceil(this.wave/2))){
      const a=this.actors.slice(1).find(a=>!a.active&&a.respawn<=0);if(a){this.spawnMob(a);this.pending--;this.spawnTimer=Math.max(.35,1.2-this.wave*.07);}
    }
    for(const a of this.actors.slice(1)){
      if(!a.active){a.respawn-=dt;continue;}
      if(a.stagger>0){
        a.stagger=Math.max(0,a.stagger-dt);a.blow=Math.max(a.blow,.24);const x=a.x,z=a.z,by=.48*Math.exp(-(a.staggerDuration-a.stagger)*10)*dt;
        moveActor(a,(a.hitDirection?.x??0)*by,(a.hitDirection?.z??0)*by,this.layout);a.vx=dt?(a.x-x)/dt:0;a.vz=dt?(a.z-z)/dt:0;continue;
      }
      a.plan-=dt;a.blow-=dt;
      if(a.plan<=0){a.path=this.route(a,p);a.plan=.5+this.random()*.3;}
      while(a.path.length&&Math.hypot(a.path[0].x-a.x,a.path[0].z-a.z)<.45)a.path.shift();
      const direct=visible(a,p,this.layout),point=a.path[0]??p;
      const oldX=a.x,oldZ=a.z;
      if(point){let dx=point.x-a.x,dz=point.z-a.z,n=Math.hypot(dx,dz)||1;
        const pace=(a.who==='heavy'?.95+this.wave*.035:1.25+this.wave*.15)*this.difficulty.mobSpeed;
        if(Math.hypot(p.x-a.x,p.z-a.z)>1.05)moveActor(a,dx/n*pace*dt,dz/n*pace*dt,this.layout);
      }
      a.vx=(a.x-oldX)/dt;a.vz=(a.z-oldZ)/dt;a.yaw=Math.hypot(a.vx,a.vz)>.1?Math.atan2(-a.vx,-a.vz):Math.atan2(a.x-p.x,a.z-p.z);
      if(Math.hypot(p.x-a.x,p.z-a.z)<1.35&&direct&&a.blow<=0){a.blow=a.who==='heavy'?1.5:1.1;this.event({type:'melee',actor:a});this.tag(p,a,Math.round((a.who==='heavy'?32:22)*this.difficulty.mobDamage));}
    }
    this.updateProjectiles(dt);
    if(this.state!=='playing')return;
    if(this.pending===0&&this.activeCount===0){
      this.stats.wavesCleared=this.wave;
      if(this.wave>=10){this.state='finished';this.outcome='secured';this.winner=p;this.event({type:'finish',actor:p});}
      else {this.cancelReload(p,'rearm');this.intermission=8;this.supportChoice=null;this.reloadScale=1;p.armor=0;p.hp=Math.min(100,p.hp+20);this.magazines=this.weapons.map(w=>w.ammo);p.ammo=this.weapons[p.stage].ammo;p.burst=0;this.balls=[];this.event({type:'wave-clear',wave:this.wave,intermission:8});}
    }
  }
}
