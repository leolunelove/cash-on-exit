import test from 'node:test';
import assert from 'node:assert/strict';
import {getItem} from '../src/equipment.js';
import {issueFieldKit,absorbDamage,useTraumaKit,firePellets} from '../src/field-kit.js';
const makeLedger=(weapon,armor,utility)=>({owned:[weapon,armor,utility],loadout:{weapon,armor,utility}});
const rig=()=>({speedScale:1}),vm=()=>({refill(){this.ammo=this.mag;this.reloading=false;}});

test('approved selected weapons issue their own magazines while owned armor and utilities still apply',()=>{
 const r=rig(),v=vm();
 let kit=issueFieldKit(makeLedger('compact-smg','plate-carrier','ammo-pouch'),r,v);
 assert.equal(v.weapon.id,'compact-smg');assert.equal(v.weapon.stats.auto,true);assert.equal(v.ammo,24);assert.equal(v.reserve,108);assert.equal(r.speedScale,.9);assert.equal(kit.armor,65);
 kit.armor=0;v.ammo=0;v.reserve=0;
 kit=issueFieldKit(makeLedger('compact-smg','plate-carrier','ammo-pouch'),r,v);
 assert.equal(v.ammo,24);assert.equal(v.reserve,108);assert.equal(kit.armor,65);
 issueFieldKit(makeLedger('pump-shotgun','no-armor','quick-rig'),r,v);
 assert.equal(v.ammo,6);assert.equal(v.reserve,24);assert.equal(v.quick,1.56);assert.equal(r.speedScale,1);assert.equal(v.triggerHeld,false);
});
test('armor absorbs only its remaining points, then passes damage to health',()=>{
 const kit={armor:35};assert.equal(absorbDamage(kit,25),0);assert.equal(kit.armor,10);assert.equal(absorbDamage(kit,25),15);assert.equal(kit.armor,0);assert.equal(absorbDamage(kit,25),25);
});
test('trauma kit never consumes at full health or after a run; one treatment per job',()=>{
 const kit={medkits:1,heal:45},run={state:'active',hp:100};
 assert.equal(useTraumaKit(kit,run),false);assert.equal(kit.medkits,1);
 run.hp=80;assert.equal(useTraumaKit(kit,run),true);assert.equal(run.hp,100);assert.equal(kit.medkits,0);
 run.hp=25;assert.equal(useTraumaKit(kit,run),false);kit.medkits=1;run.state='failed';assert.equal(useTraumaKit(kit,run),false);assert.equal(kit.medkits,1);
});
test('legacy pellet compatibility: shotgun emits five independent damaging rays and reports one aggregate hit',()=>{
 const shots={};let count=0;const killed={id:'one',killed:true};
 const result=firePellets(getItem('pump-shotgun'),shots,(i,n)=>{count++;assert.equal(n,5);assert.equal(shots.damage,.6);assert.equal(shots.batch,true);assert.equal(shots.pelletIndex,i);shots.lastBody=i===2?killed:null;});
 assert.equal(count,5);assert.equal(result,killed);assert.equal(shots.batch,false);assert.equal(shots.pelletIndex,0);
});
test('legacy damage compatibility: carbine uses double damage without multiplying trigger pulls',()=>{
 const shots={};let count=0;assert.equal(firePellets(getItem('carbine'),shots,()=>{count++;shots.lastBody=null;}),null);assert.equal(count,1);assert.equal(shots.damage,2);
});
