import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {loadHumanFixtures} from './human-fixture.mjs';
import {createHumanCharacter,hasHumanCharacters,preloadHumanCharacters,registerHumanCharacterAssets} from '../src/human-characters.js';

const assets=await loadHumanFixtures();
const advance=(actor,state,seconds)=>{for(let t=0;t<seconds-1e-7;t+=1/60)actor.update(state,Math.min(1/60,seconds-t));};
const skin=actor=>{let found;actor.root.traverse(o=>{if(o.isSkinnedMesh&&!found)found=o;});return found;};
const rayAt=(actor,y,x=0)=>{actor.root.updateWorldMatrix(true,true);const ray=new THREE.Raycaster(new THREE.Vector3(x,y,-3),new THREE.Vector3(0,0,1));return ray.intersectObject(actor.root,true)[0];};

test('preload uses actual manifest GLBs and deterministic role variants with adult anatomy',()=>{
 assert.ok(hasHumanCharacters());assert.equal(assets.length,4);
 for(const asset of assets){assert.ok(asset.sourceMeta.skins>0);assert.ok(asset.animations.some(c=>c.name==='walk'));assert.ok(asset.animations.some(c=>c.name==='idle_breathe'));assert.equal(asset.meta.license??'CC0-1.0','CC0-1.0');}
 const tenant=createHumanCharacter({role:'tenant',id:'ada'}),worker=createHumanCharacter({role:'caretaker',id:'caretaker'}),same=createHumanCharacter({role:'tenant',id:'ada'});
 assert.equal(tenant.variant,'resident-female');assert.equal(worker.variant,'worker-male');assert.equal(tenant.variant,same.variant);
 for(const [role,variant]of [['debtor','resident-male'],['site-contact','worker-male'],['caretaker','worker-male'],['target','younger-male'],['tenant','resident-female']]){const actor=createHumanCharacter({role,id:'role-check'});assert.equal(actor.variant,variant);actor.dispose();}
 for(const actor of [tenant,worker,same]){const size=new THREE.Box3().setFromObject(actor.root,true).getSize(new THREE.Vector3());assert.ok(size.y>1.65&&size.y<1.9,`${actor.variant} height ${size.y}`);assert.ok(actor.head?.isBone);assert.ok(actor.hands.right);assert.ok(actor.anchors.head);assert.ok(actor.anchors.head.getWorldPosition(new THREE.Vector3()).y>1.52);actor.dispose();}
});

test('clones share asset geometry/maps but isolate skeletons, morphs and material ownership',()=>{
 const disposals=[],adapter=(source,details)=>{assert.ok(details.slot);const m=source.clone();m.addEventListener('dispose',()=>disposals.push(m));return m;};
 const a=createHumanCharacter({role:'tenant',id:'one',materialAdapter:adapter}),b=createHumanCharacter({role:'tenant',id:'two',materialAdapter:adapter}),sa=skin(a),sb=skin(b);assert.equal(sa.geometry,sb.geometry);assert.notEqual(sa.skeleton,sb.skeleton);assert.notEqual(sa.material,sb.material);assert.notEqual(sa.morphTargetInfluences,sb.morphTargetInfluences);
 const baseline=b.bones.head.quaternion.clone();advance(a,{talking:true,lookAt:[2,1.7,-2],conversationAge:.6},.7);assert.ok(b.bones.head.quaternion.angleTo(baseline)<1e-7);assert.ok(a.debug.speech>.01);assert.equal(b.debug.speech,0);
 let geometryDisposed=0,mapDisposed=0;sa.geometry.addEventListener('dispose',()=>geometryDisposed++);sa.material.map?.addEventListener('dispose',()=>mapDisposed++);const parent=new THREE.Group();parent.add(a.root);a.dispose();assert.equal(a.root.parent,parent,'dispose preserves hierarchy for attached-prop cleanup');assert.equal(geometryDisposed,0);assert.equal(mapDisposed,0);assert.ok(disposals.length>0);advance(b,{speed:1},.1);assert.ok(Number.isFinite(b.bones.head.quaternion.w));b.dispose();
});

test('real locomotion changes leg poses at travel speed without moving authoritative root',()=>{
 const a=createHumanCharacter({role:'civilian',id:'walking'});a.root.position.set(3,0,2);const position=a.root.position.clone(),before=a.bones.thigh_l.quaternion.clone();advance(a,{speed:1.35},.35);assert.ok(a.debug.moveMix>.85);assert.ok(Math.abs(a.debug.walkRate-1)<.001);assert.ok(a.bones.thigh_l.quaternion.angleTo(before)>.07);assert.ok(a.root.position.equals(position));
 const time=a.debug.walkTime;advance(a,{speed:.675},.2);assert.ok(Math.abs(a.debug.walkRate-.5)<.001);assert.ok(a.debug.walkTime!==time);advance(a,{speed:0},1);assert.ok(a.debug.moveMix<.001);assert.ok(a.root.position.equals(position));a.dispose();
});

test('gaze/speech/blinks are bounded and repeated paused updates do not accumulate additive pose',()=>{
 const a=createHumanCharacter({role:'site-contact',id:'paused'}),state={speed:0,lookAt:[2,1.7,-2],talking:true,conversationAge:.6,armed:true,aiming:true};advance(a,state,1);
 const before=new Map(Object.entries(a.bones).map(([name,bone])=>[name,bone.quaternion.clone()]));for(let i=0;i<250;i++)a.update(state,0);
 for(const [name,q]of before)assert.ok(q.clone().normalize().angleTo(a.bones[name].quaternion.clone().normalize())<1e-6,`paused pose drift: ${name}`);assert.ok(Math.abs(a.debug.lookYaw)<=.78);assert.ok(Math.abs(a.debug.lookPitch)<=.30);assert.ok(a.debug.speech>.01&&a.debug.speech<.25);
 let blink=0;for(let i=0;i<480;i++){a.update({lookAt:[-2,1.7,-2],listening:true},1/60);blink=Math.max(blink,a.debug.blink);}assert.ok(blink>.75);assert.ok(a.debug.speech<.001);assert.ok(a.debug.lookYaw>0);a.dispose();
});

test('weapon and face attachments stay attached; aimed barrel follows public -Z convention',()=>{
 const a=createHumanCharacter({role:'target',id:'weapon'});a.root.rotation.y=.6;advance(a,{armed:true,aiming:true,speed:0},1.2);
 const forward=new THREE.Vector3(0,0,-1).applyQuaternion(a.hands.right.getWorldQuaternion(new THREE.Quaternion())),wanted=new THREE.Vector3(0,0,-1).applyQuaternion(a.root.quaternion);assert.ok(forward.dot(wanted)>.98,`barrel direction ${forward.toArray()}`);
 const headBefore=a.anchors.head.getWorldPosition(new THREE.Vector3());advance(a,{armed:true,lookAt:[3,1.8,-1],talking:true,conversationAge:.4},.4);assert.ok(a.anchors.head.getWorldPosition(new THREE.Vector3()).distanceTo(headBefore)>.001);assert.ok(a.hands.right.parent===a.bones.hand_r);assert.ok(a.anchors.head.parent===a.head);a.dispose();
});

test('current deformed skin supplies head/body hit classification through animation and gaze',()=>{
 const a=createHumanCharacter({role:'site-contact',id:'hits'});a.update({},0);const face=rayAt(a,1.64),body=rayAt(a,1.14);assert.ok(face,'face has real geometry');assert.equal(a.classifyHit(face),'head');assert.ok(body);assert.equal(a.classifyHit(body),'body');
 advance(a,{speed:.8,lookAt:[.3,1.7,-2]},.3);const hit=rayAt(a,1.13);assert.ok(hit);assert.equal(a.classifyHit(hit),'body');assert.ok(hit.distance>2.4&&hit.distance<3.5);
 const parent=new THREE.Group();parent.position.set(4,0,-3);parent.rotation.y=Math.PI;parent.add(a.root);a.update({speed:0},.016);
 const movedRay=new THREE.Raycaster(new THREE.Vector3(4,1.14,0),new THREE.Vector3(0,0,-1)),movedHit=movedRay.intersectObject(a.root,true)[0];assert.ok(movedHit,'translated and rotated skin remains hittable');assert.equal(a.classifyHit(movedHit),'body');assert.ok(movedHit.distance>2.3&&movedHit.distance<3.5);a.dispose();
});

test('infected remain human with restrained facial movement, then fall and reset independently of AI state',()=>{
 const a=createHumanCharacter({role:'infected',id:'infected-3',infected:true}),rootAt=a.root.position.clone();advance(a,{speed:.8,attack:.6},.5);assert.ok(a.debug.speech>.05&&a.debug.speech<.12);const q=a.bones.upperarm_r.quaternion.clone();advance(a,{speed:0,attack:0,dead:true},1.2);assert.equal(a.debug.dead,true);assert.ok(a.debug.deathAge>=1.1);assert.ok(a.root.position.equals(rootAt));assert.ok(a.bones.upperarm_r.quaternion.angleTo(q)>.05);advance(a,{dead:false,speed:0},.4);assert.equal(a.debug.dead,false);assert.equal(a.debug.deathAge,0);assert.ok(new THREE.Box3().setFromObject(a.root,true).max.y>1.5);a.dispose();
});

test('injected async preload caches templates and rejects missing production initialization',async()=>{
 registerHumanCharacterAssets([]);assert.equal(hasHumanCharacters(),false);assert.throws(()=>createHumanCharacter({role:'tenant'}),/preloaded/);let calls=0;const progress=[];
 const manifest={entries:assets.map(a=>({...a.meta,id:a.id,url:a.id}))},loader={async loadAsync(id){calls++;return assets.find(a=>a.id===id);}};
 const first=preloadHumanCharacters({manifest,loader,onProgress:p=>progress.push(p)}),second=preloadHumanCharacters({manifest,loader});await Promise.all([first,second]);assert.equal(calls,assets.length);assert.equal(progress.at(-1),1);assert.equal(hasHumanCharacters(),true);await preloadHumanCharacters({manifest,loader});assert.equal(calls,assets.length);
});
