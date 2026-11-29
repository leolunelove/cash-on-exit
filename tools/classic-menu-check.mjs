import * as brand from '../src/brand.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../src/classic-menu.js',import.meta.url),'utf8').replace(/^import .*;$/gm,'').replace('export function','function');
function fixture({autostart=false}={}){
 const events=new Map(),classes=new Set(),content={innerHTML:'',querySelector:()=>({focus(){}})},root={hidden:true,dataset:{},firstElementChild:content,setAttribute(){},addEventListener(type,fn){events.set('root:'+type,fn);}};
 const document={hidden:false,body:{classList:{add:(...v)=>v.forEach(x=>classes.add(x)),remove:(...v)=>v.forEach(x=>classes.delete(x))},append(){}},createElement:()=>root,getElementById:()=>null,addEventListener:(type,fn)=>events.set('doc:'+type,fn),exitPointerLock(){this.pointerLockElement=null;events.get('doc:pointerlockchange')?.();}};
 const rig={keys:new Set(['KeyW']),aiming:true},weapon={triggerHeld:true,lower:1},audio={held:false,resumes:0,hold(v){this.held=v;},resume(){this.resumes++;}},game={wave:1,kills:0,best:1,pause:4,dead:false,deadFor:0,line:()=> 'WAVE 1',pauseSound(){this.stopped=(this.stopped??0)+1;}},pad={off:false};let restarts=0;
 const canvas={focus(){}},ctx={...brand,SET:{look:1},save(){},document,window:{addEventListener:(type,fn)=>events.set('win:'+type,fn)}};vm.createContext(ctx);vm.runInContext(source+';globalThis.factory=createClassicMenu;',ctx);
 const menu=ctx.factory({canvas,rig,vm:weapon,audio,game,pad,again(){restarts++;game.wave=0;game.dead=false;game.deadFor=0;game.pause=4;},world:{meta:{classicMap:{name:'Blackout House'}}},qa:true,autostart});
 const action=value=>events.get('root:click')({target:{closest:()=>({dataset:{classic:value}})}});
 const key=code=>events.get('win:keydown')({code,preventDefault(){}});
 return{menu,root,content,rig,weapon,audio,game,pad,document,classes,action,key,events,get restarts(){return restarts;}};
}
test('classic start, controls and pause retain wave progress and stop sound and input',()=>{
 const f=fixture();f.menu.open();assert.equal(f.menu.frame(),false);assert.match(f.content.innerHTML,/Start survival/);assert.equal(f.audio.held,true);f.action('start');assert.equal(f.restarts,1);assert.equal(f.game.pause,4,'wave countdown is never overwritten by the audio pause callback');assert.equal(f.menu.frame(),true);assert.equal(f.rig.freeLook,true);assert.equal(f.weapon.triggerHeld,false);assert.equal(f.audio.held,false);f.game.wave=3;f.rig.keys.add('KeyW');f.key('Escape');assert.equal(f.menu.frame(),false);assert.equal(f.rig.keys.size,0);assert.equal(f.pad.off,true);assert.equal(f.audio.held,true);f.action('controls');assert.match(f.content.innerHTML,/WASD/);f.action('back');assert.equal(f.menu.page,'pause');f.action('resume');assert.equal(f.game.wave,3);assert.equal(f.restarts,1);assert.equal(f.audio.held,false);f.events.get('win:blur')();assert.equal(f.menu.state,'pause');f.action('start');assert.equal(f.restarts,2);assert.equal(f.game.wave,0);
});
test('death report holds the game and retry cleanly restores survival',()=>{
 const f=fixture();f.menu.open();f.action('start');f.game.wave=7;f.game.kills=31;f.game.dead=true;f.game.deadFor=2.1;assert.equal(f.menu.frame(),false);assert.equal(f.menu.state,'finished');assert.match(f.content.innerHTML,/Wave 7/);assert.match(f.content.innerHTML,/31 eliminations/);assert.match(f.content.innerHTML,/href="\?safehouse"/);assert.equal(f.audio.held,true);f.key('Escape');assert.equal(f.menu.state,'finished');f.action('start');assert.equal(f.menu.frame(),true);assert.equal(f.game.dead,false);assert.equal(f.game.wave,0);assert.equal(f.restarts,2);
});

test('configured survival launches once and controls Escape returns to its actual parent',()=>{
 const direct=fixture({autostart:true});direct.menu.open();assert.equal(direct.menu.state,'play');assert.equal(direct.root.hidden,true);assert.equal(direct.restarts,1);assert.equal(direct.audio.held,false);direct.key('Escape');direct.action('controls');direct.key('Escape');assert.equal(direct.menu.page,'pause');assert.equal(direct.restarts,1);
 const brief=fixture();brief.menu.open();brief.action('controls');brief.key('Escape');assert.equal(brief.menu.page,'start');assert.equal(brief.menu.state,'ready');assert.equal(brief.restarts,0);assert.match(brief.content.innerHTML,/Start survival/);
});
