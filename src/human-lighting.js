import * as THREE from 'three';
import {MOVING} from './world.js';

/** Preserve the authored skin, eyes and clothing maps in both renderers. The
 * contract renderer writes scene-linear light for its own exposure pipeline;
 * training uses ordinary Three.js lights with the same character materials. */
const infectionNoise=`
  varying vec3 vHumanRest;
  float humanHash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
  float humanNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
    return mix(mix(mix(humanHash(i),humanHash(i+vec3(1,0,0)),f.x),mix(humanHash(i+vec3(0,1,0)),humanHash(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(humanHash(i+vec3(0,0,1)),humanHash(i+vec3(1,0,1)),f.x),mix(humanHash(i+vec3(0,1,1)),humanHash(i+vec3(1,1,1)),f.x),f.y),f.z);
  }`;
function infectionColour(skin,eyes){
  if(eyes)return 'diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.02,.78,.73),.32);';
  if(skin)return `float pallor=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(pallor)*vec3(.91,.96,.87),.54);
    float bruise=smoothstep(.51,.76,humanNoise(vHumanRest*28.0+vec3(4,3,7)));
    diffuseColor.rgb*=mix(vec3(1.0),vec3(.57,.48,.47),bruise*.55);
    float vein=1.0-smoothstep(.015,.060,abs(humanNoise(vHumanRest*83.0)-.5));
    diffuseColor.rgb*=mix(vec3(1.0),vec3(.78,.83,.82),vein*.18);`;
  return `float grime=smoothstep(.24,.77,humanNoise(vHumanRest*9.0+vec3(3,7,2)));
    diffuseColor.rgb*=mix(vec3(.88,.87,.83),vec3(.43,.40,.35),grime*.63);`;
}

export function createHumanMaterial(source,{world,entity,slot='',infected=false}){
  const skin=/skin|body|face/i.test(slot),eyes=/eye/i.test(slot)&&!/brow|lash/i.test(slot);
  if(world.actorLighting==='scene'){
    const material=source.clone();
    material.metalness=0;
    material.roughness=/eye/i.test(slot)?.32:Math.max(.65,source.roughness??.8);
    material.name='human_scene_'+source.name;
    if(infected){
      material.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 vHumanRest;\n'+shader.vertexShader;
        shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvHumanRest=position;');
        shader.fragmentShader=infectionNoise+'\n'+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+infectionColour(skin,eyes));
      };
      material.customProgramCacheKey=()=>`human-infected-scene-${skin}-${eyes}`;
    }
    return material;
  }
  const material=new THREE.MeshBasicMaterial({
    color:source.color??0xffffff,map:source.map??null,
    alphaMap:source.alphaMap??null,alphaTest:source.alphaTest??0,
    transparent:source.transparent,opacity:source.opacity??1,
    side:source.side,depthWrite:source.depthWrite,toneMapped:false,
  });
  material.name='human_contract_'+source.name;
  const fixtures=world.materials?.wall?.shell?.uniforms;
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,world.flash??{}, {
      uHumanRoom:{value:entity.light.now},
      tHumanNormal:{value:source.normalMap??null},
      uHumanNormal:{value:source.normalMap?Math.min(.6,source.normalScale?.x??.4):0},
      uHumanShine:{value:eyes?.13:skin?.018:.004},
      uHumanGloss:{value:eyes?60:skin?18:7},
      uHumanFixturePos:fixtures?.uFixturePos??{value:Array.from({length:28},()=>new THREE.Vector3())},
      uHumanFixtureCol:fixtures?.uFixtureCol??{value:Array.from({length:28},()=>new THREE.Vector3())},
      uHumanFixtureZone:fixtures?.uFixtureZone??{value:Array.from({length:28},()=>new THREE.Vector4())},
      uHumanFixtureRadius:fixtures?.uFixtureRadius??{value:new Float32Array(28)},
      uHumanFixtureCount:fixtures?.uFixtureCount??{value:0},
    });
    shader.vertexShader='varying vec3 vHumanW; varying vec3 vHumanN; varying vec2 vHumanUV; varying vec3 vHumanRest;\n'+shader.vertexShader;
    // project_vertex comes after morphing and skinning. Bind-pose coordinates
    // make the torch stick to the wrong surface when an actor moves its head.
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
      vHumanW=(modelMatrix*vec4(transformed,1.0)).xyz;
      vHumanN=normalize(mat3(modelMatrix)*objectNormal);
      vHumanUV=uv;
      vHumanRest=position;
      #include <project_vertex>`);
    shader.fragmentShader=`varying vec3 vHumanW; varying vec3 vHumanN; varying vec2 vHumanUV;
      uniform vec3 uHumanRoom[6]; uniform sampler2D tHumanNormal;
      uniform float uHumanNormal; uniform float uHumanShine; uniform float uHumanGloss;
      uniform vec3 uHumanFixturePos[28]; uniform vec3 uHumanFixtureCol[28];
      uniform vec4 uHumanFixtureZone[28]; uniform float uHumanFixtureRadius[28]; uniform int uHumanFixtureCount;
      ${infectionNoise}
      ${world.flash?MOVING:'vec3 movingLight(vec3 W,vec3 N){return vec3(0.0);}\n'}
      vec3 humanNormal(vec3 N){
        if(uHumanNormal<=0.0)return N;
        vec3 q0=dFdx(vHumanW),q1=dFdy(vHumanW);vec2 st0=dFdx(vHumanUV),st1=dFdy(vHumanUV);
        vec3 T=q0*st1.t-q1*st0.t,B=-q0*st1.s+q1*st0.s;
        float scale=inversesqrt(max(dot(T,T),dot(B,B))+1e-12);
        vec3 n=texture2D(tHumanNormal,vHumanUV).xyz*2.0-1.0;n.xy*=uHumanNormal;
        return normalize(T*scale*n.x+B*scale*n.y+N*n.z);
      }\n`+shader.fragmentShader;
    if(infected)shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+infectionColour(skin,eyes));
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 N=humanNormal(normalize(vHumanN));
      vec3 weights=N*N;
      vec3 room=uHumanRoom[N.x>0.0?0:1]*weights.x+uHumanRoom[N.y>0.0?2:3]*weights.y+uHumanRoom[N.z>0.0?4:5]*weights.z;
      vec3 hemisphere=(uHumanRoom[0]+uHumanRoom[1]+uHumanRoom[2]+uHumanRoom[3]+uHumanRoom[4]+uHumanRoom[5])/6.0;
      room=mix(room,hemisphere,.20);
      for(int i=0;i<28;i++){
        if(i>=uHumanFixtureCount)break;vec4 zone=uHumanFixtureZone[i];
        if(vHumanW.x<zone.x-.12||vHumanW.x>zone.y+.12||vHumanW.z<zone.z-.12||vHumanW.z>zone.w+.12)continue;
        vec3 delta=uHumanFixturePos[i]-vHumanW;float d2=dot(delta,delta),radius=uHumanFixtureRadius[i];
        float range=1.0-smoothstep(radius*.7,radius*1.8,sqrt(d2));
        room+=uHumanFixtureCol[i]*max(dot(N,normalize(delta)),0.0)*range/(d2+1.2)*.24;
      }
      vec3 moving=movingLight(vHumanW,N);
      outgoingLight*=room+moving*.72;
      ${world.flash?'vec3 V=normalize(cameraPosition-vHumanW); outgoingLight+=uTorchCol*gTorch*pow(max(dot(N,normalize(gTorchL+V)),0.0),uHumanGloss)*uHumanShine;':''}
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=>`human-baked-v2-${!!world.flash}-${infected}-${skin}-${eyes}`;
  return material;
}
