import {TRAINING_MODES,DIFFICULTIES} from './training-modes.js';
import {LAYOUTS} from './arena-layouts.js';
export const CAREER_KEY='quarantine.operator.v1';
export const ASSIGNMENTS=[
 {id:'induction',title:'First contact',mode:'paintball',map:'warehouse',difficulty:'recruit',brief:'Confirm four eliminations in the contact drill. Finish the exercise to file your report.',target:'4 eliminations',tags:4,reward:180},
 {id:'handling',title:'Familiarisation',mode:'airsoft',map:'freight',difficulty:'recruit',brief:'Complete the eight-platform airsoft rotation before the opposing trainees.',target:'Win Gun Game',win:true,reward:220},
 {id:'containment',title:'Controlled exposure',mode:'killhouse',map:'warehouse',difficulty:'recruit',brief:'Contain three releases of live specimens. Your report is filed when the exercise ends.',target:'Clear 3 waves',waves:3,reward:260},
 {id:'closework',title:'Close work',mode:'paintball',map:'service',difficulty:'regular',brief:'Qualify in the Service Wing. Short sightlines demand deliberate movement and a clean visor.',target:'Win the contact drill',win:true,reward:300},
 {id:'versatile',title:'Platform discipline',mode:'airsoft',map:'testblock',difficulty:'regular',brief:'Qualify with every airsoft platform in the opposing room shells.',target:'Win Gun Game',win:true,reward:340},
 {id:'pressure',title:'Pressure test',mode:'killhouse',map:'service',difficulty:'regular',brief:'Contain five releases inside the utility wing. Select support during rearm windows.',target:'Clear 5 waves',waves:5,reward:380},
 {id:'veteran',title:'Blind corners',mode:'paintball',map:'freight',difficulty:'veteran',brief:'Beat the veteran trainees in the container maze.',target:'Win on Veteran',win:true,reward:420},
 {id:'qualification',title:'Final assessment',mode:'airsoft',map:'service',difficulty:'veteran',brief:'Complete the full rotation against veteran opposition.',target:'Win on Veteran',win:true,reward:460},
 {id:'clearance',title:'Containment certified',mode:'killhouse',map:'testblock',difficulty:'regular',brief:'Hold all ten releases. Leave the facility secure.',target:'Clear all 10 waves',win:true,reward:600},
];
const fresh=()=>({version:1,xp:0,completed:[],runs:[],records:{},medals:[]});
const MEDALS=['FIRST QUALIFICATION','CLEAN SWEEP','MARKSMAN','UNBROKEN','CONTAINMENT CERTIFIED'];
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const number=value=>{const n=Number(value);return Number.isFinite(n)?Math.max(0,Math.min(Number.MAX_SAFE_INTEGER,n)):0;};
const count=value=>Math.floor(Math.min(1e7,number(value)));
const known=(catalog,id)=>typeof id==='string'&&Object.hasOwn(catalog,id);
function cleanRun(value){
 if(!object(value)||typeof value.id!=='string'||!value.id.length||value.id.length>128||!known(TRAINING_MODES,value.mode)||!known(LAYOUTS,value.map)||!known(DIFFICULTIES,value.difficulty))return null;
 const r={id:value.id,mode:value.mode,map:value.map,difficulty:value.difficulty,won:value.won===true};
 if(ASSIGNMENTS.some(a=>a.id===value.assignment))r.assignment=value.assignment;
 for(const key of ['tags','deaths','shots','hits','headHits','bestStreak','waves'])r[key]=count(value[key]);
 r.seconds=number(value.seconds);r.earned=count(value.earned);
 r.accuracy=r.shots?Math.min(100,Math.round(r.hits/r.shots*100)):0;return r;
}
function cleanProfile(value){
 if(!object(value)||value.version!==1)return fresh();
 const p=fresh();p.xp=number(value.xp);
 // Stored completion must describe a contiguous training track. Invalid or
 // duplicate entries cannot silently skip a prerequisite after a restore.
 const completed=new Set(Array.isArray(value.completed)?value.completed:[]);
 for(const a of ASSIGNMENTS){if(!completed.has(a.id))break;p.completed.push(a.id);}
 const runIDs=new Set();
 if(Array.isArray(value.runs))for(const raw of value.runs){const r=cleanRun(raw);if(!r||runIDs.has(r.id))continue;runIDs.add(r.id);p.runs.push(r);if(p.runs.length===20)break;}
 if(object(value.records))for(const [key,raw]of Object.entries(value.records)){
  const [mode,map,difficulty,...extra]=key.split(':');
  if(extra.length||!known(TRAINING_MODES,mode)||!known(LAYOUTS,map)||!known(DIFFICULTIES,difficulty)||!object(raw))continue;
  const runs=count(raw.runs);p.records[key]={runs,wins:Math.min(runs,count(raw.wins)),tags:count(raw.tags),waves:count(raw.waves),bestTime:raw.bestTime!==null&&Number.isFinite(raw.bestTime)&&raw.bestTime>=0?raw.bestTime:null};
 }
 if(Array.isArray(value.medals))p.medals=[...new Set(value.medals.filter(m=>MEDALS.includes(m)))];return p;
}
export function loadCareer(storage){
 try{storage??=globalThis.localStorage;return cleanProfile(JSON.parse(storage.getItem(CAREER_KEY)));}catch{return fresh();}
}
export function rankFor(xp){const levels=[['Candidate',0],['Trainee',300],['Operator',900],['Specialist',1800],['Veteran',3200],['Field lead',5200],['Containment officer',8000]];let index=levels.findLastIndex(x=>xp>=x[1]);index=Math.max(0,index);return {name:levels[index][0],level:index+1,floor:levels[index][1],next:levels[index+1]?.[1]??null};}
export function nextAssignment(profile){return ASSIGNMENTS.find(a=>!profile.completed.includes(a.id))??null;}
export function assignmentURL(a){return `?mode=${a.mode}&map=${a.map}&difficulty=${a.difficulty}&assignment=${a.id}`;}
export function recordRun(profile,result){
 const p=cleanProfile(profile),r=cleanRun(result);
 if(!r)return {profile:p,earned:0,assignment:null,medals:[],duplicate:false,invalid:true};
 if(p.runs.some(run=>run.id===r.id))return {profile:p,earned:0,assignment:null,medals:[],duplicate:true};
 const candidate=nextAssignment(p),order=['recruit','regular','veteran'];
 const assignment=candidate&&candidate.id===r.assignment&&candidate.mode===r.mode&&candidate.map===r.map&&order.indexOf(r.difficulty)>=order.indexOf(candidate.difficulty)&&(!candidate.win||r.won)&&(!candidate.tags||r.tags>=candidate.tags)&&(!candidate.waves||r.waves>=candidate.waves)?candidate:null;
 if(assignment)p.completed.push(assignment.id);
 const medals=[];
 for(const [id,condition]of [['FIRST QUALIFICATION',r.won],['CLEAN SWEEP',r.won&&r.deaths===0],['MARKSMAN',r.shots>=15&&r.accuracy>=60],['UNBROKEN',r.bestStreak>=5],['CONTAINMENT CERTIFIED',r.mode==='killhouse'&&r.won]])if(condition&&!p.medals.includes(id)){medals.push(id);p.medals.push(id);}
 const earned=Math.round((50+r.tags*15+r.waves*25+(r.won?150:0))*({recruit:.8,regular:1,veteran:1.25}[r.difficulty]??1))+(assignment?.reward??0);
 p.xp=Math.min(Number.MAX_SAFE_INTEGER,p.xp+earned);r.earned=earned;p.runs.unshift(r);p.runs=p.runs.slice(0,20);
 const key=`${r.mode}:${r.map}:${r.difficulty}`,old=p.records[key]??{runs:0,wins:0,tags:0,waves:0,bestTime:null};
 p.records[key]={runs:old.runs+1,wins:old.wins+(r.won?1:0),tags:Math.max(old.tags,r.tags),waves:Math.max(old.waves,r.waves),bestTime:r.won?Math.min(old.bestTime??Infinity,r.seconds):old.bestTime};
 return {profile:p,earned,assignment,medals,duplicate:false};
}
export function saveCareer(storage,profile){try{storage??=globalThis.localStorage;storage.setItem(CAREER_KEY,JSON.stringify(profile));return true;}catch{return false;}}
