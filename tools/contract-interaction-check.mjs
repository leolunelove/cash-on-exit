import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {loadWeaponFixtures} from './weapon-fixture.mjs';
import {createContractInteraction} from '../src/contract-interaction.js';

const makePistol=await loadWeaponFixtures();
async function actualRig(){
 const {vm,holder,hands}=makePistol();
 const camera=new THREE.PerspectiveCamera(70,16/9,.03,30);camera.position.set(0,1.42,0);camera.updateMatrixWorld();
 hands.position.set(.025,1.42-.165,-.4);hands.rotation.x=-5*Math.PI/180;
 const world={scene:new THREE.Scene()};world.scene.add(hands);world.scene.updateMatrixWorld(true);vm.lower=0;
 return {world,vm,holder,camera,rig:{yaw:0},create(){return createContractInteraction(this);}};
}
const advance=(helper,seconds)=>{for(let elapsed=0;elapsed<seconds-1e-8;elapsed+=.01)helper.update(Math.min(.01,seconds-elapsed));};
const pos=bone=>bone.getWorldPosition(new THREE.Vector3());

test('headless interactions commit exactly once, finish in order, and reject overlapping actions',()=>{
 for(const [kind,commit,duration]of [['door',.30,.75],['weapon-case',.90,1.4]]){
  const helper=createContractInteraction({}),events=[];assert.equal(helper.start(kind,{onCommit:()=>events.push('commit'),onComplete:()=>events.push('complete')}),true);assert.equal(helper.start('door'),false);assert.equal(helper.active,true);assert.equal(helper.kind,kind);
  advance(helper,commit-.02);assert.equal(helper.committed,false);assert.deepEqual(events,[]);advance(helper,.03);assert.equal(helper.committed,true);assert.deepEqual(events,['commit']);advance(helper,duration);assert.deepEqual(events,['commit','complete']);assert.equal(helper.active,false);assert.equal(helper.progress,1);helper.update(1);assert.equal(events.length,2);helper.dispose();assert.equal(helper.start('door'),false);
 }
});

test('reset cancels without callbacks and zero elapsed time pauses the action',()=>{
 const vm={},helper=createContractInteraction({vm});let calls=0;assert.equal(helper.start('unknown'),false);helper.start('weapon-case',{onCommit:()=>calls++,onComplete:()=>calls++});advance(helper,.25);const progress=helper.progress,lower=helper.lower;helper.update(0);helper.update(NaN);helper.update(-1);assert.equal(helper.progress,progress);assert.equal(helper.lower,lower);assert.ok(vm.interactionLower>0);helper.cancel();assert.equal(helper.progress,0);assert.equal(helper.active,false);assert.equal(vm.interactionLower,0);advance(helper,2);assert.equal(calls,0);helper.dispose();
});

test('actual textured rig reaches a door handle with independent bones and unchanged limb lengths',async()=>{
 const fixture=await actualRig(),helper=fixture.create(),target=new THREE.Vector3(.14,1.04,-.69),originalBones=new Map();fixture.holder.traverse(o=>{if(o.isBone)originalBones.set(o.name,{p:o.position.clone(),q:o.quaternion.clone()});});
 let commits=0;helper.start('door',{target,onCommit:()=>commits++});advance(helper,.30);assert.equal(helper.root.visible,true);assert.equal(fixture.vm.hands.visible,false);assert.ok(helper.handlePress>.99);assert.ok(helper.contactDistance<.12,`palm distance ${helper.contactDistance}`);
 const upper=helper.root.getObjectByName('R_arm_025'),elbow=helper.root.getObjectByName('R_elbow_026'),wrist=helper.root.getObjectByName('R_wrist_028');assert.ok(Math.abs(pos(upper).distanceTo(pos(elbow))-.2783)<.003);assert.ok(Math.abs(pos(elbow).distanceTo(pos(wrist))-.2617)<.003);
 let visibleMeshes=0;helper.root.traverse(o=>{if(o.isMesh&&o.visible){visibleMeshes++;assert.equal(o.isSkinnedMesh,true);assert.match(o.material.name,/arm/);const original=fixture.holder.getObjectByName(o.name);assert.equal(o.geometry,original.geometry);assert.equal(o.material,original.material);assert.notEqual(o.skeleton,original.skeleton);o.skeleton.update();for(const number of o.skeleton.boneMatrices)assert.ok(Number.isFinite(number));o.computeBoundingBox();assert.ok(o.boundingBox.getSize(new THREE.Vector3()).length()<200);}});assert.equal(visibleMeshes,1);
 fixture.holder.traverse(o=>{if(o.isBone){assert.ok(o.position.equals(originalBones.get(o.name).p));assert.ok(o.quaternion.equals(originalBones.get(o.name).q));}});advance(helper,.5);assert.equal(commits,1);assert.equal(fixture.vm.hands.visible,true);assert.equal(helper.root.visible,false);helper.dispose();
});

test('case sequence uses left latch then right grip, follows moving player, and does not move the camera',async()=>{
 const f=await actualRig(),helper=f.create(),target=new THREE.Vector3(.07,.99,-.63),cameraStart=f.camera.position.clone();let committed=false;helper.start('weapon-case',{target,onCommit:()=>committed=true});advance(helper,.32);
 const left=helper.root.getObjectByName('L_wrist_03'),right=helper.root.getObjectByName('R_wrist_028'),finger=helper.root.getObjectByName('R_point2_034');const firstLeft=pos(left),firstRight=pos(right),openFinger=finger.quaternion.clone();assert.ok(firstLeft.z<firstRight.z-.1,'left hand reaches the case latch first');
 advance(helper,.56);assert.equal(committed,false);assert.ok(helper.contactDistance<.12,`grip distance ${helper.contactDistance}`);assert.ok(finger.quaternion.angleTo(openFinger)>.3,'fingers curl around the weapon');assert.ok(f.camera.position.equals(cameraStart));
 f.camera.position.x=.08;f.camera.updateMatrixWorld();helper.update(.02);const shoulder=pos(helper.root.getObjectByName('R_arm_025'));assert.ok(shoulder.x>.2,'arm stays attached when the wearer steps sideways');advance(helper,.03);assert.equal(committed,true);const contactZ=pos(right).z;advance(helper,.18);assert.ok(pos(right).z>contactZ,'right hand lifts back toward the held pose');advance(helper,.4);assert.equal(helper.active,false);helper.dispose();
});

test('a static door point follows its hinged leaf and reset preserves shared assets and prior visibility',async()=>{
 const f=await actualRig(),leaf=new THREE.Mesh(new THREE.BoxGeometry(.85,2,.04),new THREE.MeshBasicMaterial());leaf.position.set(-.45,0,-.69);f.world.scene.add(leaf);const target=new THREE.Vector3(.12,1.04,-.69),door={at:[0,-.69],parts:[{mesh:leaf}]},helper=f.create();f.vm.hands.visible=false;
 let geometryDisposals=0,materialDisposals=0;f.holder.traverse(o=>{if(o.isMesh){o.geometry.addEventListener('dispose',()=>geometryDisposals++);o.material.addEventListener('dispose',()=>materialDisposals++);}});
 helper.start('door',{target,door});advance(helper,.30);const wrist=helper.root.getObjectByName('R_wrist_028'),before=pos(wrist);leaf.rotation.y=-.20;leaf.updateMatrixWorld(true);helper.update(.02);assert.ok(pos(wrist).distanceTo(before)>.025,'grip tracks actual leaf rotation');helper.reset();assert.equal(f.vm.hands.visible,false);assert.equal(helper.root.visible,false);helper.dispose();assert.equal(geometryDisposals,0);assert.equal(materialDisposals,0);assert.ok(!f.world.scene.children.includes(helper.root));
});

test('a paired-door pull keeps the hand on the selected second leaf as the other leaf moves',async()=>{
 const f=await actualRig(),geometry=new THREE.BoxGeometry(.5,2,.04);geometry.translate(.25,1,0);
 const left=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial()),right=new THREE.Mesh(geometry.clone(),new THREE.MeshBasicMaterial());left.name='door_left';right.name='door_right';left.position.set(-.8,0,-.69);right.position.set(-.15,0,-.69);f.world.scene.add(left,right);f.world.scene.updateMatrixWorld(true);
 const target=new THREE.Vector3(.12,1.04,-.69),local=right.worldToLocal(target.clone()),door={at:[0,-.69],parts:[{mesh:left},{mesh:right}]};
 for(const explicit of [true,false]){
  left.rotation.y=right.rotation.y=0;f.world.scene.updateMatrixWorld(true);const helper=f.create();
  helper.start('door',{target,door,...(explicit?{contact:{point:target,leaf:right,part:door.parts[1],normal:new THREE.Vector3(0,0,1),mode:'pull'}}:{})});advance(helper,.30);if(explicit)assert.equal(helper.mode,'pull');const wrist=helper.root.getObjectByName('R_wrist_028'),before=pos(wrist);
  left.rotation.y=.8;right.rotation.y=-.2;f.world.scene.updateMatrixWorld(true);helper.update(.03);const moved=right.localToWorld(local.clone());assert.ok(helper.contactDistance<.035,'hand must remain in contact with selected right leaf');assert.ok(pos(wrist).z>before.z+.025,'pull follows the handle toward the wearer');assert.ok(moved.z>target.z);helper.reset();helper.dispose();
 }
});

test('selected case weapon visibly lifts with the grip, then hands off without disposing case assets',async()=>{
 const {createContractAssets}=await import('../src/contract-assets.js');
 for(const weaponId of ['pistol','carbine']){
  const f=await actualRig(),art=createContractAssets({world:f.world,vm:f.vm,rig:f.rig}),gear=art.addProp({id:'gear',kind:'weapon-case',at:[0,.86,-.68],weaponId}),helper=f.create();
  gear.root.updateWorldMatrix(true,true);const source=gear.caseWeapon,start=source.getWorldPosition(new THREE.Vector3()),startQ=source.getWorldQuaternion(new THREE.Quaternion());let disposed=0,commits=0;
  source.traverse(o=>{if(o.isMesh)o.geometry.addEventListener('dispose',()=>disposed++);});
  helper.start('weapon-case',{target:new THREE.Vector3(0,1.03,-.68),pickup:source,onCommit:()=>{commits++;art.setCaseProgress(gear,{open:true,taken:true});}});
  advance(helper,.89);let carry=helper.root.getObjectByName('carried_case_weapon');assert.ok(carry);assert.equal(carry.visible,false);advance(helper,.02);assert.equal(commits,1);assert.equal(gear.caseContents.visible,false);assert.equal(carry.visible,true);assert.ok(carry.position.distanceTo(start)<.035,'handoff starts at the exact stowed weapon');assert.ok(carry.quaternion.angleTo(startQ)<.02);
  advance(helper,.17);assert.ok(carry.position.y>start.y+.05,'weapon lifts from the foam with the hand');assert.ok(carry.quaternion.angleTo(startQ)>.2,'weapon rolls from stowed to held orientation');let visibleMeshes=0;carry.traverse(o=>{if(o.isMesh&&o.visible){visibleMeshes++;assert.equal(o.layers.mask,2);}});assert.ok(visibleMeshes>0);assert.equal(weaponId==='pistol'?source.userData.originalPistol:source.userData.authoredWeapon,true);assert.equal(weaponId==='pistol'?carry.children[0].userData.originalPistol:carry.children[0].userData.authoredWeapon,true);carry.traverse(o=>{if(o.isMesh&&o.visible){assert.ok(o.material.map?.isTexture);if(weaponId==='pistol')assert.match(o.material.map.userData.sourceFile,/beretta_baseColor/);assert.doesNotMatch(o.material.name,/arms/);}});assert.ok(carry.scale.distanceTo(new THREE.Vector3(1,1,1))<1e-9,'the actual weapon must not grow during pickup');assert.equal(f.vm.hands.visible,false,'ordinary viewmodel stays hidden during pickup');
  advance(helper,.4);assert.equal(helper.active,false);assert.equal(helper.root.getObjectByName('carried_case_weapon'),undefined);assert.equal(disposed,0);assert.equal(source.parent,gear.caseContents);helper.dispose();art.reset();
 }
});


test('door contact keeps the cut sleeve below the chest camera without stretching any skin triangles',async()=>{
 const f=await actualRig();f.camera.rotation.x=-.5;f.camera.updateMatrixWorld(true);const helper=f.create();helper.start('door',{target:[.14,1.04,-.69]});advance(helper,.33);
 let mesh;helper.root.traverse(o=>{if(o.isSkinnedMesh)mesh=o;});mesh.updateWorldMatrix(true,false);mesh.skeleton.update();const geometry=mesh.geometry,positions=geometry.attributes.position,vertices=[],ndc=new THREE.Vector3();
 for(let i=0;i<positions.count;i++){
  const vertex=mesh.getVertexPosition(i,new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);vertices.push(vertex);
  // This rig's cut sleeve opening is the last 2.4 cm at each upper arm.
  if(positions.getZ(i)<-29){ndc.copy(vertex).project(f.camera);if(ndc.z>0&&ndc.z<1&&Math.abs(ndc.x)<1)assert.ok(ndc.y<=-1,`proximal sleeve entered view at ${ndc.toArray()}`);}
 }
 let longest=0;const indices=geometry.index;
 for(let i=0;i<indices.count;i+=3)for(let j=0;j<3;j++)longest=Math.max(longest,vertices[indices.getX(i+j)].distanceTo(vertices[indices.getX(i+(j+1)%3)]));
 assert.ok(longest<.06,`stretched skin edge ${longest}`);assert.ok(helper.contactDistance<.02);helper.dispose();
});

test('board repair commits once at the final press and cancels cleanly before it',()=>{
 const cues=[],helper=createContractInteraction({audio:{one:(...args)=>cues.push(args)}}),events=[];
 assert.equal(helper.start({kind:'barrier-repair',target:[0,1.1,-.6],normal:[0,0,1],onCommit:()=>events.push('commit'),onComplete:()=>events.push('complete')}),true);
 advance(helper,.87);assert.equal(helper.committed,false);assert.deepEqual(events,[]);assert.equal(helper.handlePress,0);helper.update(0);assert.deepEqual(events,[]);advance(helper,.02);assert.equal(helper.committed,true);assert.deepEqual(events,['commit']);assert.deepEqual(cues,[],'board seating must not play a magazine/UI click');advance(helper,.5);assert.deepEqual(events,['commit','complete']);assert.equal(helper.active,false);assert.equal(helper.lower,0);
 helper.start('barrier-repair',{target:[0,1.1,-.6],onCommit:()=>events.push('cancelled-commit')});advance(helper,.7);helper.cancel();advance(helper,2);assert.deepEqual(events,['commit','complete']);helper.dispose();
});

test('actual repair hands brace and seat a board with two short strokes without stretching the rig',async()=>{
 const f=await actualRig(),helper=f.create(),target=new THREE.Vector3(0,1.1,-.60),normal=new THREE.Vector3(0,0,1),cameraBefore=f.camera.position.clone(),sourceBones=[];
 f.holder.traverse(o=>{if(o.isBone)sourceBones.push([o,o.position.clone(),o.quaternion.clone()]);});
 helper.start('barrier-repair',{target,normal});advance(helper,.40);
 const left=helper.root.getObjectByName('L_wrist_03'),right=helper.root.getObjectByName('R_wrist_028'),brace=pos(left),seated=pos(right);
 assert.ok(helper.root.visible);assert.equal(f.vm.hands.visible,false);assert.ok(brace.x<seated.x-.15,'left hand braces the other side of the board');
 advance(helper,.10);const firstWindup=pos(right);assert.ok(firstWindup.z>seated.z+.055,'palm draws back a short distance');assert.ok(pos(left).distanceTo(brace)<.008,'bracing hand stays on the board');
 advance(helper,.12);const firstPress=pos(right);assert.ok(firstPress.z<firstWindup.z-.055);advance(helper,.14);const secondWindup=pos(right);assert.ok(secondWindup.z>firstPress.z+.045);advance(helper,.12);assert.ok(pos(right).z<secondWindup.z-.045);assert.ok(helper.contactDistance<.055,'final palm seats on the board');assert.equal(helper.committed,true);
 for(const side of ['L','R']){const upper=helper.root.getObjectByName(side==='L'?'L_arm_00':'R_arm_025'),elbow=helper.root.getObjectByName(side==='L'?'L_elbow_01':'R_elbow_026'),wrist=helper.root.getObjectByName(side==='L'?'L_wrist_03':'R_wrist_028');assert.ok(Math.abs(pos(upper).distanceTo(pos(elbow))-.2783)<.003);assert.ok(Math.abs(pos(elbow).distanceTo(pos(wrist))-.2617)<.003);}
 let visible=0;helper.root.traverse(o=>{if(o.isMesh&&o.visible){visible++;assert.ok(o.isSkinnedMesh);assert.match(o.material.name,/arms/);}});assert.equal(visible,1);assert.ok(f.camera.position.equals(cameraBefore));for(const [bone,p,q]of sourceBones){assert.ok(bone.position.equals(p));assert.ok(bone.quaternion.equals(q));}
 helper.cancel();assert.equal(f.vm.hands.visible,true);assert.equal(helper.root.visible,false);assert.equal(helper.lower,0);helper.dispose();
});
