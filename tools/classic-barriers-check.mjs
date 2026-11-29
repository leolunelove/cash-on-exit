import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createClassicBarriers,BARRIER_RULES} from '../src/classic-barriers.js';
function fixture(){
 const scene=new THREE.Scene(),solid=[],boards=Array.from({length:3},(_,i)=>{const name='plank'+i,at=[.18,1.04+i*.36,3],rotation=[0,Math.PI/2,i===1?-.13:.065],mesh=new THREE.Mesh(new THREE.BoxGeometry(1.72,.14,.065),new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));mesh.name=name;mesh.position.fromArray(at);mesh.rotation.set(...rotation);scene.add(mesh);return{name,at,rotation};});
 const raw={id:'W1',at:[0,1.48,3],normal:[1,0,0],axis:'x',outside:[-.9,0,3],approach:[-1.75,0,3],inside:[1.05,0,3],boards};
 const world={scene,solid,meta:{windows:[raw]}},rig={pos:new THREE.Vector3(.7,0,3),yaw:Math.PI/2,keys:new Set()},vm={lower:0,triggerHeld:false,reloading:false},calls=[],rewards=[],actors=[];
 const zombies={reachable:true,nav:{route(){return zombies.reachable?[[.7,3]]:[];}},spawnWindow(name,{at,yaw}){const actor={index:actors.length,state:'window',hp:3,who:name==='lumber'?'heavy':'pale',windowControl:{flinch:0},group:new THREE.Group()};actor.group.position.fromArray(at);actors.push(actor);return actor;},poseWindow(z,pose){assert.ok(z.hp>0);z.group.position.fromArray(pose.at);z.windowControl={...z.windowControl,...pose};calls.push(pose);},releaseWindow(z){z.windowControl=null;z.state='chase';}};
 const feedback={events:[],play(kind,at){this.events.push({kind,at});},update(){},pause(){},reset(){this.events=[];},dispose(){}},interaction={active:false,start(){this.active=true;},update(){},cancel(){this.active=false;},dispose(){}};
 const api=createClassicBarriers({world,zombies,rig,vm,feedback,interaction,random:()=>.5,onReward:(...r)=>rewards.push(r)});
 const tick=(seconds,state={})=>{for(let t=0;t<seconds-1e-6;t+=.05)api.update(.05,{wave:1,holding:false,...state});};
 const removeAll=()=>{const z=api.spawn('walk');tick(8.3);assert.equal(api.stats.windows[0].boards,0);return z;};
 return{api,world,rig,vm,zombies,feedback,interaction,actors,calls,rewards,tick,removeAll};
}
test('intact planks are real shot blockers and reserved attackers count from the outside approach',()=>{
 const f=fixture();assert.equal(f.world.solid.length,3);const z=f.api.spawn('walk');assert.ok(z);assert.equal(z.group.position.x,-1.75);assert.equal(f.api.spawn('walk'),null);f.world.scene.updateMatrixWorld(true);const ray=new THREE.Raycaster(new THREE.Vector3(.7,1.76,3),new THREE.Vector3(-1,0,0));assert.ok(ray.intersectObjects(f.world.solid).length);f.tick(2);assert.equal(f.api.stats.windows[0].boards,3);assert.equal(f.api.stats.windows[0].phase,'tear');assert.equal(z.state,'window');
});
test('unreachable locked rooms never reserve an attacker or consume an entry',()=>{
 const f=fixture();f.zombies.reachable=false;assert.equal(f.api.spawn('walk'),null);assert.equal(f.actors.length,0);f.zombies.reachable=true;assert.ok(f.api.spawn('walk'));
});
test('boards tear in sequence, fall, then the living actor crosses the sill and resumes chase',()=>{
 const f=fixture(),z=f.api.spawn('walk');f.tick(3.7);assert.equal(f.api.stats.windows[0].boards,2);assert.equal(f.world.solid.length,2);assert.equal(z.state,'window');f.tick(4.7);assert.equal(f.api.stats.windows[0].boards,0);assert.equal(f.world.solid.length,0);f.tick(2.5);assert.equal(z.state,'chase');assert.ok(z.group.position.distanceTo(new THREE.Vector3(1.05,0,3))<1e-8);assert.ok(f.calls.some(p=>p.action==='vault'&&p.at[1]>.2));assert.equal(f.feedback.events.filter(e=>e.kind==='break').length,3);for(const mesh of f.world.scene.children)assert.ok(mesh.position.toArray().every(Number.isFinite));
});
test('killing or staggering an attacker interrupts the breach without resurrecting it',()=>{
 const f=fixture(),z=f.api.spawn('walk');f.tick(2);z.windowControl.flinch=.5;const pose=f.calls.length;f.tick(3);assert.equal(f.calls.length,pose);assert.equal(f.api.stats.windows[0].boards,3);z.hp=0;z.state='dead';f.tick(10);assert.equal(f.api.stats.windows[0].phase,'idle');assert.equal(f.api.stats.windows[0].boards,3);assert.equal(z.state,'dead');
});
test('hold repair replaces a single board only at commitment and pays survival points',()=>{
 const f=fixture(),z=f.removeAll();z.hp=0;z.state='dead';f.tick(.1);assert.match(f.api.offer().text,/HOLD E/);f.tick(.7,{holding:true});assert.equal(f.api.stats.windows[0].boards,0);assert.equal(f.rewards.length,0);f.tick(.25,{holding:true});assert.equal(f.api.stats.windows[0].boards,1);assert.deepEqual(f.rewards,[[10,'W1']]);assert.equal(f.world.solid.length,1);f.tick(.4,{holding:true});f.tick(.1);assert.equal(f.api.repairing,false);assert.equal(f.vm.lower,0);
});
test('releasing use, stepping away, firing, reload and pause cancel uncommitted repair without payment',()=>{
 for(const cause of ['release','move','fire','reload','pause']){const f=fixture(),z=f.removeAll();z.hp=0;z.state='dead';f.tick(.1);f.tick(.4,{holding:true});assert.equal(f.api.repairing,true);if(cause==='move')f.rig.pos.z+=.3;if(cause==='fire')f.vm.triggerHeld=true;if(cause==='reload')f.vm.reloading=true;if(cause==='pause')f.api.pause();else f.tick(.1,{holding:cause!=='release'});assert.equal(f.api.repairing,false,cause);assert.equal(f.api.stats.windows[0].boards,0,cause);assert.equal(f.rewards.length,0,cause);assert.equal(f.world.solid.length,0,cause);}
});
test('a body crossing the opening prevents rebuilding into the actor',()=>{
 const f=fixture();f.removeAll();assert.equal(f.api.stats.windows[0].phase,'vault');f.tick(.4,{holding:true});assert.equal(f.api.repairing,false);assert.equal(f.rewards.length,0);assert.match(f.api.offer().text,/STAND CLEAR/);
});
test('repair rewards have a per-wave budget while rebuilding remains possible and restart restores all boards',()=>{
 const f=fixture();for(let cycle=0;cycle<3;cycle++){const z=f.removeAll();z.hp=0;z.state='dead';f.tick(.1);f.tick(4.1,{holding:true});f.tick(.1);assert.equal(f.api.stats.windows[0].boards,3);}
 assert.equal(f.rewards.reduce((n,r)=>n+r[0],0),BARRIER_RULES.waveAllowance);const z=f.removeAll();z.hp=0;z.state='dead';f.tick(.1,{wave:2});f.tick(1.4,{wave:2,holding:true});assert.equal(f.rewards.reduce((n,r)=>n+r[0],0),70);f.api.reset();assert.equal(f.world.solid.length,3);assert.equal(f.api.stats.earned,0);assert.equal(f.api.repairing,false);assert.equal(f.api.stats.windows[0].boards,3);assert.ok(f.world.scene.children.every(m=>m.visible));f.api.reset();assert.equal(f.world.solid.length,3);f.api.dispose();assert.equal(f.world.solid.length,0);
});
