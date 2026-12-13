import { BufferAttribute, Vector3 } from "three";

// Bind the pattern once in the neutral pose, relative to the eyes. Skinning
// then carries it across UV seams, speech shapes and simulated falls.
export function characterSurface(a) {
  const healthy = a.kind !== "infected";
  const eye = a.bones.get("face_LEye");
  if (!eye) return;
  const origin = eye
    .getWorldPosition(new Vector3())
    .lerp(a.bones.get("face_REye").getWorldPosition(new Vector3()), 0.5);
  const scale =
    0.072 /
    (origin.y -
      a.bones.get("face_MBottomLip").getWorldPosition(new Vector3()).y);
  a.visual.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    const mat = mesh.material,
      skin = mat.name === "Face";
    if (!skin && (healthy || mat.name !== "Fabric")) return;
    const geo = mesh.geometry;
    if (!geo.getAttribute("neutral")) {
      const attr = new BufferAttribute(
        new Float32Array(geo.attributes.position.count * 3),
        3,
      );
      const v = new Vector3();
      for (let i = 0; i < attr.count; i++) {
        mesh
          .getVertexPosition(i, v)
          .applyMatrix4(mesh.matrixWorld)
          .sub(origin)
          .multiplyScalar(scale);
        attr.setXYZ(i, v.x, v.y, v.z);
      }
      geo.setAttribute("neutral", attr);
    }
    const mapped = skin && a.portraits && geo.hasAttribute("portraitUV");
    mat.customProgramCacheKey = () =>
      (mapped ? "atlas-" : "") +
      (healthy ? "portrait" : skin ? "sick-skin" : "sick-cloth");
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.strain = { value: (a.id * 1.173) % 7 };
      shader.uniforms.whiskers = { value: a.beard ?? 0 };
      if (mapped) {
        shader.uniforms.portraits = { value: a.portraits };
        shader.vertexShader =
          "attribute vec3 portraitUV; varying vec3 vSkin;\n" +
          shader.vertexShader.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\nvSkin=portraitUV;",
          );
        shader.fragmentShader =
          "varying vec3 vSkin; uniform sampler2D portraits;\n" +
          shader.fragmentShader;
      }
      shader.vertexShader =
        "attribute vec3 neutral; varying vec3 vRest;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvRest=neutral;",
        );
      shader.fragmentShader =
        pattern +
        shader.fragmentShader
          .replace(
            "#include <map_fragment>",
            "#include <map_fragment>\n" +
              (mapped ? atlasSkin : "") +
              (healthy ? portrait : skin ? face : cloth),
          )
          .replace(
            "#include <roughnessmap_fragment>",
            "#include <roughnessmap_fragment>\n" +
              (healthy
                ? "roughnessFactor=skinRough;"
                : skin
                  ? "roughnessFactor=mix(roughnessFactor,.53,smoothstep(.38,.92,stain)*.71);"
                  : "roughnessFactor=mix(roughnessFactor,.47,dampness*.7);"),
          );
    };
  });
}

const pattern = `
varying vec3 vRest;
uniform float strain,whiskers;
float fleck(vec2 p){
 vec3 k=fract(p.xyx*vec3(.1031,.11369,.13787)); k+=dot(k,k.yzx+19.19);
 return fract((k.x+k.y)*k.z);
}
float patchNoise(vec2 p){
 vec2 d=floor(p), f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(fleck(d),fleck(d+vec2(1,0)),f.x),mix(fleck(d+vec2(0,1)),fleck(d+1.),f.x),f.y);
}
`;
const atlasSkin = `
vec3 reference=texture2D(portraits,vSkin.xy).rgb;
diffuseColor.rgb=mix(diffuseColor.rgb,reference,clamp(vSkin.z,0.,1.)*.956);
`;
const shared = `
vec3 rp=vRest;
vec2 skinUV=rp.xy+vec2(rp.z*.35,strain);
float coarse=patchNoise(skinUV*37.);
float fine=patchNoise(skinUV*196.);
float stain=coarse*.52+fine*.26+.22*patchNoise(skinUV*84.);
vec3 dried=vec3(.071,.006,.005)*(.22+fine*1.05);
`;
const face =
  shared +
  `
float lum=dot(diffuseColor.rgb,vec3(.28,.61,.11));
vec3 pallor=mix(diffuseColor.rgb,lum*vec3(1.08,1.16,1.055),.67);
float sockets=length((vec3(abs(rp.x),rp.y,rp.z)-vec3(.03,-.006,.012))*vec3(29,36,28));
float shadow=1.-smoothstep(.34,1.2,sockets+stain*.28);
float eyeFilm=(1.-smoothstep(.36,.57,length((vec3(abs(rp.x),rp.y,rp.z)-vec3(.029,.001,.014))*vec3(35,86,40))))*smoothstep(.015,.105,lum);
float bruise=smoothstep(.53,.84,stain);
vec2 vessel=skinUV*vec2(90.,27.)+coarse*1.5+fine*.29;
float veins=(1.-smoothstep(.006,.06,abs(patchNoise(vessel)-.5)))*smoothstep(.26,.74,coarse);
vec3 sick=pallor*(1.13-.59*stain);
sick*=mix(vec3(1.),vec3(.46,.27,.45),min(1.,bruise+veins*.68));
sick*=mix(vec3(1.),vec3(.29,.105,.18),shadow);
float lips=length((rp-vec3(.003,-.073,.029))*vec3(27.,36.,28.));
float smear=length((rp-vec3(.021*sin(strain*5.),-.112,.016))*vec3(35.,10.,30.));
float blood=1.-smoothstep(.55,1.02,min(lips,smear)+(.52-stain)*1.62);
float streak=smoothstep(.57,.74,patchNoise(skinUV*vec2(192.,19.)+coarse*.58));
blood=max(blood,streak*(1.-smoothstep(.63,1.36,smear)));
blood=max(blood,smoothstep(.72,.84,stain)*smoothstep(-.08,.0,rp.z));
diffuseColor.rgb=mix(mix(sick,dried,.86*blood),vec3(.119,.138,.121),eyeFilm*.53);
`;
const cloth =
  shared +
  `
float side=sin(strain*5.);
float collar=length((rp.xy-vec2(.052*side,-.215))*vec2(7.4,3.65));
float trail=patchNoise(vec2(skinUV.x*120.+sin(rp.y*20.),skinUV.y*6.));
float drip=length((rp.xy-vec2(.065*side,-.29))*vec2(10.,2.55))-.63*trail;
float spill=1.-smoothstep(.45,.96,min(collar,drip)+(.6-stain)*1.56);
float spray=smoothstep(.70,.845,stain)*smoothstep(-.88,-.44,rp.y);
float soil=patchNoise(skinUV*8.);
// Residual garment dye survives on dry panels, while the collar and
// knees pick up moisture. The neutral mesh keeps marks fixed under motion.
vec3 dye=mix(vec3(.78,.87,1.),vec3(1.06,.86,.68),.5+.5*cos(strain*2.));
float dampness=smoothstep(.42,.93,soil+.16*stain);
// Mottling follows the neck and exposed arms below the cuffs.
float extremity=smoothstep(.183,.274,abs(rp.x))*(1.-smoothstep(.36,.41,-rp.y));
float underjaw=(1.-smoothstep(.121,.191,-rp.y))*(1.-smoothstep(.09,.16,abs(rp.x)));
float skinRegion=max(underjaw,extremity);
vec3 tissue=vec3(dot(diffuseColor.rgb,vec3(.29,.59,.12)))*vec3(.83,.91,.85);
diffuseColor.rgb=mix(diffuseColor.rgb,tissue*(1.08-.59*stain),skinRegion*.82);
diffuseColor.rgb*=(.60+.49*soil)*mix(dye,vec3(.74),dampness*.64);
diffuseColor.rgb=mix(diffuseColor.rgb,dried*(.19+soil*.69),max(spray,spill*smoothstep(-.10,.0,rp.z))*.88);
`;

// The original photographs provide the complexion. Apply shadow and colour
// breakup in the neutral pose so the cheek and chin follow facial shapes.
const portrait =
  shared +
  `
vec3 sym=vec3(abs(rp.x),rp.y,rp.z);
float lid=length((sym-vec3(.029,-.001,.014))*vec3(60.,144.,71.));
float socket=length((sym-vec3(.03,-.008,.015))*vec3(36.,55.,44.));
float orbit=1.-smoothstep(.41,1.14,socket+fine*.11);
float eye=1.-smoothstep(.56,1.06,lid);
float lip=1.-smoothstep(.39,1.,length((rp-vec3(.0,-.065,.034))*vec3(40.,78.,55.)));
float flush=1.-smoothstep(.25,1.,length((sym-vec3(.039,-.029,.02))*vec3(35.,38.,32.)));
float whiskerMask=smoothstep(.021,.069,-rp.y+sym.x*.42)*smoothstep(-.018,.01,rp.z)*(1.-smoothstep(.088,.141,-rp.y))*(1.-lip);
float pore=patchNoise(skinUV*470.);
float skinRough=mix(.63+.21*(fine-.5),.19,eye);
vec3 skinTone=diffuseColor.rgb;
skinTone*=mix(vec3(1.),vec3(.79,.63,.61),orbit*(1.-eye));
skinTone*=1.-eye*.37;
skinTone*=mix(vec3(1.),vec3(1.12,.88,.82),flush*.63+lip*.55);
skinTone*=(.88+.12*coarse+.075*pore+.06*fine);
skinTone*=mix(vec3(1.),vec3(.35,.39,.43),whiskers*whiskerMask*(.54+pore*.59));
diffuseColor.rgb=skinTone;
`;
