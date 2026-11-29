import {TRAINING_MODES} from './training-modes.js';
import {LAYOUTS,layoutPreview} from './arena-layouts.js';
import {loadCareer,rankFor,nextAssignment,ASSIGNMENTS,assignmentURL} from './career.js';
import {CONTRACTS,getContract,contractURL,loadContractLedger} from './contract-rules.js';
import {createOperationsScene} from './operations-scene.js';
import './operations.css';

let profile=loadCareer(),rank=rankFor(profile.xp),assignment=nextAssignment(profile),ledger=loadContractLedger();
let selected='paintball',map='warehouse',difficulty='regular',page=new URLSearchParams(location.search).get('tab')==='training'?'training':'contracts',selectedContract=CONTRACTS[0].id;
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=value=>`${Math.max(0,Number(value)||0).toLocaleString()} CR`;
const duration=seconds=>`${Math.floor((Number(seconds)||0)/60)}:${String(Math.floor((Number(seconds)||0)%60)).padStart(2,'0')}`;
const jobType=type=>String(type).replace(/[-_]/g,' ').toUpperCase();
const jobName=id=>CONTRACTS.find(c=>c.id===id)?.title??'Contract';
function contractIcon(index){
 const paths=[
  '<path d="M8 7h15v20H8zM12 12h7M12 16h5M12 21h7"/><path d="M23 11h4v20H12v-4"/>',
  '<circle cx="18" cy="18" r="10"/><circle cx="18" cy="18" r="4"/><path d="M18 3v5M18 28v5M3 18h5M28 18h5"/>',
  '<path d="M7 29V9l11-5 11 5v20M12 29V15h12v14M4 29h28M15 11h6M15 20h6M18 17v6"/>',
  '<path d="M7 12l11-6 11 6v15l-11 5-11-5zM7 12l11 6 11-6M18 18v14M12 9l11 6v7"/>',
  '<circle cx="13" cy="10" r="4"/><path d="M6 28v-9q0-4 7-4t7 4v9M10 29v-8M16 29v-8"/><path d="M24 8l7 3v7q-1 6-7 9l-4-4M24 12v9"/>',
  '<path d="M11 5h14v24H8V8zM12 12h9M12 17h9M12 22h5"/><path d="M24 21l7 7M24 28l7-7M5 32h22"/>'
 ];
 return `<svg viewBox="0 0 36 36" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="square" stroke-linejoin="miter">${paths[index%paths.length]}</svg>`;
}

document.title='Quarantine — Private Contract Services';document.body.className='operations';
for(const child of [...document.body.children])if(child.tagName!=='SCRIPT')child.remove();
document.body.innerHTML=`<canvas id="operations-view" aria-label="Private contractor equipment room"></canvas><div class="ops-grain"></div><main id="operations"><header><a class="ops-brand" href="?hub">QUARANTINE<span>PRIVATE CONTRACT SERVICES</span></a><div class="ops-identity"><span class="ops-license">LICENSED PRIVATE HIRE / 4417</span><strong id="ops-balance"></strong><span id="ops-completed"></span></div></header><nav aria-label="Dispatch"><button data-page="contracts" class="active">CONTRACTS</button><button data-page="training">TRAINING</button><button data-page="assignments">ASSIGNMENTS <small>${profile.completed.length}/9</small></button><button data-page="record">RECORDS</button></nav><section id="ops-content"></section><footer><span>PRIVATE DISPATCH / LOCAL BUILD 03</span><span>WASD + MOUSE / HEADPHONES RECOMMENDED</span><a href="?game&night&zombies">OPEN SURVIVAL</a></footer></main>`;
const content=document.getElementById('ops-content');
function renderContracts(){
 const job=getContract(selectedContract),completed=new Set(ledger.completed),index=CONTRACTS.findIndex(c=>c.id===job.id);
 return `<div class="ops-contract-heading"><div><p class="ops-kicker">PRIVATE CLIENTS / AVAILABLE WORK</p><h1>BUILDINGS DON'T<br>CLEAR THEMSELVES.</h1><p>Small buildings. Specific problems. Payment on extraction.</p></div><div class="ops-license-card"><span>ON THE BOOKS</span><strong>IN. OUT. PAID.</strong><small>Licensed private hire.<br>Read the brief. Bring the right kit.</small></div></div><div class="ops-contract-board"><div class="ops-job-list" role="group" aria-label="Available contracts">${CONTRACTS.map((c,i)=>`<button class="ops-job ${c.id===selectedContract?'selected':''}" data-contract="${escape(c.id)}" aria-pressed="${c.id===selectedContract}"><div class="ops-job-top">${contractIcon(i)}<span>${escape(jobType(c.type))}</span>${completed.has(c.id)?'<b class="ops-job-settled">SETTLED</b>':''}</div><strong>${escape(c.title)}</strong><span class="ops-job-client">${escape(c.client)}</span><div class="ops-job-bottom"><b>${money(c.baseFee)}</b><span>${escape(c.duration??'2–4 MIN')}</span></div></button>`).join('')}</div><article class="ops-contract-brief" aria-label="Selected contract brief"><div class="ops-brief-heading"><span>CLIENT BRIEF</span><span>Q / ${String(index+1).padStart(3,'0')}</span></div><div class="ops-brief-title"><div><p class="ops-kicker">${escape(job.client)}</p><h2>${escape(job.title)}</h2></div>${contractIcon(index)}</div><p class="ops-job-description">${escape(job.brief)}</p><div class="ops-address"><span>PROPERTY</span><strong>${escape(job.location)}</strong><span>${escape(job.duration??'2–4 MIN')}</span></div><ol class="ops-job-objectives">${job.steps.map(step=>`<li><span></span><div><strong>${escape(step.label)}</strong>${step.detail?`<small>${escape(step.detail)}</small>`:''}</div></li>`).join('')}</ol><div class="ops-job-bonus"><div><span>OPTIONAL / +${money(job.secondary.bonus)}</span><strong>${escape(job.secondary.label)}</strong></div><p>${escape(job.secondary.detail)}</p></div><div class="ops-job-payment"><span>CONTRACT FEE<strong>${money(job.baseFee)}</strong></span><small>Optional bonus on completion.<br>Extract within ${duration(job.parSeconds)} for +15%.</small></div><a class="ops-launch" href="${escape(contractURL(job))}">ACCEPT CONTRACT</a><p class="ops-contract-footnote">A short job. The building is yours to deal with.</p></article></div>`;
}
function renderTraining(){
 const mode=TRAINING_MODES[selected];
 return `<div class="ops-intro"><p class="ops-kicker">BETWEEN JOBS / PRACTICE FACILITIES</p><h1>KEEP YOUR<br>HAND IN.</h1><p>Practice with paint, work through the replicas, or face live specimens.</p></div><div class="ops-deployment"><div class="ops-mode-list">${['paintball','airsoft','killhouse'].map(id=>`<button class="ops-mode ${selected===id?'selected':''}" data-mode="${id}"><span class="ops-mode-code">${TRAINING_MODES[id].field}</span><span><strong>${id==='paintball'?'CONTACT DRILL':id==='airsoft'?'GUN GAME':'KILL HOUSE'}</strong><small>${id==='paintball'?'PAINTBALL / FORCE ON FORCE':id==='airsoft'?'AIRSOFT / WEAPON PRACTICE':'LIVE SPECIMENS / TEN RELEASES'}</small></span><b>${selected===id?'SELECTED':'SELECT'}</b></button>`).join('')}</div><div class="ops-brief"><div class="ops-map-art">${layoutPreview(LAYOUTS[map])}</div><div><p class="ops-kicker">PRACTICE BRIEF</p><h2>${mode.name}</h2><p>${mode.brief}</p></div><div class="ops-config"><label>ARENA<select id="ops-map">${Object.values(LAYOUTS).map(m=>`<option value="${m.id}" ${map===m.id?'selected':''}>${m.name}</option>`).join('')}</select></label><fieldset><legend>OPPOSITION</legend>${['recruit','regular','veteran'].map(d=>`<button data-difficulty="${d}" aria-pressed="${d===difficulty}" class="${d===difficulty?'selected':''}">${d}</button>`).join('')}</fieldset></div><a class="ops-launch" href="?mode=${selected}&map=${map}&difficulty=${difficulty}">ENTER PRACTICE</a><p class="ops-mode-note">${selected==='paintball'?'Right mouse: focus / V: wipe visor':selected==='airsoft'?'One elimination advances your weapon':'1–8: select weapon / J K L: rearm support'}</p></div></div><div class="ops-next"><span>NEXT TRAINING ASSIGNMENT</span>${assignment?`<strong>${assignment.title}</strong><p>${assignment.target} / +${assignment.reward} XP</p><a href="${assignmentURL(assignment)}">BEGIN ASSIGNMENT</a>`:'<strong>All assessments filed</strong><p>All nine assignments complete. Improve your personal records.</p>'}</div>`;
}
function renderAssignments(){
 return `<div class="ops-section-head"><p class="ops-kicker">PRACTICE TRACK / ${profile.completed.length} OF 9 COMPLETE</p><h1>BE READY FOR<br>THE NEXT JOB.</h1><p>Work through the nine assessments in order. Contracts and free practice are always available.</p></div><div class="ops-assignments">${ASSIGNMENTS.map((a,i)=>{const done=profile.completed.includes(a.id),current=assignment?.id===a.id;return `<article class="${done?'complete':current?'current':'locked'}"><div class="ops-assignment-index">${String(i+1).padStart(2,'0')}</div><div><p class="ops-kicker">${done?'FILED':current?'CURRENT ASSIGNMENT':'PENDING'} / ${a.difficulty.toUpperCase()}</p><h2>${a.title}</h2><p>${a.brief}</p><small>${LAYOUTS[a.map]?.name??a.map} / ${a.target} / +${a.reward} XP</small></div>${current?`<a href="${assignmentURL(a)}">ENTER</a>`:done?'<span class="ops-seal">QUALIFIED</span>':'<span class="ops-pending">COMPLETE PREVIOUS ASSESSMENT</span>'}</article>`;}).join('')}</div>`;
}
function renderRecords(){
 const records=Object.values(profile.records),wins=records.reduce((s,r)=>s+r.wins,0),runs=records.reduce((s,r)=>s+r.runs,0),latest=profile.runs;
 const jobs=ledger.recent??[],completed=ledger.completed??[];
 return `<div class="ops-section-head"><p class="ops-kicker">PRIVATE HIRE / CLEANER 4417</p><h1>THE BOOKS.</h1><p>Contract payments and training records are saved in this browser on this device.</p></div><section class="ops-ledger"><div class="ops-ledger-balance"><span>CONTRACT EARNINGS</span><strong>${money(ledger.cash)}</strong><p>${completed.length} OF ${CONTRACTS.length} JOBS COMPLETED</p></div><div class="ops-ledger-jobs"><h2>Client invoices</h2>${jobs.length?jobs.slice(0,6).map(r=>`<div><span>${escape(jobName(r.contractId))}<small>${r.success?'SETTLED':'UNFINISHED'} / ${duration(r.seconds)}</small></span><span class="ops-invoice-grade">${escape(r.grade??'—')}</span><strong>${money(r.total)}</strong></div>`).join(''):'<p>No invoices yet. Complete a contract and extract to get paid.</p>'}</div></section><div class="ops-record-divider"><p class="ops-kicker">PRACTICE RECORD / SEPARATE FROM CLIENT PAYMENTS</p><h2>${rank.name}</h2></div><div class="ops-record"><div class="ops-rank"><span>TRAINING LEVEL ${rank.level}</span><strong>${profile.xp.toLocaleString()} <small>XP</small></strong><progress max="${rank.next?rank.next-rank.floor:1}" value="${rank.next?profile.xp-rank.floor:1}"></progress><p>${rank.next?`${rank.next-profile.xp} XP to next level`:'Maximum training level earned'}</p><div class="ops-record-numbers"><div><b>${runs}</b>EXERCISES</div><div><b>${wins}</b>QUALIFICATIONS</div><div><b>${profile.completed.length}/9</b>ASSIGNMENTS</div></div></div><div class="ops-medals"><p class="ops-kicker">COMMENDATIONS</p>${profile.medals.length?profile.medals.map(m=>`<span>${escape(m)}</span>`).join(''):'<p>Complete exercises, hold a five-elimination streak, or qualify without a redeployment to earn commendations.</p>'}</div></div><div class="ops-history"><h2>Recent practice reports</h2>${latest.length?latest.slice(0,8).map(r=>`<div><span>${TRAINING_MODES[r.mode]?.name??'Exercise'}<small>${LAYOUTS[r.map]?.name??escape(r.map)} / ${escape(r.difficulty)}</small></span><b>${r.won?'QUALIFIED':'FILED'}</b><span>${r.tags} CONFIRMED</span><strong>+${r.earned} XP</strong></div>`).join(''):'<p>No practice reports filed.</p>'}</div>`;
}
function render(){
 profile=loadCareer();rank=rankFor(profile.xp);assignment=nextAssignment(profile);ledger=loadContractLedger();
 document.getElementById('ops-balance').textContent=money(ledger.cash);
 document.getElementById('ops-completed').textContent=`${ledger.completed.length} / ${CONTRACTS.length} JOBS COMPLETED`;
 document.querySelector('[data-page="assignments"] small').textContent=`${profile.completed.length}/9`;
 document.querySelectorAll('[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
 content.innerHTML=page==='contracts'?renderContracts():page==='training'?renderTraining():page==='assignments'?renderAssignments():renderRecords();
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.page)page=b.dataset.page;
 if(b.dataset.mode)selected=b.dataset.mode;
 if(b.dataset.difficulty)difficulty=b.dataset.difficulty;
 if(b.dataset.contract)selectedContract=b.dataset.contract;
 const focusKey=b.dataset.contract?['contract',b.dataset.contract]:b.dataset.difficulty?['difficulty',b.dataset.difficulty]:b.dataset.mode?['mode',b.dataset.mode]:null;
 render();if(focusKey)document.querySelector(`[data-${focusKey[0]}="${focusKey[1]}"]`)?.focus({preventScroll:true});
});
document.addEventListener('change',e=>{if(e.target.id==='ops-map'){map=e.target.value;render();document.getElementById('ops-map')?.focus({preventScroll:true});}});
window.addEventListener('pageshow',()=>render());window.addEventListener('storage',()=>render());render();
createOperationsScene(document.getElementById('operations-view')).catch(e=>{document.getElementById('operations-view').hidden=true;console.warn('Equipment-room preview unavailable',e);});
