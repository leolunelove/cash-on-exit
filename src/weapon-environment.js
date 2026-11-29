import * as THREE from 'three';

/** Capture the actual exercise room before personnel/held weapons are mounted.
 * Metals need reflected practical lights as well as a diffuse hemisphere. The
 * returned render target owns the environment; weapon instances only borrow it.
 */
export function createWeaponEnvironment(renderer,scene,at){
 const capture=new THREE.WebGLCubeRenderTarget(128,{type:THREE.HalfFloatType}),probe=new THREE.CubeCamera(.06,50,capture),filter=new THREE.PMREMGenerator(renderer);
 const oldTarget=renderer.getRenderTarget(),oldEnvironment=scene.environment;
 let environment;
 try{
  probe.position.set(at[0],at[1]??1.5,at[2]);probe.update(renderer,scene);
  environment=filter.fromCubemap(capture.texture);scene.environment=environment.texture;
 }finally{capture.dispose();filter.dispose();renderer.setRenderTarget(oldTarget);}
 let disposed=false;
 return {texture:environment.texture,dispose(){if(disposed)return;disposed=true;if(scene.environment===environment.texture)scene.environment=oldEnvironment;environment.dispose();}};
}
