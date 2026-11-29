import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createContractAssets} from '../src/contract-assets.js';
import {createSpecimenModels,updateSpecimen} from '../src/killhouse-models.js';
import {createHumanTrainee} from '../src/human-trainee.js';
import {AIRSOFT_WEAPONS} from '../src/training-modes.js';
import {loadHumanFixtures} from './human-fixture.mjs';
import {loadWeaponFixtures} from './weapon-fixture.mjs';

const shipped=await loadHumanFixtures();
const makePistol=await loadWeaponFixtures();

function fixture(options={}){
 const scene=new THREE.Scene(),samples=[],{vm}=makePistol();vm.fallsOn=(x,y,z,out)=>{samples.push([x,y,z]);out.set(.002,.003,.002);};const art=createContractAssets({world:{scene,...options},vm});
 return {scene,art,samples};
}
const tick=(art,seconds)=>{for(let t=0;t<seconds;t+=1/60)art.update(1/60);};
function count(root){let meshes=0,vertices=0;root.traverse(m=>{if(!m.isMesh)return;meshes++;vertices+=m.geometry.attributes.position.count;assert.ok([...m.geometry.attributes.position.array].every(Number.isFinite));});return {meshes,vertices};}
function skinned(root){const result=[];root.traverse(m=>{if(m.isSkinnedMesh)result.push(m);});return result;}
function pose(root){const result=[];root.traverse(n=>{if(n.isBone)result.push(...n.quaternion.toArray());});return result;}
const poseDistance=(a,b)=>a.reduce((sum,n,i)=>sum+Math.abs(n-b[i]),0);

test('fixtures use every shipped dressed male/female GLB with actual skins, clips and facial morphs',()=>{
 assert.equal(shipped.length,4);assert.ok(shipped.some(a=>a.meta.sex==='female'));assert.ok(shipped.some(a=>a.meta.sex==='male'));
 for(const asset of shipped){
  const meshes=skinned(asset.scene);assert.ok(meshes.length>=3,asset.id+' has no separate dressed meshes');assert.ok(asset.sourceMeta.skins>0);assert.ok(asset.sourceMeta.images>0);assert.ok(asset.animations.length>=8);
  assert.ok(meshes.some(m=>m.skeleton.bones.length>=50),asset.id+' lost its full rig');
  assert.ok(meshes.some(m=>Object.keys(m.morphTargetDictionary??{}).some(name=>/blink/i.test(name))),asset.id+' has no eyelid morphs');
  assert.ok(meshes.some(m=>Object.keys(m.morphTargetDictionary??{}).some(name=>/speech/i.test(name))),asset.id+' has no speech morph');
  for(const mesh of meshes){assert.equal(mesh.geometry.attributes.skinIndex.count,mesh.geometry.attributes.position.count);assert.equal(mesh.geometry.attributes.skinWeight.count,mesh.geometry.attributes.position.count);}
 }
});

for(const role of ['site-contact','debtor','tenant','caretaker','target','security','infected'])test(role+' uses an adult skinned character with correct live head/body hits',()=>{
 const {art}=fixture(),e=art.addPerson({id:role,appearance:role,armed:role==='target'});tick(art,.3);e.root.updateMatrixWorld(true);
 const meshes=skinned(e.body);assert.ok(meshes.length>=3);assert.ok(e.visual&&e.head?.isBone);assert.ok(meshes.every(m=>m.userData.characterResource));
 const size=new THREE.Box3().setFromObject(e.body,true).getSize(new THREE.Vector3());
 assert.ok(size.y>1.55&&size.y<1.95,'adult height '+size.y);assert.ok(size.x>.35&&size.x<.95,'resting body width '+size.x);
 const geometry=count(e.root);assert.ok(geometry.meshes<=40);assert.ok(geometry.vertices<150000);
 for(const [y,head]of [[1.62,true],[1.15,false]]){const hit=art.strike([0,y,-2],[0,0,1],3);assert.equal(hit?.person,e);assert.equal(hit.head,head);}
 if(role==='site-contact')assert.equal(e.weapon,undefined);if(role==='security'||role==='target'){assert.equal(e.weapon.userData.originalPistol,true);e.weapon.traverse(m=>{if(m.isMesh)assert.match(m.material.map.userData.sourceFile,/beretta_baseColor/);});}
 art.reset();assert.equal(art.entities.size,0);
});

test('conversation tracks a world-space listener and adds bounded gestures without moving the actor',()=>{
 const {art}=fixture(),e=art.addPerson({id:'debtor',at:[3,0,2]}),start=e.root.position.clone();tick(art,.2);const rest=pose(e.body);
 assert.equal(art.setConversation(e,{active:true,line:'Bring the account.',listener:[4,1.62,.8]}),true);
 tick(art,.6);const talking=pose(e.body);assert.ok(poseDistance(rest,talking)>.05,'conversation does not animate the skeleton');assert.equal(e.talking,true);assert.deepEqual(e.root.position.toArray(),start.toArray());assert.ok(e.visual.debug.lookYaw<-.1&&e.visual.debug.lookYaw>=-.78);assert.ok(Math.abs(e.visual.debug.lookPitch)<=.3);assert.ok(e.visual.debug.speech>0);
 assert.ok(skinned(e.body).some(m=>m.morphTargetInfluences?.some(n=>n>.001)),'conversation has no facial motion');
 const before=e.conversation.age;art.setConversation(e,{active:true,line:'Bring the account.',listener:[4,1.62,.8]});assert.equal(e.conversation.age,before,'same line retriggers a gesture');
 art.setConversation(e,{active:true,line:'Understood.',listener:[2,1.62,.8],speaking:false});assert.equal(e.conversation.age,0);tick(art,.8);assert.ok(poseDistance(talking,pose(e.body))>.05);assert.equal(e.listening,true);assert.equal(e.talking,false);assert.ok(e.visual.debug.lookYaw>.1&&e.visual.debug.lookYaw<=.78);assert.ok(e.visual.debug.speech<.001);
 art.setConversation(e,{active:false});tick(art,1.5);assert.ok(e.conversation.mix<.001);assert.equal(e.talking,false);assert.equal(e.listening,false);
 for(const n of pose(e.body))assert.ok(Number.isFinite(n));assert.deepEqual(e.root.position.toArray(),start.toArray());
});

test('render-only human enemies retain AI-owned health and animate after reparenting',()=>{
 const {art,scene,samples}=fixture(),e=art.addPerson({id:'enemy',appearance:'infected',renderOnly:true});
 assert.equal(art.people.length,0);assert.equal(art.strike([0,1.62,-2],[0,0,1]),null);assert.equal(art.hit({person:e,head:true}),false);assert.equal(e.hp,100);
 const parent=new THREE.Group();parent.position.set(4,0,6);scene.add(parent);parent.add(e.root);e.arrivalLight=true;e.gaitSpeed=1.2;tick(art,.3);
 const walking=pose(e.body);tick(art,.25);assert.ok(poseDistance(walking,pose(e.body))>.1);assert.ok(samples.some(([x,,z])=>Math.abs(x-4)<.01&&Math.abs(z-6)<.01),'parented actor lighting sampled local origin');
 e.gaitSpeed=0;e.attack=1;tick(art,.6);assert.ok(poseDistance(walking,pose(e.body))>.1,'infected attack has no skeletal motion');
 art.react(e,{hit:true});assert.equal(e.hp,100);art.react(e,{dead:true});tick(art,.8);assert.equal(e.hp,100);assert.ok(e.deathAge>.5);assert.equal(e.dead,true);
 art.react(e,{dead:false});tick(art,.2);assert.equal(e.dead,false);assert.equal(e.deathAge,0);assert.ok(pose(e.body).every(Number.isFinite));
});

test('same-model actors have independent bones and removing one preserves shared geometry for later spawns',()=>{
 const first=fixture(),second=fixture(),a=first.art.addPerson({id:'debtor'}),b=second.art.addPerson({id:'debtor'});
 const am=skinned(a.body),bm=skinned(b.body);assert.equal(am.length,bm.length);
 for(let i=0;i<am.length;i++){assert.notEqual(am[i].skeleton,bm[i].skeleton);assert.notEqual(am[i].skeleton.bones[0],bm[i].skeleton.bones[0]);assert.equal(am[i].geometry,bm[i].geometry);assert.notEqual(am[i].material,bm[i].material);}
 const original=pose(b.body);a.gaitSpeed=1.2;tick(first.art,.5);assert.deepEqual(pose(b.body),original);
 let sharedDisposed=0;const geometries=new Set(am.map(m=>m.geometry));for(const g of geometries)g.addEventListener('dispose',()=>sharedDisposed++);
 first.art.reset();assert.equal(sharedDisposed,0);assert.equal(a.root.parent,null);assert.equal(second.art.entities.get('debtor'),b);
 const c=first.art.addPerson({id:'debtor'});tick(first.art,.2);assert.ok(first.art.strike([0,1.15,-2],[0,0,1]));assert.ok(skinned(c.body).length>0);second.art.reset();first.art.reset();
});

test('human damage and death keep one health pool and stop conversation',()=>{
 const {art}=fixture(),e=art.addPerson({id:'tenant'});art.setConversation(e,{active:true,line:'Hello',listener:[0,1.6,-1]});
 assert.equal(art.hit({person:e,head:false}),false);assert.equal(e.hp,50);assert.equal(art.hit({person:e,head:false}),true);assert.equal(e.hp,0);assert.equal(art.hit({person:e,head:true}),false);
 tick(art,.8);assert.equal(e.talking,false);assert.equal(art.strike([0,1.62,-2],[0,0,1]),null);assert.equal(art.setConversation(e,{active:true}),false);
});

for(const weaponId of ['pistol','compact-smg','pump-shotgun','carbine'])test(weaponId+' selection issues the matching textured weapon at real scale in a fitted hinged case',()=>{
 const {art}=fixture(),e=art.addProp({id:'kit',kind:'weapon-case',weaponId,at:[2,.86,-1]});e.root.updateMatrixWorld(true);
 assert.equal(e.weaponId,weaponId);assert.equal(weaponId==='pistol'?e.caseWeapon.userData.originalPistol:e.caseWeapon.userData.authoredWeapon,true);assert.equal(e.caseWeapon.scale.x,1);assert.equal(e.caseWeapon.parent,e.caseContents);assert.equal(e.caseContents.parent,e.root);assert.equal(e.caseLatches.length,2);
 const weaponBounds=new THREE.Box3().setFromObject(e.caseWeapon);assert.ok(weaponBounds.min.x>2-e.caseSize[0]/2);assert.ok(weaponBounds.max.x<2+e.caseSize[0]/2);assert.ok(weaponBounds.min.z>-1-e.caseSize[2]/2);assert.ok(weaponBounds.max.z<-1+e.caseSize[2]/2);assert.ok(weaponBounds.max.y<.86+.153,'weapon intersects the closed lid foam');
 assert.equal(e.caseLid.rotation.x,0);art.setCaseProgress(e,{open:true});tick(art,.2);assert.ok(e.caseLid.rotation.x>0&&e.caseLid.rotation.x<1.91);tick(art,1.8);assert.equal(e.caseProgress,1);assert.equal(e.caseLid.rotation.x,1.91);assert.ok(e.caseLatches.every(j=>j.rotation.x<-1));
 art.setCaseProgress(e,{taken:true});assert.equal(e.caseContents.visible,false);assert.equal(e.root.visible,true);assert.equal(e.caseWeapon.parent,e.caseContents,'taken weapon cannot be cloned for the handoff');
 art.setCaseProgress(e,{open:false,taken:false});tick(art,2);assert.equal(e.caseContents.visible,true);assert.equal(e.caseProgress,0);assert.equal(e.caseLid.rotation.x,0);
 // Every authored gun surface retains its own UVs and photographic maps;
 // the small optional shell used by the reload timeline is a separate prop.
 let surfaces=0;e.caseWeapon.traverse(m=>{if(m.isMesh&&(weaponId==='pistol'||m.userData.weaponSharedGeometry)){surfaces++;assert.ok(m.geometry.attributes.uv);assert.ok(m.material.map?.isTexture);const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'};m.material.onBeforeCompile(shader);assert.ok((m.material.normalMap??shader.uniforms.tFieldNormal?.value)?.isTexture);if(weaponId==='pistol')assert.match(m.material.map.userData.sourceFile,/beretta_baseColor/);}});assert.ok(surfaces>0);
 const geometry=count(e.root);assert.ok(geometry.meshes<=180);assert.ok(geometry.vertices<150000);
});

test('Kill House uses pooled human infected with scene lighting, attacks, deaths and clean reuse',async()=>{
 const scene=new THREE.Scene(),actor={id:1,who:'pale',x:2,z:3,yaw:.4,vx:0,vz:0,hp:100,active:false,respawn:-1,blow:0};
 const [model]=await createSpecimenModels(scene,[actor]);assert.equal(model.person.appearance,'infected');assert.equal(model.person.renderOnly,true);assert.equal(model.root.visible,false);
 model.body.traverse(m=>{if(m.isMesh)assert.ok(m.material.isMeshStandardMaterial);});
 actor.active=true;actor.vz=-1;updateSpecimen(model,actor,.1);assert.equal(model.root.visible,true);assert.equal(model.root.rotation.y,actor.yaw);assert.equal(model.person.dead,false);assert.equal(model.state,'run');
 const walking=pose(model.body);actor.vz=0;actor.blow=1.1;for(let i=0;i<8;i++)updateSpecimen(model,actor,.1);assert.equal(model.state,'attack');assert.ok(poseDistance(walking,pose(model.body))>.1);assert.equal(actor.hp,100);
 actor.active=false;actor.respawn=2.0;for(let i=0;i<8;i++)updateSpecimen(model,actor,.1);assert.equal(model.person.dead,true);assert.ok(model.person.deathAge>.5);assert.equal(actor.hp,100);
 actor.respawn=-1;updateSpecimen(model,actor,.1);assert.equal(model.root.visible,false);
 actor.active=true;actor.hp=150;actor.respawn=0;actor.blow=0;updateSpecimen(model,actor,.1);assert.equal(model.root.visible,true);assert.equal(model.person.dead,false);assert.equal(model.person.deathAge,0);assert.equal(actor.hp,150);assert.ok(pose(model.body).every(Number.isFinite));model.dispose();assert.equal(scene.children.length,0);
});

for(const paint of [true,false])test((paint?'Paintball':'Airsoft')+' trainees retain protective equipment, weapon swaps and rule-owned progression',()=>{
 const actor={id:2,x:2,z:3,yaw:.4,vx:0,vz:0,hp:100,active:true,respawn:0,reload:0,stage:3,colour:'#a19a52'},original=structuredClone(actor);
 const model=createHumanTrainee(actor,AIRSOFT_WEAPONS[0],null,{paint}),scene=new THREE.Scene();scene.add(model.root);
 assert.ok(skinned(model.body).length>=3);assert.equal(model.marker.parent,model.visual.hands.right);assert.ok(model.visual.anchors?.head,'protective gear needs an oriented head anchor');
 let lens;model.body.traverse(m=>{if(m.isMesh&&m.material.color?.getHexString()==='384741')lens=m;});assert.ok(lens,'issued goggles are missing');assert.equal(lens.parent.visible,true);assert.equal(lens.parent.parent,model.visual.anchors.head);
 model.update(actor,.1);assert.equal(model.root.visible,true);assert.equal(model.root.rotation.y,actor.yaw);assert.ok(model.root.position.equals(new THREE.Vector3(2,0,3)));
 const previous=model.marker;let retired=0;previous.traverse(m=>{if(m.isMesh)m.geometry.addEventListener('dispose',()=>retired++);});model.setWeapon(AIRSOFT_WEAPONS[3]);assert.equal(previous.parent,null);assert.ok(retired>0);assert.notEqual(model.marker,previous);assert.equal(model.marker.parent,model.visual.hands.right);assert.deepEqual(actor,original,'presentation changed weapon progression/HP');
 assert.equal(model.hitPaint.visible,false);model.hitPaint.visible=true;model.setWeapon(AIRSOFT_WEAPONS[1]);assert.equal(model.hitPaint.visible,true,'weapon swap cleared body paint');
 actor.active=false;actor.respawn=2.3;model.update(actor,.1);assert.equal(model.root.visible,true);actor.respawn=.2;model.update(actor,.1);assert.equal(model.root.visible,false);actor.active=true;actor.respawn=0;model.update(actor,.1);assert.equal(model.root.visible,true);assert.equal(model.visual.debug.dead,false);assert.equal(actor.hp,100);
 let sharedGeometryDisposed=0,privateMaterialsDisposed=0;const markerMaterials=new Set();model.marker.traverse(m=>{if(m.isMesh){if(m.userData.weaponSharedGeometry)m.geometry.addEventListener('dispose',()=>sharedGeometryDisposed++);for(const material of Array.isArray(m.material)?m.material:[m.material])markerMaterials.add(material);}});for(const material of markerMaterials)material.addEventListener('dispose',()=>privateMaterialsDisposed++);model.dispose();assert.equal(sharedGeometryDisposed,0);assert.equal(privateMaterialsDisposed,markerMaterials.size);assert.equal(scene.children.length,0);
});
