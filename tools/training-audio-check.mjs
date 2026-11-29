import test from 'node:test';
import assert from 'node:assert/strict';
import {createTrainingAudio} from '../src/paintball-audio.js';

class Param {
 constructor(value=0){this.value=value;}
 setValueAtTime(value,time){assert.ok(Number.isFinite(value)&&Number.isFinite(time));this.value=value;}
 exponentialRampToValueAtTime(value,time){assert.ok(value>0);this.setValueAtTime(value,time);}
 setTargetAtTime(value,time,over){assert.ok(over>0);this.setValueAtTime(value,time);}
}
class Node {
 constructor(ctx,kind){this.ctx=ctx;this.kind=kind;this.connections=new Set();this.gain=new Param();this.frequency=new Param();ctx.nodes.push(this);}
 connect(node){this.connections.add(node);return node;}
 disconnect(){this.connections.clear();}
 start(time){assert.ok(Number.isFinite(time)&&time>=this.ctx.currentTime);assert.equal(this.started,undefined);this.started=time;}
 stop(time){assert.ok(Number.isFinite(time));this.stopped=time;}
}
function fixture(){
 const ctx={state:'running',currentTime:0,sampleRate:8000,nodes:[],resumes:0,buffers:0,
  resume(){this.resumes++;this.state='running';return Promise.resolve();},close(){this.state='closed';return Promise.resolve();},
  createGain(){return new Node(this,'gain');},createOscillator(){return new Node(this,'tone');},createBiquadFilter(){return new Node(this,'filter');},createBufferSource(){return new Node(this,'noise');},
  createBuffer(_channels,length,rate){assert.ok(length>0&&rate===8000);this.buffers++;const data=new Float32Array(length);return{getChannelData:()=>data};},
  advance(dt){this.currentTime+=dt;for(const n of this.nodes)if(n.stopped<=this.currentTime&&n.onended)n.onended();},
 };
 ctx.destination=new Node(ctx,'destination');const audio=createTrainingAudio({createContext:()=>ctx});
 const sources=()=>ctx.nodes.filter(n=>n.started!==undefined),connected=()=>sources().filter(n=>n.connections.size);
 return{ctx,audio,sources,connected};
}

test('training cues schedule their tails on the audio clock and release all completed nodes',()=>{
 const f=fixture();f.audio.resume();f.audio.wipe();f.audio.gunshot();f.audio.tag();f.audio.reload();
 const starts=f.sources().map(n=>n.started);for(const delay of [.190,.065,.095,.210])assert.ok(starts.includes(delay));
 assert.equal(f.sources().length,9);assert.ok(f.connected().length>0);f.ctx.advance(1);assert.equal(f.connected().length,0);
 assert.ok(f.ctx.nodes.filter(n=>!['destination','gain'].includes(n.kind)).every(n=>n.connections.size===0));f.audio.dispose();
 assert.ok(f.ctx.nodes.every(n=>n.connections.size===0));
});

test('pause cancels current and future voices; resuming never replays pending wipe or reload tails',()=>{
 const f=fixture();f.audio.resume();f.audio.wipe();f.audio.reload();const old=f.sources();assert.ok(old.some(n=>n.started>0));
 f.audio.pause();assert.equal(f.connected().length,0);for(const source of old){assert.equal(source.stopped,0);assert.equal(source.onended,null);}
 f.audio.wipe();f.audio.reload();assert.equal(f.sources().length,old.length);f.ctx.advance(2);f.audio.resume();f.ctx.advance(2);assert.equal(f.sources().length,old.length);
 f.audio.step();assert.equal(f.connected().length,1);f.audio.dispose();
});

test('restart discards old sound while preserving mute and permits only newly issued cues',()=>{
 const f=fixture();f.audio.resume();f.audio.gunshot();const old=f.sources();f.audio.reset();f.audio.resume();f.audio.ready();
 assert.ok(old.every(n=>n.connections.size===0&&n.onended===null));assert.equal(f.connected().length,1);
 assert.equal(f.audio.mute(),true);assert.equal(f.connected().length,0);const count=f.sources().length;f.audio.reset();f.audio.resume();f.audio.gunshot();assert.equal(f.sources().length,count);
 assert.equal(f.audio.mute(),false);f.ctx.advance(3);assert.equal(f.sources().length,count);f.audio.step();assert.equal(f.sources().length,count+1);f.audio.dispose();
});

test('repeated training sounds do not retain nodes after their finite lifetimes',()=>{
 const f=fixture();f.audio.resume();for(let i=0;i<120;i++){f.audio.pop(i%8,2);f.audio.splat(1);f.audio.hit();f.ctx.advance(.25);assert.equal(f.connected().length,0);}
 f.audio.dispose();f.audio.dispose();const count=f.sources().length;assert.equal(f.audio.resume(),false);f.audio.ready();f.audio.reset();assert.equal(f.sources().length,count);assert.equal(f.ctx.state,'closed');
});

test('unavailable audio and cues before user activation remain harmless',()=>{
 const f=fixture();f.audio.reload();f.audio.wipe();assert.equal(f.sources().length,0);f.audio.pause();f.audio.reset();f.audio.dispose();
 const audio=createTrainingAudio({createContext(){throw Error('Unavailable');}});assert.equal(audio.resume(),false);audio.reload();audio.wipe();audio.pause();audio.reset();audio.dispose();
});

test('each handling milestone emits bounded mechanical transients at its actual event time',()=>{
 const f=fixture();f.audio.resume();f.ctx.currentTime=7;
 const cues=['reload-start','mag-release','mag-out','mag-seat','charge','shell-seat','pump-back','pump-forward','bolt-open','bolt-back','bolt-close','loader-open','pour','loader-close','cylinder-open','eject','cylinder-load','cylinder-close','ready'];
 for(const cue of cues){
  const start=f.sources().length;assert.equal(f.audio.mechanism({kind:cue,index:2},{kind:cue.startsWith('loader')||cue==='pour'?'marker':'shotgun'}),true);
  const sources=f.sources().slice(start);assert.ok(sources.length>0&&sources.length<=3,cue);assert.ok(sources.some(n=>n.started===7),cue+' starts on the event');assert.ok(sources.every(n=>n.started>=7&&n.stopped<=7.4),cue+' has no delayed full reload');
  f.audio.reset();assert.equal(f.audio.activeVoices,0);
 }
 const count=f.sources().length;assert.equal(f.audio.mechanism({kind:'shot'}),false);assert.equal(f.audio.mechanism('unknown'),false);assert.equal(f.sources().length,count);f.audio.dispose();
});

test('reload cancellation stops mechanical tails while preserving an already-fired shot',()=>{
 const f=fixture();f.audio.resume();f.audio.gunshot();const gun=f.sources();f.audio.mechanism('pour',{kind:'marker',ammunition:'paint'});const mechanical=f.sources().slice(gun.length);
 assert.ok(mechanical.length>0);assert.equal(f.audio.mechanism('reload-cancel'),true);assert.ok(mechanical.every(n=>n.connections.size===0&&n.onended===null));assert.ok(gun.every(n=>n.connections.size>0));
 f.ctx.advance(1);assert.equal(f.audio.activeVoices,0);assert.equal(f.connected().length,0);f.audio.dispose();
});

test('pause, mute and reset cancel handling sounds and never replay completed or interrupted events',()=>{
 const f=fixture();assert.equal(f.audio.mechanism('mag-seat'),false);f.audio.resume();f.audio.mechanism('charge');f.audio.mechanism('pour',{kind:'marker'});f.audio.pause();assert.equal(f.audio.activeVoices,0);
 const count=f.sources().length;assert.equal(f.audio.mechanism('cylinder-load'),false);f.ctx.advance(4);f.audio.resume();assert.equal(f.sources().length,count);
 f.audio.mechanism('pump-forward');assert.ok(f.audio.activeVoices>0);f.audio.mute();assert.equal(f.audio.activeVoices,0);const mutedCount=f.sources().length;f.audio.reset();f.audio.resume();assert.equal(f.audio.mechanism('mag-out'),false);assert.equal(f.sources().length,mutedCount);
 f.audio.mute();f.audio.mechanism('mag-seat');f.audio.reset();assert.equal(f.audio.activeVoices,0);f.audio.dispose();assert.equal(f.audio.mechanism('mag-seat'),false);assert.ok(f.ctx.nodes.every(n=>n.connections.size===0));
});

test('rapid mixed weapon and handling cues have a hard voice budget and reuse finite noise buffers',()=>{
 const f=fixture();f.audio.resume();for(let i=0;i<180;i++){
  f.audio.gunshot('rifle');f.audio.mechanism('mag-seat',{kind:'rifle'});f.audio.mechanism('pump-back',{kind:'shotgun'});
  assert.ok(f.audio.activeVoices<=32);assert.equal(f.connected().length,f.audio.activeVoices);
 }
 assert.ok(f.ctx.buffers<=8,`allocated ${f.ctx.buffers} noise buffers`);f.ctx.advance(1);assert.equal(f.audio.activeVoices,0);assert.equal(f.connected().length,0);f.audio.dispose();
});

test('live platforms and practice ammunition have distinct responses without changing legacy default sounds',()=>{
 const profiles=[];
 for(const kind of ['pistol','compact','rifle','shotgun','sniper']){
  const f=fixture();f.audio.resume();f.audio.gunshot(kind);profiles.push(f.ctx.nodes.filter(n=>n.kind==='tone'||n.kind==='filter').map(n=>n.frequency.value).join(','));assert.equal(f.sources().length,3);f.audio.dispose();
 }
 assert.equal(new Set(profiles).size,5);
 const paint=fixture(),bb=fixture();paint.audio.resume();bb.audio.resume();paint.audio.pop(2,0,{kind:'marker',ammunition:'paint'});bb.audio.pop(2,0,{kind:'compact',ammunition:'bb'});
 assert.equal(paint.sources().length,2);assert.equal(bb.sources().length,3);assert.notEqual(paint.ctx.nodes.find(n=>n.kind==='tone').frequency.value,bb.ctx.nodes.find(n=>n.kind==='tone').frequency.value);paint.audio.dispose();bb.audio.dispose();
});
