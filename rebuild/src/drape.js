import { Color, Vector4 } from "three";
import { angleDelta, damp, clamp } from "./math.js";
import { Spring } from "./motion.js";

// Bind-space folds travel with the skin. Keep the collar, bare hands,
// boot tops and face pinned, and let the loose fabric follow a step late.
export function dress(a) {
  const motion = new Vector4();
  a.drape = {
    motion,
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
      s.uniforms.fabricMotion = { value: motion };
      s.uniforms.fabricUnit = { value: mesh.geometry.userData.unit };
      s.vertexShader =
        "attribute vec4 drape; uniform vec4 fabricMotion; uniform float fabricUnit; varying vec3 clothPos; varying vec2 hemShade;\n" +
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
       float wav=sin(dropY*114.+drape.x*26.+drape.z*17.+drag*1.7+fabricMotion.w*side);
       float crease=wav*.0037*slack;
       vec3 fold=vec3(.010*hem*fabricMotion.x,.004*slack*drag,
         -.014*drag*hem+.009*fabricMotion.z*chest+.008*fabricMotion.w*side*knee-.009*drag*sleeve);
       transformed+=fabricUnit*drape.w*(fold+normalize(objectNormal)*crease);
       clothPos=drape.xyz;hemShade=vec2(drape.w*slack*wav,drape.w);
       #include <skinning_vertex>
     `,
        );
      s.fragmentShader =
        "uniform vec3 clothTone; uniform int clothCut; varying vec3 clothPos; varying vec2 hemShade;\n" +
        s.fragmentShader.replace(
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
         diffuseColor.rgb=mix(diffuseColor.rgb,tint*(lum*3.3+.038),hemShade.y*shirt*.72);
       }
       diffuseColor.rgb*=1.+.126*hemShade.x;
       roughnessFactor=mix(roughnessFactor,.87+.07*hemShade.x,.43*hemShade.y);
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
