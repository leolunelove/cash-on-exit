import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createDoors} from '../src/doors.js';

globalThis.location={search:'?game&night&zombies&classic&drops=1'};
const saved=new Map();globalThis.localStorage={getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,value)};
const {createGame}=await import('../src/game.js');

// Exercise original survival rules and real door/crate meshes. The AI pool is
// deterministic here; navigation/spawn visibility belongs to the map audit.
function fixture({classic=true,typedLights=false}={}){
 const scene=new THREE.Scene(),material=new THREE.MeshBasicMaterial(),solid=[];
 const mesh=(name,at,size)=>{const geometry=new THREE.BoxGeometry(...size);geometry.translate(...at);const m=new THREE.Mesh(geometry,material);m.name=name;scene.add(m);return m;};
 const sourceMaterial=new THREE.ShaderMaterial({vertexShader:'in vec2 uv1; out vec2 vBake; void main(){vBake=uv1;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:'void main(){gl_FragColor=vec4(1.0);}',uniforms:{uMapSize:{value:new THREE.Vector2(14,13)},uTorchCol:{value:new THREE.Vector3()}}});
 const tin=mesh('scan_ammo',[3,.6,2],[.3,.2,.18]);tin.material=sourceMaterial;
 const rawDoor=(id,x,cost,power=false)=>{const name='door_'+id;mesh(name,[x,1.05,0],[1.2,2.1,.05]);return{id,at:[x,0],rect:[x-.64,x+.64,-.1,.1],cost,power,kind:'swing',parts:[{name,hinge:[x-.6,0,0],open:176}]};};
 const rawCrate=(id,x)=>{const lid='crate_'+id;mesh(lid,[x,.46,5],[.7,.06,.45]);return{id,at:[x,.3,5],lid,hinge:[x,.43,5.225],axis:[1,0,0]};};
 mesh('power_lever',[7,1.1,5],[.08,.28,.08]);
 const lights=()=>typedLights?new Float32Array(24):Array.from({length:8},()=>new THREE.Vector3());
 const world={scene,solid,meta:{classic,start:[0,0,3],startYaw:0,doors:[rawDoor('C1',0,500),rawDoor('C2',5,750,true)],ammo:[{at:[3,.6,2]}],power:{at:[7,1.25,5],lever:'power_lever',pin:[7,1.24,5],axis:[1,0,0]},serviceLights:[{at:[4,2.2,3],color:[.006,.008,.006]},{at:[8,2.2,5],color:[.005,.006,.006]}],crates:[rawCrate('mag',1),rawCrate('reload',3),rawCrate('rounds',5)]},flash:{uFillPos:{value:lights()},uFillCol:{value:lights()}}};
 scene.updateMatrixWorld(true);
 const rig={pos:new THREE.Vector3(0,0,3),yaw:0,pitch:0,kickVel:0,dead:false,down:0};
 const calls={spawn:[],respot:0,reset:0,audio:[]},actors=[];
 const zombies={heavier:false,nav:{isOpen:()=>true},alive:()=>actors.filter(z=>z.state!=='dead').length,spawn(gait,options){calls.spawn.push({gait,options});if(this.failSpawn)return null;const z={state:'chase',who:gait==='lumber'?'heavy':'pale',group:new THREE.Group()};z.group.position.set(5,0,4);actors.push(z);return z;},respot(){calls.respot++;},reset(){actors.length=0;calls.reset++;}};
 const vm={zombies,mag:15,quick:1,ammo:15,reserve:45,fallsOn(x,y,z,to){return to.set(.003,.004,.005);}};
 const nodes=new Map(),classes=new Set(),end={querySelector(id){if(!nodes.has(id))nodes.set(id,{textContent:''});return nodes.get(id);},classList:{add:name=>classes.add(name),remove:name=>classes.delete(name)}};
 const grade={uSat:{value:.8},uNoise:{value:.12},uHurt:{value:0},uWound:{value:0},uHurtDir:{value:new THREE.Vector2()}},audio={at(...v){calls.audio.push(v);}};
 const doors=createDoors({world,audio}),game=createGame({rig,vm,audio,lens:{uniforms:{grade}},end,doors,world});
 const face=(at,offset=.8)=>{rig.pos.set(at[0],0,at[2]+offset);rig.yaw=0;game.update(.001);};
 const tick=seconds=>{for(let t=0;t<seconds;t+=.05)game.update(.05);};
 const kill=z=>{z.state='dead';zombies.onDeath(z);game.scored({killed:true,head:false,who:z.who});};
 const reset=()=>{rig.pos.fromArray(world.meta.start);zombies.reset();game.restart();};
 const vector=(uniform,i)=>ArrayBuffer.isView(uniform.value)?[...uniform.value.slice(i*3,i*3+3)]:uniform.value[i].toArray();
 return{world,rig,vm,zombies,actors,calls,end,classes,grade,doors,game,face,tick,kill,reset,vector,tin,sourceMaterial};
}

test('classic removes only the old elevated stair exclusion and retains the original pistol economy',()=>{
 const f=fixture(),old=fixture({classic:false});assert.equal(f.rig.shut,null);assert.equal(old.rig.shut(15,0,.2),true);assert.equal(old.rig.shut(4,0,.2),false);
 assert.equal(f.game.points,500);assert.equal(f.vm.ammo,15);assert.equal(f.vm.reserve,45);assert.equal(f.game.most,45);
 f.game.scored(null);assert.equal(f.game.points,500);f.game.scored({killed:false});assert.equal(f.game.points,510);f.game.scored({killed:true,head:true,who:'pale'});assert.equal(f.game.points,620);f.game.scored({killed:true,who:'heavy'});assert.equal(f.game.points,880);assert.equal(f.game.kills,2);
});

test('original wave loop advances only after every queued and live actor is cleared and introduces heavy actors in wave three',()=>{
 const f=fixture();f.tick(4.1);assert.equal(f.game.wave,1);assert.ok(f.game.left>=3);f.tick(20);assert.equal(f.zombies.alive(),2);assert.equal(f.game.wave,1);assert.equal(f.game.left,2);
 for(let guard=0;guard<1600&&f.game.wave<4;guard++){for(const z of f.actors.filter(z=>z.state!=='dead'))f.kill(z);f.game.update(.1);assert.ok(f.zombies.alive()<=2,'first three waves never exceed two simultaneous attackers');}
 assert.equal(f.game.wave,4);assert.equal(f.game.killed,18);assert.equal(f.game.kills,18);assert.equal(f.calls.spawn.length,18);assert.equal(f.calls.spawn.filter(s=>s.gait==='lumber').length,1);assert.ok(f.calls.spawn.filter(s=>s.gait!=='lumber').every(s=>s.options.ahead===true));
});

test('a temporarily invisible spawn position retries without consuming a wave actor',()=>{
 const f=fixture();f.zombies.failSpawn=true;f.tick(4.2);const left=f.game.left;f.tick(2);assert.equal(f.game.wave,1);assert.equal(f.game.left,left);assert.ok(f.calls.spawn.length>=3);f.zombies.failSpawn=false;f.tick(.5);assert.equal(f.game.left,left-1);
});

test('door purchases spend earned points, update real collision progressively and reset on restart',()=>{
 const f=fixture();f.face([0,0,0]);assert.equal(f.game.offer.door.id,'C1');assert.equal(f.game.use(),true);assert.equal(f.game.points,0);assert.equal(f.doors.byId.C1.open,true);assert.equal(f.doors.byId.C1.passable,false);f.tick(2);assert.equal(f.doors.byId.C1.passable,true);assert.ok(f.calls.respot>0);
 f.face([5,0,0]);assert.equal(f.game.offer.text,'NO POWER');assert.equal(f.game.use(),false);assert.equal(f.game.points,0);assert.equal(f.doors.byId.C2.open,false);f.reset();assert.equal(f.game.points,500);assert.equal(f.doors.byId.C1.open,false);assert.equal(f.doors.byId.C1.passable,false);assert.equal(f.doors.byId.C2.power,true);
});

test('ammo tins sell only affordable missing rounds and actual crates upgrade and reset the pistol',()=>{
 const f=fixture();f.vm.reserve=0;f.game.points=100;f.face([3,.6,2]);assert.equal(f.game.offer.rounds,18);assert.equal(f.game.use(),true);assert.equal(f.vm.reserve,18);assert.equal(f.game.points,0);f.game.points=500;f.face([3,.6,2]);f.game.use();assert.equal(f.vm.reserve,45);assert.equal(f.game.points,350);f.face([3,.6,2]);assert.equal(f.game.prompt(),'AMMO · FULL');assert.equal(f.game.use(),false);
 f.game.points=5000;for(const [id,x]of [['mag',1],['reload',3],['rounds',5]]){f.face([x,.3,5]);assert.equal(f.game.offer.crate.id,id);assert.equal(f.game.use(),true);}assert.equal(f.vm.mag,21);assert.equal(f.vm.ammo,21);assert.equal(f.vm.reserve,63);assert.equal(f.vm.quick,1.7);assert.equal(f.zombies.heavier,true);assert.equal(f.game.points,0);f.tick(1);assert.ok(f.game.crates.list.every(c=>c.open));
 f.reset();assert.equal(f.vm.mag,15);assert.equal(f.vm.reserve,45);assert.equal(f.vm.quick,1);assert.equal(f.zombies.heavier,false);assert.ok(f.game.crates.list.every(c=>!c.open));
});

test('power uses authored bunker lights, releases powered doors and clears both vector and packed uniforms on restart',()=>{
 for(const typedLights of [false,true]){const f=fixture({typedLights});f.face([7,1.25,5]);assert.equal(f.game.offer.power,true);assert.equal(f.game.use(),true);f.game.update(.1);assert.equal(f.game.power,true);assert.equal(f.doors.byId.C2.open,false);const color=f.vector(f.world.flash.uFillCol,6);assert.ok(Math.abs(color[0]-.006)<1e-8);assert.deepEqual(f.vector(f.world.flash.uFillPos,6).map(x=>+x.toFixed(2)),[4,2.2,3]);assert.deepEqual(f.vector(f.world.flash.uFillCol,0),[0,0,0]);f.tick(1);assert.equal(f.doors.byId.C2.open,true);assert.equal(f.doors.byId.C2.power,false);f.reset();assert.equal(f.game.power,false);assert.deepEqual(f.vector(f.world.flash.uFillCol,6),[0,0,0]);assert.deepEqual(f.vector(f.world.flash.uFillCol,7),[0,0,0]);assert.equal(f.doors.byId.C2.power,true);}
});

test('classic floor drops preserve authored surfaces while sampling irradiance at the moving world location',()=>{
 const f=fixture(),drop=f.game.drop;assert.notEqual(drop.mesh.material,f.sourceMaterial);assert.equal(drop.mesh.material.uniforms.uTorchCol,f.sourceMaterial.uniforms.uTorchCol);assert.match(drop.mesh.material.vertexShader,/modelMatrix\*vec4\(position,1\.0\)\)\.xz\/uMapSize/);assert.match(f.sourceMaterial.vertexShader,/vBake=uv1/);
 f.game.wave=2;f.vm.reserve=0;const z={group:new THREE.Group()};z.group.position.set(4,0,4);f.zombies.onDeath(z);assert.equal(drop.wait,.9);f.tick(1);assert.equal(drop.live,true);assert.equal(drop.mesh.visible,true);assert.equal(drop.mesh.position.y,0);f.rig.pos.copy(drop.at);f.game.update(.05);assert.equal(f.vm.reserve,45);assert.equal(drop.live,false);assert.equal(drop.mesh.visible,false);f.reset();assert.equal(drop.wait,0);
});

test('damage, recovery, death display and a full restart preserve survival state boundaries',()=>{
 const f=fixture();f.game.wave=3;f.game.pause=100;f.zombies.onBlow();assert.equal(f.game.hurt,1);f.tick(6.1);assert.equal(f.game.hurt,0);for(let n=0;n<3;n++)f.zombies.onBlow();assert.equal(f.game.dead,true);assert.equal(f.rig.dead,true);assert.equal(f.end.querySelector('#end-wave').textContent,'WAVE 3');const points=f.game.points;f.game.scored({killed:true});assert.equal(f.game.points,points);f.tick(2.5);assert.ok(f.classes.has('shown'));f.reset();assert.equal(f.game.dead,false);assert.equal(f.game.hurt,0);assert.equal(f.rig.dead,false);assert.equal(f.game.wave,0);assert.equal(f.zombies.alive(),0);assert.equal(f.vm.reserve,45);assert.equal(f.classes.has('shown'),false);
});

test('authored Blackout House metadata initializes original survival, real purchases and restart without contract dependencies',async()=>{
 const {loadClassicWorld}=await import('../src/classic-world.js');
 const world=await loadClassicWorld(null),f=fixture(),doors=createDoors({world});f.rig.pos.fromArray(world.meta.start);
 const game=createGame({rig:f.rig,vm:f.vm,audio:{},lens:{uniforms:{grade:f.grade}},end:f.end,doors,world});
 assert.equal(world.meta.classic,true);assert.equal(world.meta.contractMap,undefined);assert.equal(world.meta.arrival,null);assert.equal(f.rig.shut,null);assert.deepEqual(doors.list.map(d=>d.cost),[500,750,750]);assert.deepEqual(game.crates.list.map(c=>c.id),['mag','reload','rounds']);assert.ok(game.drop.mesh?.isMesh);assert.match(game.drop.mesh.material.vertexShader,/\.xz\/uMapSize/);assert.equal(game.drop.mesh.material.uniforms.uMapSize.value.x,14);
 const face=at=>{f.rig.pos.set(at[0],0,at[2]-.8);f.rig.yaw=Math.PI;game.update(.001);};
 const first=doors.list[0];face([first.at[0],0,first.at[1]]);assert.equal(game.offer.door.id,first.id);assert.equal(game.use(),true);assert.equal(game.points,0);for(let i=0;i<30;i++)game.update(.05);assert.equal(first.passable,true);
 game.points=1000;f.vm.reserve=0;face(world.meta.ammo[0].at);assert.equal(game.offer.tin,world.meta.ammo[0]);assert.equal(game.use(),true);assert.equal(f.vm.reserve,45);assert.equal(game.points,750);
 face(world.meta.power.at);assert.equal(game.offer.power,true);assert.equal(game.use(),true);game.update(.1);assert.deepEqual(world.flash.uFillPos.value[6].toArray(),world.meta.serviceLights[0].at);assert.deepEqual(world.flash.uFillCol.value[6].toArray(),world.meta.serviceLights[0].color);game.restart();assert.equal(first.open,false);assert.equal(game.power,false);assert.deepEqual(world.flash.uFillCol.value[6].toArray(),[0,0,0]);assert.equal(f.vm.reserve,45);assert.equal(game.points,500);
});
