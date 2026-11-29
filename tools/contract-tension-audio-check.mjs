import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTensionPCM,createContractTensionAudio} from '../src/contract-tension-audio.js';

const kinds = ['murmur','shuffle','overhead','infected'];
class Param {
  constructor(value = 0) { this.value = value; this.events = []; }
  setValueAtTime(value,time) { assert.ok(Number.isFinite(value)&&Number.isFinite(time)); this.value=value; this.events.push({value,time,kind:'set'}); }
  setTargetAtTime(value,time,constant) { assert.ok(Number.isFinite(value)&&Number.isFinite(time)&&constant>0); this.value=value; this.events.push({value,time,constant,kind:'target'}); }
  cancelScheduledValues(time) { this.events=this.events.filter(e=>e.time<time); }
}
class Node {
  constructor(ctx,kind) { this.ctx=ctx; this.kind=kind; this.connections=new Set(); this.gain=new Param();this.frequency=new Param();this.Q=new Param();this.delayTime=new Param();this.positionX=new Param();this.positionY=new Param();this.positionZ=new Param();ctx.nodes.push(this); }
  connect(node) { this.connections.add(node); return node; }
  disconnect() { this.connections.clear(); }
  start(time=0) { assert.equal(this.started,undefined);assert.ok(time>=this.ctx.currentTime);this.started=time; }
  stop(time=0) { assert.ok(Number.isFinite(time));this.stopped=time; }
}
function fixture() {
  const ctx={currentTime:0,sampleRate:48000,state:'running',nodes:[],buffers:[],
    createGain(){return new Node(this,'gain');},createBufferSource(){return new Node(this,'source');},createBiquadFilter(){return new Node(this,'filter');},createPanner(){return new Node(this,'panner');},createDelay(){return new Node(this,'delay');},
    createBuffer(channels,length,sampleRate){assert.equal(channels,1);const samples=new Float32Array(length),buffer={length,sampleRate,duration:length/sampleRate,getChannelData:()=>samples};this.buffers.push(buffer);return buffer;},
    advance(dt){this.currentTime+=dt;for(const n of this.nodes)if(n.onended&&this.currentTime>=Math.min(n.stopped??Infinity,(n.started??Infinity)+(n.buffer?.duration??Infinity))){const fn=n.onended;n.onended=null;fn();}},
  };
  const input=new Node(ctx,'bodycam'),audio={ctx,effectsInput:input,running:true,muted:false,held:false,ready:false};
  const renderer=createContractTensionAudio(audio);
  return {ctx,input,audio,renderer,sources:()=>ctx.nodes.filter(n=>n.kind==='source'),connected:()=>ctx.nodes.filter(n=>n.kind==='source'&&n.connections.size),play:(kind='murmur',options={})=>renderer.play({kind,position:[2,1.5,-3],...options})};
}
function signal(samples){let peak=0,power=0,mean=0;for(const x of samples){assert.ok(Number.isFinite(x));peak=Math.max(peak,Math.abs(x));power+=x*x;mean+=x;}return {peak,rms:Math.sqrt(power/samples.length),mean:mean/samples.length};}
function signature(samples){let hash=2166136261;const integers=new Uint32Array(samples.buffer,samples.byteOffset,samples.length);for(let i=0;i<integers.length;i+=31)hash=Math.imul(hash^integers[i],16777619);return hash>>>0;}

test('all generated variants are finite restrained mono signals with quiet boundaries and repeatable variation',()=>{
 const fingerprints=new Set();
 for(const kind of kinds)for(let variant=0;variant<4;variant++){
  const pcm=buildTensionPCM(kind,variant),s=signal(pcm.samples);
  assert.equal(pcm.sampleRate,22050);assert.ok(pcm.duration>1.5&&pcm.duration<4.3);assert.ok(s.peak>.15&&s.peak<=.681);assert.ok(s.rms>.015&&s.rms<=.105);assert.ok(Math.abs(s.mean)<.001);
  assert.equal(pcm.samples[0],0);for(const x of pcm.samples.subarray(-Math.floor(.16*pcm.sampleRate)))assert.equal(x,0,'reflection padding must be silent');
  const finger=signature(pcm.samples);assert.ok(!fingerprints.has(finger));fingerprints.add(finger);
  assert.deepEqual(buildTensionPCM(kind,variant).samples,pcm.samples,'procedural variants must not depend on global random state');
 }
 assert.throws(()=>buildTensionPCM('scream'),TypeError);assert.throws(()=>buildTensionPCM('murmur',0,NaN),RangeError);
});

test('overhead variants contain three to five separated irregular weight impacts',()=>{
 for(let variant=0;variant<4;variant++){
  const {samples,sampleRate}=buildTensionPCM('overhead',variant),stride=Math.round(sampleRate*.035),energy=[];
  for(let start=0;start<samples.length;start+=stride){let sum=0;for(let n=start;n<Math.min(samples.length,start+stride);n++)sum+=samples[n]*samples[n];energy.push(Math.sqrt(sum/stride));}
  const threshold=Math.max(...energy)*.5,peaks=[];
  for(let i=0;i<energy.length;i++)if(energy[i]>threshold&&(peaks.length===0||i-peaks.at(-1)>.25/.035))peaks.push(i);
  assert.ok(peaks.length>=3&&peaks.length<=5,`${variant}: ${peaks.length} impacts`);
  const gaps=peaks.slice(1).map((p,i)=>p-peaks[i]);assert.ok(new Set(gaps).size>1,'the walking rhythm should not be a metronome');
 }
});

test('direct and quiet reflected sound share one height-aware panner and only the bodycam output',()=>{
 const f=fixture(),h=f.play('overhead',{position:[4,3.4,-8],gain:.6,cutoff:650});assert.ok(h.active);assert.ok(h.duration>3);
 const source=f.sources()[0],filter=[...source.connections][0],level=[...filter.connections][0],panner=f.ctx.nodes.find(n=>n.kind==='panner'),delay=f.ctx.nodes.find(n=>n.kind==='delay');
 assert.equal(filter.frequency.value,650);assert.ok(level.gain.value<.15);assert.equal(panner.panningModel,'HRTF');assert.equal(panner.distanceModel,'inverse');assert.equal(panner.refDistance,3.2);assert.deepEqual([panner.positionX.value,panner.positionY.value,panner.positionZ.value],[4,3.4,-8]);
 assert.ok(level.connections.has(panner)&&level.connections.has(delay));const reflectionFilter=[...delay.connections][0],reflection=[...reflectionFilter.connections][0];assert.ok(reflection.gain.value<=.12);assert.ok(reflection.connections.has(panner));assert.ok(delay.delayTime.value>0&&delay.delayTime.value<.1);
 const output=[...panner.connections][0];assert.ok(output.connections.has(f.input));assert.equal(f.ctx.nodes.filter(n=>n.connections.has(f.input)).length,1,'there must be no nonspatial send bypassing the emitter');
 f.renderer.dispose();assert.ok(f.ctx.nodes.every(n=>n.connections.size===0));
});

test('moving and occluded sources update existing nodes with finite smooth controls',()=>{
 const f=fixture(),h=f.play('murmur'),count=f.ctx.nodes.length;
 assert.equal(h.update({position:[-2,3.2,7],gain:.18,cutoff:280}),true);
 const panner=f.ctx.nodes.find(n=>n.kind==='panner'),filter=f.ctx.nodes.find(n=>n.kind==='filter');assert.deepEqual([panner.positionX.value,panner.positionY.value,panner.positionZ.value],[-2,3.2,7]);assert.equal(panner.positionY.events.at(-1).kind,'target');assert.equal(filter.frequency.value,280);
 const level=[...filter.connections][0];assert.ok(level.gain.value<.03);
 h.update({position:[NaN,Infinity,0],gain:NaN,cutoff:Infinity});assert.equal(filter.frequency.value,280);assert.equal(panner.positionY.value,3.2);
 h.update({gain:100,cutoff:-10});assert.ok(level.gain.value<=.25);assert.equal(filter.frequency.value,120);
 const scheduled=f.ctx.nodes.reduce((sum,n)=>sum+n.gain.events.length+n.frequency.events.length+n.positionX.events.length+n.positionY.events.length+n.positionZ.events.length,0);
 for(let i=0;i<500;i++){h.update({position:[-2,3.2,7],gain:100,cutoff:-10});f.renderer.update(.016,{duck:1});}
 assert.equal(f.ctx.nodes.length,count);assert.equal(f.ctx.nodes.reduce((sum,n)=>sum+n.gain.events.length+n.frequency.events.length+n.positionX.events.length+n.positionY.events.length+n.positionZ.events.length,0),scheduled,'unchanged controls should not append audio automation every frame');
 f.renderer.dispose();
});

test('three-voice cap never interrupts an actor and rejected cues do not count',()=>{
 const f=fixture(),a=f.play('murmur'),b=f.play('shuffle'),c=f.play('infected');assert.equal(f.renderer.stats.active,3);
 const rejected=f.play('overhead');assert.equal(rejected.active,false);assert.equal(rejected.duration,0);assert.equal(rejected.update({gain:1}),false);rejected.stop();assert.equal(f.renderer.stats.played.overhead,0);assert.ok(a.active&&b.active&&c.active);
 b.stop();b.stop();assert.equal(f.renderer.stats.active,2);assert.ok(f.play('overhead').active);assert.equal(f.renderer.stats.active,3);
 assert.throws(()=>{f.renderer.stats.active=100;},TypeError);assert.throws(()=>{f.renderer.stats.played.murmur=100;},TypeError);assert.equal(f.renderer.stats.played.murmur,1);f.renderer.dispose();
});

test('finite variants clean up naturally and remain cached across repetitions and resets',()=>{
 const f=fixture(),buffers=[];
 for(let i=0;i<9;i++){const h=f.play('shuffle');buffers.push(f.sources().at(-1).buffer);f.ctx.advance(h.duration+.1);assert.equal(h.active,false);assert.equal(h.update({gain:1}),false);assert.equal(f.renderer.stats.active,0);assert.equal(f.connected().length,0);}
 assert.equal(f.ctx.buffers.length,4);assert.equal(buffers[0],buffers[4]);assert.equal(buffers[4],buffers[8]);
 f.renderer.reset();assert.deepEqual(f.renderer.stats,{active:0,played:{murmur:0,shuffle:0,overhead:0,infected:0}});const h=f.play('shuffle');assert.equal(f.sources().at(-1).buffer,buffers[0]);assert.equal(f.ctx.buffers.length,4);h.stop();f.renderer.dispose();
});

test('pause, mute, audio hold and restart cancel every source without replaying it',()=>{
 const f=fixture();
 for(const state of ['pause','muted','held','running','reset']){
  f.audio.running=true;f.audio.muted=f.audio.held=false;f.renderer.update(.016,{paused:false});const h=f.play('infected'),source=f.sources().at(-1);
  if(state==='pause')f.renderer.pause();else if(state==='reset')f.renderer.reset();else {f.audio[state]=state==='running'?false:true;f.renderer.update(.016);}
  assert.equal(h.active,false);assert.equal(source.stopped,f.ctx.currentTime);assert.equal(source.onended,null);assert.equal(f.renderer.stats.active,0);assert.equal(f.connected().length,0);
  f.audio.running=true;f.audio.muted=f.audio.held=false;const count=f.sources().length;f.renderer.update(.016,{paused:false});assert.equal(f.sources().length,count,'resuming does not replay old cues');
 }
 const h=f.play();f.renderer.update(.016,{paused:true});assert.equal(h.active,false);assert.equal(f.play().active,false);f.renderer.dispose();f.renderer.dispose();assert.ok(f.ctx.nodes.every(n=>n.connections.size===0));assert.equal(f.play().active,false);
});

test('ducking and unavailable or invalid audio remain safe without recordings or UI',()=>{
 for(const audio of [undefined,null,{}, {ctx:{}},{effectsInput:{}}]){const renderer=createContractTensionAudio(audio);assert.equal(renderer.play({kind:'murmur',position:[0,1,0]}).active,false);renderer.update(NaN,{duck:Infinity});renderer.pause();renderer.reset();renderer.dispose();assert.equal(renderer.stats.active,0);}
 const f=fixture();f.audio.running=false;assert.equal(f.play().active,false);assert.equal(f.ctx.buffers.length,0);f.audio.running=true;
 assert.equal(f.play('unknown').active,false);assert.equal(f.play('murmur',{position:[NaN,0,0]}).active,false);assert.equal(f.renderer.stats.active,0);
 const h=f.play('murmur');assert.ok(h.active,'synthesis does not wait for optional recording manifest readiness');const output=f.ctx.nodes.find(n=>n.connections.has(f.input));
 f.renderer.update(.016,{duck:.2});assert.equal(output.gain.value,.2);f.renderer.update(-1,{duck:-3});assert.equal(output.gain.value,0);f.renderer.update(Infinity,{duck:2});assert.equal(output.gain.value,1);assert.ok(h.active,'ducking should preserve the physical source');
 f.ctx.currentTime+=h.duration+1;f.renderer.update(.016);assert.equal(h.active,false);assert.equal(f.renderer.stats.active,0,'update cleans stale handles if onended was delayed');f.renderer.dispose();
});
