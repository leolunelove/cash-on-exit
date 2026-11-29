import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import {createOriginalPistolProp} from './contract-weapon.js';

const URL='./rig/pistol/scene.gltf',HOLD=.4,LENGTH=.217;
let loading=null,template=null;

function prepare(gltf){
 if(!gltf?.scene?.isObject3D||!gltf.animations?.length)throw new Error('The original pistol rig is unavailable.');
 // Work on a private skeleton. Neither the cached asset nor the held pistol's
 // skeleton/materials are ever animated, recoloured or disposed here.
 const model=SkeletonUtils.clone(gltf.scene),holder=new THREE.Group(),source=new THREE.Group();holder.add(model);source.add(holder);
 const mixer=new THREE.AnimationMixer(model);mixer.clipAction(gltf.animations[0]).play();mixer.setTime(HOLD);model.updateMatrixWorld(true);
 const bounds=new THREE.Box3();model.traverse(mesh=>{if(!mesh.isMesh||/arm/i.test(mesh.material?.name??''))return;if(mesh.isSkinnedMesh){mesh.skeleton.update();mesh.computeBoundingBox();}bounds.expandByObject(mesh);});
 const size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
 if(!Number.isFinite(size.z)||size.z<=0)throw new Error('The original pistol geometry is unavailable.');
 const unit=LENGTH/size.z;holder.rotation.y=Math.PI;holder.scale.setScalar(unit);holder.position.set(center.x*unit,-center.y*unit,center.z*unit);source.updateMatrixWorld(true);
 const prop=createOriginalPistolProp({pistol:()=>source});mixer.stopAllAction();mixer.uncacheRoot(model);
 if(!prop)throw new Error('The original pistol prop could not be prepared.');
 prop.traverse(mesh=>{if(mesh.isMesh)mesh.userData.pistolPropResource=true;});return prop;
}

/** One existing asset request and one baked ready pose per page. `load` is an
 * optional asset-provider hook for offline tests or an already loaded rig. */
export function preloadOriginalPistolProp({load=()=>new GLTFLoader().loadAsync(URL)}={}){
 if(template)return Promise.resolve(template);
 if(!loading)loading=Promise.resolve().then(load).then(gltf=>template=prepare(gltf)).catch(error=>{loading=null;throw error;});
 return loading;
}

/** A room-lit instance owns its standard materials, while geometry and original
 * photographic PBR textures remain in the shared immutable prop cache. */
export function createOriginalPistolDisplay(){
 if(!template)throw new Error('Preload the original pistol before creating a display.');
 const root=template.clone(true),materials=new Map();let disposed=false;
 root.traverse(mesh=>{
  if(!mesh.isMesh)return;const adapt=source=>{if(!materials.has(source)){const material=source.clone();material.envMap=null;material.toneMapped=true;material.name='safehouse_'+source.name;materials.set(source,material);}return materials.get(source);};
  mesh.material=Array.isArray(mesh.material)?mesh.material.map(adapt):adapt(mesh.material);mesh.castShadow=true;mesh.receiveShadow=true;mesh.layers.set(0);
 });
 return {root,dispose(){if(disposed)return;disposed=true;root.removeFromParent();for(const material of materials.values())material.dispose();}};
}
