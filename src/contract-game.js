import {GAME_NAME} from './brand.js';
import * as THREE from 'three';
import {ContractRun,getContract,loadContractLedger,saveContractLedger,fileContract} from './contract-rules.js';
import {createContractAssets} from './contract-assets.js';
import {resolveLoadout} from './equipment.js';
import {issueFieldKit,absorbDamage,useTraumaKit} from './field-kit.js';
import {createContractWeapon} from './contract-weapon.js';
import {ContractArrival} from './contract-arrival.js';
import {createContractInteraction} from './contract-interaction.js';
import {createContractInfected} from './contract-infected.js';
import {createNPCReactions} from './npc-reactions.js';
import {createContractArrivalAudio} from './contract-arrival-audio.js';
import {createContractSoundscape} from './contract-soundscape.js';

const SPOTS={entry:[1.3,-.1],flat:[9.3,3.2],store:[4.8,9.8],plant:[12.8,8.5],office:[9.5,-6.7],rear:[15,-5.7],hall:[17,1.3],side:[2.4,-5.4]};
const ROOMS={entry:'ENTRANCE',flat:'SIDE FLAT',store:'STORAGE ROOM',plant:'SERVICE ROOM',office:'SOUTH OFFICE',rear:'REAR FLAT',hall:'EAST HALL',side:'LOWER FLAT'};
const JOBS={
 'past-due':{initial:0,room:'flat',item:'plant',extra:'store',arrival:'Rusk is expecting you. Bring back the payment. No fee if the debtor dies.',trigger:'collect-debt',ambush:0},
 'final-notice':{initial:0,room:'rear',item:'flat',extra:'office',arrival:'Read the packet in the meeting room. Rust armband. Armed. The caretaker is not on the contract.',trigger:'collect-proof',ambush:0},
 'vacant-possession':{initial:6,room:'plant',item:'plant',extra:'store',arrival:'Six infected confirmed. Clear the rooms, log the purge, then leave.',trigger:null,ambush:0},
 'lost-property':{initial:3,room:'office',item:'office',extra:'side',arrival:'Sealed grey case. Retrieve it intact. Leave its contents alone.',trigger:'recover-case',ambush:2},
 'last-tenant':{initial:3,room:'store',item:'store',extra:'rear',arrival:'Ada is in Room 04. Stay close once she follows. Bring her back alive.',trigger:'locate-tenant',ambush:1},
 'paper-trail':{initial:0,room:'office',item:'office',extra:'flat',arrival:'Ledger first. Destroy the document cache in the boiler room. Your client wants both accounted for.',trigger:'destroy-cache',ambush:0},
};
const active=run=>run.state==='active'||run.state==='extracting';
export function createContractGame({id,rig,vm,audio,lens,doors,world,camera,qa=false}){
 const job=getContract(id),config=JOBS[job.id],zs=vm.zombies;
 const spots=world.meta.contractSpots??SPOTS,rooms=world.meta.contractRooms??ROOMS;
 const art=createContractAssets({world,vm,rig,camera});
 const heldWeapon=createContractWeapon({vm,world,audio});
 const interaction=createContractInteraction({world,vm,rig,camera,audio});
 const infected=createContractInfected({art,zombies:zs,rig});
 const reactions=createNPCReactions({art,world,rig,nav:zs.nav});
 const arrivalAudio=createContractArrivalAudio(audio);
 const soundscape=createContractSoundscape({audio,world,doors,rig,camera,people:()=>art.people,infected:()=>zs.all});
 audio.contractScene=true;zs.externalAmbientVoices=true;
 doors.actors=()=>[rig,...art.people.filter(p=>p.active&&!p.dead&&!p.renderOnly),...(zs.all??[]).filter(z=>!['gone','dead'].includes(z.state))];
 const game={job,run:new ContractRun(job),hold:true,dead:false,points:job.baseFee,offer:null,refused:0,took:0,note:null,flash:0,safe:0,report:null,saved:false,art,locations:{},kills:0};
 let personShotRecorded=false,shotStarted=false,shotHit=false,powered=false,entries=[],npc=null,caretaker=null,proof=null,ambushed=false,purged=0,ended=false,healUsed=false,queue=0,queueAt=0,escortClock=0,lastHUD=0;
 let ledger=loadContractLedger(),approach=null,contact=null,gear=null,conversation=null,reach=null,pendingEntry=false;
 game.interaction=interaction;game.soundscape=soundscape;Object.defineProperty(game,'handsBusy',{get:()=>interaction.active});
 const arrivalSite=world.meta.arrival;
 game.phase='inside';game.weaponReady=true;game.arrival=null;
 game.loadout=resolveLoadout(ledger);game.map=world.meta.contractMap;
 const sat=lens.uniforms.grade.uSat.value,noise=lens.uniforms.grade.uNoise.value;
 const ray=new THREE.Raycaster(),eye=new THREE.Vector3(),to=new THREE.Vector3();
 const hud=document.createElement('section');hud.id='contract-hud';hud.innerHTML='<div class="ct-objective"><small id="ct-stage"></small><strong id="ct-task"></strong><span id="ct-bearing"></span></div><div id="ct-dispatch"></div><div id="ct-extract" hidden></div><div id="ct-optional"></div><div id="ct-dialogue" hidden><small id="ct-dialogue-speaker"></small><p id="ct-dialogue-line"></p><span id="ct-dialogue-next"></span></div>';
 document.body.append(hud);
 document.body.classList.add('contract-mode');document.title=GAME_NAME+' — '+job.title;
 document.getElementById('unit').textContent='PRIVATE HIRE / BODYCAM ●';
 const $=id=>document.getElementById(id);
 const say=(text,seconds=6)=>{game.note={text,left:seconds};$('ct-dispatch').textContent=text;$('ct-dispatch').classList.add('on');};
 const point=(room,y=0)=>{const p=game.locations[room]??spots[room];return [p[0],y,p[1]];};
 const entityPos=e=>e.root?.position??new THREE.Vector3(...e.at);
 const distance=e=>Math.hypot(entityPos(e).x-rig.pos.x,entityPos(e).z-rig.pos.z);
 const clear=(from,target)=>{to.copy(target).sub(from);const d=to.length();if(d<.1)return true;ray.set(from,to.normalize());ray.far=Math.max(0,d-.15);return !ray.intersectObjects(world.solid,false).length;};
 const visible=e=>clear(eye.set(rig.pos.x,rig.pos.y+1.25,rig.pos.z),to.copy(entityPos(e)).setY(e.person?1.25:Math.max(.55,entityPos(e).y+.45)));
 const facing=e=>{const p=entityPos(e),dx=p.x-rig.pos.x,dz=p.z-rig.pos.z,d=Math.hypot(dx,dz);return d<1.9&&(d<.55||(-dx*Math.sin(rig.yaw)-dz*Math.cos(rig.yaw))/d>.42)&&visible(e);};
 function syncArrival(){
  game.arrival=approach;game.phase=approach?.phase??'inside';game.weaponReady=approach?.weaponReady??true;
  if(game.phase==='inside')document.body.classList.remove('contract-arriving');else document.body.classList.add('contract-arriving');
  const dialogue=$('ct-dialogue');dialogue.hidden=!approach?.dialogue&&!conversation;
  if(conversation){$('ct-dialogue-speaker').textContent=conversation.actor.name;$('ct-dialogue-line').textContent=conversation.text;$('ct-dialogue-next').textContent='E · Understood';}
  if(approach?.dialogue){$('ct-dialogue-speaker').textContent=approach.brief.contact;$('ct-dialogue-line').textContent=approach.dialogue;$('ct-dialogue-next').textContent='E · '+(approach.line===approach.brief.lines.length-1?'Understood':'Continue');}
 }
 game.syncWeapon=()=>{
  syncArrival();vm.triggerHeld=false;
  if(!game.weaponReady||game.handsBusy||conversation)rig.aiming=false;
  vm.lower=interaction.active?1.5:game.weaponReady?0:1.5;
  if(vm.hands)vm.hands.visible=game.weaponReady&&!interaction.active;
 };
 const fire=vm.fire?.bind(vm);
 if(fire)vm.fire=(...args)=>{
  if(game.hold||interaction.active||conversation||approach&&!approach.canFire){vm.triggerHeld=false;return false;}
  return fire(...args);
 };
 const reload=vm.reload?.bind(vm);if(reload)vm.reload=(...args)=>game.hold||game.handsBusy||conversation||!game.weaponReady?false:reload(...args);
 game.toggleWeapon=()=>{
  if(game.hold||game.handsBusy||conversation||!approach)return false;
  if(!approach.toggleWeapon()){say(approach.hasVan?'Your weapon is in the van case.':'Your weapon is in the gear case.',2);return false;}
  vm.triggerHeld=false;rig.aiming=false;syncArrival();audio.one?.('gear',.35);return true;
 };
 function endConversation(commit=false){
  const c=conversation;if(!c)return;conversation=null;art.setConversation?.(c.actor,{active:false});if(commit)c.done();syncArrival();
 }
 function doorTarget(door){return doors.interactionTarget?.(door,rig.pos)?.point??new THREE.Vector3(door?.at?.[0]??arrivalSite?.doorAt[0]??0,1.025,door?.at?.[1]??arrivalSite?.doorAt[2]??0);}
 const inReach=p=>Math.hypot(p.x-rig.pos.x,p.z-rig.pos.z)<=.92;
 function startDoor(door,entry=false){
  if(!door||door.open)return false;
  const contact=doors.interactionTarget?.(door,rig.pos),target=()=>doors.interactionTarget?.(door,rig.pos,contact)?.point??doorTarget(door);if(!inReach(target())){say('Move closer to the door handle.',1.5);return false;}
  rig.aiming=false;vm.triggerHeld=false;reach={kind:'door',door,target};
  const started=interaction.start('door',{door,target,contact,normal:()=>doors.interactionTarget?.(door,rig.pos,contact)?.normal,onCommit:()=>{doors.open(door.id);if(entry)pendingEntry=true;if(door.id===arrivalSite?.van?.doorId){approach.openVan();syncArrival();}},onComplete:()=>{doors.pressHandle?.(door,0);reach=null;}});
  if(started&&(entry||door.id===arrivalSite?.van?.doorId)){const cue=entry?'entry-door':'van-door';arrivalAudio.event(cue);soundscape.event(cue);}return started;
 }
 function prop(id,kind,room,label,action){const e=art.addProp({id,kind,at:point(room),label});Object.assign(e,{room,action});entries.push(e);return e;}
 function person(id,name,room,armed){const e=art.addPerson({id,name,at:point(room),armed});Object.assign(e,{person:true,room});entries.push(e);return e;}
 function complete(step,text){if(game.run.completeStep(step)){audio.one?.('pickup',.55);say(text);if(config.trigger===step&&!ambushed){ambushed=true;queue+=config.ambush;queueAt=1.5;}return true;}return false;}
 function damage(amount,source){
  if(game.hold||!active(game.run)||game.safe>0)return;
  game.run.cancelExtraction();game.run.damage(absorbDamage(game.kit,amount));game.safe=.65;game.flash=1;rig.kickVel-=1.5;
  if(source){const p=source.root?.position??source.group?.position; if(p){const dx=p.x-rig.pos.x,dz=p.z-rig.pos.z,d=Math.hypot(dx,dz)||1;lens.uniforms.grade.uHurtDir.value.set((dx*Math.cos(rig.yaw)-dz*Math.sin(rig.yaw))/d,0);}}
  audio.knock?.(.7);audio.pain?.(.65);if(game.run.state==='failed')finish();
 }
 game.damage=damage;
 zs.onBlow=z=>damage(z.who==='heavy'?35:25,z);
 zs.onDeath=()=>{if(!active(game.run))return;game.run.recordKill();game.kills=game.run.kills;purged++;if(job.id==='vacant-possession'&&purged>=6)complete('clear-infected','Count confirmed. Log the purge at the service panel.');};
 doors.changed=()=>zs.respot?.();
 rig.shut=world.meta.contractMap?null:(x,z,ground)=>x>14.3&&ground>.12;
 vm.onShot=()=>{if(active(game.run)){soundscape.event('shot');game.run.recordShot(false);shotStarted=true;shotHit=false;}};
 vm.shots.contracts={strike:(...args)=>art.strike(...args),hit:hit=>{
  if(!active(game.run))return false;
  if(shotStarted){if(!shotHit){game.run.recordHit();shotHit=true;}}
  else if(!personShotRecorded){game.run.recordShot(true);personShotRecorded=true;}
  const killed=art.hit(hit);
  if(killed){
   if(hit.person.id==='target'){
    game.run.recordKill();
    if(!complete('eliminate-target','Vale is down. Recover his identification.'))game.run.fail('Target eliminated before identification was verified.');
    else {proof=art.addProp({id:'proof',kind:'receipt',at:hit.person.root.position.toArray(),label:'J. VALE / ID'});Object.assign(proof,{room:config.room,action:'collect-proof'});entries.push(proof);}
   }else game.run.fail(hit.person.id==='tenant'?'Ada Mercer was killed. Client condition breached.':hit.person.id==='debtor'?'Debtor killed. The account cannot be settled.':'Uncontracted person killed. Payment withheld.');
  }
  return killed;
 }};
 game.scored=b=>{if(active(game.run)){if(shotStarted){if(b&&!shotHit)game.run.recordHit();}else if(!personShotRecorded)game.run.recordShot(!!b);}shotStarted=shotHit=personShotRecorded=false;if(game.run.state==='failed')finish();};
 function spawn(room,wait=true){
  const z=zs.all.find(z=>z.who==='pale'&&z.state==='gone');if(!z)return null;
  const p=world.meta.contractSpawnSpots?.[room]??game.locations[room],put=zs.place(z.index,'walk',p[0],p[1],Math.PI);
  if(put){put.cast.near=3.6;if(wait){put.state='wait';put.play('idle',0,false,.3);}put.group.updateMatrixWorld(true);}return put;
 }
 function finish(){
  if(ended||!game.run.report)return;ended=true;arrivalAudio.pause();soundscape.pause();interaction.reset();reach=null;pendingEntry=false;endConversation(false);game.dead=game.run.state==='failed';game.report=game.run.report;game.hold=true;
  rig.dead=game.dead;rig.aiming=false;rig.keys.clear();vm.triggerHeld=false;vm.lower=1;audio.heart?.(0);
  const stored=loadContractLedger();if(stored.revision>=ledger.revision)ledger=stored;
  const filed=fileContract(ledger,game.report);ledger=filed.ledger;game.balance=ledger.cash;game.saved=!qa&&saveContractLedger(undefined,ledger);
  game.onEnd?.(game.report);
 }
 game.restart=()=>{
  interaction.reset();reach=null;pendingEntry=false;conversation=null;
  game.run=new ContractRun(job);approach=arrivalSite?new ContractArrival(job.id,{van:!!arrivalSite.van}):null;if(!approach)game.run.start();game.report=null;game.dead=false;game.hold=false;game.offer=null;game.flash=0;game.safe=1;game.kills=0;
  arrivalAudio.reset({phase:approach?.phase??'inside',hasVan:!!arrivalSite?.van});
  soundscape.reset({phase:approach?.phase??'inside'});
  personShotRecorded=shotStarted=shotHit=powered=ended=ambushed=healUsed=false;purged=queue=queueAt=escortClock=lastHUD=0;entries=[];npc=caretaker=proof=null;
  reactions.reset();art.reset();zs.reset();zs.still=!!approach;contact=gear=null;
  doors.reset(true);
  for(const [key,p]of Object.entries(spots))game.locations[key]=zs.nav.nearest(...p)??p;
  // Plan against the open building, then restore physical doors. E opens them
  // freely; every job fits on the ground floor served by the creature navmesh.
  doors.reset();for(const door of doors.list)door.power=false;
  rig.dead=false;rig.down=0;rig.vel.set(0,0,0);rig.pitch=rig.camPitch=THREE.MathUtils.degToRad(arrivalSite?.van?.spawnPitch??0);rig.yaw=rig.camYaw=THREE.MathUtils.degToRad(arrivalSite?.van?.spawnYaw??arrivalSite?.yaw??world.meta.startYaw);rig.pos.fromArray(arrivalSite?.van?.spawn??arrivalSite?.spawn??world.meta.start);
  ledger=loadContractLedger();game.kit=issueFieldKit(ledger,rig,vm);game.loadout=game.kit.loadout;heldWeapon.set(game.loadout.weapon);vm.lower=0;
  prop('exit','exit','entry',rooms.entry+' / EXTRACTION','extract');
  if(job.id==='past-due'){npc=person('debtor','OWEN RUSK','flat',false);npc.action='locate-debtor';prop('debt','case','plant','RUSK / PAYMENT','collect-debt');}
  if(job.id==='final-notice'){prop('intel','ledger','flat','VALE / IDENTIFICATION','verify-target');npc=person('target','JONAS VALE','rear',true);npc.hostile=true;npc.fireIn=2.5;caretaker=person('caretaker','CARETAKER','store',false);}
  if(job.id==='vacant-possession')prop('purge','seal','plant','CLEARANCE LOG','confirm-purge');
  if(job.id==='lost-property')prop('medical','case','office','NORTHLINE / SEALED','recover-case');
  if(job.id==='last-tenant'){npc=person('tenant','ADA MERCER','store',false);npc.action='locate-tenant';npc.hp=100;}
  if(job.id==='paper-trail'){prop('ledger','ledger','office','BELL & FINCH','recover-ledger');prop('cache','cache','plant','DOCUMENT CACHE','destroy-cache');}
  const secondary=prop('secondary',job.id==='vacant-possession'?'seal':job.id==='past-due'?'case':'receipt',config.extra,job.secondary.label.toUpperCase(),'secondary');
  if(job.id==='vacant-possession'){secondary.root.position.set(world.meta.power.at[0]-.45,0,world.meta.power.at[2]);secondary.room='plant';}

  const spawnRooms=['hall','side','office','store','plant','rear','flat'].filter(s=>s!==config.room);
  for(let i=0;i<config.initial;i++)spawn(spawnRooms[i%spawnRooms.length],true);
  if(approach){
   if(approach.brief.contact){contact=art.addPerson({id:'site-contact',name:approach.brief.contact,at:arrivalSite.contactAt,colour:'#76736b',appearance:'site-contact'});contact.person=true;contact.arrivalLight=true;contact.root.rotation.y=Math.atan2(contact.root.position.x-rig.pos.x,contact.root.position.z-rig.pos.z);}
   gear=art.addProp({id:'operator-gear',kind:'weapon-case',weaponId:game.loadout.weapon.id,at:arrivalSite.gearAt,label:'4417 / PERSONAL EQUIPMENT'});gear.arrivalLight=true;gear.root.rotation.y=arrivalSite.gearYaw??(world.meta.contractMap?.id==='office'?Math.PI/2:0);
   say(arrivalSite.van?`${game.map?.name??job.location}. Engine off. Check your kit before stepping out.`:approach.brief.radio??`${game.map?.name??job.location}. Your contact is waiting by the entrance.`,6);
  }else say(config.arrival,9);
  infected.reset();game.syncWeapon();game.update(.001);
 };
 game.heal=()=>{if(game.hold||game.handsBusy||!useTraumaKit(game.kit,game.run))return false;audio.one?.('pickup',.6);say('Trauma kit applied. +45 health.');return true;};
 game.use=()=>{
  if(game.hold||game.handsBusy||vm.reloading)return false;
  if(conversation){if(distance(conversation.actor)<2.8){endConversation(true);return true;}endConversation(false);}
  if(approach&&approach.phase!=='inside'){
   if(approach.talking&&contact&&distance(contact)<2.8){approach.talk();syncArrival();if(approach.phase==='equip')say('Check your weapon, then go inside.',3);else if(approach.phase==='enter')say('Brief received. Proceed to the entrance.',3);return true;}
   const offer=arrivalOffer();if(!offer)return false;
   if(offer.action==='van')return startDoor(doors.byId?.[arrivalSite.van.doorId]??doors.list.find(d=>d.id===arrivalSite.van.doorId));
   if(offer.action==='contact'){approach.talk();syncArrival();return true;}
   if(offer.action==='equip'){
    rig.aiming=false;vm.triggerHeld=false;const target=()=>gear.root.position.clone().add(new THREE.Vector3(0,.12,0));reach={kind:'weapon-case',target,opened:false};
    const started=interaction.start('weapon-case',{target,pickup:gear.caseWeapon,onCommit:()=>{approach.equip();art.setCaseProgress?.(gear,{open:true,taken:true});syncArrival();},onComplete:()=>{reach=null;say(approach.hasVan?`${game.loadout.weapon.name} checked. Open the rear doors when ready.`:`${game.loadout.weapon.name} ready. B to lower it.`,3);}});
    if(started)arrivalAudio.event('gear');return started;
   }
   if(offer.action==='enter')return startDoor(doors.byId?.[arrivalSite.doorId]??doors.list.find(d=>d.id===arrivalSite.doorId),true);
   if(offer.action==='blocked'){say(approach.objective,2);return false;}
   return false;
  }
  if(!active(game.run))return false;
  const o=offered();game.offer=o;if(!o)return false;
  if(o.door)return startDoor(o.door);
  if(o.heal){healUsed=true;game.run.hp=Math.min(100,game.run.hp+35);audio.one?.('pickup',.6);say('Field dressing applied. No further medical supplies.');return true;}
  const e=o.entity;
  if(e.action==='extract'){
   if(job.id==='last-tenant'&&!game.run.objectiveDone){say('Ada needs to reach the entrance with you.');return false;}
   return game.run.beginExtraction();
  }
  if(e.action==='secondary'){if(game.run.completeSecondary()){
    e.active=false;e.root.visible=false;
    if(job.id==='vacant-possession'){
     powered=true;
     for(const d of doors.list)if(d.kind==='shutter')doors.open(d.id);
     audio.one?.('power',.7);say('Breaker restored. Service lights and access shutters are back on.');
    }else{say('Additional item secured. Bonus is payable on extraction.');audio.one?.('pickup',.6);}return true;}return false;}
  if(e.action!==game.run.currentStep?.id)return false;
  const lines={
   'locate-debtor':'RUSK: "Payment is in the utility room. Take the case. Just leave me here."',
   'collect-debt':'Payment secured. The account is settled. Return to the entrance.',
   'verify-target':'IDENTITY CONFIRMED / JONAS VALE / RUST ARMBAND / RECORDS ROOM',
   'collect-proof':'Identification recovered. The client can verify the job. Extract.',
   'confirm-purge':'Clearance logged. The survey crew will follow once you are outside.',
   'recover-case':'Case secured. Something heard the latch. Return to the entrance.',
   'locate-tenant':'ADA: "Stay where I can see you. I cannot run as fast as you."',
   'recover-ledger':'Original ledger secured. The document cache is in the service room.',
   'destroy-cache':'Cache shredded and treated. Job complete. Return to the entrance.',
  };
  if(e.person){
   const step=e.action,text=step==='locate-debtor'?'The payment is in the utility room. Take the case. Just leave me here.':'Stay where I can see you. I cannot run as fast as you.';
   conversation={actor:e,text,done:()=>{if(complete(step,step==='locate-debtor'?'Collect the payment from the utility room.':'Ada is following. Keep the route clear.')){e.action=null;if(e.id==='tenant')e.following=true;}}};
   rig.aiming=false;vm.triggerHeld=false;syncArrival();return true;
  }
  if(complete(e.action,lines[e.action]??'Item secured.')){
   if(e.person){e.action=null;if(e.id==='tenant'){e.following=true;}}
   else {e.active=false;e.root.visible=false;}
   return true;
  }
  return false;
 };
 function arrivalOffer(){
  if(game.hold||game.handsBusy||!approach||approach.phase==='inside')return null;
  if(approach.phase==='van'){
   const vanDoor=doors.byId?.[arrivalSite.van.doorId]??doors.list.find(d=>d.id===arrivalSite.van.doorId);
   if(approach.readyIn>0)return {action:'blocked',text:'CHECKING WEAPON…'};
   if(approach.vanOpened)return {action:'walk',text:vanDoor?.blocked?'STEP CLEAR OF THE SWINGING DOOR':'WASD · STEP OUT OF THE VAN'};
   const handle=doorTarget(vanDoor);if(!facing({at:handle.toArray()}))return null;return inReach(handle)?{action:'van',text:'E · OPEN VAN DOORS'}:{action:'closer',text:'MOVE TO THE REAR DOOR HANDLE'};
  }
  if(approach.talking)return {action:'contact',text:'E · '+(approach.line===approach.brief.lines.length-1?'UNDERSTOOD':'CONTINUE')};
  if(approach.phase==='contact'&&contact&&facing(contact))return {action:'contact',text:'E · SPEAK TO '+approach.brief.contact.toUpperCase()};
  if(approach.phase==='equip'&&gear&&facing(gear))return inReach(gear.root.position)?{action:'equip',text:'E · TAKE '+game.loadout.weapon.name.toUpperCase()}:{action:'closer',text:'MOVE CLOSER TO THE CASE'};
  const entryDoor=doors.byId?.[arrivalSite.doorId]??doors.list.find(d=>d.id===arrivalSite.doorId);
  if(approach.phase==='enter'&&entryDoor?.open)return {action:'walk',text:entryDoor.blocked?'STEP BACK TO LET THE DOOR OPEN':'WASD · ENTER THE BUILDING'};
  const doorPoint={at:doorTarget(entryDoor).toArray()};
  if(facing(doorPoint))return approach.phase==='enter'&&approach.weaponReady&&approach.readyIn===0?{action:'enter',text:inReach(doorTarget(doors.byId?.[arrivalSite.doorId]??doors.list.find(d=>d.id===arrivalSite.doorId)))?'E · ENTER BUILDING':'MOVE CLOSER TO THE HANDLE'}:{action:'blocked',text:approach.readyIn>0?'CHECKING WEAPON…':approach.phase==='contact'?'SPEAK TO THE CONTACT FIRST':approach.issued?'B · READY WEAPON':'COLLECT YOUR WEAPON FIRST'};
  return null;
 }
 function offered(){
  if(game.handsBusy)return null;
  if(conversation)return {text:'E · UNDERSTOOD'};
  if(approach&&approach.phase!=='inside')return arrivalOffer();
  if(game.hold||!active(game.run))return null;
  const interact=entries.filter(e=>e.active&&!e.dead&&e.action&&facing(e));
  const e=interact.sort((a,b)=>distance(a)-distance(b)).find(e=>e.action==='secondary'&&!game.run.secondaryDone||e.action===game.run.currentStep?.id||e.action==='extract'&&game.run.objectiveDone);
  if(e)return {entity:e,text:e.action==='extract'?'HOLD E · EXTRACT':e.action==='secondary'?'E · '+job.secondary.label.toUpperCase():'E · '+game.run.currentStep.label.toUpperCase()};
  const door=doors.near(rig.pos.x,rig.pos.z,1.9,d=>{const dx=d.at[0]-rig.pos.x,dz=d.at[1]-rig.pos.z;return(-dx*Math.sin(rig.yaw)-dz*Math.cos(rig.yaw))/(Math.hypot(dx,dz)||1)>.3;});
  if(door){const mode=doors.interactionTarget?.(door,rig.pos)?.mode;return {door,text:inReach(doorTarget(door))?`E · ${mode==='pull'?'PULL':mode==='push'?'PUSH':'OPEN'} DOOR`:'MOVE CLOSER TO THE HANDLE'};}
  const blocked=doors.list.find(d=>d.open&&d.blocked&&Math.hypot(d.at[0]-rig.pos.x,d.at[1]-rig.pos.z)<1.8);if(blocked)return {text:'STEP BACK TO LET THE DOOR OPEN'};
  if(!healUsed&&game.run.hp<=65&&Math.hypot(rig.pos.x-world.meta.start[0],rig.pos.z-world.meta.start[2])<2)return {heal:true,text:'E · USE FIELD DRESSING (+35)'};
  return null;
 }
 function currentGoal(){
  if(approach&&approach.phase!=='inside')return approach.phase==='van'?{at:approach.vanOpened?arrivalSite.van.outside:arrivalSite.van.handle}:approach.phase==='contact'?contact:approach.phase==='equip'?gear:{at:arrivalSite.doorAt};
  if(game.run.objectiveDone)return entries.find(e=>e.id==='exit');
  const step=game.run.currentStep?.id;
  if(step==='clear-infected'){const z=zs.all.filter(z=>z.state!=='gone'&&z.state!=='dead').sort((a,b)=>a.group.position.distanceTo(rig.pos)-b.group.position.distanceTo(rig.pos))[0];return z?{root:z.group,room:'building'}:null;}
  if(step==='escort-tenant')return entries.find(e=>e.id==='exit');
  if(step==='eliminate-target')return npc;
  return entries.find(e=>e.active&&e.action===step);
 }
 game.goal=currentGoal;
 function updatePeople(dt){
  for(const p of art.people){
   if(!p.active||p.dead)continue;
   const pos=p.root.position,dist=Math.hypot(pos.x-rig.pos.x,pos.z-rig.pos.z);p.walkSpeed=0;
   if(p.following){
    if(!p.retreating&&dist>1.7&&dist<10){const route=zs.nav.route(pos.x,pos.z,rig.pos.x,rig.pos.z);const goal=route[0];if(goal){const dx=goal[0]-pos.x,dz=goal[1]-pos.z,len=Math.hypot(dx,dz);if(len>.05){zs.nav.step(pos,dx/len*Math.min(len,dt*1.75),dz/len*Math.min(len,dt*1.75));p.root.rotation.y=Math.atan2(-dx,-dz);p.walkSpeed=1.75;}}}
    if(Math.hypot(pos.x-world.meta.start[0],pos.z-world.meta.start[2])<2.1&&dist<3&&complete('escort-tenant','Ada is at the entrance. Hold E to leave together.'))p.following=false;
    escortClock+=dt;
    if(escortClock>1){escortClock=0;const attacker=zs.all.find(z=>['chase','creep','attack'].includes(z.state)&&!(z.contractStagger>0)&&Math.hypot(z.group.position.x-pos.x,z.group.position.z-pos.z)<1.15&&clear(z.group.position.clone().setY(1.2),pos.clone().setY(1.2)));if(attacker){p.hp-=20;say('ADA IS UNDER ATTACK / CLEAR HER ROUTE',2);if(p.hp<=0)game.run.fail('Ada Mercer was lost before extraction.');}}
   }
   if(p.hostile&&dist<13&&visible(p)){
    p.fireIn-=dt;if(p.fireIn<=0){p.fireIn=1.65;damage(14,p);audio.at?.('impact',rig.pos.x,1.2,rig.pos.z,.35);say('INCOMING FIRE / BREAK LINE OF SIGHT',1.2);}
   }else if(p.hostile)p.fireIn=Math.max(p.fireIn,1.0);
  }
 }
 function updateHUD(){
  const run=game.run,step=run.currentStep;
  $('ct-stage').textContent=job.type+' / '+job.title.toUpperCase();
  $('ct-task').textContent=approach?.objective??(run.objectiveDone?'Return to the entrance':step?.label??'Contract brief');
  const goal=currentGoal();let bearing='';
  if(goal){const p=entityPos(goal),d=Math.hypot(p.x-rig.pos.x,p.z-rig.pos.z);let angle=Math.atan2(-(p.x-rig.pos.x),-(p.z-rig.pos.z))-rig.yaw;angle=Math.atan2(Math.sin(angle),Math.cos(angle));bearing=(Math.abs(angle)<.4?'↑ AHEAD':Math.abs(angle)>2.4?'↓ BEHIND':angle>0?'← LEFT':'→ RIGHT')+' / '+Math.round(d)+' M / '+(rooms[goal.room]??'BUILDING');}
  if(step?.id==='clear-infected')bearing=`${purged} / 6 CLEARED · `+bearing;
  if(step?.id==='escort-tenant')bearing=(distance(npc)>9?'ADA IS WAITING — RETURN TO HER · ':'ADA '+Math.max(0,npc.hp)+'% · ')+bearing;
  $('ct-bearing').textContent=bearing;
  $('ct-optional').textContent=(run.secondaryDone?'✓ SECURED / ':'OPTIONAL / ')+job.secondary.label+' · +'+job.secondary.bonus+' CR';
  $('ct-extract').hidden=run.state!=='extracting';$('ct-extract').textContent='EXTRACTING '+Math.ceil(run.extraction/run.extractionDuration*100)+'% — KEEP E HELD';
 }
 game.update=dt=>{
  arrivalAudio.update(dt,{phase:approach?.phase??'inside',paused:game.hold,inVan:!!approach?.hasVan&&!approach.leftVan});
  audio.contractPhase=approach?.phase??'inside';
  soundscape.update(dt,{phase:audio.contractPhase,paused:game.hold,ended:ended||!!game.report,inVan:!!approach?.hasVan&&!approach.leftVan,talking:!!(conversation||approach?.talking)});
  if(game.hold)return;
  heldWeapon.update(dt);
  if(reach&&!interaction.committed&&Math.hypot(reach.target().x-rig.pos.x,reach.target().z-rig.pos.z)>1.35){
   if(reach.door)doors.pressHandle?.(reach.door,0);else art.setCaseProgress?.(gear,{open:false,taken:false});interaction.reset();reach=null;
  }
  if(conversation&&(conversation.actor.dead||distance(conversation.actor)>2.8))endConversation(false);
  if(approach){
   approach.update(dt);game.weaponReady=approach.weaponReady;
   if(approach.phase==='van'&&approach.vanOpened){const van=arrivalSite.van,door=doors.byId?.[van.doorId]??doors.list.find(d=>d.id===van.doorId),out=van.axis==='x'?rig.pos.x>van.rear[0]+.5:rig.pos.z>van.rear[2]+.5;
    if(out&&door?.passable!==false&&approach.leaveVan()){syncArrival();if(approach.brief.radio)arrivalAudio.event('radio');say(approach.brief.radio??`${game.map?.name??job.location}. Your contact is waiting by the entrance.`,6);}
   }
   const talking=conversation||approach.talking,transport=approach.hasVan&&approach.phase!=='inside'&&approach.phase!=='enter'&&!rig.aiming;
   vm.lower+=(Math.max(Number(!game.weaponReady)*1.5,talking?1.1:transport?.7:0,interaction.lower*1.5)-vm.lower)*(1-Math.exp(-dt*9));
   if(vm.hands)vm.hands.visible=game.weaponReady||vm.lower<1.4;
   if(!game.weaponReady||game.handsBusy||talking)rig.aiming=false;
   if(approach.phase!=='inside'){
    if(contact){if(approach.talking&&distance(contact)>2.8){approach.stopTalking();syncArrival();}}
   }
  }
  if(vm.triggerHeld&&vm.weapon?.stats.auto)vm.fire();
  const run=game.run;game.safe=Math.max(0,game.safe-dt);game.flash*=Math.exp(-dt*4);
  lens.uniforms.grade.uHurt.value=game.flash;lens.uniforms.grade.uWound.value=(1-run.hp/100)*.55;lens.uniforms.grade.uSat.value=sat*(.6+.4*run.hp/100);lens.uniforms.grade.uNoise.value=noise*(1+(1-run.hp/100)*.7);
  audio.heart?.(run.hp<=25?.6:0);
  if(reach?.door)doors.pressHandle?.(reach.door,interaction.handlePress);
  if(reach?.kind==='weapon-case'&&!reach.opened&&interaction.progress>.12){reach.opened=true;art.setCaseProgress?.(gear,{open:true,taken:false});}
  doors.update(dt);interaction.update(dt);document.body.classList[interaction.active?'add':'remove']('contract-interacting');
  if(pendingEntry&&!interaction.active){const door=doors.byId?.[arrivalSite.doorId]??doors.list.find(d=>d.id===arrivalSite.doorId);if(door?.passable!==false&&(!arrivalSite.van||(arrivalSite.axis==='x'?rig.pos.x>arrivalSite.doorAt[0]+.32:rig.pos.z>arrivalSite.doorAt[2]+.32))&&approach.enter()){pendingEntry=false;game.run.start();zs.still=false;game.safe=.7;syncArrival();say(config.arrival,6);}}
  const listener=[rig.pos.x,rig.pos.y+(rig.height??1.42),rig.pos.z];
  if(contact)art.setConversation?.(contact,{active:!!approach?.talking,line:approach?.line??-1,listener,speaking:!!approach?.talking});
  if(conversation)art.setConversation?.(conversation.actor,{active:true,line:conversation.text,listener,speaking:true});
  reactions.update(dt,{weaponDrawn:game.weaponReady&&!game.handsBusy&&!approach?.talking&&(vm.lower??0)<.35,enabled:!(approach?.hasVan&&!approach.leftVan)});
  if(active(run))updatePeople(dt);
  infected.update(dt);art.update(dt);
  if(powered){
   const setFill=(uniform,index,value)=>{const a=uniform.value;if(ArrayBuffer.isView(a))a.set(value,index*3);else a[index].set(...value);};
   const lights=world.meta.serviceLights??[[12.8,2.1,8.5],[8,2.1,0]];
   setFill(world.flash.uFillPos,6,Array.isArray(lights[0])?lights[0]:lights[0].at);setFill(world.flash.uFillCol,6,lights[0].color??[.006,.0065,.0045]);
   setFill(world.flash.uFillPos,7,Array.isArray(lights[1])?lights[1]:lights[1].at);setFill(world.flash.uFillCol,7,lights[1].color??[.004,.005,.0035]);
  }
  if(game.note&&(game.note.left-=dt)<=0){game.note=null;$('ct-dispatch').classList.remove('on');}
  if(run.state==='extracting'&&(!rig.keys.has('KeyE')||Math.hypot(rig.pos.x-world.meta.start[0],rig.pos.z-world.meta.start[2])>1.9))run.cancelExtraction();
  if(active(run)){
   if(queue>0&&(queueAt-=dt)<=0){const z=zs.spawn('walk');if(z){queue--;queueAt=2;}else queueAt=.5;}
   run.update(dt);
   if(run.report)finish();
  }else if(run.report)finish();
  game.offer=offered();lastHUD+=dt;if(lastHUD>.1){updateHUD();lastHUD=0;}
 };
 game.line=()=>game.phase!=='inside'?(game.map?.name??job.location).toUpperCase()+' / ARRIVAL':job.title.toUpperCase()+' / '+String(Math.floor(game.run.seconds/60)).padStart(2,'0')+':'+String(Math.floor(game.run.seconds%60)).padStart(2,'0');
 game.prompt=()=>game.handsBusy?'':game.offer?.text??'';game.noted=()=>false;
 game.pause=()=>{arrivalAudio.pause();soundscape.pause();vm.triggerHeld=false;game.run.cancelExtraction();};
 if(import.meta.env?.DEV)game.qa={
  skipStep:()=>{const step=game.run.currentStep;if(step)complete(step.id,'Objective test advanced.');},
  nearGoal:()=>{const goal=currentGoal();if(!goal)return;const p=entityPos(goal);
   if(approach&&approach.phase!=='inside'){
    const from=new THREE.Vector3(...arrivalSite.spawn),delta=from.sub(p).setY(0).normalize();
    if(goal===gear)delta.set(world.meta.contractMap?.id==='office'?0:-1,0,world.meta.contractMap?.id==='office'?-1:0);
    if(approach.phase==='van')delta.set(arrivalSite.axis==='x'?-1:0,0,arrivalSite.axis==='x'?0:-1);
    const nearDistance=goal.person?1.15:.60;rig.pos.copy(p).addScaledVector(delta,nearDistance).setY(approach.hasVan&&!approach.leftVan?.14:0);if(goal===gear&&arrivalSite.gearStandAt)rig.pos.fromArray(arrivalSite.gearStandAt);rig.vel.set(0,0,0);
    rig.yaw=rig.camYaw=Math.atan2(rig.pos.x-p.x,rig.pos.z-p.z);
    const height=goal.person?1.45:Math.max(1.1,p.y+.1);rig.pitch=rig.camPitch=Math.atan2(height-rig.pos.y-(rig.height??1.42),goal.person?1.15:.70);
   }else{const near=zs.nav.nearest(p.x-.8,p.z);if(near){rig.pos.set(near[0],0,near[1]);rig.yaw=rig.camYaw=Math.atan2(rig.pos.x-p.x,rig.pos.z-p.z);rig.pitch=rig.camPitch=0;}}
  },
  finish:()=>{interaction.reset();reach=null;pendingEntry=false;endConversation(false);if(approach){approach.phase='inside';approach.issued=approach.weaponReady=true;approach.readyIn=0;syncArrival();}game.run.start();while(game.run.currentStep)game.run.completeStep(game.run.currentStep.id);rig.keys.add('KeyE');rig.pos.fromArray(world.meta.start);game.run.beginExtraction();game.update(2.1);}
 };
 if(import.meta.env?.DEV&&game.qa)game.qa.issueWeapon=id=>{
  game.kit=issueFieldKit({...ledger,owned:[...ledger.owned,id],loadout:{...ledger.loadout,weapon:id}},rig,vm);
  game.loadout=game.kit.loadout;heldWeapon.set(game.loadout.weapon);
 };
 if(import.meta.env?.DEV&&game.qa)game.qa.inspectIssuedWeapon=()=>{
  interaction.reset();reach=null;pendingEntry=false;endConversation(false);
  if(approach){approach.phase='inside';approach.issued=approach.weaponReady=true;approach.readyIn=0;syncArrival();}
  game.run.start();rig.pos.fromArray(point('hall',0));rig.vel.set(0,0,0);rig.pitch=rig.camPitch=0;vm.lower=0;
 };
 return game;
}
