import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createHumanCharacter} from '../src/human-characters.js';
import {createPaintEffects} from '../src/paint-effects.js';
import {loadHumanFixtures} from './human-fixture.mjs';

await loadHumanFixtures();
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>new Proxy({}, {get:(target,key)=>target[key]??(()=>{}),set:(target,key,value)=>(target[key]=value,true)})})};

const paintMarks=root=>{const found=[];root.traverse(n=>{if(n.userData.paintDecal)found.push(n);});return found;};
const worldVertex=(mesh,index=0)=>mesh.localToWorld(new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,index));

test('paint projects onto a translated animated skin and follows the struck bone while retaining root cleanup',()=>{
 const scene=new THREE.Scene(),human=createHumanCharacter({role:'debtor',id:'paint-test'});scene.add(human.root);human.root.position.set(4,0,-3);human.root.rotation.y=.4;
 for(let i=0;i<10;i++)human.update({speed:1.2,armed:true,aiming:true},.1);
 scene.updateMatrixWorld(true);
 const front=new THREE.Vector3(0,0,-1).applyAxisAngle(new THREE.Vector3(0,1,0),.4),centre=new THREE.Vector3(4,1.18,-3),ray=new THREE.Raycaster(centre.clone().addScaledVector(front,2),front.clone().negate(),0,4);
 const hit=ray.intersectObject(human.root,true).find(h=>h.object.isSkinnedMesh);assert.ok(hit,'actual animated clothing must receive the shot');
 const normal=hit.face.normal.clone().transformDirection(hit.object.matrixWorld),geometry=hit.object.geometry;let sharedDisposals=0;geometry.addEventListener('dispose',()=>sharedDisposals++);
 const effects=createPaintEffects(scene,[]);effects.project(hit.point,normal,'#d1b13a',{root:human.root,size:.18,sprayPaint:false});
 const [mark]=paintMarks(human.root);assert.ok(mark,'deformed surface projection produced no mark');assert.ok(mark.parent.isBone,'fabric paint does not follow the struck limb');
 scene.updateMatrixWorld(true);const at=worldVertex(mark);assert.ok(at.distanceTo(hit.point)<.25,'paint was projected onto the bind pose');
 const local=Array.from(mark.geometry.attributes.position.array),parent=mark.parent;parent.rotation.x+=.3;scene.updateMatrixWorld(true);const moved=worldVertex(mark);assert.ok(at.distanceTo(moved)>.01,'paint stayed behind when its bone moved');assert.deepEqual(Array.from(mark.geometry.attributes.position.array),local);
 let removedGeometry=0,removedMaterial=0;mark.geometry.addEventListener('dispose',()=>removedGeometry++);mark.material.addEventListener('dispose',()=>removedMaterial++);
 effects.update(.1);effects.clearBody(human.root);assert.equal(paintMarks(human.root).length,0);assert.equal(mark.parent,null);assert.equal(removedGeometry,1);assert.equal(removedMaterial,1);assert.equal(sharedDisposals,0);human.dispose();assert.equal(sharedDisposals,0);
});

test('static cover projection remains scene-owned and clearing an actor leaves it intact',()=>{
 const scene=new THREE.Scene(),wall=new THREE.Mesh(new THREE.BoxGeometry(3,3,.2),new THREE.MeshStandardMaterial());wall.position.set(0,1.5,-2);scene.add(wall);scene.updateMatrixWorld(true);
 const effects=createPaintEffects(scene,[wall]);effects.project(new THREE.Vector3(0,1.2,-1.9),new THREE.Vector3(0,0,1),'#d1b13a',{size:.2,sprayPaint:false});
 const [mark]=paintMarks(scene);assert.ok(mark);assert.equal(mark.parent,scene);assert.ok(mark.geometry.attributes.position.count>0);effects.clearBody(new THREE.Group());assert.equal(mark.parent,scene);effects.update(25);assert.ok(mark.material.roughness>.7);
});
