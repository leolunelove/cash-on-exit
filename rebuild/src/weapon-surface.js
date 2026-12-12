import { ShaderChunk } from 'three';

// A mounted lamp throws its beam forward of the hands. Keep nearby spotlight
// energy off the first-person mesh while retaining overhead and window light.
// World lighting and the shared sensor exposure are unchanged.
export function firstPersonSurface(material) {
  material.onBeforeCompile = (shader) => {
    const lights = ShaderChunk.lights_fragment_begin.replace(
      'getSpotLightInfo( spotLight, geometryPosition, directLight );',
      'getSpotLightInfo( spotLight, geometryPosition, directLight ); directLight.color *= mix(0.012, 1.0, smoothstep(0.45, 1.25, length(spotLight.position - geometryPosition)));',
    ).replace(
      'getPointLightInfo( pointLight, geometryPosition, directLight );',
      'getPointLightInfo( pointLight, geometryPosition, directLight ); directLight.color *= mix(0.075, 1.0, smoothstep(0.45, 1.0, length(pointLight.position - geometryPosition)));',
    );
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', lights);
  };
  material.customProgramCacheKey = () => 'coe-first-person-beam-v2';
  return material;
}
