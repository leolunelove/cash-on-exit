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
      fragmentShader: `uniform sampler2D tDiffuse;varying vec2 vUv;void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;float l=dot(c,vec3(.2126,.7152,.0722));gl_FragColor=vec4(clamp((log2(max(.00001,l))+14.)/20.,0.,1.),clamp(.5+.5*(c.r-c.b)/(.025+c.r+c.b),0.,1.),0.,1.);}`,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
    this.pixels = new Uint8Array(24 * 14 * 4);
    this.balance = this.tint = 0;
    this.exposure = 1.25;
    this.want = 1.25;
    this.wait = 0;
    this.pending = false;
    this.supported = true;
  }
  render(renderer, writeBuffer, readBuffer, dt = 0.016) {
    this.exposure = adaptExposure(this.exposure, this.want, dt);
    this.balance += (this.tint - this.balance) * (1 - Math.exp(-dt * 0.71));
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
          cast = 0,
          weights = 0;
        const bright = [];
        for (let y = 0; y < 14; y++)
          for (let x = 0; x < 24; x++) {
            const v = (this.pixels[(x + y * 24) * 4] / 255) * 20 - 14;
            const w = Math.exp(
              -5 * ((x / 23 - 0.5) ** 2 + (y / 13 - 0.5) ** 2),
            );
            sum += v * w;
            cast += w * (this.pixels[(x + y * 24) * 4 + 1] / 255 - 0.5);
            weights += w;
            bright.push(2 ** v);
          }
        this.tint = THREE.MathUtils.clamp(
          (cast / weights) * 1.15,
          -0.095,
          0.095,
        );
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
      uGrain: { value: reduced ? 0.012 : 0.034 },
      uPulse: { value: 0 },
      uRoom: { value: new THREE.Vector2() },
      uBalance: { value: 0 },
      uVisor: { value: 0 },
      uStains: { value: null },
      uBeforeWipe: { value: null },
      uSwipe: { value: -1 },
      uDirty: { value: 0 },
      uLamp: { value: 0 },
      uAfter: { value: 0 },
      uMotion: { value: reduced ? 0 : 1 },
      uVelocity: { value: new THREE.Vector2() },
      uResolution: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: vertex,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uTime,uAspect,uHalf,uSourceTan,uExposure,uGrain,uHurt,uPulse;
      uniform vec2 uVelocity,uResolution,uRoom;
      uniform float uMotion,uAfter,uBalance,uLamp,uVisor;
      uniform sampler2D uStains,uBeforeWipe;
      uniform float uSwipe,uDirty;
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
        // Underexposed rows pick up the mains cycle. A ballast sag
        // disturbs a few horizontal blocks before the gain recovers.
        float room=uRoom.x;
        float fault=uRoom.y;
        float row=floor(gl_FragCoord.y/13.);
        float slip=step(.84,hash(vec2(row,frame)))*fault;
        q.x+=(hash(vec2(row,frame+7.))-.5)*.018*slip;
        // Polycarbonate crosses the sensor from above. The silicone rim
        // stays just at the periphery once the shield seats.
        float lip=sensor.y-1.19+2.185*uVisor-.109*sensor.x*sensor.x;
        float glass=smoothstep(-.012,.015,lip);
        q*=1.+.006*glass*edge;
        vec2 stain=vec2(0.);
        if(uDirty>.5&&uVisor>.001){
          // Stains ride up with the moving shield. Keep the centre of sight open.
          vec2 st=vUv-vec2(0.,1.0925*(1.-uVisor));
          stain=texture2D(uStains,st).rg;
          if(uSwipe>=0.){
            float boundary=-.12+1.24*uSwipe+.09*(st.y-.5)+.018*sin(st.y*51.);
            stain=mix(stain,texture2D(uBeforeWipe,st).rg,smoothstep(boundary-.051,boundary+.037,st.x));
          }
          stain*=glass*smoothstep(.059,.29,length((st-.5)*vec2(uAspect,1.)));
          q+=vec2(.003,-.004)*stain.x;
        }
        vec2 uv=lens(q);
        vec2 motion=uVelocity*vec2(1.,uAspect)*(.115+.24*edge);
        motion+=uPulse*(vec2(.0008,.0026)+(uv-.5)*.009);
        vec2 fringe=(uv-.5)*(.0006+.006*edge+.004*uPulse);
        vec2 pixel=1./uResolution;
        vec3 core=tap(uv);
        vec3 trail=.5*(tap(uv-motion)+tap(uv+motion));
        vec3 c=mix(core,trail,.36+edge*.29);
        c.rb=mix(c.rb,vec2(tap(uv+fringe).r,tap(uv-fringe).b),.48+.38*edge);
        vec3 nearLight=(tap(uv+vec2(pixel.x,0.))+tap(uv-vec2(pixel.x,0.))+
          tap(uv+vec2(0.,pixel.y))+tap(uv-vec2(0.,pixel.y)))*.25;
        // Bound sharpening by the signal. Deep shadows and bright rims
        // should not acquire dark outlines when a face moves past a lamp.
        vec3 detail=core-nearLight;
        vec3 limit=.012+min(max(core,vec3(0.)),vec3(.24))*.32;
        c+=clamp(detail,-limit,limit)*(.66-.49*edge);
        float band=cos(sensor.y*11.6+uTime*3.15);
        float gain=1.-.105*uLamp-.21*uAfter-.066*fault+room*uMotion*.018*band;
        c=max(c,vec3(0.))*uExposure*gain;
        c.rb*=vec2(1.-uBalance,1.+uBalance);
        // Hot reflections briefly scatter across neighbouring photosites.
        float scatter=smoothstep(.78,3.,max(nearLight.g,core.g)*uExposure);
        c+=scatter*nearLight*.076;
        // Short highlight shoulder, slight green cast in underexposed areas,
        // tungsten roll-off around the practical lights and soft lens falloff.
        float falloff=1./(1.+.27*r2+.51*r2*r2);
        float l=dot(c,vec3(.2126,.7152,.0722));
        c*=falloff;
        float shade=room*(1.-smoothstep(.013,.29,l));
        c=mix(vec3(l*falloff),c,.83-.29*shade);
        c*=1.-room*(.09*edge+.06*r2);
        c*=mix(vec3(1.),vec3(.79,.958,.96),shade);
        c*=mix(vec3(.82,1.014,1.09),vec3(1.065,1.,.915),smoothstep(.035,.62,l));
        // Keep close torch-lit skin out of hard sensor clipping.
        vec3 peak=max(c-.54,0.);
        c-=peak*.19*smoothstep(.64,2.3,l);
        c=c/(1.+(.88+.145*smoothstep(1.,6.,l))*c);
        c=pow(max(c,vec3(.0)),vec3(.459));
        c=mix(c,c*c*(3.-2.*c),.54);
        c=c*1.04+vec3(.006,.011,.014);
        // Fixed lens stain, temporal luma grain, very faint codec blocks.
        vec2 cell=floor(gl_FragCoord.xy/1.28);
        float grain=hash(cell+frame*17.13)-.5;
        float amount=uGrain*mix(.74+shade*.45,.27,smoothstep(0.,.55,l));
        float codec=smoothstep(.003,.018,length(uVelocity))*room;
        float blockBias=hash(floor(gl_FragCoord.xy/vec2(16.,12.))+frame)-.5;
        c=mix(c,floor(c*43.+.5+blockBias)/43.,codec*.43);
        c+=amount*(grain+.19*(hash(floor(gl_FragCoord.xy/8.)+frame*3.7)-.5));
        c+=(hash(vec2(floor(gl_FragCoord.y/2.),frame))-.5)*amount*.27;
        // Shadow chroma noise is coarser and updates more slowly than luma.
        vec2 block=floor(gl_FragCoord.xy/vec2(7.,5.))+floor(frame*.34);
        c.rb+=amount*shade*(vec2(hash(block),hash(block+44.))-.5)*.57;
        c+=slip*(grain*.071-.022);
        c+=vec3(.008,.015,.018)*shade*edge;
        vec2 grid=q*13.;
        float fleck=hash(floor(grid)+.19);
        float dirt=(1.-smoothstep(.03,.21,length(fract(grid)-.5)))*smoothstep(.91,.995,fleck);
        c+=dirt*edge*(.004+.097*smoothstep(.11,1.05,l));
        // A trace of light grazes the top of the camera housing at switch-on.
        c+=vec3(.084,.11,.123)*uLamp*exp(-3.8*length(sensor-vec2(-.24,1.)));
        c+=vec3(.056,.032,.014)*uPulse*(1.-.7*edge);
        c=mix(c,vec3(c.r*.8+.21,c.g*.22,c.b*.18),uHurt*edge*.63);
        float seal=abs(lip);
        float curve=length(sensor*vec2(.973,.691));
        float fogging=glass*smoothstep(.74,1.12,curve)*(.036+.016*sin(uTime*1.62)*uMotion);
        c=mix(c,c*vec3(.956,.991,.988)+fogging*vec3(.61,.752,.78),glass);
        c+=glass*vec3(.037,.062,.076)*(1.-smoothstep(.0,.017,abs(curve-.976)))*smoothstep(.41,.87,abs(sensor.x));
        c*=1.-.84*(1.-smoothstep(.017,.061,seal));
        c+=vec3(.121,.172,.184)*(1.-smoothstep(.0,.009,abs(lip-.042)));
        if(uDirty>.5){
          float light=.37+.44*uLamp+.33*min(l,1.);
          vec3 dried=vec3(.235,.176,.103)*light;
          vec3 blood=vec3(.29,.027,.014)*light;
          c=mix(c,dried,stain.g*.8);
          c=mix(c,blood+c*vec3(.19,.013,.007),min(.91,1.12*stain.r));
          c+=vec3(.26,.12,.078)*stain.r*(1.-stain.r)*light;
        }
        // A physical lens hood, strongest in the corners, independent of aspect.
        float rim=length(sensor*vec2(1.,.84));
        float corners=1.-.91*smoothstep(1.107,1.31,rim);
        gl_FragColor=vec4(clamp(c*corners,0.,1.),1.);
      }
    `,
  });
  return sensor;
}
