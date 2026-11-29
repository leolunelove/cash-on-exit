import {CONTRACTS,getContract,contractURL,loadContractLedger,saveContractLedger} from './contract-rules.js';
import {ITEMS,getItem,normalizeEquipment,resolveLoadout,purchaseItem,equipItem,isFieldAvailable} from './equipment.js';
import {TRAINING_MODES,DIFFICULTIES} from './training-modes.js';
import {LAYOUTS} from './arena-layouts.js';
import {loadCareer,nextAssignment,assignmentURL} from './career.js';
import {getContractMap} from './contract-maps.js';
import {createSafehouseScene} from './safehouse-scene.js';
import './safehouse.css';
import {mountCameraInterface} from './bodycam-ui.js';
import {GAME_NAME,GAME_TAGLINE,BUILD} from './brand.js';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=value=>`${Math.max(0,Number(value)||0).toLocaleString()} CR`;
const ACCEPTED_KEY='quarantine.accepted-contract.v1';
const params=new URLSearchParams(location.search),slots=['weapon','armor','utility'];
let ledger=loadContractLedger(),scene=null,view=null,station=null,nearby=null,unavailable=false,paused=false,captured=false,noticeTimer;
let category='weapon',training='paintball',arena='warehouse',difficulty='regular',parentView='start';
const EXERCISE_KEY='quarantine.exercise-choice.v1';
try{const choice=JSON.parse(sessionStorage.getItem(EXERCISE_KEY));if(TRAINING_MODES[choice?.training]||choice?.training==='classic')training=choice.training;if(LAYOUTS[choice?.arena])arena=choice.arena;if(DIFFICULTIES[choice?.difficulty])difficulty=choice.difficulty;}catch{/* Defaults remain usable without session storage. */}
function storeExerciseChoice(){try{sessionStorage.setItem(EXERCISE_KEY,JSON.stringify({training,arena,difficulty}));}catch{/* Choice remains available for this visit. */}}
if(params.get('station')==='training'){view='training';paused=true;}else if(!params.has('safehouse')||params.has('menu')){view='start';paused=true;}
function readAccepted(){try{const entry=JSON.parse(sessionStorage.getItem(ACCEPTED_KEY));return CONTRACTS.find(c=>c.id===entry?.id)?.id??null;}catch{return null;}}
let accepted=readAccepted();
const suggested=CONTRACTS.find(c=>c.id===params.get('job'));
let offered=accepted??suggested?.id??CONTRACTS.find(c=>!ledger.completed.includes(c.id))?.id??CONTRACTS.find(c=>c.id!==ledger.recent?.[0]?.contractId)?.id??CONTRACTS[0].id;
function storeAccepted(){try{if(accepted)sessionStorage.setItem(ACCEPTED_KEY,JSON.stringify({id:accepted,acceptedAt:Date.now()}));else sessionStorage.removeItem(ACCEPTED_KEY);}catch{/* The accepted job remains available for this visit if session storage is disabled. */}}
for(const child of [...document.body.children])if(child.tagName!=='SCRIPT')child.remove();
document.body.className='safehouse';document.title=GAME_NAME+' — Safehouse';
document.body.insertAdjacentHTML('beforeend',`<canvas id="safehouse-view" tabindex="0" aria-label="Safehouse. WASD to walk, mouse or right drag to look, E to use a nearby station."></canvas><div class="sh-lens" aria-hidden="true"></div><main id="sh-bodycam"><div class="sh-camera-stamp"><i></i> CAM 02 / 4417<small>SAFEHOUSE · LOCAL FEED</small></div><div class="sh-objective"><small>CURRENT OBJECTIVE</small><strong id="sh-objective"></strong></div><button class="sh-pause-key" data-action="pause" aria-label="Pause safehouse">ESC</button><span class="sh-reticle" aria-hidden="true"></span><div class="sh-nearby"><strong id="sh-nearby"></strong><span id="sh-capture-hint">CLICK ROOM TO CAPTURE MOUSE · RIGHT DRAG ALSO WORKS</span></div><div class="sh-bottom-stamp"><span>WASD WALK / E USE</span><small>PRIVATE PREMISES / BUILD ${BUILD}</small></div></main><section id="sh-panel" class="sh-context" aria-label="Nearby station" tabindex="-1" hidden></section><div id="sh-toast" role="status" aria-live="polite"></div>`);
mountCameraInterface();
const panel=document.getElementById('sh-panel'),canvas=document.getElementById('safehouse-view'),toast=document.getElementById('sh-toast');
function announce(message){toast.textContent=message;toast.classList.add('visible');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>toast.classList.remove('visible'),4500);}
function updateObjective(){
 const job=accepted?getContract(accepted):null;
 document.getElementById('sh-objective').textContent=job?`Leave through the door for ${getContractMap(job.id).name}.`:'Read the current contract at the desk.';
 scene?.setAssignment?.({accepted:!!job,site:job?getContractMap(job.id).name:''});
}
function updatePrompt(){
 document.getElementById('sh-nearby').textContent=paused?'':view&&station?'E · CLOSE / WALK AWAY TO CLOSE':nearby?`E · ${nearby.label.toUpperCase()}`:'';
 document.getElementById('sh-capture-hint').textContent=paused?'':captured?'WASD WALK · E INTERACT · ESC PAUSE':'CLICK ROOM TO CAPTURE MOUSE · RIGHT DRAG ALSO WORKS';
}
function heading(label,title,sub=''){const action=paused?(view==='pause'?'resume':'back'):'close';return `<header><div><small>${label}</small><h1>${escape(title)}</h1>${sub?`<p>${sub}</p>`:''}</div><button data-action="${action}" class="sh-close" aria-label="${action==='back'?'Back':action==='resume'?'Resume':'Close station'}">${action==='back'?'←':'×'}</button></header>`;}
function startView(){return `<div class="sh-title-identity"><span class="sh-issue">PRIVATE HIRE / OPERATOR 4417</span><img src="./brand/wordmark.svg" alt="${GAME_NAME}" width="600" height="200"><p>${GAME_TAGLINE}</p></div><nav class="sh-pause-actions sh-start-actions" aria-label="Main menu"><button class="sh-confirm" data-action="enter-room"><span>Contract work<small>Read the brief. Prepare your kit. Head out.</small></span></button><button data-action="training"><span>Exercises<small>Paintball / Airsoft / Kill House / Zombies</small></span></button><button data-action="controls"><span>Controls<small>Mouse and keyboard</small></span></button></nav><footer>BUILD ${BUILD} / PLAYTEST EDITION<br>Progress is saved on this device.</footer>`;}
function benchView(){
 const equipment=normalizeEquipment(ledger),issued=resolveLoadout(ledger),weapon=issued.weapon;equipment.loadout.weapon=weapon.id;
 const reserve=Math.floor(weapon.stats.reserve*issued.stats.reserveScale),rounds=weapon.id==='pump-shotgun'?'shells':'rounds';
 return `${heading('EQUIPMENT / WORKBENCH','Personal kit',`Available: <b>${money(ledger.cash)}</b>`)}<nav class="sh-bench-training" aria-label="Quick practice"><span>Exercises</span><a data-quick-training="paintball" href="?mode=paintball&map=warehouse&difficulty=regular&autostart=1">Paintball</a><a data-quick-training="airsoft" href="?mode=airsoft&map=warehouse&difficulty=regular&autostart=1">Airsoft Gun Game</a><a data-quick-training="classic" href="?classic&game&night&zombies&autostart=1">Classic Zombies</a><a data-quick-training="killhouse" href="?mode=killhouse&map=warehouse&difficulty=regular&autostart=1">Kill House</a></nav><div class="sh-issued"><strong>${escape(weapon.name)}<em>ISSUED</em></strong><span>${weapon.stats.mag} / ${reserve} ${rounds} · Fresh issue each job</span></div><div class="sh-kit-tabs" role="group" aria-label="Equipment slot">${slots.map(slot=>`<button data-category="${slot}" aria-pressed="${category===slot}">${slot==='weapon'?'Weapon':slot==='armor'?'Protection':'Utility'}</button>`).join('')}</div><div class="sh-equipment-list">${ITEMS.filter(item=>item.slot===category&&isFieldAvailable(item)).map(item=>{
 const owned=equipment.owned.includes(item.id),equipped=equipment.loadout[item.slot]===item.id,short=Math.max(0,item.price-ledger.cash),action=owned?'equip':'purchase';
 return `<article class="${equipped?'equipped':''}"><div><strong>${escape(item.name)}${equipped?'<em>ISSUED</em>':''}</strong><p>${escape(item.description)}</p></div><button data-${action}="${item.id}" ${equipped||(!owned&&short)?'disabled':''}>${equipped?'Equipped':owned?'Equip':short?`Need ${money(short)}`:`Buy ${money(item.price)}`}</button></article>`;
 }).join('')}</div><footer>Equipment is kept. A fresh issue for every job.<br>Keep walking or right-drag the room to look around.</footer>`;
}
function contractView(){
 const job=getContract(offered),map=getContractMap(job.id);
 return `${heading('PAPERWORK / CURRENT OFFER',job.title,escape(job.client))}<div class="sh-contract-address">${escape(map.address)}</div><p class="sh-contract-copy">${escape(job.brief)}</p><ol>${job.steps.map(step=>`<li>${escape(step.label)}</li>`).join('')}<li>Return to the entrance and extract.</li></ol><div class="sh-fee"><span>On extraction</span><b>${money(job.baseFee)}</b></div><p class="sh-optional">Optional: ${escape(job.secondary.label)} · +${money(job.secondary.bonus)}</p><div class="sh-context-actions"><button class="sh-confirm" data-action="accept">${accepted===job.id?'Job accepted — close file':'Accept job'}</button><button data-action="next-job">Next job →</button></div><footer>Accept here. Leave through the street door.<br>Payment is due only when you return.</footer>`;
}
function pauseView(){return `${heading('BODYCAM / PAUSED','On hold.')}<div class="sh-pause-actions"><button class="sh-confirm" data-action="resume">Resume</button><button data-action="training">Exercises</button><button data-action="controls">Controls</button><button data-action="main-menu">Main menu</button></div><footer>The room is paused. Your equipment is saved on this device.</footer>`;}
function controlsView(){return `${heading('OPERATOR / CONTROLS','Know your kit')}<dl><dt>Move / sprint</dt><dd>WASD / Shift</dd><dt>Look / aim</dt><dd>Mouse / right mouse</dd><dt>Fire / reload</dt><dd>Left mouse / R</dd><dt>Interact / rebuild</dt><dd>E / hold E</dd><dt>Torch / lean</dt><dd>F / Z · C</dd><dt>Wipe visor</dt><dd>V (paintball)</dd><dt>Pause / mute</dt><dd>Esc / M</dd></dl><p class="sh-control-note">In the safehouse: walk to the desk for a contract, use the workbench for equipment, then leave through the street door. Gear up inside the van on arrival.<br><br>Shotguns load shell by shell. Fire to interrupt once a shell is seated. Right-drag looks if mouse capture is unavailable. Left/right turn; Page Up/Down look vertically; Home levels the view.</p><button data-action="back">← Back</button>`;}
function trainingView(){
 const classic=training==='classic',mode=classic?{name:'Classic Zombies',brief:'Hold Blackout House against infected waves. Buy weapons, open rooms and rebuild boarded windows for points.'}:TRAINING_MODES[training];
 const exercises=[{id:'paintball',name:'Paintball',detail:'Force-on-force / visor paint'},{id:'airsoft',name:'Airsoft Gun Game',detail:'Eight weapons / opposing trainees'},{id:'killhouse',name:'Kill House',detail:'Ten releases / live containment'},{id:'classic',name:'Classic Zombies',detail:'Boarded windows / wave survival'}];
 const href=classic?'?classic&game&night&zombies&autostart=1':`?mode=${training}&map=${arena}&difficulty=${difficulty}&autostart=1`;
 return `${heading('OFF DUTY / EXERCISES','Choose your drill')}<div class="sh-exercises" role="group" aria-label="Exercise">${exercises.map(m=>`<button data-exercise="${m.id}" aria-pressed="${training===m.id}"><strong>${m.name}</strong><small>${m.detail}</small></button>`).join('')}</div><p class="sh-control-note">${escape(mode.brief)}</p>${classic?'<div class="sh-fixed-arena">LOCATION / BLACKOUT HOUSE<br>Original service pistol · 500 starting points</div>':`<div class="sh-exercise-config"><label>Location<select id="sh-arena">${Object.values(LAYOUTS).map(m=>`<option value="${m.id}" ${m.id===arena?'selected':''}>${escape(m.name)}</option>`).join('')}</select></label><label>Opposition<select id="sh-difficulty">${Object.values(DIFFICULTIES).map(d=>`<option value="${d.id}" ${d.id===difficulty?'selected':''}>${escape(d.name)}</option>`).join('')}</select></label></div>`}<a class="sh-confirm sh-launch" href="${href}">Start ${escape(classic?'survival':training==='airsoft'?'Gun Game':training==='killhouse'?'containment':'Paintball')} →</a><button class="sh-back" data-action="back">← Back</button><footer>Issued exercise kit. Your contract and equipment are kept.</footer>`;
}
function fallbackView(){return `${heading('ROOM UNAVAILABLE','Safehouse unavailable')}<p class="sh-control-note">The room could not be displayed. Your account and equipment are still available.</p><div class="sh-pause-actions"><button data-fallback="contracts">Read current contract</button><button data-fallback="loadout">Check equipment</button>${accepted?'<button class="sh-confirm" data-action="depart">Leave for the job</button>':''}</div>`;}
function render(){
 panel.hidden=!view;panel.dataset.view=view??'room';panel.setAttribute?.('aria-label',view==='start'?'Main menu':view==='training'?'Exercises':view==='pause'?'Pause menu':'Operator interface');document.body.classList.toggle('sh-paused',paused);document.body.classList.toggle('sh-panel-open',!!view);document.body.dataset.station=station??'room';
 if(view)panel.innerHTML=view==='start'?startView():view==='workbench'?benchView():view==='contracts'?contractView():view==='controls'?controlsView():view==='training'?trainingView():view==='unavailable'?fallbackView():pauseView();
 updatePrompt();
}
function closePanel(){view=unavailable?'unavailable':null;station=null;paused=unavailable;scene?.setContext?.(null);render();(unavailable?panel:canvas).focus({preventScroll:true});}
function openStation(id){
 if(id==='pause'){pause();return;}
 if(id==='door'){depart();return;}
 if(!['shop','loadout','contracts'].includes(id))return;
 paused=unavailable;station=id;view=id==='contracts'?'contracts':'workbench';scene?.setContext?.(id);scene?.unlock?.();render();panel.focus({preventScroll:true});
}
function pause(){if(paused)return;paused=true;station=null;view='pause';scene?.setContext?.(null);scene?.leave();render();panel.focus({preventScroll:true});}
function back(){if(unavailable){roomUnavailable();return;}if(!paused){closePanel();return;}if(view==='pause'){resume();return;}view=parentView;render();panel.focus({preventScroll:true});}
function mainMenu(){paused=true;station=null;view='start';parentView='start';scene?.setContext?.(null);scene?.leave();render();panel.focus({preventScroll:true});}
function resume(){if(unavailable){roomUnavailable();return;}paused=false;view=null;station=null;render();if(scene?.enter({capture:true})===false)roomUnavailable();}
function acceptJob(){if(accepted===offered){closePanel();return;}accepted=offered;storeAccepted();updateObjective();closePanel();announce(`Job accepted. Leave through the door for ${getContractMap(accepted).name}.`);}
function nextJob(){const index=CONTRACTS.findIndex(c=>c.id===offered);offered=CONTRACTS[(index+1)%CONTRACTS.length].id;accepted=null;storeAccepted();updateObjective();render();}
function depart(){
 if(!accepted){announce('Read the current contract at the desk first.');return;}
 const url=contractURL(getContract(accepted));accepted=null;storeAccepted();scene?.leave();location.assign(url);
}
function transact(kind,id){
 const item=getItem(id);if(!isFieldAvailable(item))return;
 const current=loadContractLedger(),result=kind==='purchase'?purchaseItem(current,id):equipItem(current,id);
 if(!result.ok){ledger=current;render();announce(result.reason==='insufficient-funds'?`You need ${money(Math.max(0,item.price-ledger.cash))} more.`:result.reason==='not-owned'?'This item is not owned.':`${item.name} is already ${result.reason==='already-owned'?'owned':'equipped'}.`);return;}
 if(!saveContractLedger(undefined,result.ledger)){ledger=current;render();announce('Equipment could not be saved. No credits spent.');return;}
 ledger=result.ledger;scene?.setLoadout(resolveLoadout(ledger));render();announce(`${item.name} ${kind==='purchase'?'purchased and equipped':'equipped'}.`);
}
function refresh(){ledger=loadContractLedger();scene?.setLoadout(resolveLoadout(ledger));render();}
function roomUnavailable(){unavailable=true;paused=true;view='unavailable';station=null;render();}
document.addEventListener('click',event=>{
 const button=event.target.closest('button');if(!button||button.disabled)return;
 const d=button.dataset;
 if(d.exercise&&(TRAINING_MODES[d.exercise]||d.exercise==='classic')){training=d.exercise;storeExerciseChoice();render();return;}
 if(d.category){category=d.category;render();return;}
 if(d.purchase){transact('purchase',d.purchase);return;}if(d.equip){transact('equip',d.equip);return;}
 if(d.fallback&&unavailable){openStation(d.fallback);return;}
 if(d.action==='enter-room')resume();if(d.action==='back')back();if(d.action==='main-menu')mainMenu();
 if(d.action==='pause')pause();if(d.action==='resume')resume();if(d.action==='close')closePanel();
 if(d.action==='accept')acceptJob();if(d.action==='next-job')nextJob();if(d.action==='depart'&&unavailable)depart();
 if(d.action==='controls'||d.action==='training'){parentView=view==='start'?'start':'pause';view=d.action;render();panel.focus({preventScroll:true});}
});
document.addEventListener('keydown',event=>{if(event.code==='Escape'&&paused){event.preventDefault();event.stopPropagation();if(view==='start')return;back();}});
document.addEventListener('change',event=>{
 const {id,value}=event.target;if(id==='sh-training'&&TRAINING_MODES[value])training=value;else if(id==='sh-arena'&&LAYOUTS[value])arena=value;else if(id==='sh-difficulty'&&DIFFICULTIES[value])difficulty=value;else return;storeExerciseChoice();render();document.getElementById(id)?.focus({preventScroll:true});
});
window.addEventListener('pageshow',()=>{refresh();if(scene&&!paused&&!unavailable)scene.enter({capture:false});});window.addEventListener('storage',event=>{if(!event.key||['quarantine.contractor.v1','quarantine.operator.v1'].includes(event.key))refresh();});
window.addEventListener('blur',()=>{if(scene&&!unavailable)pause();});
window.addEventListener('pagehide',()=>scene?.leave());
updateObjective();render();
createSafehouseScene(canvas,{
 onStation:openStation,
 onNearby:near=>{nearby=near;updatePrompt();},
 onContextExit:()=>{if(!paused)closePanel();},
 onCapture:locked=>{captured=locked;updatePrompt();},
 onUnavailable:roomUnavailable,
 onReady:()=>{if(scene&&unavailable){unavailable=false;resume();}},
}).then(api=>{scene=api;scene.setLoadout(resolveLoadout(ledger));updateObjective();if(!paused&&scene.enter({capture:false})===false)roomUnavailable();}).catch(error=>{roomUnavailable();console.warn('Safehouse room unavailable.',error);});
