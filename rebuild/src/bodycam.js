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
      uniforms: { tDiffuse: { value: null } },
      vertexShader: vertex,
      fragmentShader: `uniform sampler2D tDiffuse;varying vec2 vUv;void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;float l=dot(c,vec3(.2126,.7152,.0722));gl_FragColor=vec4(clamp((log2(max(.00001,l))+14.)/20.,0.,1.),0.,0.,1.);}`,
      depthTest: false,
      depthWrite: false,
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
    renderer
      .readRenderTargetPixelsAsync(this.target, 0, 0, 24, 14, this.pixels)
      .then(() => {
        let sum = 0,
          weights = 0;
        const bright = [];
        for (let y = 0; y < 14; y++)
          for (let x = 0; x < 24; x++) {
            const v = (this.pixels[(x + y * 24) * 4] / 255) * 20 - 14;
            const w = Math.exp(
              -5 * ((x / 23 - 0.5) ** 2 + (y / 13 - 0.5) ** 2),
            );
            sum += v * w;
            weights += w;
            bright.push(2 ** v);
          }
        bright.sort((a, b) => b - a);
        this.want = exposureTarget(
          sum / weights,
          bright.slice(0, 6).reduce((a, b) => a + b, 0) / 6,
        );
      })
      .catch(() => {
        this.supported = false;
      })
      .finally(() => {
        this.pending = false;
      });
  }
  dispose() {
    this.target.dispose();
    this.material.dispose();
    this.quad.dispose();
  }
}

export function createBodycam() {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sensor = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uAspect: { value: 1 },
      uSourceTan: { value: 1 },
      uHalf: { value: lensHalf(1) },
      uExposure: { value: 1.25 },
      uHurt: { value: 0 },
      uGrain: { value: reduced ? 0.015 : 0.049 },
      uPulse: { value: 0 },
      uVelocity: { value: new THREE.Vector2() },
      uResolution: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: vertex,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uTime,uAspect,uHalf,uSourceTan,uExposure,uGrain,uHurt,uPulse;
      uniform vec2 uVelocity,uResolution;
      varying vec2 vUv;
      float hash(vec2 p){vec3 v=fract(vec3(p.xyx)*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
      // Keep the corners inside the source frame without wasting centre pixels.
      vec2 lens(vec2 q){
        float r=max(length(q),.00001);
        vec2 p=vec2(q.x,q.y*uAspect)*tan(min(r*uHalf,1.47))/(uSourceTan*r);
        vec2 shoulder=max(abs(p)-.81,0.);
        return .5+.5*(clamp(p,-.81,.81)+sign(p)*shoulder/(1.+5.55*shoulder));
      }
      vec3 tap(vec2 uv){return texture2D(tDiffuse,clamp(uv,.001,.999)).rgb;}
      void main(){
        vec2 sensor=vUv*2.-1.;
        vec2 q=vec2(sensor.x,sensor.y/uAspect);
        float r2=dot(q,q),edge=smoothstep(.23,1.26,r2);
        float frame=floor(uTime*30.);
        // Top and bottom rows expose at slightly different instants on a turn.
        q+=uVelocity*sensor.y*.44;
        vec2 uv=lens(q);
        vec2 motion=uVelocity*vec2(1.,uAspect)*(.115+.24*edge);
        vec2 fringe=(uv-.5)*(.0006+.006*edge);
        vec2 pixel=1./uResolution;
        vec3 core=tap(uv);
        vec3 trail=.5*(tap(uv-motion)+tap(uv+motion));
        vec3 c=mix(core,trail,.36+edge*.29);
        c.rb=mix(c.rb,vec2(tap(uv+fringe).r,tap(uv-fringe).b),.48+.38*edge);
        vec3 nearLight=(tap(uv+vec2(pixel.x,0.))+tap(uv-vec2(pixel.x,0.))+
          tap(uv+vec2(0.,pixel.y))+tap(uv-vec2(0.,pixel.y)))*.25;
        c+=clamp(core-nearLight,-.09,.09)*(.58-.46*edge);
        c=max(c,vec3(0.))*uExposure;
        // Short highlight shoulder, slight green cast in underexposed areas,
        // tungsten roll-off around the practical lights and soft lens falloff.
        float falloff=1./(1.+.27*r2+.51*r2*r2);
        float l=dot(c,vec3(.2126,.7152,.0722));
        c*=falloff;
        c=mix(vec3(l*falloff),c,.71);
        c*=mix(vec3(.82,1.014,1.09),vec3(1.065,1.,.915),smoothstep(.035,.62,l));
        c=c/(1.+.78*c);
        c=pow(max(c,vec3(.0)),vec3(.459));
        c=mix(c,c*c*(3.-2.*c),.54);
        c=c*1.055+vec3(.009,.017,.018);
        // Fixed lens stain, temporal luma grain, very faint codec blocks.
        vec2 cell=floor(gl_FragCoord.xy/1.28);
        float grain=hash(cell+frame*17.13)-.5;
        float amount=uGrain*mix(1.,.35,smoothstep(0.,.55,l));
        c+=amount*(grain+.19*(hash(floor(gl_FragCoord.xy/8.)+frame*3.7)-.5));
        c+=(hash(vec2(floor(gl_FragCoord.y/2.),frame))-.5)*amount*.27;
        vec2 grid=q*13.;
        float fleck=hash(floor(grid)+.19);
        float dirt=(1.-smoothstep(.03,.21,length(fract(grid)-.5)))*smoothstep(.91,.995,fleck);
        c+=dirt*edge*.036;
        c+=vec3(.095,.055,.029)*uPulse;
        c=mix(c,vec3(c.r*.8+.21,c.g*.22,c.b*.18),uHurt*edge*.63);
        // A physical lens hood, strongest in the corners, independent of aspect.
        float rim=length(sensor*vec2(1.,.84));
        float corners=1.-.91*smoothstep(1.107,1.31,rim);
        gl_FragColor=vec4(clamp(c*corners,0.,1.),1.);
      }
    `,
  });
  return sensor;
}
