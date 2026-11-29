// Original timber, fastener and body-weight sounds. Finite mono recordings are
// synthesized once per variant, then positioned in the existing bodycam mix.
const KINDS=['strain','break','fall','repair','vault'];
const LEVEL={strain:.13,break:.22,fall:.17,repair:.14,vault:.15};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
const silent=Object.freeze({active:false,duration:0,update:()=>false,stop(){}});
function random(seed){let state=seed>>>0;return()=>{state=(state+0x6d2b79f5)>>>0;let n=Math.imul(state^state>>>15,state|1);n^=n+Math.imul(n^n>>>7,n|61);return((n^n>>>14)>>>0)/4294967296;};}

export function buildClassicBarrierPCM(kind,variant=0,sampleRate=22050){
 const index=KINDS.indexOf(kind);if(index<0)throw new TypeError('Unknown barrier sound');
 if(!Number.isFinite(sampleRate)||sampleRate<8000||sampleRate>96000)throw new RangeError('Invalid sample rate');sampleRate=Math.round(sampleRate);
 variant=Number.isFinite(variant)?Math.trunc(variant)>>>0:0;
 const rand=random(0x5b04d+index*0x27d4eb2d+variant*0x45d9f3b),between=(a,b)=>a+(b-a)*rand();
 const content=kind==='strain'?between(.88,1.18):kind==='break'?between(.48,.65):kind==='fall'?between(.78,1.02):kind==='repair'?between(.32,.46):between(.68,.86);
 const samples=new Float32Array(Math.ceil((content+.13)*sampleRate)),limit=Math.floor(content*sampleRate);
 function noise(at,duration,gain,low,high,attack=.009){
  const start=Math.floor(at*sampleRate),end=Math.min(limit,start+Math.ceil(duration*sampleRate));
  const hi=1-Math.exp(-2*Math.PI*Math.min(high,sampleRate*.45)/sampleRate),lo=1-Math.exp(-2*Math.PI*low/sampleRate);let a=0,b=0;
  for(let i=start;i<end;i++){const t=(i-start)/sampleRate,u=t/duration,n=rand()*2-1;a+=hi*(n-a);b+=lo*(n-b);samples[i]+=(a-b)*gain*smooth(t/attack)*Math.exp(-u*3.5)*smooth((duration-t)/.025);}
 }
 function knock(at,weight,duration=.23){
  const start=Math.floor(at*sampleRate),end=Math.min(limit,start+Math.ceil(duration*sampleRate)),note=between(112,164),partial=between(2.1,2.8);
  for(let i=start;i<end;i++){const t=(i-start)/sampleRate,e=smooth(t/.004)*smooth((duration-t)/.025);samples[i]+=weight*e*(Math.sin(t*note*6.283)*Math.exp(-t*26)+.29*Math.sin(t*note*partial*6.283)*Math.exp(-t*39));}
  noise(at,.14,weight*.30,300,2300,.003);
 }
 function creak(at,duration,gain){
  const start=Math.floor(at*sampleRate),end=Math.min(limit,start+Math.ceil(duration*sampleRate)),base=between(145,215);let phase=0,a=0,b=0;
  for(let i=start;i<end;i++){const t=(i-start)/sampleRate,u=t/duration,n=rand()*2-1;a+=.19*(n-a);b+=.028*(n-b);phase+=base*(1-.19*u+.025*Math.sin(t*37)+.013*a)*6.283/sampleRate;const e=Math.sin(Math.PI*u)**1.3,grain=.75+.25*Math.sin(t*53+.6*Math.sin(t*11))**2;samples[i]+=gain*e*grain*(.25*Math.sin(phase)+.11*Math.sin(phase*2.31)+.055*Math.sin(phase*3.77)+(a-b)*.7);}
 }
 if(kind==='strain'){
  creak(.02,content-.08,.32);noise(.17,.38,.12,140,1100,.055);noise(content*.54,.25,.085,380,1800,.04);
 }else if(kind==='break'){
  knock(.015,.52,.23);noise(.02,.12,.50,700,3800,.002);noise(.09,.19,.23,500,2700,.007);knock(.12+between(0,.035),.20,.20);creak(.06,.25,.15);noise(.27,.16,.12,300,1800,.012);
 }else if(kind==='fall'){
  knock(.025,.52,.28);noise(.04,.4,.14,190,1700,.014);knock(.28+between(0,.06),.19,.18);knock(.48+between(0,.05),.075,.16);
 }else if(kind==='repair'){
  knock(.008,.43,.22);noise(.016,.14,.11,160,1400,.004);
  // A tiny fastener tick is subordinate to the palm seating the timber.
  const at=.045,start=Math.floor(at*sampleRate),end=Math.min(limit,start+Math.floor(.065*sampleRate)),frequency=between(1750,2250);
  for(let i=start;i<end;i++){const t=(i-start)/sampleRate;samples[i]+=.035*Math.sin(6.283*frequency*t)*smooth(t/.002)*Math.exp(-t*85);}
 }else{
  noise(.015,.34,.24,180,2400,.045);creak(.12,.28,.105);knock(.43,.32,.23);noise(.45,.18,.11,300,1700,.01);
 }
 const hp=Math.exp(-2*Math.PI*45/sampleRate);let old=0,filtered=0,peak=0,power=0;
 for(let i=0;i<limit;i++){const x=samples[i],y=x-old+hp*filtered;old=x;filtered=y;samples[i]=y*smooth(i/sampleRate/.005)*smooth((content-i/sampleRate)/.025);peak=Math.max(peak,Math.abs(samples[i]));power+=samples[i]*samples[i];}
 const scale=Math.min(.72/Math.max(peak,.00001),.13/Math.max(Math.sqrt(power/limit),.00001));for(let i=0;i<limit;i++)samples[i]*=scale;
 return {samples,sampleRate,duration:samples.length/sampleRate};
}

export function createClassicBarrierAudio(audio={}){
 const ctx=audio?.ctx,input=audio?.effectsInput,played={strain:0,break:0,fall:0,repair:0,vault:0},voices=new Set(),cache=new Map();
 const supported=!!(ctx&&input&&['createGain','createBuffer','createBufferSource','createBiquadFilter','createPanner','createDelay'].every(name=>typeof ctx[name]==='function'));
 const output=supported?ctx.createGain():null;if(output){output.gain.value=1;output.connect(input);}
 let paused=false,disposed=false;
 const available=()=>supported&&!disposed&&!paused&&audio.running&&!audio.held&&!audio.muted&&ctx.state!=='suspended'&&ctx.state!=='closed';
 const coordinate=(value,index)=>value?.[index]??value?.[['x','y','z'][index]];
 const validPosition=value=>value&&Number.isFinite(coordinate(value,0))&&Number.isFinite(coordinate(value,1))&&Number.isFinite(coordinate(value,2));
 function end(voice,stop=true){if(!voices.delete(voice))return;voice.source.onended=null;if(stop)try{voice.source.stop(ctx.currentTime);}catch{}for(const node of voice.nodes)node.disconnect();voice.nodes.length=0;voice.source=voice.level=voice.filter=voice.panner=null;}
 function hush(){if(output){output.gain.cancelScheduledValues(ctx.currentTime);output.gain.setValueAtTime(0,ctx.currentTime);}for(const voice of voices)end(voice);}
 function prune(){for(const voice of voices)if(ctx.currentTime>=voice.ends)end(voice);}
 function change(voice,options,first=false){
  if(!voices.has(voice))return false;if(!available()){hush();return false;}const time=ctx.currentTime;
  if(validPosition(options.position)){
   const p=options.position,x=coordinate(p,0),y=coordinate(p,1),z=coordinate(p,2);
   if(first||x!==voice.x||y!==voice.y||z!==voice.z){voice.x=x;voice.y=y;voice.z=z;if(voice.panner.positionX){for(const [key,value]of [['positionX',x],['positionY',y],['positionZ',z]]){if(first)voice.panner[key].setValueAtTime(value,time);else voice.panner[key].setTargetAtTime(value,time,.03);}}else voice.panner.setPosition(x,y,z);}
  }
  if(Number.isFinite(options.gain)){const value=clamp(options.gain,0,1.5);if(first||value!==voice.gain){voice.gain=value;if(first)voice.level.gain.setValueAtTime(LEVEL[voice.kind]*value,time);else voice.level.gain.setTargetAtTime(LEVEL[voice.kind]*value,time,.035);}}
  if(Number.isFinite(options.cutoff)){const value=clamp(options.cutoff,160,Math.min(9000,ctx.sampleRate*.45));if(first||Math.abs(value-voice.cutoff)>1){voice.cutoff=value;if(first)voice.filter.frequency.setValueAtTime(value,time);else voice.filter.frequency.setTargetAtTime(value,time,.04);}}
  return true;
 }
 return {
  play(kind,position,options={}){
   if(!KINDS.includes(kind)||!validPosition(position))return silent;if(!available()){hush();return silent;}prune();
   if(voices.size>=6){let quiet=null;if(kind!=='strain')for(const voice of voices)if(voice.kind==='strain'){quiet=voice;break;}if(quiet)end(quiet);else return silent;}
   const variant=played[kind]%3,key=kind+':'+variant;let buffer=cache.get(key);
   if(!buffer){const pcm=buildClassicBarrierPCM(kind,variant);buffer=ctx.createBuffer(1,pcm.samples.length,pcm.sampleRate);buffer.getChannelData(0).set(pcm.samples);cache.set(key,buffer);}
   const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),level=ctx.createGain(),panner=ctx.createPanner(),delay=ctx.createDelay(.1),echo=ctx.createGain();source.buffer=buffer;filter.type='lowpass';filter.Q.value=.55;
   panner.panningModel='HRTF';panner.distanceModel='inverse';panner.refDistance=3;panner.maxDistance=30;panner.rolloffFactor=1.2;panner.coneInnerAngle=panner.coneOuterAngle=360;
   delay.delayTime.value=.031+variant*.007;echo.gain.value=.065;
   source.connect(filter).connect(level).connect(panner).connect(output);level.connect(delay).connect(echo).connect(panner);
   const duration=buffer.duration??buffer.length/buffer.sampleRate,voice={kind,source,filter,level,panner,nodes:[source,filter,level,panner,delay,echo],ends:ctx.currentTime+duration+.02,x:0,y:0,z:0,gain:1,cutoff:4600};voices.add(voice);
   change(voice,{position,gain:Number.isFinite(options.gain)?options.gain:1,cutoff:Number.isFinite(options.cutoff)?options.cutoff:4600},true);output.gain.setTargetAtTime(1,ctx.currentTime,.015);
   source.onended=()=>end(voice,false);source.start(ctx.currentTime);source.stop(voice.ends);played[kind]++;
   return Object.freeze({duration,get active(){return voices.has(voice)&&available()&&ctx.currentTime<voice.ends;},update(state={}){return change(voice,state);},stop(){end(voice);}});
  },
  update(dt,state={}){if(disposed)return;paused=!!state.paused;if(!available()){hush();return;}prune();},
  pause(){paused=true;hush();},
  reset(){if(disposed)return;hush();paused=false;for(const kind of KINDS)played[kind]=0;},
  dispose(){if(disposed)return;hush();disposed=paused=true;cache.clear();output?.disconnect();},
  get stats(){return Object.freeze({active:voices.size,played:Object.freeze({...played})});},
 };
}
