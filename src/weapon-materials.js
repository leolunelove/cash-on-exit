import * as THREE from 'three';
import {MOVING} from './world.js';

// Authored, deterministic surface fields: broad oil variation, directional
// machining and sparse abrasions. The normal/roughness maps share that wear.
function finishMaps(kind){
  const size=256,heights=new Float32Array(size*size),albedo=new Uint8Array(size*size*4),rough=new Uint8Array(size*size*4),normal=new Uint8Array(size*size*4);
  const hash=(x,y)=>{let n=Math.imul(x+1471,y+7321)^Math.imul(x,374761393)^Math.imul(y,668265263);n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967295;};
  const noise=(x,y,scale)=>{const a=Math.floor(x/scale),b=Math.floor(y/scale),fx=x/scale-a,fy=y/scale-b;const u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hash(a,b),hash(a+1,b),u),THREE.MathUtils.lerp(hash(a,b+1),hash(a+1,b+1),u),v);};
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x,fine=hash(x,y),broad=noise(x,y,48),grain=noise(x,y,3),scratch=(hash(Math.floor(x/38),y)>.987&&x%38>6&&x%38<29)?1:0;
    const metal=kind==='metal',rubber=kind==='rubber';
    const milling=metal?Math.sin(y*2.9+Math.sin(x*.02))*.018:0;
    const stipple=!metal?Math.pow(Math.max(0,grain-.38),2)*(rubber?.42:.22):0;
    heights[i]=.5+milling+(fine-.5)*(metal?.022:.06)+stipple-scratch*.045;
    const value=Math.round(217+broad*22+(fine-.5)*7+(metal?scratch*20:0));
    const r=Math.round(metal?130+broad*55-scratch*35:rubber?218+broad*23:189+broad*31);
    const k=i*4;albedo[k]=albedo[k+1]=albedo[k+2]=value;albedo[k+3]=255;rough[k]=rough[k+1]=rough[k+2]=r;rough[k+3]=255;
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const h=(xx,yy)=>heights[((yy+size)%size)*size+(xx+size)%size];
    const v=new THREE.Vector3((h(x-1,y)-h(x+1,y))*.7,(h(x,y-1)-h(x,y+1))*.7,1).normalize(),k=(y*size+x)*4;
    normal[k]=Math.round((v.x*.5+.5)*255);normal[k+1]=Math.round((v.y*.5+.5)*255);normal[k+2]=Math.round((v.z*.5+.5)*255);normal[k+3]=255;
  }
  const texture=(data,colour=false)=>{const t=new THREE.DataTexture(data,size,size);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(3,3);t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;if(colour)t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;return t;};
  return {map:texture(albedo,true),normalMap:texture(normal),roughnessMap:texture(rough)};
}
const metal=finishMaps('metal'),polymer=finishMaps('polymer'),rubber=finishMaps('rubber');
const material=(name,color,maps,metalness,roughness,normalScale=.65)=>{const m=new THREE.MeshStandardMaterial({name,color,...maps,metalness,roughness,normalScale:new THREE.Vector2(normalScale,normalScale)});m.userData.weaponFinish=true;return m;};
export const WEAPON_FINISH={
  receiver:material('weapon_anodized_receiver','#42474b',metal,.76,.83),
  steel:material('weapon_phosphate_steel','#596065',metal,.88,.65),
  edge:material('weapon_exposed_machining','#929595',metal,.91,.50),
  polymer:material('weapon_moulded_polymer','#373b3c',polymer,.06,.96),
  rubber:material('weapon_grip_rubber','#252829',rubber,0,1),
  recess:material('weapon_recess','#15191b',metal,.34,.93),
};

/** Keep the same maps and material response in the contract renderer. The room
 * values are scene-linear; specular uses the actual shadowed moving torch. */
export function createBakedWeaponMaterial(source,{world={},room}={}){
  if(world.actorLighting==='scene')return source.clone();
  const material=new THREE.MeshBasicMaterial({color:source.color??0xffffff,map:source.map??null,side:source.side??THREE.FrontSide,transparent:source.transparent??false,opacity:source.opacity??1,alphaTest:source.alphaTest??0,toneMapped:false});
  material.name=`field_${source.name||'finish'}`;material.polygonOffset=source.polygonOffset;material.polygonOffsetFactor=source.polygonOffsetFactor;material.polygonOffsetUnits=source.polygonOffsetUnits;
  const uvMatrix=new THREE.Matrix3();if(source.map){source.map.updateMatrix();uvMatrix.copy(source.map.matrix);}
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,world.flash??{}, {
      uFieldRoom:{value:room??Array.from({length:6},()=>new THREE.Vector3(.002,.002,.002))},
      tFieldNormal:{value:source.normalMap??null},tFieldRough:{value:source.roughnessMap??null},
      uFieldNormal:{value:source.normalMap?source.normalScale?.x??.5:0},uFieldRoughMap:{value:source.roughnessMap?1:0},
      uFieldRoughness:{value:source.roughness??.9},uFieldMetalness:{value:source.metalness??0},uFieldUV:{value:uvMatrix},
    });
    shader.vertexShader='varying vec3 vFieldW; varying vec3 vFieldN; varying vec2 vFieldUV; uniform mat3 uFieldUV;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvFieldW=(modelMatrix*vec4(position,1.0)).xyz; vFieldN=normalize(mat3(modelMatrix)*normal); vFieldUV=(uFieldUV*vec3(uv,1.0)).xy;');
    shader.fragmentShader=`varying vec3 vFieldW; varying vec3 vFieldN; varying vec2 vFieldUV;
      uniform vec3 uFieldRoom[6]; uniform sampler2D tFieldNormal; uniform sampler2D tFieldRough;
      uniform float uFieldNormal; uniform float uFieldRoughMap; uniform float uFieldRoughness; uniform float uFieldMetalness;
      ${world.flash?MOVING:'vec3 movingLight(vec3 W,vec3 N){return vec3(0.0);}\n'}
      vec3 fieldNormal(vec3 N){
        if(uFieldNormal<=0.0)return N;
        vec3 q0=dFdx(vFieldW),q1=dFdy(vFieldW);vec2 st0=dFdx(vFieldUV),st1=dFdy(vFieldUV);
        vec3 T=q0*st1.t-q1*st0.t,B=-q0*st1.s+q1*st0.s;
        float scale=inversesqrt(max(dot(T,T),dot(B,B))+1e-12);
        vec3 n=texture2D(tFieldNormal,vFieldUV).xyz*2.0-1.0;n.xy*=uFieldNormal;
        return normalize(T*scale*n.x+B*scale*n.y+N*n.z);
      }
      vec3 fieldRoom(vec3 N){vec3 w=N*N;return uFieldRoom[N.x>0.0?0:1]*w.x+uFieldRoom[N.y>0.0?2:3]*w.y+uFieldRoom[N.z>0.0?4:5]*w.z;}
      vec3 fieldSpecular(vec3 N,vec3 V,vec3 L,vec3 F0,float rough){
        vec3 H=normalize(V+L);float nv=max(dot(N,V),.001),nl=max(dot(N,L),0.0),nh=max(dot(N,H),0.0),vh=max(dot(V,H),0.0);
        float a=rough*rough,a2=a*a,d=nh*nh*(a2-1.0)+1.0,D=a2/(3.14159265*d*d+.00001);
        float k=(rough+1.0)*(rough+1.0)*.125,G=(nv/(nv*(1.0-k)+k))*(nl/(nl*(1.0-k)+k));
        vec3 F=F0+(1.0-F0)*pow(1.0-vh,5.0);return F*D*G/max(4.0*nv,.001);
      }\n`+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 fn=fieldNormal(normalize(vFieldN));
      float rough=clamp(uFieldRoughness*(uFieldRoughMap>.5?texture2D(tFieldRough,vFieldUV).g:1.0),.24,.98);
      vec3 V=normalize(cameraPosition-vFieldW),F0=mix(vec3(.04),diffuseColor.rgb,uFieldMetalness);
      vec3 hemisphere=(uFieldRoom[0]+uFieldRoom[1]+uFieldRoom[2]+uFieldRoom[3]+uFieldRoom[4]+uFieldRoom[5])/6.0;
      vec3 ambient=mix(fieldRoom(fn),hemisphere,.16),moving=movingLight(vFieldW,fn);
      vec3 reflection=mix(fieldRoom(reflect(-V,fn)),hemisphere,rough*.62);
      outgoingLight*=ambient+moving*.58;
      outgoingLight+=reflection*F0*(.24+.45*(1.0-rough));
      ${world.flash?'outgoingLight+=uTorchCol*gTorch*fieldSpecular(fn,V,gTorchL,F0,rough)*.42;':''}
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=>`field-weapon-surface-v4-${!!world.flash}`;return material;
}

/** The held pistol already owns a captured, prefiltered room environment.
 * Reuse that same live material's environment for field platforms, so they get
 * the same exposure, reflected practical lamps and physically based response.
 * The capture and its textures stay owned by the original viewmodel. */
export function createHeldWeaponMaterial(source,{world={},environment=null,room}={}){
  if(!environment?.envMap)return createBakedWeaponMaterial(source,{world,room});
  const material=source.clone();material.name=`field_pbr_${source.name||'finish'}`;
  material.envMap=environment.envMap;material.envMapIntensity=environment.envMapIntensity??1;
  material.toneMapped=environment.toneMapped;material.userData.fieldEnvironment=true;
  if(world.flash){
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,world.flash);
      shader.vertexShader='varying vec3 vHeldWeaponW;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','vHeldWeaponW=(modelMatrix*vec4(transformed,1.0)).xyz;\n#include <project_vertex>');
      shader.fragmentShader=`varying vec3 vHeldWeaponW;\n${MOVING}\n
        vec3 heldWeaponSpec(vec3 N,vec3 V,vec3 L,vec3 F0,float rough){
          vec3 H=normalize(V+L);float nv=max(dot(N,V),.001),nl=max(dot(N,L),0.0),nh=max(dot(N,H),0.0),vh=max(dot(V,H),0.0);
          float a=rough*rough,a2=a*a,d=nh*nh*(a2-1.0)+1.0,D=a2/(3.14159265*d*d+.00001);
          float k=(rough+1.0)*(rough+1.0)*.125,G=(nv/(nv*(1.0-k)+k))*(nl/(nl*(1.0-k)+k));
          return (F0+(1.0-F0)*pow(1.0-vh,5.0))*D*G/max(4.0*nv,.001);
        }\n`+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 heldN=inverseTransformDirection(normal,viewMatrix);
        vec3 heldV=normalize(cameraPosition-vHeldWeaponW);
        vec3 heldMoving=movingLight(vHeldWeaponW,heldN);
        vec3 heldF0=mix(vec3(.04),diffuseColor.rgb,metalnessFactor);
        outgoingLight+=diffuseColor.rgb*(1.0-metalnessFactor)*heldMoving*.58;
        outgoingLight+=uTorchCol*gTorch*heldWeaponSpec(heldN,heldV,gTorchL,heldF0,clamp(roughnessFactor,.24,.98))*.42;
        #include <opaque_fragment>`);
    };
  }
  material.customProgramCacheKey=()=>`field-held-pbr-v1-${!!world.flash}`;return material;
}
