import { Color, Vector4 } from "three";
import { angleDelta, damp, clamp } from "./math.js";
import { Spring } from "./motion.js";

// Bind-space folds travel with the skin. Keep the collar, bare hands,
// boot tops and face pinned, and let the loose fabric follow a step late.
export function dress(a) {
  const motion = new Vector4();
  a.drape = {
    motion,
    load: new Vector4(),
    yaw: a.root.rotation.y,
    twist: new Spring(12, 8),
    hem: new Spring(15, 9),
    pace: 0,
    breath: 0,
    step: 0,
  };
  a.visual.traverse((mesh) => {
    if (
      !mesh.isSkinnedMesh ||
      mesh.material.name !== "Fabric" ||
      !mesh.geometry.hasAttribute("drape")
    )
      return;
    const mat = mesh.material,
      previous = mat.onBeforeCompile.bind(mat),
      key = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => key + "-drape";
    mat.onBeforeCompile = (s, r) => {
      previous(s, r);
      s.uniforms.clothTone = { value: a.outfit?.color ?? new Color() };
      s.uniforms.clothCut = { value: a.outfit?.cut ?? -1 };
      s.uniforms.clothPressure = {
        value: a.clothing?.physics.pressure ?? new Vector4(),
      };
      s.uniforms.fabricMotion = { value: motion };
      s.uniforms.fabricLoad = { value: a.drape.load };
      s.uniforms.fabricUnit = { value: mesh.geometry.userData.unit };
      s.vertexShader =
        "attribute vec4 drape; uniform int clothCut; uniform vec4 fabricMotion,fabricLoad,clothPressure; uniform float fabricUnit; varying vec3 clothPos; varying vec2 hemShade;\n" +
        s.vertexShader.replace(
          "#include <skinning_vertex>",
          `
       float dropY=drape.y;
       float sleeve=smoothstep(.16,.28,abs(drape.x));
       float chest=smoothstep(.11,.32,dropY)*(1.-smoothstep(.38,.62,dropY));
       float hem=smoothstep(.36,.61,dropY)*(1.-smoothstep(.69,.85,dropY));
       float knee=smoothstep(.89,1.1,dropY)*(1.-smoothstep(1.19,1.47,dropY));
       float side=sign(drape.x);
       float slack=hem+.68*knee+.53*sleeve;
       float drag=fabricMotion.x*side+fabricMotion.y;
       float pull=side>0.?fabricLoad.x:fabricLoad.y;
       float armpit=length(vec2(abs(drape.x)-.168,dropY-.24));
       float shoulder=chest*(1.-smoothstep(.04,.238,armpit));
       float compression=hem+knee*.7+.44*sleeve+shoulder*(.35+.74*pull);
       float foldAngle=dropY*107.+drape.x*23.+drape.z*16.+drag*1.7+fabricMotion.w*side;
       foldAngle+=sin(drape.x*56.+dropY*37.)+shoulder*pull*2.7;
       float wav=.68*sin(foldAngle)+.32*sin(foldAngle*1.86+.7);
       float crease=wav*.0049*compression;
       if(clothCut==4){
         // Extra ease gathers over a bent knee or a raised elbow.
         float elbow=sleeve*(1.-smoothstep(.04,.16,abs(dropY-.47)));
         float concertina=dropY*159.+sin(drape.x*71.)*1.7+pull*3.+drape.z*36.;
         float loadPad=side>0.?clothPressure.x:clothPressure.y;
         float loadBelt=side>0.?clothPressure.z:clothPressure.w;
         float contact=loadPad*shoulder+loadBelt*hem*smoothstep(.06,.17,abs(drape.x));
         crease+=contact*(.004*sin(concertina)-.007);
         crease+=.005*elbow*sin(concertina)+.004*knee*drag*sin(concertina*.8);
       }
       crease+=shoulder*pull*.0037*sin(125.*armpit+4.*pull);
       vec3 fold=vec3(.010*hem*fabricMotion.x,.004*slack*drag,
         -.014*drag*hem+.009*fabricMotion.z*chest+.008*fabricMotion.w*side*knee-.009*drag*sleeve);
       fold.y+=shoulder*.009*pull+hem*side*fabricLoad.z*.004;
       fold.z+=chest*side*.007*fabricLoad.z;
       transformed+=fabricUnit*drape.w*(fold+normalize(objectNormal)*crease);
       clothPos=drape.xyz;hemShade=vec2(drape.w*compression*wav,drape.w);
       #include <skinning_vertex>
     `,
        );
      s.fragmentShader =
        "uniform vec3 clothTone; uniform int clothCut; varying vec3 clothPos; varying vec2 hemShade;\n" +
        s.fragmentShader
          .replace(
            "#include <roughnessmap_fragment>",
            `
       #include <roughnessmap_fragment>
       if(clothCut>=0){
         vec2 uv=clothPos.xy+vec2(.006*sin(clothPos.y*31.),.007*sin(clothPos.x*22.));
         float shirt=smoothstep(.135,.201,uv.y)*(1.-smoothstep(.642,.686,uv.y));
         vec3 tint=clothTone;
         if(clothCut==1){
           float stripe=1.-smoothstep(.015,.021,min(abs(uv.y-.487),abs(uv.y-.54)));
           tint=mix(tint,vec3(.69,.67,.51),stripe);
         }else if(clothCut==2){
           vec2 thread=smoothstep(vec2(.24),vec2(.4),abs(fract(uv*12.)-.5));
           tint*=.69+.44*thread.x+.4*thread.y;
         }else if(clothCut==3){
           float piping=1.-smoothstep(.004,.008,abs(uv.x));
           tint*=1.-.62*piping;
         }
         float lum=dot(diffuseColor.rgb,vec3(.3,.59,.11));
         if(clothCut==4){
           // Break up broad colours in neutral space so the pattern
           // stays sewn to the sleeves and legs through animation.
           vec2 cloth=floor((clothPos.xy+clothPos.z*vec2(.78,.32))*121.)/121.;
           float camoShape=sin(48.*cloth.x+cos(cloth.y*49.)*1.8)+cos(cloth.y*32.+sin(cloth.x*13.)*3.);
           vec3 dye=mix(tint*.45,tint*vec3(1.31,1.22,1.03),smoothstep(-.52,-.42,camoShape));
           dye=mix(dye,vec3(.125,.104,.061),smoothstep(1.,1.13,camoShape));
           float stitch=fract(sin(dot(floor(cloth*230.),vec2(37.2,73.4)))*1356.);
           dye*=clamp(.3+lum*2.43,.32,1.28)*(.72+.36*stitch+.14*cos(125.*cloth.y+4.*sin(56.*cloth.x)));
           float boot=smoothstep(1.29,1.33,clothPos.y);
           float arm=smoothstep(.174,.23,abs(clothPos.x));
           float cuff=1.-smoothstep(.002,.009,abs(clothPos.y-.458));
           float knee=1.-smoothstep(.057,.085,abs(clothPos.y-1.039)+abs(abs(clothPos.x)-.107)*.52);
           float binding=1.-smoothstep(.003,.009,abs(abs(clothPos.y-1.039)-.069));
           dye*=1.-.52*arm*cuff-.4*knee-.42*binding;
           float gloveShade=clamp(lum*1.9+.34,.39,1.31);
           vec3 lining=vec3(.035,.036,.031)*gloveShade*(.87+.27*stitch);
           diffuseColor.rgb=mix(mix(lining,dye,hemShade.y*(1.-boot)),diffuseColor.rgb,1.-smoothstep(.066,.131,clothPos.y));
         }else diffuseColor.rgb=mix(diffuseColor.rgb,tint*(lum*3.3+.038),hemShade.y*shirt*.72);
       }
       // Fine threads disappear before they become subpixel. A directional
       // seam catches light at the placket, never on hands or exposed skin.
       float chestMask=hemShade.y*smoothstep(.127,.228,clothPos.y)*(1.-smoothstep(.58,.71,clothPos.y))*smoothstep(.006,.068,clothPos.z);
       float mm=length(fwidth(clothPos));
       float weave=1.-smoothstep(.0008,.0038,mm);
       vec2 yarn=clothPos.xy+clothPos.z*vec2(.41,.63);
       float twill=sin(dot(yarn,vec2(2190.,1760.)))*cos(yarn.y*1981.);
       float seamDist=abs(clothPos.x+.004*sin(clothPos.y*25.+clothPos.z*9.));
       float hemEdge=1.-smoothstep(.0006,.0019+mm,abs(seamDist-.013));
       float stitch=(.5+.5*sin(clothPos.y*1310.))*weave;
       float seam=hemEdge*chestMask;
       diffuseColor.rgb*=1.+.154*hemShade.x+(.13*twill*weave-.06*abs(hemShade.x))*hemShade.y;
       diffuseColor.rgb*=1.+seam*(.31*stitch-.26);
       roughnessFactor=mix(roughnessFactor,.87+.07*hemShade.x,.43*hemShade.y);
     `,
          )
          .replace(
            "#include <normal_fragment_maps>",
            `
       #include <normal_fragment_maps>
       #ifdef USE_NORMALMAP_TANGENTSPACE
       normal=normalize(normal+tbn[0]*(.066*twill*weave*hemShade.y+.14*seam*sign(clothPos.x))
           +tbn[1]*.128*hemShade.x);
       #endif
     `,
          );
    };
  });
}
export function followBody(a, dt, speed = 0) {
  const f = a.drape;
  if (!f || !dt) return;
  const yaw = a.root.rotation.y;
  const turn = clamp(angleDelta(f.yaw, yaw) / dt, -4, 4);
  f.yaw = yaw;
  const pace = Math.min(speed, 2.6),
    brake = clamp((pace - f.pace) * 1.37, -0.68, 0.68);
  f.pace = damp(f.pace, pace, 13, dt);
  f.step += dt * f.pace * 5.9;
  const stress = a.dead ? 0 : (a.fear ?? 0) + 0.41 * (a.lunge ?? 0);
  const activity = a.dead ? 0 : Math.min(1, f.pace);
  const breath = a.dead
    ? 0
    : Math.sin(
        a.phase * (a.kind === "infected" ? 2.07 : 1.62) +
          0.18 * Math.sin(0.55 * a.phase) +
          a.id,
      ) *
      (0.58 + 0.27 * stress);
  const sway = f.twist.step(dt, turn * 0.27);
  const settle = f.hem.step(
    dt,
    brake + activity * 0.28 * Math.cos(f.step * 2) + 0.35 * (a.lunge ?? 0),
  );
  f.motion.set(sway, settle, breath, Math.sin(f.step) * activity);
  // The animated upper arm drives a separate, delayed shoulder pull.
  const load = f.load;
  const lift = (side) => {
    const arm = a.bones.get("upperarm_" + side);
    if (!arm?.quaternion || a.dead) return 0;
    return clamp(1.22 * (1 - Math.abs(arm.quaternion.w)), 0, 1);
  };
  const bodyTurn = a.bones.get("spine_03")?.quaternion.y ?? 0;
  load.set(
    damp(load.x, lift("l"), 11, dt),
    damp(load.y, lift("r"), 11, dt),
    damp(load.z, a.dead ? 0 : clamp(3 * bodyTurn + sway, -1, 1), 9, dt),
    0,
  );
  if (a.dead || a.recovery || a.gear) return;
  const talk = a.speech?.accent ?? 0;
  f.breath = damp(f.breath, breath, 12, dt);
  // Counter-rotate the shoulders as the hips turn. Ease back to a different
  // resting curl on each finger instead of applying the same fist to both.
  a.bones.get("spine_02")?.rotateY(-0.106 * sway);
  a.bones.get("spine_03")?.rotateX(-0.026 * f.breath + 0.033 * settle);
  for (const sign of [-1, 1]) {
    const side = sign === 1 ? "r" : "l";
    const tension = clamp(
      0.084 +
        stress * 0.23 +
        talk * 0.088 +
        (a.kind === "infected" ? 0.138 : 0) +
        0.055 * Math.sin(a.phase * 2.36 + sign + a.id),
      0.01,
      0.48,
    );
    a.bones
      .get("clavicle_" + side)
      ?.rotateZ(0.023 * f.breath + 0.054 * sway * sign);
    a.bones
      .get("hand_" + side)
      ?.rotateY(sign * (0.045 * settle + 0.053 * sway));
    for (const [digit, weight] of [
      ["index", 0.55],
      ["middle", 0.81],
      ["ring", 0.98],
      ["pinky", 1.15],
      ["thumb", 0.33],
    ]) {
      for (let j = 1; j <= 3; j++) {
        const bone = a.bones.get(digit + "_" + j + "_" + side);
        if (bone)
          bone.rotateZ(
            tension * weight * (j === 2 ? 1 : j === 1 ? 0.57 : 0.51),
          );
      }
    }
  }
}
