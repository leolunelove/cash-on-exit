import {GAME_NAME} from './brand.js';
import * as THREE from 'three';
import { createLens } from './lens.js';
import { createRig } from './rig.js';
import { SET, save } from './settings.js';
import { PaintballMatch, visible, clamp } from './paintball-rules.js';
import { createArenaWorld } from './arena-world.js';
import {getTrainingMode,getDifficulty,SUPPORT_CHOICES} from './training-modes.js';
import {trainingArenaRoute} from './training-navigation.js';
import {hipWeaponPosition,alignWeaponSights,trainingWeaponSights} from './weapon-framing.js';
import {loadCareer,saveCareer,recordRun,rankFor,nextAssignment,ASSIGNMENTS,assignmentURL} from './career.js';
import {getLayout,LAYOUTS,layoutPreview} from './arena-layouts.js';
import {KillHouseMatch} from './killhouse-rules.js';
import {preloadHumanCharacters} from './human-characters.js';
import {createHumanTrainee} from './human-trainee.js';
import {createSpecimenModels,updateSpecimen} from './killhouse-models.js';
import { makeMarker, makeAirsoft } from './paintball-models.js';
import { createTrainingAudio } from './paintball-audio.js';
import {createVisorWipe} from './visor-wipe.js';
import './paintball.css';
import {mountCameraInterface} from './bodycam-ui.js';
import {preloadWeaponLibrary} from './weapon-library.js';
import {preloadWeaponHands,createWeaponHands} from './weapon-hands.js';
import {createWeaponHandling} from './weapon-handling.js';
import {createWeaponEnvironment} from './weapon-environment.js';
import {warm} from './warm.js';
import {createWeaponFlash} from './weapon-flash.js';

const params=new URLSearchParams(location.search),mode=getTrainingMode(params.get('mode')),layout=getLayout(params.get('map')),WEAPONS=mode.weapons,qa=import.meta.env.DEV&&params.has('qa');
const difficulty=getDifficulty(params.get('difficulty'));
let career=loadCareer(),debrief=null,runId='',supportPanelKey='';
const assignment=ASSIGNMENTS.find(a=>a.id===params.get('assignment')&&a.id===nextAssignment(career)?.id&&a.mode===mode.id&&a.map===layout.id&&['recruit','regular','veteran'].indexOf(difficulty.id)>=['recruit','regular','veteran'].indexOf(a.difficulty));
document.title=GAME_NAME+' — '+mode.name;
document.body.className='training';
for(const child of [...document.body.children])if(!['view','boot'].includes(child.id)&&child.tagName!=='SCRIPT')child.remove();
const canvas=document.getElementById('view');canvas.setAttribute('aria-label',mode.name+' arena');canvas.tabIndex=0;
document.getElementById('boot-text').textContent=GAME_NAME+' / FIELD CAM\n\n'+mode.label+'\nARENA ........... '+layout.name.toUpperCase()+'\nPROTOCOL ........ '+(mode.live?'LIVE CONTAINMENT':'TRAINING AMMUNITION');

const renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
renderer.outputColorSpace=THREE.LinearSRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));renderer.setSize(innerWidth,innerHeight,false);
const world=await createArenaWorld(renderer,layout,{paint:mode.paint,live:mode.live}),scene=world.scene;
const weaponEnvironment=createWeaponEnvironment(renderer,scene,[layout.spawns[0][0],1.5,layout.spawns[0][1]]);
await Promise.all([preloadWeaponLibrary(),preloadWeaponHands()]);
const camera=new THREE.PerspectiveCamera(85,innerWidth/innerHeight,.045,230);scene.add(camera);
const lens=createLens(renderer,{supersample:1.12,halfAngle:53,sourceHalfAngle:63});lens.set({supersample:1.12,samples:2});lens.later=true;lens.key=.22;
camera.userData.bodycamLens=lens;
lens.maxExposure=2.2;
lens.uniforms.grade.uSat.value=.56;lens.uniforms.grade.uNoise.value=.035;lens.uniforms.grade.uGlow.value=.13;lens.uniforms.grade.uBlack.value=.012;lens.uniforms.grade.uSharp.value=.48;
lens.uniforms.grade.uCircle.value=0;lens.uniforms.grade.uVignette.value=.24;
lens.uniforms.lens.uFringe.value=.0035;lens.uniforms.lens.uSmear.value=.003;
const rig=createRig(camera,world.solid,{start:[layout.spawns[0][0],0,layout.spawns[0][1]],yaw:THREE.MathUtils.radToDeg(Math.atan2(...layout.spawns[0])),walkSpeed:3.0,sprintSpeed:5.3});rig.height=1.58;rig.motion=.35;
const torch=world.attachTorch(camera);torch.visible=!!mode.live;
const audio=createTrainingAudio();rig.footfall=()=>audio.step();
let aim=0,aimHeld=false,trigger=false,freeAim=false,wasLocked=false,recoil=0,swap=0,hitUntil=0,bannerUntil=0,lastHud=0,accumulator=0,time=0,last=performance.now(),frameCount=0,lastCount=3,slowFrames=0,taggedBy='',panelPage='lobby',feed=[];
const ui=document.createElement('div');ui.id='pb-ui';
ui.innerHTML=`
  <div class="pb-stamp"><b>${GAME_NAME} / ${mode.field}</b><span class="pb-rec"></span><em>${mode.live?'CONTAINMENT':'TRAINING'}</em> <span id="pb-clock">00:00</span></div>
  <div class="pb-topright"><span class="pb-mode-title">${mode.name}</span><span id="pb-place">${layout.name.toUpperCase()}</span></div>
  <div id="pb-objective" aria-label="Current objective"></div><section id="pb-support" aria-label="Rearm support" hidden></section><div id="pb-feed" aria-label="Recent field events"></div><div id="pb-names"></div><div id="pb-paint"></div><div id="pb-scope"></div>
  <div id="pb-cross" class="pb-hidden"></div><div id="pb-banner"></div>
  <section class="pb-health pb-hidden" id="pb-health" aria-label="Health"><label>${mode.live?'VITAL SIGNS':'VEST TELEMETRY'}</label><div id="pb-vitals"><span class="pb-vital-value">100<small>%</small></span><span class="pb-vital-status">NOMINAL</span></div><div class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></div><small>WASD MOVE · SHIFT SPRINT · TAB REPORT</small></section>
  <section class="pb-weapon pb-hidden" id="pb-weapon" aria-label="Issued weapon"><div class="kind" id="pb-stage"></div><h2 id="pb-marker"></h2><div class="rounds" id="pb-ammo"></div><div class="pb-ladder" id="pb-ladder"></div><div class="next" id="pb-next"></div></section>
  <div id="pb-wipe-hint" class="pb-hidden"></div>
  <div id="pb-free">HOLD RIGHT MOUSE TO LOOK · LEFT / RIGHT KEYS TURN</div>
  <div id="pb-respawn" hidden></div>
  <section id="pb-board" aria-labelledby="pb-board-title" hidden></section>
  <section id="pb-panel" aria-labelledby="pb-panel-title"><div class="pb-panel-content"></div></section>`;
document.body.append(ui);
mountCameraInterface();
const $=id=>document.getElementById(id),panel=$('pb-panel'),content=panel.firstElementChild;
const holder=new THREE.Group();camera.add(holder);
const hipFrame=new THREE.Vector3(),weaponMotion=new THREE.Quaternion(),weaponEuler=new THREE.Euler();
const sightFrames=[];
const visor=mode.paint?createVisorWipe(camera,$('pb-paint')):null;
const equipment=(w,hands=false)=>mode.paint?makeMarker(w,'#4e5849',{hands}):makeAirsoft(w,{hands});
const weaponEntries=WEAPONS.map(w=>{
 const group=new THREE.Group(),visual=equipment(w,false);group.add(visual);
 const arms=createWeaponHands();group.add(arms.root);
 const handling=createWeaponHandling({kind:mode.paint?'marker':w.kind,weapon:w,ammunition:mode.paint?'paint':mode.live?'live':'airsoft',root:visual});
 group.traverse(o=>{if(o.isMesh){o.castShadow=false;o.frustumCulled=false;}});
 const position=new THREE.Vector3(),rotation=new THREE.Quaternion();alignWeaponSights(visual.userData.weaponRig?.sights??trainingWeaponSights(w),['pistol','revolver'].includes(w.kind)?.34:.50,position,rotation);sightFrames.push({position,rotation});
 const flash=createWeaponFlash(visual,visual.userData.weaponRig?.muzzle??new THREE.Vector3(0,.03,-w.length));
 group.visible=false;holder.add(group);return{group,visual,arms,handling,flash};
});
const markers=weaponEntries.map(entry=>entry.group);markers[0].visible=true;
const botModels=[],labels=[];
const match=mode.live?new KillHouseMatch({event:onEvent,layout:layout.id,difficulty:difficulty.id}):new PaintballMatch({event:onEvent,mode:mode.id,layout:layout.id,difficulty:difficulty.id});
await preloadHumanCharacters();
if(mode.live)botModels.push(...await createSpecimenModels(scene,match.actors.slice(1)));
match.actors.slice(1).forEach(actor=>{
  if(!mode.live){const model=createHumanTrainee(actor,WEAPONS[0],world.splatMap,{paint:mode.paint});scene.add(model.root);botModels.push(model);}
  const label=document.createElement('div');label.className='pb-name';label.style.color='#bdc5c9';label.textContent=actor.name;label.hidden=true;$('pb-names').append(label);labels.push(label);
});
const pellet=new THREE.InstancedMesh(new THREE.SphereGeometry(mode.paint?.030:.012,6,4),new THREE.MeshBasicMaterial({color:'#ffffff'}),256);pellet.instanceMatrix.setUsage(THREE.DynamicDrawUsage);pellet.frustumCulled=false;scene.add(pellet);
const ballMatrix=new THREE.Object3D(),colour=new THREE.Color(),look=new THREE.Vector3(),direction=new THREE.Vector3();
let shotSerial=0;
await warm(renderer,scene,camera);

function banner(title,sub='',seconds=1.7){$('pb-banner').innerHTML=`${title}<small>${sub}</small>`;bannerUntil=time+seconds;$('pb-banner').classList.add('show');}
function onEvent(e){
  if(e.type==='splat'){world.splat(e.point,e.normal,mode.paint?e.colour:'#45483c',mode.paint?.28+Math.random()*.12:.025);if(mode.paint)audio.splat(Math.hypot(e.point.x-rig.pos.x,e.point.z-rig.pos.z));return;}
  if(e.type==='wave'){world.release(true);banner('RELEASE '+String(e.wave).padStart(2,'0'),e.pending+' SPECIMENS AUTHORIZED',2.3);audio.out();return;}
  if(e.type==='wave-clear'){world.release(false);banner('RELEASE CONTAINED','J / RECOVER · K / ARMOR · L / FAST RELOAD',3);return;}
  if(e.type==='support'){banner('SUPPORT ISSUED',e.label);audio.ready();return;}
  if(e.type==='melee'){audio.out();rig.kickVel-=.5;return;}
  const isPlayer=e.actor?.id===0;
  if(e.type==='fire'){
    if(isPlayer){weaponEntries[match.player.stage].handling.shot({serial:++shotSerial,empty:match.player.ammo===0,confirmed:true,reloadPlan:match.player.reloadPlan});recoil=mode.paint?.18:mode.live?.5:.2;rig.kickVel-=mode.live?.45:mode.paint?.07:.12;if(mode.live)audio.gunshot(WEAPONS[match.player.stage].kind);else audio.pop(match.player.stage,0,{kind:WEAPONS[match.player.stage].kind,ammunition:mode.paint?'paint':'airsoft'});}
    else {const distance=Math.hypot(e.actor.x-rig.pos.x,e.actor.z-rig.pos.z);if(distance<30)audio.pop(e.actor.stage,distance,{kind:WEAPONS[e.actor.stage].kind,ammunition:mode.paint?'paint':'airsoft'});}
  }
  // Mechanical reload cues follow the visible magazine, shell or loader below.
  if(e.type==='hit'){
    if(e.owner.id===0){audio.hit();hitUntil=time+.16;$('pb-cross').className='hit';}
    if(isPlayer){
      if(mode.paint){
        audio.splat(0,true);
        const splat=document.createElement('div');splat.className='pb-lens-paint';
        const texture=world.paintEffects.textures[Math.floor(Math.random()*6)];
        splat.style.setProperty('--paint',e.owner.colour);splat.style.setProperty('--paint-mask',`url("${texture.image.toDataURL()}")`);
        splat.style.setProperty('--splash-turn',`${Math.random()*22-11}deg`);
        splat.style.left=(Math.random()<.5?-8:65)+'%';splat.style.top=(Math.random()*55)+'%';
        splat.style.width=(210+Math.random()*110)+'px';
        for(let i=0;i<3;i++){const drip=document.createElement('b');drip.style.left=(42+Math.random()*15)+'%';drip.style.setProperty('--run',`${30+Math.random()*70}px`);drip.style.animationDelay=(i*.12)+'s';splat.append(drip);}
        $('pb-paint').append(splat);while($('pb-paint').children.length>4)$('pb-paint').firstElementChild.remove();
      }else{
        const splat=document.createElement('i');splat.className='training-hit';splat.style.setProperty('--paint',mode.live?'#80452e':'#b8b9a7');splat.style.left=(Math.random()<.5?-4:76)+'%';splat.style.top=(10+Math.random()*65)+'%';$('pb-paint').append(splat);setTimeout(()=>splat.remove(),500);
      }
      rig.kickVel-=.5;
    } else if(mode.paint){
      const model=botModels[e.actor.id-1],point=e.point??{x:e.actor.x,y:1.2,z:e.actor.z};
      const normal=new THREE.Vector3(e.owner.x-e.actor.x,.12,e.owner.z-e.actor.z).normalize();
      if(model)world.paintEffects.project(point,normal,e.owner.colour,{root:model.body,size:e.head?.24:.31});
      audio.splat(Math.hypot(point.x-rig.pos.x,point.z-rig.pos.z));
    }
  }
  if(e.type==='tag'){
    feed.unshift({text:`${e.owner.name} <span style="opacity:.55">${mode.live?'NEUTRALIZED':'ELIMINATED'}</span> ${e.actor.name}`,until:time+4,you:e.owner.id===0});feed=feed.slice(0,3);
    if(e.owner.id===0){audio.tag();hitUntil=time+.4;$('pb-cross').className='tag';}
    if(isPlayer){audio.out();taggedBy=e.owner.name;trigger=aimHeld=false;}
  }
  if(e.type==='advance'){
    if(isPlayer){for(const entry of weaponEntries){entry.handling.reset();entry.arms.reset();}audio.mechanism?.('reload-cancel');markers.forEach((m,i)=>m.visible=i===e.actor.stage);swap=.48;banner(mode.live?'WEAPON SELECTED':'PLATFORM ADVANCED',`${e.actor.stage+1} / ${WEAPONS.length} · ${WEAPONS[e.actor.stage].name.toUpperCase()}`);}
  }
  if(e.type==='spawn'){
    if(isPlayer){
      for(const entry of weaponEntries){entry.handling.reset();entry.arms.reset();}
      rig.pos.set(e.actor.x,0,e.actor.z);rig.vel.set(0,0,0);rig.vy=0;rig.yaw=rig.camYaw=e.actor.yaw;rig.pitch=rig.camPitch=0;rig.yawVel=rig.pitchVel=0;trigger=aimHeld=false;visor?.reset();$('pb-paint').replaceChildren();
    } else {const model=botModels[e.actor.id-1];if(model){model.hitPaint.visible=false;world.paintEffects?.clearBody(model.body);}}
  }
  if(e.type==='finish'){
    fileReport();
    trigger=aimHeld=false;rig.keys.clear();document.exitPointerLock?.();audio.tag();showPanel('finished');
  }
}

function fileReport(){
  if(debrief||!runId)return;
  const stats=match.stats, result={id:runId,mode:mode.id,map:layout.id,difficulty:difficulty.id,assignment:assignment?.id,won:mode.live?match.outcome==='secured':match.winner?.id===0,tags:match.player.tags,deaths:match.player.outs,shots:stats.shots,hits:stats.hits,headHits:stats.headHits,bestStreak:stats.bestStreak,waves:stats.wavesCleared,seconds:Math.max(0,match.clock-3)};
  if(qa){debrief=recordRun(career,result);debrief.saved=false;return;}
  // A report filed in another tab may have advanced the personnel record.
  // Retain the in-memory record if browser storage has become unavailable.
  const stored=loadCareer();if(stored.xp>=career.xp)career=stored;
  debrief=recordRun(career,result);career=debrief.profile;debrief.saved=saveCareer(undefined,career);
}
function reportMarkup(){
  if(!debrief)return '';
  const run=debrief.profile.runs[0],rank=rankFor(debrief.profile.xp),next=nextAssignment(debrief.profile);
  return `<section class="pb-debrief" aria-label="Filed exercise statistics"><div><span>EXPERIENCE EARNED</span><strong>+${debrief.earned} <small class="pb-stat-unit">XP</small></strong><small>${rank.name.toUpperCase()} / ${debrief.profile.xp} XP</small></div><div><span>ACCURACY</span><strong>${run.accuracy}<small class="pb-stat-unit">%</small></strong><small>${run.hits} HITS / ${run.shots} ROUNDS</small></div><div><span>BEST STREAK</span><strong>${run.bestStreak}</strong><small>${run.deaths} REDEPLOYMENTS</small></div></section>${debrief.assignment?`<p class="pb-award">ASSIGNMENT FILED / ${debrief.assignment.title.toUpperCase()} / +${debrief.assignment.reward} XP INCLUDED</p>`:''}${debrief.medals.length?`<p class="pb-award">COMMENDATION / ${debrief.medals.join(' · ')}</p>`:''}${!debrief.saved?'<p class="pb-save-note">Report saved for this session only.</p>':''}${debrief.assignment&&next?`<a class="pb-next-assignment" href="${assignmentURL(next)}">NEXT ASSIGNMENT / ${next.title.toUpperCase()} →</a>`:''}`;
}

function showPanel(page){
  panelPage=page;panel.hidden=false;panel.scrollTop=0;panel.dataset.page=page;$('pb-board').hidden=true;
  const eyebrow=`<div class="pb-eyebrow"><span class="pb-brand">${GAME_NAME}</span><span class="pb-eyebrow-sub">TRAINING FACILITIES<small>FIELD ${mode.field} / PRIVATE HIRE</small></span></div>`;
  const backAction=match.state==='paused'?'back-pause':'back-lobby';
  const backLabel=match.state==='paused'?'BACK TO PAUSE':'BACK TO BRIEF';
  const nav=`<nav class="pb-mode-links" aria-label="Return"><a href="?safehouse&station=training">RETURN TO SAFEHOUSE</a></nav>`;
  const modeCue=`<div class="pb-lobby-meta"><span class="pb-mode-active">${mode.name.toUpperCase()}</span><span>${difficulty.name.toUpperCase()}</span></div>`;
  if(page==='controls'){
    content.innerHTML=eyebrow+`<h1 id="pb-panel-title">FIELD<br>CONTROLS</h1><dl class="pb-controls"><dt>MOVE / SPRINT</dt><dd>WASD / Shift</dd><dt>LOOK / ${mode.paint?'FOCUS':'AIM'}</dt><dd>Mouse / Right mouse</dd><dt>FIRE / RELOAD</dt><dd>Left mouse / R</dd><dt>HOP / LEAN</dt><dd>Space / Z · C</dd><dt>TORCH</dt><dd>F</dd>${mode.paint?'<dt>WIPE VISOR</dt><dd>V</dd>':''}${mode.live?'<dt>WEAPON SELECT</dt><dd>1–8</dd><dt>REARM SUPPORT</dt><dd>J / K / L</dd>':''}<dt>REPORT / PAUSE</dt><dd>Tab / Esc or P</dd><dt>MUTE</dt><dd>M</dd></dl><div class="pb-sensitivity"><label for="pb-sens">MOUSE SENSITIVITY</label><input id="pb-sens" type="range" min=".4" max="2" step=".1" value="${SET.look}" aria-describedby="pb-sens-value"><span id="pb-sens-value">${SET.look.toFixed(1)}</span></div><div class="pb-actions"><button class="primary" data-action="${backAction}">${backLabel}</button></div><div class="pb-panel-foot">${mode.paint?'Right mouse provides a slight focus. Press V to wipe paint from your visor.':'Right mouse aligns the sights. Scoped platforms use their optic.'}<br>If mouse capture is unavailable, right-drag looks. Left/right turn; Page Up/Down look vertically; Home levels the view.</div>`;
    $('pb-sens').oninput=e=>{SET.look=Number(e.target.value);$('pb-sens-value').textContent=SET.look.toFixed(1);save();};
  }else if(page==='maps'){
    content.innerHTML=eyebrow+`<h1 id="pb-panel-title">CHOOSE<br>YOUR GROUND.</h1><p class="pb-description">${assignment?'Keep the assessment arena to retain its reward. Other arenas start free practice.':'Four enclosed spaces. The same exercise, a different set of corners.'}</p><div class="pb-maps" role="group" aria-label="Training arena">${Object.values(LAYOUTS).map((m,i)=>`<button data-map="${m.id}" aria-pressed="${m.id===layout.id}" class="${m.id===layout.id?'selected':''}">${layoutPreview(m)}<div><small class="pb-map-code">0${i+1} / ${trainingArenaRoute(mode.id,m.id,difficulty.id,assignment).freePractice?'FREE PRACTICE':m.id===layout.id?'CURRENT ARENA':'AVAILABLE'}</small><strong>${m.name.toUpperCase()}</strong><span>${m.description}</span></div></button>`).join('')}</div><div class="pb-actions"><button data-action="${backAction}">${backLabel}</button></div>`;
  }else if(page==='ladder'){
    content.innerHTML=eyebrow+`<h1 id="pb-panel-title">${mode.ladder?'WEAPON<br>ROTATION':'ISSUED<br>EQUIPMENT'}</h1><div class="pb-marker-list">${WEAPONS.map((w,i)=>`<div><span class="pb-platform-number">${String(i+1).padStart(2,'0')}</span><strong>${w.name}</strong><span class="pb-platform-detail">${w.burst?'3-ROUND BURST':w.pellets?'SPREAD LOAD':w.auto?'AUTOMATIC':'SINGLE FIRE'} / ${w.ammo} ROUNDS</span></div>`).join('')}</div><p class="pb-description">${mode.ladder?'One confirmed elimination advances the platform. Complete the rotation. Progression is retained on redeployment.':mode.live?'All issued weapons are available. Use 1–8 to change weapon. Contain ten escalating releases. No redeployment.':'The issued marker remains fixed throughout the drill. First to twelve confirmed eliminations completes the assessment. Right mouse provides focus only.'}</p><div class="pb-actions"><button class="primary" data-action="${backAction}">${backLabel}</button></div>`;
  }else if(page==='pause'){
    content.innerHTML=eyebrow+modeCue+`<h1 id="pb-panel-title">HOLD<br>POSITION.</h1><p class="pb-description">Your exercise is paused. ${layout.name} is on standby.</p><div class="pb-actions"><button class="primary" data-action="resume">RESUME EXERCISE</button><button data-action="restart">RESTART EXERCISE</button><button data-action="maps">CHANGE ARENA</button><button data-action="controls">CONTROLS</button></div>${nav}`;
  }else if(page==='finished'){
    const secured=mode.live?match.outcome==='secured':match.winner?.id===0;
    content.innerHTML=eyebrow+`<div class="pb-lobby-meta"><span class="pb-mode-active">${mode.name.toUpperCase()}</span><span>${secured?'STANDARD MET':'REPORT FILED'}</span></div><h1 id="pb-panel-title">${mode.live?(secured?'CONTAINMENT<br>SECURED.':'CONTAINMENT<br>LOST.'):(secured?'QUALIFICATION<br>COMPLETE.':'ASSESSMENT<br>COMPLETE.')}</h1><p class="pb-description">${mode.live?(secured?'All ten releases contained. Stand down.':'Operator signal lost. The arena has been sealed.'):(secured?'Required standard met. Your record has been updated.':`${match.winner.name} completed the assessment first. Your record has been logged.`)}</p><div class="pb-result-summary"><div><span>${mode.live?'RELEASE / ELIMINATIONS':'CONFIRMED ELIMINATIONS'}</span><strong>${mode.live?match.wave+' / '+match.player.tags:match.player.tags+' / '+mode.goal}</strong></div><div><span>TIME ON FIELD</span><strong>${formatTime(Math.max(0,match.clock-3))}</strong></div></div>${reportMarkup()}<div class="pb-actions"><a class="primary" href="?safehouse&station=training">RETURN TO SAFEHOUSE</a><button data-action="restart">REPEAT EXERCISE</button><button data-action="results">FIELD REPORT</button><button data-action="maps">CHANGE ARENA</button></div>`;
  }else{
    content.innerHTML=eyebrow+modeCue+`<h1 id="pb-panel-title">${mode.title}</h1><p class="pb-description">${assignment?assignment.brief:mode.brief}</p><div class="pb-brief-meta"><div><span>ARENA</span><strong>${layout.name}</strong></div><div><span>OPPOSITION</span><strong>${difficulty.name}</strong></div><div><span>OBJECTIVE</span><strong>${mode.live?'10 releases':mode.ladder?'8 platforms':'12 eliminations'}</strong></div></div>${assignment?`<div class="pb-assignment-brief"><span>ASSIGNMENT / ${assignment.title.toUpperCase()}</span><strong>${assignment.target} / +${assignment.reward} XP</strong></div>`:''}<div class="pb-actions"><button class="primary" data-action="start">${mode.start}</button><button data-action="maps">CHANGE ARENA</button><button data-action="ladder">${mode.ladder?'WEAPON ROTATION':'ISSUED EQUIPMENT'}</button><button data-action="controls">CONTROLS</button></div><div class="pb-panel-foot"><strong>${mode.objective}</strong><br>${mode.ammo} / ${mode.live?'NO REDEPLOYMENT':'ISSUED PRACTICE EQUIPMENT'}</div>${nav}`;
  }
  if(page==='controls'){content.tabIndex=-1;content.focus({preventScroll:true});}else content.querySelector('button, a.primary')?.focus({preventScroll:true});
}
function lockMouse(){
  if(document.pointerLockElement===canvas)return;
  const fallback=()=>{freeAim=true;rig.freeLook=true;document.body.classList.add('free-aim');};
  try {const result=canvas.requestPointerLock?.();if(result?.catch)result.catch(fallback);if(!canvas.requestPointerLock)fallback();}catch{fallback();}
}
function wipeVisor(){
  if(!visor||match.state!=='playing'||!panel.hidden||!match.player.active||match.countdown>0||match.player.reload>0||!visor.begin())return;
  trigger=aimHeld=false;audio.wipe();
}
function start(){
  for(const entry of weaponEntries){entry.handling.reset();entry.arms.reset();}shotSerial=0;
  runId=crypto.randomUUID();debrief=null;supportPanelKey='';visor?.reset();audio.reset();audio.resume();panel.hidden=true;feed=[];lastCount=3;world.release(false);match.start();markers.forEach((m,i)=>m.visible=i===0);swap=.4;rig.keys.clear();lockMouse();canvas.focus();
}
function pause(){audio.pause();if(match.state!=='playing')return;match.state='paused';trigger=aimHeld=false;rig.keys.clear();rig.vel.set(0,0,0);showPanel('pause');if(document.pointerLockElement===canvas)document.exitPointerLock();}
function resume(){match.state='playing';panel.hidden=true;rig.keys.clear();lockMouse();canvas.focus();audio.resume();}
ui.addEventListener('click',event=>{
  const chosen=event.target.closest('[data-map]')?.dataset.map;if(chosen&&LAYOUTS[chosen]){audio.pause();location.href=trainingArenaRoute(mode.id,chosen,difficulty.id,assignment).href;return;}
  const action=event.target.closest('[data-action]')?.dataset.action;if(!action)return;
  if(action==='start'||action==='restart')start();
  if(action==='resume')resume();
  if(action==='controls'||action==='ladder'||action==='maps')showPanel(action);
  if(action==='back-lobby')showPanel('lobby');
  if(action==='back-pause')showPanel('pause');
  if(action==='results'){$('pb-board').hidden=!$('pb-board').hidden;updateBoard();}
  if(action?.startsWith('support-'))match.chooseSupport(action.slice(8));
  if(action==='close-board')$('pb-board').hidden=true;
});
document.addEventListener('pointerlockerror',()=>{freeAim=true;rig.freeLook=true;document.body.classList.add('free-aim');});
document.addEventListener('pointerlockchange',()=>{
  const locked=document.pointerLockElement===canvas;
  if(locked){freeAim=false;rig.freeLook=false;document.body.classList.remove('free-aim');}
  else if(wasLocked&&match.state==='playing')pause();
  wasLocked=locked;
});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('mousedown',e=>{
  if(match.state!=='playing'||!panel.hidden)return;audio.resume();
  if(e.button===0&&!visor?.active){trigger=true;fire(false);}
  if(e.button===2){if(!visor?.active)aimHeld=true;e.preventDefault();}
});
document.addEventListener('mouseup',e=>{if(e.button===0)trigger=false;if(e.button===2)aimHeld=false;});
document.addEventListener('mousemove',e=>{
  if(match.state!=='playing'||!match.player.active)return;
  if(document.pointerLockElement!==canvas&&!(freeAim&&(e.buttons&2)&&e.target===canvas))return;
  const sensitivity=.0021*SET.look*(aim>.5?(mode.paint?.9:WEAPONS[match.player.stage].kind==='sniper'?.38:.65):1);
  rig.yaw-=e.movementX*sensitivity;rig.pitch=clamp(rig.pitch-e.movementY*sensitivity*(SET.invert?-1:1),-1.35,1.35);
});
window.addEventListener('keydown',e=>{
  if(e.target instanceof HTMLInputElement)return;
  if(['Space','Tab','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','PageUp','PageDown','Home'].includes(e.code))e.preventDefault();
  if(e.code==='Home'&&freeAim)rig.pitch=0;
  if(e.code==='KeyM'&&!e.repeat)audio.mute();
  if(e.code==='Escape'||e.code==='KeyP'){
    if(e.repeat)return;
    if(!panel.hidden&&['controls','ladder','maps'].includes(panelPage))showPanel(match.state==='paused'?'pause':'lobby');
    else if(match.state==='paused')resume();else pause();return;
  }
  if(e.code==='Tab'){$('pb-board').hidden=false;updateBoard();return;}
  if(match.state!=='playing')return;
  if(mode.live&&!e.repeat&&['KeyJ','KeyK','KeyL'].includes(e.code)){match.chooseSupport({KeyJ:'recover',KeyK:'armor',KeyL:'haste'}[e.code]);return;}
  rig.keys.add(e.code);
  if(e.code==='KeyV'&&!e.repeat)wipeVisor();
  if(e.code==='KeyR'&&!e.repeat&&!visor?.active)match.reload();
  if(e.code==='KeyF'&&!e.repeat)torch.visible=!torch.visible;
  if(mode.live&&/^Digit[1-8]$/.test(e.code)&&!e.repeat)match.selectWeapon(Number(e.code.slice(-1))-1);
  if(e.code==='Space'&&!e.repeat&&rig.grounded&&match.player.active){rig.pos.y+=.03;rig.vy=3.5;rig.grounded=false;}
});
window.addEventListener('keyup',e=>{rig.keys.delete(e.code);if(e.code==='Tab')$('pb-board').hidden=true;});
window.addEventListener('blur',()=>pause());
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
window.addEventListener('pagehide',()=>audio.pause());

function fire(held){
  if(!match.player.active||!panel.hidden||visor?.active)return;
  camera.getWorldDirection(direction);
  match.fire(match.player,{x:camera.position.x,y:camera.position.y-.015,z:camera.position.z},{x:direction.x,y:direction.y,z:direction.z},{aim:aim>.5,held});
}
function formatTime(seconds){return `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(Math.floor(seconds%60)).padStart(2,'0')}`;}
function updateBoard(){
  if(mode.live){$('pb-board').innerHTML=`<h2 id="pb-board-title">CONTAINMENT REPORT</h2><button class="pb-close" data-action="close-board" aria-label="Close field standings">CLOSE ×</button><dl class="pb-controls"><dt>ARENA</dt><dd>${layout.name}</dd><dt>RELEASE</dt><dd>${match.wave} / 10</dd><dt>ACTIVE / QUEUED</dt><dd>${match.activeCount} / ${match.pending}</dd><dt>NEUTRALIZED</dt><dd>${match.player.tags}</dd></dl>`;return;}
  $('pb-board').innerHTML=`<h2 id="pb-board-title">FIELD REPORT</h2><button class="pb-close" data-action="close-board" aria-label="Close field standings">CLOSE ×</button><table class="pb-score-table"><thead><tr><th scope="col">OPERATOR</th><th scope="col">${mode.ladder?'PLATFORM':'OUTS'}</th><th scope="col">CONFIRMED</th></tr></thead><tbody>${match.ranking.map(a=>`<tr class="${a.id===0?'you':''}"><td>${a.name}</td><td>${mode.ladder?(a.stage+1)+' / '+WEAPONS.length:a.outs}</td><td>${a.tags}</td></tr>`).join('')}</tbody></table><small>${mode.ladder?'One confirmed elimination advances the platform.':'Fixed loadout. Twelve confirmed eliminations required.'}</small>`;
}
function updateHUD(){
  const p=match.player,w=WEAPONS[p.stage],inMatch=match.state!=='lobby';
  for(const id of ['pb-cross','pb-health','pb-weapon'])$(id).classList.toggle('pb-hidden',!inMatch||!panel.hidden);
  $('pb-objective').classList.toggle('pb-hidden',!inMatch||!panel.hidden);
  $('pb-objective').innerHTML=assignment?`<span>ASSIGNMENT / ${assignment.title.toUpperCase()}</span><b>${assignment.target}${assignment.tags?' · '+Math.min(assignment.tags,p.tags)+'/'+assignment.tags:assignment.waves?' · '+Math.min(assignment.waves,match.stats.wavesCleared)+'/'+assignment.waves:''}</b>`:`<span>${difficulty.name.toUpperCase()} / ${layout.name.toUpperCase()}</span><b>${mode.live?'HOLD CONTAINMENT':mode.ladder?'COMPLETE THE ROTATION':'CONFIRM TWELVE ELIMINATIONS'}</b>`;
  const rearm=!!mode.live&&match.intermission>0&&panel.hidden;
  $('pb-support').hidden=!rearm;
  if(rearm){const key=match.wave+':'+match.supportChoice;if(key!==supportPanelKey){supportPanelKey=key;$('pb-support').innerHTML=`<span>REARM WINDOW / SELECT ONE SUPPORT</span><div>${SUPPORT_CHOICES.map((c,i)=>`<button data-action="support-${c.id}" ${match.supportChoice?'disabled':''}><kbd>${['J','K','L'][i]}</kbd><span><b>${c.label}</b><small>${c.description}</small></span></button>`).join('')}</div><em>${match.supportChoice?'SUPPORT ISSUED / '+match.supportChoice.toUpperCase():'RESUPPLY AUTOMATIC / NEXT RELEASE IMMINENT'}</em>`;}}
  $('pb-free').classList.toggle('pb-hidden',!panel.hidden);
  $('pb-clock').textContent=formatTime(Math.max(0,match.clock-3));
  const rank=match.ranking.findIndex(a=>a.id===0)+1;
  $('pb-place').textContent=mode.live?(inMatch?`RELEASE ${match.wave} / 10 · ACTIVE ${match.activeCount}`:layout.name.toUpperCase()):inMatch?`${rank} / 6 · LEAD ${match.ranking[0].name} ${match.ranking[0].tags}/${mode.goal}`:layout.name.toUpperCase();
  $('pb-stage').textContent=mode.ladder?`PLATFORM ${p.stage+1} / ${WEAPONS.length} · ${w.short}`:w.short;$('pb-marker').textContent=w.name;
  const shellLoading=p.reload>0&&p.reloadPlan?.kind==='shell';
  $('pb-ammo').innerHTML=shellLoading?`<b>${p.ammo}</b><span class="pb-shell-loading">/ ${w.ammo}<small>${p.reloadPlan.inserted} / ${p.reloadPlan.shells} LOADED${p.ammo>0?' · FIRE TO INTERRUPT':''}</small></span>`:p.reload>0?'<span class="pb-reloading">RELOADING</span>':`<b>${p.ammo}</b><span>/ ∞<small>ROUNDS</small></span>`;
  $('pb-ladder').innerHTML=mode.ladder?WEAPONS.map((_,i)=>`<i class="${i<p.stage?'done':i===p.stage?'current':''}"></i>`).join(''):'';
  $('pb-next').textContent=mode.ladder?(p.stage<WEAPONS.length-1?`NEXT / ${WEAPONS[p.stage+1].name.toUpperCase()}`:'FINAL PLATFORM / CONFIRM ELIMINATION'):mode.live?(match.intermission>0?`REARM / NEXT RELEASE ${Math.ceil(match.intermission)}`:'1–8 WEAPON SELECT / F TORCH'):`CONFIRMED / ${p.tags} OF ${mode.goal}`;
  $('pb-vitals').innerHTML=!mode.live&&p.shield>0&&match.countdown<=0?'<span class="pb-vital-status">REDEPLOYMENT<br>WINDOW</span>':`<span class="pb-vital-value">${Math.ceil(p.hp)}<small>%</small></span><span class="pb-vital-status">${p.armor>0?'ARMOR '+Math.ceil(p.armor):p.hp>65?'NOMINAL':p.hp>30?'DEGRADED':'CRITICAL'}</span>`;
  $('pb-health').querySelectorAll('.bars i').forEach((el,i)=>{el.className=p.hp>i*25?(p.hp<=30?'on low':'on'):'';});
  feed=feed.filter(e=>e.until>time);$('pb-feed').innerHTML=feed.map(e=>`<div>${e.you?'<b>'+e.text+'</b>':e.text}</div>`).join('');
  $('pb-respawn').hidden=p.active||!panel.hidden||!!mode.live;
  if(!p.active&&!mode.live)$('pb-respawn').innerHTML=`HIT CONFIRMED<small>${taggedBy} / REDEPLOYING ${Math.ceil(p.respawn)}<br>${mode.ladder?'PLATFORM PROGRESSION RETAINED':'ISSUED LOADOUT RETAINED'}</small>`;
  if(!$('pb-board').hidden)updateBoard();
}
function simulate(dt){
  const p=match.player;
  if(match.state==='playing'){
    if(p.active&&match.countdown<=0){
      if(freeAim){if(rig.keys.has('ArrowLeft'))rig.yaw+=dt*1.9;if(rig.keys.has('ArrowRight'))rig.yaw-=dt*1.9;rig.pitch=Math.max(-1.2,Math.min(1.2,rig.pitch+dt*1.3*(Number(rig.keys.has('PageUp'))-Number(rig.keys.has('PageDown')))));}
      rig.leanInput=rig.keys.has('KeyZ')?-1:rig.keys.has('KeyC')?1:0;
      rig.speedScale=aimHeld?(mode.paint?.92:.7):1;rig.update(dt);
      p.vx=rig.vel.x;p.vz=rig.vel.z;p.x=rig.pos.x;p.z=rig.pos.z;p.y=rig.pos.y;p.yaw=rig.yaw;
      if(trigger)fire(true);
      if(!visor?.active&&p.ammo===0&&p.reload===0&&match.clock>p.fireAt+.12)match.reload();
    } else {if(!p.active)rig.keys.clear();rig.vel.set(0,0,0);rig.speedScale=0;rig.update(dt);}
    match.update(dt);
    if(match.countdown>0){const count=Math.ceil(match.countdown);if(count!==lastCount){lastCount=count;audio.ready();}banner(String(count),'FIELD EXERCISE STARTING',.3);}
    else if(lastCount>0){lastCount=0;audio.ready();banner(mode.live?'RELEASE AUTHORIZED':'EXERCISE LIVE',mode.objective,1.8);}
  } else if(match.state==='lobby')rig.update(dt);
}
function updateVisuals(dt){
  world.update?.(match.state==='playing'?dt:0,time);
  if(visor&&!match.player.active)visor.reset();
  const wipeLift=visor?.update(match.state==='playing'?dt:0,panel.hidden&&match.player.active)??0;
  $('pb-wipe-hint').classList.toggle('pb-hidden',!mode.paint||!panel.hidden||!match.player.active||(!visor?.hasPaint()&&!visor?.active));
  $('pb-wipe-hint').textContent=visor?.active?'WIPING VISOR':'V / WIPE VISOR';
  world.paintEffects?.update(match.state==='playing'?dt:0);
  const p=match.player,w=WEAPONS[p.stage];
  aim+=(aimHeld&&p.active&&p.reload===0&&panel.hidden?1-aim:-aim)*(1-Math.exp(-dt*13));
  recoil*=Math.exp(-dt*15);swap=Math.max(0,swap-dt);
  const reload=0;
  const entry=weaponEntries[p.stage],pose=entry.handling.update(dt,{reloadRemaining:p.reload,reloadDuration:p.reloadDuration??w.reload,reloadPlan:p.reloadPlan,ammo:p.ammo,capacity:w.ammo,paused:match.state!=='playing',active:p.active,aim,carry:swap>0?Math.min(1,swap):0,speed:Math.hypot(p.vx,p.vz)});
  entry.group.position.copy(pose.gun.position);entry.group.quaternion.copy(pose.gun.quaternion);entry.arms.update(pose,dt);
  entry.flash.update(mode.live&&pose.flash);
  for(const cue of pose.cues)audio.mechanism?.(cue.kind,{kind:mode.paint?'marker':w.kind,ammunition:mode.paint?'paint':mode.live?'live':'airsoft'});
  holder.visible=p.active&&panel.hidden&&match.countdown<=0;
  const sight=mode.paint?0:aim;
  lens.uniforms.lens.uHalf.value=THREE.MathUtils.degToRad(THREE.MathUtils.lerp(47,mode.paint?44:w.kind==='sniper'?19:w.kind==='marksman'?29:35,aim)*Math.min(1,camera.aspect));
  const sidearm=['pistol','revolver'].includes(w.kind);
  hipWeaponPosition(camera,mode.paint?.60:sidearm?.37:.52,hipFrame,mode.paint?.30:sidearm?.27:.14,mode.paint?-.72-.02*aim:sidearm?-.48:-.72,lens);
  holder.position.copy(hipFrame).lerp(sightFrames[p.stage].position,sight);
  holder.position.x+=Math.sin(rig.stride*Math.PI)*.006*(1-sight);
  holder.position.y-=recoil*.018+reload*.19+swap*.55+wipeLift*.20;
  holder.position.z+=recoil*.025;
  weaponMotion.setFromEuler(weaponEuler.set((mode.paint?-.04:0)+recoil*.065+reload*.22+wipeLift*.18,Math.sin(time*1.8)*.003*(1-sight),-reload*.6-rig.roll*.35*(1-sight)));
  holder.quaternion.identity().slerp(sightFrames[p.stage].rotation,sight).multiply(weaponMotion);
  const scoped=!mode.paint&&['sniper','marksman'].includes(w.kind)&&aim>.86;document.body.classList.toggle('scoped',scoped&&panel.hidden);if(scoped)holder.visible=false;
  for(let i=0;i<botModels.length;i++){
    const a=match.actors[i+1],m=botModels[i];if(mode.live){updateSpecimen(m,a,match.state==='playing'?dt:0);labels[i].hidden=true;continue;}m.update(a,match.state==='playing'?dt:0);
    m.shield.visible=false;m.ring.visible=false;
    if(m.stage!==a.stage){m.setWeapon(WEAPONS[a.stage]);m.stage=a.stage;}
    const label=labels[i];label.hidden=!a.active||!panel.hidden||!p.active||!visible(p,a,layout)||Math.hypot(a.x-p.x,a.z-p.z)>32;
    if(!label.hidden){look.set(a.x,2.02,a.z).project(camera);label.hidden=look.z>1||Math.abs(look.x)>.18||Math.abs(look.y)>.35;label.style.left=(look.x*.5+.5)*innerWidth+'px';label.style.top=(-look.y*.5+.5)*innerHeight+'px';}
  }
  pellet.count=Math.min(256,match.balls.length);match.balls.slice(0,256).forEach((b,i)=>{ballMatrix.position.set(b.x,b.y,b.z);ballMatrix.updateMatrix();pellet.setMatrixAt(i,ballMatrix.matrix);pellet.setColorAt(i,colour.set(b.colour));});pellet.instanceMatrix.needsUpdate=true;if(pellet.instanceColor)pellet.instanceColor.needsUpdate=true;
  if(time>hitUntil)$('pb-cross').className=panel.hidden?'':'pb-hidden';
  if(time>bannerUntil||!panel.hidden)$('pb-banner').classList.remove('show');
}
function resize(){renderer.setSize(Math.max(1,innerWidth),Math.max(1,innerHeight),false);const size=renderer.getDrawingBufferSize(new THREE.Vector2());size.set(Math.max(1,size.x),Math.max(1,size.y));lens.resize(size.x,size.y);camera.aspect=size.x/size.y;camera.fov=lens.fov;camera.updateProjectionMatrix();}
window.addEventListener('resize',resize);resize();rig.update(.001);if(params.get('autostart')==='1')start();else showPanel('lobby');
document.getElementById('boot').remove();
function frame(now){
  requestAnimationFrame(frame);const dt=Math.min(.06,(now-last)/1000);last=now;time+=dt;
  if(!qa){accumulator+=dt;let n=0;while(accumulator>=1/90&&n++<7){simulate(1/90);accumulator-=1/90;}}
  updateVisuals(dt);lens.render(scene,camera,dt,time,false);
  if(time-lastHud>.1){updateHUD();lastHud=time;}
  if(!qa&&dt>.035)slowFrames++;else slowFrames=Math.max(0,slowFrames-1);
  if(slowFrames>90&&renderer.getPixelRatio()>1){renderer.setPixelRatio(1);world.sun.shadow.mapSize.set(1024,1024);world.sun.shadow.map?.dispose();world.sun.shadow.map=null;lens.set({supersample:1,samples:2});resize();slowFrames=0;}
  frameCount++;
}
requestAnimationFrame(frame);

// Development-only test controls never enter the production build.
if(import.meta.env.DEV&&qa){
  const debug=document.createElement('div');debug.id='pb-qa';debug.style.cssText='position:fixed;top:120px;left:12px;z-index:100;background:#101417ed;color:#e8e5de;padding:10px;max-height:160px;max-width:290px;overflow:auto;font:12px monospace';
  const report=document.createElement('pre');
  const show=()=>report.textContent=JSON.stringify({mode:mode.id,map:layout.id,wave:match.wave,state:match.state,stage:match.player.stage,tags:match.player.tags,ammo:match.player.ammo,hp:match.player.hp,active:match.player.active,reload:match.player.reload,reloadPlan:match.player.reloadPlan,winner:match.winner?.name,actors:match.actors.map(a=>({name:a.name,x:+a.x.toFixed(2),z:+a.z.toFixed(2),tags:a.tags,stage:a.stage,hp:a.hp,active:a.active})),balls:match.balls.length},null,1);
  const button=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>{fn();show();};debug.append(b);};
  const step=seconds=>{for(let t=0;t<seconds;t+=1/90)simulate(1/90);updateVisuals(.016);updateHUD();};
  button('Begin reload inspection QA',()=>{match.cancelReload(match.player,'qa');match.player.ammo=0;match.player.fireAt=match.clock;swap=0;match.reload();updateVisuals(.001);updateHUD();});
  button('Step 0.25s',()=>step(.25));
  button('Complete exercise QA',()=>{if(mode.live){match.stats.wavesCleared=10;match.wave=10;match.outcome='secured';}match.player.tags=mode.goal;match.winner=match.player;match.state='finished';onEvent({type:'finish',actor:match.player});});button('Rearm QA',()=>{if(mode.live){match.wave=1;match.intermission=8;match.supportChoice=null;match.player.hp=50;updateHUD();}});button('Wipe visor QA',wipeVisor);button('Fabric impact QA',()=>{const a=match.actors[1];camera.getWorldDirection(direction);a.x=match.player.x+direction.x*2.6;a.z=match.player.z+direction.z*2.6;a.yaw=Math.atan2(a.x-match.player.x,a.z-match.player.z);updateVisuals(.001);onEvent({type:'hit',actor:a,owner:match.player,point:{x:a.x,y:1.2,z:a.z}});});button('Paint impact QA',()=>{camera.getWorldDirection(direction);const hit=new THREE.Raycaster(camera.position,direction,0,40).intersectObjects(world.solid,false)[0];if(hit)world.splat(hit.point,hit.face.normal.clone().transformDirection(hit.object.matrixWorld),'#d5b751',.40);});button('Paint lens QA',()=>onEvent({type:'hit',actor:match.player,owner:match.actors[1]}));button('Begin QA',()=>{start();step(3.1);});button('Step 1s',()=>step(1));button('Step 10s',()=>step(10));button('Shoot QA',()=>{fire(false);step(.3);});button('Reload QA',()=>{match.reload();step(2);});
  button('Next marker QA',()=>{let target=match.actors.find(a=>a.id&&a.active);if(!target){target=match.actors[1];match.spawn(target);}target.shield=0;target.hp=100;match.tag(target,match.player,100);});
  button('Tag player QA',()=>{match.player.shield=0;match.tag(match.player,match.actors[1],100);});button('Respawn QA',()=>step(2.7));button('Aim QA',()=>{aimHeld=!aimHeld;});button('Move QA',()=>{rig.keys.add('KeyW');step(1);rig.keys.clear();});button('Pause QA',()=>pause());button('Resume QA',()=>resume());button('Restart QA',()=>{start();step(3.1);});debug.append(report);document.body.append(debug);show();
}
