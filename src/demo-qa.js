// Local development controls. Removed from production by Vite's DEV guard.
export function installQA(s) {
  const panel=document.createElement('section');panel.id='qa';
  panel.style.cssText='position:fixed;top:12px;left:12px;z-index:100;background:#101820dd;color:white;padding:12px;font:13px monospace;max-width:300px;max-height:210px;overflow:auto';
  const output=document.createElement('pre');output.style.whiteSpace='pre-wrap';
  const report=()=>{
    const z=s.vm.zombies;
    output.textContent=JSON.stringify({menu:s.menu?.state??'play',phase:s.game.phase,weaponReady:s.game.weaponReady,barriers:s.game.barriers?.stats,interaction:s.game.interaction?.kind,interactionMode:s.game.interaction?.mode,doors:s.doors?.list.map(d=>({id:d.id,open:d.open,k:+d.k.toFixed(3),passable:d.passable,blocked:d.blocked})),interactionProgress:s.game.interaction?.progress,handContact:s.game.interaction?.contactDistance,contractSeconds:s.game.run?.seconds,ammo:s.vm.ammo,reserve:s.vm.reserve,wave:s.game.wave,left:s.game.left,kills:s.game.kills,hurt:s.game.hurt,dead:s.game.dead,people:s.game.art?.people.map(p=>({id:p.id,fear:+(p.fear??0).toFixed(2),retreating:!!p.retreating,at:p.root.position.toArray().map(n=>+n.toFixed(2))})),audio:s.audio.ready,soundscape:s.game.soundscape?.stats,audioLevel:s.audio.level?.(),shots:s.audio.shots??0,pos:s.rig.pos.toArray().map(n=>+n.toFixed(2)),enemies:(z.all??z.list??[]).map(a=>({who:a.who,state:a.state,hp:a.hp,stagger:+(a.contractStagger??0).toFixed(3),pos:a.group.position.toArray().map(n=>+n.toFixed(2))}))},null,1);
  };
  const advance=seconds=>{
    for(let t=0;t<seconds;t+=1/60) {
      if(s.menu) s.frame(1/60);
      else {s.rig.update(1/60);s.vm.torch.hold=true;s.vm.update(1/60,s.lens.exposure);s.game.update(1/60);}
    }
    if(!s.menu)s.tick(.0001,true);
  };
  const button=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.style.cssText='padding:8px;margin:3px';b.onclick=()=>{fn();report();};panel.append(b);};
  if(s.game.qa){
    let roomIndex=0;
    let personIndex=0;
    button('Inspect next person',()=>{
      const people=[...s.game.art.entities.values()].filter(e=>e.kind==='person'&&e.active&&!e.dead);
      const person=people[personIndex++%people.length];if(!person)return;
      const p=person.root.position,front=new s.THREE.Vector3(0,0,-1).applyQuaternion(person.root.quaternion);
      s.doors.list.forEach(d=>s.doors.open(d.id,true));
      s.rig.pos.copy(p).addScaledVector(front,1.8).setY(0);s.rig.vel.set(0,0,0);
      s.rig.yaw=s.rig.camYaw=Math.atan2(s.rig.pos.x-p.x,s.rig.pos.z-p.z);
      s.rig.pitch=s.rig.camPitch=Math.atan2(1.48-(s.rig.height??1.42),1.8);s.game.safe=999;
      advance(.2);
    });
    const reviewViews={
      apartment:[[[4.7,3.5],[2.2,.9,5.25]],[[4,7.2],[1.7,.75,8.5]],[[12.1,4.7],[10.4,.9,2.4]]],
      clinic:[[[8.6,2.7],[10.5,.9,1.15]],[[4.1,4.9],[2,1.1,1.6]],[[8.2,10.1],[7,.85,12.45]]],
      office:[[[4.2,8.6],[3.8,.8,11.5]],[[6.8,4.3],[8.7,.8,2.6]],[[9.2,8.3],[10.3,.9,11.4]]],
      laundrette:[[[3.0,2.8],[.48,1.05,3.5]],[[5.2,1.8],[7.7,1.1,3.65]],[[6.1,8.4],[6.1,.9,10.34]]],
      motel:[[[2.1,3.5],[3.8,.85,1.48]],[[7.4,7.6],[8.45,.7,10.4]],[[6.6,2.9],[8.7,.7,1.65]]],
    };
    button('View next furnished room',()=>{
      const views=reviewViews[s.world.meta.contractMap?.id];if(!views)return;
      s.doors.list.forEach(d=>s.doors.open(d.id,true));
      const [at,look]=views[roomIndex++%views.length],near=s.vm.zombies.nav.nearest(...at)??at;
      s.rig.pos.set(near[0],0,near[1]);s.rig.vel.set(0,0,0);
      s.rig.yaw=s.rig.camYaw=Math.atan2(near[0]-look[0],near[1]-look[2]);s.rig.pitch=s.rig.camPitch=Math.atan2(look[1]-1.65,Math.hypot(near[0]-look[0],near[1]-look[2]));s.game.safe=999;
      advance(.3);
    });
    let kitIndex=0;
    button('Issue next field weapon',()=>{s.game.qa.issueWeapon?.(['compact-smg','pump-shotgun','carbine','pistol'][kitIndex++%4]);advance(.1);});
    button('Inspect issued weapon inside',()=>{s.game.qa.inspectIssuedWeapon?.();advance(.2);});
    button('Draw / holster weapon',()=>{s.game.toggleWeapon?.();advance(.1);});
    button('Inspect next pull door',()=>{
      if(s.game.phase!=='inside')return;
      const door=s.doors.list.find(d=>!d.open&&d.kind==='swing'&&d.id!=='VAN'&&d.id!=='ENTRY');if(!door)return;
      const [x0,x1,z0,z1]=door.rect,axis=x1-x0>z1-z0?'z':'x';let selected;
      for(const side of [-1,1]){const from=new s.THREE.Vector3(...[door.at[0],0,door.at[1]]);from[axis]+=side;
        const contact=s.doors.interactionTarget(door,from);if(contact?.mode==='pull'){selected=contact;break;}}
      if(!selected)return;
      s.rig.pos.copy(selected.point).addScaledVector(selected.normal,.65).setY(0);s.rig.vel.set(0,0,0);
      s.rig.yaw=s.rig.camYaw=Math.atan2(s.rig.pos.x-selected.point.x,s.rig.pos.z-selected.point.z);
      s.rig.pitch=s.rig.camPitch=Math.atan2(selected.point.y-(s.rig.height??1.42),.65);s.game.safe=999;advance(.1);
    });
    button('Back away 0.5s',()=>{s.rig.keys.add('KeyS');advance(.5);s.rig.keys.clear();});
    button('Near contract objective',()=>{if(s.game.phase==='inside')s.doors.list.forEach(d=>s.doors.open(d.id,true));s.game.qa.nearGoal();advance(.1);});
    button('Use contract object',()=>{s.game.use();advance(.1);});
    button('Advance contract objective',()=>{s.game.qa.skipStep();advance(.1);});
    button('Extract contract QA',()=>{s.game.qa.finish();});
    button('Contract safety',()=>{s.game.safe=999;});
  }
  if(s.game.barriers){
    let windowIndex=0;
    button('Inspect next window',()=>{
      const all=s.game.barriers.windows,active=all.filter(w=>w.actor),w=(active.length?active:all)[windowIndex++%(active.length||all.length)];if(!w)return;
      s.rig.pos.set(w.at[0]+w.normal[0]*.68,0,w.at[2]+w.normal[2]*.68);s.rig.vel.set(0,0,0);s.rig.yaw=s.rig.camYaw=Math.atan2(w.normal[0],w.normal[2]);s.rig.pitch=s.rig.camPitch=0;s.game.safe=999;advance(.1);
    });
    button('Hold rebuild 1.5s',()=>{s.rig.keys.add('KeyE');advance(1.5);s.rig.keys.delete('KeyE');advance(.02);});
    button('Back from window',()=>{s.rig.keys.add('KeyS');advance(.5);s.rig.keys.clear();});
    button('Use nearby',()=>{s.game.use();advance(.1);});
  }
  button('Start',()=>{s.audio.resume();if(s.menu){s.menu.device='pad';s.menu.begin();s.menu.device='keys';}else s.again();advance(2);});
  button('Step 0.1s',()=>advance(.1));
  button('Step 1s',()=>advance(1));
  button('Step 5s',()=>advance(5));
  button('Toggle sight alignment',()=>{s.rig.aiming=!s.rig.aiming;advance(.9);});
  button('Shoot',()=>{s.vm.fire();advance(.3);});
  button('Fire single frame',()=>{s.vm.fire();advance(1/60);});
  button('Reload',()=>{s.vm.reload();advance(3);});
  button('Move 1s',()=>{s.rig.keys.add('KeyW');advance(1);s.rig.keys.clear();});
  button('Restart',()=>s.again());
  button('Safety',()=>{s.game.safe=999;});
  button('Volley',()=>{
    s.rig.aiming=true;
    for(let i=0;i<8;i++) {
      const all=s.vm.zombies.all;const z=all.find(z=>['chase','attack','hit','creep'].includes(z.state));if(!z)break;
      const p=z.group.position;
      s.rig.yaw=Math.atan2(s.rig.pos.x-p.x,s.rig.pos.z-p.z);
      s.rig.pitch=Math.atan2(1.05-s.rig.height,Math.hypot(p.x-s.rig.pos.x,p.z-s.rig.pos.z));
      advance(.3);s.vm.fire();advance(.3);
    }
  });
  button('Aim at enemy',()=>{
    const all=s.vm.zombies.all??s.vm.zombies.list??[];
    const z=all.filter(z=>['chase','attack','notice','creep'].includes(z.state)).sort((a,b)=>a.group.position.distanceToSquared(s.rig.pos)-b.group.position.distanceToSquared(s.rig.pos))[0];
    if(!z)return;
    const p=z.group.position;const head=z.head?.getWorldPosition(new s.THREE.Vector3());
    s.rig.aiming=true;
    s.rig.yaw=s.rig.camYaw=Math.atan2(s.rig.pos.x-p.x,s.rig.pos.z-p.z);
    const targetHeight=s.game.art?p.y+1.08:(head?.y??1.5);
    s.rig.pitch=s.rig.camPitch=Math.atan2(targetHeight-(s.rig.pos.y+s.rig.height),Math.hypot(p.x-s.rig.pos.x,p.z-s.rig.pos.z));
    advance(.3);
  });
  panel.append(output);document.body.append(panel);report();
}
