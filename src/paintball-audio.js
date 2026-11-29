export function createTrainingAudio({createContext=()=>new AudioContext({latencyHint:'interactive'})}={}){
  let ctx,bus,muted=false,held=false,disposed=false;
  const voices=new Set(),buffers=new Map(),VOICE_LIMIT=32;
  const audible=()=>!disposed&&!held&&!muted&&ctx?.state==='running';
  function clean(voice,stop=false){
    if(!voices.delete(voice))return;voice.source.onended=null;
    if(stop)try{voice.source.stop(ctx.currentTime);}catch{/* A naturally ended source needs only disconnection. */}
    for(const node of voice.nodes)node.disconnect();
  }
  function clear(){for(const voice of [...voices])clean(voice,true);}
  function schedule(source,nodes,start,length,group='effects'){
    while(voices.size>=VOICE_LIMIT)clean(voices.values().next().value,true);
    const voice={source,nodes,group};voices.add(voice);source.onended=()=>clean(voice);source.start(start);source.stop(start+length);
  }
  const api={
    resume(){
      if(disposed)return false;held=false;
      if(!ctx)try{ctx=createContext();bus=ctx.createGain();bus.gain.value=muted?0:.55;bus.connect(ctx.destination);}catch{return false;}
      ctx.resume()?.catch?.(()=>{});return true;
    },
    pause(){held=true;clear();},
    reset(){clear();},
    mute(){muted=!muted;if(muted)clear();if(bus)bus.gain.setTargetAtTime(muted?0:.55,ctx.currentTime,.03);return muted;},
    dispose(){if(disposed)return;held=disposed=true;clear();buffers.clear();bus?.disconnect();ctx?.close?.()?.catch?.(()=>{});},
    get activeVoices(){return voices.size;},
  };
  function tone(freq,length,gain,type='sine',slide=.7,delay=0,group='effects'){if(!audible())return;const t=ctx.currentTime+delay,o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(freq*slide,t+length);g.gain.setValueAtTime(gain,t);g.gain.exponentialRampToValueAtTime(.0001,t+length);o.connect(g).connect(bus);schedule(o,[o,g],t,length,group);}
  function noise(length,gain,cut,delay=0,group='effects',texture='decay'){
    if(!audible())return;
    const key=length+':'+texture;let b=buffers.get(key);
    if(!b){
      b=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*length),ctx.sampleRate);const d=b.getChannelData(0);
      for(let i=0;i<d.length;i++){
        const x=i/d.length;
        const envelope=texture==='scrape'?Math.pow(Math.sin(Math.PI*x),.65)*(.48+.52*Math.sin(x*89)**2):texture==='rattle'?Math.exp(-((x*12+Math.sin(x*8)*.22)%1)*11)*(.9-.55*x):Math.exp(-x*7);
        d[i]=(Math.random()*2-1)*envelope;
      }
      buffers.set(key,b);
    }
    const s=ctx.createBufferSource(),g=ctx.createGain(),f=ctx.createBiquadFilter();s.buffer=b;g.gain.value=gain;f.type='lowpass';f.frequency.value=cut;s.connect(f).connect(g).connect(bus);schedule(s,[s,f,g],ctx.currentTime+delay,length,group);
  }
  const platform=value=>({carbine:'rifle','compact-smg':'compact','pump-shotgun':'shotgun',paintball:'marker'}[value]??value??'pistol');
  api.pop=(stage=0,distance=0,{kind,ammunition}={})=>{
    const gain=1/(1+Math.max(0,Number(distance)||0)*.16),index=Math.max(0,Math.min(7,Number(stage)||0)),type=platform(kind);
    if(ammunition==='bb'||ammunition==='airsoft'){
      const heavy=['shotgun','pump','sniper'].includes(type);noise(.07,(heavy?.18:.13)*gain,heavy?3300:4100);tone(heavy?170:245,.045,.10*gain,'triangle',.48);noise(.027,.045*gain,2100,.018);
    }else{noise(.12,.17*gain,2600+index*130);tone(180-index*9,.075,.18*gain,'sine',.35);}
  };
  api.splat=(distance=0,mask=false)=>{const gain=1/(1+distance*.3);noise(.075,(mask?.22:.16)*gain,950+Math.random()*500);noise(.025,.10*gain,3400);tone(115+Math.random()*50,.055,.10*gain,'sine',.38);};
  api.wipe=()=>{noise(.3,.055,1550);noise(.2,.035,950,.190);};
  api.gunshot=(kind='pistol')=>{
    const type=platform(typeof kind==='object'?kind?.kind:kind);
    if(type==='shotgun'||type==='pump'){noise(.20,.39,4300);tone(88,.18,.32,'triangle',.30);noise(.28,.085,1050,.045);}
    else if(type==='marksman'||type==='sniper'){noise(.18,.41,6400);tone(108,.16,.31,'triangle',.30);noise(.31,.075,1550,.055);}
    else if(['rifle','burst','compact'].includes(type)){noise(type==='compact'?.11:.13,.34,type==='compact'?5400:6300);tone(type==='compact'?165:145,.095,.24,'triangle',.28);noise(.19,.065,1700,.04);}
    else{noise(.16,.34,5100);tone(125,.13,.28,'triangle',.35);noise(.22,.06,1400,.065);}
  };
  /** Handling supplies crossed physical milestones. These are short receiver,
   * brass, spring and cloth sounds at this audio-clock instant; no wall-clock
   * timers or complete reload sound can continue after a cancelled animation. */
  api.mechanism=(cue,{kind='pistol',ammunition='bb'}={})=>{
    const name=typeof cue==='string'?cue:cue?.kind;
    if(name==='reload-cancel'){for(const voice of [...voices])if(voice.group==='mechanism')clean(voice,true);return true;}
    if(!audible())return false;
    const type=platform(kind),plastic=type==='marker'||ammunition==='paint',weight=plastic?.82:['shotgun','pump','sniper','marksman'].includes(type)?1.08:1;
    const n=(length,gain,cut,delay=0,texture='decay')=>noise(length,gain*weight,cut*(plastic?.67:1),delay,'mechanism',texture);
    const t=(freq,length,gain,slide=.58,delay=0)=>tone(freq,length,gain*weight,'triangle',slide,delay,'mechanism');
    switch(name){
      case 'reload-start':n(.075,.025,1150,0,'scrape');break;
      case 'mag-release':n(.018,.035,4600);t(900,.014,.014,.72);break;
      case 'mag-out':n(.085,.045,2800,0,'scrape');n(.015,.029,4400,.015);break;
      case 'mag-seat':n(.075,.078,2300);t(210,.055,.055,.40);n(.018,.055,6200,.012);break;
      case 'charge':n(.07,.065,4300,0,'scrape');n(.018,.06,6300,.045);t(320,.03,.035,.48,.04);break;
      case 'shell-seat':n(.035,.038,3400);t(720,.019,.018,.72);n(.013,.024,5400,.019);break;
      case 'pump-back':n(.11,.077,2600,0,'scrape');t(155,.065,.045,.63);n(.018,.04,4900,.058);break;
      case 'pump-forward':n(.07,.09,3700);t(215,.045,.065,.44);n(.013,.055,6500,.022);break;
      case 'bolt-open':n(.026,.047,4900);t(610,.022,.025,.54);break;
      case 'bolt-back':n(.09,.065,3100,0,'scrape');t(175,.045,.03,.65);break;
      case 'bolt-close':n(.045,.08,4400);t(245,.037,.05,.46);n(.012,.035,7200,.018);break;
      case 'loader-open':n(.025,.045,2300);t(340,.018,.022,.65);break;
      case 'pour':n(.36,.082,2400,0,'rattle');n(.32,.013,950,0,'scrape');break;
      case 'loader-close':n(.038,.065,1900);t(225,.025,.035,.50);break;
      case 'cylinder-open':n(.025,.042,4600);t(720,.022,.025,.65);break;
      case 'eject':n(.16,.055,5600,0,'rattle');n(.026,.04,2800);break;
      case 'cylinder-load':n(.075,.055,4600,0,'rattle');t(380,.026,.025,.65);break;
      case 'cylinder-close':n(.045,.068,4300);t(285,.035,.04,.43);break;
      case 'ready':n(.018,.017,1500);break;
      default:return false; // Shot audio is emitted once by the actual fire event.
    }
    return true;
  };
  api.growl=()=>{noise(.45,.08,550);tone(74,.5,.045,'sawtooth',.62);};
  api.step=()=>noise(.065,.035,1100);
  api.hit=()=>{noise(.06,.1,1400);tone(920,.045,.055,'sine',1.15);};
  api.tag=()=>{tone(650,.045,.055,'sine',1);tone(650,.045,.04,'sine',1,.095);};
  api.reload=()=>{noise(.10,.055,4300);noise(.08,.045,1900,.210);};
  api.ready=()=>tone(1200,.08,.07,'sine',1);
  api.out=()=>tone(240,.3,.1,'triangle',.65);
  return api;
}
