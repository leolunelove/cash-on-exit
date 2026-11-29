import * as THREE from 'three';

/** A brief muzzle flame for live rounds only. It is mounted to the authored
 * muzzle socket, follows recoil, and borrows no material from the firearm. */
export function createWeaponFlash(root,muzzle){
 const group=new THREE.Group();group.name='live_muzzle_flash';group.position.copy(muzzle);group.visible=false;
 const material=new THREE.MeshBasicMaterial({color:'#ffd9a1',transparent:true,opacity:.75,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
 const geometry=new THREE.ConeGeometry(.025,.13,5,1,true);geometry.rotateX(-Math.PI/2);geometry.translate(0,0,-.06);
 const flame=new THREE.Mesh(geometry,material);flame.frustumCulled=false;group.add(flame);root.add(group);
 let serial=0;return{update(on){group.visible=!!on;if(on)flame.rotation.z=(++serial%7)*.91;},dispose(){group.removeFromParent();geometry.dispose();material.dispose();}};
}
