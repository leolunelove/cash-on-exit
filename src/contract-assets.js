import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {KIT} from './asset-materials.js';
import {createOriginalPistolProp} from './contract-weapon.js';
import {createWeaponVisual,fieldWeaponDescriptor} from './weapon-library.js';
import {MOVING} from './world.js';
import {createHumanCharacter} from './human-characters.js';
import {createHumanMaterial} from './human-lighting.js';
import {createBakedWeaponMaterial} from './weapon-materials.js';

const AXES=[new THREE.Vector3(1,0,0),new THREE.Vector3(-1,0,0),new THREE.Vector3(0,1,0),new THREE.Vector3(0,-1,0),new THREE.Vector3(0,0,1),new THREE.Vector3(0,0,-1)];
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const vector=value=>value?.isVector3?value.clone():Array.isArray(value)?new THREE.Vector3(...value):new THREE.Vector3(value?.x??0,value?.y??0,value?.z??0);

/** Local contract dressing and human actors for the original baked building.
 * root.position (also exposed as at) is authoritative; movement, AI and use
 * interactions belong to the contract controller. No network or game globals.
 */
export function createContractAssets({world,vm,rig,camera}){
  const entities=new Map(),people=[],ray=new THREE.Raycaster(),sample=new THREE.Vector3(),floorLight=new THREE.Vector3();
  let clock=0,serial=0;
  const temporaryTextures=new Set();

  function lightEntity(entity){
    entity.root.getWorldPosition(sample);sample.y+=entity.kind==='person'?1.25:.45;
    if(vm.fallsOn)vm.fallsOn(sample.x,sample.y,sample.z,floorLight);else floorLight.set(.003,.003,.003);
    // The approach lies outside the interior bake. Its practical fixtures have
    // a small local ambient contribution so the waiting contact remains legible.
    if(entity.arrivalLight)floorLight.max(new THREE.Vector3(.0017,.0019,.0018));
    for(let i=0;i<6;i++){
      const light=vm.radiance?vm.radiance(sample,AXES[i]):floorLight;
      entity.light.to[i].copy(light).multiplyScalar(.85).addScaledVector(floorLight,entity.kind==='person'?1.0:.08).clampScalar(.000018,.25);
      if(entity.arrivalLight)entity.light.to[i].max(floorLight.clone().multiplyScalar(entity.kind==='person'?.28:1));
    }
    if(!entity.lit){entity.light.now.forEach((v,i)=>v.copy(entity.light.to[i]));entity.lit=true;}
  }
  function litMaterial(entity,colour,map=null){
    const key=String(colour)+'|'+(map?.uuid??'');if(entity.materials.has(key))return entity.materials.get(key);
    // Basic materials are lit from the same bake as the room. MOVING adds its
    // existing shadowed torch/flash contribution, so these are never full-bright.
    if(world.actorLighting==='scene'){const m=new THREE.MeshStandardMaterial({color:colour,map,roughness:.92,metalness:0});entity.materials.set(key,m);return m;}
    const m=new THREE.MeshBasicMaterial({color:colour,map,toneMapped:false});
    m.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,world.flash??{}, {uContractLight:{value:entity.light.now}});
      shader.vertexShader='varying vec3 vContractW; varying vec3 vContractN;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvContractW=(modelMatrix*vec4(position,1.0)).xyz; vContractN=normalize(mat3(modelMatrix)*normal);');
      shader.fragmentShader='varying vec3 vContractW; varying vec3 vContractN; uniform vec3 uContractLight[6];\n'+(world.flash?MOVING:'vec3 movingLight(vec3 W,vec3 N){return vec3(0.0);}\n')+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 cn=normalize(vContractN); vec3 nn=cn*cn;
        vec3 room=uContractLight[cn.x>0.0?0:1]*nn.x+uContractLight[cn.y>0.0?2:3]*nn.y+uContractLight[cn.z>0.0?4:5]*nn.z;
        outgoingLight *= room + movingLight(vContractW,cn)*0.58;
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey=()=>world.flash?'contract-bake-moving-v1':'contract-bake-v1';
    entity.materials.set(key,m);return m;
  }
  function materials(entity,colour){
    return {
      cloth:litMaterial(entity,colour??'#59604e',KIT.fabric.map),darkCloth:litMaterial(entity,'#3d453c',KIT.vest.map),
      rubber:litMaterial(entity,'#242b26',KIT.rubber.map),steel:litMaterial(entity,'#858a7b',KIT.steel.map),
      paper:litMaterial(entity,'#b6b29b',KIT.fabric.map),tape:litMaterial(entity,'#9e956c',KIT.fabric.map),
      skin:litMaterial(entity,'#8d7962',KIT.rubber.map),hair:litMaterial(entity,'#302f27',KIT.fabric.map),
      band:litMaterial(entity,entity.armed?'#925c3c':'#727b7a',KIT.fabric.map),
    };
  }
  function weaponMaterial(entity,source){
    const key='weapon:'+source.uuid;if(entity.materials.has(key))return entity.materials.get(key);
    const material=createBakedWeaponMaterial(source,{world,room:entity.light.now});entity.materials.set(key,material);return material;
  }
  function addMesh(parent,geo,mat,pos,head=false){const m=new THREE.Mesh(geo,mat);m.position.set(...pos);m.userData.contractHead=head;m.castShadow=false;m.receiveShadow=false;parent.add(m);return m;}
  function box(parent,size,pos,mat,r=.006,head=false){return addMesh(parent,r?new RoundedBoxGeometry(...size,1,Math.min(r,Math.min(...size)*.3)):new THREE.BoxGeometry(...size),mat,pos,head);}
  function ball(parent,size,pos,mat,head=false){const m=addMesh(parent,new THREE.SphereGeometry(1,12,8),mat,pos,head);m.scale.set(...size);return m;}
  function tube(parent,r,length,pos,mat,head=false){return addMesh(parent,new THREE.CylinderGeometry(r,r,length,10),mat,pos,head);}
  function capsule(parent,r,length,pos,mat){return addMesh(parent,new THREE.CapsuleGeometry(r,length,4,10),mat,pos);}
  function label(entity,parent,text,pos,size=[.25,.065],rotation=[0,0,0]){
    if(typeof document==='undefined')return null;
    const c=document.createElement('canvas');c.width=512;c.height=128;const g=c.getContext('2d');
    g.fillStyle='#93917b';g.fillRect(0,0,512,128);g.strokeStyle='#444b3f';g.lineWidth=5;g.strokeRect(7,7,498,114);g.fillStyle='#293328';g.font='bold 36px monospace';g.textAlign='center';g.textBaseline='middle';g.fillText(String(text).toUpperCase(),256,64,480);
    // A used label: fine abrasions rather than a bright UI billboard.
    g.globalAlpha=.14;g.fillStyle='#e2dac1';for(let i=0;i<33;i++)g.fillRect((i*71)%512,(i*37)%128,4+i%13,1);
    const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;temporaryTextures.add(tex);entity.textures.add(tex);
    const m=addMesh(parent,new THREE.PlaneGeometry(...size),litMaterial(entity,'#bbbba5',tex),pos);m.rotation.set(...rotation);return m;
  }
  function begin(id,kind,at){
    if(id==null)id=`contract-${++serial}`;if(entities.has(id))remove(id);
    const root=new THREE.Group();root.name=`contract_${kind}_${id}`;root.position.copy(vector(at));
    const e={id,kind,root,at:root.position,active:true,materials:new Map(),textures:new Set(),light:{now:AXES.map(()=>new THREE.Vector3(.002,.002,.002)),to:AXES.map(()=>new THREE.Vector3(.002,.002,.002))},lightAt:0,lit:false};
    entities.set(id,e);world.scene.add(root);return e;
  }
  function batch(parent){
    // Keep hit-zone labels separate while merging equivalent static finishes.
    for(const child of [...parent.children])if(child.isGroup)batch(child);
    const groups=new Map();for(const m of [...parent.children])if(m.isMesh&&!m.userData.deformable){const key=m.material.uuid+'|'+!!m.userData.contractHead;const list=groups.get(key)||[];list.push(m);groups.set(key,list);}
    for(const parts of groups.values()){if(parts.length<2)continue;const gs=parts.map(m=>{m.updateMatrix();const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();return g.applyMatrix4(m.matrix);});const g=mergeGeometries(gs);gs.forEach(x=>x.dispose());if(!g)continue;const first=parts[0];parts.forEach(m=>{m.removeFromParent();m.geometry.dispose();});addMesh(parent,g,first.material,[0,0,0],first.userData.contractHead);}
  }
  function weaponCase(e,caption,requested){
    const key=['compact-smg','pump-shotgun','carbine'].includes(requested)?requested:'pistol',w=key==='pistol'?.52:key==='pump-shotgun'?1.18:key==='carbine'?1.0:.85,d=.43,r=e.root;
    const m={shell:litMaterial(e,'#424b43',KIT.rubber.map),edge:litMaterial(e,'#292f2a',KIT.rubber.map),foam:litMaterial(e,'#282e2b',KIT.fabric.map),well:litMaterial(e,'#171e1a',KIT.fabric.map),iron:litMaterial(e,'#7d8377',KIT.steel.map),tape:litMaterial(e,'#9f9d80',KIT.fabric.map)};
    e.weaponId=key;e.caseSize=[w,.23,d];e.caseProgress=0;e.caseTarget=0;e.caseTaken=false;e.caseLatches=[];
    box(r,[w,.028,d],[0,.014,0],m.shell,.014);
    for(const x of [-w/2+.016,w/2-.016])box(r,[.032,.176,d],[x,.105,0],m.shell,.010);
    for(const z of [-d/2+.016,d/2-.016])box(r,[w-.035,.176,.032],[0,.105,z],m.shell,.010);
    box(r,[w-.061,.042,d-.062],[0,.057,0],m.foam,.010);
    box(r,[key==='pistol'?.27:w-.18,.006,d-.12],[-.035,.081,0],m.well,.010);
    for(const x of [-w/2+.035,w/2-.035])for(const z of [-d/2+.035,d/2-.035])box(r,[.048,.19,.048],[x,.108,z],m.edge,.008);
    for(const x of [-.17,.17]){const latch=new THREE.Group();latch.position.set(x,.158,-d/2-.01);r.add(latch);e.caseLatches.push(latch);box(latch,[.036,.065,.018],[0,-.018,0],m.iron,.004);box(latch,[.020,.024,.022],[0,-.025,-.008],m.edge,.003);}
    const handle=addMesh(r,new THREE.TorusGeometry(.063,.010,5,14,Math.PI),m.edge,[0,.075,-d/2-.035]);handle.rotation.z=Math.PI;
    const lid=new THREE.Group();lid.name='weapon_case_lid';lid.position.set(0,.202,d/2-.014);r.add(lid);e.caseLid=lid;
    box(lid,[w,.041,d],[0,0,-d/2+.014],m.shell,.013);
    box(lid,[w-.06,.019,d-.06],[0,-.028,-d/2+.014],m.foam,.006);
    for(let z=.065;z<d-.04;z+=.066)box(lid,[w-.093,.013,.023],[0,-.042,-z],m.foam,.006);
    for(const x of [-.17,.17]){const hinge=tube(r,.012,.12,[x,.196,d/2],m.iron);hinge.rotation.z=Math.PI/2;}
    for(const x of [-.16,.16])box(lid,[.025,.015,d-.06],[x,.029,-d/2+.014],m.edge,.004);
    label(e,lid,caption||'4417 / ISSUED',[0,.024,-d/2+.014],[.32,Math.min(.11,d*.23)],[-Math.PI/2,0,0]);
    const contents=new THREE.Group();contents.name='weapon_case_contents';r.add(contents);e.caseContents=contents;
    const weapon=key==='pistol'?createOriginalPistolProp(vm,source=>weaponMaterial(e,source)):createWeaponVisual(fieldWeaponDescriptor(key));
    if(weapon?.userData.weaponRig){
      e.weaponRig=weapon.userData.weaponRig;weapon.userData.pickupGrip=[0,0,0];
      weapon.traverse(mesh=>{if(mesh.isMesh)mesh.material=Array.isArray(mesh.material)?mesh.material.map(source=>weaponMaterial(e,source)):weaponMaterial(e,mesh.material);});
    }
    if(weapon){
      weapon.rotation.set(0,key==='pistol'?0:Math.PI/2,Math.PI/2);weapon.updateMatrixWorld(true);
      const bounds=new THREE.Box3().setFromObject(weapon),center=bounds.getCenter(new THREE.Vector3());
      // The source is already its real .217 m length; fitting never stretches
      // it to fill the foam or changes its size during the pickup.
      weapon.position.set(-.035-center.x,.111-center.y,-center.z);contents.add(weapon);
    }
    e.caseWeapon=weapon;
    const mags=key==='pistol'?2:1;for(let i=0;i<mags;i++){const z=key==='pistol'?-.08+i*.14:.10;box(contents,[.049,.028,key==='pistol'?.113:.165],[.176,.098,z],m.edge,.004);box(contents,[.052,.012,.024],[.176,.107,z-.045],m.iron,.002);}
    if(key==='pump-shotgun')for(let i=0;i<4;i++){const shell=tube(contents,.009,.055,[.174,.098,-.2+i*.065],m.tape);shell.rotation.z=Math.PI/2;}
  }
  function setCaseProgress(entity,{open,taken}={}){
    const e=typeof entity==='object'?entity:entities.get(entity);if(!e||e.kind!=='weapon-case')return false;
    if(open!==undefined)e.caseTarget=typeof open==='number'&&Number.isFinite(open)?THREE.MathUtils.clamp(open,0,1):open?1:0;
    if(taken!==undefined){e.caseTaken=!!taken;e.caseContents.visible=!e.caseTaken;}
    return true;
  }
  function addProp({id,kind='case',at=[0,0,0],label:caption='',weaponId,weapon}){
    const e=begin(id,kind,at),r=e.root,m=materials(e);e.label=caption;
    if(kind==='weapon-case')weaponCase(e,caption,weaponId??weapon);
    else if(kind==='case'||kind==='cache'){
      const large=kind==='cache',w=large?.70:.43,h=large?.28:.17,d=large?.37:.29;
      box(r,[w,h,d],[0,h/2,0],m.darkCloth,.020);box(r,[w+.012,.022,d+.012],[0,h-.035,0],m.rubber,.008);
      for(const x of [-w*.35,w*.35]){box(r,[.037,.065,.022],[x,h*.64,-d/2-.010],m.steel,.005);box(r,[.04,.025,d+.018],[x,h+.005,0],m.rubber,.003);}
      for(const x of [-w*.46,w*.46])for(const z of [-d*.43,d*.43])box(r,[.035,h+.01,.035],[x,h/2,z],m.rubber,.005);
      const handle=addMesh(r,new THREE.TorusGeometry(large?.065:.047,.008,5,12,Math.PI),m.rubber,[0,h*.60,-d/2-.034]);handle.rotation.z=Math.PI;
      label(e,r,caption||(large?'FIELD CACHE':'SEALED / 04'),[0,h+.018,0],[w*.60,d*.30],[-Math.PI/2,0,0]);
      const seal=box(r,[.035,.008,d+.02],[w*.22,h+.021,0],m.tape,.002);seal.rotation.y=.05;
    }else if(kind==='ledger'||kind==='receipt'){
      const ledger=kind==='ledger',w=ledger?.25:.18,d=ledger?.32:.25;
      box(r,[w,.035,d],[0,.025,0],ledger?m.darkCloth:m.paper,.004);
      if(ledger){box(r,[w-.015,.026,d-.016],[.005,.027,0],m.paper,.002);box(r,[w,.005,d],[0,.045,0],m.darkCloth,.001);box(r,[.018,.035,d],[w/2-.01,.028,0],m.tape,.002);}
      else for(let i=0;i<4;i++)box(r,[w-.012,.001,d-.015],[i*.002,.045+i*.001,0],m.paper,.0003);
      label(e,r,caption||(ledger?'ACCOUNTS / 04':'TRANSFER / 04'),[0,.051,0],[w*.82,d*.30],[-Math.PI/2,0,0]);
    }else if(kind==='seal'){
      box(r,[.22,.15,.11],[0,.11,0],m.darkCloth,.014);box(r,[.025,.17,.12],[0,.11,0],m.tape,.003);
      label(e,r,caption||'EVIDENCE',[0,.11,-.058],[.18,.04],[0,Math.PI,0]);
    }else if(kind==='exit'){
      // Scuffed threshold rails and a posted extraction card, no luminous ring.
      for(const x of [-.52,.52]){box(r,[.055,.018,1.1],[x,.014,0],m.tape,.001);box(r,[.08,.045,.18],[x,.025,.55],m.steel,.004);}
      box(r,[.42,.21,.035],[0,.12,.54],m.darkCloth,.007);label(e,r,caption||'EXTRACTION',[0,.12,.519],[.37,.11],[0,Math.PI,0]);
      for(let i=0;i<3;i++)box(r,[.17,.005,.025],[-.23+i*.23,.025,0],m.paper,.001);
    }else{
      box(r,[.28,.14,.20],[0,.08,0],m.cloth,.014);label(e,r,caption||'PROPERTY',[0,.153,0],[.22,.06],[-Math.PI/2,0,0]);
    }
    batch(r);lightEntity(e);return e;
  }
  function addPerson({id,name='UNKNOWN',at=[0,0,0],armed=false,colour,appearance,renderOnly=false}){
    const chosen=appearance??({debtor:'debtor',tenant:'tenant',target:'target',caretaker:'caretaker'}[id]??'civilian');
    const e=begin(id,'person',at);Object.assign(e,{name,appearance:chosen,renderOnly:!!renderOnly,armed:armed||chosen==='security',hp:100,dead:false,hostile:false,following:false,walkSpeed:0,deathAge:0,stride:0,phase:(people.length+entities.size)*1.73,lastPosition:e.root.position.clone(),worldPosition:new THREE.Vector3(),conversation:{active:false,speaking:true,line:null,listener:null,age:10,mix:0,side:0}});
    const body=new THREE.Group();body.name='human_body';e.root.add(body);e.body=body;e.legs=[];e.arms=[];e.elbows=[];e.hands=[];
    e.visual=createHumanCharacter({role:chosen,id:String(id),infected:chosen==='infected',materialAdapter:(source,{slot,infected})=>createHumanMaterial(source,{world,entity:e,slot,infected})});
    body.add(e.visual.root);e.head=e.visual.head;
    e.visual.root.traverse(mesh=>{if(mesh.isMesh)mesh.frustumCulled=false;});
    if(e.armed&&e.visual.hands?.right){
      const pistol=createOriginalPistolProp(vm,source=>weaponMaterial(e,source));
      if(pistol){const grip=pistol.userData.pickupGrip;pistol.position.set(-grip[0],-grip[1],-grip[2]);e.visual.hands.right.add(pistol);e.weapon=pistol;}
    }
    e.visual.update({speed:0,dead:false,phase:e.phase,armed:e.armed},0);
    if(!e.renderOnly)people.push(e);lightEntity(e);return e;
  }
  function setConversation(entity,{active=false,line,listener,speaking=true}={}){
    const e=typeof entity==='object'?entity:entities.get(entity);if(!e||e.kind!=='person'||!e.active||e.dead)return false;
    const c=e.conversation;if(active&&!c.active)c.age=0;c.active=!!active;c.speaking=!!speaking;
    if(line!==undefined&&String(line)!==c.line){c.line=String(line);c.age=0;c.side=1-c.side;}
    if(listener!==undefined){const p=vector(listener);if([p.x,p.y,p.z].every(Number.isFinite))c.listener=p;}
    return true;
  }
  function remove(id){
    const e=entities.get(id);if(!e)return false;e.active=false;e.root.removeFromParent();
    e.visual?.dispose();e.weaponRig?.dispose();e.root.traverse(o=>{if(o.isMesh&&!o.userData.characterResource&&!o.userData.weaponSharedGeometry)o.geometry.dispose();});for(const m of e.materials.values())m.dispose();for(const t of e.textures){t.dispose();temporaryTextures.delete(t);}
    entities.delete(id);const i=people.indexOf(e);if(i>=0)people.splice(i,1);return true;
  }
  function reset(){for(const id of [...entities.keys()])remove(id);clock=0;}
  function react(entity,{hit=false,dead,dir,point,head=false,strength=1}={}){
    const e=typeof entity==='object'?entity:entities.get(entity);if(!e||e.kind!=='person')return false;
    if(hit){e.hitAt=clock;e.hitStrength=Math.max(0,Math.min(1.5,Number(strength)||0));e.hitHead=!!head;if(dir)e.hitDirection=vector(dir).normalize();if(point)e.hitPoint=vector(point);}
    if(dead!==undefined&&e.dead!==!!dead){e.dead=!!dead;e.deathAge=0;if(!e.dead){e.body.rotation.set(0,0,0);e.body.position.set(0,0,0);e.root.getWorldPosition(e.lastPosition);}}
    return true;
  }
  function update(dt){
    dt=Math.max(0,Math.min(.1,Number(dt)||0));clock+=dt;const follow=1-Math.exp(-dt*8),relax=(object,key,target,rate=follow)=>object[key]+=(target-object[key])*rate;
    for(const e of entities.values()){
      e.root.visible=e.active;if(!e.active)continue;
      if(clock>=e.lightAt){lightEntity(e);e.lightAt=clock+.22+(serial%3)*.035;}
      e.light.now.forEach((light,i)=>light.lerp(e.light.to[i],follow));
      if(e.kind==='weapon-case'){
        e.caseProgress+=(e.caseTarget-e.caseProgress)*(1-Math.exp(-dt*6.5));if(Math.abs(e.caseTarget-e.caseProgress)<.0001)e.caseProgress=e.caseTarget;
        e.caseLid.rotation.x=smooth(e.caseProgress)*1.91;e.caseLatches.forEach(latch=>{latch.rotation.x=-smooth(e.caseProgress*4)*1.1;});continue;
      }
      if(e.kind!=='person')continue;
      const c=e.conversation;
      e.root.getWorldPosition(e.worldPosition);
      const travelled=e.worldPosition.distanceTo(e.lastPosition),measured=dt>0&&travelled<1?travelled/dt:0;
      const speed=e.dead?0:Number.isFinite(e.gaitSpeed)?Math.max(0,e.gaitSpeed):measured;
      e.lastPosition.copy(e.worldPosition);e.walkSpeed=speed;
      c.age+=dt;relax(c,'mix',c.active&&!e.dead?1:0);
      e.talking=!e.dead&&c.active&&c.speaking;e.listening=!e.dead&&c.active&&!c.speaking;
      if(e.dead)e.deathAge+=dt;
      const hitAge=Number.isFinite(e.hitAt)?Math.max(0,clock-e.hitAt):99,flinch=Math.exp(-hitAge*6.8)*Math.min(1,.35+hitAge/.025)*(e.hitStrength??1);
      e.visual.update({speed,backwards:!!e.backwards,dead:e.dead,hit:flinch,hitDirection:e.hitDirection,hitHead:!!e.hitHead,stagger:e.stagger??0,fear:e.fear??0,attack:Math.max(0,Math.min(1,Number(e.attack)||0)),talking:e.talking,listening:e.listening,lookAt:c.mix>.001?c.listener:e.gazeTarget,phase:e.phase,conversationAge:c.age,armed:e.armed,aiming:e.hostile},dt);
    }
  }
  function strike(origin,dir,maxDistance=120){
    const start=vector(origin),direction=vector(dir).normalize();if(direction.lengthSq()<.99)return null;
    ray.set(start,direction);ray.near=0;ray.far=Math.max(0,maxDistance);let nearest=null;
    for(const person of people){if(!person.active||person.dead||!person.root.visible)continue;person.root.updateWorldMatrix(true,false);person.root.updateMatrixWorld(true);
      const hit=ray.intersectObject(person.body,true)[0];if(hit&&(!nearest||hit.distance<nearest.distance))nearest={person,distance:hit.distance,point:hit.point.clone(),dir:direction.clone(),head:person.visual?.classifyHit(hit)==='head',normal:hit.face?.normal.clone().transformDirection(hit.object.matrixWorld)??direction.clone().negate()};
    }
    return nearest;
  }
  function hit(struck){
    const person=struck?.person;if(!person||!person.active||person.dead||person.renderOnly)return false;
    person.hp=Math.max(0,person.hp-(struck.head?100:50)*(Number.isFinite(struck.damage)?Math.max(0,struck.damage):1));react(person,{hit:true,dir:struck.dir,point:struck.point,head:struck.head});
    if(person.hp===0){person.dead=true;person.deathAge=0;person.hostile=false;person.following=false;return true;}
    return false;
  }
  return {addProp,addPerson,setConversation,setCaseProgress,react,remove,reset,update,strike,hit,entities,people};
}
