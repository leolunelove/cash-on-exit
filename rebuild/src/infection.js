// Bind the pattern once in the neutral pose, relative to the eyes. Skinning
// then carries it across UV seams, speech shapes and simulated falls.
export function characterSurface(a) {
  const healthy = a.kind !== "infected";
  a.visual.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    const mat = mesh.material,
      skin = mat.name === "Face";
    if (!skin && (healthy || mat.name !== "Fabric")) return;
    const geo = mesh.geometry;
    if (!geo.hasAttribute("neutral")) return;
    const mapped = skin && a.portraits && geo.hasAttribute("portraitUV");
    mat.customProgramCacheKey = () =>
      (mapped ? "atlas-" : "") +
      (healthy ? "portrait" : skin ? "sick-skin" : "sick-cloth");
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.strain = { value: (a.id * 1.173) % 7 };
      shader.uniforms.cloud = { value: healthy ? 0 : 0.56 };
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
        "attribute vec4 neutral; varying vec3 vRest; varying float globe;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvRest=neutral.xyz;globe=neutral.w;",
        );
      shader.fragmentShader =
        pattern +
        shader.fragmentShader
          .replace(
            "#include <map_fragment>",
            "#include <map_fragment>\n" +
              (mapped ? atlasSkin : "") +
              (healthy ? portrait : skin ? face : cloth) +
              (mapped ? anatomy : ""),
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
      if (mapped) {
        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <metalnessmap_fragment>",
            `
          #include <metalnessmap_fragment>
          roughnessFactor=mix(roughnessFactor,.58+.17*(fine-.5)+.13*(follicles-.5)-.12*tip,zone*.82);
          roughnessFactor=mix(roughnessFactor,.342,wetLip*.68);
          roughnessFactor=mix(roughnessFactor,.24,cornea);
          `,
          )
          .replace(
            "#include <normal_fragment_maps>",
            "#include <normal_fragment_maps>\n" + relief,
          )
          .replace(
            "#include <opaque_fragment>",
            scatter + "\n#include <opaque_fragment>",
          );
      }
    };
  });
}

const pattern = `
varying vec3 vRest; varying float globe;
uniform float strain,whiskers,cloud;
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
reference=reference*.87+.13*diffuseColor.rgb;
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
sick*=mix(vec3(1.),vec3(.65,.42,.51),min(1.,bruise+veins*.68));
sick*=mix(vec3(1.),vec3(.47,.28,.32),shadow);
float lips=length((rp-vec3(.003,-.073,.029))*vec3(27.,36.,28.));
float smear=length((rp-vec3(.021*sin(strain*5.),-.112,.016))*vec3(35.,10.,30.));
float blood=1.-smoothstep(.55,1.02,min(lips,smear)+(.52-stain)*1.62);
float streak=smoothstep(.57,.74,patchNoise(skinUV*vec2(192.,19.)+coarse*.58));
blood=max(blood,streak*(1.-smoothstep(.63,1.36,smear)));
blood=max(blood,smoothstep(.72,.84,stain)*smoothstep(-.08,.0,rp.z));
diffuseColor.rgb=mix(mix(sick,dried,.68*blood),vec3(.119,.138,.121),eyeFilm*.53);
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

// At the lids transition from skin to actual rotating globe vertices.
// No floating lenses, extra meshes or additional texture lookups.
const anatomy = `
float cornea=step(.5,abs(globe));
float wetLip=1.-smoothstep(.56,1.,length((rp-vec3(0.,-.064,.032))*vec3(36.,114.,49.)));
float brow=1.-smoothstep(.37,1.,length((vec3(abs(rp.x),rp.y,rp.z)-vec3(.032,.012,.016))*vec3(43.,159.,35.)));
float scalp=smoothstep(.046,.088,rp.y+abs(rp.x)*.34-.005*coarse);
float follicles=patchNoise(skinUV*637.);
float closeSkin=1.-smoothstep(.0007,.0022,length(fwidth(rp)));
float wrinkle=patchNoise(vec2(skinUV.x*61.,skinUV.y*407.)+fine*1.7);
float zone=smoothstep(-.02,.013,rp.z)*(1.-scalp);
float recess=clamp(.45*wrinkle+.55*follicles,0.,1.);
float tip=1.-smoothstep(.32,1.,length((rp-vec3(.0,-.033,.034))*vec3(68.,31.,45.)));
diffuseColor.rgb*=1.+zone*closeSkin*(recess-.5)*.34;
diffuseColor.rgb*=1.-brow*(.21+.23*follicles);
diffuseColor.rgb*=1.-scalp*(.11+.28*follicles);
if(cornea>.5){
  vec2 pupil=vSkin.xy;
  float r=length(pupil)*.95;
  float aa=clamp(fwidth(r),.063,.45);
  vec2 radial=pupil/max(.01,r);
  float striae=patchNoise(radial*16.+pupil*2.);
  float iris=1.-smoothstep(.94-aa,1.+aa,r);
  vec3 fibers=mix(vec3(.048,.028,.017),vec3(.052,.049,.032),.5+.46*sin(strain*7.));
  fibers*=.54+.95*striae;
  fibers*=1.-.67*smoothstep(.68,.96,r);
  float aperture=.52+.061*cos(2.1*strain);
  fibers=mix(vec3(.003,.002,.002),fibers,smoothstep(aperture-aa*.55,aperture+aa*.55,r));
  vec3 white=vec3(.193,.155,.132)*(1.-.35*smoothstep(1.,2.3,r));
  vec3 ocular=mix(white,fibers,iris);
  float shade=.92-.65*smoothstep(-.29,.86,pupil.y);
  diffuseColor.rgb=mix(ocular,vec3(.113,.139,.127),cloud*(.4+.15*striae))*shade;
}
`;
const relief = `
if(cornea>.5) normal=nonPerturbedNormal;
else {
  // Warm, soft transitions on skin. Preserve the wet, sharper lip edge.
  normal=normalize(mix(normal,nonPerturbedNormal,.14*zone));
  vec2 detail=vec2(follicles-.5,wrinkle-.5);
  #ifdef USE_NORMALMAP_TANGENTSPACE
  normal=normalize(normal+closeSkin*zone*.16*(tbn[0]*detail.x+tbn[1]*detail.y));
  #endif
}
`;
const scatter = `
if(cornea>.5) {
  vec3 eyeLight=min(totalSpecular,vec3(.24));
  vec3 lidLight=totalDiffuse*.66+.34*dot(totalDiffuse,vec3(.27,.63,.10))*vec3(1.08,.98,.92);
  // Broad reflection of the overhead light and a tiny wet edge. Scale
  // by incident light so a dark face never has self-illuminated eyes.
  vec3 ray=reflect(-normalize(vViewPosition),normal);
  vec2 d=(ray.xy-vec2(-.27,.44))*vec2(6.,10.);
  float glint=max(0.,1.-dot(d,d))*max(0.,ray.z);
  vec3 ambient=reflectedLight.indirectDiffuse/max(diffuseColor.rgb,vec3(.003));
  outgoingLight=lidLight+eyeLight*.42+min(ambient,vec3(.66))*.38*glint;
} else {
  float edge=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.);
  vec3 bounce=reflectedLight.indirectDiffuse;
  outgoingLight+=zone*vec3(.38,.15,.086)*(bounce+totalDiffuse*.17)*(.29+edge);
  outgoingLight*=1.+.06*closeSkin*(fine-.5);
}
`;
