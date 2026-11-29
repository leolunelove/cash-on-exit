import * as THREE from 'three';

const forward=new THREE.Vector3(0,0,-1),line=new THREE.Vector3(),rearAt=new THREE.Vector3();
// Measured from the authored 217 mm Beretta in its ready pose: the front post
// top and the centre of the rear notch, in the existing hand group's metres.
export const PISTOL_SIGHTS={rear:[.000912,.074751,.0708],front:[.000912,.074751,-.0965]};

export function lensHalfAngle(camera,lens=camera.userData?.bodycamLens){
 return lens?.uniforms?.lens?.uHalf?.value??THREE.MathUtils.degToRad(62)*Math.min(1,camera.aspect);
}

// The lens shader is equidistant, rather than the perspective source camera.
// These are the inverse pair for its central ray; fringe/smear remain intact.
export function projectBodycam(point,aspect,half,out=new THREE.Vector2()){
 const x=point.x/-point.z,y=point.y/-point.z,r=Math.hypot(x,y),scale=r>1e-9?Math.atan(r)/(half*r):1/half;
 return out.set(x*scale,y*scale*aspect);
}
export function unprojectBodycam(x,y,depth,aspect,half,out=new THREE.Vector3()){
 const qy=y/aspect,r=Math.hypot(x,qy),scale=r>1e-9?Math.tan(Math.min(1.48,r*half))/r:half;
 return out.set(x*scale*depth,qy*scale*depth,-depth);
}
export function hipWeaponPosition(camera,depth,out,x=.16,y=-.46,lens){
 return unprojectBodycam(x,y,depth,camera.aspect,lensHalfAngle(camera,lens),out);
}

// Align both ends of the actual sight line, rather than shifting every weapon
// by the same guessed height. The returned transform is camera-local.
export function alignWeaponSights(sights,depth,position,rotation){
 rearAt.fromArray(sights.rear);line.fromArray(sights.front).sub(rearAt).normalize();
 rotation.setFromUnitVectors(line,forward);
 position.copy(rearAt).applyQuaternion(rotation).multiplyScalar(-1);position.z-=depth;
 return position;
}
export function trainingWeaponSights(weapon){
 if(weapon.kind==='pistol')return{rear:[0,.0565,-.041],front:[0,.0565,-.239]};
 if(weapon.kind==='revolver')return{rear:[0,.059,-.06],front:[0,.059,-.32]};
 if(['marksman','sniper'].includes(weapon.kind))return{rear:[0,.11,.021],front:[0,.11,-.30]};
 return{rear:[0,.097,weapon.kind==='compact'?-.035:-.03],front:[0,.1125,-weapon.length+.075]};
}
