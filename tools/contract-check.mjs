import test from 'node:test';
import assert from 'node:assert/strict';
import {CONTRACTS,CONTRACT_LEDGER_KEY,getContract,contractURL,ContractRun,loadContractLedger,saveContractLedger,fileContract} from '../src/contract-rules.js';

function storage(initial=null){let data=initial;return {getItem:key=>key===CONTRACT_LEDGER_KEY?data:null,setItem(key,value){assert.equal(key,CONTRACT_LEDGER_KEY);data=value;}};}
const empty=()=>loadContractLedger(storage());
function finish(id='past-due',options={}){
 const run=new ContractRun(id,{id:options.id??'test-'+id});run.start();
 run.update(options.seconds??60);if(options.secondary)run.completeSecondary();
 for(const step of run.job.steps)assert.equal(run.completeStep(step.id),true);
 assert.equal(run.beginExtraction(),true);run.update(2);return run;
}

test('six contract briefs expose valid launch routes and usable objective IDs',()=>{
 assert.equal(CONTRACTS.length,6);assert.equal(new Set(CONTRACTS.map(j=>j.id)).size,6);
 for(const job of CONTRACTS){
  assert.ok(job.steps.length>=1&&job.steps.length<=3);assert.equal(new Set(job.steps.map(s=>s.id)).size,job.steps.length);
  assert.ok(job.client&&job.brief&&job.secondary.label);assert.ok(job.parSeconds>=120&&job.parSeconds<=240);
  const query=new URLSearchParams(contractURL(job));assert.equal(query.get('contract'),job.id);assert.ok(query.has('game'));assert.ok(query.has('night'));assert.ok(query.has('zombies'));
 }
 assert.equal(getContract('unknown').id,'past-due');
});

test('a contract remains in briefing until started and accepts only its current objective',()=>{
 const run=new ContractRun('final-notice',{id:'ordered'});
 assert.equal(run.state,'briefing');assert.equal(run.currentStep.id,'verify-target');assert.equal(run.completeStep('verify-target'),false);
 run.update(10);assert.equal(run.seconds,0);assert.equal(run.recordShot(),false);assert.equal(run.damage(50),false);
 assert.equal(run.start(),true);assert.equal(run.start(),false);assert.equal(run.beginExtraction(),false);
 assert.equal(run.completeStep('collect-proof'),false);assert.equal(run.completeStep('verify-target'),true);assert.equal(run.completeStep('verify-target'),false);
 assert.equal(run.currentStep.id,'eliminate-target');assert.equal(run.objectiveDone,false);
 assert.equal(run.completeStep('eliminate-target'),true);assert.equal(run.completeStep('collect-proof'),true);assert.equal(run.objectiveDone,true);assert.equal(run.currentStep,null);
});

test('interrupted extraction must be held again for a full two seconds',()=>{
 const run=new ContractRun('lost-property');run.start();run.completeStep('recover-case');
 assert.equal(run.beginExtraction(),true);run.update(1.4);assert.equal(run.state,'extracting');assert.equal(run.report,null);
 assert.equal(run.cancelExtraction(),true);assert.equal(run.extraction,0);run.update(3);assert.equal(run.state,'active');
 run.beginExtraction();run.update(1.9);assert.equal(run.report,null);run.update(.1);
 assert.equal(run.state,'complete');assert.equal(run.report.success,true);assert.equal(run.report.id,run.id);
});

test('successful jobs pay base fee, optional recovery fee and a separately reported par bonus',()=>{
 const run=finish('past-due',{secondary:true});
 const report=run.report;assert.equal(report.fee,650);assert.equal(report.secondaryBonus,150);assert.equal(report.timeBonus,98);assert.equal(report.bonus,248);assert.equal(report.total,898);assert.equal(report.grade,'S');
 assert.equal(run.completeSecondary(),false);assert.equal(run.fail('late failure'),false);const before={...report};run.update(40);assert.deepEqual(run.report,before);
});

test('exceeding par time remains playable and loses only the speed bonus',()=>{
 const run=new ContractRun('lost-property');run.start();for(let i=0;i<8;i++)run.update(60);
 assert.equal(run.state,'active');assert.equal(run.report,null);run.completeStep('recover-case');run.beginExtraction();run.update(2);
 assert.equal(run.report.success,true);assert.equal(run.report.fee,run.job.baseFee);assert.equal(run.report.timeBonus,0);assert.equal(run.report.bonus,0);assert.equal(run.report.grade,'B');
});

test('operator loss and explicit objective failure settle immediately with no payment',()=>{
 const run=new ContractRun('last-tenant');run.start();run.completeSecondary();run.damage(30);assert.equal(run.hp,70);assert.equal(run.report,null);
 run.damage(80);assert.equal(run.hp,0);assert.equal(run.state,'failed');assert.equal(run.report.success,false);assert.equal(run.report.total,0);assert.equal(run.report.grade,'FAILED');
 const report=run.report;assert.equal(run.fail('again'),false);assert.equal(run.beginExtraction(),false);run.update(20);assert.equal(run.report,report);
 const target=new ContractRun('final-notice');target.start();assert.equal(target.fail('Wrong target.'),true);assert.equal(target.report.reason,'Wrong target.');
 const filed=fileContract(empty(),run.report);assert.equal(filed.paid,0);assert.equal(filed.ledger.cash,0);assert.deepEqual(filed.ledger.completed,[]);assert.equal(filed.ledger.recent.length,1);
});

test('combat statistics, bounded noise and optional objective are recorded once',()=>{
 const run=new ContractRun('vacant-possession');run.start();
 run.recordShot(true);run.recordShot(false);assert.equal(run.recordHit(),true);assert.equal(run.recordHit(),false);
 for(let i=0;i<15;i++)run.recordShot();assert.equal(run.noise,100);run.update(10);assert.equal(run.noise,70);
 run.recordKill(6);assert.equal(run.kills,6);assert.equal(run.completeSecondary(),true);assert.equal(run.completeSecondary(),false);
 for(const step of run.job.steps)run.completeStep(step.id);run.beginExtraction();run.update(2);
 assert.equal(run.report.kills,6);assert.equal(run.report.shots,17);assert.equal(run.report.hits,2);assert.equal(run.report.accuracy,12);
 assert.equal(run.recordKill(),false);assert.equal(run.recordShot(),false);
});

test('invalid numerical inputs cannot poison contract state or payouts',()=>{
 const run=new ContractRun('paper-trail');run.start();
 for(const n of [NaN,Infinity,-Infinity,-4,0]){run.update(n);run.damage(n);run.recordKill(n);}
 assert.equal(run.seconds,0);assert.equal(run.hp,100);assert.equal(run.kills,0);assert.equal(run.noise,0);
 run.completeStep('recover-ledger');run.completeStep('destroy-cache');run.beginExtraction();run.update(2);
 assert.ok(Number.isFinite(run.report.total));assert.equal(run.report.accuracy,0);
});

test('settlement is persistent, idempotent and does not mutate the previous ledger',()=>{
 const before=empty(),run=finish('past-due'),first=fileContract(before,run.report);
 assert.equal(before.cash,0);assert.equal(before.recent.length,0);assert.equal(first.ledger.cash,run.report.total);assert.deepEqual(first.ledger.completed,['past-due']);
 const local=storage();assert.equal(saveContractLedger(local,first.ledger),true);const restored=loadContractLedger(local);assert.deepEqual(restored,first.ledger);
 const duplicate=fileContract(restored,run.report);assert.equal(duplicate.duplicate,true);assert.equal(duplicate.paid,0);assert.deepEqual(duplicate.ledger,restored);
});

test('old report IDs stay settled after the twenty-report visible history rolls over',()=>{
 let ledger=empty();const first=finish('past-due',{id:'oldest'}).report;ledger=fileContract(ledger,first).ledger;
 for(let i=0;i<24;i++)ledger=fileContract(ledger,finish('lost-property',{id:'repeat-'+i}).report).ledger;
 assert.equal(ledger.recent.length,20);assert.equal(ledger.settled.length,25);assert.ok(!ledger.recent.some(r=>r.id==='oldest'));
 const again=fileContract(ledger,first);assert.equal(again.duplicate,true);assert.equal(again.ledger.cash,ledger.cash);
});

test('best reports prefer higher earnings then faster completion while fees cannot be spoofed',()=>{
 let ledger=fileContract(empty(),finish('past-due',{id:'slow',seconds:100}).report).ledger;
 ledger=fileContract(ledger,finish('past-due',{id:'fast',seconds:30}).report).ledger;assert.equal(ledger.best['past-due'].id,'fast');
 ledger=fileContract(ledger,finish('past-due',{id:'full',seconds:120,secondary:true}).report).ledger;assert.equal(ledger.best['past-due'].id,'full');
 const spoof={...finish('lost-property',{id:'spoof'}).report,total:999999,fee:999999,bonus:999999};const filed=fileContract(ledger,spoof);assert.equal(filed.paid,863);
 const failure={...spoof,id:'failed-spoof',success:false};assert.equal(fileContract(filed.ledger,failure).paid,0);
});

test('malformed or unavailable storage falls back to a safe separate contractor ledger',()=>{
 for(const raw of [null,'broken','null','{}','{"version":22}'])assert.deepEqual(loadContractLedger(storage(raw)),empty());
 const corrupt={version:1,cash:Infinity,completed:['past-due','past-due','invalid'],recent:[null,'bad'],best:{'past-due':null},settled:[null,7,'a','a']};
 const read=loadContractLedger(storage(JSON.stringify(corrupt)));assert.deepEqual(read.completed,['past-due']);assert.deepEqual(read.recent,[]);assert.deepEqual(read.best,{});assert.equal(read.cash,0);assert.deepEqual(read.settled,['a']);
 assert.deepEqual(loadContractLedger({getItem(){throw Error('denied');}}),empty());assert.equal(saveContractLedger({setItem(){throw Error('quota');}},empty()),false);
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 try{Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('SecurityError');}});assert.deepEqual(loadContractLedger(),empty());assert.equal(saveContractLedger(undefined,empty()),false);}finally{if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);else delete globalThis.localStorage;}
 assert.equal(fileContract(empty(),null).invalid,true);
});
