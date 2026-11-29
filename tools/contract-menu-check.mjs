import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {CONTRACTS} from '../src/contract-rules.js';

// Run the actual menu code. DOM and capture are the boundary fakes; contract
// state remains owned by the game. Visual layout is checked in the browser.
const source=fs.readFileSync(new URL('../src/contract-menu.js',import.meta.url),'utf8').replace(/^import .+;\s*$/gm,'').replace('export function createContractMenu','function createContractMenu');
function setup({capture='success',phase='contact',sync=true}={}){
 const events={},ids=new Map(),classes=new Set(),calls={start:0,pause:0,sync:0,audio:0,focus:0,save:0};
 const on=(name,fn)=>(events[name]??=[]).push(fn),emit=(name,event={})=>{for(const fn of events[name]??[])fn(event);};
 const content={innerHTML:'',focus(){calls.focus++;},querySelector(selector){assert.equal(selector,'.ct-primary');return{focus(){calls.focus++;}};}};
 const panel={hidden:false,dataset:{},firstElementChild:content,setAttribute(){},addEventListener:(name,fn)=>on('panel:'+name,fn)};
 const document={pointerLockElement:null,body:{classList:{add(...names){names.forEach(n=>classes.add(n));},remove(...names){names.forEach(n=>classes.delete(n));}},append(){}},createElement:()=>panel,getElementById(id){if(!ids.has(id))ids.set(id,{hidden:false,remove(){}});return ids.get(id);},addEventListener:(name,fn)=>on('doc:'+name,fn),exitPointerLock(){this.pointerLockElement=null;emit('doc:pointerlockchange');}};
 const context={document,window:{addEventListener:(name,fn)=>on('window:'+name,fn)},HTMLInputElement:class{},SET:{look:1},save(){calls.save++;}};
 new vm.Script(source+';this.createContractMenu=createContractMenu',{filename:'contract-menu.js'}).runInNewContext(context);
 const rig={keys:new Set(['KeyW']),aiming:true,freeLook:false},held={lower:1,triggerHeld:true},pad={off:true};
 const game={job:CONTRACTS[3],map:{name:'Northline Clinic'},phase,weaponReady:phase==='inside',saved:true,run:{seconds:0},pause(){calls.pause++;}};
 if(sync)game.syncWeapon=()=>{calls.sync++;held.lower=game.weaponReady?0:1;};
 const canvas={focus(){}};
 if(capture!=='absent')canvas.requestPointerLock=()=>{if(capture==='throw')throw Error('No user gesture');if(capture==='reject')return Promise.reject(Error('No user gesture'));return Promise.resolve();};
 const menu=context.createContractMenu({canvas,rig,vm:held,audio:{resume(){calls.audio++;},hold(value){calls.audioHeld=value;}},game,pad,again(){calls.start++;game.report=null;game.phase=phase;game.weaponReady=phase==='inside';}});
 return{menu,game,rig,held,pad,panel,content,document,canvas,classes,calls,ids,context,emit,
  click(action){emit('panel:click',{target:{closest(){return{dataset:{ct:action}};}}});},
  key(code){let prevented=false;emit('window:keydown',{target:{},code,preventDefault(){prevented=true;}});return prevented;},
  lock(){document.pointerLockElement=canvas;emit('doc:pointerlockchange');},
 };
}

test('opening starts one playable arrival immediately without a launch menu',()=>{
 const f=setup();assert.equal(f.menu.frame(),false);f.menu.open();
 assert.equal(f.calls.start,1);assert.equal(f.menu.state,'play');assert.equal(f.menu.page,'play');assert.equal(f.panel.hidden,true);assert.equal(f.content.innerHTML,'');assert.equal(f.menu.frame(),true);assert.equal(f.pad.off,false);assert.equal(f.held.lower,1);assert.equal(f.calls.sync,1);assert.equal(f.rig.keys.size,0);
 f.menu.open();assert.equal(f.calls.start,1,'duplicate readiness callbacks must not restart the visit');
});

test('pause and controls never restart the visit or raise a holstered arrival weapon',()=>{
 const f=setup();f.menu.open();assert.equal(f.key('Escape'),true);assert.equal(f.menu.state,'pause');assert.equal(f.panel.hidden,false);assert.match(f.content.innerHTML,/>Resume<\/button>/);assert.match(f.content.innerHTML,/>Return to safehouse<\/a>/);assert.equal(f.calls.pause,1);assert.equal(f.menu.frame(),false);
 assert.equal(f.key('Tab'),false,'Tab remains available to navigate the pause card');f.click('controls');assert.equal(f.menu.page,'controls');assert.match(f.content.innerHTML,/<dt>Draw \/ holster<\/dt>/);assert.match(f.content.innerHTML,/<kbd>B<\/kbd>/);
 f.ids.get('ct-sens').oninput({target:{value:'1.4'}});assert.equal(f.context.SET.look,1.4);assert.equal(f.ids.get('ct-sens-value').textContent,'1.4×');assert.equal(f.calls.save,1);
 f.key('Escape');assert.equal(f.menu.page,'pause');f.click('resume');assert.equal(f.menu.state,'play');assert.equal(f.held.lower,1);assert.equal(f.calls.sync,2);assert.equal(f.calls.start,1);
 f.game.phase='inside';f.game.weaponReady=true;f.menu.pause();f.click('resume');assert.equal(f.held.lower,0,'only game weapon state decides whether the weapon is drawn');
});

test('resume safely derives the weapon pose if an older game omits syncWeapon',()=>{
 for(const phase of ['contact','equip','enter','inside']){const f=setup({phase,sync:false});f.menu.open();assert.equal(f.held.lower,phase==='inside'?0:1);f.menu.pause();f.click('resume');assert.equal(f.held.lower,phase==='inside'?0:1);}
});

test('pause holds all bodycam audio through controls and restores it on resume or retry',()=>{
 const f=setup();f.menu.open();assert.equal(f.calls.audioHeld,false);
 f.menu.pause();assert.equal(f.calls.audioHeld,true);
 f.click('controls');assert.equal(f.calls.audioHeld,true);
 f.click('back');assert.equal(f.calls.audioHeld,true);
 f.click('resume');assert.equal(f.calls.audioHeld,false);
 f.game.report={success:true,total:500,seconds:30};f.game.onEnd();assert.equal(f.calls.audioHeld,true);
 f.click('retry');assert.equal(f.calls.audioHeld,false);
});

test('gesture-denied capture keeps arrival playable and later capture clears fallback',async()=>{
 for(const capture of ['reject','throw','absent']){
  const f=setup({capture});f.menu.open();await Promise.resolve();assert.equal(f.menu.state,'play');assert.equal(f.rig.freeLook,true);assert.equal(f.classes.has('playing'),true);assert.equal(f.panel.hidden,true);
  f.lock();assert.equal(f.rig.freeLook,false);assert.equal(f.classes.has('free-look'),false);f.document.exitPointerLock();assert.equal(f.menu.state,'pause');assert.equal(f.panel.hidden,false);
 }
});

test('a delayed capture rejection cannot unpause an open card',async()=>{
 const f=setup({capture:'reject'});f.menu.open();f.menu.pause();await Promise.resolve();assert.equal(f.menu.state,'pause');assert.equal(f.classes.has('playing'),false);assert.equal(f.panel.hidden,false);
});

test('success and failure show the settled amount without changing payment data, with one retry action',()=>{
 for(const success of [true,false]){
  const f=setup();f.menu.open();f.lock();const report=Object.freeze({success,total:success?945:0,seconds:141,reason:'The tenant did not survive.'});f.game.report=report;f.game.onEnd();
  assert.equal(f.menu.state,'finished');assert.equal(f.menu.frame(),false);assert.equal(f.game.report,report);assert.equal(f.panel.dataset.outcome,success?'success':'failed');assert.match(f.content.innerHTML,success?/Contract settled/:/Contract failed/);assert.match(f.content.innerHTML,success?/945 CR/:/0 CR/);assert.match(f.content.innerHTML,/2:21/);assert.match(f.content.innerHTML,/>Return to safehouse<\/a>/);assert.equal((f.content.innerHTML.match(/data-ct="retry"/g)??[]).length,1);assert.doesNotMatch(f.content.innerHTML,/ASSESSMENT|CONTRACT GRADE|CHOOSE NEXT|CONTRACT BRIEFING/);
  f.click('retry');assert.equal(f.calls.start,2);assert.equal(f.menu.state,'play');assert.equal(f.game.report,null);assert.equal(f.held.lower,1);
 }
});
