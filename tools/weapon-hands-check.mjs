import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {loadPistolFixture} from './pistol-fixture.mjs';
import {createWeaponHands,preloadWeaponHands,hasWeaponHands} from '../src/weapon-hands.js';

const makePistol=await loadPistolFixture(),pos=o=>o.getWorldPosition(new THREE.Vector3());
const pose=(right=[0,0,0],left=[0,.02,-.28])=>({hands:{right:{position:right,grip:1,trigger:0},left:{position:left,grip:1}}});
const fixture=()=>{const source=makePistol(),hands=createWeaponHands({source:source.holder});return {...source,actor:hands};};
function snapshot(root){const poses=new Map();root.traverse(o=>{if(o.isBone)poses.set(o.name,[o.position.clone(),o.quaternion.clone(),o.scale.clone()]);});return poses;}
function unchanged(root,poses){root.traverse(o=>{if(o.isBone){const[p,q,s]=poses.get(o.name);assert.ok(o.position.equals(p),o.name+' position');assert.ok(o.quaternion.equals(q),o.name+' rotation');assert.ok(o.scale.equals(s),o.name+' scale');}});}

test('held arms use the real photographed, skinned rig with independent skeletons and owned dry materials',()=>{
 const source=makePistol(),original=snapshot(source.holder),hands=createWeaponHands({source:source.holder});
 assert.equal(hands.meshes.length,1);const mesh=hands.meshes[0],sourceMesh=source.holder.getObjectByName(mesh.name);
 assert.equal(mesh.isSkinnedMesh,true);assert.equal(mesh.geometry.attributes.position.count,7346);assert.equal(mesh.geometry,sourceMesh.geometry);assert.notEqual(mesh.skeleton,sourceMesh.skeleton);assert.notEqual(mesh.material,sourceMesh.material);
 assert.equal(mesh.material.map,sourceMesh.material.map);assert.equal(mesh.material.normalMap,sourceMesh.material.normalMap);assert.match(mesh.material.map.userData.sourceFile,/arms.*baseColor/);assert.equal(mesh.material.metalness,0);assert.equal(mesh.material.metalnessMap,null);
 let rendered=0;hands.root.traverse(o=>{if(o.isMesh&&o.visible)rendered++;});assert.equal(rendered,1);unchanged(source.holder,original);hands.dispose();
});

test('real hands meet normalized M4, MP5, pump and marksman grip anchors without stretching bones',()=>{
 const f=fixture(),models=[['M4',[0,.018649,-.2775]],['MP5',[-.008315,.02378,-.27]],['870',[-.013147,.01661,-.370579]],['M24',[0,.052702,-.3425]]];
 for(const [name,left]of models){
  f.actor.update(pose([0,0,0],left),1/60);
  for(const key of ['left','right']){const h=f.actor.hands[key];assert.ok(h.contactDistance<.001,`${name} ${key} contact ${h.contactDistance}`);assert.ok(Math.abs(pos(h.upper).distanceTo(pos(h.elbow))-h.a)<1e-7);assert.ok(Math.abs(pos(h.elbow).distanceTo(pos(h.wrist))-h.b)<1e-7);assert.equal(h.clamped,false);}
 }
 f.actor.dispose();
});

test('moving reload contact and rotated parent keep palm contact, natural elbow bend and finite skin matrices',()=>{
 const f=fixture(),parent=new THREE.Group();parent.position.set(4,1.2,-3);parent.rotation.set(.08,1.6,-.1);parent.add(f.actor.root);parent.updateMatrixWorld(true);
 for(let i=0;i<=20;i++){
  const t=i/20,left=new THREE.Vector3(-.05-.08*Math.sin(t*Math.PI),-.20*t,-.20+.24*t),rotation=new THREE.Quaternion().setFromEuler(new THREE.Euler(.4*t,.35*t,-.2*t));
  f.actor.update({hands:{right:{position:[0,0,0],grip:1,trigger:0},left:{position:left,quaternion:rotation,grip:.3+.7*t}}},1/60);
  assert.ok(f.actor.hands.left.contactDistance<1e-6);assert.ok(f.actor.hands.right.contactDistance<1e-6);assert.ok(pos(f.actor.hands.left.elbow).y<pos(f.actor.hands.left.wrist).y+.05);
  for(const mesh of f.actor.meshes)for(const n of mesh.skeleton.boneMatrices)assert.ok(Number.isFinite(n));
 }
 f.actor.dispose();
});

test('grip release opens individual finger joints and right index only enters the trigger on squeeze',()=>{
 const f=fixture(),p=pose();f.actor.update(p,0);
 const right=f.actor.hands.right,left=f.actor.hands.left,rightIndex=right.fingers.find(f=>f.finger==='point'&&f.joint===2),rightMiddle=right.fingers.find(f=>f.finger==='middle'&&f.joint===2),leftMiddle=left.fingers.find(f=>f.finger==='middle'&&f.joint===2);
 const indexed=rightIndex.bone.quaternion.clone(),closedMiddle=rightMiddle.bone.quaternion.clone(),leftClosed=leftMiddle.bone.quaternion.clone();
 p.hands.right.trigger=1;f.actor.update(p,0);assert.ok(rightIndex.bone.quaternion.angleTo(indexed)>.85);assert.ok(rightMiddle.bone.quaternion.angleTo(closedMiddle)<1e-7);
 p.hands.left.grip=0;f.actor.update(p,0);assert.ok(leftMiddle.bone.quaternion.angleTo(leftClosed)>.85);assert.ok(left.contactDistance<1e-6,'release rotates fingers without sliding the palm');
 f.actor.dispose();
});

test('paused or repeated samples never accumulate IK or additive finger motion',()=>{
 const f=fixture(),sourcePose=snapshot(f.holder),p=pose([0,0,0],[.02,-.10,-.16]);p.hands.left.quaternion=[0,.11,.2,.97];p.hands.left.grip=.42;p.hands.right.trigger=.65;
 f.actor.update(p,.03);const before=snapshot(f.actor.root);for(let i=0;i<240;i++)f.actor.update(p,0);unchanged(f.actor.root,before);unchanged(f.holder,sourcePose);
 f.actor.reset();f.actor.update(p,0);unchanged(f.actor.root,before);f.actor.dispose();assert.equal(f.actor.update(p,.1),false);
});

test('unreachable or invalid targets clamp safely and original skin edges do not tear across the sleeve',()=>{
 const f=fixture();f.actor.update(pose([0,0,0],[0,.02,-.37]),0);
 const mesh=f.actor.meshes[0],vertices=[];for(let i=0;i<mesh.geometry.attributes.position.count;i++)vertices.push(mesh.getVertexPosition(i,new THREE.Vector3()).applyMatrix4(mesh.matrixWorld));
 let longest=0;for(let i=0;i<mesh.geometry.index.count;i+=3)for(let j=0;j<3;j++)longest=Math.max(longest,vertices[mesh.geometry.index.getX(i+j)].distanceTo(vertices[mesh.geometry.index.getX(i+(j+1)%3)]));
 assert.ok(longest<.065,`stretched skin edge ${longest}`);
 f.actor.update(pose([5,0,0],[-5,2,-4]),0);assert.ok(f.actor.hands.left.clamped);assert.ok(f.actor.hands.right.clamped);
 f.actor.update({left:{position:new THREE.Vector3(NaN,0,0),quaternion:[NaN,0,0,1],grip:NaN},right:{position:[Infinity,0,0]}},NaN);
 for(const h of Object.values(f.actor.hands)){assert.ok(Number.isFinite(h.contactDistance));assert.ok(Math.abs(pos(h.upper).distanceTo(pos(h.elbow))-h.a)<1e-7);}
 f.actor.dispose();
});

test('dispose frees instance materials and skeletons only, with other instances and source geometry/maps intact',()=>{
 const source=makePistol(),first=createWeaponHands({source:source.holder}),second=createWeaponHands({source:source.holder});let geometry=0,texture=0,material=0,skeleton=0;
 first.meshes[0].geometry.addEventListener('dispose',()=>geometry++);first.meshes[0].material.map.addEventListener('dispose',()=>texture++);first.meshes[0].material.addEventListener('dispose',()=>material++);
 const skel=first.meshes[0].skeleton,oldDispose=skel.dispose.bind(skel);skel.dispose=()=>{skeleton++;oldDispose();};
 first.dispose();first.dispose();assert.equal(material,1);assert.equal(skeleton,1);assert.equal(geometry,0);assert.equal(texture,0);assert.ok(second.update(pose(),0));assert.ok(second.hands.right.contactDistance<1e-6);second.dispose();
});

test('the async cache accepts a parsed original asset and prepares its native ready pose only once',async()=>{
 const source=makePistol();let loads=0;
 await Promise.all([preloadWeaponHands({load:async()=>{loads++;return{scene:source.model,animations:source.animations};}}),preloadWeaponHands({load:async()=>{throw Error('duplicate request');}})]);
 assert.equal(loads,1);assert.equal(hasWeaponHands(),true);const hands=createWeaponHands();assert.ok(Math.abs(hands.hands.right.a-.2783)<.003);assert.ok(Math.abs(hands.hands.right.b-.2617)<.003);hands.update(pose(),0);assert.ok(hands.hands.left.contactDistance<1e-6);hands.dispose();
});
