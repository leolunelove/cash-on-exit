import * as THREE from "three";
import { Pass, FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { adaptExposure, exposureTarget, lensHalf } from "./optics.js";

const vertex = `varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;

// A small asynchronous meter, with one read in flight. Never stalls the render
// thread or reads the displayed canvas. It measures linear light before bloom.
export class ExposureMeter extends Pass {
  constructor() {
    super();
    this.needsSwap = false;
    this.target = new THREE.WebGLRenderTarget(24, 14, { depthBuffer: false });
    this.material = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null } }, vertexShader: vertex,
      fragmentShader: `uniform sampler2D tDiffuse;varying vec2 vUv;void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;float l=dot(c,vec3(.2126,.7152,.0722));gl_FragColor=vec4(clamp((log2(max(.00001,l))+14.)/20.,0.,1.),0.,0.,1.);}`,
      depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
    this.pixels = new Uint8Array(24 * 14 * 4);
    this.exposure = 1.25;
    this.want = 1.25;
    this.wait = 0;
    this.pending = false;
    this.supported = true;
  }
  render(renderer, writeBuffer, readBuffer, dt = 0.016) {
    this.exposure = adaptExposure(this.exposure, this.want, dt);
    this.wait -= dt;
    if (this.wait > 0 || this.pending || !this.supported) return;
    this.wait = 0.16;
    this.material.uniforms.tDiffuse.value = readBuffer.texture;
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    this.quad.render(renderer);
    renderer.setRenderTarget(previous);
    this.pending = true;
    renderer.readRenderTargetPixelsAsync(this.target, 0, 0, 24, 14, this.pixels).then(() => {
      let sum = 0, weights = 0;
      const bright = [];
      for (let y = 0; y < 14; y++) for (let x = 0; x < 24; x++) {
        const v = this.pixels[(x + y * 24) * 4] / 255 * 20 - 14;
        const w = Math.exp(-5 * ((x / 23 - 0.5) ** 2 + (y / 13 - 0.5) ** 2));
        sum += v * w; weights += w; bright.push(2 ** v);
      }
      bright.sort((a, b) => b - a);
      this.want = exposureTarget(sum / weights, bright.slice(0, 6).reduce((a, b) => a + b, 0) / 6);
    }).catch(() => { this.supported = false; }).finally(() => { this.pending = false; });
  }
  dispose() { this.target.dispose(); this.material.dispose(); this.quad.dispose(); }
}

export function createBodycam() {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sensor = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null }, uTime: { value: 0 }, uAspect: { value: 1 },
      uSourceTan: { value: 1 }, uHalf: { value: lensHalf(1) },
      uExposure: { value: 1.25 }, uHurt: { value: 0 },
      uGrain: { value: reduced ? 0.018 : 0.038 },
      uVelocity: { value: new THREE.Vector2() }, uResolution: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: vertex,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uTime,uAspect,uHalf,uSourceTan,uExposure,uGrain,uHurt;
      uniform vec2 uVelocity,uResolution;
      varying vec2 vUv;
      float hash(vec2 p){vec3 v=fract(vec3(p.xyx)*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
      vec2 source(vec2 q,float scale){float r=length(q)*scale;float k=r>.00001?tan(min(r*uHalf,1.48))/(uSourceTan*r):uHalf/uSourceTan;return vec2(q.x,q.y*uAspect)*scale*k*.5+.5;}
      vec3 tap(vec2 q,float scale){vec2 p=source(q,scale);return texture2D(tDiffuse,clamp(p,.001,.999)).rgb;}
      void main(){
        vec2 q=(vUv-.5)*2.;q.y/=uAspect;
        float r=length(q),r2=r*r;
        // Wide equidistant lens with a sharp centre and restrained edge fringe.
        vec3 c=vec3(0.);
        float fringe=.0055*r2,soft=.007*r2*r2;
        for(int i=0;i<3;i++){
          float t=float(i)*.5-.5;
          vec2 shutter=q+uVelocity*t;
          c+=vec3(tap(shutter,1.+soft*t+fringe).r,tap(shutter,1.+soft*t).g,tap(shutter,1.+soft*t-fringe).b)/3.;
        }
        // Sensor sharpening stays out of the soft outer image.
        vec2 px=1.2/uResolution;
        vec3 n=(tap(q+vec2(px.x,0.),1.)+tap(q-vec2(px.x,0.),1.)+tap(q+vec2(0.,px.y/uAspect),1.)+tap(q-vec2(0.,px.y/uAspect),1.))*.25;
        c=max(vec3(0.),c+(c-n)*.35*(1.-smoothstep(.35,1.05,r)));
        c*=uExposure/pow(1.+.30*r2,2.);
        // Short highlight knee, thin colour and cool shadows like the old feed.
        vec3 x=max(c,vec3(0.));
        vec3 roll=.58+.42*log(1.+max(x-.58,0.)/.11)/log(1.+(7.-.58)/.11);
        c=mix(x,min(roll,1.),step(.58,x));
        float l=dot(c,vec3(.2126,.7152,.0722));
        c=mix(vec3(l),c,.66)*vec3(.965,1.,1.035);
        c=pow(max(c,vec3(0.)),vec3(1./2.2));
        c=mix(c,c*c*(3.-2.*c),.66);
        c=max(c-.035,0.)/.965;
        vec2 cell=floor(gl_FragCoord.xy/1.4);float time=floor(uTime*30.);
        float noise=hash(cell+time*17.13)-.5;
        float amount=uGrain*mix(1.,.28,smoothstep(0.,.65,l));
        c+=noise*amount;
        c+=(hash(vec2(floor(gl_FragCoord.y/2.),time))-.5)*amount*.12;
        c+=(hash(floor(gl_FragCoord.xy/8.)+time*3.7)-.5)*amount*.12*(1.-smoothstep(0.,.25,l));
        float edge=smoothstep(.3,1.05,r);
        c=mix(c,vec3(c.r*.8+.18,c.g*.25,c.b*.20),uHurt*edge*.5);
        // Rounded sensor corners, without black bars across the full image.
        float corners=1.-smoothstep(1.13,1.25,r);
        gl_FragColor=vec4(clamp(c*corners,0.,1.),1.);
      }
    `,
  });
  return sensor;
}
