import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import fs from 'node:fs';
import vm from 'node:vm';
import {createLens} from '../src/lens.js';

function fixture(options){
 const targets=new Map(),frames=[];
 const renderer={autoClear:true,target:null,
  setRenderTarget(target){
   this.target=target;if(!target)return;
   assert.ok(Number.isInteger(target.width)&&target.width>0,'render target width is a positive pixel count');
   assert.ok(Number.isInteger(target.height)&&target.height>0,'render target height is a positive pixel count');
   if(!targets.has(target)){const record={disposals:0};targets.set(target,record);target.addEventListener('dispose',()=>record.disposals++);}
   assert.equal(targets.get(target).disposals,0,'disposed targets must never be rendered again');
  },
  render(scene){
   const material=scene.children[0]?.material,uniforms=material?.uniforms??{};
   const kind='uShare'in uniforms?'add':'tScene'in uniforms?'lens':'uKnee'in uniforms?'down':'uMix'in uniforms?'up':'uExposure'in uniforms?'grade':material?'meter':'scene';
   for(const uniform of Object.values(uniforms)){const value=uniform.value;if(typeof value==='number')assert.ok(Number.isFinite(value));if(value?.isVector2)assert.ok(Number.isFinite(value.x)&&Number.isFinite(value.y));}
   frames.push({kind,target:this.target,material,textures:Object.fromEntries(Object.entries(uniforms).filter(([,u])=>u.value?.isTexture).map(([key,u])=>[key,u.value]))});
  },
  readRenderTargetPixels(target,_x,_y,w,h,pixels){assert.equal(w,32);assert.equal(h,18);assert.equal(target.width,32);assert.equal(target.height,18);pixels.fill(145);},
 };
 const lens=createLens(renderer,options),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
 const render=(gathered=false)=>{frames.length=0;lens.render(scene,camera,1/60,1,false,gathered);assert.equal(renderer.target,null);assert.ok(Number.isFinite(lens.exposure)&&lens.exposure>0);assert.ok(Number.isFinite(lens.fov)&&lens.fov>0);return frames;};
 return{renderer,lens,scene,camera,targets,frames,render};
}
function assertNoGlow(f){
 const frame=f.frames.find(frame=>frame.kind==='grade'),texture=frame.textures.tG;
 assert.ok(texture.isDataTexture);assert.equal(texture.image.width,1);assert.equal(texture.image.height,1);assert.deepEqual([...texture.image.data].slice(0,3),[0,0,0]);
 assert.equal(f.frames.filter(frame=>['down','up'].includes(frame.kind)).length,0);
 return texture;
}

test('zero, hidden and narrow viewports render with finite targets and a black missing-bloom fallback',()=>{
 const f=fixture();let fallback;
 for(const[w,h]of [[0,0],[1,1],[8,16],[16,16],[16,720],[720,1],[17,17]]){
  f.lens.resize(w,h);f.render();const texture=assertNoGlow(f);fallback??=texture;assert.equal(texture,fallback,'tiny frames reuse the same fallback texture');
  assert.deepEqual(f.lens.uniforms.grade.uRes.value.toArray(),[Math.max(1,w),Math.max(1,h)]);assert.equal(f.lens.uniforms.lens.uAspect.value,Math.max(1,w)/Math.max(1,h));
 }
});

test('the first render or shutter exposure can safely precede a viewport measurement',()=>{
 const f=fixture();f.render();assertNoGlow(f);assert.deepEqual(f.lens.uniforms.grade.uRes.value.toArray(),[1,1]);
 const shutter=fixture({supersample:.35});shutter.lens.expose(shutter.scene,shutter.camera,.5,true);shutter.lens.expose(shutter.scene,shutter.camera,.5,false);
 assert.equal(shutter.renderer.autoClear,true);const gathered=shutter.frames.find(frame=>frame.kind==='add').target.texture;
 shutter.render(true);assertNoGlow(shutter);assert.equal(shutter.frames.find(frame=>frame.kind==='lens').textures.tScene,gathered);
});

test('normal-size restoration reinstates the unchanged bloom chain and releases old targets',()=>{
 const f=fixture();f.lens.resize(16,16);f.lens.expose(f.scene,f.camera,1,true);f.render(true);
 const old=[...f.targets].filter(([target])=>target.width!==32||target.height!==18);
 f.lens.resize(1280,720);for(const[,record]of old)assert.equal(record.disposals,1);f.render();
 const down=f.frames.filter(frame=>frame.kind==='down'),up=f.frames.filter(frame=>frame.kind==='up');
 assert.deepEqual(down.map(frame=>[frame.target.width,frame.target.height]),[[640,360],[320,180],[160,90],[80,45],[40,22],[20,11]]);assert.equal(up.length,5);
 assert.equal(f.frames.find(frame=>frame.kind==='grade').textures.tG,up.at(-1).target.texture);assert.equal(f.lens.uniforms.grade.uGlow.value,.32);
 const sceneTarget=f.frames.find(frame=>frame.kind==='scene').target;assert.equal(sceneTarget.width,2048);assert.equal(sceneTarget.height,1152);assert.equal(sceneTarget.samples,4);
 const count=f.targets.size;f.lens.resize(1280,720);f.render();assert.equal(f.targets.size,count,'identical resize preserves existing render targets');
 f.lens.resize(18,18);f.render();assert.equal(f.frames.filter(frame=>frame.kind==='down').length,1);assert.equal(f.frames.filter(frame=>frame.kind==='up').length,0);assert.equal(f.frames.find(frame=>frame.kind==='grade').textures.tG,f.frames.find(frame=>frame.kind==='down').target.texture);
});

test('quality changes work before measurement, at one pixel, and after restoring a normal viewport',()=>{
 const f=fixture();f.lens.set({supersample:.5,samples:0});f.lens.resize(0,0);f.render();assertNoGlow(f);
 const tiny=f.frames.find(frame=>frame.kind==='scene').target;assert.equal(tiny.width,1);assert.equal(tiny.height,1);assert.equal(tiny.samples,0);
 f.lens.set({supersample:1.6,samples:4});assert.equal(f.targets.get(tiny).disposals,1);f.render();assertNoGlow(f);
 f.lens.resize(1280,720);f.render();const first=f.frames.find(frame=>frame.kind==='scene').target;
 f.lens.set({supersample:.75,samples:2});assert.equal(f.targets.get(first).disposals,1);f.render();const reduced=f.frames.find(frame=>frame.kind==='scene').target;
 assert.equal(reduced.width,960);assert.equal(reduced.height,540);assert.equal(reduced.samples,2);assert.equal(f.frames.filter(frame=>frame.kind==='down').length,6);
 const count=f.targets.size;f.lens.set({supersample:.75,samples:2});f.render();assert.equal(f.targets.size,count);assert.equal(f.targets.get(reduced).disposals,0);
});

test('fractional or unavailable viewport measurements cannot create zero or non-finite dimensions',()=>{
 const f=fixture({supersample:.1});
 for(const[w,h]of [[.1,.2],[-3,0],[NaN,Infinity],[undefined,undefined]]){f.lens.resize(w,h);f.render();assertNoGlow(f);assert.deepEqual(f.lens.uniforms.grade.uRes.value.toArray(),[1,1]);}
});

test('main renderer initialization and resize keep camera projection finite at zero viewport and reduced pixel ratio',()=>{
 const source=fs.readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 const initial=source.match(/^renderer\.setSize\(.+;$/m)?.[0];assert.ok(initial);
 const resize=source.slice(source.indexOf('function resize() {'),source.indexOf("window.addEventListener('resize', resize)"));
 const f=fixture(),scheduled=[];
 const renderer={pixelRatio:.5,width:0,height:0,setSize(w,h,style){assert.ok(w>=1&&h>=1);assert.equal(style,false);this.width=w;this.height=h;},getDrawingBufferSize(size){return size.set(Math.floor(this.width*this.pixelRatio),Math.floor(this.height*this.pixelRatio));}};
 const context={THREE,renderer,lens:f.lens,camera:f.camera,window:{innerWidth:0,innerHeight:0},menu:{state:'pause'},requestAnimationFrame:fn=>scheduled.push(fn),tick(){}};vm.createContext(context);
 new vm.Script(initial+'\n'+resize).runInContext(context);assert.equal(renderer.width,1);assert.equal(renderer.height,1);
 for(const[w,h,ratio]of [[0,0,.5],[0,720,.75],[16,16,1],[1280,720,1.25]]){
  context.window.innerWidth=w;context.window.innerHeight=h;renderer.pixelRatio=ratio;context.resize();
  assert.ok(Number.isFinite(f.camera.aspect)&&f.camera.aspect>0);assert.ok(f.camera.projectionMatrix.elements.every(Number.isFinite));assert.ok(f.lens.uniforms.grade.uRes.value.x>=1&&f.lens.uniforms.grade.uRes.value.y>=1);f.render();
 }
 assert.equal(scheduled.length,4);assert.equal(f.camera.aspect,1600/900);assert.deepEqual(f.lens.uniforms.grade.uRes.value.toArray(),[1600,900]);
});
