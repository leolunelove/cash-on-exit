import test from 'node:test';
import assert from 'node:assert/strict';
import {ITEMS,getItem,isFieldAvailable,normalizeEquipment,resolveLoadout,purchaseItem,equipItem} from '../src/equipment.js';
import {CONTRACT_LEDGER_KEY,ContractRun,loadContractLedger,saveContractLedger,fileContract,normalizeContractLedger} from '../src/contract-rules.js';

function storage(initial=null){let value=initial;return {getItem:key=>key===CONTRACT_LEDGER_KEY?value:null,setItem(key,next){assert.equal(key,CONTRACT_LEDGER_KEY);value=next;}};}
const fresh=()=>loadContractLedger(storage());
const funded=cash=>({...fresh(),cash});
function report(id,{failed=false}={}){
 const run=new ContractRun('past-due',{id});run.start();
 if(failed)run.fail('Operator lost.');else{for(const step of run.job.steps)run.completeStep(step.id);run.beginExtraction();run.update(2);}
 return run.report;
}

test('issued equipment exposes the agreed combat and utility values',()=>{
 assert.equal(ITEMS.length,11);assert.equal(new Set(ITEMS.map(item=>item.id)).size,11);
 assert.deepEqual(getItem('pistol').stats,{mag:15,reserve:45,auto:false,delay:.18,pellets:1,damage:1});
 assert.deepEqual(getItem('compact-smg').stats,{mag:24,reserve:72,auto:true,delay:.12,pellets:1,damage:1});
 assert.deepEqual(getItem('pump-shotgun').stats,{mag:6,reserve:24,auto:false,delay:.8,pellets:5,damage:.6});
 assert.deepEqual(getItem('carbine').stats,{mag:30,reserve:60,auto:true,delay:.2,pellets:1,damage:2});
 assert.equal(getItem('unknown'),null);assert.ok(Object.isFrozen(ITEMS));assert.ok(ITEMS.every(item=>Object.isFrozen(item)&&Object.isFrozen(item.stats)));
});

test('new accounts receive only standard issue and no starting credits',()=>{
 const ledger=fresh();assert.equal(ledger.cash,0);assert.equal(ledger.revision,0);assert.deepEqual(ledger.owned,['pistol','no-armor','no-utility']);
 assert.deepEqual(ledger.loadout,{weapon:'pistol',armor:'no-armor',utility:'no-utility'});
 const kit=resolveLoadout(ledger);assert.equal(kit.weapon.id,'pistol');assert.deepEqual(kit.stats,{armor:0,moveScale:1,reserveScale:1,medkits:0,heal:0,reloadScale:1});
 assert.equal(purchaseItem(ledger,'compact-smg').ok,false);assert.equal(purchaseItem(ledger,'compact-smg').ledger.cash,0);
});

test('version-one migration preserves all earned cash, reports and deduplication IDs',()=>{
 const prior=fileContract(fresh(),report('old-job')).ledger;delete prior.revision;delete prior.owned;delete prior.loadout;
 const migrated=loadContractLedger(storage(JSON.stringify(prior)));
 for(const key of ['cash','completed','recent','best','settled'])assert.deepEqual(migrated[key],prior[key]);
 assert.equal(migrated.revision,0);assert.deepEqual(migrated.loadout,fresh().loadout);assert.deepEqual(migrated.owned,fresh().owned);
 assert.equal(fileContract(migrated,report('old-job')).duplicate,true);
});

test('purchase charges the shared balance exactly once, owns permanently and equips its slot',()=>{
 const before=funded(2000),snapshot=structuredClone(before),bought=purchaseItem(before,'compact-smg');
 assert.equal(bought.ok,true);assert.equal(bought.reason,'purchased');assert.equal(bought.ledger.cash,750);assert.equal(bought.ledger.revision,1);assert.equal(bought.ledger.loadout.weapon,'compact-smg');assert.ok(bought.ledger.owned.includes('compact-smg'));assert.deepEqual(before,snapshot);
 const duplicate=purchaseItem(bought.ledger,'compact-smg');assert.equal(duplicate.ok,false);assert.equal(duplicate.reason,'already-owned');assert.deepEqual(duplicate.ledger,bought.ledger);
});

test('unaffordable and unknown purchases never change cash, ownership or revision',()=>{
 for(const [cash,id,reason]of [[1249,'compact-smg','insufficient-funds'],[0,'trauma-kit','insufficient-funds'],[10000,'invalid','unknown-item'],[0,'pistol','already-owned']]){
  const ledger=funded(cash),result=purchaseItem(ledger,id);assert.equal(result.ok,false);assert.equal(result.reason,reason);assert.deepEqual(result.ledger,ledger);
 }
 const exact=purchaseItem(funded(1100),'pump-shotgun');assert.equal(exact.ok,true);assert.equal(exact.ledger.cash,0);
});

test('equipping requires ownership, costs nothing and changes only the matching slot',()=>{
 const bought=purchaseItem(funded(5000),'light-vest').ledger;
 const blocked=equipItem(bought,'plate-carrier');assert.equal(blocked.ok,false);assert.equal(blocked.reason,'not-owned');assert.deepEqual(blocked.ledger,bought);
 const unequip=equipItem(bought,'no-armor');assert.equal(unequip.ok,true);assert.equal(unequip.reason,'equipped');assert.equal(unequip.ledger.cash,bought.cash);assert.equal(unequip.ledger.revision,bought.revision+1);assert.equal(unequip.ledger.loadout.armor,'no-armor');assert.equal(unequip.ledger.loadout.weapon,'pistol');assert.ok(unequip.ledger.owned.includes('light-vest'));
 const again=equipItem(unequip.ledger,'no-armor');assert.equal(again.ok,false);assert.equal(again.reason,'already-equipped');assert.deepEqual(again.ledger,unequip.ledger);
 assert.equal(equipItem(bought,'invalid').reason,'unknown-item');
});

test('loadout resolution combines only the currently equipped armor and utility',()=>{
 let ledger=funded(10000);for(const id of ['plate-carrier','ammo-pouch','trauma-kit','quick-rig'])ledger=purchaseItem(ledger,id).ledger;
 assert.deepEqual(resolveLoadout(ledger).stats,{armor:65,moveScale:.9,reserveScale:1,medkits:0,heal:0,reloadScale:1.3});
 ledger=equipItem(ledger,'ammo-pouch').ledger;assert.deepEqual(resolveLoadout(ledger).stats,{armor:65,moveScale:.9,reserveScale:1.5,medkits:0,heal:0,reloadScale:1});
 ledger=equipItem(ledger,'trauma-kit').ledger;assert.deepEqual(resolveLoadout(ledger).stats,{armor:65,moveScale:.9,reserveScale:1,medkits:1,heal:45,reloadScale:1});
 const anotherIssue=resolveLoadout(ledger);anotherIssue.stats.medkits=0;assert.equal(resolveLoadout(ledger).stats.medkits,1,'use during a job cannot consume the permanent purchase');
});

test('corrupt equipment cannot unlock missing items or equip another slot',()=>{
 const raw={owned:[null,8,'invalid','light-vest','light-vest'],loadout:{weapon:'carbine',armor:'light-vest',utility:'light-vest'}};
 assert.deepEqual(normalizeEquipment(raw),{owned:['pistol','no-armor','light-vest','no-utility'],loadout:{weapon:'pistol',armor:'light-vest',utility:'no-utility'}});
 for(const raw of [null,[],9,'bad',{owned:'carbine',loadout:['carbine']}])assert.deepEqual(normalizeEquipment(raw),normalizeEquipment());
 const ledger=loadContractLedger(storage(JSON.stringify({version:1,cash:-80,revision:-4,...raw})));assert.equal(ledger.cash,0);assert.equal(ledger.revision,0);assert.equal(ledger.loadout.weapon,'pistol');
 assert.equal(purchaseItem({...fresh(),cash:Infinity},'ammo-pouch').reason,'insufficient-funds');
 assert.equal(normalizeContractLedger({...fresh(),revision:NaN}).revision,0);
 const bounded=purchaseItem({...funded(800),revision:Number.MAX_SAFE_INTEGER},'light-vest').ledger;
 assert.ok(Number.isSafeInteger(bounded.revision));assert.equal(normalizeContractLedger(bounded).revision,bounded.revision);
});

test('equipment and spending persist in the existing contract ledger storage key',()=>{
 let ledger=funded(5000);ledger=purchaseItem(ledger,'carbine').ledger;ledger=purchaseItem(ledger,'light-vest').ledger;ledger=purchaseItem(ledger,'trauma-kit').ledger;
 const local=storage();assert.equal(saveContractLedger(local,ledger),true);const restored=loadContractLedger(local);assert.deepEqual(restored,ledger);assert.equal(restored.cash,1350);assert.equal(restored.revision,3);
 assert.equal(purchaseItem(restored,'carbine').reason,'already-owned');assert.equal(resolveLoadout(restored).utility.id,'trauma-kit');
});

test('settling after spending preserves purchases and credits only the new fee',()=>{
 const earned=fileContract(fresh(),report('first')).ledger;
 const spent=purchaseItem(earned,'ammo-pouch').ledger;assert.equal(spent.cash,348);assert.ok(spent.revision>earned.revision);
 const second=fileContract(spent,report('second'));assert.equal(second.ledger.cash,348+748);assert.equal(second.ledger.revision,spent.revision+1);assert.deepEqual(second.ledger.owned,spent.owned);assert.deepEqual(second.ledger.loadout,spent.loadout);assert.deepEqual(second.ledger.settled,['first','second']);assert.equal(second.ledger.recent.length,2);
 const duplicate=fileContract(second.ledger,report('first'));assert.equal(duplicate.duplicate,true);assert.deepEqual(duplicate.ledger,second.ledger);
});

test('failed contracts retain permanently purchased kit and advance the ledger revision without paying',()=>{
 const bought=purchaseItem(funded(3000),'pump-shotgun').ledger,failed=fileContract(bought,report('loss',{failed:true}));
 assert.equal(failed.paid,0);assert.equal(failed.ledger.cash,bought.cash);assert.deepEqual(failed.ledger.owned,bought.owned);assert.deepEqual(failed.ledger.loadout,bought.loadout);assert.equal(failed.ledger.revision,bought.revision+1);assert.equal(resolveLoadout(failed.ledger).weapon.id,'pump-shotgun');assert.equal(resolveLoadout(failed.ledger).weapon.stats.reserve,24);
 assert.deepEqual(fileContract(failed.ledger,null).ledger,failed.ledger);
});

test('restored field availability reissues every owned selection without migration or a new charge',()=>{
 assert.deepEqual(ITEMS.filter(i=>i.slot==='weapon'&&isFieldAvailable(i)).map(i=>i.id),['pistol','compact-smg','pump-shotgun','carbine']);
 assert.ok(ITEMS.filter(i=>i.slot!=='weapon').every(isFieldAvailable));
 for(const id of ['compact-smg','pump-shotgun','carbine']){
  const historical=purchaseItem(funded(5000),id).ledger,before=structuredClone(historical),local=storage();
  saveContractLedger(local,historical);const restored=loadContractLedger(local),issued=resolveLoadout(restored);
  assert.equal(issued.weapon.id,id);assert.deepEqual(issued.weapon.stats,getItem(id).stats);assert.ok(restored.owned.includes(id));assert.equal(restored.loadout.weapon,id);assert.deepEqual(restored,before);assert.deepEqual(historical,before);
 }
});
