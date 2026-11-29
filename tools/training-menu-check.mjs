import * as brand from '../src/brand.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {trainingArenaRoute} from '../src/training-navigation.js';
import {ASSIGNMENTS} from '../src/career.js';
import {TRAINING_MODES,DIFFICULTIES} from '../src/training-modes.js';
import {LAYOUTS} from '../src/arena-layouts.js';

const source=fs.readFileSync(new URL('../src/paintball.js',import.meta.url),'utf8');
function fixture({state='lobby',assignment=null}={}){
 const calls=[],nodes=new Map(),content={innerHTML:'',focus(){calls.push('content-focus');},querySelector(){return{focus(){}};}},panel={hidden:true,scrollTop:0,dataset:{}};
 const mode=TRAINING_MODES[assignment?.mode??'paintball'],layout=LAYOUTS[assignment?.map??'warehouse'],difficulty=DIFFICULTIES.regular;
 let click;
 const context={...brand,weaponEntries:[{handling:{reset(){}},arms:{reset(){}}}],shotSerial:0,mode,layout,difficulty,assignment,WEAPONS:mode.weapons,LAYOUTS,trainingArenaRoute,layoutPreview:()=>'<svg></svg>',content,panel,panelPage:'lobby',
  match:{state,player:{},start(){this.state='playing';calls.push('match-start');}},SET:{look:1},save(){},$:id=>{if(!nodes.has(id))nodes.set(id,{});return nodes.get(id);},
  ui:{addEventListener(_type,handler){click=handler;}},location:{href:''},audio:{reset(){calls.push('audio-reset');},pause(){calls.push('audio-pause');},resume(){calls.push('audio-resume');}},
  runId:'',debrief:null,supportPanelKey:'',feed:[],lastCount:0,swap:0,trigger:false,aimHeld:false,visor:null,markers:[],
  rig:{keys:new Set(),vel:{set(){}}},canvas:{focus(){}},document:{pointerLockElement:null},world:{release(){}},crypto:{randomUUID:()=>'test-run'},lockMouse(){},
 };
 vm.createContext(context);
 const show=source.slice(source.indexOf('function showPanel(page)'),source.indexOf('function lockMouse()'));
 const actions=source.slice(source.indexOf('function start(){'),source.indexOf("document.addEventListener('pointerlockerror'"));
 new vm.Script(show+'\n'+actions).runInContext(context);
 return{context,calls,content,panel,show:page=>context.showPanel(page),clickMap:id=>click({target:{closest:selector=>selector==='[data-map]'?{dataset:{map:id}}:null}})};
}

test('arena navigation retains only assessments still eligible for mode, map and difficulty',()=>{
 for(const assignment of ASSIGNMENTS){
  for(const difficulty of Object.keys(DIFFICULTIES)){
   const route=trainingArenaRoute(assignment.mode,assignment.map,difficulty,assignment),url=new URL(route.href,'https://local.test');
   const eligible=Object.keys(DIFFICULTIES).indexOf(difficulty)>=Object.keys(DIFFICULTIES).indexOf(assignment.difficulty);
   assert.equal(url.searchParams.get('assignment'),eligible?assignment.id:null);assert.equal(route.freePractice,!eligible);
  }
  const other=Object.keys(LAYOUTS).find(id=>id!==assignment.map),route=trainingArenaRoute(assignment.mode,other,'veteran',assignment);
  assert.equal(new URLSearchParams(route.href).has('assignment'),false);assert.equal(route.freePractice,true);
  assert.equal(trainingArenaRoute('invalid',assignment.map,'veteran',assignment).assessment,false);
 }
 assert.equal(trainingArenaRoute('paintball','warehouse','regular').freePractice,false);
});

test('actual training pages label their back action according to pause or briefing context',()=>{
 for(const state of ['lobby','paused'])for(const page of ['controls','maps','ladder']){
  const f=fixture({state});f.show(page);
  assert.match(f.content.innerHTML,state==='paused'?/data-action="back-pause">BACK TO PAUSE/:/data-action="back-lobby">BACK TO BRIEF/);
 }
});

test('assessment arena cards disclose free practice before changing routes and preserve the current assessment',()=>{
 const assignment=ASSIGNMENTS[0],f=fixture({assignment});f.show('maps');assert.match(f.content.innerHTML,/Other arenas start free practice/);assert.equal((f.content.innerHTML.match(/FREE PRACTICE/g)??[]).length,Object.keys(LAYOUTS).length-1);
 f.clickMap(assignment.map);assert.equal(new URLSearchParams(f.context.location.href).get('assignment'),assignment.id);
 const other=Object.keys(LAYOUTS).find(id=>id!==assignment.map);f.clickMap(other);assert.equal(new URLSearchParams(f.context.location.href).get('assignment'),null);assert.equal(new URLSearchParams(f.context.location.href).get('map'),other);
 const before=f.context.location.href;f.clickMap('invalid');assert.equal(f.context.location.href,before);assert.equal(f.calls.filter(c=>c==='audio-pause').length,2);
});

test('actual start and pause handlers clear stale sound without resetting the paused match',()=>{
 const f=fixture();f.context.start();assert.deepEqual(f.calls,['audio-reset','audio-resume','match-start']);
 f.context.pause();assert.equal(f.context.match.state,'paused');assert.equal(f.calls.at(-1),'audio-pause');f.context.resume();assert.equal(f.context.match.state,'playing');assert.equal(f.calls.at(-1),'audio-resume');assert.equal(f.calls.filter(c=>c==='match-start').length,1);
 f.context.start();assert.equal(f.calls.filter(c=>c==='audio-reset').length,2);f.context.match.state='finished';f.context.pause();assert.equal(f.context.match.state,'finished');assert.equal(f.calls.at(-1),'audio-pause');
});
