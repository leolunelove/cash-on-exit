// Building contracts are independent of the renderer and the training profile.
// Interactions and combat confirm facts here; this module owns only the job
// sequence, extraction and the contractor's local accounts.
import {normalizeEquipment} from './equipment.js';
export const CONTRACT_LEDGER_KEY='quarantine.contractor.v1';
export const CONTRACTS=[
 {id:'past-due',title:'Past Due',client:'Morrow Credit',type:'DEBT COLLECTION',location:'Morrow Court / residential floor',duration:'2–3 MIN',parSeconds:180,baseFee:650,
  brief:'Owen Rusk missed his last three payments. He is still in his apartment at Morrow Court. Find him, collect the outstanding balance and leave with the money.',
  steps:[{id:'locate-debtor',label:'Find Owen Rusk',detail:'Find Rusk in the living room.'},{id:'collect-debt',label:'Collect the outstanding debt',detail:'Take the payment and return to the entrance.'}],
  secondary:{id:'collateral',label:'Recover the pledged watch',detail:'Morrow will pay extra for the collateral left in the building.',bonus:150}},
 {id:'final-notice',title:'Final Notice',client:'Private retainer / V. Shaw',type:'TARGET REMOVAL',location:'Bell & Finch / records room',duration:'3–4 MIN',parSeconds:240,baseFee:1100,
  brief:'The client wants Jonas Vale removed. Read the identification packet first. Vale is armed. Confirm the right person, finish the job and bring back proof.',
  steps:[{id:'verify-target',label:'Read the target identification',detail:'Confirm Jonas Vale against the client’s packet.'},{id:'eliminate-target',label:'Eliminate Jonas Vale',detail:'Locate the armed target in the records room.'},{id:'collect-proof',label:'Collect proof of completion',detail:'Recover Vale’s identification before extracting.'}],
  secondary:{id:'contact-book',label:'Recover the contact book',detail:'The client has offered a separate fee for Vale’s address book.',bonus:250}},
 {id:'vacant-possession',title:'Vacant Possession',client:'Harrow Property Services',type:'INFECTED CLEARANCE',location:'Northline Clinic / ground floor',duration:'3–4 MIN',parSeconds:240,baseFee:900,
  brief:'The owner needs six infected occupants cleared before the survey team enters. Search the building, clear the infestation and confirm the purge at the service panel.',
  steps:[{id:'clear-infected',label:'Clear six infected occupants',detail:'The contracted count is six. Search every side room.'},{id:'confirm-purge',label:'Confirm the purge',detail:'Log the clearance at the service panel.'}],
  secondary:{id:'restore-power',label:'Restore the service breaker',detail:'A working supply lets the surveyors start immediately.',bonus:180}},
 {id:'lost-property',title:'Lost Property',client:'Northline Medical',type:'PROPERTY RECOVERY',location:'Northline Clinic / consulting rooms',duration:'2–3 MIN',parSeconds:180,baseFee:750,
  brief:'A courier fled infected occupants at Northline Clinic and left a sealed medical case. Northline wants it returned intact. Locate it, take possession and get back to the entrance.',
  steps:[{id:'recover-case',label:'Recover the sealed medical case',detail:'Search Consulting 01. Keep the seals intact.'}],
  secondary:{id:'manifest',label:'Recover the shipping manifest',detail:'The paperwork is worth an additional recovery fee.',bonus:150}},
 {id:'last-tenant',title:'The Last Tenant',client:'Elise Mercer',type:'PERSON RECOVERY',location:'Holloway Motor Lodge / Room 04',duration:'3–4 MIN',parSeconds:240,baseFee:850,
  brief:'Ada Mercer is still in Room 04 at Holloway Motor Lodge while infected guests roam the corridor. Her daughter has paid for an escort. Find Ada and bring her to the entrance alive.',
  steps:[{id:'locate-tenant',label:'Find Ada Mercer alive',detail:'Check Room 04 and establish contact.'},{id:'escort-tenant',label:'Escort Ada to the exit',detail:'Keep the route clear and stay close enough for her to follow.'}],
  secondary:{id:'photograph',label:'Recover the family photograph',detail:'Ada asked that it not be left behind.',bonus:200}},
 {id:'paper-trail',title:'Paper Trail',client:'Bell & Finch / private retainer',type:'DOCUMENT DISPOSAL',location:'Whitewash Laundry / staff office',duration:'2–3 MIN',parSeconds:180,baseFee:950,
  brief:'The client kept a second set of accounts at Whitewash Laundry. Recover the ledger from the staff office, destroy the document cache in the boiler room and leave no loose paperwork.',
  steps:[{id:'recover-ledger',label:'Recover the account ledger',detail:'Recover the original book from the staff office.'},{id:'destroy-cache',label:'Destroy the incriminating cache',detail:'Confirm the boiler-room cache has been destroyed before leaving.'}],
  secondary:{id:'burner',label:'Recover the client’s burner phone',detail:'A separate fee is attached to its return.',bonus:200}},
].map(job=>Object.freeze({...job,fee:job.baseFee,steps:Object.freeze(job.steps.map(Object.freeze)),secondary:Object.freeze(job.secondary)}));
export function getContract(id){return CONTRACTS.find(job=>job.id===id)??CONTRACTS[0];}
export function contractURL(job){return `?contract=${getContract(typeof job==='string'?job:job?.id).id}&game&night&zombies`;}
const validContract=id=>CONTRACTS.some(job=>job.id===id);
const finite=(value,max=Number.MAX_SAFE_INTEGER)=>typeof value==='number'&&Number.isFinite(value)?Math.max(0,Math.min(max,value)):0;
const count=value=>Math.floor(finite(value,1e7));
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
let sequence=0;
const uniqueID=()=>globalThis.crypto?.randomUUID?.()??`contract-${Date.now().toString(36)}-${(++sequence).toString(36)}`;
const live=state=>state==='active'||state==='extracting';

export class ContractRun{
 constructor(job='past-due',{id=uniqueID()}={}){
  this.job=getContract(typeof job==='string'?job:job?.id);this.id=typeof id==='string'&&id.length?id:uniqueID();
  this.state='briefing';this.seconds=0;this.kills=0;this.shots=0;this.hits=0;this.hp=100;
  this.completed=[];this.secondaryDone=false;this.noise=0;this.extraction=0;this.extractionDuration=2;this.report=null;
 }
 get currentStep(){return this.job.steps[this.completed.length]??null;}
 get objectiveDone(){return this.completed.length===this.job.steps.length;}
 start(){if(this.state!=='briefing')return false;this.state='active';return true;}
 update(dt){
  if(!live(this.state)||!Number.isFinite(dt)||dt<=0)return;
  const elapsed=finite(dt,60);this.seconds+=elapsed;this.noise=Math.max(0,this.noise-elapsed*3);
  if(this.state==='extracting'){
   this.extraction=Math.min(this.extractionDuration,this.extraction+elapsed);
   if(this.extraction>=this.extractionDuration){this.state='complete';this.report=this.makeReport(true);}
  }
 }
 recordShot(hit=false){if(!live(this.state))return false;this.shots++;if(hit===true)this.hits++;this.noise=Math.min(100,this.noise+12);return true;}
 recordHit(){if(!live(this.state)||this.hits>=this.shots)return false;this.hits++;return true;}
 recordKill(amount=1){if(!live(this.state))return false;const n=count(amount);if(!n)return false;this.kills+=n;return true;}
 damage(amount){
  if(!live(this.state)||!Number.isFinite(amount)||amount<=0)return false;
  this.hp=Math.max(0,this.hp-amount);if(this.hp===0)this.fail('Operator lost.');return true;
 }
 completeStep(id){if(this.state!=='active'||this.currentStep?.id!==id)return false;this.completed.push(id);return true;}
 completeSecondary(){if(this.state!=='active'||this.secondaryDone)return false;this.secondaryDone=true;return true;}
 beginExtraction(){
  if(this.state!=='active'||!this.objectiveDone||this.hp<=0)return false;
  this.extraction=0;this.state='extracting';return true;
 }
 cancelExtraction(){if(this.state!=='extracting')return false;this.extraction=0;this.state='active';return true;}
 fail(reason='Contract failed.'){
  if(!live(this.state))return false;
  this.state='failed';this.extraction=0;this.report=this.makeReport(false,typeof reason==='string'?reason.slice(0,160):'Contract failed.');return true;
 }
 makeReport(success,reason=''){
  const onTime=this.seconds<=this.job.parSeconds,secondary=success&&this.secondaryDone;
  const fee=success?this.job.baseFee:0;
  const secondaryBonus=secondary?this.job.secondary.bonus:0,timeBonus=success&&onTime?Math.round(fee*.15):0;
  const bonus=secondaryBonus+timeBonus;
  return Object.freeze({id:this.id,contractId:this.job.id,success,fee,bonus,secondaryBonus,timeBonus,total:fee+bonus,seconds:this.seconds,kills:this.kills,shots:this.shots,hits:this.hits,accuracy:this.shots?Math.min(100,Math.round(this.hits/this.shots*100)):0,secondary,grade:success?(secondary&&onTime&&this.hp>=50?'S':secondary||onTime?'A':'B'):'FAILED',reason});
 }
}

const freshLedger=()=>({version:1,revision:0,cash:0,completed:[],recent:[],best:{},settled:[],...normalizeEquipment()});
function cleanReport(raw){
 if(!object(raw)||typeof raw.id!=='string'||!raw.id.length||raw.id.length>160||!validContract(raw.contractId))return null;
 const job=getContract(raw.contractId),success=raw.success===true,seconds=finite(raw.seconds),secondary=success&&raw.secondary===true;
 // Recalculate money from the catalogue, never from a stored total or caller-
 // supplied payout. A failed job can be recorded but cannot receive a fee.
 const fee=success?job.baseFee:0,secondaryBonus=secondary?job.secondary.bonus:0,timeBonus=success&&seconds<=job.parSeconds?Math.round(fee*.15):0;
 const shots=count(raw.shots),hits=Math.min(shots,count(raw.hits)),bonus=secondaryBonus+timeBonus;
 return {id:raw.id,contractId:job.id,success,fee,bonus,secondaryBonus,timeBonus,total:fee+bonus,seconds,kills:count(raw.kills),shots,hits,accuracy:shots?Math.round(hits/shots*100):0,secondary,grade:success&&['S','A','B'].includes(raw.grade)?raw.grade:success?'B':'FAILED',reason:typeof raw.reason==='string'?raw.reason.slice(0,160):''};
}
export function normalizeContractLedger(raw){
 const ledger=freshLedger();if(!object(raw)||raw.version!==1)return ledger;
 ledger.cash=count(raw.cash);
 ledger.revision=Math.floor(finite(raw.revision));
 Object.assign(ledger,normalizeEquipment(raw));
 ledger.completed=[...new Set(Array.isArray(raw.completed)?raw.completed.filter(validContract):[])];
 ledger.settled=[...new Set(Array.isArray(raw.settled)?raw.settled.filter(id=>typeof id==='string'&&id.length>0&&id.length<=160):[])];
 if(Array.isArray(raw.recent)){
  const ids=new Set();for(const entry of raw.recent){const report=cleanReport(entry);if(!report||ids.has(report.id))continue;ids.add(report.id);ledger.recent.push(report);if(!ledger.settled.includes(report.id))ledger.settled.push(report.id);if(ledger.recent.length===20)break;}
 }
 if(object(raw.best))for(const [key,entry]of Object.entries(raw.best)){const report=cleanReport(entry);if(validContract(key)&&report?.success&&report.contractId===key)ledger.best[key]=report;}
 return ledger;
}
export function loadContractLedger(storage){
 try{storage??=globalThis.localStorage;return normalizeContractLedger(JSON.parse(storage.getItem(CONTRACT_LEDGER_KEY)));}catch{return freshLedger();}
}
export function saveContractLedger(storage,ledger){
 try{storage??=globalThis.localStorage;storage.setItem(CONTRACT_LEDGER_KEY,JSON.stringify(normalizeContractLedger(ledger)));return true;}catch{return false;}
}
export function fileContract(ledger,report){
 const next=normalizeContractLedger(ledger),r=cleanReport(report);
 if(!r)return {ledger:next,paid:0,duplicate:false,invalid:true};
 if(next.settled.includes(r.id))return {ledger:next,paid:0,duplicate:true};
 next.revision=Math.min(Number.MAX_SAFE_INTEGER,next.revision+1);next.settled.push(r.id);next.cash=Math.min(1e7,next.cash+r.total);next.recent.unshift(r);next.recent=next.recent.slice(0,20);
 if(r.success){
  if(!next.completed.includes(r.contractId))next.completed.push(r.contractId);
  const old=next.best[r.contractId];if(!old||r.total>old.total||(r.total===old.total&&r.seconds<old.seconds))next.best[r.contractId]=r;
 }
 return {ledger:next,paid:r.total,duplicate:false};
}
