import test from 'node:test';
import assert from 'node:assert/strict';
import {CAREER_KEY,ASSIGNMENTS,loadCareer,saveCareer,recordRun,rankFor,nextAssignment,assignmentURL} from '../src/career.js';

function storage(initial=null){let value=initial;return {getItem:key=>key===CAREER_KEY?value:null,setItem(key,text){assert.equal(key,CAREER_KEY);value=text;}};}
const empty=()=>loadCareer(storage());
const result=(overrides={})=>({id:'run-1',mode:'paintball',map:'warehouse',difficulty:'regular',won:false,tags:4,deaths:2,shots:20,hits:8,headHits:2,bestStreak:3,waves:0,seconds:92,...overrides});

test('first assignment rewards its completed objective and survives a browser storage round trip',()=>{
 const original=empty(),saved=recordRun(original,result({difficulty:'recruit',assignment:'induction'}));
 assert.equal(saved.assignment.id,'induction');assert.equal(saved.earned,268);assert.equal(saved.profile.xp,268);
 assert.deepEqual(saved.profile.completed,['induction']);assert.equal(nextAssignment(saved.profile).id,'handling');
 assert.equal(saved.profile.runs[0].accuracy,40);assert.equal(original.xp,0);assert.deepEqual(original.runs,[]);
 const local=storage();assert.equal(saveCareer(local,saved.profile),true);assert.deepEqual(loadCareer(local),saved.profile);
});

test('the same filed run cannot grant duplicate XP, records, assignments or medals',()=>{
 const first=recordRun(empty(),result({won:true,bestStreak:5,deaths:0}));
 const second=recordRun(first.profile,result({won:true,bestStreak:5,deaths:0}));
 assert.equal(second.duplicate,true);assert.equal(second.earned,0);assert.equal(second.assignment,null);assert.deepEqual(second.medals,[]);
 assert.deepEqual(second.profile,first.profile);assert.equal(second.profile.records['paintball:warehouse:regular'].runs,1);
});

test('assignments require their own launch, correct order, arena, mode, difficulty and objective',()=>{
 for(const change of [
  {assignment:undefined},{assignment:'handling'},{assignment:'induction',mode:'airsoft'},
  {assignment:'induction',map:'freight'},{assignment:'induction',tags:3},
 ]){
  const outcome=recordRun(empty(),result(change));assert.equal(outcome.assignment,null,JSON.stringify(change));assert.deepEqual(outcome.profile.completed,[]);
 }
 let p=recordRun(empty(),result({assignment:'induction'})).profile;
 const mission=ASSIGNMENTS[1];
 assert.equal(recordRun(p,result({id:'run-2',assignment:mission.id,mode:mission.mode,map:mission.map,difficulty:mission.difficulty,won:false})).assignment,null);
 const won=recordRun(p,result({id:'run-2',assignment:mission.id,mode:mission.mode,map:mission.map,difficulty:'veteran',won:true}));
 assert.equal(won.assignment.id,mission.id,'harder difficulty counts');
 p={...empty(),completed:ASSIGNMENTS.slice(0,3).map(a=>a.id)};
 const below=recordRun(p,result({assignment:'closework',map:'service',difficulty:'recruit',won:true}));assert.equal(below.assignment,null);
});

test('all nine assignments advance in order and completion bonuses are awarded only once',()=>{
 let p=empty();
 for(const [i,a] of ASSIGNMENTS.entries()){
  assert.equal(nextAssignment(p).id,a.id);
  const report=result({id:'assignment-'+i,mode:a.mode,map:a.map,difficulty:a.difficulty,assignment:a.id,tags:12,waves:10,won:true});
  const completed=recordRun(p,report);assert.equal(completed.assignment.id,a.id);assert.equal(completed.profile.completed.length,i+1);
  const repeated=recordRun(completed.profile,{...report,id:'repeat-'+i});assert.equal(repeated.assignment,null);assert.equal(completed.earned-repeated.earned,a.reward);
  p=repeated.profile;
  const query=new URLSearchParams(assignmentURL(a));assert.equal(query.get('mode'),a.mode);assert.equal(query.get('map'),a.map);assert.equal(query.get('assignment'),a.id);
 }
 assert.equal(nextAssignment(p),null);assert.equal(p.completed.length,9);
});

test('partial containment progress can file a wave assignment even after an operator loss',()=>{
 const p={...empty(),completed:['induction','handling']},a=ASSIGNMENTS[2];
 const failed=recordRun(p,result({assignment:a.id,mode:a.mode,map:a.map,difficulty:a.difficulty,waves:2}));assert.equal(failed.assignment,null);
 const passed=recordRun(p,result({assignment:a.id,mode:a.mode,map:a.map,difficulty:a.difficulty,waves:3,won:false}));assert.equal(passed.assignment.id,a.id);
});

test('rank boundaries and maximum clearance remain stable',()=>{
 assert.equal(rankFor(0).name,'Candidate');assert.equal(rankFor(299).level,1);assert.equal(rankFor(300).name,'Trainee');
 assert.equal(rankFor(899).level,2);assert.equal(rankFor(900).name,'Operator');assert.equal(rankFor(5200).name,'Field lead');
 assert.equal(rankFor(8000).name,'Containment officer');assert.equal(rankFor(99999).next,null);
});

test('history stays bounded while arena records retain lifetime totals and best successful time',()=>{
 let p=empty();
 for(let i=0;i<25;i++)p=recordRun(p,result({id:'history-'+i,won:i%2===0,tags:i,seconds:100-i})).profile;
 assert.equal(p.runs.length,20);assert.equal(p.runs[0].id,'history-24');assert.equal(p.runs.at(-1).id,'history-5');
 const record=p.records['paintball:warehouse:regular'];assert.equal(record.runs,25);assert.equal(record.wins,13);assert.equal(record.tags,24);assert.equal(record.bestTime,76);
 const other=recordRun(p,result({id:'other-arena',map:'freight',won:true,seconds:30}));
 assert.equal(other.profile.records['paintball:freight:regular'].runs,1);assert.equal(other.profile.records['paintball:warehouse:regular'].bestTime,76);
});

test('commendations unlock once and accuracy is capped without dividing by zero',()=>{
 const first=recordRun(empty(),result({won:true,deaths:0,shots:20,hits:15,bestStreak:5}));
 assert.deepEqual(first.medals,['FIRST QUALIFICATION','CLEAN SWEEP','MARKSMAN','UNBROKEN']);
 const second=recordRun(first.profile,result({id:'run-2',won:true,deaths:0,shots:20,hits:100,bestStreak:5}));
 assert.deepEqual(second.medals,[]);assert.equal(second.profile.runs[0].accuracy,100);
 const noShots=recordRun(second.profile,result({id:'run-3',shots:0,hits:0}));assert.equal(noShots.profile.runs[0].accuracy,0);
 const contained=recordRun(noShots.profile,result({id:'run-4',mode:'killhouse',won:true}));assert.deepEqual(contained.medals,['CONTAINMENT CERTIFIED']);
});

test('missing, malformed and unavailable storage recover safely without overwriting progress',()=>{
 for(const value of [null,'{broken','null','{}','{"version":99,"xp":10000}'])assert.deepEqual(loadCareer(storage(value)),empty());
 assert.deepEqual(loadCareer({getItem(){throw Error('blocked');}}),empty());
 const p=recordRun(empty(),result()).profile,before=structuredClone(p);
 assert.equal(saveCareer({setItem(){throw Error('quota');}},p),false);assert.deepEqual(p,before);
});

test('corrupt saved collection entries cannot crash the next field report',()=>{
 const broken={version:1,xp:500,completed:['induction','induction','unknown'],runs:[null,17,'bad'],records:{broken:null},medals:[null,17]};
 const loaded=loadCareer(storage(JSON.stringify(broken)));
 assert.deepEqual(loaded.completed,['induction']);assert.deepEqual(loaded.runs,[]);assert.deepEqual(loaded.records,{});assert.deepEqual(loaded.medals,[]);
 assert.doesNotThrow(()=>recordRun(loaded,result()));
});

test('non-finite telemetry cannot poison XP or saved records',()=>{
 const filed=recordRun(empty(),result({tags:Infinity,waves:Infinity,deaths:-3,seconds:NaN,hits:NaN,shots:Infinity,bestStreak:Infinity}));
 assert.ok(Number.isFinite(filed.earned));assert.ok(Number.isFinite(filed.profile.xp));
 for(const key of ['tags','waves','seconds','hits','shots','bestStreak','deaths'])assert.ok(Number.isFinite(filed.profile.runs[0][key]),key);
 const local=storage();saveCareer(local,filed.profile);assert.equal(loadCareer(local).xp,filed.profile.xp);
});

test('a browser that denies the localStorage property still permits in-memory play',()=>{
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 try{
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('SecurityError');}});
  const p=loadCareer();assert.deepEqual(p,empty());
  const report=recordRun(p,result());assert.ok(report.earned>0);assert.equal(saveCareer(undefined,report.profile),false);
 }finally{if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);else delete globalThis.localStorage;}
});

test('invalid report identity is rejected without granting XP or changing records',()=>{
 for(const override of [{id:''},{mode:'invalid'},{map:'invalid'},{difficulty:'invalid'}]){
  const original=empty(),report=recordRun(original,result(override));assert.equal(report.invalid,true);assert.equal(report.earned,0);assert.deepEqual(report.profile,original);
 }
});
