import {normalizeContractLedger} from './contract-rules.js';

// These are permanent licenses. The chosen kit is issued fresh for each job;
// ammunition, armor and medical use never remove owned items from the ledger.
export const ITEMS=Object.freeze([
 {id:'pistol',slot:'weapon',name:'Service Pistol',price:0,description:'15-round semi-automatic. 45 reserve rounds. Standard issue.',stats:{mag:15,reserve:45,auto:false,delay:.18,pellets:1,damage:1}},
 {id:'compact-smg',slot:'weapon',name:'Compact SMG',price:1250,description:'24-round automatic. Fast handling, controlled bursts. 72 reserve rounds.',stats:{mag:24,reserve:72,auto:true,delay:.12,pellets:1,damage:1}},
 {id:'pump-shotgun',slot:'weapon',name:'Pump Shotgun',price:1100,description:'Six-shell pump action. Five pellets per shot. 24 reserve shells.',stats:{mag:6,reserve:24,auto:false,delay:.8,pellets:5,damage:.6}},
 {id:'carbine',slot:'weapon',name:'Service Carbine',price:2200,description:'30-round automatic. Heavy rounds at a measured rate. 60 reserve rounds.',stats:{mag:30,reserve:60,auto:true,delay:.2,pellets:1,damage:2}},
 {id:'no-armor',slot:'armor',name:'No Armor',price:0,description:'Unprotected. Full movement speed.',stats:{armor:0,moveScale:1}},
 {id:'light-vest',slot:'armor',name:'Light Vest',price:800,description:'35 points of protection. Full movement speed.',stats:{armor:35,moveScale:1}},
 {id:'plate-carrier',slot:'armor',name:'Plate Carrier',price:1700,description:'65 points of protection. Movement is 10% slower.',stats:{armor:65,moveScale:.9}},
 {id:'no-utility',slot:'utility',name:'No Utility',price:0,description:'Standard ammunition and handling.',stats:{}},
 {id:'ammo-pouch',slot:'utility',name:'Ammo Pouch',price:400,description:'Carry 50% more reserve ammunition on every job.',stats:{reserveScale:1.5}},
 {id:'trauma-kit',slot:'utility',name:'Trauma Kit',price:650,description:'One field treatment per job. Restores 45 health.',stats:{medkits:1,heal:45}},
 {id:'quick-rig',slot:'utility',name:'Quick Rig',price:850,description:'Reload animations run 30% faster.',stats:{reloadScale:1.3}},
].map(item=>Object.freeze({...item,stats:Object.freeze(item.stats)})));

const STARTER=Object.freeze({weapon:'pistol',armor:'no-armor',utility:'no-utility'});
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
export function getItem(id){return ITEMS.find(item=>item.id===id)??null;}
// All four field platforms have an issued visual. Existing licenses and saved
// selections are reused; restoring a platform never charges the owner again.
export const isFieldAvailable=item=>!!item&&(item.slot!=='weapon'||['pistol','compact-smg','pump-shotgun','carbine'].includes(item.id));

/** Reject missing, cross-slot or unowned selections while preserving valid kit. */
export function normalizeEquipment(rawLedger){
 const raw=object(rawLedger)?rawLedger:{};
 const held=new Set(Array.isArray(raw.owned)?raw.owned.filter(id=>typeof id==='string'&&getItem(id)):[]);
 for(const id of Object.values(STARTER))held.add(id);
 const owned=ITEMS.filter(item=>held.has(item.id)).map(item=>item.id),loadout={...STARTER};
 if(object(raw.loadout))for(const slot of Object.keys(STARTER)){
  const item=getItem(raw.loadout[slot]);if(item?.slot===slot&&held.has(item.id))loadout[slot]=item.id;
 }
 return {owned,loadout};
}

export function resolveLoadout(ledger){
 const {loadout}=normalizeEquipment(ledger),selected=getItem(loadout.weapon),weapon=isFieldAvailable(selected)?selected:getItem('pistol'),armor=getItem(loadout.armor),utility=getItem(loadout.utility);
 return {weapon,armor,utility,stats:{armor:armor.stats.armor,moveScale:armor.stats.moveScale,reserveScale:1,medkits:0,heal:0,reloadScale:1,...utility.stats}};
}

// The rules module uses only normalizeEquipment, lazily during ledger cleaning.
// Transactions reuse its sanitizer so cash, report IDs and history have one
// definition; neither side reads the other module during initialization.
export function purchaseItem(ledger,id){
 const next=normalizeContractLedger(ledger),item=getItem(id);
 if(!item)return {ledger:next,ok:false,reason:'unknown-item'};
 if(next.owned.includes(id))return {ledger:next,ok:false,reason:'already-owned'};
 if(next.cash<item.price)return {ledger:next,ok:false,reason:'insufficient-funds'};
 next.cash-=item.price;next.owned.push(id);next.loadout[item.slot]=id;next.revision=Math.min(Number.MAX_SAFE_INTEGER,next.revision+1);
 Object.assign(next,normalizeEquipment(next));
 return {ledger:next,ok:true,reason:'purchased'};
}

export function equipItem(ledger,id){
 const next=normalizeContractLedger(ledger),item=getItem(id);
 if(!item)return {ledger:next,ok:false,reason:'unknown-item'};
 if(!next.owned.includes(id))return {ledger:next,ok:false,reason:'not-owned'};
 if(next.loadout[item.slot]===id)return {ledger:next,ok:false,reason:'already-equipped'};
 next.loadout[item.slot]=id;next.revision=Math.min(Number.MAX_SAFE_INTEGER,next.revision+1);
 return {ledger:next,ok:true,reason:'equipped'};
}
