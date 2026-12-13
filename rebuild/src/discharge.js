import * as THREE from "three";

// A single depth-tested card. Light follows the prop on the first frame,
// then the expanding cloud stays in the room as the camera kicks back.
export class Discharge {
  constructor(camera) {
    this.origin = new THREE.Vector3();
    this.uniforms = {
      age: { value: 1 },
      variant: { value: 0 },
      flash: { value: 0 },
    };
    this.card = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        vertexShader: `
        varying vec2 pos;
        void main(){
          pos=uv*2.-1.;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
        fragmentShader: `
        varying vec2 pos;
        uniform float age,variant,flash;
        float rand(vec2 p){return fract(sin(dot(p,vec2(42.7,137.3)))*15473.59);}
        float noise(vec2 p){
          vec2 b=floor(p), f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(rand(b),rand(b+vec2(1,0)),f.x),
                     mix(rand(b+vec2(0,1)),rand(b+1.),f.x),f.y);
        }
        void main(){
          vec2 p=pos;
          vec2 flow=p*4.6+vec2(variant,-age*3.6);
          float n=noise(flow)*.59+noise(flow*2.38)*.27+noise(flow*6.5)*.14;
          float a=atan(p.y,p.x+.0001)+variant;
          float r=length(p);
          float tongue=pow(max(0.,cos(5.*a+6.*n)),4.);
          float flame=r/(.21+.28*tongue+.21*n);
          float glow=(1.-smoothstep(.04,1.,flame+.66*(n-.5)));
          vec3 fire=vec3(5.4,1.55,.34)*glow+vec3(5.,4.5,3.)*glow*glow
                    +vec3(.77,.28,.07)*exp(-5.*r);
          float mist=smoothstep(.19,.70,n)*(1.-smoothstep(.04,.44,age));
          gl_FragColor=vec4((flash*fire+vec3(.063,.072,.084)*mist)*(1.-smoothstep(.36,.98,r)),1.);
        }`,
      }),
    );
    camera.add(this.card);
    this.card.visible = false;
  }
  start(origin, kind) {
    this.origin.copy(origin);
    this.burst = kind === "carbine";
    this.size = kind === "shotgun" ? 0.55 : this.burst ? 0.31 : 0.235;
    this.uniforms.variant.value = (this.uniforms.variant.value + 13.38) % 173;
  }
  update(camera, age, first, reduced) {
    const show = (this.card.visible = !reduced && age < 0.44);
    if (!show) return;
    this.uniforms.age.value = this.burst ? age * 1.85 : age;
    this.uniforms.flash.value = first
      ? 1
      : 1 - THREE.MathUtils.smoothstep(age, 0.012, this.burst ? 0.029 : 0.043);
    this.card.scale.setScalar(this.size * (1 + age * 1.65));
    const pos = this.card.position.copy(this.origin);
    pos.y += age * 0.36;
    pos.x += Math.sin(this.uniforms.variant.value) * age * 0.106;
    camera.worldToLocal(pos);
  }
}
