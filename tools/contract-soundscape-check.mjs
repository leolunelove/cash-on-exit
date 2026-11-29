import test from 'node:test';
import assert from 'node:assert/strict';
import {createContractSoundscape,CONTRACT_SOUND_PROFILES} from '../src/contract-soundscape.js';

const actor=(id,x=3,z=4)=>({id,index:id,active:true,hp:3,state:'wait',speed:0,root:{position:{x,y:0,z}}});
function fixture({persons=[],enemies=[],map=null,visible=false}={}){
 const audio={running:true,muted:false,held:false},calls=[],voices=[],updates=[];
 const renderer={stats:{played:{}},play(options){
  const h={active:true,duration:2.4,left:2.4,options:{...options},stop(){this.active=false;},update(next){this.options={...this.options,...next};}};
  voices.push(h);calls.push(h);this.stats.played[options.kind]=(this.stats.played[options.kind]??0)+1;return h;
 },update(dt,state){updates.push(state);for(const h of voices)if((h.left-=dt)<=0)h.stop();},pause(){for(const h of voices)h.stop();},reset(){this.pause();this.stats.played={};},dispose(){this.pause();}};
 const acoustic={visible,cutoff:650,gain:.28,occluded:true,trace(p,opts){return{visible:this.visible,cutoff:opts.overhead?650:this.cutoff,gain:this.gain,occluded:this.occluded,distance:6,barriers:1,doorIds:['C1']};}};
 const layer=createContractSoundscape({audio,world:{meta:{contractMap:{id:map}}},people:()=>persons,infected:()=>enemies,renderer,acoustics:acoustic,random:()=>.4});
 let state={phase:'equip',inVan:true};layer.reset(state);
 const advance=(seconds,patch={})=>{state={...state,...patch};for(let i=0;i<Math.round(seconds*20);i++)layer.update(.05,state);};
 return{audio,calls,voices,updates,renderer,acoustic,layer,advance,persons,enemies};
}

test('van is restrained, exiting builds tension, and only real hidden residents murmur',()=>{
 const p=actor('debtor'),f=fixture({persons:[p]});f.advance(20);assert.equal(f.calls.length,1);assert.equal(f.calls[0].options.kind,'murmur');
 const muffled=f.calls[0].options.gain;f.advance(2,{phase:'contact',inVan:false});assert.equal(f.calls.length,2);assert.ok(f.calls[1].options.gain>muffled);
 assert.equal(f.layer.stats.last.at(-1).source,'person-debtor');assert.equal(f.layer.stats.last.at(-1).occluded,true);
 f.acoustic.visible=true;f.advance(.2);assert.equal(f.layer.stats.active,0,'visible idle human cannot keep talking without mouth animation');
 f.advance(20);assert.equal(f.calls.length,2);
});

test('infected warnings follow living actors, react to movement and stop on death',()=>{
 const z=actor(2),f=fixture({enemies:[z]});f.advance(2,{phase:'enter',inVan:false});
 assert.equal(f.calls.length,1);const voice=f.calls[0];assert.equal(voice.options.kind,'infected');
 z.root.position.x=7;f.acoustic.cutoff=6400;f.acoustic.gain=.95;f.acoustic.occluded=false;f.advance(.25);
 assert.equal(voice.options.position[0],7);assert.equal(voice.options.cutoff,6400);assert.ok(voice.options.gain>.8);
 z.state='dead';z.hp=0;f.advance(.05);assert.equal(voice.active,false);assert.equal(f.layer.stats.active,0);
 f.advance(60,{phase:'inside'});assert.equal(f.calls.length,1,'no recorded phantom infected remains after clearing the room');
});

test('conversations get space; shots create a short quiet gap without losing positional sources',()=>{
 const f=fixture({enemies:[actor(1)]});f.advance(8,{phase:'contact',inVan:false,talking:true});assert.equal(f.calls.length,0);assert.equal(f.updates.at(-1).duck,.18);
 f.advance(.1,{talking:false});assert.equal(f.calls.length,1);
 f.layer.event('shot');f.advance(.1);assert.equal(f.updates.at(-1).duck,.4);
 const n=f.calls.length;f.advance(1);assert.equal(f.calls.length,n);
});

test('pause, mute, autoplay and restart cancel voices and never queue a burst',()=>{
 const f=fixture({enemies:[actor(1)]});f.audio.running=false;f.advance(30);assert.equal(f.calls.length,0);
 f.audio.running=true;f.advance(7,{phase:'inside',inVan:false});assert.equal(f.calls.length,1);
 f.layer.pause();assert.equal(f.layer.stats.active,0);assert.equal(f.calls[0].active,false);
 f.advance(50,{paused:true});assert.equal(f.calls.length,1);
 f.advance(.5,{paused:false});assert.equal(f.calls.length,1);
 f.audio.muted=true;f.advance(30);assert.equal(f.layer.stats.active,0);
 f.audio.muted=false;f.advance(.2);assert.equal(f.calls.length,1);
 f.layer.reset({phase:'inside'});assert.equal(f.layer.stats.last.length,0);assert.equal(f.layer.stats.active,0);
 f.advance(6);assert.equal(f.calls.length,2);f.audio.held=true;f.advance(.05);assert.equal(f.calls.at(-1).active,false);
 f.layer.dispose();f.advance(30);assert.equal(f.calls.length,2);
});

test('upper-floor footsteps travel above each authored map without inventing infected',()=>{
 for(const [map,profile] of Object.entries(CONTRACT_SOUND_PROFILES)){
  const f=fixture({map});f.advance(2,{phase:'inside',inVan:false});assert.equal(f.calls.length,1,map);
  const h=f.calls[0],start=[...h.options.position];assert.equal(h.options.kind,'overhead');assert.ok(start[1]>2.7);
  f.advance(.5);assert.notDeepEqual(h.options.position,start);assert.equal(h.options.position[1],profile.above[0][1]);
  f.advance(90);assert.ok(f.calls.every(c=>c.options.kind==='overhead'));assert.ok(f.calls.length<=5,'long silence separates overhead passes');
 }
});

test('contact, dead, visible and escorted people never become behind-door chatter',()=>{
 const contact=actor('site-contact'),dead=actor('dead'),escort=actor('tenant'),skin=actor('infected-skin');dead.dead=true;escort.following=true;skin.renderOnly=true;
 const f=fixture({persons:[contact,dead,escort,skin]});f.advance(60,{phase:'inside',inVan:false});assert.equal(f.calls.length,0);
});

test('long frames do not flood the mix and long sessions retain bounded state',()=>{
 const f=fixture({enemies:[actor(1),actor(2),actor(3)],map:'clinic'});
 for(const dt of [NaN,Infinity,-1,0])f.layer.update(dt,{phase:'inside'});assert.equal(f.calls.length,0);
 f.layer.update(1000,{phase:'inside',inVan:false});assert.equal(f.calls.length,0);
 f.advance(180,{phase:'inside',inVan:false});assert.ok(f.calls.length<35);assert.ok(f.layer.stats.last.length<=8);assert.ok(f.layer.stats.active<=2);
 f.advance(.1,{ended:true});assert.equal(f.layer.stats.active,0);
});
