import * as T from "three";

// One projected beam texture, with an off-axis reflector, a cool edge and
// a softer spill ring. The spotlight shadow still handles occlusion.
export function lampPattern() {
  const w = 128,
    bytes = new Uint8Array(w * w * 4);
  for (let i = 0; i < w * w; i++) {
    const x = ((i % w) + 0.5) / 64 - 1,
      y = (Math.floor(i / w) + 0.5) / 64 - 1;
    const r = Math.hypot(x - 0.035, y + 0.025);
    const focus = Math.exp(-11 * r * r);
    const ring = Math.exp(-130 * (r - 0.49) ** 2);
    const g =
      (0.54 + 0.45 * focus + 0.104 * ring) *
      (1 + 0.032 * Math.cos(8 * Math.atan2(y, x) + r * 5));
    bytes.set(
      [
        Math.min(255, 238 * g + 13 * focus),
        Math.min(255, 254 * g),
        Math.min(255, 248 * g + 10 - 26 * focus),
        255,
      ],
      4 * i,
    );
  }
  const tex = new T.DataTexture(bytes, w, w);
  tex.minFilter = tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Pull back the reflected hotspot as someone crowds the camera. Work from
// camera space, so a person next to or behind the wearer can't dim the beam.
export function beamPower(camera, people, sample) {
  let range = 3;
  camera.updateWorldMatrix(true, false);
  for (const a of people) {
    if (a.dead) continue;
    sample.copy(a.pos);
    sample.y += 1.38;
    sample.applyMatrix4(camera.matrixWorldInverse);
    const z = -sample.z;
    if (z <= 0 || z > range + 0.3) continue;
    const edge = Math.max(
      0,
      Math.hypot(sample.x, sample.y * 0.53) - 0.21 - z * 0.14,
    );
    range = Math.min(range, z + edge * 3.75);
  }
  return 0.92 + 6.15 * T.MathUtils.smoothstep(range, 0.5, 2.66);
}

// Reflect the actual luminaire bars in the polished portions of the floor.
// A reflected direction is intersected with each lamp plane in world space.
// The existing scuff / spill mask and photographed normal break up the image.
const count = 6;
export function polishFloor(world, m, street = false) {
  const shade = m.onBeforeCompile.bind(m);
  const key = m.customProgramCacheKey();
  const locations = Array.from({ length: count }, () => new T.Vector4());
  const radiance = Array.from({ length: count }, () => new T.Color(0));
  const damp = street
    ? world.siteId === "wash"
      ? 1
      : 0.63
    : ({ market: 0.8, wash: 0.81, clinic: 0.63, press: 0.29, flat: 0.24 }[
        world.siteId
      ] ?? 0.37);
  const sample = { locations, radiance, street };
  (world.polished ??= []).push(sample);
  m.customProgramCacheKey = () => key + "-ground-" + street;
  m.onBeforeCompile = (s, r) => {
    shade(s, r);
    s.uniforms.bars = { value: locations };
    s.uniforms.barLight = { value: radiance };
    s.uniforms.dampFloor = { value: damp };
    s.vertexShader =
      "varying vec3 floorWorld;\n" +
      s.vertexShader.replace(
        "#include <project_vertex>",
        "#include <project_vertex>\nfloorWorld=(modelMatrix*vec4(transformed,1.)).xyz;",
      );
    s.fragmentShader =
      `varying vec3 floorWorld;
   uniform vec4 bars[6];
   uniform vec3 barLight[6];
   uniform float dampFloor;
   float surfaceHash(vec2 p){
     vec3 a=fract(p.xyx*vec3(.1021,.1099,.1031));
     a+=dot(a,a.yzx+19.19);
     return fract((a.x+a.y)*a.z);
   }
   float flake(vec2 p){
     vec2 i=floor(p),u=fract(p); u=u*u*(3.-2.*u);
     return mix(mix(surfaceHash(i),surfaceHash(i+vec2(1,0)),u.x),
     mix(surfaceHash(i+vec2(0,1)),surfaceHash(i+vec2(1)),u.x),u.y);
   }
   ` +
      s.fragmentShader
        .replace(
          "#include <metalnessmap_fragment>",
          `
   #include <metalnessmap_fragment>
   vec2 groundUV=floorWorld.xz;
   float pits=flake(groundUV*vec2(1.04,1.68))*.65+flake(groundUV*4.)*.24+flake(groundUV*25.)*.11;
   float pools=smoothstep(.54,.69,pits);
   float film=dampFloor*(.16+.73*pools);
   ${street ? "" : "film=max(film,wet*.87);"}
   roughnessFactor=mix(roughnessFactor,.11,film*.86);
   diffuseColor.rgb*=1.-film*.37;
   `,
        )
        .replace(
          "#include <opaque_fragment>",
          `
   vec3 dir=normalize(floorWorld-cameraPosition);
   vec3 n=inverseTransformDirection(normal,viewMatrix);
   vec3 reflected=reflect(dir,normalize(mix(vec3(0,1,0),n,.16+.11*film)));
   float gloss=film*film*(.05+.95*pow(1.-clamp(-dir.y,0.,1.),2.));
   vec3 sheen=vec3(0.);
   for(int j=0;j<6;j++){
     if(bars[j].w<=0.)continue;
     vec2 d=bars[j].xz-floorWorld.xz;
     float dist=length(d);
     vec2 miss=abs(reflected.xz*bars[j].y-d*reflected.y);
     miss.x=max(0.,miss.x-bars[j].w*reflected.y);
     miss.y*=.61;
     float fall=dot(miss,miss);
     sheen+=barLight[j]*(.72/(1.+fall*115.)+.22/(1.+fall*6.))/(1.+.084*dist*dist);
   }
   outgoingLight+=sheen*gloss+vec3(.025,.037,.047)*gloss;
   #include <opaque_fragment>
   `,
        );
  };
  return m;
}
export function updateReflections(world) {
  for (const surface of world.polished ?? []) {
    let i = 0;
    for (const lamp of world.lights) {
      if (!lamp.tube || lamp.broken || lamp.position.z > 0 !== surface.street)
        continue;
      const { x, y, z } = lamp.position;
      surface.locations[i].set(x, y, z, 0.5 * lamp.tube.scale.x);
      surface.radiance[i]
        .copy(lamp.color)
        .multiplyScalar(Math.min(4, lamp.intensity * 0.22));
      if (++i === count) break;
    }
    for (; i < count; i++) surface.locations[i].w = 0;
  }
}
