import test from 'node:test';
import assert from 'node:assert/strict';
import {buildClassicBarrierPCM,createClassicBarrierAudio} from '../src/classic-barrier-audio.js';
const kinds=['strain','break','fall','repair','vault'];
class Param{
 constructor(value=0){this.value=value;this.events=[];}
 setValueAtTime(value,time){assert.ok(Number.isFinite(value)&&Number.isFinite(time));this.value=value;this.events.push({value,time});}
 setTargetAtTime(value,time,constant){assert.ok(constant>0);this.setValueAtTime(value,time);}
 cancelScheduledValues(time){this.events=this.events.filter(e=>e.time<time);}
}
class Node{
 constructor(ctx,kind){this.ctx=ctx;this.kind=kind;this.connections=new Set();for(const name of ['gain','frequency','Q','delayTime','positionX','positionY','positionZ'])this[name]=new Param();ctx.nodes.push(this);}
 connect(node){this.connections.add(node);return node;}
 disconnect(){this.connections.clear();}
 start(time){assert.ok(time>=this.ctx.currentTime);assert.equal(this.started,undefined);this.started=time;}
 stop(time){assert.ok(Number.isFinite(time));this.stopped=time;}
}
function fixture(){
 const ctx={state:'running',sampleRate:48000,currentTime:0,nodes:[],buffers:[],createGain(){return new Node(this,'gain');},createBufferSource(){return new Node(this,'source');},createBiquadFilter(){return new Node(this,'filter');},createPanner(){return new Node(this,'panner');},createDelay(){return new Node(this,'delay');},
  createBuffer(channels,length,sampleRate){assert.equal(channels,1);const samples=new Float32Array(length),buffer={length,sampleRate,duration:length/sampleRate,getChannelData:()=>samples};this.buffers.push(buffer);return buffer;},
  advance(dt){this.currentTime+=dt;for(const node of this.nodes)if(node.onended&&this.currentTime>=Math.min(node.stopped??Infinity,node.started+node.buffer.duration)){const fn=node.onended;node.onended=null;fn();}},
 };
 const input=new Node(ctx,'bodycam'),audio={ctx,effectsInput:input,running:true,ready:false,held:false,muted:false},renderer=createClassicBarrierAudio(audio);
 return {ctx,input,audio,renderer,play:(kind='strain',position=[2,1.1,-4],options)=>renderer.play(kind,position,options),sources:()=>ctx.nodes.filter(n=>n.kind==='source'),connected:()=>ctx.nodes.filter(n=>n.kind==='source'&&n.connections.size)};
}
function signature(samples){let hash=0;for(let i=0;i<samples.length;i+=19)hash=(Math.imul(hash,31)+(samples[i]*1e7|0))|0;return hash;}

test('all timber/fastener variants are deterministic finite and restrained with silent reflection tails',()=>{
 const fingerprints=new Set();
 for(const kind of kinds)for(let variant=0;variant<3;variant++){
  const pcm=buildClassicBarrierPCM(kind,variant);let peak=0,power=0,mean=0;
  for(const x of pcm.samples){assert.ok(Number.isFinite(x));peak=Math.max(peak,Math.abs(x));power+=x*x;mean+=x;}
  assert.ok(pcm.duration>.40&&pcm.duration<1.35);assert.ok(peak>.2&&peak<=.721);assert.ok(Math.sqrt(power/pcm.samples.length)>.025);assert.ok(Math.sqrt(power/pcm.samples.length)<=.131);assert.ok(Math.abs(mean/pcm.samples.length)<.001);
  assert.equal(pcm.samples[0],0);for(const x of pcm.samples.subarray(-Math.floor(.12*pcm.sampleRate)))assert.equal(x,0);
  assert.deepEqual(buildClassicBarrierPCM(kind,variant).samples,pcm.samples);const key=signature(pcm.samples);assert.ok(!fingerprints.has(key));fingerprints.add(key);
 }
 assert.throws(()=>buildClassicBarrierPCM('click'),TypeError);assert.throws(()=>buildClassicBarrierPCM('fall',0,Infinity),RangeError);
});

test('wood cues use true positional panning and a quiet reflection with no UI or nonspatial output',()=>{
 const f=fixture(),handle=f.play('break',{x:4,y:1.7,z:-3},{gain:.5,cutoff:700});assert.ok(handle.active);assert.ok(handle.duration<.9);
 const source=f.sources()[0],filter=[...source.connections][0],level=[...filter.connections][0],panner=f.ctx.nodes.find(n=>n.kind==='panner'),delay=f.ctx.nodes.find(n=>n.kind==='delay');
 assert.equal(filter.frequency.value,700);assert.equal(level.gain.value,.11);assert.equal(panner.panningModel,'HRTF');assert.equal(panner.refDistance,3);assert.deepEqual([panner.positionX.value,panner.positionY.value,panner.positionZ.value],[4,1.7,-3]);
 assert.ok(level.connections.has(panner));assert.ok(level.connections.has(delay));const echo=[...delay.connections][0];assert.ok(echo.connections.has(panner));assert.ok(echo.gain.value<.08);assert.equal(f.ctx.nodes.filter(n=>n.connections.has(f.input)).length,1);
 handle.update({position:[-1,.4,6],gain:.1,cutoff:350});assert.equal(panner.positionY.value,.4);assert.equal(filter.frequency.value,350);assert.ok(level.gain.value<.025);f.renderer.dispose();assert.ok(f.ctx.nodes.every(n=>n.connections.size===0));
});

test('voice cap remains bounded and important impacts may only replace a quiet strain',()=>{
 const f=fixture(),voices=Array.from({length:6},()=>f.play());assert.equal(f.renderer.stats.active,6);assert.equal(f.play().active,false);assert.equal(f.renderer.stats.played.strain,6);
 const hit=f.play('break');assert.ok(hit.active);assert.equal(voices[0].active,false);assert.ok(voices.slice(1).every(v=>v.active));assert.equal(f.renderer.stats.active,6);
 for(const kind of ['fall','repair','vault','break','fall'])assert.ok(f.play(kind).active);assert.equal(f.renderer.stats.active,6);assert.equal(f.play('repair').active,false,'an impact must not cut another impact short');
 f.renderer.dispose();assert.equal(f.connected().length,0);
});

test('natural endings disconnect all per-cue nodes and variants stay cached across resets',()=>{
 const f=fixture(),buffers=[];
 for(let i=0;i<8;i++){const handle=f.play('repair');buffers.push(f.sources().at(-1).buffer);f.ctx.advance(handle.duration+.05);assert.equal(handle.active,false);assert.equal(handle.update({gain:1}),false);handle.stop();assert.equal(f.renderer.stats.active,0);assert.equal(f.connected().length,0);}
 assert.equal(f.ctx.buffers.length,3);assert.equal(buffers[0],buffers[3]);assert.equal(buffers[1],buffers[7]);f.renderer.reset();assert.equal(f.renderer.stats.played.repair,0);const h=f.play('repair');assert.equal(f.sources().at(-1).buffer,buffers[0]);h.stop();assert.throws(()=>{f.renderer.stats.active=4;},TypeError);assert.throws(()=>{f.renderer.stats.played.break=9;},TypeError);f.renderer.dispose();
});

test('pause, reset, hold and mute cancel scheduled cues without replaying on resume',()=>{
 const f=fixture();
 for(const reason of ['pause','reset','held','muted','running']){
  f.audio.running=true;f.audio.held=f.audio.muted=false;f.renderer.update(.016,{paused:false});const h=f.play('fall'),node=f.sources().at(-1);
  if(reason==='pause')f.renderer.pause();else if(reason==='reset')f.renderer.reset();else{f.audio[reason]=reason==='running'?false:true;f.renderer.update(.016);}
  assert.equal(h.active,false);assert.equal(node.stopped,f.ctx.currentTime);assert.equal(node.onended,null);assert.equal(f.connected().length,0);assert.equal(f.renderer.stats.active,0);
  const count=f.sources().length;f.audio.running=true;f.audio.held=f.audio.muted=false;f.renderer.update(.016,{paused:false});assert.equal(f.sources().length,count);
 }
 const h=f.play();f.renderer.update(.016,{paused:true});assert.equal(h.active,false);assert.equal(f.play().active,false);f.renderer.dispose();f.renderer.dispose();assert.equal(f.play('break').active,false);assert.ok(f.ctx.nodes.every(n=>n.connections.size===0));
});

test('missing audio, invalid controls and long updates remain safe and allocate no new voices',()=>{
 for(const audio of [undefined,null,{}, {ctx:{}},{effectsInput:{}}]){const api=createClassicBarrierAudio(audio);assert.equal(api.play('repair',[0,1,0]).active,false);api.update(NaN);api.pause();api.reset();api.dispose();assert.equal(api.stats.active,0);}
 const f=fixture();assert.equal(f.play('wrong').active,false);assert.equal(f.play('fall',[NaN,0,0]).active,false);f.audio.running=false;assert.equal(f.play().active,false);assert.equal(f.ctx.buffers.length,0);f.audio.running=true;
 const h=f.play('vault'),nodes=f.ctx.nodes.length,filter=f.ctx.nodes.find(n=>n.kind==='filter');h.update({gain:99,cutoff:-500,position:[NaN,Infinity,0]});assert.equal(filter.frequency.value,160);const level=[...filter.connections][0];assert.ok(level.gain.value<=.33);
 for(let i=0;i<500;i++)f.renderer.update(i===1?Infinity:.016);assert.equal(f.ctx.nodes.length,nodes);assert.ok(h.active,'simulation delta does not advance the audio clock');f.ctx.currentTime+=5;f.renderer.update(.016);assert.equal(h.active,false);assert.equal(f.renderer.stats.active,0);f.renderer.dispose();
});
