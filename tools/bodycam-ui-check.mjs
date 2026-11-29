import * as brand from '../src/brand.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Evaluate the actual browser module, removing only its CSS import. This small
// DOM fixture delivers real observer-shaped changes rather than calling the
// status calculation directly for ordinary UI transitions.
const source=readFileSync(new URL('../src/bodycam-ui.js',import.meta.url),'utf8').replace(/^import .*;$/gm,'').replace('export function mountCameraInterface','function mountCameraInterface');
const module=new vm.Script(source+';mountCameraInterface;');
function fixture(className=''){
 const observers=[],listeners=new Map();
 const change=record=>{for(const observer of observers)for(const [target,options]of observer.targets)if(target===record.target&&((record.type==='childList'&&options.childList)||(record.type==='attributes'&&options.attributes&&(!options.attributeFilter||options.attributeFilter.includes(record.attributeName))))){observer.records.push(record);break;}};
 class Element{
  constructor(tag){this.tagName=tag.toUpperCase();this.id='';this.children=[];this.parentNode=null;this.dataset={};this.attributes=new Map();this._class='';this._hidden=false;this.textContent='';this.classList={contains:name=>this._class.split(/\s+/).includes(name),add:(...names)=>{this.className=[...new Set([...this._class.split(/\s+/).filter(Boolean),...names])].join(' ');},remove:(...names)=>{this.className=this._class.split(/\s+/).filter(n=>!names.includes(n)).join(' ');}};}
  set className(value){this._class=value;change({type:'attributes',target:this,attributeName:'class'});}get className(){return this._class;}
  set hidden(value){this._hidden=!!value;change({type:'attributes',target:this,attributeName:'hidden'});}get hidden(){return this._hidden;}
  append(child){child.remove();this.children.push(child);child.parentNode=this;change({type:'childList',target:this,addedNodes:[child],removedNodes:[]});}
  remove(){if(!this.parentNode)return;const parent=this.parentNode;parent.children.splice(parent.children.indexOf(this),1);this.parentNode=null;change({type:'childList',target:parent,addedNodes:[],removedNodes:[this]});}
  setAttribute(key,value){this.attributes.set(key,String(value));}getAttribute(key){return this.attributes.get(key)??null;}
 }
 class Observer{
  constructor(callback){this.callback=callback;this.targets=[];this.records=[];observers.push(this);}
  observe(target,options){this.targets.push([target,options]);}
  disconnect(){this.targets=[];this.records=[];}
 }
 const body=new Element('body');body.className=className;
 const walk=(node,fn)=>{if(fn(node))return node;for(const child of node.children){const result=walk(child,fn);if(result)return result;}return null;};
 const doc={body,hidden:false,createElement:tag=>new Element(tag),getElementById:id=>walk(body,node=>node.id===id),addEventListener(type,fn){const set=listeners.get(type)??new Set();set.add(fn);listeners.set(type,set);},removeEventListener(type,fn){listeners.get(type)?.delete(fn);}};
 const mount=module.runInNewContext({...brand}),make=(tag,id,parent=body)=>{const node=new Element(tag);node.id=id;parent.append(node);return node;};
 const flush=()=>{for(let i=0;i<12;i++){let count=0;for(const observer of observers){if(!observer.records.length)continue;const records=observer.records.splice(0);count+=records.length;observer.callback(records);}if(!count)return;}throw Error('Observer feedback loop');};
 return {doc,body,observers,listeners,make,flush,mount:()=>mount({document:doc,MutationObserver:Observer}),find:(root,cls)=>walk(root,node=>node.classList.contains(cls)),visibility(hidden){doc.hidden=hidden;for(const fn of listeners.get('visibilitychange')??[])fn();}};
}

test('the persistent camera frame is decorative, idempotent and contains no fictitious running counter',()=>{
 const f=fixture('safehouse'),ui=f.mount();assert.equal(f.mount(),ui);assert.equal(f.body.children.length,1);assert.equal(ui.element.id,'camera-interface');assert.equal(ui.element.getAttribute('aria-hidden'),'true');assert.equal(f.find(ui.element,'cam-bars').children.length,5);assert.equal(f.find(ui.element,'cam-corners').children.length,4);assert.equal(f.find(ui.element,'cam-unit').textContent,'CAM 02 / 4417');assert.equal(f.find(ui.element,'cam-format').textContent,'LOCAL / OSD');
 const visit=node=>{assert.ok(!['BUTTON','A','INPUT','SELECT','TEXTAREA'].includes(node.tagName));assert.equal(node.getAttribute('tabindex'),null);for(const child of node.children)visit(child);};visit(ui.element);assert.equal(f.find(ui.element,'cam-state').textContent,'LIVE RECORDING');assert.equal(f.find(ui.element,'cam-menu-meta').hidden,true);
});

test('field boot, menu pause and newly mounted contract overlays update the actual status',()=>{
 const f=fixture(),ui=f.mount();assert.equal(ui.element.dataset.state,'hold');f.body.classList.add('ready','playing');f.flush();assert.equal(ui.element.dataset.state,'live');
 f.body.classList.add('menu','paused','classic-mode');f.flush();assert.equal(ui.element.dataset.context,'classic');assert.equal(f.find(ui.element,'cam-state').textContent,'BUFFER HOLD');assert.equal(f.find(ui.element,'cam-menu-meta').hidden,false);
 f.body.classList.remove('menu','paused');f.flush();assert.equal(ui.element.dataset.state,'live');const panel=f.make('section','contract-panel');panel.hidden=false;f.flush();assert.equal(ui.element.dataset.state,'hold');panel.hidden=true;f.flush();assert.equal(ui.element.dataset.state,'live');panel.remove();f.flush();assert.equal(ui.element.dataset.state,'live');
});

test('training lobby, play, pause and debrief follow panel visibility without polling HUD changes',()=>{
 const f=fixture('training'),container=f.make('div','pb-ui'),panel=f.make('section','pb-panel',container),ui=f.mount();assert.equal(ui.element.dataset.context,'training');assert.equal(ui.element.dataset.state,'hold');
 panel.hidden=true;f.flush();assert.equal(ui.element.dataset.state,'live');panel.hidden=false;f.flush();assert.equal(ui.element.dataset.state,'hold');panel.hidden=true;f.flush();assert.equal(ui.element.dataset.state,'live');
 const hud=f.make('span','pb-ammo',container);hud.textContent='14';f.flush();assert.equal(ui.element.dataset.state,'live');assert.ok(f.observers.every(o=>o.targets.every(([,options])=>!options.subtree)),'observer must not watch all per-frame HUD mutations');
 panel.hidden=false;f.flush();assert.equal(f.find(ui.element,'cam-state').textContent,'BUFFER HOLD');
});

test('live safehouse station panels keep recording while pause and a hidden tab hold it',()=>{
 const f=fixture('safehouse'),panel=f.make('section','sh-panel'),ui=f.mount();panel.hidden=false;f.body.classList.add('sh-panel-open');f.flush();assert.equal(ui.element.dataset.state,'live');
 f.body.classList.add('sh-paused');f.flush();assert.equal(ui.element.dataset.state,'hold');f.body.classList.remove('sh-paused');f.flush();assert.equal(ui.element.dataset.state,'live');f.visibility(true);assert.equal(ui.element.dataset.state,'hold');f.visibility(false);assert.equal(ui.element.dataset.state,'live');
});

test('dispose disconnects observers/listeners and a cleared body can mount a fresh frame',()=>{
 const f=fixture('safehouse'),first=f.mount();first.dispose();first.dispose();assert.equal(first.element.parentNode,null);assert.ok(f.observers.every(o=>o.targets.length===0));assert.equal(f.listeners.get('visibilitychange').size,0);
 const second=f.mount();assert.notEqual(second,first);assert.equal(f.body.children.length,1);second.element.remove();f.flush();assert.ok(f.observers.every(o=>o.targets.length===0));const third=f.mount();assert.notEqual(third,second);assert.equal(f.body.children.length,1);
});

test('all three entry modules mount the camera shell after any body replacement',()=>{
 for(const file of ['main','safehouse','paintball']){
  const text=readFileSync(new URL('../src/'+file+'.js',import.meta.url),'utf8');assert.match(text,/import \{mountCameraInterface\} from '\.\/bodycam-ui\.js'/);assert.equal((text.match(/mountCameraInterface\(\)/g)??[]).length,1);
  if(file!=='main'){const clear=text.indexOf('for(const child of [...document.body.children])');assert.ok(clear>=0&&text.indexOf('mountCameraInterface();')>clear);}
 }
});

test('held menus wrap keyboard focus and release the listener on disposal',()=>{
 const f=fixture('contract-mode menu'),panel=f.make('section','contract-panel');panel.hidden=false;
 const controls=[0,1].map(()=>({getClientRects:()=>[{}],focus(){f.doc.activeElement=this;}}));
 panel.querySelectorAll=()=>controls;panel.contains=node=>node===panel||controls.includes(node);
 const ui=f.mount(),press=(shiftKey=false)=>{let prevented=false;for(const fn of f.listeners.get('keydown')??[])fn({key:'Tab',shiftKey,preventDefault(){prevented=true;}});return prevented;};
 f.doc.activeElement=controls[1];assert.equal(press(),true);assert.equal(f.doc.activeElement,controls[0]);
 assert.equal(press(true),true);assert.equal(f.doc.activeElement,controls[1]);
 f.doc.activeElement=panel;assert.equal(press(),false);
 panel.hidden=true;assert.equal(press(),false);ui.dispose();assert.equal(f.listeners.get('keydown').size,0);
});

test('physical safehouse files preserve non-modal keyboard navigation',()=>{
 const f=fixture('safehouse sh-panel-open'),panel=f.make('section','sh-panel');panel.hidden=false;
 panel.querySelectorAll=()=>{throw Error('Physical station must not trap focus');};
 const ui=f.mount();for(const fn of f.listeners.get('keydown')??[])fn({key:'Tab',preventDefault(){throw Error('Unexpected focus trap');}});ui.dispose();
});
