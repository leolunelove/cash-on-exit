import test from 'node:test';
import assert from 'node:assert/strict';
import {PaintballMatch,WEAPONS,createNavigator,canStand,moveActor} from '../src/paintball-rules.js';

const seeded=(seed=4417)=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
function fixture(event=()=>{}){const m=new PaintballMatch({random:seeded(),event});m.start();m.countdown=0;for(const a of m.actors)a.shield=0;m.updateBots=()=>{};return m;}
const advance=(m,seconds)=>{for(let t=0;t<seconds;t+=1/90)m.update(1/90);};

test('eight earned tags advance the full ladder and end the match only on the final marker',()=>{
  const m=fixture(),p=m.player,target=m.actors[1];
  for(let i=0;i<WEAPONS.length;i++){
    target.active=true;target.hp=100;target.shield=0;
    assert.equal(m.tag(target,p,100),true);
    assert.equal(p.tags,i+1);
    assert.equal(p.stage,Math.min(i+1,7));
    assert.equal(m.state,i===7?'finished':'playing');
    if(i<7)assert.equal(p.ammo,WEAPONS[p.stage].ammo);
  }
  assert.equal(m.winner.id,0);
  assert.equal(m.fire(p,{x:0,y:1,z:0},{x:0,y:0,z:-1}),false);
});

test('paint tags respawn the player with progression intact and cannot double count an out',()=>{
  const m=fixture(),p=m.player,bot=m.actors[1];p.stage=4;p.tags=4;
  assert.equal(m.tag(p,bot,100),true);assert.equal(p.active,false);
  assert.equal(m.tag(p,bot,100),false);assert.equal(bot.tags,1);
  advance(m,2.8);assert.equal(p.active,true);assert.equal(p.stage,4);assert.equal(p.tags,4);assert.equal(p.hp,100);assert.equal(p.ammo,WEAPONS[4].ammo);
  assert.ok(p.shield>0);assert.equal(m.tag(p,bot,100),false);
});

test('magazines, reload timing and burst fire spend exactly the correct paint',()=>{
  const m=fixture(),p=m.player,origin={x:p.x,y:1.5,z:p.z},dir={x:1,y:0,z:0};m.updateProjectiles=()=>{};
  m.clock=3;p.fireAt=0;for(const a of m.actors.slice(1))a.active=false;
  assert.equal(m.fire(p,origin,dir,{held:true}),false);
  assert.equal(m.fire(p,origin,dir),true);assert.equal(p.ammo,11);
  assert.equal(m.fire(p,origin,dir),false);
  assert.equal(m.reload(),true);advance(m,.5);assert.equal(p.ammo,11);advance(m,m.weapons[p.stage].reload);assert.equal(p.ammo,12);
  p.stage=4;p.ammo=24;p.fireAt=0;
  assert.equal(m.fire(p,origin,dir),true);advance(m,.25);assert.equal(p.ammo,21);assert.equal(p.burst,0);
});

test('physical paintballs hit cover before an opponent behind it',()=>{
  const events=[],m=fixture(e=>events.push(e)),p=m.player,target=m.actors[1];
  m.clock=3;p.fireAt=0;p.x=0;p.z=-5;target.x=0;target.z=5;
  for(const a of m.actors.slice(2))a.active=false;
  m.fire(p,{x:0,y:1.3,z:-5},{x:0,y:0,z:1});advance(m,.25);
  assert.equal(target.hp,100);assert.ok(events.some(e=>e.type==='splat'));assert.equal(m.balls.length,0);
});

test('a clear paintball trajectory registers a tag, ammo use and marker advancement',()=>{
  const m=fixture(),p=m.player,target=m.actors[1];m.clock=3;p.fireAt=0;p.stage=6;p.ammo=5;
  p.x=-12;p.z=10;target.x=-12;target.z=0;for(const a of m.actors.slice(2))a.active=false;
  m.fire(p,{x:-12,y:1.05,z:10},{x:0,y:0,z:-1});advance(m,.2);
  assert.equal(target.active,false);assert.equal(p.tags,1);assert.equal(p.stage,7);assert.equal(p.ammo,1);
});

test('navigation goes around cover and large movement steps cannot tunnel through it',()=>{
  const route=createNavigator()({x:-8,z:0},{x:8,z:0});assert.ok(route.length>10);
  for(const p of route)assert.ok(canStand(p.x,p.z,.5));
  const a={x:-7,z:0};moveActor(a,14,0);assert.ok(a.x<-1.65);
});

test('bots navigate, exchange tags, advance weapons and finish a full match',()=>{
  const m=new PaintballMatch({random:seeded(19)});m.start();
  for(let i=0;i<240*60&&m.state==='playing';i++)m.update(1/60);
  assert.ok(m.actors.slice(1).some(a=>a.tags>1));
  for(const a of m.actors)assert.ok(canStand(a.x,a.z,.37),`${a.name} escaped cover collision`);
  assert.equal(m.state,'finished',JSON.stringify(m.actors.map(a=>({name:a.name,tags:a.tags}))));
  assert.equal(m.winner.tags,8);assert.equal(m.winner.stage,7);
  console.log(`Training finished in ${m.clock.toFixed(1)} simulated seconds; winner ${m.winner.name}.`);
});


import {LAYOUTS} from '../src/arena-layouts.js';
import {KillHouseMatch} from '../src/killhouse-rules.js';

test('paintball is a fixed-loadout drill with twelve eliminations, separate from gun game',()=>{
 const m=new PaintballMatch({mode:'paintball',random:seeded()});m.start();m.countdown=0;const p=m.player,t=m.actors[1];p.ammo=11;
 for(let i=0;i<12;i++){t.active=true;t.shield=0;t.hp=100;m.tag(t,p,100);assert.equal(p.stage,0);assert.equal(p.ammo,11);assert.equal(m.state,i===11?'finished':'playing');}
 assert.equal(m.winner.id,0);assert.equal(m.weapons.length,1);
});

test('all compact maps have valid spawn points and connected routes',()=>{
 for(const map of Object.values(LAYOUTS)){const route=createNavigator(map);
  for(const [x,z]of map.spawns){assert.ok(canStand(x,z,.4,map),map.id+' blocked spawn '+x+','+z);const path=route({x,z},{x:map.spawns[0][0],z:map.spawns[0][1]});if(x!==map.spawns[0][0]||z!==map.spawns[0][1])assert.ok(path.length,map.id+' disconnected spawn');}
 }
});

test('Kill House releases mobs, advances all ten waves, and secures containment',()=>{
 const m=new KillHouseMatch({random:seeded()});m.start();let releases=0;
 m.event=e=>{if(e.type==='wave')releases++;};
 for(let i=0;i<12000&&m.state==='playing';i++){m.update(.05);for(const a of m.actors.slice(1))if(a.active)m.tag(a,m.player,10000);}
 assert.equal(m.outcome,'secured');assert.equal(m.wave,10);assert.equal(releases,10);assert.equal(m.winner.id,0);assert.equal(m.player.tags,140);
});

test('Kill House has no redeployment and permits manual weapon selection',()=>{
 const m=new KillHouseMatch({random:seeded()});m.start();m.countdown=0;assert.equal(m.selectWeapon(6),true);assert.equal(m.player.ammo,5);
 m.tag(m.player,m.actors[1],100);m.update(4);assert.equal(m.state,'finished');assert.equal(m.outcome,'lost');assert.equal(m.player.active,false);assert.equal(m.selectWeapon(0),false);
});

test('live rounds neutralize a released specimen without rotating the selected weapon',()=>{
 const m=new KillHouseMatch({random:seeded()});m.start();m.countdown=0;m.wave=1;m.pending=0;m.spawnTimer=999;m.clock=3;m.player.fireAt=0;
 const target=m.actors[1];Object.assign(target,{active:true,hp:99,x:-12,z:4,shield:0,plan:0,path:[],blow:1});
 for(let i=0;i<3;i++){m.fire(m.player,{x:-12,y:1.05,z:10},{x:0,y:0,z:-1});advance(m,.34);}
 assert.equal(target.active,false);assert.equal(m.player.tags,1);assert.equal(m.player.stage,0);assert.ok(m.intermission>0);
});


test('Kill House weapon switching retains magazines instead of granting a free reload',()=>{
 const m=new KillHouseMatch();m.start();m.player.ammo=7;assert.equal(m.selectWeapon(6),true);m.player.ammo=3;assert.equal(m.selectWeapon(0),true);assert.equal(m.player.ammo,7);assert.equal(m.selectWeapon(6),true);assert.equal(m.player.ammo,3);assert.equal(m.selectWeapon(6),false);
});

test('paintball reload restores the issued marker capacity instead of the airsoft pistol capacity',()=>{
 const m=new PaintballMatch({mode:'paintball',random:seeded()});m.start();m.countdown=0;m.updateBots=()=>{};m.player.ammo=0;
 assert.equal(m.reload(),true);advance(m,m.weapons[m.player.stage].reload+.1);assert.equal(m.player.ammo,18);
});

test('difficulty changes acquisition time while preserving player weapon damage and capacity',()=>{
 const firstShot=difficulty=>{
  const m=new PaintballMatch({difficulty,random:()=>.5});m.start();m.countdown=0;m.clock=3;
  const bot=m.actors[1],p=m.player;Object.assign(p,{x:-12,z:10,shield:0});Object.assign(bot,{x:-12,z:4,shield:0,fireAt:0,think:0});
  for(const a of m.actors.slice(2))a.active=false;
  let fired=null;m.event=e=>{if(e.type==='fire'&&e.actor.id===bot.id&&fired===null)fired=m.clock-3;};
  for(let i=0;i<100&&fired===null;i++){m.clock+=.01;m.updateBots(.01);}
  assert.notEqual(fired,null);assert.equal(m.weapons[0].damage,36);assert.equal(m.weapons[0].ammo,12);return fired;
 };
 const recruit=firstShot('recruit'),regular=firstShot('regular'),veteran=firstShot('veteran');
 assert.ok(recruit>regular+.25);assert.ok(regular>veteran+.08);assert.ok(veteran>=.18);
 assert.equal(new PaintballMatch({difficulty:'unknown'}).difficulty.id,'regular');
});

test('shotgun accuracy counts a discharged round once even if several pellets connect',()=>{
 const m=fixture(),p=m.player,t=m.actors[1];m.clock=3;p.stage=3;p.ammo=6;p.fireAt=0;
 Object.assign(p,{x:-12,z:10});Object.assign(t,{x:-12,z:8,hp:10000});for(const a of m.actors.slice(2))a.active=false;
 assert.equal(m.fire(p,{x:-12,y:1.05,z:10},{x:0,y:0,z:-1}),true);advance(m,.1);
 assert.ok(t.hp<10000-21,'multiple pellets must connect');assert.equal(m.stats.shots,1);assert.equal(m.stats.hits,1);
 m.start();assert.deepEqual(m.stats,{shots:0,hits:0,headHits:0,eliminations:0,deaths:0,bestStreak:0,wavesCleared:0});
});

test('session stats record confirmed hits, eliminations, deaths and longest uninterrupted streak',()=>{
 const m=fixture(),p=m.player,t=m.actors[1];
 m.tag(t,p,20,true,null,1);m.tag(t,p,20,true,null,1);assert.equal(m.stats.hits,1);assert.equal(m.stats.headHits,1);
 m.tag(t,p,100,false,null,2);assert.equal(m.stats.eliminations,1);assert.equal(m.stats.bestStreak,1);
 Object.assign(t,{active:true,hp:100,shield:0});m.tag(t,p,100,false,null,3);assert.equal(m.stats.bestStreak,2);
 Object.assign(t,{active:true,hp:100,shield:0});m.tag(p,t,100);assert.equal(m.stats.deaths,1);
 m.spawn(p,true);p.shield=0;m.tag(t,p,100,false,null,4);assert.equal(m.stats.eliminations,3);assert.equal(m.stats.bestStreak,2);
 // Dead-target duplicate reports must not inflate statistics.
 m.tag(t,p,100,false,null,4);assert.equal(m.stats.eliminations,3);
});

function intermissionFixture(){
 const m=new KillHouseMatch({random:seeded()});m.start();m.countdown=0;m.wave=1;m.pending=0;m.spawnTimer=999;m.player.hp=30;m.update(.01);
 assert.equal(m.intermission,8);assert.equal(m.stats.wavesCleared,1);return m;
}

test('Kill House support accepts exactly one valid choice per live intermission',()=>{
 const m=intermissionFixture();assert.equal(m.player.hp,50);
 assert.equal(m.chooseSupport('invalid'),false);assert.equal(m.supportChoice,null);
 assert.equal(m.chooseSupport('recover'),true);assert.equal(m.player.hp,80);assert.equal(m.chooseSupport('armor'),false);
 m.update(8);assert.equal(m.wave,2);assert.equal(m.chooseSupport('recover'),false);
 m.start();assert.equal(m.supportChoice,null);assert.equal(m.stats.wavesCleared,0);assert.equal(m.chooseSupport('recover'),false);
});

test('Kill House armor absorbs damage and expires at the next completed release',()=>{
 const m=intermissionFixture();m.chooseSupport('armor');m.update(8);assert.equal(m.player.armor,40);
 m.tag(m.player,m.actors[1],30);assert.equal(m.player.hp,50);assert.equal(m.player.armor,10);
 m.tag(m.player,m.actors[1],20);assert.equal(m.player.hp,40);assert.equal(m.player.armor,0);
 m.pending=0;m.update(.01);assert.equal(m.intermission,8);assert.equal(m.supportChoice,null);assert.equal(m.player.armor,0);
 assert.equal(m.chooseSupport('armor'),true);m.update(8);m.pending=0;m.update(.01);assert.equal(m.player.armor,0,'unused armor also expires');
});

test('Kill House reload support works for one wave and resets for the following release',()=>{
 const m=intermissionFixture();m.chooseSupport('haste');m.update(8);m.player.ammo=0;
 assert.equal(m.reload(),true);assert.equal(m.player.reloadDuration,m.weapons[0].reload*.7);
 m.pending=0;m.update(.01);assert.equal(m.reloadScale,1);m.player.ammo=0;assert.equal(m.reload(),true);assert.equal(m.player.reloadDuration,m.weapons[0].reload);
 m.start();assert.equal(m.reloadScale,1);assert.equal(m.player.armor,0);
});

test('Kill House counts cleared releases in the final secured report',()=>{
 const m=new KillHouseMatch({random:seeded()});m.start();
 for(let i=0;i<12000&&m.state==='playing';i++){m.update(.05);for(const a of m.actors.slice(1))if(a.active)m.tag(a,m.player,10000);}
 assert.equal(m.stats.wavesCleared,10);assert.equal(m.stats.eliminations,140);assert.equal(m.stats.bestStreak,140);assert.equal(m.stats.deaths,0);
 m.start();m.tag(m.player,m.actors[1],100);assert.equal(m.stats.deaths,1);assert.equal(m.stats.wavesCleared,0);
});
