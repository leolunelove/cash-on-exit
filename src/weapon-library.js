import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {preloadOriginalPistolProp,createOriginalPistolDisplay} from './pistol-prop.js';
import {PISTOL_SIGHTS} from './weapon-framing.js';

const definitions={
 m4a1:{parts:{magazine:'Magazine',bolt:'ChargingHandle'},gripLeft:[0,.01865,-.2775],magazine:[-.012,-.037,-.139],charge:[0,.052,-.132],muzzle:[0,.04903,-.5675],sights:{rear:[-.00323,.1135,-.0303],front:[0,.11673,-.505]}},
 mp5a5:{parts:{magazine:'Magazine',bolt:'ChargingHandle'},gripLeft:[-.0083,.0238,-.27],magazine:[-.0178,-.033,-.165],charge:[-.0158,.085,-.266],muzzle:[0,.0394,-.395],sights:{rear:[0,.098,-.035],front:[0,.098,-.355]}},
 shotgun:{parts:{pump:'Pump'},gripLeft:[-.01315,.0166,-.3706],loadingPort:[-.019,-.015,-.15],pump:[-.01315,.0166,-.3706],muzzle:[-.01927,.03786,-.758],sights:{rear:[-.01927,.073,-.08],front:[-.01927,.073,-.725]}},
 m24:{parts:{bolt:'Bolt',magazine:'Magazine'},gripLeft:[0,.0527,-.3425],charge:[.035,.0245,-.07],magazine:[0,-.03,-.1646],muzzle:[0,.02462,-.8385],sights:{rear:[0,.07565,-.0156],front:[0,.07565,-.31]}},
 paintball:{parts:{loaderLid:'LoaderLid'},gripLeft:[0,-.04,-.163],loaderLid:[0,.237,-.083],muzzle:[0,.055,-.490377],sights:{rear:[0,.10,-.02],front:[0,.10,-.44]}},
 revolver:{parts:{cylinderCrane:'Crane',cylinder:'Cylinder',trigger:'Trigger'},pivots:{cylinderCrane:[-.00418,.01049,-.09478],cylinder:[0,.041099,-.065939],trigger:[0,.009838,-.038122]},gripLeft:[-.018,-.04,0],cylinder:[0,.0411,-.0646],muzzle:[0,.03,-.280264],sights:{rear:[0,.074,-.008],front:[0,.074,-.259]}},
};
const templates=new Map();let loading;
export const hasWeaponLibrary=()=>Object.keys(definitions).every(id=>templates.has(id));
const vector=value=>new THREE.Vector3(...value);
export function fieldWeaponDescriptor(value){
 const weapon=typeof value==='string'?{id:value}:value??{id:'pistol'};
 const data={pistol:{kind:'pistol',length:.217,reload:2.15},'compact-smg':{kind:'compact',length:.68,reload:2.55},'pump-shotgun':{kind:'shotgun',length:1.014,reload:3.35},carbine:{kind:'rifle',length:.84,reload:2.7}}[weapon.id]??{kind:'pistol',length:.217,reload:2.15};
 return {...weapon,...data,ammo:weapon.stats?.mag??15};
}

/** Bake the gun-only source into metres, retaining separate moving assemblies.
 * Textures/UVs and authored normals survive. Immutable geometry is shared by
 * trainees and the held model; every instance owns its materials and pivots. */
function prepare(gltf,id){
 const source=gltf.scene;source.updateMatrixWorld(true);const definition=definitions[id],root=new THREE.Group();root.name=id;
 const groups={};for(const [key,name] of Object.entries(definition.parts)){
  const part=source.getObjectByName(name);if(!part)continue;
  const group=new THREE.Group();group.name='weapon_'+key;group.position.copy(definition.pivots?.[key]?vector(definition.pivots[key]):part.getWorldPosition(new THREE.Vector3()));root.add(group);groups[name]=group;
 }
 source.traverse(mesh=>{
  if(!mesh.isMesh)return;let node=mesh,parent=id==='revolver'&&/Cartridge/.test(mesh.name)?groups.Cylinder:root;while(node&&node!==source){if(groups[node.name]){parent=groups[node.name];break;}node=node.parent;}
  const geometry=mesh.geometry.clone();geometry.applyMatrix4(mesh.matrixWorld);if(parent!==root)geometry.translate(-parent.position.x,-parent.position.y,-parent.position.z);
  const output=new THREE.Mesh(geometry,mesh.material);output.name=mesh.name;output.frustumCulled=false;output.userData.weaponSharedGeometry=true;parent.add(output);
 });
 if(id==='revolver'&&groups.Crane&&groups.Cylinder){root.updateMatrixWorld(true);groups.Crane.attach(groups.Cylinder);}
 return root;
}

export function preloadWeaponLibrary({load,includePistol=true}={}){
 if(loading)return loading;
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),provider=load??(id=>loader.loadAsync(`./weapons/${id}.glb`));
 loading=Promise.all([Promise.all(Object.keys(definitions).map(async id=>templates.set(id,prepare(await provider(id),id)))),includePistol?preloadOriginalPistolProp():null]).catch(error=>{loading=null;throw error;});
 return loading;
}
export function weaponAssetID(weapon){
 return {compact:'mp5a5',rifle:'m4a1',burst:'m4a1',marksman:'m4a1',shotgun:'shotgun',sniper:'m24',pistol:'pistol',marker:'paintball',revolver:'revolver'}[weapon.kind]??null;
}

function attachRig(root,definition,ownedMaterials,disposeExtra){
 const parts={};for(const name of ['magazine','bolt','pump','slide','cylinderCrane','cylinder','trigger','loaderLid','shell','pod','speedloader']){const part=root.getObjectByName('weapon_'+name);if(part)parts[name]=part;}
 const anchors={gripRight:vector(definition.gripRight??[0,0,0]),gripLeft:vector(definition.gripLeft??[-.02,-.03,-.13])};
 for(const name of ['magazine','charge','loadingPort','pump','cylinder','loaderLid'])if(definition[name])anchors[name]=vector(definition[name]);
 let disposed=false;
 const rig={parts,anchors,sights:definition.sights,muzzle:vector(definition.muzzle),source:definition.source??root.name,dispose(){if(disposed)return;disposed=true;root.removeFromParent();for(const material of ownedMaterials)material.dispose();disposeExtra?.();}};
 root.userData.weaponRig=rig;root.userData.authoredWeapon=true;return root;
}

export function createWeaponVisual(weapon){
 const id=weaponAssetID(weapon);if(!id)return null;
 if(id==='pistol'){
  const display=createOriginalPistolDisplay(),root=display.root;
  // The ready-pose prop is already baked in native pistol coordinates.
  const parts={magazine:['mag_', [0,-.072,.032]],slide:['slide_', [0,.042,-.02]],trigger:['trigger_', [0,-.035,-.01]]};
  for(const [key,[prefix,at]] of Object.entries(parts)){
   const group=new THREE.Group();group.name='weapon_'+key;group.position.set(...at);root.add(group);
   for(const mesh of [...root.children])if(mesh.isMesh&&mesh.name.startsWith(prefix)){mesh.geometry=mesh.geometry.clone();mesh.geometry.translate(-at[0],-at[1],-at[2]);mesh.userData.weaponSharedGeometry=false;group.add(mesh);}
  }
  return attachRig(root,{gripRight:[.012,-.045,.045],gripLeft:[-.028,-.046,.015],magazine:[0,-.075,.035],charge:[0,.055,-.005],muzzle:[0,.043,-.118],sights:PISTOL_SIGHTS},[],()=>{root.traverse(m=>{if(m.isMesh&&m.userData.weaponSharedGeometry===false)m.geometry.dispose();});display.dispose();});
 }
 const template=templates.get(id);if(!template)throw new Error('Preload the issued weapon assets before creating equipment.');
 const root=template.clone(true),materials=new Map();root.name=weapon.kind+'_'+id;
 let definition=definitions[id];
 if(weapon.kind==='marksman'){
  for(const mesh of [...root.children])if(/RearIronSight/.test(mesh.name))mesh.removeFromParent();
  templates.get('m24').traverse(mesh=>{if(mesh.isMesh&&['Scope','Zinc','glass_Lens'].includes(mesh.material.name)){const scope=mesh.clone();scope.position.y+=.058;scope.position.z-=.03;root.add(scope);}});
  definition={...definition,sights:{rear:[0,.13365,-.0456],front:[0,.13365,-.34]}};
 }
 root.traverse(mesh=>{if(!mesh.isMesh)return;const adapt=source=>{if(!materials.has(source)){const material=source.clone();material.envMap=null;material.envMapIntensity=.8;material.name=id+'_'+source.name;
   if(/glass_Lens/.test(source.name)){material.transparent=true;material.opacity=.08;material.depthWrite=false;material.metalness=0;material.roughness=.12;}
   materials.set(source,material);}return materials.get(source);};mesh.material=Array.isArray(mesh.material)?mesh.material.map(adapt):adapt(mesh.material);mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;});
 const ownedGeometry=[];
 const consumable=(name,geometry,material)=>{const group=new THREE.Group();group.name='weapon_'+name;group.visible=false;const mesh=new THREE.Mesh(geometry,material);mesh.userData.weaponSharedGeometry=false;group.add(mesh);root.add(group);ownedGeometry.push(geometry);materials.set(material,material);return group;};
 if(id==='shotgun'){
  const material=new THREE.MeshStandardMaterial({color:'#753c2b',roughness:.57,metalness:.12}),g=new THREE.CylinderGeometry(.0095,.0095,.058,18);g.rotateX(Math.PI/2);consumable('shell',g,material);
 }else if(id==='paintball'){
  const material=new THREE.MeshStandardMaterial({color:'#6b7866',roughness:.36,metalness:.05}),g=new THREE.CylinderGeometry(.026,.025,.17,24);consumable('pod',g,material);
 }else if(id==='revolver'){
  const material=new THREE.MeshStandardMaterial({color:'#9d8350',roughness:.38,metalness:.85}),g=new THREE.CylinderGeometry(.007,.007,.038,18);g.rotateX(Math.PI/2);consumable('speedloader',g,material);
 }
 return attachRig(root,definition,materials.values(),()=>ownedGeometry.forEach(geometry=>geometry.dispose()));
}
